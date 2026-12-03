"""Compare Vosk and Redux on identical audio, with target-aware accept/reject.
No production changes. Full transcript comparison != pronunciation grading.
"""
import argparse, ast, hashlib, json, math, os, re, subprocess, time, unicodedata, random, urllib.request, zipfile
from pathlib import Path
import numpy as np
from huggingface_hub import hf_hub_download, snapshot_download
import pyarrow.parquet as pq
p=argparse.ArgumentParser()
p.add_argument('--mode',choices=['vosk-free','vosk-context','redux-free','redux-context'],required=True)
mode=p.parse_args().mode
def normalize(t): return ' '.join(re.findall(r'[^\W_]+',unicodedata.normalize('NFC',str(t)).lower(),flags=re.UNICODE))
def exact(a,b): return bool(normalize(a)) and normalize(a)==normalize(b)
def ed(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        e=[i]
        for j,y in enumerate(b,1): e.append(min(d[j]+1,e[-1]+1,d[j-1]+(x!=y)))
        d=e
    return d[-1]
def pct(a,q): return round(sorted(a)[math.ceil(len(a)*q)-1],2) if a else None
def pcm(raw):
    return subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=raw,stdout=subprocess.PIPE,check=True).stdout
src=Path('scripts/benchmark-vosk-only.mjs').read_text(encoding='utf8')
def literal(n): return ast.literal_eval(re.search(r'const '+n+r' = (.*);',src).group(1))
words,sentences,speeds,wrong_for=map(literal,['words','sentences','speeds','wrongFor'])
revision='86d16aee3bf3cff25a23a354882b8e36a721f9b1'
f=hf_hub_download(repo_id='google/fleurs',repo_type='dataset',revision=revision,filename='cs_cz/test-00000-of-00001.parquet')
table=pq.read_table(f); ids=table['id'].to_pylist()
order=list(range(table.num_rows));random.Random(20261204).shuffle(order)
selected=[];seen=set()
for i in order:
    if str(ids[i]) in seen: continue
    selected.append(i);seen.add(str(ids[i]))
    if len(selected)==100: break
assert len(selected)==100
items=[]; pools={}
def add(id,kind,text,raw,wrong=None):
    a=np.frombuffer(raw,dtype='<f4').copy()
    peak=float(np.max(np.abs(a))) if len(a) else 0
    if 0<peak<.1: a*=min(10,.2/peak)
    items.append(dict(id=id,kind=kind,actual=text,a=a,wrong=wrong,sha=hashlib.sha256(a.tobytes()).hexdigest()))
human=[]
for i in selected:
    row=table.slice(i,1).to_pylist()[0]
    human.append((i,row.get('raw_transcription') or row['transcription'],row['audio']['bytes']))
pools['human']=[x[1] for x in human]
for k,(i,text,raw) in enumerate(human): add('human-'+str(i),'human',text,pcm(raw),human[(k+1)%len(human)][1])
del table,human
pools['word']=words;pools['sentence']=sentences
for kind,texts in [('word',words),('sentence',sentences)]:
    for i,text in enumerate(texts):
        for speed in speeds:
            raw=subprocess.check_output(['espeak-ng','-v','cs','-s',str(speed),'--stdout',text])
            wrong=wrong_for.get(text,words[(i+1)%len(words)]) if kind=='word' else texts[(i+1)%len(texts)]
            add(f'{kind}-{i}-{speed}',kind,text,pcm(raw),wrong)
for i,d in enumerate([.5,1,2,3,4]): add(f'silence-{i}','silence','',bytes(int(d*64000)),words[i])
# A target-specific candidate list is constructed from target only, never actual audio labels.
# For word tasks use entire lesson vocabulary as alternatives; for sentences use nearest 5.
def grammar(target,kind):
    t=normalize(target)
    pool=list(dict.fromkeys(normalize(s) for s in pools.get(kind,words) if normalize(s)!=t))
    if kind!='word':
        pool=sorted(pool,key=lambda s:(ed(t.split(),s.split()),abs(len(t)-len(s)),s))[:5]
    return [t]+pool+['[unk]']
t=time.perf_counter()
if mode.startswith('vosk'):
    from vosk import Model,KaldiRecognizer,SetLogLevel
    SetLogLevel(-1)
    name='vosk-model-small-cs-0.4-rhasspy'
    base=Path('qa-models');base.mkdir(exist_ok=True)
    z=base/(name+'.zip')
    urllib.request.urlretrieve('https://alphacephei.com/vosk/models/'+name+'.zip',z)
    with zipfile.ZipFile(z) as f:f.extractall(base)
    model=Model(str(base/name))
    vocab=lambda word:model.vosk_model_find_word(word)>=0
    unk_supported=vocab('[unk]')
    print('VOSK_UNK_SUPPORTED',unk_supported,flush=True)
    def recognize(a,target,kind):
        if mode=='vosk-context':
            g=grammar(target,kind)
            missing=[w for w in normalize(target).split() if not vocab(w)]
            if missing or not unk_supported:
                return '',None,'unsupported_target:'+','.join(missing)
            g=[s for s in g if s=='[unk]' or all(vocab(w) for w in s.split())]
            if len(g)<3:return '',None,'insufficient_alternatives'
            rec=KaldiRecognizer(model,16000,json.dumps(g,ensure_ascii=False))
        else:rec=KaldiRecognizer(model,16000)
        rec.SetWords(True)
        raw=(np.clip(a,-1,32767/32768)*32768).astype('<i2').tobytes()
        parts=[]; conf=[]
        for i in range(0,len(raw),8000):
            if rec.AcceptWaveform(raw[i:i+8000]):
                r=json.loads(rec.Result());parts.append(r.get('text',''));conf.extend(x['conf'] for x in r.get('result',[]))
        r=json.loads(rec.FinalResult());parts.append(r.get('text',''));conf.extend(x['conf'] for x in r.get('result',[]))
        return ' '.join(parts).strip(),min(conf) if conf else None,None
else:
    import sherpa_onnx
    files=['encoder.int8.onnx','decoder.int8.onnx','joiner.int8.onnx','tokens.txt']
    folder=Path(snapshot_download(repo_id='csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-redux-int8',revision='9b107365f4227b2021a67f7eb1c265bfec224edc',allow_patterns=files))
    kw=dict(encoder=str(folder/files[0]),decoder=str(folder/files[1]),joiner=str(folder/files[2]),tokens=str(folder/files[3]),model_type='nemo_transducer',num_threads=4,provider='cpu')
    if mode=='redux-context':
        from tokenizers import Tokenizer
        tok=Tokenizer.from_file(hf_hub_download(repo_id='moondream/parakeet-redux',filename='tokenizer.json'))
        vocab_map={line.rsplit(' ',1)[0]:int(line.rsplit(' ',1)[1]) for line in (folder/'tokens.txt').read_text().splitlines() if line.strip()}
        def encode(t):
            enc=tok.encode(t,add_special_tokens=False)
            if not enc.tokens or any(vocab_map.get(token)!=idx for token,idx in zip(enc.tokens,enc.ids)):raise ValueError('tokenizer mismatch')
            return ' '.join(enc.tokens)
        print('REDUX_HOTWORD_PROBE',encode('ahoj'),flush=True)
        r=sherpa_onnx.OfflineRecognizer.from_transducer(**kw,decoding_method='modified_beam_search',hotwords_score=1.5)
    else:r=sherpa_onnx.OfflineRecognizer.from_transducer(**kw,decoding_method='greedy_search')
    def recognize(a,target,kind):
        stream=r.create_stream(encode(normalize(target))) if mode=='redux-context' else r.create_stream()
        stream.accept_waveform(16000,a);r.decode_stream(stream)
        return stream.result.text,None,None
load_ms=(time.perf_counter()-t)*1000
rows=[]
for item in items:
    kind=item['kind'];a=item['a']; actual=item['actual']
    pairs=[('positive',actual),('negative',item['wrong'])] if kind!='silence' else [('silence',item['wrong'])]
    cached=None
    for test,target in pairs:
        start=time.perf_counter()
        try:
            if cached is not None:heard,conf,unsupported,ms=cached
            else:
                heard,conf,unsupported=recognize(a,target,kind);ms=(time.perf_counter()-start)*1000
                if mode.endswith('-free'):cached=(heard,conf,unsupported,ms)
            error=None
        except Exception as exc:
            heard='';conf=None;unsupported=None;error=str(exc)[:250];ms=(time.perf_counter()-start)*1000
        # Silence gate identical across engines; report raw hallucinations too.
        silence=bool(np.max(np.abs(a))<.0001)
        accepted=not silence and not unsupported and not error and '[unk]' not in heard and exact(target,heard)
        row=dict(id=item['id'],kind=kind,test=test,target=target,actual=actual,heard=heard,accepted=accepted,
            confidence_min=conf,unsupported=unsupported,error=error,ms=round(ms,2),sha=item['sha'])
        rows.append(row)
        print(json.dumps({k:row[k] for k in ['id','test','accepted','unsupported','error','ms']},ensure_ascii=False),flush=True)
summary=dict(mode=mode,load_ms=round(load_ms,2),dataset_revision=revision)
for kind in ['human','word','sentence','silence']:
    pos=[r for r in rows if r['kind']==kind and r['test']=='positive']
    neg=[r for r in rows if r['kind']==kind and r['test']!='positive']
    valid=[r for r in pos if not r['unsupported'] and not r['error']]
    validn=[r for r in neg if not r['unsupported'] and not r['error']]
    total=sum(len(normalize(r['actual']).split()) for r in valid)
    err=sum(ed(normalize(r['actual']).split(),normalize(r['heard']).split()) for r in valid)
    summary[kind]=dict(positive_total=len(pos),true_accept=sum(r['accepted'] for r in pos),positive_evaluable=len(valid),
        negative_total=len(neg),false_accept=sum(r['accepted'] for r in neg),negative_evaluable=len(validn),
        wer_evaluable=err/total if total else None,raw_silence_text=sum(bool(r['heard'].strip()) for r in neg) if kind=='silence' else None,
        p50_ms=pct([r['ms'] for r in valid],.5),p95_ms=pct([r['ms'] for r in valid],.95))
summary['errors']=sum(bool(r['error']) for r in rows);summary['unsupported']=sum(bool(r['unsupported']) for r in rows)
Path('target-'+mode+'-report.json').write_text(json.dumps({'summary':summary,'rows':rows},ensure_ascii=False,indent=2),encoding='utf8')
print('BENCHMARK_SUMMARY '+json.dumps(summary,ensure_ascii=False),flush=True)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf8') as f:f.write('## '+mode+' — offline target test\n\n'+json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
if summary['errors']: raise SystemExit(2)
