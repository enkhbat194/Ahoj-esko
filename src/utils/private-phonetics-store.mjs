import {createHash,createHmac} from 'node:crypto';
const KEY='audio/phonetics/cd1-v1.json', LIMIT=16000000;
const hex=b=>createHash('sha256').update(b).digest('hex');
const mac=(key,value)=>createHmac('sha256',key).update(value).digest();
export function config(env=process.env){
 const account=env.AHOJ_R2_ACCOUNT_ID??'',bucket=env.AHOJ_R2_BUCKET??'',access=env.AHOJ_R2_ACCESS_KEY_ID??'',secret=env.AHOJ_R2_SECRET_ACCESS_KEY??'',sha256=env.AHOJ_R2_PHONETICS_SHA256??'';
 if(!/^[a-f0-9]{32}$/i.test(account)||!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)||!access||!secret||!/^[a-f0-9]{64}$/i.test(sha256))return null;
 return {account,bucket,access,secret,sha256:sha256.toLowerCase()};
}
export function signedRequest(c,now=new Date()){
 const host=c.account+'.r2.cloudflarestorage.com',uri='/'+c.bucket+'/'+KEY,date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),scope=day+'/auto/s3/aws4_request',payload=hex(''),names='host;x-amz-content-sha256;x-amz-date';
 const canonical=['GET',uri,'','host:'+host+'\nx-amz-content-sha256:'+payload+'\nx-amz-date:'+date+'\n',names,payload].join('\n');
 const signKey=mac(mac(mac(mac('AWS4'+c.secret,day),'auto'),'s3'),'aws4_request');
 const sig=mac(signKey,['AWS4-HMAC-SHA256',date,scope,hex(canonical)].join('\n')).toString('hex');
 return {url:'https://'+host+uri,headers:{'x-amz-date':date,'x-amz-content-sha256':payload,Authorization:'AWS4-HMAC-SHA256 Credential='+c.access+'/'+scope+', SignedHeaders='+names+', Signature='+sig}};
}
export async function fetchPack(c,fetcher=fetch){
 if(!c)throw Error('Storage not configured');
 const r=signedRequest(c),response=await fetcher(r.url,{headers:r.headers,redirect:'error',signal:AbortSignal.timeout(45000)});
 if(!response.ok||!response.body)throw Error('Object unavailable');
 const length=Number(response.headers.get('content-length'));if(length>LIMIT)throw Error('Object too large');
 const chunks=[];let size=0;const reader=response.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT)throw Error('Object too large');chunks.push(Buffer.from(value));}}catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
 const body=Buffer.concat(chunks,size);if(hex(body)!==c.sha256)throw Error('Object checksum mismatch');
 return body;
}
