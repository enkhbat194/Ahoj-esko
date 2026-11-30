import {unpackWeights,analyze} from './prak-core.mjs';
import {toMono16k} from './speech-pcm.mjs';
let weightsPromise;
export function loadPrak(){if(!weightsPromise)weightsPromise=fetch(new URL('./prak-weights.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error('Prak загвар татаж чадсангүй.');return r.arrayBuffer()}).then(unpackWeights).catch(e=>{weightsPromise=null;throw e});return weightsPromise}
export async function decodeRecordedPCM(blob){
 if(!blob?.size)throw Error('Бичлэг хоосон.');
 const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)throw Error('Аудио боловсруулалт дэмжихгүй.');
 const ctx=new Ctx();
 try{const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());return toMono16k(Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i)),decoded.sampleRate)}finally{await ctx.close().catch(()=>{})}
}
export async function assessBlob(blob,target){
 const pcm=await decodeRecordedPCM(blob),w=await loadPrak(),t=performance.now(),result=analyze(pcm,w,target.phones);
 return {...result,ms:Math.round(performance.now()-t),source:target.source,calibrated:false}
}
// Single microphone owner; abort releases tracks even if permission arrives late.
export function capturePrak({seconds=6,onState=()=>{}}={}){
 let stream,rec,timer,watchdog,done=false,stopPending=false,resolve,reject;
 const result=new Promise((a,b)=>{resolve=a;reject=b});
 function clean(){clearTimeout(timer);clearTimeout(watchdog);stream?.getTracks().forEach(t=>t.stop())}
 function finish(err,blob){if(done)return;done=true;clean();if(rec?.state==='recording')try{rec.stop()}catch{};err?reject(err):resolve(blob)}
 function stop(){stopPending=true;if(rec?.state==='recording')rec.stop()}
 function cancel(){finish(new DOMException('Зогсоосон','AbortError'))}
 (async()=>{try{
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Микрофон бичлэг дэмжихгүй.');
  stream=await navigator.mediaDevices.getUserMedia({audio:true});
  if(done){clean();return}
  if(stopPending){cancel();return}
  const chunks=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onerror=e=>finish(e.error||Error('Бичлэгийн алдаа'));
  rec.onstop=()=>finish(null,new Blob(chunks,{type:rec.mimeType||chunks[0]?.type||'audio/mp4'}));
  rec.start();onState('recording');timer=setTimeout(stop,seconds*1000);watchdog=setTimeout(()=>finish(Error('Бичлэгийн хугацаа хэтэрсэн.')),(seconds+5)*1000);
 }catch(e){finish(e)}})();
 return {result,stop,cancel};
}
