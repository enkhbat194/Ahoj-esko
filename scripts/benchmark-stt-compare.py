"""AHOJ independent speech recognizer benchmark; no target prompts.
Corpus is extracted from the previous Vosk benchmark, not re-authored.
Cloud adapters are opt-in: credentials alone never trigger a paid run.
"""
import argparse, ast, hashlib, json, math, os, re, subprocess, tempfile, time, unicodedata
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--engine', choices=['tiny','base','google','scribe'], required=True)
p.add_argument('--allow-paid', action='store_true')
args = p.parse_args()
engine = args.engine
if engine in ('google','scribe') and not args.allow_paid:
    raise SystemExit('Cloud benchmark requires explicit --allow-paid')
source = Path('scripts/benchmark-vosk-only.mjs').read_text(encoding='utf8')
def literal(name):
    return ast.literal_eval(re.search(r'const '+name+r' = (.*);', source).group(1))
words, sentences, speeds, wrong_for = map(literal, ['words','sentences','speeds','wrongFor'])
def tokens(text):
    return re.findall(r'[^\W_]+', unicodedata.normalize('NFC', text).lower(), flags=re.UNICODE)
def exact(a,b):
    return bool(tokens(a)) and tokens(a)==tokens(b)
def edits(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        e=[i]
        for j,y in enumerate(b,1):
            e.append(min(d[j]+1,e[-1]+1,d[j-1]+(x!=y)))
        d=e
    return d[-1]
def pct(xs,q):
    return round(sorted(xs)[math.ceil(len(xs)*q)-1],2) if xs else None
t=time.perf_counter()
if engine in ('tiny','base'):
    import numpy as np
    from faster_whisper import WhisperModel
    model=WhisperModel(engine,device='cpu',compute_type='int8',cpu_threads=4,num_workers=1)
    def recognize(pcm,wav):
        audio=np.frombuffer(pcm,dtype='<f4').copy()
        segments,_=model.transcribe(audio,language='cs',task='transcribe',beam_size=5,
            temperature=0,condition_on_previous_text=False,vad_filter=False)
        return ' '.join(s.text.strip() for s in segments).strip()
elif engine=='google':
    from google.cloud import speech_v2
    project=os.environ['GOOGLE_CLOUD_PROJECT']
    client=speech_v2.SpeechClient(client_options={'api_endpoint':'europe-west4-speech.googleapis.com'})
    def recognize(pcm,wav):
        config=speech_v2.RecognitionConfig(auto_decoding_config=speech_v2.AutoDetectDecodingConfig(),
            language_codes=['cs-CZ'],model='chirp_2')
        req=speech_v2.RecognizeRequest(recognizer=f'projects/{project}/locations/europe-west4/recognizers/_',
            config=config,content=wav)
        return ' '.join(r.alternatives[0].transcript for r in client.recognize(request=req,timeout=30).results if r.alternatives)
else:
    import requests
    key=os.environ['ELEVENLABS_API_KEY']
    def recognize(pcm,wav):
        response=requests.post('https://api.elevenlabs.io/v1/speech-to-text',
            headers={'xi-api-key':key},files={'file':('sample.wav',wav,'audio/wav')},
            data={'model_id':'scribe_v3','language_code':'ces','tag_audio_events':'false','diarize':'false'},timeout=45)
        response.raise_for_status()
        return response.json()['text']
load_ms=round((time.perf_counter()-t)*1000,2)
rows=[]
def run(id,kind,text,speed,pcm,wav,wrong=None):
    start=time.perf_counter()
    try:
        heard=recognize(pcm,wav); error=None
    except Exception as exc:
        heard=''; error=type(exc).__name__ # never print keys, request bodies or credentials
    ms=round((time.perf_counter()-start)*1000,2)
    row=dict(id=id,kind=kind,expected=text,speed=speed,heard=heard,wrong=wrong,
        correct=exact(text,heard),ms=ms,error=error,pcm_sha256=hashlib.sha256(pcm).hexdigest(),
        seconds=len(pcm)/64000)
    rows.append(row)
    print(json.dumps({k:row[k] for k in ['id','correct','ms','error']},ensure_ascii=False),flush=True)
def to_pcm(wav):
    return subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],
        input=wav,stdout=subprocess.PIPE,check=True).stdout
def pcm_wav(pcm):
    return subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','16000','-ac','1','-i','pipe:0',
        '-c:a','pcm_s16le','-f','wav','pipe:1'],input=pcm,stdout=subprocess.PIPE,check=True).stdout
for kind, texts in [('word',words),('sentence',sentences)]:
    for i,text in enumerate(texts):
        for speed in speeds:
            raw=subprocess.check_output(['espeak-ng','-v','cs','-s',str(speed),'--stdout',text])
            pcm=to_pcm(raw)
            run(f'{kind}-{i}-{speed}',kind,text,speed,pcm,pcm_wav(pcm),
                wrong_for.get(text,words[(i+1)%len(words)]) if kind=='word' else None)
for i,seconds in enumerate([.5,1,2,3,4]):
    pcm=bytes(int(seconds*64000))
    run(f'silence-{i}','silence','',None,pcm,pcm_wav(pcm))
w=[r for r in rows if r['kind']=='word']; s=[r for r in rows if r['kind']=='sentence']
silence=[r for r in rows if r['kind']=='silence']; spoken=w+s
prefix=[i<len(tokens(r['heard'])) and tokens(r['heard'])[i]==v for r in s for i,v in enumerate(tokens(r['expected'])[:2])]
ms=[r['ms'] for r in spoken if not r['error']]
summary=dict(engine=engine,synthetic=True,load_ms=load_ms,recognitions=len(spoken),
    word_exact=sum(r['correct'] for r in w),word_total=len(w),
    sentence_exact=sum(r['correct'] for r in s),sentence_total=len(s),
    reading_prefix_correct=sum(prefix),reading_prefix_total=len(prefix),
    paired_wrong_accept=sum(exact(r['wrong'],r['heard']) for r in w),paired_wrong_total=len(w),
    other_vocab_word=sum(not r['correct'] and any(exact(v,r['heard']) for v in words) for r in w),
    word_error_rate=sum(edits(tokens(r['expected']),tokens(r['heard'])) for r in spoken)/sum(len(tokens(r['expected'])) for r in spoken),
    silence_hallucinations=sum(bool(tokens(r['heard'])) for r in silence),silence_total=len(silence),
    errors=sum(bool(r['error']) for r in rows),p50_ms=pct(ms,.5),p95_ms=pct(ms,.95),
    cpu_threads=4 if engine in ('tiny','base') else None)
report={'summary':summary,'rows':rows}
out=Path(f'stt-{engine}-report.json')
out.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('BENCHMARK_SUMMARY '+json.dumps(summary,ensure_ascii=False),flush=True)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf8') as f:
        f.write('## '+engine+' — synthetic speech, CPU/API batch, not iPhone QA\n\n')
        f.write('\n'.join('- '+k+': '+str(v) for k,v in summary.items())+'\n')
# Gate is reported separately from execution failures; preserve all measurements.
if summary['errors']:
    raise SystemExit(2)
