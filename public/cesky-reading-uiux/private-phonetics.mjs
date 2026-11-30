// Private local reference audio. No upload, no automatic exercise labels.
const DB='ahoj-private-phonetics-v1',SCHEMA='AHOJ_PRIVATE_PHONETICS_V1';
const TOPICS=['Чех цагаан толгой','Богино эгшиг','Урт эгшиг','Хатуу, зөөлөн эгшиг','Хатуу гийгүүлэгч','Зөөлөн гийгүүлэгч','Саармаг гийгүүлэгч','Дуутай, дуугүй гийгүүлэгч','Үгийн төгсгөлийн гийгүүлэгч','Гийгүүлэгчийн ижилсэл'];
export function validateShape(p){
 if(p?.schema!==SCHEMA||p.rights_status!=='UNVERIFIED_PRIVATE_REFERENCE_ONLY'||!Array.isArray(p.entries)||p.entries.length!==137)throw Error('Багцын бүтэц тохирохгүй байна.');
 const ids=new Set(),tracks=new Set();let size=0,n=0;
 for(const e of p.entries){
  if(typeof e.id!=='string'||ids.has(e.id)||!['track','clip'].includes(e.kind)||typeof e.track!=='string'||!/^1-(0[2-9]|1[01]) /.test(e.track)||typeof e.b64!=='string'||!Number.isInteger(e.size)||e.size<=0||e.size>3000000||!/^[0-9a-f]{64}$/.test(e.sha256)||!Number.isFinite(e.duration_sec)||e.duration_sec<=0)throw Error('Аудио бүртгэл буруу.');
  ids.add(e.id);size+=e.size;
  if(e.kind==='track'){if(tracks.has(e.track))throw Error('Давхардсан эх бичлэг.');tracks.add(e.track)}else n++;
 }
 if(tracks.size!==10||n!==127||size>12000000||p.entries.some(e=>!tracks.has(e.track)))throw Error('Багц дутуу.');
 return p.entries;
}
async function verify(p,progress){
 const entries=validateShape(p),out=[];
 for(let i=0;i<entries.length;i++){
  const e=entries[i],raw=atob(e.b64),bytes=Uint8Array.from(raw,x=>x.charCodeAt(0));
  if(bytes.length!==e.size)throw Error('Файлын хэмжээ зөрсөн: '+e.id);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(digest!==e.sha256)throw Error('Хэш зөрсөн: '+e.id);
  const {b64,...meta}=e;out.push({...meta,blob:new Blob([bytes],{type:'audio/mpeg'})});progress(i+1,entries.length);
 }
 return out;
}
function storage(mode,op){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('packs');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;let tx;try{tx=db.transaction('packs',mode);const q=op(tx.objectStore('packs'));let result;q.onsuccess=()=>result=q.result;tx.oncomplete=()=>{db.close();resolve(result)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Хадгалалтын алдаа'))}}catch(e){db.close();reject(e)}}})}
const read=()=>storage('readonly',s=>s.get('cd1'));
const save=p=>storage('readwrite',s=>s.put(p,'cd1'));
const remove=()=>storage('readwrite',s=>s.delete('cd1'));
function el(tag,t='',cls=''){const n=document.createElement(tag);n.textContent=t;n.className=cls;return n}
function btn(t,f){const b=el('button',t);b.type='button';b.onclick=f;return b}
let active=null;
export function openPhonetics(){
 if(active?.open)return;
 const d=el('dialog','','ahoj-phonetics');active=d;
 const style=el('style','.ahoj-phonetics{position:fixed;inset:0;box-sizing:border-box;width:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:max(15px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));border:0;background:radial-gradient(ellipse at 85% 0%,#1a3828,transparent 50%),#080e0b;color:#e7f4ec;overflow:auto;font:15px system-ui,-apple-system,sans-serif}.ahoj-phonetics *{box-sizing:border-box}.ahoj-phonetics::backdrop{background:#080e0b}.ahoj-phonetics header{display:flex;justify-content:space-between;align-items:center;gap:8px}.ahoj-phonetics h2{font-size:23px;margin:0}.ahoj-phonetics p{line-height:1.5;margin:10px 0;font-size:13px;color:#b8d0c1}.ahoj-phonetics button,.ahoj-phonetics select{font:inherit;color:#e7f4ec;background:#193128;border:1px solid #99cfad45;border-radius:14px;min-height:44px;padding:9px 12px;max-width:100%}.ahoj-phonetics section{padding:13px;margin:12px 0;border:1px solid #99cfad30;background:#15261c;border-radius:19px}.ahoj-phonetics select,.ahoj-phonetics audio{display:block;width:100%;margin:12px 0}.ahoj-phonetics .actions{display:flex;flex-wrap:wrap;gap:8px}.ahoj-phonetics input{max-width:100%;font:inherit}.ahoj-phonetics .status{overflow-wrap:anywhere}.ahoj-phonetics .clips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.ahoj-phonetics .clips button[aria-pressed=true]{background:#b9e8cc;color:#10291d}.ahoj-phonetics button:disabled{opacity:.45}');
 const head=el('header'),close=btn('Хаах',()=>d.close());head.append(el('h2','Авиа · Сонсох сан'),close);
 const intro=el('p','Хувийн эх бичлэг. Үсэг, үгийн утгын тулгалт хийгдээгүй тул автомат үнэлгээнд ашиглахгүй.');
 const tools=el('section'),file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','AHOJ хувийн аудио багц');
 const status=el('p','Хадгалалтыг шалгаж байна…','status');status.setAttribute('role','status');
 const del=btn('Хадгалсан аудиог устгах',async()=>{if(!confirm('Зөвхөн энэ хувийн аудио багцыг устгах уу?'))return;del.disabled=true;try{await remove();render(null)}catch(e){status.textContent='Устгаж чадсангүй: '+e.message}finally{del.disabled=false}});
 const remote=btn('Серверээс аудио татах / шинэчлэх',()=>download());remote.disabled=true;
 const fallback=el('details');fallback.append(el('summary','Нөөц: файлаас нэмэх'),file);
 tools.append(el('p','Эхний удаа серверээс татаж утсанд хадгална. Дараа нь дахин татахгүй.'),remote,status,del,fallback);
 const player=el('section');const select=el('select');select.setAttribute('aria-label','Авиазүйн сэдэв');const audio=el('audio');audio.controls=true;audio.preload='none';const label=el('p','');const full=btn('Эх бичлэг сонсох',()=>play(currentTrack));const clips=el('div','','clips');
 player.append(select,label,audio,full,clips);d.append(style,head,intro,tools,player);document.body.append(d);d.showModal();
 let items=[],currentTrack=null,url=null,busy=false,selected=null,downloadController=null;
 async function download(){if(busy||!d.open)return;busy=true;remote.disabled=file.disabled=del.disabled=true;const controller=new AbortController();downloadController=controller;status.textContent='Серверээс аудио татаж байна…';try{const r=await fetch('/api/private-lessons/audio/phonetics',{credentials:'same-origin',cache:'no-store',signal:controller.signal});if(r.status===401)throw Error('Үе давах хэсэгт хувийн сангаа эхлээд нээнэ үү.');if(r.status===503)throw Error('Төв аудио сан хараахан холбогдоогүй.');if(!r.ok)throw Error('Серверийн хариу: '+r.status);const p=await r.json();if(controller.signal.aborted||!d.open)return;const v=await verify(p,(i,n)=>{if(controller.signal.aborted)throw Error('Цуцалсан');status.textContent='Аудио шалгаж байна: '+i+' / '+n});if(controller.signal.aborted||!d.open)return;await save(v);render(v)}catch(e){if(!controller.signal.aborted&&d.open)status.textContent=e.message+(items.length?' Өмнөх хадгалсан аудио хэвээр.':'')}finally{busy=false;downloadController=null;remote.disabled=file.disabled=del.disabled=false}}
 function stop(){audio.pause();audio.removeAttribute('src');audio.load();if(url)URL.revokeObjectURL(url);url=null;selected=null}
 function play(e){if(!e?.blob||!d.open)return;stop();selected=e.id;url=URL.createObjectURL(e.blob);audio.src=url;label.textContent=e.kind==='track'?'Эх бичлэг':e.id+' · '+e.duration_sec.toFixed(1)+' сек · утга баталгаажаагүй';for(const b of clips.children)b.setAttribute('aria-pressed',String(b.dataset.id===selected));audio.play().catch(()=>{label.textContent+=' · Тоглуулах товчийг дарна уу.'})}
 function choose(){stop();currentTrack=items.find(x=>x.kind==='track'&&x.track===select.value);clips.replaceChildren();label.textContent='Сонсох хэсгийг сонгоно уу.';for(const [i,e] of items.filter(x=>x.kind==='clip'&&x.track===select.value).entries()){const b=btn('Аудио '+(i+1),()=>play(e));b.dataset.id=e.id;b.setAttribute('aria-pressed','false');clips.append(b)}}
 function render(p){if(!d.open)return;stop();items=Array.isArray(p)?p:[];player.hidden=!items.length;del.hidden=!items.length;select.replaceChildren();for(const e of items.filter(x=>x.kind==='track').sort((a,b)=>a.track.localeCompare(b.track))){const o=el('option',TOPICS[Number(e.track.slice(2,4))-2]||e.track);o.value=e.track;select.append(o)}status.textContent=items.length?'Хадгалсан: 10 эх бичлэг · 127 жижиг аудио. Утгын QA хүлээгдэж буй.':'Аудио багц хараахан нэмэгдээгүй.';if(items.length)choose()}
 select.onchange=choose;
 file.onchange=async()=>{if(busy||!file.files?.[0])return;busy=true;remote.disabled=file.disabled=del.disabled=close.disabled=true;try{const f=file.files[0];if(f.size>16000000)throw Error('Файл хэт том.');status.textContent='Файлыг шалгаж байна…';const p=JSON.parse(await f.text());const v=await verify(p,(i,n)=>status.textContent='Шалгаж байна: '+i+' / '+n);await save(v);render(v)}catch(e){status.textContent='Нэмж чадсангүй: '+e.message}finally{busy=false;file.value='';remote.disabled=file.disabled=del.disabled=close.disabled=false}};
 d.addEventListener('cancel',e=>{if(busy&&!downloadController)e.preventDefault()});
 d.addEventListener('close',()=>{downloadController?.abort();stop();d.remove();if(active===d)active=null});
 read().then(p=>{if(!d.open)return;render(p);remote.disabled=false;if(!p?.length&&navigator.onLine!==false)download()}).catch(e=>{if(!d.open)return;status.textContent='Хадгалалт нээж чадсангүй: '+e.message;player.hidden=true;del.hidden=true;remote.disabled=false});
}
