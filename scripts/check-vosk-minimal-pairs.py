"""Minimal-pair diagnostic for the exact AHOJ Vosk model. Offline inference.
Human clips and synthetic controls are scored separately. Same grammar for both
members of a pair. No production changes; confidence is not phoneme accuracy.
"""
import csv, io, json, os, hashlib, random, re, subprocess, tarfile, time, unicodedata, zipfile
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from huggingface_hub import hf_hub_download, HfApi
from vosk import Model, KaldiRecognizer, SetLogLevel
SetLogLevel(-1)
pairs=[
('a/á','pas','pás'),('a/á','dal','dál'),('a/á','rada','ráda'),('a/á','past','pást'),
('i/í','byt','být'),('i/í','vina','vína'),('i/í','žila','žíla'),('i/í','vila','víla'),
('e/é','cele','celé'),('u/ů','dul','důl'),('o/ó','boje','bóje'),
('r/ř','rada','řada'),('r/ř','rez','řez'),('t/d','ten','den'),('s/z','kosa','koza'),
('b/v','být','výt'),('s/š','sál','šál'),('c/č','cela','čela'),
('ending','byl','byla'),('ending','pan','paní'),('ending','návrh','návrhy'),
('ending','dám','dámy'),('ending','dám','dále'),('vowel quality','voda','vada'),('vowel quality','se','si'),
('soft consonant','ty','ti'),('soft consonant','te','tě'),
('homophone control','bít','být'),('homophone control','vír','výr')]
# Homophones test spelling ambiguity, not audible contrasts. Some rare forms may be OOV.
def norm(s):return ' '.join(re.findall(r'[^\W_]+',unicodedata.normalize('NFC',str(s)).lower()))
url='https://huggingface.co/rhasspy/vosk-models/resolve/e7ac2109d134b5f2404ba95389b2fb51916d4cab/cs/vosk-model-small-cs-0.4-rhasspy.zip'
import urllib.request
z=Path('model.zip');urllib.request.urlretrieve(url,z)
assert hashlib.sha256(z.read_bytes()).hexdigest()=='287c3bbefc8ad67b4ab9636eecef3d62acc3719990777d03e226db5a7f19fbda'
with zipfile.ZipFile(z) as f:f.extractall('qa-models')
m=Model('qa-models/vosk-model-small-cs-0.4-rhasspy')
def known(w):return m.vosk_model_find_word(w)>=0
assert known('[unk]')
vocab=sorted(set(w for _,a,b in pairs for w in (a,b) if known(w)))
supported=[(c,a,b) for c,a,b in pairs if known(a) and known(b)]
oov=[dict(category=c,a=a,b=b,missing=[w for w in (a,b) if not known(w)]) for c,a,b in pairs if not(known(a) and known(b))]
print('OOV '+json.dumps(oov,ensure_ascii=False),flush=True)
wanted=set(w for _,a,b in supported for w in (a,b))
items=defaultdict(list); data_errors=[]
def decode(raw):
    p=subprocess.run(['ffmpeg','-v','error','-i','pipe:0','-ar','16000','-ac','1','-f','s16le','pipe:1'],input=raw,stdout=subprocess.PIPE,check=True)
    return p.stdout
# Human clips: public MSWC dev/test. Read metadata and only selected audio,
# with at most one clip per speaker per word and 25 clips/word.
repo='MLCommons/ml_spoken_words';rev=None
try:
    rev=HfApi().dataset_info(repo).sha
    def get(path):return hf_hub_download(repo,path,repo_type='dataset',revision=rev)
    metadata={}
    with tarfile.open(get('data/splits/cs/splits.tar.gz')) as t:
        for member in t:
            split=Path(member.name).stem
            if not member.isfile() or split not in ('dev','test'):continue
            for line in csv.reader(io.TextIOWrapper(t.extractfile(member),encoding='utf-8-sig')):
                if len(line)!=5:continue
                link,word,valid,spk,gender=line;word=norm(word)
                if word not in wanted or valid.strip().lower() not in ('true','1','yes') or spk in ('','NA'):continue
                key=Path('_'.join(link.split('/'))).stem
                metadata[key]=(word,spk,split)
    print('HUMAN_METADATA',len(metadata),flush=True)
    seen=defaultdict(set)
    for split in ('test','dev'):
        base='data/wav/cs/'+split
        n=int(Path(get(base+'/n_files.txt')).read_text().strip())
        for i in range(n):
            with tarfile.open(get(base+'/audio/'+str(i)+'.tar.gz')) as t:
                for member in t:
                    if not member.isfile():continue
                    key=Path(member.name).stem; meta=metadata.get(key)
                    if not meta:continue
                    w,spk,sp=meta
                    if sp!=split or spk in seen[w] or len(seen[w])>=25:continue
                    raw=t.extractfile(member).read()
                    audio=decode(raw)
                    if len(audio)<1600:continue
                    items[w].append(dict(id=key,source='human',speaker=spk,pcm=audio))
                    seen[w].add(spk)
            print('HUMAN_ARCHIVE',split,i,{w:len(seen[w]) for w in sorted(wanted)},flush=True)
except Exception as e:
    data_errors.append(str(e)[:350]);print('HUMAN_DATA_ERROR',data_errors[-1],flush=True)
# synthetic control: different speed and pitch, not independent human speakers.
for w in sorted(wanted):
    for speed in (115,145,175,205):
        for pitch in (40,60):
            raw=subprocess.check_output(['espeak-ng','-v','cs','-s',str(speed),'-p',str(pitch),'--stdout',w])
            items[w].append(dict(id=f'syn-{w}-{speed}-{pitch}',source='synthetic',speaker=None,pcm=decode(raw)))
def dist(a,b):
    d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        e=[i]
        for j,y in enumerate(b,1):e.append(min(d[j]+1,e[-1]+1,d[j-1]+(x!=y)))
        d=e
    return d[-1]
def gram(a,b,n):
    # Identical list for either expected word, avoiding forced target acceptance.
    rest=sorted((w for w in vocab if w not in (a,b)),key=lambda w:(min(dist(w,a),dist(w,b)),w))
    return [a,b]+rest[:n-2]+['[unk]']
def recog(pcm,g):
    start=time.perf_counter();r=KaldiRecognizer(m,16000,json.dumps(g,ensure_ascii=False));r.SetWords(True)
    texts=[];conf=[]
    for i in range(0,len(pcm),3200):
        if r.AcceptWaveform(pcm[i:i+3200]):
            q=json.loads(r.Result());texts.append(q.get('text',''));conf.extend(w['conf'] for w in q.get('result',[]))
    q=json.loads(r.FinalResult());texts.append(q.get('text',''));conf.extend(w['conf'] for w in q.get('result',[]))
    return ' '.join(texts).strip(),min(conf) if conf else 0,round((time.perf_counter()-start)*1000,3)
rows=[]
for cat,a,b in supported:
    for n in (2,8,24):
        g=gram(a,b,n)
        for actual,other in [(a,b),(b,a)]:
            for x in items[actual]:
                heard,c,ms=recog(x['pcm'],g)
                rows.append(dict(category=cat,pair=[a,b],n=n,source=x['source'],id=x['id'],actual=actual,other=other,heard=heard,conf=c,ms=ms,
                    sha=hashlib.sha256(x['pcm']).hexdigest()))
        # Unrelated speech negatives for each pair; same fixed grammar.
        pool=sorted(w for w in wanted if w not in (a,b))
        random.Random(a+'|'+b).shuffle(pool)
        for w in pool[:8]:
            for source in ('human','synthetic'):
                x=next((x for x in items[w] if x['source']==source),None)
                if x:
                    heard,c,ms=recog(x['pcm'],g)
                    rows.append(dict(category=cat,pair=[a,b],n=n,source=source,id=x['id'],actual=w,other=None,heard=heard,conf=c,ms=ms,
                        sha=hashlib.sha256(x['pcm']).hexdigest()))
def score(rs,t):
    pos=[r for r in rs if r['other'] is not None];neg=[r for r in rs if r['other'] is None]
    correct=sum(r['heard']==r['actual'] and r['conf']>=t for r in pos)
    swap=sum(r['heard']==r['other'] and r['conf']>=t for r in pos)
    false=sum(r['heard'] in r['pair'] and r['conf']>=t for r in neg)
    return dict(n=len(pos),correct=correct,swap=swap,rejected=len(pos)-correct-swap,
        unrelated_n=len(neg),unrelated_false=false,
        correct_rate=round(correct/len(pos),4) if pos else None,
        swap_rate=round(swap/len(pos),4) if pos else None,
        unrelated_false_rate=round(false/len(neg),4) if neg else None)
configs=[]
for source in ('human','synthetic'):
    for n in (2,8,24):
        for t in (0,.5,.75,.9):
            rs=[r for r in rows if r['source']==source and r['n']==n and r['category']!='homophone control']
            configs.append(dict(source=source,grammar=n,threshold=t,**score(rs,t)))
detail=[]
for cat,a,b in supported:
    for source in ('human','synthetic'):
        rs=[r for r in rows if r['source']==source and r['n']==24 and r['pair']==[a,b]]
        detail.append(dict(category=cat,pair=[a,b],source=source,**score(rs,.5),
            directions=[dict(actual=w,**score([r for r in rs if r['actual']==w and r['other'] is not None],.5)) for w in (a,b)],
            high_confusion=sum(r['other'] is not None and r['heard']==r['other'] and r['conf']>=.95 for r in rs)))
summary=dict(model_sha='287c3bbefc8ad67b4ab9636eecef3d62acc3719990777d03e226db5a7f19fbda',dataset_revision=rev,
    human_errors=data_errors,coverage={w:dict(Counter(x['source'] for x in items[w])) for w in sorted(wanted)},
    oov=oov,pairs_supported=len(supported),recognitions=len(rows),configs=configs,detail=detail)
Path('vosk-minimal-pairs-report.json').write_text(json.dumps({'summary':summary,'rows':rows},ensure_ascii=False,indent=2))
print('MINIMAL_PAIR_SUMMARY '+json.dumps(summary,ensure_ascii=False),flush=True)
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
        f.write('## Minimal pair diagnostic\n\nHuman and synthetic results separately. OOV and homophones are not speech failures.\n\n')
        f.write('| Pair | Source | Correct | Swapped | Rejected | Unrelated false |\n|---|---|---:|---:|---:|---:|\n')
        for d in detail:f.write(f"| {' / '.join(d['pair'])} | {d['source']} | {d['correct']}/{d['n']} | {d['swap']} | {d['rejected']} | {d['unrelated_false']}/{d['unrelated_n']} |\n")
