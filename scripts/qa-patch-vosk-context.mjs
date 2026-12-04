// QA-only patch applied in disposable CI checkout, never production.
import {readFile,writeFile} from 'node:fs/promises';
const root='public/cesky-reading-uiux/';
async function patch(path, replacements){
 let s=await readFile(path,'utf8');
 for(const [before,after] of replacements){if(!s.includes(before))throw Error('Missing patch anchor '+path+': '+before);s=s.replace(before,after)}
 await writeFile(path,s);
}
await patch('infra/vosk-mem/worker.mjs',[
 ['const rec=new Vosk.Recognizer(model,d.sampleRate);','const rec=d.grammar?new Vosk.Recognizer(model,d.sampleRate,JSON.stringify(d.grammar)):new Vosk.Recognizer(model,d.sampleRate);']
]);
await patch(root+'vosk-mem-model.mjs',[
 ['constructor(sampleRate){','constructor(sampleRate,grammar){'],
 ["this.send('create',{sampleRate})","this.send('create',{sampleRate,grammar})"]
]);
await patch(root+'vosk-utterance.mjs',[
 ['now=()=>performance.now()}={})','now=()=>performance.now(),grammar}={})'],
 ['new model.KaldiRecognizer(16000)','new model.KaldiRecognizer(16000,grammar)']
]);
await patch(root+'course-vosk.mjs',[
 ['signal,getModel=loadCourseVosk','signal,getModel=loadCourseVosk,grammar'],
 ['createVoskUtterance(m,{onResult:','createVoskUtterance(m,{grammar,onResult:']
]);
console.log('QA grammar transport patch applied');
