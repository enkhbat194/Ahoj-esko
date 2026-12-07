// AHOJ MEMFS pilot. Uses the pinned upstream Vosk WASM implementation.
// No IDBFS mount, syncfs, microphone upload, or server speech inference.
import LoadVosk from './vosk-wasm.js';
let Vosk,model;
const recognizers=new Map();
let queue=Promise.resolve();
const post=(event,fields={})=>self.postMessage({event,...fields});
async function installModel(url){
 const response=await fetch(url,{cache:'no-cache'});
 if(!response.ok)throw Error('Model manifest HTTP '+response.status);
 const m=await response.json();
 if(m.schema!==1||m.sourceSHA256!=='287c3bbefc8ad67b4ab9636eecef3d62acc3719990777d03e226db5a7f19fbda'||!Array.isArray(m.files)||m.files.length>100||m.bytes>200000000)throw Error('Invalid model manifest');
 if(typeof DecompressionStream!=='function'||!crypto.subtle)throw Error('Browser gzip or SHA256 unavailable');
 const root='/vosk/model',fs=Vosk.FS,dirs=new Set(),names=new Set();
 function mkdir(p){if(dirs.has(p))return;fs.mkdir(p,0o777);dirs.add(p)}
 mkdir('/vosk');mkdir(root);
 let done=0;
 for(const item of m.files){
  if(typeof item.path!=='string'||!item.path.split('/').every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..')||names.has(item.path)||!/^\d{3}\.gz$/.test(item.asset)||!Number.isSafeInteger(item.bytes)||item.bytes<=0||item.bytes>100000000||! /^[a-f0-9]{64}$/.test(item.sha256))throw Error('Invalid model file metadata');
  names.add(item.path);
  const parts=item.path.split('/');let folder=root;for(const part of parts.slice(0,-1)){folder+='/'+part;mkdir(folder)}
  const path=root+'/'+item.path;
  const res=await fetch(new URL(item.asset,url),{cache:'force-cache'});
  if(!res.ok||!res.body)throw Error('Model file HTTP '+res.status+': '+item.path);
  const bytes=new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(bytes.length!==item.bytes)throw Error('Model file size mismatch: '+item.path);
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(sha!==item.sha256)throw Error('Model file hash mismatch: '+item.path);
  fs.writeFile(path,bytes,{flags:'w',canOwn:true});
  fs.chmod(path,0o644);
  const stat=fs.stat(path);if(stat.size!==item.bytes)throw Error('MEMFS write mismatch: '+item.path);
  done++;post('stage',{stage:'Загварын файл '+done+'/'+m.files.length});
 }
 for(const key of ['am/final.mdl','conf/model.conf','graph/HCLr.fst','graph/Gr.fst']){
  if(!names.has(key)||fs.stat(root+'/'+key).size<=0)throw Error('Missing '+key);
 }
 console.log('VOSK MEMFS VERIFIED',done,'files',m.bytes,'bytes');
}
function clear(id){const r=recognizers.get(id);if(!r)return;if(r.ptr)Vosk._free(r.ptr);r.rec.delete();recognizers.delete(id)}
async function handle(d){
 const id=d.recognizerId;
 switch(d.action){
 case 'load':{
  if(model)throw Error('Model already loaded');
  post('stage',{stage:'WASM'});
  Vosk=await LoadVosk();Vosk.SetLogLevel(0);
  post('stage',{stage:'MEMFS files'});
  await installModel(d.modelUrl);
  post('stage',{stage:'Model initialize'});
  model=new Vosk.Model('/vosk/model');
  post('load',{result:true});break;
 }
 case 'create':{
  if(!model||recognizers.has(id))throw Error('Model/recognizer not ready');
  let rec;
  if(d.grammar!==undefined){
   if(!Array.isArray(d.grammar)||d.grammar.length<2||d.grammar.length>32||!d.grammar.includes('[unk]')||d.grammar.some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error('Invalid diagnostic grammar');
   rec=new Vosk.Recognizer(model,d.sampleRate,JSON.stringify(d.grammar));
  }else rec=new Vosk.Recognizer(model,d.sampleRate);
  recognizers.set(id,{rec,ptr:0,capacity:0});break;
 }
 case 'set':{if(d.key==='words'){const r=recognizers.get(id);if(!r)throw Error('Recognizer not found');r.rec.SetWords(!!d.value)}break}
 case 'audioChunk':{
  const r=recognizers.get(id);
  if(!r||!(d.data instanceof Float32Array)||d.sampleRate!==16000||!d.data.length||d.data.length>16000)throw Error('Invalid audio chunk');
  const n=d.data.byteLength;
  if(r.capacity<n){if(r.ptr)Vosk._free(r.ptr);r.ptr=0;r.capacity=0;r.ptr=Vosk._malloc(n);if(!r.ptr)throw Error('Vosk allocation failed');r.capacity=n}
  Vosk.HEAPF32.set(d.data,r.ptr/4);
  const complete=r.rec.AcceptWaveform(r.ptr,d.data.length);
  post(complete?'result':'partialresult',{recognizerId:id,result:JSON.parse(complete?r.rec.Result():r.rec.PartialResult())});break;
 }
 case 'retrieveFinalResult':{const r=recognizers.get(id);if(!r)throw Error('Recognizer not found');post('result',{recognizerId:id,result:JSON.parse(r.rec.FinalResult())});break}
 case 'remove':clear(id);break;
 case 'terminate':for(const key of [...recognizers.keys()])clear(key);model?.delete();model=undefined;self.close();break;
 default:throw Error('Unknown worker action');
 }
}
self.onmessage=({data})=>{queue=queue.then(()=>handle(data)).catch(e=>{post('error',{...(data?.recognizerId?{recognizerId:data.recognizerId}:{}),error:String(e?.message||e)})})};
