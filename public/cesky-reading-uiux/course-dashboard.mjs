import {removeRetiredWhisper} from './retired-model-cleanup.mjs';
import {openPhonetics} from './private-phonetics.mjs?v=audio3';
import {flushProgress,progressPhase} from './course-progress.mjs?v=forest17';
import {loadCourseAudio,courseAudioCoverage} from './lesson-audio-store.mjs?v=3';
// Read the release marker of the HTML that was actually loaded.
export function documentVersion(doc){const href=doc?.querySelector('link[href*="forest-home.css?"]')?.getAttribute('href');return href?.match(/forest-home\.css\?v=(forest\d+)/)?.[1]||'unknown'}
export const APP_VERSION=typeof document==='undefined'?'unknown':documentVersion(document);
export function canAutoUpdate({loaded,remote,home,visible,busy,attempted,progress}){return typeof remote==='string'&&/^forest\d+$/.test(remote)&&loaded!=='unknown'&&remote!==loaded&&home&&visible&&!busy&&!attempted&&!['loading','local-error'].includes(progress)}

const LEVELS = ['A0','A1','A2','B1','B2'];
const TARGETS = [250,1000,2200,3500,5000];
const GROUPS = ['A Á M','E L P','I Í T','O K S','U Ú Ů','B D N','V J R','C Č Z','Š Ž Ř','Ď Ť Ň','É Ě H','Y Ý Ch','Ó F G','Q W X'];
export function groupAlphabet(pack){
  const source=pack.lessons.filter(l=>Array.isArray(l.alphabet)&&l.alphabet.length);
  const letters=new Map(), ids=new Set();
  for(const l of source) for(const a of l.alphabet){
    if(letters.has(a.letter)) throw Error('Duplicate alphabet letter');
    const exercises=l.exercises.filter(e=>e.id.startsWith(a.id+'-S'));
    if(exercises.length!==6)throw Error('Invalid alphabet exercise count');
    for(const e of exercises){if(ids.has(e.id))throw Error('Duplicate alphabet exercise');ids.add(e.id)}
    letters.set(a.letter,{a,exercises});
  }
  if(letters.size!==42||ids.size!==252)throw Error('Invalid alphabet source');
  const used=new Set();
  const groups=GROUPS.map((label,i)=>{
    const items=label.split(' ').map(k=>{if(!letters.has(k)||used.has(k))throw Error('Invalid alphabet group');used.add(k);return letters.get(k)});
    return {id:'A0-ALPHA-G'+String(i+1).padStart(2,'0'),objective_mn:label,alphabet:items.map(x=>x.a),exercises:items.flatMap(x=>x.exercises)};
  });
  if(used.size!==letters.size)throw Error('Incomplete alphabet grouping');
  return groups;
}
export function summarizePack(pack){
  if(!Array.isArray(pack?.lessons)||!Array.isArray(pack?.audio_queue))throw Error('Сургалтын өгөгдөл танигдсангүй.');
  const normalize=t=>typeof t==='string'?t.normalize('NFC').trim().toLocaleLowerCase('cs-CZ').replace(/\s+/g,' '):'';
  const all=new Set();
  const rows=LEVELS.map((level,i)=>{
    const lessons=pack.lessons.filter(l=>l.id.startsWith(level+'-'));const terms=new Set();
    for(const l of lessons){for(const e of l.exercises??[]){const term=normalize(e.term_cs);if(term)terms.add(term)}for(const a of l.alphabet??[]){const term=normalize(a.example_cs);if(term)terms.add(term)}}
    const before=all.size;for(const t of terms)all.add(t);
    return {level,lessons:lessons.length,terms:terms.size,newTerms:all.size-before,cumulative:all.size,target:TARGETS[i]};
  });
  const groups=groupAlphabet(pack);
  return {lessons:pack.lessons.length,topics:Array.isArray(pack.modules)?pack.modules.length:null,exercises:pack.lessons.reduce((n,l)=>n+(l.exercises?.length??0),0),terms:all.size,rows,alphabetGroups:groups.length,alphabetLetters:groups.reduce((n,g)=>n+g.alphabet.length,0),alphabetExercises:groups.reduce((n,g)=>n+g.exercises.length,0),audioRequests:pack.audio_queue.length,audioPending:pack.audio_queue.filter(a=>a.status==='PENDING_AUDIO').length,shortReadings:pack.readings_by_level&&typeof pack.readings_by_level==='object'?Object.values(pack.readings_by_level).reduce((n,x)=>n+(Array.isArray(x)?x.length:0),0):null};
}
function el(tag,text='',cls=''){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node}
function button(text,fn,cls=''){const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b}
async function getJSON(path,signal){const r=await fetch(path,{cache:'no-store',credentials:'same-origin',signal,headers:{Accept:'application/json'}});if(!r.ok){const e=Error('Серверийн хариу: '+r.status);e.status=r.status;throw e}return r.json()}
let current=null,baselineCommit=null;
export function openDashboard(){
  if(current?.open)return;
  if(current)current.remove();
  const dialog=el('dialog','','ahoj-dashboard');current=dialog;
  const css=el('style','.ahoj-dashboard{box-sizing:border-box;position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding: max(16px,env(safe-area-inset-top)) 16px max(18px,env(safe-area-inset-bottom));background:radial-gradient(ellipse at 90% 0%,#193b2b,transparent 52%),#080e0b;color:#e9f5ee;font:15px -apple-system,BlinkMacSystemFont,system-ui;overflow:auto}.ahoj-dashboard *{box-sizing:border-box}.ahoj-dashboard::backdrop{background:#050b08}.ahoj-dashboard header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}.ahoj-dashboard h2{font-size:23px;margin:0;line-height:1.2}.ahoj-dashboard h3{font-size:15px;margin:0 0 10px}.ahoj-dashboard p{margin:6px 0;line-height:1.45}.ahoj-dashboard section{padding:14px;border:1px solid #b5edcf28;border-radius:19px;background:#b5edcf0b;margin-bottom:12px}.ahoj-dashboard button{font:inherit;min-height:44px;border:1px solid #b5edcf40;border-radius:13px;padding:9px 13px;color:#ddf7e7;background:#b5edcf12;cursor:pointer}.ahoj-dashboard button:disabled{opacity:.5}.ahoj-dashboard button.primary{background:#b9e8cc;color:#10291d;font-weight:700;width:100%;margin-top:8px}.ahoj-dashboard .muted{font-size:12px;color:#acc3b5;overflow-wrap:anywhere}.ahoj-dashboard .stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ahoj-dashboard .stat{padding:10px;border-radius:13px;background:#b5edcf09}.ahoj-dashboard .stat strong{display:block;font-size:22px;font-variant-numeric:tabular-nums}.ahoj-dashboard table{width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed}.ahoj-dashboard th,.ahoj-dashboard td{text-align:right;padding:8px 2px;border-bottom:1px solid #b5edcf20;font-variant-numeric:tabular-nums}.ahoj-dashboard th:first-child,.ahoj-dashboard td:first-child{text-align:left}.ahoj-dashboard [role=status]{min-height:18px}.ahoj-dashboard .wide{width:100%}');
  const header=el('header');header.append(el('h2','Тохиргоо'),button('Хаах',()=>dialog.close()));
  const release=el('section');release.append(el('h3','Аппын хувилбар'));const version=el('p','Ачаалсан UI: '+APP_VERSION);const remote=el('p','Серверийг шалгаж байна…','muted');const versionStatus=el('p','','muted');versionStatus.setAttribute('role','status');
  const check=button('Шинэчлэлт шалгах',()=>checkVersion(),'wide');const reload=button('Шинэ хувилбар ачаалах',()=>reloadApp(),'primary');release.append(version,remote,versionStatus,check,reload);
  const data=el('section');data.append(el('h3','Аппад холбогдсон бодит дата'));const dataStatus=el('p','Уншиж байна…','muted');dataStatus.setAttribute('role','status');const stats=el('div');const refresh=button('Дата дахин шалгах',()=>loadData(),'wide');data.append(dataStatus,stats,refresh);
  const models=el('section');models.append(el('h3','Яриа ба дуудлага'),el('p','Azure Speech · үндсэн хичээлийн шууд танилт'),el('p','CD1 болон уншлагын хуучин горим тусдаа','muted'));
  const cleanupStatus=el('p','','muted');cleanupStatus.hidden=true;models.append(cleanupStatus);
  const phonetics=el('section');phonetics.append(el('h3','Авианы сан'),button('Сонсох',openPhonetics,'wide'));
  const details=el('details');details.append(el('summary','Сургалтын сангийн мэдээлэл'),data);
  dialog.append(css,header,models,phonetics,release,details);document.body.append(dialog);dialog.showModal();
  removeRetiredWhisper().then(r=>{if(r.error){cleanupStatus.hidden=false;cleanupStatus.textContent='Хуучин загварын хадгалалт цэвэрлэгдээгүй. Дахин нээж оролдоно уу.'}});
  details.addEventListener('toggle',()=>{if(details.open&&!stats.children.length)loadData()});
  let dataController=null,versionController=null,latest=null;
  dialog.addEventListener('close',()=>{dataController?.abort();versionController?.abort();dialog.remove();if(current===dialog)current=null});
  async function checkVersion(){versionController?.abort();const controller=new AbortController();versionController=controller;check.disabled=true;versionStatus.textContent='Шалгаж байна…';try{const v=await getJSON('/api/app-version?t='+Date.now(),controller.signal);if(typeof v.version!=='string')throw Error('Хувилбарын мэдээлэл буруу');if(controller.signal.aborted)return;latest=v;remote.textContent='Сервер: '+v.version+(typeof v.commit==='string'?' · '+v.commit.slice(0,7):'');if(!baselineCommit&&v.version===APP_VERSION)baselineCommit=v.commit??null;const changed=v.version!==APP_VERSION||(baselineCommit&&v.commit&&v.commit!==baselineCommit);versionStatus.textContent=changed?'Шинэ хувилбар байна. Нүүр хуудсанд буцахад автоматаар ачаална. Эсвэл одоо ачаалах товчийг дарна уу.':'Хувилбарын тэмдэглэгээ таарч байна.'}catch(e){if(!controller.signal.aborted){latest=null;versionStatus.textContent='Шинэчлэлт шалгаж чадсангүй. Интернэт болон серверээ шалгана уу.'}}finally{if(versionController===controller)check.disabled=false}}
  async function reloadApp(){reload.disabled=true;versionStatus.textContent='Дахин ачаалж байна…';const started=await refreshApp(latest?.version||APP_VERSION,false);if(!started){reload.disabled=false;versionStatus.textContent='Ахицын хадгалалтыг шалгаж байна. Дахин оролдоно уу.'}}
  function stat(label,value){const item=el('div','','stat');item.append(el('strong',value==null?'—':Number(value).toLocaleString('en-US')),el('span',label,'muted'));return item}
  async function loadData(){dataController?.abort();const controller=new AbortController();dataController=controller;refresh.disabled=true;dataStatus.textContent='Уншиж байна…';stats.replaceChildren();try{const pack=await getJSON('/api/private-lessons/pack',controller.signal);if(controller.signal.aborted)return;const s=summarizePack(pack);const installed=await loadCourseAudio().catch(()=>null);if(controller.signal.aborted)return;const coverage=courseAudioCoverage(installed,new Map(pack.audio_queue.map(a=>[a.id,a])));const grid=el('div','','stats');for(const [label,value] of [['Сэдэв',s.topics],['Хичээлийн эх бүртгэл',s.lessons],['Үндсэн дасгал',s.exercises],['Ялгаатай гол үг, хэллэг',s.terms],['Цагаан толгойн багц',s.alphabetGroups],['Цагаан толгойн дасгал',s.alphabetExercises],['Аудио хүсэлт',s.audioRequests],['Төхөөрөмжид ID таарсан MP3',coverage?.matched??null],['Энэ төхөөрөмжид таараагүй хүсэлт',coverage?.unmatched??null]])grid.append(stat(label,value));const title=el('h3','Түвшний үг, хэллэг');title.style.marginTop='16px';const table=el('table');const head=el('thead'),tr=el('tr');for(const h of ['Түвшин','Эх хичээл','Гол хэллэг','Хуримт.','Зорилт'])tr.append(el('th',h));head.append(tr);table.append(head);const body=el('tbody');for(const r of s.rows){const row=el('tr');for(const v of [r.level,r.lessons,r.terms,r.cumulative,r.target])row.append(el('td',String(v)));body.append(row)}table.append(body);stats.append(grid,title,table,el('p','Аудио тоо нь энэ төхөөрөмжид хадгалсан, ID ба эх текст таарсан MP3 бүртгэл. — бол хадгалсан багц уншигдаагүй. Хүсэлтийн тоо нь сервер дээр бэлэн файл эсвэл дуудлагын баталгаа биш.','muted'),el('p','Гол хэллэгийг бичлэгээр давхардалгүй тоолсон. Зорилт нь үндсэн үгийн төлөвлөгөө; эдгээр хэмжүүр ижил биш. Сурсан үгийн тоо биш.','muted'),el('p',s.shortReadings===null?'Бие даасан номын сангийн тоо энэ API-д байхгүй.':'Богино уншлагын бүртгэл: '+s.shortReadings+' (бүтэн ном биш).','muted'));dataStatus.textContent='Серверээс уншсан · '+new Date().toLocaleTimeString()}catch(e){if(!controller.signal.aborted)dataStatus.textContent=e.status===401?'Үе давах хэсэгт хувийн сургалтын сангаа эхлээд нээнэ үү.':e.status===503?'Серверийн сургалтын сан одоогоор бэлэн биш.':'Дата шалгаж чадсангүй: '+e.message}finally{if(dataController===controller)refresh.disabled=false}}
  checkVersion();
}
let refreshing=false,polling=false;
function safeHome(){
 return document.documentElement.hasAttribute('data-ahoj-authenticated')&&document.visibilityState==='visible'&&!!document.querySelector('.app-shell.ahoj-sage-home .forest-home-body')&&!document.querySelector('dialog[open],#drawerBackdrop:not([hidden]),#filterBackdrop:not([hidden]),#bookDetailScreen:not([hidden]),.modal-overlay:not([hidden])');
}
function attempted(target){const url=new URL(location.href);return url.searchParams.get('v')===target&&url.searchParams.has('refresh')}
async function refreshApp(target,automatic){
 if(refreshing||progressPhase()==='local-error')return false;
 refreshing=true;
 try{
  // Preserve localStorage, IndexedDB, cookies, downloaded audio and caches.
  const saved=await Promise.race([Promise.resolve(flushProgress()),new Promise(resolve=>setTimeout(()=>resolve(false),2500))]);
  if(saved===false||progressPhase()==='local-error')return false;
  if(automatic&&(!safeHome()||attempted(target)))return false;
  try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)await Promise.race([reg.update(),new Promise(resolve=>setTimeout(resolve,1500))])}catch{}
  if(automatic&&(!safeHome()||attempted(target)))return false;
  const url=new URL(location.href);url.searchParams.set('v',target);url.searchParams.set('refresh',String(Date.now()));location.replace(url.toString());return true;
 }catch{return false}finally{refreshing=false}
}
async function autoCheck(){
 if(polling||refreshing||!safeHome())return;
 polling=true;
 try{const v=await getJSON('/api/app-version?t='+Date.now(),AbortSignal.timeout(8000));
  if(canAutoUpdate({loaded:APP_VERSION,remote:v.version,home:safeHome(),visible:document.visibilityState==='visible',busy:refreshing,attempted:attempted(v.version),progress:progressPhase()}))await refreshApp(v.version,true);
 }catch{}finally{polling=false}
}
if(typeof window!=='undefined'){
 removeRetiredWhisper().catch(()=>{});window.AhojDashboard={open:openDashboard};window.AhojPhonetics={open:openPhonetics};
 window.addEventListener('ahoj-authenticated',()=>setTimeout(autoCheck,0));
 window.addEventListener('pageshow',autoCheck);
 window.addEventListener('online',autoCheck);
 document.addEventListener('visibilitychange',autoCheck);
 document.addEventListener('click',e=>{if(e.target.closest?.('[data-tab="home"],#ahoj-home-btn'))setTimeout(autoCheck,0)});
 setInterval(autoCheck,60000);
}
