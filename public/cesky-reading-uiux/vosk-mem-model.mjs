// Compatible subset of vosk-browser's Model/KaldiRecognizer interface.
export class Model {
 constructor(modelUrl){
  this.ready=false;this.handlers=new Map();this.recognizers=new Map();this.next=0;
  this.worker=new Worker(new URL('./vosk-assets/vosk-mem-worker.js?v=4',import.meta.url));
  this.worker.onmessage=({data:m})=>{
   if(m.event==='load')this.ready=!!m.result;
   const target=m.recognizerId?this.recognizers.get(m.recognizerId):this;
   target?.handlers.get(m.event)?.(m);
  };
  this.worker.postMessage({action:'load',modelUrl});
 }
 on(event,handler){this.handlers.set(event,handler)}
 terminate(){this.ready=false;this.recognizers.clear();this.worker.terminate()}
 get KaldiRecognizer(){
  const model=this;
  return class {
   constructor(sampleRate,grammar){if(!model.ready)throw Error('Vosk загвар бэлэн биш');this.id='r'+(++model.next);this.handlers=new Map();model.recognizers.set(this.id,this);this.send('create',{sampleRate,...(grammar===undefined?{}:{grammar})})}
   send(action,fields={},transfer=[]){model.worker.postMessage({action,recognizerId:this.id,...fields},transfer)}
   on(event,handler){this.handlers.set(event,handler)}
   setWords(value){this.send('set',{key:'words',value})}
   acceptWaveformFloat(pcm,sampleRate){const data=pcm.map(v=>Math.max(-1,Math.min(0.999969,v))*32768);this.send('audioChunk',{data,sampleRate},[data.buffer])}
   retrieveFinalResult(){this.send('retrieveFinalResult')}
   remove(){model.recognizers.delete(this.id);this.send('remove')}
  };
 }
}
export const Vosk={Model};
