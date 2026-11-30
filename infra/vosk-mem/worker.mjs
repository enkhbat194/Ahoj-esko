// AHOJ MEMFS pilot. Uses the pinned upstream Vosk WASM implementation.
// No IDBFS mount, syncfs, microphone upload, or server speech inference.
import LoadVosk from './vosk-wasm.js';
let Vosk,model;
const recognizers=new Map();
let queue=Promise.resolve();
const post=(event,fields={})=>self.postMessage({event,...fields});
function clear(id){const r=recognizers.get(id);if(!r)return;if(r.ptr)Vosk._free(r.ptr);r.rec.delete();recognizers.delete(id)}
async function handle(d){
 const id=d.recognizerId;
 switch(d.action){
 case 'load':{
  if(model)throw Error('Model already loaded');
  post('stage',{stage:'WASM'});
  Vosk=await LoadVosk();Vosk.SetLogLevel(0);
  post('stage',{stage:'MEMFS extract'});
  Vosk.FS.mkdir('/vosk');
  // Upstream extractor succeeded in both Chromium and WebKit; only the IDBFS sync failed.
  await Vosk.downloadAndExtract(d.modelUrl,'/vosk/model');
  post('stage',{stage:'Model initialize'});
  model=new Vosk.Model('/vosk/model');
  post('load',{result:true});break;
 }
 case 'create':{
  if(!model||recognizers.has(id))throw Error('Model/recognizer not ready');
  const rec=new Vosk.Recognizer(model,d.sampleRate);recognizers.set(id,{rec,ptr:0,capacity:0});break;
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
