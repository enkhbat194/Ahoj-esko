"""Vosk context calibration. Separate tuning/holdout; human clips + synthetic controls.
No production changes. Never report STT confidence as pronunciation accuracy.
"""
import ast, json, hashlib, math, random, re, subprocess, time, unicodedata, urllib.request, zipfile, os
from pathlib import Path
from collections import Counter
import numpy as np
import pyarrow.parquet as pq
from huggingface_hub import hf_hub_download, HfApi
from vosk import Model, KaldiRecognizer, SetLogLevel

SetLogLevel(-1)
def norm(s): return ' '.join(re.findall(r'[^\W_]+',unicodedata.normalize('NFC',str(s)).lower()))
def dist(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        e=[i]
        for j,y in enumerate(b,1): e.append(min(d[j]+1,e[-1]+1,d[j-1]+(x!=y)))
        d=e
    return d[-1]
def pct(a,q): return round(sorted(a)[math.ceil(len(a)*q)-1],2) if a else None
def pcm(raw):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],input=raw,stdout=subprocess.PIPE,check=True).stdout,dtype='<f4').copy()
def synth(s,speed=145):
    return pcm(subprocess.check_output(['espeak-ng','-v','cs','-s',str(speed),'--stdout',s]))
src=Path('scripts/benchmark-vosk-only.mjs').read_text()
def literal(n):return ast.literal_eval(re.search(r'const '+n+r' = (.*);',src).group(1))
words,sentences=map(literal,['words','sentences'])
pairs={'pás':'pas','pas':'pás','být':'byt','byt':'být','řada':'rada','rada':'řada','ano':'ne','ne':'ano','ahoj':'ano','voda':'vada','rada':'řada','čaj':'caj','dům':'dum','mám':'mam'}
url='https://huggingface.co/rhasspy/vosk-models/resolve/e7ac2109d134b5f2404ba95389b2fb51916d4cab/cs/vosk-model-small-cs-0.4-rhasspy.zip'
z=Path('model.zip');urllib.request.urlretrieve(url,z)
assert hashlib.sha256(z.read_bytes()).hexdigest()=='287c3bbefc8ad67b4ab9636eecef3d62acc3719990777d03e226db5a7f19fbda'
with zipfile.ZipFile(z) as f:f.extractall('qa-models')
model=Model('qa-models/vosk-model-small-cs-0.4-rhasspy')
def supported(s):return bool(norm(s)) and all(model.vosk_model_find_word(w)>=0 for w in norm(s).split())
assert model.vosk_model_find_word('[unk]')>=0
course=json.loads(Path('public/cesky-reading-uiux/a0-curriculum.json').read_text())
course_phrases=[]
def walk(x):
    if isinstance(x,dict):
        for k,v in x.items():
            if k in ('cz','text_cs','expected_cs','example_cs','answer_cs') and isinstance(v,str):course_phrases.append(norm(v))
            else:walk(v)
    elif isinstance(x,list):
        for v in x:walk(v)
walk(course)
course_phrases=sorted(set(filter(None,course_phrases)))
course_words=sorted(set(w for t in course_phrases for w in t.split()))
coverage={'course_phrases':len(course_phrases),'supported_phrases':sum(supported(s) for s in course_phrases),
    'course_words':len(course_words),'supported_words':sum(supported(s) for s in course_words),
    'oov_words':[w for w in course_words if not supported(w)]}
print('A0_COVERAGE '+json.dumps(coverage,ensure_ascii=False),flush=True)
items=[]; rng=random.Random(20261204)
def add(id,text,a,source,group):
    text=norm(text)
    if not text or not len(a):return
    a=np.asarray(a,dtype=np.float32); peak=np.max(np.abs(a))
    if 0<peak<.1:a=a*min(10,.2/peak)
    items.append({'id':id,'text':text,'a':a,'source':source,'group':group,'kind':'word' if len(text.split())==1 else 'sentence'})
# Public human speech: use supplied word timestamps, not Vosk-generated cuts.
try:
    api=HfApi(); info=api.dataset_info('classla/ParlaSpeech-CZ'); rev=info.sha
    paths=sorted(x.rfilename for x in info.siblings if x.rfilename.endswith('.parquet'))
    if not paths:raise RuntimeError('no parquet files')
    print('PARLA_SOURCE',rev,paths[0],flush=True)
    for path in paths[:2]:
        f=hf_hub_download('classla/ParlaSpeech-CZ',path,repo_type='dataset',revision=rev)
        pf=pq.ParquetFile(f)
        cols=['audio','text','words','Speaker_ID','id']
        counts=Counter(x['kind'] for x in items if x['source']=='human')
        for batch in pf.iter_batches(batch_size=16,columns=cols):
            for row in batch.to_pylist():
                if counts['word']>=100 and counts['sentence']>=100:break
                raw=row['audio']['bytes']; text=row['text']; bounds=row['words']
                if not raw or not bounds:continue
                a=pcm(raw); speaker=str(row['Speaker_ID'] or row['id'])
                # Pick non-overlapping clips with explicit corpus boundary annotations.
                for n in (1,3):
                    kind='word' if n==1 else 'sentence'
                    if counts[kind]>=100 or len(bounds)<n:continue
                    for k in range(0,len(bounds)-n+1,n):
                        seq=bounds[k:k+n]; start=int(seq[0]['char_s']); end=int(seq[-1]['char_e'])
                        if not 0<=start<end<=len(text):continue
                        t=norm(text[start:end]); s=float(seq[0]['time_s']); e=float(seq[-1]['time_e'])
                        if len(t.split())!=n or not .18<=e-s<=4.5 or not 0<=s<e<=len(a)/16000+.03:continue
                        if not supported(t) or sum(x['text']==t and x['source']=='human' for x in items)>=2:continue
                        clip=a[max(0,int(s*16000)):min(len(a),int(e*16000))]
                        add('human-'+str(row['id'])+'-'+str(k)+'-'+str(n),t,clip,'human',speaker);counts[kind]+=1;break
            if counts['word']>=100 and counts['sentence']>=100:break
        if counts['word']>=100 and counts['sentence']>=100:break
    print('HUMAN_CUTS',dict(counts),flush=True)
except Exception as e:
    print('HUMAN_CORPUS_ERROR',str(e)[:500],flush=True)
# Independent synthetic control; all speeds of a given text share its group.
syn_words=list(dict.fromkeys(norm(t) for t in words+list(pairs)+course_words[:75] if supported(t)))
syn_sent=list(dict.fromkeys(norm(t) for t in sentences+course_phrases[:40] if supported(t) and len(norm(t).split())>1))
for kind,ts in [('word',syn_words),('sentence',syn_sent)]:
    for t in ts:
        for speed in (125,175):add('syn-'+str(speed)+'-'+t,t,synth(t,speed),'synthetic',t)
# Include all human texts as alternative vocabulary, not target-only grammar.
pool_words=sorted(set(course_words+words+[w for x in items for w in x['text'].split()]))
pool_words=[w for w in pool_words if supported(w)]
pool_phrases=sorted(set(syn_sent+[x['text'] for x in items if x['kind']=='sentence']))
def nearest(t,pool,n):
    return sorted((s for s in pool if s!=t),key=lambda s:(dist(t,s),abs(len(t)-len(s)),s))[:n]
def grammar(t,kind,n):
    pool=pool_words if kind=='word' else pool_phrases
    near=nearest(t,pool,n-1)
    if kind=='word' and pairs.get(t) and supported(pairs[t]) and pairs[t]!=t:
        near=list(dict.fromkeys([pairs[t]]+near))[:n-1]
    if kind=='sentence':
        ws=t.split()
        variants=[' '.join(ws[:-1]),' '.join(ws[1:]),' '.join(ws[::-1])]
        near=list(dict.fromkeys([v for v in variants if v and v!=t and supported(v)]+near))[:n-1]
    return [t]+near+['[unk]']
def recognize(a,g):
    t=time.perf_counter(); r=KaldiRecognizer(model,16000,json.dumps(g,ensure_ascii=False));r.SetWords(True)
    raw=(np.clip(a,-1,32767/32768)*32768).astype('<i2').tobytes()
    texts=[];conf=[]
    for i in range(0,len(raw),8000):
        if r.AcceptWaveform(raw[i:i+8000]):
            v=json.loads(r.Result());texts.append(v.get('text',''));conf.extend(w['conf'] for w in v.get('result',[]))
    v=json.loads(r.FinalResult());texts.append(v.get('text',''));conf.extend(w['conf'] for w in v.get('result',[]))
    return ' '.join(texts).strip(),min(conf) if conf else 0,round((time.perf_counter()-t)*1000,3)
# Stable grouped holdout, disjoint human speakers if corpus metadata available.
groups=sorted(set((x['source'],x['group']) for x in items))
splits={}
for source in ('human','synthetic'):
    gs=[g for g in groups if g[0]==source];rng.shuffle(gs)
    cut=max(1,int(len(gs)*.6))
    for g in gs:splits[g]='tune' if g in gs[:cut] else 'holdout'
rows=[]
for n in (8,24,64):
    for x in items:
        a=x['a']; t=x['text'];kind=x['kind'];pool=pool_words if kind=='word' else pool_phrases
        if not supported(t):continue
        hard=nearest(t,pool,1)
        if kind=='word' and pairs.get(t) and supported(pairs[t]):hard=[pairs[t]]
        other=random.Random(x['id']).choice([s for s in pool if s!=t])
        trials=[('positive',t,a),('hard_negative',hard[0],a),('random_negative',other,a)] if hard else [('positive',t,a),('random_negative',other,a)]
        if kind=='sentence':
            ws=t.split()
            if len(ws)>1 and supported(' '.join(ws[:-1])):trials.append(('partial_target',' '.join(ws[:-1]),a))
        for test,target,data in trials:
            heard,c,ms=recognize(data,grammar(target,kind,n))
            rows.append(dict(n=n,source=x['source'],split=splits[(x['source'],x['group'])],kind=kind,test=test,target=target,actual=t,heard=heard,
                match=norm(heard)==target and '[unk]' not in heard,conf=c,ms=ms))
    # Out-of-grammar noise and silence tests, not included in positive rates.
    for split in ('tune','holdout'):
        for i in range(20):
            target=pool_words[i%len(pool_words)];r=np.random.default_rng(i+(100 if split=='holdout' else 0))
            a=np.zeros(16000,dtype=np.float32) if i<10 else r.normal(0,.015,16000).astype(np.float32)
            heard,c,ms=recognize(a,grammar(target,'word',n))
            rows.append(dict(n=n,source='noise',split=split,kind='word',test='silence' if i<10 else 'noise',target=target,actual='',heard=heard,match=norm(heard)==target and '[unk]' not in heard,conf=c,ms=ms))
def metric(rs,threshold):
    pos=[r for r in rs if r['test']=='positive'];neg=[r for r in rs if r['test']!='positive']
    acc=lambda r:r['match'] and r['conf']>=threshold
    return dict(pos=len(pos),accepted=sum(map(acc,pos)),neg=len(neg),false_accept=sum(map(acc,neg)),
        tar=sum(map(acc,pos))/len(pos) if pos else None,far=sum(map(acc,neg))/len(neg) if neg else None,
        p95_ms=pct([r['ms'] for r in pos],.95))
configs=[]
for n in (8,24,64):
    for threshold in (0,.5,.65,.75,.85,.9,.95,.98):
        r=[x for x in rows if x['n']==n]
        configs.append(dict(n=n,threshold=threshold,tune=metric([x for x in r if x['split']=='tune'],threshold),
            holdout=metric([x for x in r if x['split']=='holdout'],threshold)))
# Select solely on tuning set; don't choose using holdout.
eligible=[c for c in configs if c['tune']['far'] is not None and c['tune']['far']<=.02 and c['tune']['tar'] is not None]
best=max(eligible,key=lambda c:(c['tune']['tar'],-c['tune']['far'],-c['tune']['p95_ms'])) if eligible else None
breakdown={}
if best:
    for source in ('human','synthetic','noise'):
        for kind in ('word','sentence'):
            for split in ('tune','holdout'):
                rs=[r for r in rows if r['n']==best['n'] and r['source']==source and r['kind']==kind and r['split']==split]
                breakdown['/'.join((source,kind,split))]=metric(rs,best['threshold'])
    breakdown['holdout_hard_negatives']=metric([r for r in rows if r['n']==best['n'] and r['split']=='holdout' and r['test']=='hard_negative'],best['threshold'])
summary=dict(coverage=coverage,counts=dict(Counter(x['source']+'/'+x['kind'] for x in items)),groups=dict(Counter(g[0] for g in groups)),
    configs=configs,best=best,breakdown=breakdown,recognitions=len(rows),
    status='candidate_only' if best else 'no_configuration_meets_tuning_FAR')
summary['human_holdout_valid']=bool(best and all(breakdown.get('human/'+k+'/holdout',{}).get('pos',0)>=20 for k in ('word','sentence')))
summary['meets_holdout_gate']=bool(best and summary['human_holdout_valid'] and all((breakdown['human/'+k+'/holdout']['tar'] or 0)>=.95 and (breakdown['human/'+k+'/holdout']['far'] or 0)<=.02 for k in ('word','sentence')) and best['holdout']['far']<=.02)
Path('vosk-calibration-report.json').write_text(json.dumps({'summary':summary,'rows':rows},ensure_ascii=False,indent=2))
print('CALIBRATION_SUMMARY '+json.dumps(summary,ensure_ascii=False),flush=True)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:f.write('## Vosk calibration candidate\n\n'+json.dumps({k:v for k,v in summary.items() if k!='configs'},ensure_ascii=False,indent=2))
