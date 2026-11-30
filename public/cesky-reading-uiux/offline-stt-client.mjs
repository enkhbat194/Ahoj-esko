import {toMono16k,signalStats,MAX_SECONDS,transcriptMatch} from './speech-pcm.mjs';
// Lazy-load existing OPFS model manager. Never fetch model weights here.
export async function selectedStoredModel(){
  const {MODELS,storedModel}=await import('./offline-models.mjs');
  const id=localStorage.getItem('ahoj-whisper-choice')||'small';
  const model=MODELS.find(m=>m.id===id);if(!model)throw Error('Сонгосон загвар олдсонгүй.');
  const file=await storedModel(model);if(!file)throw Error('Сонгосон загвар баталгаажсан хадгалалтад алга.');
  return {model,file};
}
export async function decodeSpeech(blob){
  if(!blob?.size||blob.size>12*1024*1024)throw Error('Аудио файл хоосон эсвэл хэт том.');
  const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error('AudioContext дэмжигдэхгүй.');
  const ctx=new C();try{const b=await ctx.decodeAudioData(await blob.arrayBuffer());if(b.duration>MAX_SECONDS)throw Error('15 секундээс урт бичлэг.');return toMono16k(Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i)),b.sampleRate)}finally{await ctx.close().catch(()=>{})}
}
// A single worker lives only for the active inference; terminating releases its WASM heap.
export function createOfflineSpeech({makeWorker=()=>new Worker(new URL('./offline-stt-worker.mjs',import.meta.url),{type:'module'}),getModel=selectedStoredModel,timeoutMs=180000}={}){
  let current=null;
  function cancel(){current?.finish(new DOMException('Зогсоосон','AbortError'))}
  async function recognize(pcm,expected='',signal){
    if(current)throw Error('Өмнөх яриа танилт ажиллаж байна.');
    const stats=signalStats(pcm);if(stats.silent||stats.seconds<0.2)return {status:'no-audio',text:'',stats,pronunciation:'unassessed'};
    if(signal?.aborted)throw new DOMException('Зогсоосон','AbortError');
    return new Promise((resolve,reject)=>{
      const job={worker:null,done:false,timer:null};current=job;
      const abort=()=>job.finish(new DOMException('Зогсоосон','AbortError'));
      job.finish=(error,value)=>{if(job.done)return;job.done=true;clearTimeout(job.timer);signal?.removeEventListener('abort',abort);job.worker?.terminate();if(current===job)current=null;error?reject(error):resolve(value)};
      signal?.addEventListener('abort',abort,{once:true});job.timer=setTimeout(()=>job.finish(Error('Яриа танилтын хугацаа хэтэрсэн.')),timeoutMs);
      (async()=>{
        const {model,file}=await getModel();if(job.done)return;
        const worker=makeWorker();job.worker=worker;
        worker.onerror=()=>job.finish(Error('WASM worker ажилласангүй.'));
        worker.onmessageerror=()=>job.finish(Error('WASM worker өгөгдөл буруу.'));
        worker.onmessage=e=>{const d=e.data;if(d?.type==='error')job.finish(Error(String(d.message)));else if(d?.type==='result'&&typeof d.text==='string')job.finish(null,{...transcriptMatch(expected,d.text),text:d.text,stats,model:model.id,elapsedMs:d.elapsedMs,engine:'whisper.cpp-wasm'})};
        const samples=pcm.slice();worker.postMessage({type:'recognize',model:file,pcm:samples,language:'cs'},[samples.buffer]);
      })().catch(e=>job.finish(e));
    });
  }
  return {recognize,cancel};
}
