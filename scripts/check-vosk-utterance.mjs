import assert from 'node:assert/strict';
import {createVoskUtterance} from '../public/cesky-reading-uiux/vosk-utterance.mjs';
let rec;
class R{constructor(rate){assert.equal(rate,16000);this.handlers={};this.sent=0;this.final=0;this.removed=0;rec=this}on(k,f){this.handlers[k]=f}setWords(v){assert.equal(v,true)}acceptWaveformFloat(p,r){assert.equal(r,16000);this.sent++}retrieveFinalResult(){this.final++}remove(){this.removed++}emit(k,r){this.handlers[k]?.({result:r})}}
let t=0,output=null,error=null;
const u=createVoskUtterance({KaldiRecognizer:R},{now:()=>t,onResult:r=>output=r,onError:e=>error=e});
u.push(new Float32Array(20));u.push(new Float32Array(20));t=100;u.stop();assert.equal(rec.final,0);
t=200;rec.emit('partialresult',{partial:'dobrý'});assert.equal(rec.final,0);rec.emit('result',{text:'dobrý den',result:[]});assert.equal(rec.final,1);t=250;rec.emit('result',{text:'jak se máte',result:[]});assert.equal(output.text,'dobrý den jak se máte');assert.equal(output.finalDelayMs,150);assert.equal(output.firstPartialMs,200);assert.equal(rec.removed,1);assert.equal(error,null);
const c=createVoskUtterance({KaldiRecognizer:R});c.cancel();assert.equal(rec.removed,1);c.stop();assert.equal(rec.final,0);
let overloaded=false;const o=createVoskUtterance({KaldiRecognizer:R},{onError:()=>overloaded=true});for(let i=0;i<65;i++)o.push(new Float32Array(2));assert.equal(overloaded,true);assert.equal(rec.removed,1);
console.log('Vosk controller: queue drain, final result, segments, latency, cancellation and overload PASS (mock only)');
