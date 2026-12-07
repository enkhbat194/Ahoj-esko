// Private generated course audio; separate from phonetics reference pack.
// AHOJAUD1: 8 magic bytes, uint32 BE JSON header length, UTF-8 index, concatenated MP3 bytes.
const MAGIC='AHOJAUD1', DB='ahoj-lesson-audio-v1', MAX=128*1024*1024;
const VOICES=new Set(['cs-CZ-Chirp3-HD-Sulafat','cs-CZ-Chirp3-HD-Iapetus']);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyCourseAudio(file,queue,progress=()=>{}){
  if(!(file instanceof Blob)||file.size<12||file.size>MAX)throw Error('Аудио багцын хэмжээ буруу.');
  const header=await file.slice(0,12).arrayBuffer();
  if(new TextDecoder().decode(header.slice(0,8))!==MAGIC)throw Error('AHOJ аудио багц биш.');
  const length=new DataView(header).getUint32(8,false),start=12+length;
  if(!length||length>8*1024*1024||start>=file.size)throw Error('Аудио бүртгэлийн хэмжээ буруу.');
  const p=JSON.parse(await file.slice(12,start).text());
  if(p.schema!=='AHOJ_COURSE_AUDIO_V1'||!Array.isArray(p.entries)||!p.entries.length||p.entries.length>20000)throw Error('Аудио бүртгэл буруу.');
  const seen=new Set();let offset=0;
  for(const [i,e] of p.entries.entries()){
    const q=queue.get(e.id);
    if(!q||seen.has(e.id)||q.text_cs!==e.text_cs||q.kind==='phoneme_manual'||!VOICES.has(e.voice)||e.status!=='GENERATED_TECHNICAL_CHECK_ONLY'||!Number.isSafeInteger(e.size)||e.size<=0||e.size>8*1024*1024||e.offset!==offset||! /^[a-f0-9]{64}$/.test(e.sha256))throw Error('Аудио ID / текст / бүтэц зөрсөн: '+String(e.id));
    const end=start+offset+e.size;
    if(end>file.size||await digest(await file.slice(start+offset,end).arrayBuffer())!==e.sha256)throw Error('Аудио файл дутуу эсвэл өөрчлөгдсөн: '+e.id);
    seen.add(e.id);offset+=e.size;
    if(i%20===0||i+1===p.entries.length)progress(i+1,p.entries.length);
  }
  if(start+offset!==file.size)throw Error('Аудио багцын төгсгөл зөрсөн.');
  return {file,start,entries:p.entries};
}
export function findCourseAudio(pack,queue,ids,text){
  if(!pack||!queue||!Array.isArray(ids)||typeof text!=='string')return null;
  const entries=pack.byId??new Map(pack.entries.map(e=>[e.id,e]));
  for(const id of ids){
    const q=queue.get(id),e=entries.get(id);
    if(q&&e&&q.kind!=='phoneme_manual'&&q.text_cs===text&&e.text_cs===text){
      return {id,voice:e.voice,blob:pack.file.slice(pack.start+e.offset,pack.start+e.offset+e.size,'audio/mpeg')};
    }
  }
  return null;
}
// Report locally installed, exact-ID/text audio, not static request status or mastery.
export function courseAudioCoverage(pack,queue){
  if(!pack||!queue)return null;
  const ids=new Set();
  for(const e of pack.entries??[]){
    const q=queue.get(e.id);
    if(q&&q.kind!=='phoneme_manual'&&q.text_cs===e.text_cs&&VOICES.has(e.voice)&&e.status==='GENERATED_TECHNICAL_CHECK_ONLY')ids.add(e.id);
  }
  return {matched:ids.size,requests:queue.size,unmatched:Math.max(0,queue.size-ids.size)};
}
// An audio request is not an asset. Only add a unique exact-text registered
// request when the lesson has no explicit matching ID. Never substitute phonemes,
// approximate text, or ambiguous requests.
export function courseReferenceIds(queue,ids,text){
  const explicit=Array.isArray(ids)?ids:[];
  if(!queue||typeof text!=='string'||!text.trim())return explicit;
  if(explicit.some(id=>queue.get(id)?.text_cs===text&&queue.get(id)?.kind!=='phoneme_manual'))return explicit;
  const matches=[...queue.values()].filter(q=>q.kind!=='phoneme_manual'&&q.text_cs===text);
  return matches.length===1?[...new Set([...explicit,matches[0].id])]:explicit;
}
function storage(mode,op){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore('packs');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('packs',mode),q=op(tx.objectStore('packs'));let value;q.onsuccess=()=>{value=q.result};tx.oncomplete=()=>{db.close();resolve(value)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Аудио хадгалалтын алдаа.'))}}catch(e){db.close();reject(e)}};
})}
let current=null,pending=null,revision=0;
const indexed=p=>p?{...p,byId:new Map(p.entries.map(e=>[e.id,e]))}:null;
export function cachedCourseAudio(){return current}
export async function loadCourseAudio(){
  if(current)return current;
  if(!pending){const version=revision;pending=storage('readonly',s=>s.get('course')).then(p=>{if(revision===version)current=indexed(p);return current}).finally(()=>{pending=null});}
  return pending;
}
export async function installCourseAudio(file,queue,progress){
  const pack=await verifyCourseAudio(file,queue,progress);
  await storage('readwrite',s=>s.put(pack,'course'));
  revision++;current=indexed(pack);return current;
}

const COURSE_SIZE=38230967;
const COURSE_SHA='7bb7f90a90c38bf4371c0be65d97509602af0a5e7d6cd30d07fb90ee3845e444';
let remotePending=null;
let audioStatus={phase:'idle',done:0,total:3220};
const listeners=new Set();
function report(phase,done=0,total=3220,message=''){audioStatus={phase,done,total,message};for(const fn of listeners){try{fn(audioStatus)}catch{}}}
export function watchCourseAudio(fn){listeners.add(fn);fn(audioStatus);return()=>listeners.delete(fn)}
export function getCourseAudioStatus(){return audioStatus}
export async function ensureCourseAudio(queue,fetcher=fetch){
  if(remotePending)return remotePending;
  remotePending=(async()=>{
    report('checking');
    const saved=await loadCourseAudio().catch(()=>null);
    if(saved?.entries?.length===3220&&saved.file?.size===COURSE_SIZE&&saved.entries.every(e=>queue.get(e.id)?.text_cs===e.text_cs)){
      report('ready',3220,3220);return saved;
    }
    report('downloading',0,COURSE_SIZE);
    const response=await fetcher('/api/private-lessons/audio/course',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(240000)});
    if(!response.ok||!response.body)throw Error(response.status===503?'Аудио серверт хараахан бэлэн биш.':'Аудио татахад алдаа: '+response.status);
    const size=response.headers.get('content-length');if(size!==null&&Number(size)!==COURSE_SIZE)throw Error('Аудио багцын хэмжээ зөрсөн.');
    const bytes=new Uint8Array(COURSE_SIZE);let offset=0;
    const reader=response.body.getReader();
    try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>COURSE_SIZE)throw Error('Аудио багц хэт том.');bytes.set(value,offset);offset+=value.length;report('downloading',offset,COURSE_SIZE)}}catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
    if(offset!==COURSE_SIZE||await digest(bytes)!==COURSE_SHA)throw Error('Аудио багц бүрэн бус эсвэл өөрчлөгдсөн.');
    const installed=await installCourseAudio(new Blob([bytes],{type:'application/octet-stream'}),queue,(i,n)=>report('verifying',i,n));
    report('ready',installed.entries.length,installed.entries.length);return installed;
  })().catch(e=>{report('error',0,3220,e.message);throw e}).finally(()=>{remotePending=null});
  return remotePending;
}
