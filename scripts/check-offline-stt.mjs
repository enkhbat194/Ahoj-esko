import assert from 'node:assert/strict';
import {toMono16k,signalStats,transcriptMatch} from '../public/cesky-reading-uiux/speech-pcm.mjs';
import {createOfflineSpeech} from '../public/cesky-reading-uiux/offline-stt-client.mjs';
let passes=0;const test=async(name,fn)=>{await fn();passes++;console.log('PASS',name)};
for(const hz of [8000,16000,44100,48000])await test('PCM '+hz,()=>{const c=new Float32Array(hz).fill(.25),out=toMono16k([c],hz);assert.equal(out.length,16000);assert.ok(out.every(v=>Math.abs(v-.25)<1e-6))});
await test('stereo average',()=>assert.equal(toMono16k([new Float32Array(10).fill(.5),new Float32Array(10).fill(-.5)],16000)[0],0));
await test('invalid PCM',()=>assert.throws(()=>toMono16k([new Float32Array([NaN])],16000)));
await test('silence',()=>assert.equal(signalStats(new Float32Array(16000)).silent,true));
await test('Czech diacritics preserved',()=>{assert.equal(transcriptMatch('Čau, Petře!','čau petře').status,'text-match');assert.equal(transcriptMatch('rád','rad').status,'text-mismatch');assert.equal(transcriptMatch('Ahoj','Ahoj').pronunciation,'unassessed')});
const pcm=new Float32Array(16000).fill(.02),getModel=async()=>({model:{id:'tiny'},file:new Blob(['fake'])});
function setup(mode='ok',timeoutMs=1000){let terminated=0;const speech=createOfflineSpeech({getModel,timeoutMs,makeWorker:()=>({terminate(){terminated++},postMessage(d){assert.equal(d.language,'cs');assert.equal(d.pcm.length,16000);if(mode==='ok')queueMicrotask(()=>this.onmessage({data:{type:'result',text:'Dobrý den.',elapsedMs:123}}));else if(mode==='error')queueMicrotask(()=>this.onmessage({data:{type:'error',message:'WASM missing'}}));}})});return {speech,terminated:()=>terminated}}
await test('worker result and release',async()=>{const s=setup(),r=await s.speech.recognize(pcm,'Dobrý den.');assert.equal(r.status,'text-match');assert.equal(r.pronunciation,'unassessed');assert.equal(s.terminated(),1);assert.equal(pcm.length,16000)});
await test('worker errors',async()=>{const s=setup('error');await assert.rejects(s.speech.recognize(pcm),/WASM missing/);assert.equal(s.terminated(),1)});
await test('timeout release',async()=>{const s=setup('hang',15);await assert.rejects(s.speech.recognize(pcm),/хугацаа/);assert.equal(s.terminated(),1)});
await test('abort before worker starts',async()=>{const s=setup('hang'),c=new AbortController(),p=s.speech.recognize(pcm,'',c.signal);c.abort();await assert.rejects(p,{name:'AbortError'});assert.equal(s.terminated(),0)});
await test('cancel active worker and reject concurrency',async()=>{const s=setup('hang'),p=s.speech.recognize(pcm);await assert.rejects(s.speech.recognize(pcm),/Өмнөх/);s.speech.cancel();await assert.rejects(p,{name:'AbortError'});assert.equal(s.terminated(),1)});
await test('silence no worker',async()=>{const s=setup(),r=await s.speech.recognize(new Float32Array(16000));assert.equal(r.status,'no-audio');assert.equal(s.terminated(),0)});
console.log(`${passes} tests passed. Worker inference is mocked; no real model validation.`);
