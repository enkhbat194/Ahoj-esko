const ORIGIN = 'https://ahoj-cesko-main-server-preview.onrender.com';
const PATH = '/v1/phonetics';
const KEY = 'audio/phonetics/cd1-v1.json';
const LIMIT = 16_000_000;
const TTL = 86400;
const encode = new TextEncoder();
function headers(origin) {
  const h = new Headers({'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'});
  if (origin === ORIGIN) {
    h.set('Access-Control-Allow-Origin', ORIGIN);
    h.set('Access-Control-Allow-Methods','GET, OPTIONS');
    h.set('Access-Control-Allow-Headers','Authorization');
  }
  return h;
}
function error(code,h) {return new Response(null,{status:code,headers:h});}
function unhex(s){return Uint8Array.from(s.match(/../g),v=>parseInt(v,16));}
export async function validTicket(ticket, secret, now = Math.floor(Date.now()/1000)) {
  if(typeof secret !== 'string' || !/^[a-f0-9]{64}$/i.test(secret)) return false;
  const m = /^v1\.(\d{10})\.([a-f0-9]{64})$/.exec(ticket || '');
  if(!m) return false;
  const exp = Number(m[1]);
  if(exp <= now || exp > now + TTL) return false;
  const key = await crypto.subtle.importKey('raw',unhex(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('HMAC',key,unhex(m[2]),encode.encode(`v1|${PATH}|${exp}`));
}
export default { async fetch(request, env) {
  const origin = request.headers.get('Origin'), h = headers(origin);
  const url = new URL(request.url);
  if(url.pathname !== PATH || url.search) return error(404,h);
  if(origin && origin !== ORIGIN) return error(403,h);
  if(request.method === 'OPTIONS') return origin === ORIGIN ? error(204,h):error(403,h);
  if(request.method !== 'GET') return error(405,h);
  if(!env.AUDIO_BUCKET || !/^[a-f0-9]{64}$/i.test(env.AUDIO_TICKET_SECRET || '')) return error(503,h);
  const auth = request.headers.get('Authorization') || '';
  if(!auth.startsWith('Bearer ') || !(await validTicket(auth.slice(7),env.AUDIO_TICKET_SECRET))) return error(401,h);
  try {
    const obj = await env.AUDIO_BUCKET.get(KEY);
    if(!obj) return error(404,h);
    if(!obj.body || !Number.isFinite(obj.size) || obj.size <= 0 || obj.size > LIMIT) return error(502,h);
    h.set('Content-Type','application/json');
    h.set('Content-Length',String(obj.size));
    return new Response(obj.body,{headers:h});
  } catch { return error(502,h); }
}};
