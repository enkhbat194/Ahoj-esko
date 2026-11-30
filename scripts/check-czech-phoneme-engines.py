"""Independent experimental acoustic baselines; not pronunciation scores."""
import argparse, itertools, json, os, pathlib, subprocess, time, traceback, unicodedata
P=pathlib.Path
p=argparse.ArgumentParser()
p.add_argument("engine",choices=["prak","but","wav2vec"])
p.add_argument("--input",help="Optional local audio; never uploaded by this script")
args=p.parse_args()
out=P("phoneme-evidence")/args.engine
out.mkdir(parents=True,exist_ok=True)
work=out.resolve()
cases=[
 ("greeting","Dobrý den","d o b r iː d ɛ n"),("rada","rada","r a d a"),
 ("rada_caron","řada","r̝ a d a"),("byt","byt","b ɪ t"),("byt_long","být","b iː t"),
 ("pas","pas","p a s"),("pas_long","pás","p aː s"),("cena","cena","t͡s ɛ n a"),
 ("cena_caron","čena","t͡ʃ ɛ n a"),("sila","sila","s ɪ l a"),
 ("sila_caron","šila","ʃ ɪ l a"),("hora","hora","ɦ o r a"),
 ("chora","chora","x o r a"),("name","Eba",""),("vowel_a","a","a"),("vowel_long_a","á","aː")]
def run(cmd,**kw): return subprocess.run([str(x) for x in cmd],check=True,**kw)
def fixtures():
    if args.input:
        wav=work/"user.wav"
        run(["ffmpeg","-v","error","-y","-i",args.input,"-ac","1","-ar","16000","-c:a","pcm_s16le",wav])
        return [("user","", "",wav)]
    result=[]
    for key,text,expected in cases:
        orig=work/(key+".source.wav")
        wav=work/(key+".wav")
        run(["espeak-ng","-v","cs","-s","140","-w",orig,text])
        run(["ffmpeg","-v","error","-y","-i",orig,"-ac","1","-ar","16000","-c:a","pcm_s16le",wav])
        orig.unlink()
        result.append((key,text,expected,wav))
    return result

def init_prak():
    import sys,torch,torchaudio
    source=P(os.environ.get("PRAK_ROOT","/tmp/prak")).resolve()
    sys.path.insert(0,str(source))
    from acmodel import nn_acmodel as am
    from acmodel.praat_ifc import sampify_dict
    model=am.load_nn_acoustic_model(str(source/"acmodel/half"),mid_size=100,varstates=False)
    model.eval()
    def decode(wav):
        audio,sr=torchaudio.load(str(wav))
        assert sr==16000
        mfcc=torchaudio.compliance.kaldi.mfcc(audio)
        if len(mfcc)<19: raise ValueError("Too few acoustic frames")
        sv=am.mfcc_make_speaker_vector(mfcc)
        if not torch.isfinite(sv).all(): raise ValueError("Non-finite speaker adaptation")
        ctx=am.mfcc_win_view(am.mfcc_add_sideview(mfcc,sideview=9),sideview=9)
        inp=am.make_nn_input_from_mfcc_and_s_vec(ctx,sv)
        with torch.inference_mode(): logits=model(inp.double())
        prob=logits.log_softmax(-1)
        def groups(indices):
            labels=[am.b1_set[i] for i in indices.tolist()]
            segments=[]
            frame=0
            for label,grp in itertools.groupby(labels):
                n=len(list(grp))
                segments.append({"label":label,"sampa":sampify_dict.get(label,label),"start":frame*.01,"duration":n*.01})
                frame+=n
            return segments
        raw=groups(prob.argmax(-1))
        corrected=groups((prob+model.par.b_log_corr).argmax(-1))
        def display(segments):
            return " ".join(s["sampa"] for s in segments if s["label"] not in ("|","_"))
        return {"output":display(raw),"corrected":display(corrected),"alphabet":"Prak SAMPA","segments":raw,"correctedSegments":corrected,"method":"unconstrained frame argmax; experimental collapse, no reference text"}
    return decode

def init_wav2vec():
    import torch,soundfile as sf
    from transformers import AutoProcessor,AutoModelForCTC
    name="facebook/wav2vec2-lv-60-espeak-cv-ft"
    processor=AutoProcessor.from_pretrained(name)
    model=AutoModelForCTC.from_pretrained(name).eval()
    def decode(wav):
        samples,sr=sf.read(wav,dtype="float32")
        assert sr==16000 and samples.ndim==1
        inputs=processor(samples,sampling_rate=16000,return_tensors="pt")
        with torch.inference_mode(): logits=model(**inputs).logits
        tokens=processor.batch_decode(logits.argmax(-1))[0]
        return {"output":tokens,"alphabet":"IPA phonetic labels","method":"unconstrained CTC greedy"}
    return decode

def init_but():
    root=P(os.environ.get("BUT_ROOT","/tmp/phnrec")).resolve()
    configs=[p for p in root.rglob("PHN_CZ_SPDAT_LCRC_N1500") if p.is_dir()]
    if not configs: raise FileNotFoundError("Czech config directory missing")
    config=configs[0]
    exes=[p for p in root.rglob("phnrec") if p.is_file() and os.access(p,os.X_OK)]
    if not exes: raise FileNotFoundError("Linux phnrec binary missing")
    exe=exes[0]
    def decode(wav):
        pcm=wav.with_suffix(".raw")
        rec=wav.with_suffix(".rec")
        run(["ffmpeg","-v","error","-y","-i",wav,"-ac","1","-ar","8000","-f","s16le",pcm])
        run([exe,"-c",config,"-w","lin16","-i",pcm,"-o",rec],cwd=config.parent,timeout=60)
        lines=rec.read_text(errors="replace").splitlines()
        labels=[l.split()[2] for l in lines if len(l.split())>=3 and l.split()[0].isdigit()]
        return {"output":" ".join(labels),"alphabet":"BUT native label set","rawLabels":lines,"method":"unconstrained phoneme decoder"}
    return decode

report={"engine":args.engine,"synthetic":not bool(args.input),"device":"CPU","cases":[]}
try:
    if args.engine!="but":
        import torch
        torch.set_num_threads(2)
    batch=fixtures()
    t=time.perf_counter()
    decode={"prak":init_prak,"but":init_but,"wav2vec":init_wav2vec}[args.engine]()
    report["loadSeconds"]=time.perf_counter()-t
    for key,text,expected,wav in batch:
        row={"id":key,"text":text,"referenceIPA":expected}
        try:
            t=time.perf_counter()
            row.update(decode(wav))
            row["seconds"]=time.perf_counter()-t
        except Exception as e: row["error"]=repr(e)
        report["cases"].append(row)
        print("CASE",json.dumps(row,ensure_ascii=False),flush=True)
    # Distinct native phone inventories need audited mappings before pooled PER.
    # Do not score forced alignment or frame collapse as a pronunciation grade.
    report["status"]="executed" if all(r.get("output") for r in report["cases"]) else "incomplete"
except Exception as e:
    report.update(status="blocked",error=repr(e))
    traceback.print_exc()
finally:
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print("BENCHMARK_STATUS",args.engine,report["status"],flush=True)
if report["status"]!="executed": raise SystemExit(1)
