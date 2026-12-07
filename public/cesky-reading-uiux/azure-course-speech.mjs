import {createSpeechCoverage} from './speech-coverage.mjs?v=forest21';
let sdkPromise=null;
export function preloadAzureSpeech(){
 if(window.SpeechSDK?.SpeechRecognizer)return Promise.resolve(window.SpeechSDK);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL('./azure-speech-sdk.js?v=1.46.0',import.meta.url).href;s.async=true;s.onload=()=>window.SpeechSDK?.SpeechRecognizer?resolve(window.SpeechSDK):reject(Error('SDK_UNAVAILABLE'));s.onerror=()=>reject(Error('SDK_UNAVAILABLE'));document.head.append(s)}).catch(e=>{sdkPromise=null;throw e});
 return sdkPromise;
}
export function startAzureSpeech(expected,{onState=()=>{},onUpdate=()=>{},onComplete=()=>{},onRetry=()=>{},onError=()=>{},getSdk=preloadAzureSpeech,getToken=async signal=>{const r=await fetch('/api/private-lessons/speech/token',{method:'POST',credentials:'same-origin',signal,cache:'no-store'});if(!r.ok)throw Error(r.status===401?'LOGIN_REQUIRED':r.status===429?'STT_LIMIT':'AZURE_UNAVAILABLE');return r.json()}}={}){
 const coverage=createSpeechCoverage(expected),abort=new AbortController();
 let rec=null,input=null,ended=false,hard=0,idle=0,setup=0,lastText='';
 function dispose(){
  clearTimeout(hard);clearTimeout(idle);clearTimeout(setup);abort.abort();const r=rec,a=input;rec=null;input=null;
  if(!r){try{a?.close()}catch{}return}
  r.recognizing=r.recognized=r.canceled=r.sessionStopped=()=>{};let closed=false;
  const close=()=>{if(closed)return;closed=true;try{r.close()}catch{}try{a?.close()}catch{}};
  try{r.stopContinuousRecognitionAsync(close,close)}catch{close()}setTimeout(close,500);
 }
 function end(kind,v){if(ended)return;ended=true;dispose();onState('idle');if(kind==='complete')onComplete(v);else if(kind==='retry')onRetry(v,lastText);else if(kind==='error')onError(v)}
 function retry(){end('retry',coverage.snapshot())}
 function wait(){clearTimeout(idle);idle=setTimeout(retry,4500)}
 setup=setTimeout(()=>end('error','STT_TIMEOUT'),12000);
 void(async()=>{try{
  onState('connecting');const [sdk,auth]=await Promise.all([getSdk(),getToken(abort.signal)]);if(ended)return;
  if(typeof auth.token!=='string'||!auth.token||!/^[a-z0-9]+$/.test(auth.region))throw Error('STT_TOKEN');
  const cfg=sdk.SpeechConfig.fromAuthorizationToken(auth.token,auth.region);cfg.speechRecognitionLanguage='cs-CZ';
  cfg.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs,'700');cfg.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,'5000');
  input=sdk.AudioConfig.fromDefaultMicrophoneInput();rec=new sdk.SpeechRecognizer(cfg,input);
  rec.recognizing=(_,e)=>{if(ended)return;const t=e.result?.text||'';onUpdate(coverage.partial(t),t,false);wait()};
  rec.recognized=(_,e)=>{if(ended)return;if(e.result?.reason!==sdk.ResultReason.RecognizedSpeech){onUpdate(coverage.snapshot(),'',true);wait();return}lastText=e.result.text||'';const s=coverage.final(lastText,e.result.resultId);onUpdate(s,lastText,true);if(s.complete){end('complete',s);return}if(s.attempts>=3){retry();return}wait()};
  rec.canceled=(_,e)=>{if(!ended)end('error',e.reason===sdk.CancellationReason.Error?'AZURE_UNAVAILABLE':'STT_STOPPED')};rec.sessionStopped=()=>{if(!ended)retry()};
  rec.startContinuousRecognitionAsync(()=>{if(ended)return;clearTimeout(setup);onState('listening');hard=setTimeout(retry,20000)},()=>end('error','MIC_OR_NETWORK'));
 }catch(e){if(!ended)end('error',e.message||'AZURE_UNAVAILABLE')}})();
 return {cancel(){end('cancel')}};
}
