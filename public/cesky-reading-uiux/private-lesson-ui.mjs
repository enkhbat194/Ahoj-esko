import {inspectLessonPack,selectDraftLesson,evaluateObjective} from './lesson-data-adapter.mjs?v=mic2';
import {groupAlphabet} from './course-dashboard.mjs?v=coach2';
import {resolveTarget} from './prak-target.mjs';
import {practiceFeedback} from './prak-feedback.mjs';
import {capturePrak,assessBlob,loadPrak,decodeRecordedPCM} from './prak-capture.mjs?v=speech3';
import {isCourseVoskReady,loadCourseVosk,recognizeCoursePCM} from './course-vosk.mjs?v=speech3';
import {cachedCourseAudio,loadCourseAudio,installCourseAudio,findCourseAudio,ensureCourseAudio,watchCourseAudio} from './lesson-audio-store.mjs?v=2';

export const speechWords = text => String(text??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)??[];
export function alignSpeech(expected,heard){
 const a=speechWords(expected),b=speechWords(heard), d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)d[i][j]=a[i]===b[j]?1+d[i+1][j+1]:Math.max(d[i+1][j],d[i][j+1]);
 const matched=[];let i=0,j=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){matched.push(i++);j++}else if(d[i+1][j]>=d[i][j+1])i++;else j++}
 return {words:a,matched,exact:a.length>0&&a.length===b.length&&a.every((v,k)=>v===b[k])};
}

// Private, opt-in view in the existing AHOJ page; no corpus upload or mastery writes.
export function mountPrivateLesson(root=document.body,{showLaunch=true,progress=null}={}){
 const el=(tag,txt='',cls='')=>{const x=document.createElement(tag);x.textContent=txt;x.className=cls;return x};
 const dialog=el('dialog','','ah-private');dialog.setAttribute('aria-label','AHOJ хувийн сургалтын туршилт');root.append(dialog);
 const style=el('style');style.textContent=`.ah-private{box-sizing:border-box;width:min(100%,430px);height:100dvh;max-height:100dvh;max-width:100%;margin:auto;padding:env(safe-area-inset-top) 16px env(safe-area-inset-bottom);border:0;background:radial-gradient(ellipse at 85% 8%,#1c392b 0%,transparent 49%),radial-gradient(ellipse at 0% 80%,#14271d 0%,transparent 50%),#080d0b;color:#f0f6f2;font:16px -apple-system,BlinkMacSystemFont,system-ui;border-radius:0;overflow:hidden}.ah-private[open]{display:flex;flex-direction:column;gap:10px}.ah-private::backdrop{background:#070e0ac9}.ah-private *{box-sizing:border-box}.ah-private h2{font-size:22px;margin:4px 0;line-height:1.2}.ah-private p{margin:6px 0;line-height:1.35;overflow-wrap:anywhere}.ah-private button,.ah-private select,.ah-private input{font:inherit;min-height:44px;max-width:100%;border:1px solid #b6edcd35;border-radius:16px;background:linear-gradient(140deg,#d2f5df1a,#b1f0cf08);color:#f0f6f2;padding:8px 12px;overflow-wrap:anywhere;white-space:normal}.ah-private button:focus-visible{outline:3px solid #c1f3d8}.ah-private button.primary{background:linear-gradient(135deg,#d9f7e5,#a1dabb);color:#10291d;font-weight:750}.ah-private button:disabled{opacity:.5}.ah-private button.chosen{background:#a2e4c030;border-color:#b3e6c6}.ah-private .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ah-private .top{justify-content:space-between}.ah-private .body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;justify-content:safe center;gap:10px}.ah-private .panel{background:linear-gradient(145deg,#c4f0d615,#99dfb70a);border:1px solid #c2eed530;border-radius:26px;padding:20px;box-shadow:inset 0 1px 0 #ffffff12;overflow-wrap:anywhere}.ah-private .cz{font-weight:750;font-size:clamp(20px,6vw,28px);line-height:1.3}.ah-private .muted{font-size:13px;color:#a9bdb2}.ah-private .grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.ah-private .grid>div{display:flex;flex-direction:column;gap:7px;min-width:0}.ah-private .bar{display:flex;gap:4px}.ah-private .bar span{flex:1;height:5px;background:#a5e2bd26;border-radius:4px}.ah-private .bar .current{background:#d4f7e0}.ah-private .bar .past{background:#8fd6ad}.ah-private .dock{display:flex;flex-direction:column;gap:8px;padding-bottom:8px}.ah-private .dock .row button{flex:1}.ah-private .message{min-height:20px;font-size:13px;color:#c7ebd5}.ah-private .lesson-name{flex:1;min-width:0;text-align:right;font-size:13px;line-height:1.3;overflow-wrap:anywhere}.ah-private .top{flex-wrap:nowrap}.ah-private .round-audio,.ah-private button.round-mic{align-self:center;display:grid;place-items:center;width:56px;height:56px;border-radius:50%;padding:12px}.ah-private button.round-mic{width:64px;height:64px;box-shadow:0 8px 24px #00000077}.ah-private .round-audio svg,.ah-private .round-mic svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.ah-private .body h2{font-size:18px;color:#d6f0df;font-weight:650}.ah-private .panel:empty{display:none}.ah-private .panel{text-align:center;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}.ah-private button.round-mic{background:radial-gradient(circle at 30% 20%,#e4ffed,#9bd7b1);border:1px solid #ddfce6;box-shadow:0 0 0 6px #a0e5bd0d,0 0 0 13px #8bd9ac09,0 10px 24px #0008}.ah-private .round-audio{background:#b3e6c612;box-shadow:inset 0 1px 0 #d9fce522}.ah-private .lesson-name{font-weight:650}.ah-private .dock>button:not(.primary){background:transparent;border-color:#b6edcd24}.ah-private .body h2{letter-spacing:-.25px}.ah-private .dock>button:not(.primary){min-height:44px}.ah-private .bar{margin-top:2px}.ah-private .grid button:disabled{opacity:1;color:#a5e4cf;border-color:#8ccdb960;background:#447d6a30}.ah-private .row button:disabled{opacity:.35}@media(max-height:700px){.ah-private[open]{gap:6px}.ah-private .panel{padding:12px}.ah-private .dock{gap:5px}.ah-private .body{gap:6px}.ah-private button.round-mic{width:52px;height:52px}.ah-private .round-audio{width:44px;height:44px}}.ah-private-launch{position:fixed;right:12px;top:calc(env(safe-area-inset-top) + 8px);z-index:10000;border:0;border-radius:12px;padding:12px;background:#8fd6ad;color:white;font:600 14px system-ui}
.ah-private{padding: max(9px,env(safe-area-inset-top)) 16px max(8px,env(safe-area-inset-bottom));background:radial-gradient(ellipse at 80% 12%,#142e21 0%,transparent 43%),#080c0a}.ah-private .body{justify-content:safe center}.ah-private .order-answer{min-height:58px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;padding-top:12px}.ah-private .order-answer button{background:#b3e6c624;border-color:#a4edc568;color:#e2ffeb;font-weight:650}.ah-private .order-bank{justify-content:center}.ah-private .order-bank button{min-height:48px}.ah-private .order-bank button:disabled{visibility:hidden}.ah-private .utility{display:flex;gap:8px}.ah-private .utility button{flex:1}.ah-private .speech-target{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;font-size:clamp(23px,6.4vw,32px);font-weight:740;line-height:1.45;padding:7px 0}.ah-private .speech-target span{color:#b9c6be}.ah-private .speech-target .recognized{color:#99f4ba;text-shadow:0 0 16px #64d89555}.ah-private .speech-target .missed{color:#f1caa1}.ah-private .transcript{min-height:40px;color:#cee6d5;text-align:center;font-size:14px;overflow-wrap:anywhere}.ah-private .meter{height:38px;display:flex;align-items:center;justify-content:center;gap:4px}.ah-private .meter i{width:4px;height:3px;background:#83e2a6;border-radius:4px}.ah-private .meter-label{text-align:center;font-size:11px;color:#a9bdb2}.ah-private .letter-big{font-size:clamp(64px,19vw,100px);font-weight:730;line-height:1.05;color:#d9f7e5}.ah-private .alpha-options{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ah-private .alpha-options button{min-height:48px;font-size:21px}.ah-private .result-item{text-align:left;padding:10px 12px;border-bottom:1px solid #b6edcd24;font-size:13px}.ah-private .result-title{color:#c9f5d9;font-size:25px}.ah-private .body h2{line-height:1.3}.ah-private .dock .small-action{border:0;background:transparent;color:#b9c6be;font-size:13px}.ah-private .message{min-height:18px;text-align:center}.ah-private .round-mic[data-active=true]{outline:3px solid #8ce6aa;outline-offset:6px}.ah-private .progress-detail{text-align:center;color:#a9bdb2;font-size:12px}
.ah-private .meter-test{align-self:center;font-size:12px;min-height:44px;background:transparent;border-color:transparent;text-decoration:underline;color:#a9bdb2}.ah-private .meter[data-mode=idle] i{opacity:.35}.ah-private .meter-label{min-height:18px}

/* Local speech is a single practice card; technical meters remain in STT/diagnostics. */
.ah-private .body>*{flex-shrink:0}
.ah-private .body{justify-content:flex-start;min-height:0;overscroll-behavior:contain}
.ah-private .body.is-prak{gap:10px}
.ah-private .body.is-prak .panel{padding:16px 14px}
.ah-private .body.is-prak .letter-big{font-size:clamp(56px,17vw,88px);margin:4px 0 10px}
.ah-private .body.is-prak .speech-target:empty,.ah-private [hidden]{display:none!important}
.ah-private .body.is-prak .transcript{min-height:0;flex:none;margin:0;text-align:center}
.ah-private .prak-feedback{border:1px solid #b6edcd28;border-radius:18px;padding:12px 10px;background:#d2f5df08}
.ah-private .prak-feedback strong{display:block;font-size:18px;line-height:1.25}
.ah-private .prak-feedback p{font-size:13px;color:#b9c6be;line-height:1.4;margin:5px 0 0}
.ah-private .prak-feedback[data-kind=close]{border-color:#8fd6ad80}
.ah-private .prak-feedback[data-kind=close] strong{color:#b8edce}
.ah-private .prak-feedback[data-kind=retry] strong{color:#f1caa1}
.ah-private .message:empty{display:none}
.ah-private .dock{flex:none}
@media(max-height:700px){.ah-private .body.is-prak .letter-big{font-size:54px}.ah-private .body.is-prak .panel{padding:9px}.ah-private .prak-feedback{padding:8px}.ah-private .body.is-prak{gap:6px}}

.ah-private .body.is-speech{gap:8px;justify-content:flex-start}
.ah-private .body.is-speech .panel{padding:16px 14px}
.ah-private .body.is-speech .round-audio{flex:none;width:48px;height:48px}
.ah-private .body.is-speech .transcript{flex:none}
.ah-private .body.is-speech .small-action{align-self:center;min-height:36px;font-size:13px;background:transparent}
.ah-private .body.is-speech .speech-target[hidden]{display:none!important}
.ah-private .body.is-speech .speech-target{font-size:23px;padding:0}
.ah-private .body.is-speech>h2{margin:0}
@media(max-height:700px){.ah-private .body.is-speech{gap:5px}.ah-private .body.is-speech .panel{padding:8px}.ah-private .body.is-speech .round-audio{width:40px;height:40px}.ah-private .body.is-speech>h2{font-size:15px}.ah-private .body.is-speech .small-action{min-height:36px}}

/* AHOJ approved full-bleed vocabulary introduction, scoped to this view. */
/* The text-first state is the finished layout when an optional photo is absent. */
.ah-private.vocab-intro .top{position:relative;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:8px;align-items:center;min-height:44px}
.ah-private.vocab-intro .top .lesson-name{text-align:center;font-size:18px;font-weight:750;overflow-wrap:normal}
.ah-private.vocab-intro .top .vocab-back{width:44px;height:44px;border-radius:50%;font-size:27px;padding:0}
.ah-private.vocab-intro .vocab-count{font-size:14px;font-weight:700;padding:8px 12px;border-radius:20px;background:#fffdf8;color:#102c29;font-variant-numeric:tabular-nums}
.ah-private.vocab-intro .body:not(.has-vocab-image){justify-content:safe center;background:radial-gradient(ellipse at 50% 18%,#fdfcf9,transparent 72%)}
.ah-private.vocab-intro .body:not(.has-vocab-image) .vocab-copy{gap:16px;padding-block:20px}
.ah-private.vocab-intro .body:not(.has-vocab-image) .vocab-term{font-size:clamp(32px,12vw,60px)}
.ah-private.vocab-intro .vocab-progress .past{background:#7eb9a4}
.ah-private.vocab-intro .vocab-swipe-hint{font-size:12px;color:#48635b;text-align:center;margin:0 0 5px}
.ah-private.vocab-intro .vocab-hero[hidden]{display:none!important}

.ah-private.vocab-intro{background:#f6f3ec;color:#102c29;padding:max(9px,env(safe-area-inset-top)) 0 max(8px,env(safe-area-inset-bottom));gap:8px}
.ah-private.vocab-intro .top,.ah-private.vocab-intro>.muted,.ah-private.vocab-intro .message,.ah-private.vocab-intro .dock{margin-inline:16px}
.ah-private.vocab-intro .top button,.ah-private.vocab-intro .dock button{color:#102c29;background:#fffdf8;border:1px solid #d9dfd8;box-shadow:0 3px 12px #102c2910}
.ah-private.vocab-intro .muted,.ah-private.vocab-intro .message{color:#48635b}
.ah-private.vocab-intro .body{gap:0;justify-content:flex-start;touch-action:pan-y}
.ah-private.vocab-intro .vocab-progress{display:flex;gap:5px;margin:0 16px 8px}
.ah-private.vocab-intro .vocab-progress span{flex:1;height:5px;border-radius:6px;background:#d6ddd7}
.ah-private.vocab-intro .vocab-progress .active{background:#00624d}
.ah-private.vocab-intro .vocab-hero{flex:1 0 180px;min-height:180px;max-height:52vh;position:relative;overflow:hidden;background:radial-gradient(ellipse at 24% 12%,#fffdf8,transparent 70%),linear-gradient(145deg,#cbded6,#a4c8b8);display:grid;place-items:center}
.ah-private.vocab-intro .vocab-hero:after{content:'';position:absolute;inset:auto 0 0;height:28%;background:linear-gradient(transparent,#f6f3ec);pointer-events:none}
.ah-private.vocab-intro .vocab-hero img{width:100%;height:100%;position:absolute;inset:0;object-fit:cover}
.ah-private.vocab-intro .vocab-placeholder{font-size:clamp(64px,24vw,116px);font-weight:650;color:#005c48;opacity:.78;letter-spacing:-.05em}
.ah-private.vocab-intro .vocab-copy{display:flex;flex-direction:column;align-items:center;text-align:center;padding:4px 20px 14px;gap:6px}
.ah-private.vocab-intro .vocab-copy .vocab-term{font-size:clamp(30px,10vw,50px);font-weight:760;line-height:1.13;color:#102c29;margin:0;overflow-wrap:anywhere}
.ah-private.vocab-intro .vocab-ipa{font-size:15px;color:#48635b;margin:0}
.ah-private.vocab-intro .vocab-meaning{font-size:20px;font-weight:650;line-height:1.35;color:#102c29;background:#e9e5dc;border-radius:20px;padding:9px 18px;margin:4px 0}
.ah-private.vocab-intro .round-audio{width:56px;height:56px;color:#fff;background:#005c48;border:0;box-shadow:0 5px 14px #005c4833}
.ah-private.vocab-intro .dock .vocab-nav{display:flex;flex-wrap:nowrap;gap:10px;align-items:center}
.ah-private.vocab-intro .dock .vocab-nav button{flex:none;min-width:44px;min-height:48px}
.ah-private.vocab-intro .dock .vocab-nav .primary{flex:1;color:#fff;background:#005c48;border:0}
.ah-private.vocab-intro button:focus-visible{outline:3px solid #177b64;outline-offset:2px}
.ah-private.vocab-intro .audio-pack-control{margin:0 16px;background:#fffdf8;border-color:#d6ddd7;backdrop-filter:none;padding:8px}
.ah-private.vocab-intro .audio-pack-control button{color:#005c48;background:#fffdf8;border-color:#d6ddd7}
@media(max-height:650px){.ah-private.vocab-intro .vocab-hero{min-height:120px;flex-basis:120px}.ah-private.vocab-intro .vocab-copy{gap:3px;padding-bottom:4px}.ah-private.vocab-intro .round-audio{width:44px;height:44px}.ah-private.vocab-intro .vocab-meaning{font-size:17px;padding:6px 12px}.ah-private.vocab-intro .dock .vocab-nav button{min-height:44px}}
`;document.head.append(style);
 const launch=el('button','Хувийн хичээл','ah-private-launch');if(showLaunch)root.append(launch);
 let index,lesson,step=0,page=0,events=[],assisted=false,busy=false,timer,recognition,epoch=0,missed=[],retrying=false,recallList=[],speech=null,media=null,audioContext=null,meterFrame=0,autoTimer=0,attempts=[], review={}, captureGeneration=0, playbackGeneration=0, meterTask=null, watchdog=0, audioPlaying=false, prakCapture=null, prakPending=false, voskAbort=null;
 const btn=(txt,fn,cls='')=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;if(txt==='Микрофон'){b.className+=' round-mic';b.setAttribute('aria-label',txt);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></svg>'}return b};
 const cancel=()=>{epoch++;clearTimeout(timer);clearTimeout(autoTimer);stopCapture();stopPlayback();speech=null;busy=false};
 const close=()=>{cancel();dialog.close()};dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 let body,dock,msg,coursePlayer=null,courseURL=null,vocabIntroSeen=false,vocabIntroPage=0;
 loadCourseAudio().catch(()=>{});
 function frame(title,sub='') {cancel();dialog.classList.remove('vocab-intro');dialog.replaceChildren();const top=el('div','','row top');top.append(btn('Гарах',close),el('strong',title,'lesson-name'));dialog.append(top);if(sub)dialog.append(el('div',sub,'muted'));body=el('div','','body');dock=el('div','','dock');msg=el('div','','message');msg.setAttribute('role','status');dialog.append(body,msg,dock)}
 function note(t){msg.textContent=t}
 function load(){frame('Хувийн сургалт','Ноорог · өгөгдөл төхөөрөмжөөс гарахгүй');body.append(el('h2','PHASE 5 багц сонгох'),el('p','ZIP-ийг задлаад AHOJ_UNIFIED_DATA.json файлыг сонгоно.'));const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Сургалтын JSON файл');body.append(file);file.onchange=async()=>{const generation=epoch;try{const f=file.files[0];if(!f)return;if(f.size>64*1024*1024)throw Error('Файл хэт том');const data=JSON.parse(await f.text());if(generation!==epoch)return;const next=inspectLessonPack(data);if(next.issues.length)throw Error('Бүтцийн зөрчил: '+next.issues.length);index=next;pick()}catch(e){if(generation===epoch)note('Унших боломжгүй: '+e.message)}};if(index)dock.append(btn('Өмнө нээсэн багц',pick,'primary'))}
 function pick(){frame('Хичээл сонгох',index.counts.core+' үндсэн хичээл · Ноорог');const levels=el('select');levels.setAttribute('aria-label','Түвшин');for(const level of ['A0','A1','A2','B1','B2'])levels.append(new Option(level,level));const list=el('select');list.setAttribute('aria-label','Хичээл');function fill(){list.replaceChildren();for(const l of index.lessons.values())if(!l.alphabet?.length&&l.id.startsWith(levels.value+'-'))list.append(new Option(l.id+' — '+(l.objective_mn||''),l.id))}levels.onchange=fill;fill();body.append(el('h2','Сургалтын дараалал'),levels,list,el('p','Үсэг, авиа болон үндсэн сургалт.','muted'));dock.append(btn('Эхлэх',()=>{if(!list.value)return;lesson=selectDraftLesson(index,list.value);attempts=[];review={};step=page=0;vocabIntroSeen=false;vocabIntroPage=0;events=[];missed=[];retrying=false;recallList=[];render()},'primary'),btn('Өөр багц сонгох',load))}
 function open(data,id){const checked=inspectLessonPack(data);if(checked.issues.length)throw Error('Invalid lesson pack');index=checked;const raw=id.startsWith('A0-ALPHA-G')?groupAlphabet(data).find(g=>g.id===id):index.lessons.get(id);lesson=raw?.alphabet?.length?{kind:"private-draft",id,objective_mn:raw.objective_mn,alphabet:true,steps:raw.exercises.map(e=>{const letter=raw.alphabet.find(a=>e.id.startsWith(a.id+"-S"));if(!letter)throw Error("Missing letter");return {...e,screen:"alphabet",letterRecord:letter}})}:selectDraftLesson(index,id);attempts=[];review={};if(lesson.kind!=='private-draft')return;if(!dialog.open)dialog.showModal();step=page=0;vocabIntroSeen=false;vocabIntroPage=0;events=[];missed=[];retrying=false;recallList=[];assisted=false;const saved=progress?.get(id);if(saved&&saved.events.length<lesson.steps.length&&saved.total===lesson.steps.length&&saved.events.every((e,i)=>e.id===lesson.steps[i].id)){events=saved.events.map(e=>({...e}));step=events.length}render()}
 function record(id,status){const core=lesson.steps[step]?.id===id;events.push({id,status,...(core&&Object.keys(review).length?{review:{...review}}:{})})}
 function addReview(kind){review[kind]=Math.min(100,(review[kind]||0)+1)}
 function addAttempt(a,kind='objective'){attempts.push(a);addReview(kind)}
 function next(status){if(busy)return;record(lesson.steps[step].id,status);step++;if(progress){const byId=new Map(events.map(e=>[e.id,e]));const prefix=lesson.steps.slice(0,step).map(e=>byId.get(e.id));progress.save(lesson.id,prefix,lesson.steps.length)}review={};page=0;assisted=false;missed=[];retrying=false;recallList=[];if(step>=lesson.steps.length)finish();else render()}
 function delayed(fn){busy=true;timer=setTimeout(()=>{busy=false;fn()},650)}
 // One capture owner at a time. Safari cannot pass a MediaStreamTrack to SpeechRecognition.
 // Native recognition has event status only; real amplitude is measured separately there.
 // Display-only sensitivity. Raw samples and STT input are never amplified.
function signalLevel(rms){const db=20*Math.log10(Math.max(Number.isFinite(rms)?rms:0,0.000001));return {db,level:Math.max(0,Math.min(1,(db+80)/50))}}
 function clearWatchdog(){clearTimeout(watchdog);watchdog=0}
 function activeMic(on){const b=dock?.querySelector('.round-mic');if(b){if(on)b.setAttribute('data-active','true');else b.removeAttribute('data-active');b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',on?'Микрофон зогсоох':'Микрофон')}}
 function meterIdle(label){if(!speech)return;speech.meterLabel.textContent=label;speech.bars.forEach(b=>b.style.height='3px');speech.meter.dataset.mode='idle'}
 function stopMeter(){if(meterFrame)cancelAnimationFrame(meterFrame);meterFrame=0;const t=meterTask;meterTask=null;if(t){clearTimeout(t.timeout);t.stream?.getTracks().forEach(x=>x.stop());if(t.context)t.context.close().catch(()=>{})}media=null;audioContext=null}
 function stopCapture(){captureGeneration++;voskAbort?.abort();voskAbort=null;if(prakCapture){prakCapture.cancel();prakCapture=null}prakPending=false;clearWatchdog();const r=recognition;recognition=null;if(r){for(const k of ['onresult','onerror','onend','onstart','onaudiostart','onaudioend','onspeechstart','onspeechend','onsoundstart','onsoundend'])r[k]=null;try{r.abort()}catch{}}stopMeter();activeMic(false)}
 function releaseCoursePlayer(){if(coursePlayer){coursePlayer.onended=coursePlayer.onerror=null;coursePlayer.pause();coursePlayer.removeAttribute('src');coursePlayer=null}if(courseURL){URL.revokeObjectURL(courseURL);courseURL=null}}
 function stopPlayback(){playbackGeneration++;audioPlaying=false;releaseCoursePlayer();window.speechSynthesis?.cancel()}
 function resetCapture(label){stopCapture();meterIdle(label)}
 function speechError(code){return ({'not-allowed':'Микрофоны зөвшөөрөл өгөөгүй.','service-not-allowed':'Төхөөрөмжийн яриа таних эрх хаалттай.','audio-capture':'Микрофон ашиглах боломжгүй.','no-speech':'Яриа танигдсангүй. Дахин оролдоорой.','network':'Яриа таних сүлжээ тасарлаа.','aborted':'Яриа танилт зогссон.'})[code]||'Яриа танилт тасарлаа. Дахин оролдоорой.'}
 function sharedTrackSupported(){const ua=navigator.userAgent;const m=ua.match(/Chrome\/(\d+)/);return !!m&&Number(m[1])>=135&&!/Android|iPhone|iPad|iPod|Mobile|CriOS/.test(ua)&&!(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
 async function startMeter(g,mode){
  if(!navigator.mediaDevices?.getUserMedia||!(window.AudioContext||window.webkitAudioContext))throw Error('Дууны түвшин хэмжих боломжгүй');
  const current=speech, token={stream:null,context:null,timeout:0};meterTask=token;
  const live=()=>g===captureGeneration&&meterTask===token&&speech===current&&!document.hidden;
  try{
   const AC=window.AudioContext||window.webkitAudioContext;const ctx=new AC();token.context=ctx;
   // Resume immediately in the initiating gesture rather than after the permission prompt.
   const resumed=ctx.resume().catch(()=>{});
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});token.stream=stream;
   if(!live()){stream.getTracks().forEach(t=>t.stop());throw Error('cancelled')}
   await resumed;if(!live())throw Error('cancelled');if(ctx.state!=='running')throw Error('Дууны хөдөлгүүр түр зогссон');
   const track=stream.getAudioTracks()[0];if(!track||track.readyState!=='live')throw Error('Микрофоны дохио байхгүй');
   media=stream;audioContext=ctx;
   const analyser=ctx.createAnalyser();analyser.fftSize=1024;const source=ctx.createMediaStreamSource(stream);const silent=ctx.createGain();silent.gain.value=0;source.connect(analyser);analyser.connect(silent);silent.connect(ctx.destination);
   const values=new Float32Array(analyser.fftSize);let smooth=0,last=0,history=Array(current.bars.length).fill(0);
   current.meter.dataset.mode='real';current.meterLabel.textContent=mode==='test'?'Бодит дууны түвшин · яриад үз':'Микрофоны бодит дохио';
   const tick=(now=performance.now())=>{if(!live())return;if(now-last>=45){last=now;analyser.getFloatTimeDomainData(values);let sum=0;for(const v of values)sum+=v*v;const rms=Math.sqrt(sum/values.length);const {db,level:measured}=signalLevel(rms);const level=track.muted?0:measured;smooth=.64*smooth+.36*level;history.push(smooth);history.shift();for(let i=0;i<history.length;i++)current.bars[i].style.height=(3+31*history[i]).toFixed(1)+'px';current.meterLabel.textContent=track.muted?'Микрофоны урсгал түр хаагдсан':(mode==='test'?'Бодит дууны түвшин · ':'Бодит дохио · ')+Math.round(smooth*100)+'% · '+db.toFixed(0)+' dBFS';}meterFrame=requestAnimationFrame(tick)};tick();
   if(mode==='test')token.timeout=setTimeout(()=>{if(live()){resetCapture('Дууны түвшний шалгалт дууслаа');note('Одоо микрофоны товчийг дарж ярина уу.')}},8000);
   return track;
  }catch(err){token.stream?.getTracks().forEach(t=>t.stop());if(meterTask===token)stopMeter();throw err}
 }
 async function testMic(){if(!speech||busy||document.hidden)return;if(meterTask&&!recognition){resetCapture('Дууны түвшний шалгалт зогссон');return}clearTimeout(autoTimer);stopPlayback();stopCapture();const g=captureGeneration;note('Микрофоны бодит дохиог тусад нь шалгаж байна.');speech.meterLabel.textContent='Микрофон нээж байна…';try{await startMeter(g,'test')}catch(err){if(g===captureGeneration){resetCapture('Дууны түвшин хэмжих боломжгүй');note(err.name==='NotAllowedError'?'Микрофоны зөвшөөрөл өгөөрэй.':err.message)}}}
 async function listen(text,after,ids=[]){
  if(!text||busy)return;clearTimeout(autoTimer);stopCapture();stopPlayback();
  const g=epoch,k=playbackGeneration,valid=()=>g===epoch&&k===playbackGeneration&&!busy&&!document.hidden;
  const done=()=>{if(!valid())return;audioPlaying=false;releaseCoursePlayer();note('');if(speech)meterIdle('Ярихад бэлэн');if(after)autoTimer=setTimeout(()=>{if(valid())after('auto')},350)};
  const fail=()=>{if(!valid())return;audioPlaying=false;releaseCoursePlayer();if(speech)meterIdle('Микрофон хүлээж байна');note('Аудио тоглуулж чадсангүй. Сонсох товчийг дахин дарна уу.')};
  const pack=cachedCourseAudio()||await loadCourseAudio().catch(()=>null);if(!valid())return;
  const hit=findCourseAudio(pack,index?.audio,ids,text);
  if(speech)meterIdle('Жишээ дуу тоглож байна');
  if(hit){courseURL=URL.createObjectURL(hit.blob);coursePlayer=document.createElement('audio');coursePlayer.preload='auto';coursePlayer.src=courseURL;coursePlayer.onended=done;coursePlayer.onerror=fail;audioPlaying=true;note('Бэлэн аудио · '+hit.voice.split('-').at(-1));try{await coursePlayer.play()}catch{fail()}return}
  if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){note('Аудио тоглуулах боломжгүй. Микрофоныг дарж болно.');return}
  const v=window.speechSynthesis.getVoices().find(x=>x.lang?.toLowerCase().startsWith('cs'));if(!v){note('Чех TTS хоолой олдсонгүй. Микрофоныг дарж оролдоно уу.');return}
  const u=new SpeechSynthesisUtterance(text);u.lang='cs-CZ';u.voice=v;u.rate=.88;audioPlaying=true;u.onend=done;u.onerror=fail;note('Нөөц · төхөөрөмжийн TTS (бэлэн MP3 байхгүй)');window.speechSynthesis.speak(u);
 }
 function audio(text,after,auto=true,ids=[],label='Сонсох',target=body){if(!text)return;const b=btn('',()=>listen(text,after,ids),'round-audio');b.setAttribute('aria-label',label);b.title=label;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>';target.append(b);if(auto){const g=epoch;autoTimer=setTimeout(()=>{if(g===epoch)listen(text,after,ids)},180)}}
 function audioPackControl(){
  const queue=index.audio;
  const box=el('div','','panel audio-pack-control'),label=el('p','','muted');box.hidden=true;label.setAttribute('role','status');
  const b=btn('Аудио дахин татах',()=>ensureCourseAudio(queue).catch(()=>{}),'small-action');
  const file=el('input');file.type='file';file.hidden=true;file.setAttribute('aria-label','Нөөц аудио багц');
  const fallback=btn('Файлаас нэмэх (нөөц)',()=>file.click(),'small-action');fallback.hidden=true;
  file.onchange=async()=>{if(!file.files?.[0])return;try{const p=await installCourseAudio(file.files[0],queue,(i,n)=>{label.textContent='Аудио шалгаж байна · '+i+'/'+n});label.textContent='';box.hidden=true;b.hidden=fallback.hidden=true}catch(e){box.hidden=false;label.textContent=e.message}finally{file.value=''}};
  box.append(label,b,fallback,file);body.append(box);
  const off=watchCourseAudio(s=>{
    if(!box.isConnected){queueMicrotask(()=>off());return}
    box.hidden=s.phase==='ready';
    label.textContent=s.phase==='ready'?'':s.phase==='downloading'?'Автомат таталт · '+Math.floor(s.done/s.total*100)+'%':s.phase==='verifying'?'Аудио шалгаж байна · '+s.done+'/'+s.total:s.phase==='error'?s.message:'Аудио сан шалгаж байна…';
    b.hidden=fallback.hidden=s.phase!=='error';
  });
  ensureCourseAudio(queue).catch(()=>{});
 }
 function reveal(text){if(!text)return;const p=el('p','','cz');p.hidden=true;const b=btn('Хариулт харах',()=>{assisted=true;b.hidden=true;if(speech){speech.hidden=false;speech.target.hidden=false;paintSpeech(speech.covered)}else{p.hidden=false;p.textContent=text}},'small-action');body.append(b,p)}
 function paintSpeech(matched,final=false){if(!speech)return;const set=new Set(matched);speech.spans.forEach((x,i)=>{const hit=set.has(i);x.className=hit?'recognized':final?'missed':'';x.textContent=speech.hidden&&!hit?'•'.repeat(Math.min(7,speech.words[i].length)):speech.words[i]})}
 function setupSpeech(expected,onDone,{hidden=false,strict=true,ipa=null}={}){
  const words=String(expected??'').match(/[\p{L}\p{N}]+(?:[^\p{L}\p{N}\s]+)?/gu)??[],target=el('div','','speech-target'),spans=words.map(w=>el('span',w));target.append(...spans);target.hidden=hidden;
  const transcript=el('div','Микрофоныг дарж хэлээрэй.','transcript');transcript.setAttribute('aria-live','polite');
  const meter=el('div','','meter'),bars=Array.from({length:23},()=>el('i'));meter.append(...bars);const meterLabel=el('div','','meter-label');
  // Keep legacy diagnostic nodes detached: they must not consume learner screen space.
  body.append(target,transcript);body.classList.add('is-prak','is-speech');
  speech={expected,words,spans,target,hidden,strict,covered:[],transcript,meter,bars,meterLabel,onDone,hadError:false,prak:!hidden?resolveTarget(expected,ipa):null,practiced:false};
  const current=speech;paintSpeech([]);
  if(words.length){
   const switcher=btn('Нөөц яриа таних',()=>{if(speech!==current)return;clearTimeout(autoTimer);stopCapture();stopPlayback();current.useBrowser=true;switcher.hidden=true;transcript.textContent='Микрофоныг дарж хэлээрэй.'},'small-action');
   switcher.hidden=true;current.fallback=switcher;body.append(switcher);
  }
  if(current.prak)loadPrak().catch(()=>{});
  return speech
 }
 function practiceNext(){if(!speech?.practiced)return next('unverified');next('prak-practiced')}
 function practiceNextButton(label='Дараах'){return btn(label,practiceNext,'practice-next')}
 async function localPrak(){
  if(!speech?.prak||busy||document.hidden)return;
  if(prakCapture){prakCapture.stop();return}
  if(prakPending)return;
  clearTimeout(autoTimer);stopPlayback();stopCapture();const current=speech,g=captureGeneration;
  const live=()=>g===captureGeneration&&speech===current&&dialog.open&&!document.hidden;
  current.transcript.textContent='Ярина уу…';note('');
  const cap=capturePrak({seconds:current.words.length>3?10:6,onState:()=>{if(live()){activeMic(true);current.transcript.textContent='Яриад микрофоныг дахин дарна уу.'}}});
  prakCapture=cap;
  try{
   const blob=await cap.result;if(!live())return;prakCapture=null;prakPending=true;activeMic(false);current.transcript.textContent='Шалгаж байна…';
   const result=await assessBlob(blob,current.prak);if(!live())return;
   const f=practiceFeedback(result);if(f.kind==='retry'||f.kind==='uncertain')addReview('pronunciation');const card=el('div','','prak-feedback');card.dataset.kind=f.kind;card.append(el('strong',f.title),el('p',f.hint));current.transcript.replaceChildren(card);
   current.practiced=true;const b=dock.querySelector('.practice-next');if(b){b.textContent='Дараах';b.classList.add('primary')}
   note('');
  }catch(e){if(live()&&e.name!=='AbortError'){current.transcript.textContent=e.message;if(current.fallback)current.fallback.hidden=false;note('')}}
  finally{if(live()){prakCapture=null;prakPending=false;activeMic(false)}}
 }
 async function localVosk(){
  if(!speech||busy||document.hidden)return;
  if(prakCapture){prakCapture.stop();return}
  if(prakPending)return;
  clearTimeout(autoTimer);stopPlayback();stopCapture();const current=speech,g=captureGeneration;
  const live=()=>g===captureGeneration&&speech===current&&dialog.open&&!document.hidden;
  if(!isCourseVoskReady()){
   prakPending=true;current.transcript.textContent='Яриа таних загвар бэлтгэж байна…';note('');
   try{await loadCourseVosk();if(live())current.transcript.textContent='Микрофоныг дарж хэлээрэй.'}catch(e){if(live()){current.transcript.textContent='Яриа таних загвар нээгдсэнгүй. Дахин оролдоорой.';if(current.fallback)current.fallback.hidden=false}}finally{if(live())prakPending=false}
   return;
  }
  current.transcript.textContent='Ярина уу…';note('');
  const abort=new AbortController();voskAbort=abort;
  const cap=capturePrak({seconds:current.words.length>3?10:6,onState:()=>{if(live()){activeMic(true);current.transcript.textContent='Дуусаад микрофоныг дахин дар.'}}});
  prakCapture=cap;
  try{
   const blob=await cap.result;if(!live())return;prakCapture=null;prakPending=true;activeMic(false);current.transcript.textContent='Шалгаж байна…';
   const pcm=await decodeRecordedPCM(blob);if(!live())return;
   const result=await recognizeCoursePCM(pcm,{signal:abort.signal});if(!live())return;
   const heard=result.text?.trim()||'',check=alignSpeech(current.expected,heard);
   const card=el('div','','prak-feedback');card.dataset.kind=check.exact?'close':'retry';
   card.append(el('strong',check.exact?'Зөв хэллэг танигдлаа':'Дахин хэлээрэй'));
   if(heard)card.append(el('p',heard));else card.append(el('p','Яриа тод танигдсангүй.'));
   current.transcript.replaceChildren(card);
   if(check.exact){current.covered=check.matched;paintSpeech(check.matched,true);const fn=current.onDone;delayed(()=>fn(assisted?'assisted':'recognized'));return}
   if(heard){current.hadError=true;addAttempt({target:current.expected,heard,missing:check.words.filter((_,i)=>!check.matched.includes(i))},'recognition')}
  }catch(e){if(live()&&e.name!=='AbortError'){current.transcript.textContent='Яриа танихад алдаа гарлаа. Дахин оролдоорой.';if(current.fallback)current.fallback.hidden=false}}
  finally{if(live()){prakCapture=null;prakPending=false;voskAbort=null;activeMic(false)}}
 }
 async function mic(trigger='manual'){
  if(speech&&!speech.useBrowser){if(trigger!=='auto')return speech.prak?localPrak():localVosk();return}

  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){note('Энэ браузерт яриа таних боломжгүй. Дууны түвшинг тусад нь шалгаж болно.');return}
  if(!speech||busy||document.hidden)return;
  if(recognition){if(trigger!=='auto'){resetCapture('Микрофон зогссон');note('Үргэлжлүүлэх бол микрофоныг дарна уу.')}return}
  clearTimeout(autoTimer);stopPlayback();stopCapture();const g=captureGeneration,current=speech;
  const live=()=>g===captureGeneration&&speech===current&&!document.hidden;
  let track;meterIdle('Микрофон нээж байна…');note('Микрофон нээж байна…');
  // Shared-track mode is limited to desktop Chromium versions supporting start(track).
  // Mobile Safari and other browsers never open a second capture during native STT.
  if(sharedTrackSupported()&&trigger!=='auto'){try{track=await startMeter(g,'shared')}catch{if(!live())return;stopMeter();meterIdle('Яриа таних горим · дууны түвшин тусдаа')}}
  if(!live())return;
  try{
   const r=new SR();recognition=r;r.lang='cs-CZ';r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
   const valid=()=>live()&&recognition===r;
   const state=(label)=>{if(valid()&&!track)current.meterLabel.textContent=label};
   function arm(ms,message){clearWatchdog();watchdog=setTimeout(()=>{if(valid()&&!busy){resetCapture('Микрофон зогссон');note(message)}},ms)}
   r.onstart=()=>{if(!valid())return;activeMic(true);state('Яриа танигч идэвхтэй · дууны түвшин тусдаа');note('Сонсож байна…');arm(14000,'Яриа танилт хариу өгөхгүй байна. Микрофоныг дахин дарна уу.')};
   r.onaudiostart=()=>state('Микрофон нээлттэй · яриа хүлээж байна');
   r.onspeechstart=()=>{state('Яриа илэрлээ · дууны түвшин тусдаа');if(valid())arm(14000,'Яриа танилт хариу өгөхгүй байна. Дахин оролдоорой.')};
   r.onspeechend=()=>state('Яриа боловсруулж байна…');r.onaudioend=()=>state('Микрофоны урсгал дууссан');
   r.onresult=e=>{if(!valid()||busy)return;arm(14000,'Яриа түр зогслоо. Үргэлжлүүлэх бол микрофоныг дарна уу.');const fresh=Array.from(e.results).slice(e.resultIndex??0);for(const item of fresh){const heard=item[0]?.transcript?.trim()??'';if(!heard)continue;const check=alignSpeech(current.expected,heard);current.transcript.textContent='Танигдсан: '+heard;paintSpeech([...new Set([...current.covered,...check.matched])],item.isFinal);if(!item.isFinal)continue;if(!check.words.length){note('Танигдсан бичвэр · тусгаар авианы үнэлгээ байхгүй.');continue}const missing=check.words.filter((_,i)=>!check.matched.includes(i));if(!check.exact){current.hadError=true;addAttempt({target:current.expected,heard,missing},'recognition')}current.covered=[...new Set([...current.covered,...check.matched])];paintSpeech(current.covered,true);if(check.exact){const fn=current.onDone;resetCapture('Бүтэн хэллэг танигдсан');note('Бүтэн хэллэг танигдлаа');delayed(()=>fn(assisted?'assisted':'recognized'));return}note(current.covered.length===check.words.length?'Бүх үг танигдсан. Одоо бүтнээр нь дарааллаар хэлээрэй.':'Тодроогүй үгээ дахин хэлээрэй.')}};
   r.onerror=e=>{if(valid()){resetCapture('Микрофон зогссон');note(speechError(e.error))}};
   r.onend=()=>{if(valid()){resetCapture('Микрофон зогссон');if(!busy)note('Үргэлжлүүлэх бол микрофоныг дарна уу.')}};
   arm(9000,'Микрофон эхлэхгүй байна. Зөвшөөрлөө шалгаад дахин дарна уу.');if(track)r.start(track);else r.start();
  }catch{if(live()){resetCapture('Микрофон зогссон');note('Микрофоныг дахин дарж оролдоно уу.')}}
 }
 function alphabetStep(e,panel,show){const a=e.letterRecord;const title=()=>show(a.letter,'letter-big');const choice=()=>{const grid=el('div','','alpha-options');for(const o of e.options)grid.append(btn(o,()=>{if(busy)return;if(evaluateObjective(e,o)==='correct'){note('Зөв');delayed(()=>next('correct'))}else{addAttempt({target:e.answer,heard:o,missing:[]});note('Дахин сонгоорой')}}));body.append(grid)};const skip=()=>next('skipped');if(e.role==='LETTER_AUDIO'){title();show(a.name_cs+' · '+a.ipa,'muted');show(a.example_cs,'cz');show(a.example_mn);show(a.note_mn,'muted');show('Үсгийн нэр болон жишээ үг. Тусгаар авиаг тусад нь шалгана.','muted');const sounds=el('div','','row');audio(a.name_cs,null,true,[a.name_audio_id],'Үсгийн нэр сонсох',sounds);audio(a.example_cs,null,false,[a.word_audio_id],'Жишээ үг сонсох',sounds);body.append(sounds);dock.append(btn('Дараах',()=>next('unverified'),'primary'));}
 else if(e.role==='LETTER_CHOICE'||e.role==='WORD_CHOICE'){audio(e.role==='LETTER_CHOICE'?a.name_cs:a.example_cs,null,true,[e.role==='LETTER_CHOICE'?a.name_audio_id:a.word_audio_id]);choice();dock.append(btn('Алгасах',skip,'small-action'));}
 else if(e.role==='DISCRIMINATE'){title();choice();dock.append(btn('Алгасах',skip,'small-action'));}
 else if(e.role==='SAY_LETTER'){title();show(a.ipa,'cz');show(a.note_mn,'muted');setupSpeech('',()=>{}, {strict:false,ipa:a.ipa});dock.append(btn('Микрофон',mic,'primary'),practiceNextButton('Дараах'),btn('Алгасах',skip,'small-action'));}
 else if(e.role==='SAY_WORD'){show(a.example_mn,'muted');setupSpeech(a.example_cs,next);audio(a.example_cs,mic,true,[a.word_audio_id]);dock.append(btn('Микрофон',mic,'primary'),practiceNextButton('Дараах'),btn('Алгасах',skip,'small-action'));}}

 // Collect existing focus words only. This presentation is not a graded exercise.
 function introTerms(){
  const seen=new Set(), terms=[];
  for(const e of lesson.steps){
   if(e.screen!=='listen-repeat'||typeof e.term_cs!=='string'||!e.term_cs.trim()||typeof e.term_mn!=='string'||!e.term_mn.trim())continue;
   const key=e.term_cs.trim().normalize('NFC')+'\u0000'+e.term_mn.trim().normalize('NFC');
   if(seen.has(key))continue;seen.add(key);terms.push(e);
  }
  return terms;
 }
 function safeTermImage(value){
  if(typeof value!=='string'||!value.trim())return null;
  try{const u=new URL(value,document.baseURI);return u.origin===location.origin&&/^https?:$/.test(u.protocol)?u.href:null}catch{return null}
 }
 function renderVocabIntro(terms){
  const e=terms[vocabIntroPage];frame('Шинэ үгс');dialog.classList.add('vocab-intro');
  const top=dialog.querySelector('.top'),back=top.querySelector('button');back.textContent='‹';back.classList.add('vocab-back');back.setAttribute('aria-label','Хичээлээс гарах');top.append(el('span',(vocabIntroPage+1)+' / '+terms.length,'vocab-count'));
  const bar=el('div','','vocab-progress');bar.setAttribute('aria-label','Үгийн ахиц');for(let i=0;i<terms.length;i++)bar.append(el('span','',i===vocabIntroPage?'active':i<vocabIntroPage?'past':''));dialog.insertBefore(bar,body);
  const hero=el('div','','vocab-hero');hero.hidden=true;
  const image=safeTermImage(e.term_image_url);if(image){const img=el('img');const viewBody=body;img.alt=e.term_mn;img.decoding='async';img.onload=()=>{if(!hero.isConnected)return;hero.hidden=false;viewBody.classList.add('has-vocab-image')};img.onerror=()=>{img.remove();hero.hidden=true;viewBody.classList.remove('has-vocab-image')};hero.append(img);img.src=image}
  const copy=el('div','','vocab-copy');copy.append(el('h2',e.term_cs,'vocab-term'));if(typeof e.term_ipa==='string'&&e.term_ipa.trim())copy.append(el('p',e.term_ipa,'vocab-ipa'));audio(e.term_cs,null,true,e.word_audio_id?[e.word_audio_id]:[],'Үгийн дуудлага сонсох',copy);copy.append(el('p',e.term_mn,'vocab-meaning'));body.append(hero,copy);
  if(vocabIntroPage===0)audioPackControl();
  const go=(delta)=>{const n=vocabIntroPage+delta;if(n>=0&&n<terms.length){vocabIntroPage=n;renderVocabIntro(terms)}};
  const nav=el('div','','row vocab-nav');const prev=btn('‹',()=>go(-1));prev.setAttribute('aria-label','Өмнөх үг');prev.disabled=vocabIntroPage===0;
  const last=vocabIntroPage===terms.length-1;const forward=btn(last?'Дасгал эхлэх':'Дараах',()=>{if(last){vocabIntroSeen=true;render()}else go(1)},'primary');const right=btn('›',()=>go(1));right.setAttribute('aria-label','Дараагийн үг');right.disabled=last;nav.append(prev,forward,right);dock.append(el('p','Хажуу тийш гүйлгэнэ','vocab-swipe-hint'),nav);
  let start=null;body.addEventListener('touchstart',ev=>{if(ev.touches.length!==1||ev.target.closest('button,input,select')){start=null;return}const t=ev.touches[0];start=[t.clientX,t.clientY]},{passive:true});body.addEventListener('touchend',ev=>{if(!start||!ev.changedTouches.length)return;const t=ev.changedTouches[0],dx=t.clientX-start[0],dy=t.clientY-start[1];start=null;if(Math.abs(dx)>48&&Math.abs(dx)>1.5*Math.abs(dy))go(dx<0?1:-1)},{passive:true});body.addEventListener('touchcancel',()=>{start=null},{passive:true});
 }
 function render(){if(!lesson.alphabet&&step===0&&!vocabIntroSeen){const terms=introTerms();if(terms.length){renderVocabIntro(terms);return}vocabIntroSeen=true}const e=lesson.steps[step];frame(lesson.objective_mn||'Хичээл',(step+1)+' / '+lesson.steps.length);const bar=el('div','','bar');for(let i=0;i<(lesson.alphabet?6:lesson.steps.length);i++){const current=lesson.alphabet?step%6:step;const previous=lesson.steps[lesson.alphabet?step-current+i:i];const completed=previous&&events.some(v=>v.id===previous.id&&['correct','recognized','recall-complete'].includes(v.status));bar.append(el('span','',i===current?'current':i<current&&completed?'past':''))}dialog.insertBefore(bar,body);body.append(el('h2',e.prompt_mn||'Дасгал'));const panel=el('div','','panel');body.append(panel);const show=(s,cls='')=>{if(s)panel.append(el('p',s,cls))};const skip=()=>next('skipped');
  if(e.screen==='alphabet'){alphabetStep(e,panel,show)}
  else if(e.screen==='listen-repeat'){if(e.term_cs){const term=el('div','','row');term.append(el('p',e.term_cs,'cz'));if(e.word_audio_id)audio(e.term_cs,null,false,[e.word_audio_id],'Үг сонсох',term);panel.append(term)}show(e.term_mn,'muted');show(e.mn);setupSpeech(e.expected_cs||e.cs,next);audio(e.cs,mic,true,e.audio_ids,'Өгүүлбэр сонсох');dock.append(btn('Микрофон',mic,'primary'),practiceNextButton('Дараах'),btn('Алгасах',skip,'small-action'));}
  else if(e.screen==='gap'){show(e.masked_cs,'cz');show(e.mn);for(const o of e.options)body.append(btn(o,()=>{if(busy)return;if(evaluateObjective(e,o)==='correct'){note('Зөв');delayed(()=>next('correct'))}else{addAttempt({target:e.answer,heard:o,missing:[]});note('Дахин сонгоорой')}}));dock.append(btn('Алгасах',skip));}
  else if(e.screen==='order'){show(e.mn);const answer=el('div','','order-answer');answer.setAttribute('aria-label','Сонгосон үгс');panel.append(answer);const row=el('div','','row order-bank');body.append(row);let selected=[];const cards=e.tokens.map((t,i)=>btn(t,()=>{if(busy)return;selected.push(i);update()}));function update(){answer.replaceChildren();if(!selected.length)answer.append(el('span','Үгсийг дарааллаар сонго','muted'));selected.forEach((i,j)=>{const b=btn(e.tokens[i],()=>{if(!busy){selected.splice(j,1);update()}});b.setAttribute('aria-label',e.tokens[i]+' буцаах');answer.append(b)});cards.forEach((c,i)=>c.disabled=selected.includes(i));if(selected.length===e.tokens.length){if(evaluateObjective(e,selected.map(i=>e.tokens[i]))==='correct'){note('Зөв');delayed(()=>next(assisted?'assisted':'correct'))}else{addAttempt({target:e.answer.join(' '),heard:selected.map(i=>e.tokens[i]).join(' '),missing:[]});note('Дарааллаа засна уу')}}}row.append(...cards);update();audio(e.answer.join(' '),null,true,e.audio_ids);const util=el('div','','utility');util.append(btn('↶ Буцаах',()=>{if(!busy){selected.pop();update()}}),btn('Цэвэрлэх',()=>{if(!busy){selected=[];update()}}));dock.append(util);reveal(e.hint?.answer_cs||e.answer.join(' '));dock.append(btn('Алгасах',skip,'small-action'));}
  else if(e.screen==='match'){const parts=e.subtasks?.length?e.subtasks:[e],p=parts[page];if(parts.length>1)show((page+1)+' / '+parts.length,'muted');const grid=el('div','','grid'),left=el('div'),right=el('div');grid.append(left,right);body.append(grid);let chosen=-1,pairs=[];const L=p.left.map((s,i)=>btn(s,()=>{if(busy)return;chosen=i;L.forEach((b,j)=>b.classList.toggle('chosen',j===i))}));const R=p.right.map((s,j)=>btn(s,()=>{if(busy||chosen<0)return;const pair={cs:p.left[chosen],mn:s};if(!p.answer.some(a=>a.cs===pair.cs&&a.mn===pair.mn)){addAttempt({target:p.left[chosen],heard:s,missing:[]});note('Дахин холбоорой');return}pairs.push(pair);L[chosen].disabled=true;L[chosen].classList.remove('chosen');R[j].disabled=true;chosen=-1;if(pairs.length===p.answer.length&&evaluateObjective({...p,answer_mode:'match'},pairs)==='correct'){note('Зөв');delayed(()=>{if(page+1<parts.length){page++;render()}else next('correct')})}}));left.append(...L);right.append(...R);dock.append(btn('Алгасах',skip));}
  else if(e.screen==='dialogue'){show(e.scenario_mn);show(e.question_cs,'cz');show(e.question_mn,'muted');setupSpeech(e.expected_cs||e.answer_cs,next,{hidden:true});audio(e.question_cs,mic,true,e.audio_ids,'Асуулт сонсох');reveal(e.hint?.answer_cs||e.answer_cs);dock.append(btn('Микрофон',mic,'primary'),btn('Дараах',()=>next('unverified')),btn('Алгасах',skip));}
  else if(e.screen==='recall'){if(!recallList.length)recallList=e.subtasks.slice();const p=recallList[page];show((page+1)+' / '+recallList.length+(retrying?' · Давталт':''),'muted');show(p.prompt_mn,'cz');const advance=(status)=>{record(p.id,status);if(status==='missed'){addAttempt({target:p.expected_cs,heard:'Санахгүй байна',missing:speechWords(p.expected_cs)},'recall');if(!retrying)missed.push(p);}page++;assisted=false;if(page<recallList.length)render();else if(missed.length&&!retrying){retrying=true;recallList=missed;page=0;render()}else {const all=e.subtasks.every(t=>events.filter(x=>x.id===t.id).at(-1)?.status==='recognized');next(all?'recall-complete':'unverified')}};setupSpeech(p.expected_cs,advance,{hidden:true});reveal(p.expected_cs);dock.append(btn('Микрофон',mic,'primary'),btn('Дараах',()=>advance(assisted?'assisted':'unverified')),btn('Санахгүй байна',()=>advance('missed')));}
  else {note('Дэмжигдээгүй дасгал');dock.append(btn('Алгасах',skip))}
  if(step===0)audioPackControl();
 }
 function finish(){frame('Хичээлийн үр дүн');const counts={};for(const e of events)counts[e.status]=(counts[e.status]||0)+1;const finalById=new Map(events.map(x=>[x.id,x.status]));const incomplete=[...finalById.values()].filter(x=>['skipped','missed','unverified','assisted','prak-practiced'].includes(x)).length;body.append(el('h2',incomplete?'Дасгалын оролдлого дууслаа':'Танилтын дасгал амжилттай','result-title'),el('p','Зөв сонголт: '+(counts.correct||0)),el('p','Бүтэн хэллэг танигдсан: '+(counts.recognized||0)),el('p','AI дуудлагын дасгал: '+(counts['prak-practiced']||0)),el('p','Шалгаагүй / тусламжтай / алгассан: '+incomplete),el('p','AI-ийн дуудлагын зөвлөмж нь баталгаажсан оноо биш.','muted'));if(attempts.length){body.append(el('h2','Дахин анхаарах'));for(const a of attempts.slice(-12)){const item=el('div','','result-item');item.append(el('strong',a.target||'Дасгал'),el('p','Танигдсан / сонгосон: '+a.heard,'muted'));if(a.missing.length)item.append(el('p','Давтах: '+a.missing.join(', ')));body.append(item)}}else body.append(el('p','Алдаа бүртгэгдээгүй. Дараагийн удаа цээжээр давтаарай.','muted'));dock.append(btn('Хичээлүүд рүү буцах',close,'primary'))}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){clearTimeout(autoTimer);stopCapture();stopPlayback();meterIdle('Микрофон түр зогссон')}});
 launch.onclick=()=>{dialog.showModal();index?pick():load()};return {dialog,launch,open};
}
if(new URLSearchParams(location.search).get('privateLesson')==='1')mountPrivateLesson();
