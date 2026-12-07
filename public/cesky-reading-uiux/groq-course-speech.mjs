import {toMono16k} from './speech-pcm.mjs';
import {createSpeechCoverage} from './speech-coverage.mjs?v=groq1';
export function pcmWav(pcm){const b=new ArrayBuffer(44+pcm.length*2),v=new DataView(b),put=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));put(0,'RIFF');v.setUint32(4,b.byteLength-8,true);put(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,pcm.length*2,true);for(let i=0;i<pcm.length;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(.999969,pcm[i]))*32768),true);return b}
// Frame-based energy gate, not a speech model. One mic and at most three serial API calls.
export function createSegmenter(rate,emit){
 let pre=[],preN=0,part=[],n=0,quiet=0,voiced=0;
 function flush(){if(voiced>=rate*.18&&n>=rate*.2){const a=new Float32Array(n);let o=0;for(const x of part){a.set(x,o);o+=x.length}emit(a)}part=[];n=quiet=voiced=0}
 return {push(x){let power=0;for(const v of x)power+=v*v;const loud=Math.sqrt(power/x.length)>.012;
  if(!part.length){if(!loud){pre.push(x);preN+=x.length;while(preN>rate*.25&&pre.length>1)preN-=pre.shift().length;return}part=pre; n=preN;pre=[];preN=0}
  part.push(x);n+=x.length;if(loud){voiced+=x.length;quiet=0}else quiet+=x.length;
  if(quiet>=rate*.55||n>=rate*6)flush();
 },flush};
}
export function startGroqSpeech(expected,{onState=()=>{},onUpdate=()=>{},onComplete=()=>{},onRetry=()=>{},onError=()=>{},fetcher=fetch}={}){
 const coverage=createSpeechCoverage(expected),abort=new AbortController();let stream,ctx,source,node,silent,ended=false,hard,setup,queue=[],working=false,submitted=0,received=0,last='',segmenter,closedInput=false;
 function closeInput(){if(closedInput)return;closedInput=true;try{node?.disconnect();source?.disconnect();silent?.disconnect()}catch{}stream?.getTracks().forEach(t=>t.stop());void ctx?.close().catch(()=>{})}
 function end(kind,value){if(ended)return;ended=true;clearTimeout(hard);clearTimeout(setup);abort.abort();queue=[];closeInput();onState('idle');if(kind==='complete')onComplete(value);if(kind==='retry')onRetry(coverage.snapshot(),last);if(kind==='error')onError(value)}
 function maybeEnd(){if(!working&&!queue.length&&closedInput&&!ended)end('retry')}
 async function pump(){if(working||ended)return;const data=queue.shift();if(!data){maybeEnd();return}working=true;onState(closedInput?'draining':'processing');try{
  const pcm=toMono16k([data.samples],data.rate);const r=await fetcher('/api/private-lessons/speech',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav'},body:pcmWav(pcm),signal:abort.signal});if(ended)return;
  if(!r.ok)throw Error(r.status===429?'STT_LIMIT':r.status===401?'LOGIN_REQUIRED':r.status===503?'GROQ_UNAVAILABLE':'STT_ERROR');const result=await r.json();if(ended)return;
  if(typeof result.text!=='string')throw Error('STT_ERROR');last=result.text;const state=coverage.final(last,String(++received));onUpdate(state,last,true);if(state.complete){end('complete',state);return}
 }catch(e){if(!ended)end('error',e.message||'STT_ERROR')}finally{working=false;if(!ended){if(queue.length)void pump();else{onState(closedInput?'draining':'listening');maybeEnd()}}}}
 function enqueue(samples){if(ended||submitted>=3)return;queue.push({samples,rate:ctx.sampleRate});submitted++;if(submitted===3)closeInput();void pump()}
 setup=setTimeout(()=>end('error','MIC_TIMEOUT'),12000);
 void(async()=>{try{
  const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx||!navigator.mediaDevices?.getUserMedia)throw Error('MIC_UNAVAILABLE');
  ctx=new Ctx();await ctx.resume();if(ended)return;
  const s=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(ended){s.getTracks().forEach(t=>t.stop());return}stream=s;
  await ctx.audioWorklet.addModule(new URL('./groq-mic-worklet.js?v=groq1',import.meta.url));if(ended)return;
  source=ctx.createMediaStreamSource(stream);node=new AudioWorkletNode(ctx,'course-mic');silent=ctx.createGain();silent.gain.value=0;segmenter=createSegmenter(ctx.sampleRate,enqueue);
  node.port.onmessage=e=>{if(!ended&&!closedInput&&e.data instanceof Float32Array)segmenter.push(e.data)};
  source.connect(node);node.connect(silent);silent.connect(ctx.destination);clearTimeout(setup);onState('listening');hard=setTimeout(()=>{segmenter.flush();closeInput();maybeEnd()},20000);
 }catch(e){if(!ended)end('error',e.message||'MIC_UNAVAILABLE')}})();
 return {cancel(){end('cancel')}};
}
