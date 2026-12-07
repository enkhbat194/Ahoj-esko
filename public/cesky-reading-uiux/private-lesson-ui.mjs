import {inspectLessonPack,selectDraftLesson,evaluateObjective} from './lesson-data-adapter.mjs?v=forest13';
import {saveLessonCards} from './lesson-cards.mjs?v=forest13';
import {groupAlphabet} from './course-dashboard.mjs?v=forest17';
import {resolveTarget} from './prak-target.mjs';
import {practiceFeedback} from './prak-feedback.mjs';
import {capturePrak,assessBlob,loadPrak,decodeRecordedPCM} from './prak-capture.mjs?v=speech3';
import {isCourseVoskReady,loadCourseVosk,recognizeCoursePCM} from './course-vosk.mjs?v=speech3';
import {cachedCourseAudio,loadCourseAudio,installCourseAudio,findCourseAudio,ensureCourseAudio,watchCourseAudio,courseReferenceIds} from './lesson-audio-store.mjs?v=3';

export const speechWords = text => String(text??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)??[];
export function alignSpeech(expected,heard){
 const a=speechWords(expected),b=speechWords(heard), d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)d[i][j]=a[i]===b[j]?1+d[i+1][j+1]:Math.max(d[i+1][j],d[i][j+1]);
 const matched=[];let i=0,j=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){matched.push(i++);j++}else if(d[i+1][j]>=d[i][j+1])i++;else j++}
 return {words:a,matched,exact:a.length>0&&a.length===b.length&&a.every((v,k)=>v===b[k])};
}

// Accept a complete utterance repeated verbatim, not arbitrary extra words.
export function alignCourseSpeech(expected,heard){
 const check=alignSpeech(expected,heard);
 if(check.exact)return check;
 const a=check.words,b=speechWords(heard);
 if(a.length&&b.length>a.length&&b.length%a.length===0&&b.every((word,i)=>word===a[i%a.length])){
  return {...check,matched:a.map((_,i)=>i),exact:true};
 }
 return check;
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

/* Forest Glass nine-step lesson layout; scoped away from alphabet and result views. */
.ah-private.ah-nine{gap:12px;background:radial-gradient(ellipse at 90% 2%,#163326 0%,transparent 55%),#07130e;padding:max(10px,env(safe-area-inset-top)) 16px max(12px,env(safe-area-inset-bottom));color:#f5f7f5}
.ah-private.ah-nine .top{gap:10px;min-height:46px;align-items:center;flex:none}.ah-private.ah-nine .nine-close{width:44px;height:44px;min-width:44px;padding:0;border-radius:50%;font-size:27px;font-weight:400}.ah-private.ah-nine .nine-progress{flex:1;height:10px;min-width:0;background:#b1f0cf16;border-radius:20px;overflow:hidden}.ah-private.ah-nine .nine-progress>span{display:block;height:100%;border-radius:20px;background:linear-gradient(90deg,#61c794,#b9f2d0)}.ah-private.ah-nine .nine-count{font-size:13px;color:#cbd6ce;font-variant-numeric:tabular-nums;white-space:nowrap}.ah-private.ah-nine .nine-mic-state{display:none;font-size:11px;padding:5px 8px;border-radius:999px;white-space:nowrap}.ah-private.ah-nine .nine-mic-state[data-active=true]{display:block;background:#f2b84b;color:#07130e}
.ah-private.ah-nine .body,.ah-private.ah-nine .body.is-speech,.ah-private.ah-nine .body.is-prak{display:flex;flex-direction:column;gap:12px;justify-content:flex-start;flex:1;min-height:0;overflow:auto;scrollbar-width:none}.ah-private.ah-nine .nine-coach{display:flex;align-items:flex-start;gap:10px;flex:none}.ah-private.ah-nine .nine-coach-mark{width:42px;height:42px;border-radius:15px;background:#1f4735;color:#a9edc6;display:grid;place-items:center;font-weight:800;font-size:16px;flex:none;border:1px solid #a9edc64a}.ah-private.ah-nine .nine-coach-copy{flex:1;min-width:0;background:#163326a6;border:1px solid #b6edcd30;border-radius:6px 20px 20px 20px;padding:11px 13px;color:#f5f7f5;font-size:15px;line-height:1.45}.ah-private.ah-nine .nine-coach-copy p{margin:0}.ah-private.ah-nine .nine-coach-copy .term{color:#a9edc6;font-size:13px;margin-top:5px}
.ah-private.ah-nine .nine-center{flex:1;display:flex;flex-direction:column;justify-content:safe center;align-items:stretch;gap:13px;min-height:0;padding:4px 0;flex-shrink:0}.ah-private.ah-nine .nine-center>*{flex-shrink:0}.ah-private.ah-nine .nine-center .panel{border:0;background:none;box-shadow:none;backdrop-filter:none;padding:0;text-align:center}.ah-private.ah-nine .nine-center .panel:empty{display:none}.ah-private.ah-nine .nine-center .cz,.ah-private.ah-nine .nine-center .speech-target{font-size:clamp(24px,6.6vw,34px);font-weight:750;line-height:1.38;letter-spacing:-.3px;text-align:center;justify-content:center;padding:0;color:#f5f7f5}.ah-private.ah-nine .speech-target span{color:#f5f7f5}.ah-private.ah-nine .speech-target .recognized{color:#a9edc6}.ah-private.ah-nine .speech-target .missed{color:#f2b84b}.ah-private.ah-nine .nine-translation{text-align:center;color:#a9edc6;font-size:clamp(15px,4.4vw,21px);font-weight:600;margin:0;line-height:1.4}.ah-private.ah-nine .nine-center .round-audio{align-self:center;width:56px;height:56px;background:#163326;border-color:#b6edcd40}.ah-private.ah-nine .nine-replay-label{text-align:center;color:#cbd6ce;font-size:12px;margin-top:-7px}.ah-private.ah-nine .nine-center .transcript{min-height:18px;font-size:13px;color:#cbd6ce;margin:0}.ah-private.ah-nine .nine-center .small-action{align-self:center;border:1px solid #b6edcd40;border-radius:999px;background:#163326;color:#f5f7f5;min-height:44px;padding:8px 15px}
.ah-private.ah-nine .nine-actions{display:flex;justify-content:center;align-items:stretch;gap:12px}.ah-private.ah-nine .nine-actions button{min-height:48px;min-width:86px;padding:9px 12px;background:#16332666;color:#cbd6ce;border:1px solid #b6edcd30;border-radius:17px;font-size:13px}.ah-private.ah-nine .dock{gap:10px;padding-bottom:0}.ah-private.ah-nine .dock button.round-mic{width:100%;min-height:58px;height:auto;border-radius:19px;display:flex;justify-content:center;align-items:center;gap:9px;background:linear-gradient(135deg,#b9f2d0,#83d5a5);color:#10291d;box-shadow:0 8px 24px #0005;font-size:17px;padding:12px;font-weight:750}.ah-private.ah-nine .dock button.round-mic[data-active=true]{outline:0;background:#f2b84b;color:#07130e;box-shadow:0 0 18px #f2b84b35}.ah-private.ah-nine .dock button.round-mic svg{flex:none}.ah-private.ah-nine .dock .practice-next:not([hidden]){background:#163326;color:#f5f7f5;border-color:#a9edc670}.ah-private.ah-nine[data-screen=recall] .dock button.round-mic{width:76px;height:76px;min-height:76px;border-radius:50%;padding:20px}.ah-private.ah-nine[data-screen=recall] .dock button.round-mic .nine-mic-label{display:none}
.ah-private.ah-nine .nine-pair-count{text-align:center;color:#cbd6ce;font-size:13px;margin:0}.ah-private.ah-nine .nine-center .grid{gap:8px;align-items:stretch}.ah-private.ah-nine .grid>div{gap:8px}.ah-private.ah-nine .grid button{min-height:46px;padding:8px 9px;background:#16332690;font-size:clamp(12px,3.8vw,16px);line-height:1.25}.ah-private.ah-nine .grid button:disabled{background:#1f4735;color:#a9edc6;opacity:.58}.ah-private.ah-nine .grid button.chosen{border-color:#a9edc6;background:#1f4735}.ah-private.ah-nine .nine-options{display:flex;justify-content:center;flex-wrap:wrap;gap:9px}.ah-private.ah-nine .nine-options button{flex:1 1 27%;min-width:0;max-width:100%;min-height:50px;font-size:16px;font-weight:650;background:#163326}.ah-private.ah-nine .nine-blank{display:inline-block;min-width:74px;padding:3px 10px;border:2px solid #b6edcd54;background:#163326;border-radius:13px;color:#cbd6ce;vertical-align:middle}
.ah-private.ah-nine .order-answer{min-height:72px;justify-content:center;background:#16332690;border:1px solid #b6edcd40;border-radius:20px;padding:12px;gap:7px}.ah-private.ah-nine .nine-slot{display:inline-block;min-width:37px;min-height:41px;border:1px solid #b6edcd35;border-radius:9px;background:#b6edcd0a}.ah-private.ah-nine .order-bank{justify-content:center;gap:7px}.ah-private.ah-nine .order-bank button{background:#163326;font-weight:650;padding:8px 12px}.ah-private.ah-nine .nine-order-tools{display:flex;justify-content:flex-end;gap:8px}.ah-private.ah-nine .nine-order-tools button{min-height:44px;font-size:13px;color:#cbd6ce}
.ah-private.ah-nine[data-screen=dialogue] .nine-center{justify-content:flex-start;padding-top:12px}.ah-private.ah-nine .nine-question{display:flex;align-items:center;gap:9px}.ah-private.ah-nine .nine-question .nine-coach-mark{width:36px;height:36px;border-radius:50%;font-size:13px}.ah-private.ah-nine .nine-question-copy{flex:1;display:flex;gap:7px;align-items:center;min-width:0;background:#163326;border:1px solid #b6edcd40;border-radius:20px 20px 20px 5px;padding:10px 12px}.ah-private.ah-nine .nine-question-copy p{font-size:clamp(17px,4.8vw,23px);font-weight:650;text-align:left;margin:0;flex:1}.ah-private.ah-nine .nine-question-copy .round-audio{width:44px;height:44px;min-width:44px;flex:none}.ah-private.ah-nine .nine-recall-progress{display:flex;gap:7px;justify-content:center;align-items:center}.ah-private.ah-nine .nine-recall-progress span{width:9px;height:9px;border-radius:10px;background:#b6edcd35}.ah-private.ah-nine .nine-recall-progress .current{width:24px;background:#a9edc6}.ah-private.ah-nine .nine-recall-progress .done{background:#6bb18a}.ah-private.ah-nine .nine-status{text-align:center;color:#cbd6ce;font-size:13px;min-height:18px;margin:0}.ah-private.ah-nine .message{font-size:13px;line-height:1.3}
@media(max-height:700px){.ah-private.ah-nine{gap:6px;padding-left:12px;padding-right:12px}.ah-private.ah-nine .body,.ah-private.ah-nine .body.is-speech,.ah-private.ah-nine .body.is-prak{gap:7px}.ah-private.ah-nine .nine-coach-copy{font-size:13px;padding:8px 10px}.ah-private.ah-nine .nine-coach-mark{width:34px;height:34px}.ah-private.ah-nine .nine-center{gap:8px;padding:0}.ah-private.ah-nine .grid,.ah-private.ah-nine .grid>div{gap:5px}.ah-private.ah-nine .grid button{min-height:44px;padding:5px 7px}.ah-private.ah-nine .dock{gap:6px}.ah-private.ah-nine .dock button.round-mic{min-height:50px;padding:8px}.ah-private.ah-nine[data-screen=recall] .dock button.round-mic{width:64px;height:64px;min-height:64px}.ah-private.ah-nine .nine-actions button{min-height:44px}}

`;document.head.append(style);
 const launch=el('button','Хувийн хичээл','ah-private-launch');if(showLaunch)root.append(launch);
 let micAuthorized=false;let index,lesson,step=0,page=0,events=[],assisted=false,busy=false,timer,recognition,epoch=0,missed=[],retrying=false,recallList=[],speech=null,media=null,audioContext=null,meterFrame=0,autoTimer=0,attempts=[], review={}, captureGeneration=0, playbackGeneration=0, meterTask=null, watchdog=0, audioPlaying=false, prakCapture=null, prakPending=false, voskAbort=null;
 const btn=(txt,fn,cls='')=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;if(txt==='Микрофон'){b.className+=' round-mic';b.setAttribute('aria-label',txt);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></svg>'}return b};
 const cancel=()=>{epoch++;clearTimeout(timer);clearTimeout(autoTimer);stopCapture();stopPlayback();speech=null;busy=false};
 const close=()=>{cancel();dialog.close()};dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 let body,dock,msg,coursePlayer=null,courseURL=null;
 loadCourseAudio().catch(()=>{});
 function frame(title,sub='') {cancel();dialog.classList.remove('ah-nine');delete dialog.dataset.screen;dialog.replaceChildren();const top=el('div','','row top');top.append(btn('Гарах',close),el('strong',title,'lesson-name'));dialog.append(top);if(sub)dialog.append(el('div',sub,'muted'));body=el('div','','body');dock=el('div','','dock');msg=el('div','','message');msg.setAttribute('role','status');dialog.append(body,msg,dock)}
 function note(t){msg.textContent=t}
 function load(){frame('Хувийн сургалт','Ноорог · өгөгдөл төхөөрөмжөөс гарахгүй');body.append(el('h2','PHASE 5 багц сонгох'),el('p','ZIP-ийг задлаад AHOJ_UNIFIED_DATA.json файлыг сонгоно.'));const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Сургалтын JSON файл');body.append(file);file.onchange=async()=>{const generation=epoch;try{const f=file.files[0];if(!f)return;if(f.size>64*1024*1024)throw Error('Файл хэт том');const data=JSON.parse(await f.text());if(generation!==epoch)return;const next=inspectLessonPack(data);if(next.issues.length)throw Error('Бүтцийн зөрчил: '+next.issues.length);index=next;pick()}catch(e){if(generation===epoch)note('Унших боломжгүй: '+e.message)}};if(index)dock.append(btn('Өмнө нээсэн багц',pick,'primary'))}
 function pick(){frame('Хичээл сонгох',index.counts.core+' үндсэн хичээл · Ноорог');const levels=el('select');levels.setAttribute('aria-label','Түвшин');for(const level of ['A0','A1','A2','B1','B2'])levels.append(new Option(level,level));const list=el('select');list.setAttribute('aria-label','Хичээл');function fill(){list.replaceChildren();for(const l of index.lessons.values())if(!l.alphabet?.length&&l.id.startsWith(levels.value+'-'))list.append(new Option(l.id+' — '+(l.objective_mn||''),l.id))}levels.onchange=fill;fill();body.append(el('h2','Сургалтын дараалал'),levels,list,el('p','Үсэг, авиа болон үндсэн сургалт.','muted'));dock.append(btn('Эхлэх',()=>{if(!list.value)return;lesson=selectDraftLesson(index,list.value);attempts=[];review={};step=page=0;events=[];missed=[];retrying=false;recallList=[];render()},'primary'),btn('Өөр багц сонгох',load))}
 function open(data,id){const checked=inspectLessonPack(data);if(checked.issues.length)throw Error('Invalid lesson pack');index=checked;const raw=id.startsWith('A0-ALPHA-G')?groupAlphabet(data).find(g=>g.id===id):index.lessons.get(id);lesson=raw?.alphabet?.length?{kind:"private-draft",id,objective_mn:raw.objective_mn,alphabet:true,steps:raw.exercises.map(e=>{const letter=raw.alphabet.find(a=>e.id.startsWith(a.id+"-S"));if(!letter)throw Error("Missing letter");return {...e,screen:"alphabet",letterRecord:letter}})}:selectDraftLesson(index,id);attempts=[];review={};if(lesson.kind!=='private-draft')return;if(!dialog.open)dialog.showModal();step=page=0;events=[];missed=[];retrying=false;recallList=[];assisted=false;const saved=progress?.get(id);if(saved&&saved.events.length<lesson.steps.length&&saved.total===lesson.steps.length&&saved.events.every((e,i)=>e.id===lesson.steps[i].id)){events=saved.events.map(e=>({...e}));step=events.length}render()}
 function record(id,status){const core=lesson.steps[step]?.id===id;events.push({id,status,...(core&&Object.keys(review).length?{review:{...review}}:{})})}
 function addReview(kind){review[kind]=Math.min(100,(review[kind]||0)+1)}
 function addAttempt(a,kind='objective'){attempts.push(a);addReview(kind)}
 function next(status){if(busy)return;record(lesson.steps[step].id,status);if(progress){const byId=new Map(events.map(e=>[e.id,e]));const prefix=lesson.steps.slice(0,step+1).map(e=>byId.get(e.id));if(progress.save(lesson.id,prefix,lesson.steps.length)===false){events.pop();note('Ахиц хадгалагдсангүй. Төхөөрөмжийн хадгалалт, нэвтрэлтийг шалгаад дахин оролдоно уу.');return;}}step++;review={};page=0;assisted=false;missed=[];retrying=false;recallList=[];if(step>=lesson.steps.length)finish();else render()}
 function delayed(fn){busy=true;timer=setTimeout(()=>{busy=false;fn()},650)}
 // One capture owner at a time. Safari cannot pass a MediaStreamTrack to SpeechRecognition.
 // Native recognition has event status only; real amplitude is measured separately there.
 // Display-only sensitivity. Raw samples and STT input are never amplified.
function signalLevel(rms){const db=20*Math.log10(Math.max(Number.isFinite(rms)?rms:0,0.000001));return {db,level:Math.max(0,Math.min(1,(db+80)/50))}}
 function clearWatchdog(){clearTimeout(watchdog);watchdog=0}
 function activeMic(on){if(on)micAuthorized=true;const b=dock?.querySelector('.round-mic');if(b){if(on)b.setAttribute('data-active','true');else b.removeAttribute('data-active');b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',on?'Микрофон зогсоох':'Микрофон');const label=b.querySelector('.nine-mic-label');if(label)label.textContent=on?'Сонсож байна…':dialog.dataset.screen==='dialogue'?'Амаар хариулах':dialog.dataset.screen==='recall'?'Чехээр хэлэх':'Дуудлага шалгах'}const badge=dialog.querySelector('.nine-mic-state');if(badge)badge.dataset.active=String(!!on)}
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
  let pack=cachedCourseAudio()||await loadCourseAudio().catch(()=>null);if(!valid())return;
  // Leave the alphabet/CD1 path unchanged. Normal lessons use registered MP3 only.
  const normal=lesson?.alphabet!==true;
  const exactIds=normal?courseReferenceIds(index?.audio,ids,text):ids;
  if(normal&&!pack){
   note('Хичээлийн аудио татаж, шалгаж байна…');
   try{pack=await ensureCourseAudio(index.audio)}catch(err){if(valid())note('Аудио бэлэн биш: '+err.message);return}
   if(!valid())return;
  }
  const hit=findCourseAudio(pack,index?.audio,exactIds,text);
  if(speech)meterIdle('Жишээ дуу тоглож байна');
  if(hit){courseURL=URL.createObjectURL(hit.blob);coursePlayer=document.createElement('audio');coursePlayer.preload='auto';coursePlayer.src=courseURL;coursePlayer.onended=done;coursePlayer.onerror=fail;audioPlaying=true;note('Бэлэн аудио · '+hit.voice.split('-').at(-1));try{await coursePlayer.play()}catch{fail()}return}
  if(normal){if(speech)meterIdle('Баталгаатай ID-тай аудио байхгүй');note('Энэ хэллэгийн бэлэн MP3 холбогдоогүй. Дахин сонсох эсвэл алгасах боломжтой.');return}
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
 function reveal(text,host=body,label='Хариулт харах'){if(!text)return;const p=el('p','','cz');p.hidden=true;const b=btn(label,()=>{if(busy)return;assisted=true;b.hidden=true;if(speech){speech.hidden=false;speech.target.hidden=false;paintSpeech(speech.covered)}else{p.hidden=false;p.textContent=text}},'small-action');host.append(b,p)}
 function paintSpeech(matched,final=false){if(!speech)return;const set=new Set(matched);speech.spans.forEach((x,i)=>{const hit=set.has(i);x.className=hit?'recognized':final?'missed':'';x.textContent=speech.hidden&&!hit?'•'.repeat(Math.min(7,speech.words[i].length)):speech.words[i]})}
 function setupSpeech(expected,onDone,{hidden=false,strict=true,ipa=null}={}){
  const words=String(expected??'').match(/[\p{L}\p{N}]+(?:[^\p{L}\p{N}\s]+)?/gu)??[],target=el('div','','speech-target'),spans=words.map(w=>el('span',w));target.append(...spans);target.hidden=hidden;
  const transcript=el('div','Микрофоныг дарж хэлээрэй.','transcript');transcript.setAttribute('aria-live','polite');
  const meter=el('div','','meter'),bars=Array.from({length:23},()=>el('i'));meter.append(...bars);const meterLabel=el('div','','meter-label');
  // Keep legacy diagnostic nodes detached: they must not consume learner screen space.
  const speechHost=body.querySelector('.nine-center')||body;speechHost.append(target,transcript);body.classList.add('is-prak','is-speech');
  speech={expected,words,spans,target,hidden,strict,covered:[],transcript,meter,bars,meterLabel,onDone,hadError:false,prak:!hidden?resolveTarget(expected,ipa):null,practiced:false};
  const current=speech;paintSpeech([]);
  if(words.length){
   const switcher=btn('Нөөц яриа таних',()=>{if(speech!==current)return;clearTimeout(autoTimer);stopCapture();stopPlayback();current.useBrowser=true;switcher.hidden=true;transcript.textContent='Микрофоныг дарж хэлээрэй.'},'small-action');
   switcher.hidden=true;current.fallback=switcher;speechHost.append(switcher);
  }
  if(lesson?.alphabet===true&&current.prak)loadPrak().catch(()=>{});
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
   current.practiced=true;const b=dock.querySelector('.practice-next');if(b){b.hidden=false;b.textContent='Дараах';b.classList.add('primary')}
   note('');
  }catch(e){if(live()&&e.name!=='AbortError'){current.transcript.textContent=e.message;if(current.fallback)current.fallback.hidden=false;note('')}}
  finally{if(live()){prakCapture=null;prakPending=false;activeMic(false)}}
 }
 let cloudSpeechAllowed=false;
 function pcmWav(pcm){
  const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b),put=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  put(0,'RIFF');v.setUint32(4,b.byteLength-8,true);put(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,pcm.length*2,true);
  for(let i=0;i<pcm.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(0.999969,pcm[i]))*32768),true);
  return b;
 }
 async function cloudSpeech(){
  if(!speech||busy||document.hidden)return;
  if(prakCapture){prakCapture.stop();return}
  if(prakPending)return;
  clearTimeout(autoTimer);stopPlayback();stopCapture();const current=speech,g=captureGeneration;
  const live=()=>g===captureGeneration&&speech===current&&dialog.open&&!document.hidden;
  const abort=new AbortController();voskAbort=abort;
  current.transcript.textContent='Микрофон нээж байна…';note('');
  const cap=capturePrak({seconds:current.words.length>3?8:4,onState:()=>{if(live()){activeMic(true);current.transcript.textContent='Яриад микрофоныг дахин дар.'}}});
  prakCapture=cap;let timeout;
  try{
   const blob=await cap.result;if(!live())return;prakCapture=null;prakPending=true;activeMic(false);current.transcript.textContent='Яриаг онлайнаар таньж байна…';
   const pcm=await decodeRecordedPCM(blob);if(!live())return;
   if(pcm.length<3200){current.transcript.textContent='Бичлэг хэт богино. Дахин хэлээрэй.';return;}
   timeout=setTimeout(()=>abort.abort(),18000);
   const response=await fetch('/api/private-lessons/speech',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav'},body:pcmWav(pcm),signal:abort.signal});
   if(!live())return;
   if(!response.ok){current.transcript.textContent=response.status===429?'Яриа таних эрх түр хязгаарлагдсан. Дахин оролдох эсвэл алгасах боломжтой.':response.status===401?'Дахин нэвтэрнэ үү.':'Онлайн яриа танилт боломжгүй. Сүлжээг шалгана уу.';return;}
   const data=await response.json();if(!live())return;
   if(typeof data.text!=='string')throw Error('Invalid transcript');
   const heard=data.text.trim(),check=alignCourseSpeech(current.expected,heard);
   const card=el('div','','prak-feedback');card.dataset.kind=check.exact?'close':'retry';
   card.append(el('strong',check.exact?'Зөв хэллэг танигдлаа':heard?'Дахин хэлээрэй':'Яриа тод танигдсангүй.'));
   if(heard)card.append(el('p',heard));current.transcript.replaceChildren(card);paintSpeech(check.matched,true);
   if(check.exact){current.covered=check.matched;const fn=current.onDone;delayed(()=>fn(assisted?'assisted':'recognized'));return}
   if(heard){current.hadError=true;addAttempt({target:current.expected,heard,missing:check.words.filter((_,i)=>!check.matched.includes(i))},'recognition')}
  }catch(e){if(live())current.transcript.textContent=e.name==='AbortError'?'Онлайн танилтын хугацаа хэтэрсэн. Дахин оролдоорой.':'Яриа танихад алдаа гарлаа. Дахин оролдоорой.';}
  finally{clearTimeout(timeout);if(live()){prakCapture=null;prakPending=false;voskAbort=null;activeMic(false)}}
 }
 async function localVosk(){
  if(!speech||busy||document.hidden)return;
  if(prakCapture){prakCapture.stop();return}
  if(prakPending)return;
  clearTimeout(autoTimer);stopPlayback();stopCapture();const current=speech,g=captureGeneration;
  const live=()=>g===captureGeneration&&speech===current&&dialog.open&&!document.hidden;
  if(lesson?.alphabet===true&&!isCourseVoskReady()){
   prakPending=true;current.transcript.textContent='Яриа таних загвар бэлтгэж байна…';note('');
   try{await loadCourseVosk();if(live())current.transcript.textContent='Микрофоныг дарж хэлээрэй.'}catch(e){if(live()){current.transcript.textContent='Яриа таних загвар нээгдсэнгүй. Дахин оролдоорой.';if(current.fallback)current.fallback.hidden=false}}finally{if(live())prakPending=false}
   return;
  }
  // A manual tap must acquire the microphone immediately, even during a cold model load.
  // The model can finish loading while the one recording is captured.
  current.transcript.textContent='Микрофон нээж байна…';note('');
  const abort=new AbortController();voskAbort=abort;
  const cap=capturePrak({seconds:current.words.length>3?10:6,onState:()=>{if(live()){activeMic(true);current.transcript.textContent='Дуусаад микрофоныг дахин дар.'}}});
  prakCapture=cap;
  try{
   const blob=await cap.result;if(!live())return;prakCapture=null;prakPending=true;activeMic(false);current.transcript.textContent='Шалгаж байна…';
   const pcm=await decodeRecordedPCM(blob);if(!live())return;
   if(!isCourseVoskReady())current.transcript.textContent='Яриа таних загвар бэлтгэж байна · бичлэг хадгалагдсан…';
   const result=await recognizeCoursePCM(pcm,{signal:abort.signal});if(!live())return;
   const heard=result.text?.trim()||'',check=(lesson?.alphabet===true?alignSpeech:alignCourseSpeech)(current.expected,heard);
   const card=el('div','','prak-feedback');card.dataset.kind=check.exact?'close':'retry';
   card.append(el('strong',check.exact?'Зөв хэллэг танигдлаа':'Дахин хэлээрэй'));
   if(heard)card.append(el('p',heard));else card.append(el('p','Яриа тод танигдсангүй.'));
   current.transcript.replaceChildren(card);
   if(check.exact){current.covered=check.matched;paintSpeech(check.matched,true);const fn=current.onDone;delayed(()=>fn(assisted?'assisted':'recognized'));return}
   paintSpeech(check.matched,true);
   if(heard){current.hadError=true;addAttempt({target:current.expected,heard,missing:check.words.filter((_,i)=>!check.matched.includes(i))},'recognition')}
  }catch(e){if(live()&&e.name!=='AbortError'){current.transcript.textContent='Яриа танихад алдаа гарлаа. Дахин оролдоорой.';if(lesson?.alphabet===true&&current.fallback)current.fallback.hidden=false}}
  finally{if(live()){prakCapture=null;prakPending=false;voskAbort=null;activeMic(false)}}
 }
 async function mic(trigger='manual'){
  if(speech&&lesson?.alphabet!==true){
   if(busy||document.hidden)return;
   if(trigger==='auto'&&(!micAuthorized||prakPending||prakCapture||audioPlaying))return;
   // Online transcription requires a deliberate first consent; no automatic upload before it.
   if(!cloudSpeechAllowed){if(trigger==='auto')return;if(!window.confirm('Яриаг танихын тулд богино микрофоны бичлэг Google Gemini API-д илгээгдэнэ. AHOJ бичлэгийг хадгалахгүй. Онлайн танилтыг ашиглах уу?'))return;cloudSpeechAllowed=true;}
   return cloudSpeech();
  }
  if(speech&&!speech.useBrowser){if(trigger!=='auto'||(dialog.classList.contains('ah-nine')&&micAuthorized&&!prakPending&&!prakCapture))return speech.prak?localPrak():localVosk();return}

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
 function render(){
 const e=lesson.steps[step];frame(lesson.objective_mn||'Хичээл',(step+1)+' / '+lesson.steps.length);
 if(e.screen==='alphabet'){const bar=el('div','','bar');for(let i=0;i<6;i++){const current=step%6,previous=lesson.steps[step-current+i],completed=previous&&events.some(v=>v.id===previous.id&&['correct','recognized','recall-complete'].includes(v.status));bar.append(el('span','',i===current?'current':i<current&&completed?'past':''))}dialog.insertBefore(bar,body);body.append(el('h2',e.prompt_mn||'Дасгал'));const panel=el('div','','panel');body.append(panel);alphabetStep(e,panel,(s,cls='')=>{if(s)panel.append(el('p',s,cls))});if(step===0)audioPackControl();return}
 dialog.classList.add('ah-nine');dialog.dataset.screen=e.screen;dialog.setAttribute('aria-label',lesson.objective_mn||'AHOJ хичээл');
 const top=dialog.querySelector('.top'),exit=top.querySelector('button');exit.textContent='×';exit.className='nine-close';exit.setAttribute('aria-label','Хичээлээс гарах');
 const track=el('div','','nine-progress');track.setAttribute('role','progressbar');track.setAttribute('aria-label','Хичээлийн явц');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','9');track.setAttribute('aria-valuenow',String(step+1));const fill=el('span');fill.style.width=(100*(step+1)/9)+'%';track.append(fill);
 const micState=el('span','Микрофон','nine-mic-state');micState.dataset.active='false';top.replaceChildren(exit,track,el('span',(step+1)+'/9','nine-count'),micState);dialog.children[1].remove();
 const coach=el('div','','nine-coach'),mark=el('span','A','nine-coach-mark'),copy=el('div','','nine-coach-copy');mark.setAttribute('aria-hidden','true');coach.append(mark,copy);body.append(coach);
 const instructions=e.screen==='dialogue'?(e.scenario_mn?e.scenario_mn+'. Чехээр хариулаарай.':e.prompt_mn):e.screen==='recall'?'Монгол утгыг хараад чехээр цээжээр хэлээрэй.':e.prompt_mn;
 copy.append(el('p',instructions||'Дасгал'));if(e.screen==='listen-repeat'&&e.term_cs&&e.term_mn)copy.append(el('p','Шинэ үг: '+e.term_cs+' — '+e.term_mn,'term'));
 const center=el('div','','nine-center');body.append(center);const panel=el('div','','panel');center.append(panel);const show=(s,cls='')=>{if(s)panel.append(el('p',s,cls))};const skip=()=>next('skipped');
 const actions=(pairs,onSkip=skip)=>{const row=el('div','','nine-actions'),valid=(pairs||[]).filter(p=>typeof p?.cs==='string'&&p.cs.trim()&&typeof p?.mn==='string'&&p.mn.trim());if(valid.length){const add=btn('Флэшкарт+',async()=>{if(busy)return;const gen=epoch;add.disabled=true;try{const n=await saveLessonCards(valid);if(gen===epoch){add.textContent=n?'Хадгаллаа':'Хадгалсан';note('Карт энэ төхөөрөмжид хадгалагдсан.')}}catch(err){if(gen===epoch){add.disabled=false;note(err.message||'Карт хадгалагдсангүй.')}}});row.append(add)}row.append(btn('Алгасах',onSkip));dock.append(row)};
 const micButton=label=>{const b=btn('Микрофон',mic,'primary');b.append(el('span',label,'nine-mic-label'));dock.append(b);return b};const ready=()=>dock.append(el('p','Сонголтоо хийнэ үү','nine-status'));
 if(e.screen==='listen-repeat'){setupSpeech(e.expected_cs||e.cs,next);center.append(el('p',e.mn||'','nine-translation'));audio(e.cs,mic,true,e.audio_ids,'Дахин сонсох',center);center.append(el('span','Дахин сонсох','nine-replay-label'));actions([{cs:e.cs,mn:e.mn},{cs:e.term_cs,mn:e.term_mn}]);micButton('Дуудлага шалгах');const proceed=practiceNextButton('Дараах');proceed.hidden=true;dock.append(proceed)}
 else if(e.screen==='match'){
  const parts=e.subtasks?.length?e.subtasks:[e],p=parts[page],grid=el('div','','grid'),left=el('div'),right=el('div');grid.append(left,right);let chosen=-1,pairs=[];const count=el('p','0 / '+p.answer.length+' хослол'+(parts.length>1?' · '+(page+1)+'/'+parts.length:''),'nine-pair-count');center.append(count,grid);
  const L=p.left.map((s,i)=>btn(s,()=>{if(busy||L[i].disabled)return;chosen=i;L.forEach((b,j)=>{b.classList.toggle('chosen',j===i);b.setAttribute('aria-pressed',String(j===i))})}));
  const R=p.right.map((s,j)=>btn(s,()=>{if(busy||chosen<0||R[j].disabled)return;const pair={cs:p.left[chosen],mn:s};if(!p.answer.some(a=>a.cs===pair.cs&&a.mn===pair.mn)){addAttempt({target:p.left[chosen],heard:s,missing:[]});note('Дахин холбоорой');return}pairs.push(pair);L[chosen].disabled=true;L[chosen].classList.remove('chosen');L[chosen].setAttribute('aria-pressed','false');R[j].disabled=true;chosen=-1;count.textContent=pairs.length+' / '+p.answer.length+' хослол'+(parts.length>1?' · '+(page+1)+'/'+parts.length:'');if(pairs.length===p.answer.length&&evaluateObjective({...p,answer_mode:'match'},pairs)==='correct'){note('Зөв');delayed(()=>{if(page+1<parts.length){page++;render()}else next('correct')})}else note('')}));
  left.append(...L);right.append(...R);actions(parts.flatMap(t=>t.answer||[]));ready();
 }
 else if(e.screen==='gap'){
  const line=el('p','','cz');for(const v of String(e.masked_cs||'').split(/(_+)/)){if(!v)continue;if(/^_+$/.test(v))line.append(el('span','____','nine-blank'));else line.append(document.createTextNode(v))}panel.append(line);show(e.mn,'nine-translation');const choices=el('div','','nine-options');for(const o of e.options)choices.append(btn(o,()=>{if(busy)return;if(evaluateObjective(e,o)==='correct'){note('Зөв');delayed(()=>next('correct'))}else{addAttempt({target:e.answer,heard:o,missing:[]});note('Дахин сонгоорой')}}));center.append(choices);actions([]);ready()
 }
 else if(e.screen==='order'){
  show(e.mn,'nine-translation');reveal(e.hint?.answer_cs||e.answer.join(' '),center,'Чехээр харах');const answer=el('div','','order-answer');answer.setAttribute('aria-label','Сонгосон үгс');center.append(answer);const tools=el('div','','nine-order-tools'),bank=el('div','','row order-bank');center.append(tools,bank);let selected=[];
  const tiles=e.tokens.map((t,i)=>btn(t,()=>{if(busy||selected.includes(i))return;selected.push(i);update()}));
  function update(){answer.replaceChildren();for(let j=0;j<e.tokens.length;j++){if(j<selected.length){const i=selected[j],b=btn(e.tokens[i],()=>{if(!busy){selected.splice(j,1);update()}});b.setAttribute('aria-label',e.tokens[i]+' буцаах');answer.append(b)}else{const slot=el('span','','nine-slot');slot.setAttribute('aria-hidden','true');answer.append(slot)}}tiles.forEach((b,i)=>b.disabled=selected.includes(i));undo.disabled=reset.disabled=selected.length===0;if(selected.length===e.tokens.length){if(evaluateObjective(e,selected.map(i=>e.tokens[i]))==='correct'){note('Зөв');delayed(()=>next(assisted?'assisted':'correct'))}else{addAttempt({target:e.answer.join(' '),heard:selected.map(i=>e.tokens[i]).join(' '),missing:[]});note('Дарааллаа засна уу')}}}
  const undo=btn('↶ Буцаах',()=>{if(!busy){selected.pop();update()}}),reset=btn('Дахин',()=>{if(!busy){selected=[];update()}});tools.append(undo,reset);bank.append(...tiles);update();actions([]);ready()
 }
 else if(e.screen==='dialogue'){
  const target=e.expected_cs||e.answer_cs;if(!e.question_cs||!target){center.append(el('p','Асуулт эсвэл хариултын өгөгдөл дутуу.','nine-translation'));actions([]);return}
  const q=el('div','','nine-question'),avatar=el('span','A','nine-coach-mark'),bubble=el('div','','nine-question-copy');avatar.setAttribute('aria-hidden','true');bubble.append(el('p',e.question_cs));q.append(avatar,bubble);center.append(q);setupSpeech(target,next,{hidden:true});audio(e.question_cs,mic,true,e.audio_ids,'Асуулт дахин сонсох',bubble);reveal(e.hint?.answer_cs||e.answer_cs||target,center,'Жишиг хариулт харах');actions([{cs:e.question_cs,mn:e.question_mn},{cs:e.answer_cs,mn:e.answer_mn}]);micButton('Амаар хариулах')
 }
 else if(e.screen==='recall'){
  if(!recallList.length)recallList=e.subtasks.slice();const p=recallList[page],dots=el('div','','nine-recall-progress');dots.setAttribute('aria-label',(page+1)+' / '+recallList.length+(retrying?' · Давталт':''));for(let i=0;i<recallList.length;i++)dots.append(el('span','',i===page?'current':i<page?'done':''));body.insertBefore(dots,center);show(p.prompt_mn,'cz');
  const advance=status=>{record(p.id,status);if(status==='missed'){addAttempt({target:p.expected_cs,heard:'Санахгүй байна',missing:speechWords(p.expected_cs)},'recall');if(!retrying)missed.push(p)}page++;assisted=false;if(page<recallList.length)render();else if(missed.length&&!retrying){retrying=true;recallList=missed;page=0;render()}else{const all=e.subtasks.every(t=>events.filter(x=>x.id===t.id).at(-1)?.status==='recognized');next(all?'recall-complete':'unverified')}};
  setupSpeech(p.expected_cs,advance,{hidden:true});reveal(p.expected_cs,center,'Чехээр харах');micButton('Чехээр хэлэх');actions([],()=>advance('missed'));dock.append(el('p','Микрофоныг дарж хэлээрэй.','nine-status'))
 }else{center.append(el('p','Энэ дасгалын төрөл үндсэн 9 алхамд зөвшөөрөгдөөгүй.','nine-translation'));dock.append(btn('Гарах',close,'primary'))}
 if(step===0)audioPackControl();
 }
 function finish(){frame('Хичээлийн үр дүн');const counts={};for(const e of events)counts[e.status]=(counts[e.status]||0)+1;const finalById=new Map(events.map(x=>[x.id,x.status]));const incomplete=[...finalById.values()].filter(x=>['skipped','missed','unverified','assisted','prak-practiced'].includes(x)).length;body.append(el('h2',incomplete?'Дасгалын оролдлого дууслаа':'Танилтын дасгал амжилттай','result-title'),el('p','Зөв сонголт: '+(counts.correct||0)),el('p','Бүтэн хэллэг танигдсан: '+(counts.recognized||0)),el('p','AI дуудлагын дасгал: '+(counts['prak-practiced']||0)),el('p','Шалгаагүй / тусламжтай / алгассан: '+incomplete),el('p','AI-ийн дуудлагын зөвлөмж нь баталгаажсан оноо биш.','muted'));if(attempts.length){body.append(el('h2','Дахин анхаарах'));for(const a of attempts.slice(-12)){const item=el('div','','result-item');item.append(el('strong',a.target||'Дасгал'),el('p','Танигдсан / сонгосон: '+a.heard,'muted'));if(a.missing.length)item.append(el('p','Давтах: '+a.missing.join(', ')));body.append(item)}}else body.append(el('p','Алдаа бүртгэгдээгүй. Дараагийн удаа цээжээр давтаарай.','muted'));dock.append(btn('Хичээлүүд рүү буцах',close,'primary'))}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open){clearTimeout(autoTimer);stopCapture();stopPlayback();meterIdle('Микрофон түр зогссон')}});
 launch.onclick=()=>{dialog.showModal();index?pick():load()};return {dialog,launch,open};
}
if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('privateLesson')==='1')mountPrivateLesson();
