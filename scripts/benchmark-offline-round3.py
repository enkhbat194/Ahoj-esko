"""AHOJ offline Czech ASR round 3. No target hints. Human FLEURS + synthetic control.
CPU batch benchmark; not proof of iOS/PWA latency. No paid API.
"""
import argparse, ast, hashlib, json, math, os, re, subprocess, time, unicodedata, random, resource, importlib.metadata
from pathlib import Path
import numpy as np
from huggingface_hub import hf_hub_download, snapshot_download
import pyarrow.parquet as pq

p=argparse.ArgumentParser()
p.add_argument('--engine', choices=['parakeet-v3','wav2vec2-cs','parakeet-redux'], required=True)
args=p.parse_args(); engine=args.engine
def tokens(t): return re.findall(r'[^\W_]+',unicodedata.normalize('NFC',str(t)).lower(),flags=re.UNICODE)
def exact(a,b): return bool(tokens(a)) and tokens(a)==tokens(b)
def edits(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        e=[i]
        for j,y in enumerate(b,1): e.append(min(d[j]+1,e[-1]+1,d[j-1]+(x!=y)))
        d=e
    return d[-1]
def pct(a,q): return round(sorted(a)[math.ceil(len(a)*q)-1],2) if a else None
def pcm(raw):
    return subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=raw,stdout=subprocess.PIPE,check=True).stdout
source=Path('scripts/benchmark-vosk-only.mjs').read_text(encoding='utf8')
def literal(n): return ast.literal_eval(re.search(r'const '+n+r' = (.*);',source).group(1))
words,sentences,speeds,wrong_for=map(literal,['words','sentences','speeds','wrongFor'])

# Pinned public Czech FLEURS test split. Sample unique sentence IDs, same subset for every model.
revision='86d16aee3bf3cff25a23a354882b8e36a721f9b1'
f=hf_hub_download(repo_id='google/fleurs',repo_type='dataset',revision=revision,filename='cs_cz/test-00000-of-00001.parquet')
table=pq.read_table(f)
print('FLEURS columns',table.column_names,'rows',table.num_rows,flush=True)
ids=table['id'].to_pylist() if 'id' in table.column_names else list(range(table.num_rows))
order=list(range(table.num_rows)); random.Random(20261204).shuffle(order)
selected=[]; seen=set()
for i in order:
    if str(ids[i]) in seen: continue
    selected.append(i); seen.add(str(ids[i]))
    if len(selected)==100: break
if len(selected)<100: raise RuntimeError('Insufficient unique FLEURS utterances')
items=[]
for i in selected:
    row=table.slice(i,1).to_pylist()[0]
    text=row.get('raw_transcription') or row.get('transcription')
    audio=row['audio']
    if not text or not audio.get('bytes'): raise RuntimeError('Invalid FLEURS row '+str(i))
    items.append(dict(id='human-'+str(i),kind='human',expected=text,pcm=pcm(audio['bytes']),speaker_gender=row.get('gender')))
del table
for kind,texts in [('word',words),('sentence',sentences)]:
    for i,text in enumerate(texts):
        for speed in speeds:
            wav=subprocess.check_output(['espeak-ng','-v','cs','-s',str(speed),'--stdout',text])
            items.append(dict(id=f'{kind}-{i}-{speed}',kind=kind,expected=text,pcm=pcm(wav),wrong=wrong_for.get(text,words[(i+1)%len(words)]) if kind=='word' else None))
for i,d in enumerate([.5,1,2,3,4]):
    items.append(dict(id=f'silence-{i}',kind='silence',expected='',pcm=bytes(int(d*64000))))

# Download once; inference is entirely local on CPU.
if engine.startswith('parakeet'):
    import sherpa_onnx
    suffix='v3' if engine=='parakeet-v3' else 'redux'
    repo='csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-'+suffix+'-int8'
    files=['encoder.int8.onnx','decoder.int8.onnx','joiner.int8.onnx','tokens.txt']
    folder=Path(snapshot_download(repo_id=repo,allow_patterns=files))
    model_bytes=sum((folder/f).stat().st_size for f in files)
    model_revision=folder.name
    t=time.perf_counter()
    r=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=str(folder/files[0]),decoder=str(folder/files[1]),
        joiner=str(folder/files[2]),tokens=str(folder/files[3]),model_type='nemo_transducer',
        num_threads=4,provider='cpu',decoding_method='greedy_search')
    load_ms=(time.perf_counter()-t)*1000
    def recognize(a):
        stream=r.create_stream();stream.accept_waveform(16000,a);r.decode_stream(stream)
        return stream.result.text
else:
    import torch
    from transformers import AutoProcessor,AutoModelForCTC
    torch.set_num_threads(4)
    repo='facebook/wav2vec2-base-10k-voxpopuli-ft-cs'
    folder=Path(snapshot_download(repo_id=repo,allow_patterns=['*.json','*.bin','*.safetensors']))
    model_revision=folder.name
    model_bytes=sum(x.stat().st_size for x in folder.iterdir() if x.suffix in ('.bin','.safetensors'))
    t=time.perf_counter()
    processor=AutoProcessor.from_pretrained(str(folder),local_files_only=True)
    model=AutoModelForCTC.from_pretrained(str(folder),local_files_only=True).eval()
    load_ms=(time.perf_counter()-t)*1000
    def recognize(a):
        inputs=processor(a,sampling_rate=16000,return_tensors='pt')
        with torch.inference_mode(): logits=model(**inputs).logits
        return processor.batch_decode(logits.argmax(dim=-1))[0]

rows=[]
for item in items:
    data=item.pop('pcm')
    a=np.frombuffer(data,dtype='<f4').copy()
    # Apply same conservative peak gain to all engines, excluding silence. Record raw and processed hashes.
    peak=float(np.max(np.abs(a))) if len(a) else 0.0
    if peak>0 and peak<.1: a*=min(10,.2/peak)
    start=time.perf_counter()
    try: heard=recognize(a); error=None
    except Exception as exc: heard='';error=type(exc).__name__+': '+str(exc)[:250]
    ms=(time.perf_counter()-start)*1000
    row={**item,'heard':heard,'correct':exact(item['expected'],heard),'ms':round(ms,2),'error':error,
        'seconds':len(a)/16000,'raw_sha256':hashlib.sha256(data).hexdigest(),'pcm_sha256':hashlib.sha256(a.tobytes()).hexdigest()}
    rows.append(row)
    print(json.dumps({k:row[k] for k in ['id','correct','ms','error']},ensure_ascii=False),flush=True)
def summary(group):
    rs=[r for r in rows if r['kind']==group]; ms=[r['ms'] for r in rs if not r['error']]
    n=sum(len(tokens(r['expected'])) for r in rs)
    e=sum(edits(tokens(r['expected']),tokens(r['heard'])) for r in rs)
    return dict(n=len(rs),exact=sum(r['correct'] for r in rs),wer=e/n if n else None,p50_ms=pct(ms,.5),p95_ms=pct(ms,.95),
        audio_seconds=round(sum(r['seconds'] for r in rs),2),rtf=round(sum(r['ms'] for r in rs)/1000/sum(r['seconds'] for r in rs),4),
        errors=sum(bool(r['error']) for r in rs))
w=[r for r in rows if r['kind']=='word']; s=[r for r in rows if r['kind']=='sentence']; silence=[r for r in rows if r['kind']=='silence']
prefix=[i<len(tokens(r['heard'])) and tokens(r['heard'])[i]==v for r in s for i,v in enumerate(tokens(r['expected'])[:2])]
result=dict(engine=engine,model_repo=repo,model_revision=model_revision,model_bytes=model_bytes,load_ms=round(load_ms,2),
    peak_rss_mb=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,2),
    cpu_threads=4,dataset_revision=revision,human=summary('human'),synthetic_word=summary('word'),synthetic_sentence=summary('sentence'),
    reading_prefix_correct=sum(prefix),reading_prefix_total=len(prefix),paired_wrong_accept=sum(exact(r['wrong'],r['heard']) for r in w),
    paired_wrong_total=len(w),silence_hallucinations=sum(bool(tokens(r['heard'])) for r in silence),silence_total=len(silence),
    errors=sum(bool(r['error']) for r in rows))
out=Path(f'offline-{engine}-report.json')
out.write_text(json.dumps({'summary':result,'rows':rows},ensure_ascii=False,indent=2),encoding='utf8')
print('BENCHMARK_SUMMARY '+json.dumps(result,ensure_ascii=False),flush=True)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf8') as f: f.write('## '+engine+' CPU batch / Czech human + synthetic\n\n'+json.dumps(result,ensure_ascii=False,indent=2)+'\n')
if result['errors']: raise SystemExit(2)
