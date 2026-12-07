// Shared course Vosk recognizer. Audio is decoded and evaluated on this device.
import {loadVoskModel} from './vosk-loader.mjs';
import {Vosk} from './vosk-mem-model.mjs?v=4';
import {createVoskUtterance} from './vosk-utterance.mjs';
import {signalStats} from './speech-pcm.mjs';
let model=null,loading=null;
export function isCourseVoskReady(){return !!model?.ready}
export function loadCourseVosk(){
 if(isCourseVoskReady())return Promise.resolve(model);
 if(!loading)loading=loadVoskModel(Vosk,new URL('./vosk-assets/cs-direct-v1/manifest.json',import.meta.url).href,{timeoutMs:120000}).then(m=>model=m).finally(()=>loading=null);
 return loading;
}
export async function recognizeCoursePCM(pcm,{signal,getModel=loadCourseVosk,grammar}={}){
 if(signal?.aborted)throw new DOMException('Зогсоосон','AbortError');
 const stats=signalStats(pcm);if(stats.silent||stats.seconds<.2||stats.rms<.0001)return {text:'',words:[]};
 const m=await getModel();if(signal?.aborted)throw new DOMException('Зогсоосон','AbortError');
 return new Promise((resolve,reject)=>{
  let u,done=false;
  const finish=(err,value)=>{if(done)return;done=true;signal?.removeEventListener('abort',abort);if(err){u?.cancel();reject(err)}else resolve(value)};
  const abort=()=>finish(new DOMException('Зогсоосон','AbortError'));
  signal?.addEventListener('abort',abort,{once:true});
  try{u=createVoskUtterance(m,{grammar,onResult:v=>finish(null,v),onError:finish});for(let i=0;i<pcm.length&&!done;i+=4096)u.push(pcm.slice(i,i+4096));if(!done)u.stop()}catch(e){finish(e)}
 });
}
if(typeof window!=='undefined')window.addEventListener('pagehide',()=>{if(model){model.terminate();model=null}});
