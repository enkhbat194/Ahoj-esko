// Candidate inactive worker. No network model fetch or audio upload.
let busy=false;
self.onmessage=async ({data:d})=>{
 if(busy||d?.type!=='recognize')return;busy=true;
 let m=null,mounted=false,ptr=0;
 try{
  if(!self.crossOriginIsolated)throw Error('Энэ WASM хувилбарт cross-origin isolation шаардлагатай.');
  if(!(d.model instanceof Blob)||!(d.pcm instanceof Float32Array)||d.pcm.length<3200||d.pcm.length>240000||d.language!=='cs')throw Error('Аудио эсвэл загварын өгөгдөл буруу.');
  const start=performance.now();
  const base=new URL('./whisper-runtime/',import.meta.url);
  const moduleURL=new URL('ahoj-whisper.mjs',base).href;
  const {default:createModule}=await import(moduleURL);
  m=await createModule({mainScriptUrlOrBlob:moduleURL,locateFile:p=>new URL(p,base).href,print:()=>{},printErr:()=>{}});
  m.FS.mkdir('/model');m.FS.mount(m.FS.filesystems.WORKERFS,{blobs:[{name:'weights.bin',data:d.model}]},'/model');mounted=true;
  if(m.ccall('ahoj_init','number',['string'],['/model/weights.bin'])!==0)throw Error('Whisper загвар нээгдсэнгүй.');
  ptr=m._malloc(d.pcm.byteLength);if(!ptr)throw Error('WASM санах ой хүрэлцэхгүй.');
  m.HEAPF32.set(d.pcm,ptr/4);
  if(m.ccall('ahoj_run','number',['number','number'],[ptr,d.pcm.length])!==0)throw Error('Whisper танилт амжилтгүй.');
  const text=m.ccall('ahoj_text','string',[],[]).trim();
  self.postMessage({type:'result',text,elapsedMs:Math.round(performance.now()-start)});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)})}
 finally{if(m){try{if(ptr)m._free(ptr);m.ccall('ahoj_close',null,[],[]);if(mounted)m.FS.unmount('/model')}catch{}}busy=false}
};
