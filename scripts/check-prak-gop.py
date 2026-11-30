"""Prak + GOP research only. No calibrated pronunciation scores or pass decisions."""
import argparse, json, os, pathlib, subprocess, sys, time
import numpy as np
import torch
import torchaudio
torch.set_num_threads(2)
ROOT=pathlib.Path(os.environ.get("PRAK_ROOT","/tmp/prak")).resolve()
sys.path.insert(0,str(ROOT))
from acmodel import nn_acmodel as am
LABELS=list(am.b1_set)
SIL=LABELS.index("|")

def alignment(logp, phones):
    """Monotonic Viterbi: each target phone at least 2 frames; silence optional.
    No reference-derived probabilities: only the acoustic posterior matrix."""
    if not phones or any(p not in LABELS or p=="|" for p in phones):
        raise ValueError("Unsupported or empty Prak phone sequence")
    states=[SIL]+[LABELS.index(p) for p in phones for _ in range(2)]+[SIL]
    frames=len(logp); n=len(states)
    if frames<n: raise ValueError("Too short for target")
    dp=np.full(n,-np.inf); dp[0]=logp[0,SIL]
    back=np.zeros((frames,n),dtype=np.bool_)
    for t in range(1,frames):
        advance=np.r_[-np.inf,dp[:-1]]
        choose=advance>dp
        back[t]=choose
        dp=np.maximum(dp,advance)+logp[t,states]
    if not np.isfinite(dp[-1]): raise ValueError("No alignment path")
    ix=n-1; path=np.empty(frames,dtype=np.int32)
    for t in range(frames-1,-1,-1):
        path[t]=ix
        if t and back[t,ix]: ix-=1
    assert ix==0
    result=[]
    for i,p in enumerate(phones):
        idx=LABELS.index(p)
        at=np.flatnonzero((path==1+2*i)|(path==2+2*i))
        chunk=logp[at]
        competing=chunk.mean(axis=0).copy()
        competing[idx]=-np.inf
        alt=int(np.argmax(competing))
        # GOP-like log posterior ratio: expected vs best competing label.
        margin=float(chunk[:,idx].mean()-competing[alt])
        result.append(dict(phone=p,alternative=LABELS[alt],margin=margin,
            posterior=float(np.exp(chunk[:,idx]).mean()),
            start=round(float(at[0])*.01,3),duration=round(len(at)*.01,3)))
    return dict(pathMean=float(dp[-1]/frames),phones=result,
                meanMargin=float(np.mean([r["margin"] for r in result])))

def features(waveform):
    if waveform.ndim!=2 or waveform.shape[0]!=1: raise ValueError("Mono audio required")
    if not torch.isfinite(waveform).all() or float(waveform.square().mean().sqrt())<1e-4:
        raise ValueError("Silent or invalid recording")
    mfcc=torchaudio.compliance.kaldi.mfcc(waveform,sample_frequency=16000)
    if len(mfcc)<19: raise ValueError("Too short")
    sv=am.mfcc_make_speaker_vector(mfcc)
    fallback=not bool(torch.isfinite(sv).all())
    if fallback:
        # Empty energy groups occur for brief / synthetic utterances.
        # Explicit research fallback, not upstream model preprocessing.
        sorted_frames=mfcc[torch.argsort(mfcc[:,0])]
        sv=torch.stack([x.mean(0) for x in torch.tensor_split(sorted_frames,4)])
    ctx=am.mfcc_win_view(am.mfcc_add_sideview(mfcc,sideview=9),sideview=9)
    x=am.make_nn_input_from_mfcc_and_s_vec(ctx,sv).contiguous()
    if not torch.isfinite(x).all(): raise ValueError("Invalid features")
    return x,fallback

def load_model():
    return am.load_nn_acoustic_model(str(ROOT/"acmodel/half"),mid_size=100,varstates=False).float().eval()

def audio_logits(model,wav):
    wave,sr=torchaudio.load(str(wav))
    if sr!=16000: raise ValueError("Expected 16kHz")
    x,fallback=features(wave)
    with torch.inference_mode(): lp=model(x.float()).log_softmax(-1).numpy()
    return lp,x.float(),fallback

def export_model(model,x,out):
    import onnxruntime as ort
    target=out/"prak-acoustic.onnx"
    torch.onnx.export(model,x[:8],str(target),input_names=["features"],output_names=["logits"],
        dynamic_axes={"features":{0:"frames"},"logits":{0:"frames"}},opset_version=17,dynamo=False)
    sess=ort.InferenceSession(str(target),providers=["CPUExecutionProvider"])
    with torch.inference_mode(): expect=model(x).numpy()
    got=sess.run(None,{"features":x.numpy()})[0]
    delta=float(np.max(np.abs(expect-got)))
    assert np.allclose(expect,got,atol=1e-4,rtol=1e-4),delta
    (out/"labels.json").write_text(json.dumps(LABELS,ensure_ascii=False))
    return dict(bytes=target.stat().st_size,maxAbsoluteError=delta,frames=len(x))

def self_test():
    # Deterministic posterior matrix: target a vs deliberately substituted e.
    lp=np.full((12,len(LABELS)),-10.)
    lp[:2,SIL]=0;lp[-2:,SIL]=0
    lp[2:10,LABELS.index("a")]=0
    assert alignment(lp,"a")["meanMargin"]>alignment(lp,"e")["meanMargin"]
    assert alignment(lp,"a")["phones"][0]["duration"]>=.02
    try: alignment(lp,"☃")
    except ValueError: pass
    else: raise AssertionError("Invalid phone accepted")
    try: features(torch.zeros(1,16000))
    except ValueError: pass
    else: raise AssertionError("Silence accepted")
    print("SELF_TEST_PASS")

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--input")
    parser.add_argument("--phones",help="Explicit Prak internal labels, e.g. dobrýden")
    parser.add_argument("--out",default="prak-gop-evidence")
    args=parser.parse_args()
    out=pathlib.Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
    self_test()
    model=load_model()
    cases=[("rada","rada","rada","řada"),("řada","řada","řada","rada"),
        ("byt","byt","byt","být"),("být","být","být","byt"),
        ("pas","pas","pas","pás"),("pás","pás","pás","pas"),
        ("cena","cena","cena","čena"),("čena","čena","čena","cena"),
        ("sila","sila","syla","šyla"),("šila","šila","šyla","syla"),
        ("hora","hora","hora","Hora"),("chora","chora","Hora","hora"),
        ("greeting","Dobrý den","dobrýden","dobrýten")]
    if args.input:
        if not args.phones: parser.error("--input requires --phones")
        cases=[("user","",args.phones,None)]
    report={"synthetic":not bool(args.input),"device":"CPU","method":"Prak posterior Viterbi + GOP-like margins; uncalibrated","cases":[]}
    for key,text,correct,wrong in cases:
        wav=out/(key+".wav")
        if args.input: source=args.input
        else:
            source=out/(key+".source.wav")
            subprocess.run(["espeak-ng","-v","cs","-s","140","-w",str(source),text],check=True)
        subprocess.run(["ffmpeg","-v","error","-y","-i",str(source),"-ac","1","-ar","16000","-c:a","pcm_s16le",str(wav)],check=True)
        t=time.perf_counter()
        lp,x,fallback=audio_logits(model,wav)
        a=alignment(lp,correct)
        b=alignment(lp,wrong) if wrong else None
        row=dict(id=key,text=text,target=correct,contrast=wrong,targetResult=a,contrastResult=b,
            targetPreferred=(a["pathMean"]>b["pathMean"]) if b else None,
            seconds=time.perf_counter()-t,speakerFallback=fallback)
        report["cases"].append(row)
        print("CASE",json.dumps(row,ensure_ascii=False),flush=True)
        if "onnx" not in report: report["onnx"]=export_model(model,x,out)
    report["targetPreferredCount"]=sum(r["targetPreferred"] is True for r in report["cases"])
    report["contrasts"]=sum(r["targetPreferred"] is not None for r in report["cases"])
    (out/"report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print("SUMMARY",json.dumps({k:v for k,v in report.items() if k!="cases"},ensure_ascii=False))
    # Running successfully is not evidence of sufficient discrimination.
    print("RESEARCH_COMPLETE; no production gate or pronunciation grade")
if __name__=="__main__": main()
