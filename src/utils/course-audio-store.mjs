// Private immutable generated course pack; server-only storage credentials.
import {createHash,createHmac} from 'node:crypto';
const SIZE=38230967;
const SHA='7bb7f90a90c38bf4371c0be65d97509602af0a5e7d6cd30d07fb90ee3845e444';
const KEY='audio/course/'+SHA+'.ahoj';
const UPLOADED_KEY='audio/course/AHOJ_COURSE_AUDIO.ahoj';
const hex=b=>createHash('sha256').update(b).digest('hex');
const mac=(key,value)=>createHmac('sha256',key).update(value).digest();
export function courseStorageConfig(env=process.env){
 const account=env.AHOJ_R2_ACCOUNT_ID??'',bucket=env.AHOJ_R2_BUCKET??'',access=env.AHOJ_R2_ACCESS_KEY_ID??'',secret=env.AHOJ_R2_SECRET_ACCESS_KEY??'';
 if(!/^[a-f0-9]{32}$/i.test(account)||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||!access||!secret)return null;
 return {account,bucket,access,secret};
}
export function signCourseRequest(c,method,now=new Date(),keyPath=KEY){
 if(!['GET','HEAD','PUT'].includes(method))throw Error('Invalid method');
 if(keyPath!==KEY&&(keyPath!==UPLOADED_KEY||method!=='GET'))throw Error('Invalid object key');
 const host=c.account+'.r2.cloudflarestorage.com',uri='/'+c.bucket+'/'+keyPath,date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),scope=day+'/auto/s3/aws4_request',payload=method==='PUT'?SHA:hex('');
 const h={'host':host,'x-amz-content-sha256':payload,'x-amz-date':date};
 if(method==='PUT'){h['content-type']='application/octet-stream';h['if-none-match']='*'}
 const names=Object.keys(h).sort(),signed=names.join(';');
 const canonical=[method,uri,'',names.map(k=>k+':'+h[k]+'\n').join(''),signed,payload].join('\n');
 const key=mac(mac(mac(mac('AWS4'+c.secret,day),'auto'),'s3'),'aws4_request');
 const sig=mac(key,['AWS4-HMAC-SHA256',date,scope,hex(canonical)].join('\n')).toString('hex');
 return {url:'https://'+host+uri,headers:{...h,Authorization:'AWS4-HMAC-SHA256 Credential='+c.access+'/'+scope+', SignedHeaders='+signed+', Signature='+sig}};
}
async function bounded(r){
 if(!r.ok||!r.body)throw Error('SOURCE_HTTP_'+r.status);
 const declared=r.headers.get('content-length');if(declared!==null&&Number(declared)!==SIZE)throw Error('PACK_SIZE');
 const bytes=Buffer.alloc(SIZE);let offset=0;
 const reader=r.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>SIZE)throw Error('PACK_SIZE');bytes.set(value,offset);offset+=value.length}}catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
 if(offset!==SIZE||hex(bytes)!==SHA)throw Error('PACK_HASH');return bytes;
}
async function object(c,method,fetcher,body,keyPath=KEY){
 const r=signCourseRequest(c,method,new Date(),keyPath);
 return fetcher(r.url,{method,headers:r.headers,body,redirect:'error',signal:AbortSignal.timeout(120000)});
}
export async function importCourseAudio(c,source,fetcher=fetch){
 if(!c)throw Error('R2_CONFIG_MISSING');
 const head=await object(c,'HEAD',fetcher);if(head.ok){if(Number(head.headers.get('content-length'))!==SIZE)throw Error('R2_SIZE');const existing=await object(c,'GET',fetcher);await bounded(existing);return 'ALREADY_STORED'}
 if(head.status!==404)throw Error('R2_HEAD_'+head.status);
 if(!source)throw Error('R2_OBJECT_MISSING');
 const u=new URL(source);if(u.protocol!=='https:'||!u.hostname.endsWith('.oaiusercontent.com')||u.username||u.password)throw Error('IMPORT_URL_INVALID');
 const bytes=await bounded(await fetcher(u.href,{redirect:'error',signal:AbortSignal.timeout(120000)}));
 const put=await object(c,'PUT',fetcher,bytes);if(!put.ok&&put.status!==412)throw Error('R2_PUT_'+put.status);
 await bounded(await object(c,'GET',fetcher));return 'STORED_AND_VERIFIED';
}
export async function openCourseAudio(c,fetcher=fetch){
 if(!c)throw Error('R2_CONFIG_MISSING');
 let r=await object(c,'GET',fetcher);
 if(r.status===404){await r.body?.cancel();r=await object(c,'GET',fetcher,undefined,UPLOADED_KEY)}
 return bounded(r);
}
export const COURSE_AUDIO_SIZE=SIZE;
