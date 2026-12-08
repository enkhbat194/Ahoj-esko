// Production connectivity gate and separate advisory quality report: immutable AHOJ reference audio,
// not an unrelated eSpeak sample. Never log keys or private audio bytes.
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {courseStorageConfig,openCourseAudio} from '../src/utils/course-audio-store.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const norm=t=>String(t).normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
if(process.env.AHOJ_GROQ_SMOKE==='1'){
 if(!process.env.GROQ_API_KEY)throw Error('GROQ_SMOKE_MISSING_KEY');
 const count=Number(process.env.AHOJ_LESSON_PACK_COUNT);
 if(!Number.isInteger(count)||count<1||count>50)throw Error('GROQ_SMOKE_LESSON_CONFIG');
 const zipped=Buffer.from(Array.from({length:count},(_,i)=>process.env['AHOJ_LESSON_PACK_'+i]??'').join(''),'base64');
 if(digest(zipped)!==process.env.AHOJ_LESSON_PACK_SHA256)throw Error('GROQ_SMOKE_LESSON_HASH');
 const course=JSON.parse(gunzipSync(zipped,{maxOutputLength:16*1024*1024}).toString('utf8'));
 const queue=new Map(course.audio_queue.map(e=>[e.id,e]));
 const bytes=await openCourseAudio(courseStorageConfig());
 if(bytes.toString('ascii',0,8)!=='AHOJAUD1')throw Error('GROQ_SMOKE_PACK_MAGIC');
 const n=bytes.readUInt32BE(8),start=12+n;
 if(n<1||n>8*1024*1024||start>=bytes.length)throw Error('GROQ_SMOKE_PACK_HEADER');
 const index=JSON.parse(bytes.toString('utf8',12,start));
 if(index.schema!=='AHOJ_COURSE_AUDIO_V1'||!Array.isArray(index.entries))throw Error('GROQ_SMOKE_PACK_SCHEMA');
 const voices=new Set(['cs-CZ-Chirp3-HD-Sulafat','cs-CZ-Chirp3-HD-Iapetus']);
 // Fixed test targets selected before seeing recognition output.
 const targets=['ahoj evo','čau petře','moje jméno je petr'];
 let passed=0,connected=0;
 for(const target of targets){
  const candidates=index.entries.filter(e=>norm(e.text_cs)===target&&queue.get(e.id)?.text_cs===e.text_cs&&queue.get(e.id)?.kind!=='phoneme_manual'&&voices.has(e.voice)&&e.status==='GENERATED_TECHNICAL_CHECK_ONLY');
  const e=candidates[0];
  if(!e)throw Error('GROQ_SMOKE_REFERENCE_MISSING: '+target);
  if(!Number.isSafeInteger(e.offset)||!Number.isSafeInteger(e.size)||e.offset<0||e.size<=0||start+e.offset+e.size>bytes.length)throw Error('GROQ_SMOKE_REFERENCE_RANGE');
  const clip=bytes.subarray(start+e.offset,start+e.offset+e.size);
  if(digest(clip)!==e.sha256)throw Error('GROQ_SMOKE_REFERENCE_HASH');
  const f=new FormData();f.set('model','whisper-large-v3-turbo');f.set('language','cs');f.set('temperature','0');f.set('response_format','json');
  f.set('file',new Blob([Uint8Array.from(clip)],{type:'audio/mpeg'}),'reference.mp3');
  const t=Date.now();const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY},body:f,signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!r.ok)throw Error('GROQ_SMOKE_HTTP_'+r.status);
  const j=await r.json();if(typeof j.text!=='string')throw Error('GROQ_SMOKE_INVALID_RESPONSE');
  connected++;
  if(!j.text.trim())console.warn('GROQ_SMOKE_EMPTY_TRANSCRIPT',target);
  const observed=norm(j.text),exact=observed===target;if(exact)passed++;
  console.log('GROQ_SMOKE_HTTP_200',JSON.stringify({model:'whisper-large-v3-turbo',source:'R2_course_reference',expected:target,observed:observed.slice(0,200),exact,ms:Date.now()-t}));
 }
 console.log('GROQ_SMOKE_REFERENCE_RESULT',JSON.stringify({passed,total:targets.length}));
 if(connected!==targets.length)throw Error('GROQ_SMOKE_CONNECTIVITY_FAILED');
 console.log('GROQ_SMOKE_CONNECTIVITY_PASS',JSON.stringify({connected,total:targets.length}));
 if(passed!==targets.length)console.warn('GROQ_SMOKE_QUALITY_WARNING',JSON.stringify({passed,total:targets.length}));
}
