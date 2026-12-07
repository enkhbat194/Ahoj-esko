// One recognizer per utterance. Each chunk has one result/partial acknowledgement.
// FinalResult is sent only after all queued chunks have been processed.
export function createVoskUtterance(model,{onPartial=()=>{},onResult=()=>{},onError=()=>{},now=()=>performance.now(),grammar}={}){
 const rec=grammar===undefined?new model.KaldiRecognizer(16000):new model.KaldiRecognizer(16000,grammar);
 let state='recording',pending=0,parts=[],words=[],firstPartialMs=null,stopAt=null,timer=null,finalSent=false;
 const started=now();
 function close(){clearTimeout(timer);try{rec.remove()}catch{}}
 function fail(e){if(state==='done')return;state='done';close();onError(e instanceof Error?e:Error(String(e)))}
 function flush(){if(state==='stopping'&&pending===0&&!finalSent){finalSent=true;try{rec.retrieveFinalResult()}catch(e){fail(e)}}}
 function ack(){if(pending>0)pending--;flush()}
 rec.on('partialresult',m=>{if(state==='done')return;const t=m.result?.partial||'';if(t&&firstPartialMs===null)firstPartialMs=now()-started;onPartial(t);ack()});
 rec.on('result',m=>{if(state==='done')return;const r=m.result||{};if(r.text)parts.push(r.text);if(Array.isArray(r.result))words.push(...r.result);if(finalSent&&state==='stopping'&&pending===0){state='done';close();onResult({text:parts.join(' ').trim(),words,firstPartialMs,finalDelayMs:now()-stopAt,totalMs:now()-started});return}onPartial(parts.join(' '));ack()});
 rec.on('error',m=>fail(m.error||'Vosk танилтын алдаа'));
 try{rec.setWords(true)}catch(e){close();throw e}
 return {push(pcm){if(state!=='recording')return;if(pending>=64)return fail(Error('AI аудионы урсгалыг гүйцэхгүй байна.'));try{pending++;rec.acceptWaveformFloat(pcm,16000)}catch(e){fail(e)}},
 stop(){if(state!=='recording')return;state='stopping';stopAt=now();timer=setTimeout(()=>fail(Error('Эцсийн текстийн хугацаа хэтэрлээ.')),20000);flush()},
 cancel(){if(state==='done')return;state='done';close()}};
}
