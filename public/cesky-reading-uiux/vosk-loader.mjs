// vosk-browser 0.0.8 createModel only listens to "load", not "error".
// Keep a reference to the worker so a failed initialization cannot leak memory.
export function loadVoskModel(Vosk,url,{timeoutMs=90000,onStage=()=>{}}={}){
 if(typeof Vosk?.Model!=='function')return Promise.reject(Error('Vosk Model API олдсонгүй.'));
 return new Promise((resolve,reject)=>{
  let model,worker,timer,done=false;
  const cleanup=()=>{clearTimeout(timer);worker?.removeEventListener('error',workerError);worker?.removeEventListener('messageerror',messageError)};
  function fail(err){if(done)return;done=true;cleanup();try{worker?.terminate()}catch{};if(!worker)try{model?.terminate()}catch{};reject(err instanceof Error?err:Error(String(err)))}
  function workerError(e){fail(Error('WASM Worker: '+(e.message||'браузер Worker-ийг зогсоосон.')))}
  function messageError(){fail(Error('WASM Worker: өгөгдөл дамжуулалт амжилтгүй.'))}
  try{
   model=new Vosk.Model(url,0);
   worker=model.worker; // pinned 0.0.8 uses a TypeScript private field, not an ECMAScript #field
   worker?.addEventListener('error',workerError);
   worker?.addEventListener('messageerror',messageError);
   model.on('stage',m=>onStage(m.stage));
   model.on('error',m=>fail(Error('Vosk: '+(m.error||'загвар ачаалсангүй.'))));
   model.on('load',m=>{if(done)return;if(!m.result||!model.ready)return fail(Error('Vosk загвар нээгдсэнгүй.'));done=true;cleanup();onStage('ready');resolve(model)});
   timer=setTimeout(()=>fail(Error('Vosk WASM/хадгалалт/задлалтын шатанд хариу ирсэнгүй.')) ,timeoutMs);
   onStage('worker');
  }catch(e){fail(e)}
 });
}
