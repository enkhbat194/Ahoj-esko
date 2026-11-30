import {toMono16k,transcriptMatch} from './speech-pcm.mjs';
import {createVoskUtterance} from './vosk-utterance.mjs';
const $=id=>document.getElementById(id);
const status=$('status'),partial=$('partial'),result=$('result'),metrics=$('metrics'),load=$('load'),start=$('start'),stop=$('stop'),cancel=$('cancel'),unload=$('unload'),loading=$('loading');
let model=null,busy=false,session=null,loadFailed=false;
const expected='Dobrý den. Jak se máte?';
function controls(){load.disabled=busy||!!session||!!model||loadFailed;start.disabled=!model||busy||!!session;stop.disabled=!session||session.stopping;cancel.disabled=!session;unload.disabled=!model||busy||!!session;loading.hidden=!busy}
async function init(){
 if(busy||model||loadFailed)return;busy=true;controls();status.textContent='Загвар татаж, хөдөлгүүрт ачаалж байна…';
 const t=performance.now();let timer,candidate;
 try{
  if(!globalThis.Vosk?.createModel)throw Error('Vosk хөдөлгүүрийн файл ачаалагдсангүй.');
  // Stable absolute URL lets the upstream worker reuse its IndexedDB model storage.
  const url=new URL('./vosk-assets/cs-0.4-rhasspy.tar.gz',location.href).href;
  const pending=globalThis.Vosk.createModel(url,-1);
  pending.then(m=>{if(loadFailed)m.terminate()},()=>{});
  candidate=await Promise.race([pending,new Promise((_,rej)=>{timer=setTimeout(()=>rej(Error('Загвар ачаалах хугацаа хэтэрлээ. Сүлжээг шалгаад дэлгэцийг дахин нээнэ үү.')),180000)})]);
  if(!candidate.ready)throw Error('Загвар бэлэн биш.');
  model=candidate;status.textContent='Бэлэн · '+((performance.now()-t)/1000).toFixed(1)+' сек. Одоо ярьж болно.';
 }catch(e){loadFailed=true;candidate?.terminate();status.textContent=e?.message||'Загвар ачаалагдсангүй. Дэлгэцийг дахин нээнэ үү.'}finally{clearTimeout(timer);busy=false;controls()}
}
function releaseCapture(j){clearTimeout(j.timer);try{j.node?.disconnect();j.source?.disconnect();j.gain?.disconnect()}catch{}if(j.node)j.node.onaudioprocess=null;j.stream?.getTracks().forEach(t=>t.stop());j.ctx?.close().catch(()=>{})}
function finish(j,message){if(session!==j)return;releaseCapture(j);session=null;status.textContent=message;controls()}
function cancelNow(){const j=session;if(!j)return;j.rec?.cancel();finish(j,'Цуцалсан.')}
function stopNow(){const j=session;if(!j||j.stopping)return;j.stopping=true;releaseCapture(j);if(!j.rec){finish(j,'Бичлэг эхлээгүй.');return}status.textContent='Эцсийн текст гаргаж байна…';controls();j.rec.stop()}
async function begin(){
 if(!model||session)return;const j={stopping:false,frames:0};session=j;partial.textContent=result.textContent=metrics.textContent='';status.textContent='Микрофон нээж байна…';controls();
 try{
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC||!navigator.mediaDevices?.getUserMedia)throw Error('Микрофон дэмжигдэхгүй.');
  j.ctx=new AC();const resumed=j.ctx.resume();const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  if(session!==j){stream.getTracks().forEach(t=>t.stop());return}j.stream=stream;await resumed;if(session!==j)return;
  j.rec=createVoskUtterance(model,{onPartial:t=>{if(session===j)partial.textContent=t},onResult:r=>{if(session!==j)return;partial.textContent='';result.textContent=r.text||'Текст танигдсангүй.';metrics.textContent='Эхний текст: '+(r.firstPartialMs===null?'—':(r.firstPartialMs/1000).toFixed(2)+' сек')+' · Дуусгасны дараах саатал: '+(r.finalDelayMs/1000).toFixed(2)+' сек · Дуудлага үнэлээгүй';finish(j,transcriptMatch(expected,r.text).status==='text-match'?'Текст таарсан.':r.text?'Текст зөрүүтэй.':'Текст танигдсангүй.')},onError:e=>finish(j,e.message)});
  j.source=j.ctx.createMediaStreamSource(stream);j.node=j.ctx.createScriptProcessor(4096,1,1);j.gain=j.ctx.createGain();j.gain.gain.value=0;
  j.node.onaudioprocess=e=>{if(session!==j||j.stopping)return;try{const b=e.inputBuffer;j.rec.push(toMono16k([b.getChannelData(0)],b.sampleRate));j.frames++}catch(err){j.rec.cancel();finish(j,err.message)}};
  j.source.connect(j.node);j.node.connect(j.gain);j.gain.connect(j.ctx.destination);j.timer=setTimeout(stopNow,15000);
  status.textContent='Яриарай. Дуусмагц «Дуусгах» дар.';
 }catch(e){j.rec?.cancel();finish(j,e.message)}
}
load.onclick=init;start.onclick=begin;stop.onclick=stopNow;cancel.onclick=cancelNow;
unload.onclick=()=>{model?.terminate();model=null;status.textContent='Хөдөлгүүр хаагдсан. Дахин ачаалж болно.';controls()};
addEventListener('pagehide',()=>{cancelNow();model?.terminate();model=null});document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)cancelNow()});controls();
