import {createHash,createHmac} from 'node:crypto';
const statuses=new Set(['correct','recognized','recall-complete','skipped','missed','unverified','assisted','prak-practiced']);
const GROUPS=['A Á M','E L P','I Í T','O K S','U Ú Ů','B D N','V J R','C Č Z','Š Ž Ř','Ď Ť Ň','É Ě H','Y Ý Ch','Ó F G','Q W X'];
const MAX=512*1024;
const hash=v=>createHash('sha256').update(v).digest('hex');
const mac=(k,v)=>createHmac('sha256',k).update(v).digest();
export function progressIndex(pack){
 const map=new Map(),letters=new Map();
 for(const l of pack.lessons){if(l.alphabet?.length){for(const a of l.alphabet)letters.set(a.letter,l.exercises.filter(e=>e.id.startsWith(a.id+'-S')))}else map.set(l.id,l.exercises.map(e=>e.id))}
 for(const [i,g] of GROUPS.entries()){const ids=g.split(' ').flatMap(x=>letters.get(x)?.map(e=>e.id)||[]);if(ids.length===18)map.set('A0-ALPHA-G'+String(i+1).padStart(2,'0'),ids)}
 return map;
}
export function validateProgress(index,id,events){
 const ids=index.get(id);
 if(!ids||!Array.isArray(events)||!events.length||events.length>ids.length||events.some((e,i)=>!e||e.id!==ids[i]||!statuses.has(e.status)))throw Error('INVALID_PROGRESS');
 return {events:events.map(e=>({id:e.id,status:e.status})),total:ids.length};
}
const quality=r=>r.events.filter(e=>['correct','recognized','recall-complete'].includes(e.status)).length;
export function mergeProgress(previous,incoming){
 if(!previous||previous.total!==incoming.total||incoming.events.length>previous.events.length||(incoming.events.length===previous.events.length&&quality(incoming)>quality(previous)))return incoming;
 return previous;
}
export function progressKey(uid){if(typeof uid!=='string'||!uid||uid.length>128)throw Error('INVALID_UID');return 'private/progress/v1/'+hash(uid)+'.json'}
export function signProgress(c,uid,method,body='',etag=null,now=new Date()){
 if(!['GET','PUT'].includes(method))throw Error('INVALID_METHOD');
 const host=c.account+'.r2.cloudflarestorage.com',uri='/'+c.bucket+'/'+progressKey(uid),date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),scope=day+'/auto/s3/aws4_request',payload=hash(body);
 const h={host,'x-amz-content-sha256':payload,'x-amz-date':date};
 if(method==='PUT'){h['content-type']='application/json';if(etag===null)h['if-none-match']='*';else h['if-match']=etag}
 const names=Object.keys(h).sort(),signed=names.join(';'),canonical=[method,uri,'',names.map(k=>k+':'+h[k]+'\n').join(''),signed,payload].join('\n');
 const k=mac(mac(mac(mac('AWS4'+c.secret,day),'auto'),'s3'),'aws4_request');
 const sig=mac(k,['AWS4-HMAC-SHA256',date,scope,hash(canonical)].join('\n')).toString('hex');
 return {url:'https://'+host+uri,headers:{...h,Authorization:'AWS4-HMAC-SHA256 Credential='+c.access+'/'+scope+', SignedHeaders='+signed+', Signature='+sig}};
}
async function load(c,uid,index,fetcher){
 const s=signProgress(c,uid,'GET');const r=await fetcher(s.url,{headers:s.headers,redirect:'error',signal:AbortSignal.timeout(12000)});
 if(r.status===404){await r.body?.cancel();return {lessons:Object.create(null),etag:null}}
 if(!r.ok||!r.body)throw Error('PROGRESS_GET_'+r.status);
 const etag=r.headers.get('etag');if(!etag)throw Error('PROGRESS_ETAG');
 const reader=r.body.getReader();let n=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>MAX){await reader.cancel();throw Error('PROGRESS_SIZE')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(data.schema!==1||!data.lessons||Array.isArray(data.lessons)||typeof data.lessons!=='object')throw Error('PROGRESS_SCHEMA');
 const lessons=Object.create(null);for(const [id,v] of Object.entries(data.lessons)){if(!index.has(id))continue;lessons[id]=validateProgress(index,id,v.events)}
 return {lessons,etag};
}
export async function getProgress(c,uid,index,fetcher=fetch){return (await load(c,uid,index,fetcher)).lessons}
export async function putProgress(c,uid,index,id,events,fetcher=fetch){
 const incoming=validateProgress(index,id,events);
 for(let i=0;i<5;i++){
  const {lessons,etag}=await load(c,uid,index,fetcher);const old=lessons[id],merged=mergeProgress(old,incoming);if(old===merged)return merged;
  lessons[id]=merged;const body=JSON.stringify({schema:1,lessons});if(Buffer.byteLength(body)>MAX)throw Error('PROGRESS_SIZE');
  const s=signProgress(c,uid,'PUT',body,etag);const r=await fetcher(s.url,{method:'PUT',headers:s.headers,body,redirect:'error',signal:AbortSignal.timeout(12000)});
  await r.body?.cancel();if(r.ok)return merged;if(r.status!==412)throw Error('PROGRESS_PUT_'+r.status);
 }
 throw Error('PROGRESS_CONFLICT');
}
