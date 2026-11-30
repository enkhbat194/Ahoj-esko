import {MAX_SECONDS} from './speech-pcm.mjs';
// Capture a single local recording; permission is requested only on user action.
export async function recordLocalSpeech({signal,seconds=8,onState=()=>{}}={}){
 if(!Number.isFinite(seconds)||seconds<1||seconds>MAX_SECONDS)throw Error('Бичлэгийн хугацаа буруу.');
 if(signal?.aborted)throw new DOMException('Зогсоосон','AbortError');
 if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Микрофон бичлэг дэмжигдэхгүй.');
 const stream=await navigator.mediaDevices.getUserMedia({audio:true});
 try{
  if(signal?.aborted)throw new DOMException('Зогсоосон','AbortError');
  return await new Promise((resolve,reject)=>{
   const rec=new MediaRecorder(stream),chunks=[];let timer,watchdog,done=false;
   const finish=(err,blob)=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(watchdog);signal?.removeEventListener('abort',abort);if(rec.state!=='inactive')try{rec.stop()}catch{};err?reject(err):resolve(blob)};
   const abort=()=>finish(new DOMException('Зогсоосон','AbortError'));
   signal?.addEventListener('abort',abort,{once:true});
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onerror=e=>finish(e.error||Error('Бичлэгийн алдаа'));
   rec.onstop=()=>{const blob=new Blob(chunks,{type:rec.mimeType||chunks[0]?.type||'audio/mp4'});blob.size?finish(null,blob):finish(Error('Бичлэг хоосон.'))};
   try{rec.start();onState('recording');timer=setTimeout(()=>{if(rec.state!=='inactive')rec.stop()},seconds*1000);watchdog=setTimeout(()=>finish(Error('Бичлэгийн хугацаа хэтэрсэн.')),(seconds+5)*1000)}catch(e){finish(e)}
  });
 }finally{for(const track of stream.getTracks())track.stop()}
}
