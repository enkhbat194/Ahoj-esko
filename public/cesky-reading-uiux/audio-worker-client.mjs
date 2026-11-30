const URL = 'https://ahoj-audio.zazadada8899.workers.dev/v1/phonetics';
const SIZE = 9950917;
const SHA = '99695bda5d3478c5c24e3701cce86756379ebb2470fd2ebbc2abf5d8356e9fda';
export async function downloadWorkerPack(signal, fetcher = fetch) {
  const grant = await fetcher('/api/private-lessons/audio/ticket', {method:'POST', credentials:'same-origin',cache:'no-store',signal});
  if(grant.status===401)throw Error('Үе давах хэсэгт хувийн сангаа эхлээд нээнэ үү.');
  if(!grant.ok)throw Error('Аудио зөвшөөрөл авахад алдаа: '+grant.status);
  const {ticket} = await grant.json();
  if(typeof ticket!=='string'||!/^v1\.\d{10}\.[a-f0-9]{64}$/.test(ticket))throw Error('Аудио зөвшөөрөл буруу.');
  const r = await fetcher(URL,{headers:{Authorization:'Bearer '+ticket},credentials:'omit',cache:'no-store',redirect:'error',signal});
  if(!r.ok)throw Error('Cloudflare аудио таталтын алдаа: '+r.status);
  if(!r.body)throw Error('Аудио файл ирсэнгүй.');
  const bytes=new Uint8Array(SIZE);let offset=0;
  const reader=r.body.getReader();
  try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>SIZE)throw Error('Аудио файл хэт том.');bytes.set(value,offset);offset+=value.length;}}
  catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
  if(offset!==SIZE)throw Error('Аудио файл дутуу.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==SHA)throw Error('Аудио багцын хэш зөрсөн.');
  return JSON.parse(new TextDecoder().decode(bytes));
}
