import {initProgress,progressFor,saveProgress,watchProgress,clearProgressSession,flushProgress,progressPhase} from './course-progress.mjs?v=coach1';
import {mountCourseAuth,logoutCourse} from './course-auth.mjs?v=sage1';
import {inspectLessonPack,auditNineStepLessons} from './lesson-data-adapter.mjs?v=forest13';
import {renderLessonCards} from './lesson-cards.mjs?v=forest13';
import {mountPrivateLesson} from './private-lesson-ui.mjs?v=forest13';
import {ensureCourseAudio,watchCourseAudio} from './lesson-audio-store.mjs?v=2';
import {groupAlphabet} from './course-dashboard.mjs?v=forest12';
let progressOff=null,pack=null, runner=null, pending=null, progressPending=null, level='A0', moduleId=null, lessonByModule=new Map();
const levels=['A0','A1','A2','B1','B2'];
const element=(tag,text='',cls='')=>{const node=document.createElement(tag);node.textContent=text;node.className=cls;return node};
const button=(label,fn,cls='')=>{const b=element('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
let audioIndex=null,audioRequested=false;
async function fetchPack(prepareAudio=true){
 if(!pack){
  if(!pending)pending=(async()=>{const r=await fetch('/api/private-lessons/pack',{credentials:'same-origin',cache:'no-store'});if(r.status===401)return null;if(!r.ok)throw Error('Сургалтын сан бэлэн биш байна ('+r.status+')');const data=await r.json();const checked=inspectLessonPack(data);if(checked.issues.length||!Array.isArray(data.modules)||data.modules.length!==71||checked.counts.lessons!==426)throw Error('Өгөгдлийн бүтцийн зөрчил');audioIndex=checked.audio;pack=data;return data})();
  try{await pending}finally{pending=null}
 }
 if(pack&&prepareAudio&&!audioRequested){audioRequested=true;ensureCourseAudio(audioIndex).catch(()=>{audioRequested=false})}
 return pack;
}
// Learning placement is independent of the level being browsed.
const lessonsFor=m=>m.id==='A0-M01'?groupAlphabet(pack):pack.lessons.filter(l=>l.id.startsWith(m.id+'-'));
function lessonsForLevel(l){return pack.modules.filter(m=>m.level===l).flatMap(lessonsFor);}
export function selectLearningLevel(groups,readProgress,phase){
 const known=['saved','local','local-error'].includes(phase);
 const nonempty=groups.filter(g=>g.lessons.length>0);
 if(!nonempty.length)return null;
 if(!known)return nonempty[0].level;
 return (nonempty.find(g=>{const s=stageOverview(g.lessons,readProgress,phase);return s.total>0&&s.done<s.total;})||nonempty[nonempty.length-1]).level;
}
function learningLevel(){if(!pack)return 'A0';return selectLearningLevel(levels.map(l=>({level:l,lessons:lessonsForLevel(l)})),progressFor,progressPhase())||'A0';}
function ensureProgress(){
 if(progressPending)return progressPending;
 if(['saved','local','local-error'].includes(progressPhase()))return Promise.resolve();
 const task=initProgress();progressPending=task;task.finally(()=>{if(progressPending===task)progressPending=null;});return task;
}
export function homeSnapshot(){
 if(!pack)return null;
 const activeLevel=learningLevel();
 const s=stageOverview(lessonsForLevel(activeLevel),progressFor,progressPhase());
 return {level:activeLevel,total:s.total,done:s.done,percent:s.percent};
}
async function loadHomeSummary(isCurrent=()=>true){
 const data=await fetchPack(false);
 if(!data||!isCurrent())return null;
 await ensureProgress();
 return isCurrent()?homeSnapshot():null;
}
/** Report recorded steps, not mastery; do not invent progress when account data is unavailable. */
export function stageOverview(lessons,readProgress,phase){
 const known=['saved','local','local-error'].includes(phase);
 let total=0,done=0,finished=0;
 for(const lesson of lessons){
  const size=lesson.exercises.length;total+=size;
  if(!known||!size)continue;
  const record=readProgress(lesson.id);
  const steps=record?.total===size&&Array.isArray(record.events)?Math.min(record.events.length,size):0;
  done+=steps;if(steps===size)finished++;
 }
 return {total,done:known?done:null,finished:known?finished:null,percent:known&&total?Math.floor(100*done/total):null};
}
export function stageSwipe(dx,dy){return Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.35?(dx<0?1:-1):0;}

function addStyles(){if(document.getElementById('ahoj-main-catalog-style'))return;const s=element('style');s.id='ahoj-main-catalog-style';s.textContent=`
.ah-main-catalog{--glass-text:#f0f6f2;--glass-muted:#a4b9b0;--glass-accent:#c1f3d8;--glass-edge:rgba(190,239,213,.17);height:100%;min-height:0;display:flex;flex-direction:column;gap:12px;padding:8px 16px 14px;box-sizing:border-box;color:var(--glass-text);background:radial-gradient(ellipse at 78% 8%,#142d24 0%,transparent 50%),radial-gradient(ellipse at 5% 80%,#10221b 0%,transparent 48%),#080d0b;overflow:auto;overscroll-behavior:contain;font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif;scrollbar-width:none}
.ah-main-catalog *{box-sizing:border-box}.ah-main-catalog h2{font-size:clamp(21px,6vw,27px);font-weight:700;letter-spacing:-.5px;line-height:1.15;margin:0;overflow-wrap:anywhere}.ah-main-catalog p{margin:0;line-height:1.4}.ah-main-catalog .muted{color:var(--glass-muted);font-size:12px}.ah-main-catalog .warning{font-size:12px;color:#e6c6a0}.ah-main-catalog button,.ah-main-catalog input{font:inherit;min-height:44px;max-width:100%;padding:9px 13px;background:linear-gradient(145deg,rgba(190,239,213,.09),rgba(190,239,213,.025));color:var(--glass-text);border:1px solid var(--glass-edge);border-radius:16px;white-space:normal;overflow-wrap:anywhere;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}.ah-main-catalog button{cursor:pointer}.ah-main-catalog button:active{transform:scale(.985)}.ah-main-catalog button:focus-visible,.ah-main-catalog input:focus-visible{outline:2px solid #a1edc4;outline-offset:2px}.ah-main-catalog button:disabled{opacity:.38}.ah-main-catalog .primary{background:linear-gradient(135deg,#d9f7e5,#a1dabb);color:#10291d;font-weight:750;border-color:#dbf9e6;box-shadow:0 6px 18px #00000066,inset 0 1px 0 white}.ah-main-catalog .full{width:100%}.ah-main-catalog .catalog-head{display:flex;flex-direction:column;gap:4px;flex:none}.ah-main-catalog .levels{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:3px;gap:3px;border-radius:17px;background:#07110b80;border:1px solid var(--glass-edge);flex:none;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}.ah-main-catalog .levels button{min-width:0;min-height:44px;padding:4px;border:0;box-shadow:none;background:transparent;color:#a9bdb2;font-size:13px;font-weight:650;border-radius:13px}.ah-main-catalog .levels .active{background:linear-gradient(140deg,#ddf6e7,#a2d9b8);color:#10291d;box-shadow:0 2px 8px #0005}.ah-main-catalog .track{display:flex;flex:1 0 252px;min-height:252px;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;gap:12px;touch-action:pan-x;overscroll-behavior-x:contain}.ah-main-catalog .track::-webkit-scrollbar{display:none}.ah-main-catalog .topic-card{flex:0 0 100%;min-width:0;min-height:0;scroll-snap-align:start;display:flex;flex-direction:column;justify-content:space-between;gap:12px;padding:17px;border-radius:29px;border:1px solid #b4ecd23b;background:radial-gradient(ellipse at 75% 0%,var(--tint,#1c3b2a),transparent 67%),linear-gradient(145deg,#1c3027b3,#0a1510db);box-shadow:inset 0 1px 1px #ffffff19;backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);overflow:hidden}.ah-main-catalog .topic-art{flex:1;min-height:70px;display:flex;align-items:center;justify-content:center}.ah-main-catalog .emblem{display:grid;place-items:center;width:clamp(72px,13dvh,110px);aspect-ratio:1;border-radius:29%;background:linear-gradient(145deg,#d1ffe535,#b0dfbf0d);border:1px solid #c2f3d356;box-shadow:inset 0 1px 1px #ffffff55,0 18px 42px #00000088;color:#e9f8ef}.ah-main-catalog .emblem svg{width:51%;height:51%;stroke:currentColor;fill:none;stroke-width:1.45;stroke-linecap:round;stroke-linejoin:round}.ah-main-catalog .topic-copy{display:grid;gap:6px}.ah-main-catalog .topic-copy .muted{font-size:13px}.ah-main-catalog .topic-copy h2{font-size:clamp(19px,5.6vw,27px);line-height:1.2}.ah-main-catalog .topic-meta{font-size:12px;color:#b3c9bc}.ah-main-catalog .topic-card .primary{min-height:50px;width:100%;border-radius:18px}.ah-main-catalog .catalog-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none}.ah-main-catalog .catalog-nav button{width:44px;height:44px;min-width:44px;padding:0;border-radius:50%;font-size:26px;line-height:1}.ah-main-catalog .catalog-nav .counter{display:grid;gap:2px;text-align:center}.ah-main-catalog .catalog-nav .counter strong{font-size:13px}.ah-main-catalog .catalog-nav .counter span{font-size:11px;color:var(--glass-muted)}.ah-main-catalog .catalog-card{background:linear-gradient(145deg,#1b2c23b3,#102018b3);border:1px solid var(--glass-edge);border-radius:24px;padding:16px;display:flex;flex-direction:column;gap:10px}.ah-main-catalog .catalog-row{display:flex;width:100%;align-items:center;text-align:left;gap:11px;min-height:57px;padding:8px 11px;border-radius:17px}.ah-main-catalog .catalog-row .num{width:34px;height:34px;flex:none;display:grid;place-items:center;border:1px solid #b6e7c72b;border-radius:12px;background:#a7e6c213;color:#c1f3d8;font-size:13px;font-weight:700}.ah-main-catalog .catalog-row strong{flex:1;font-size:13.5px;line-height:1.25;font-weight:650}.ah-main-catalog .catalog-row .chevron{font-size:24px;color:#a3c4b0;line-height:1}.ah-main-catalog .lesson-list{display:flex;flex-direction:column;gap:7px;min-height:0;overflow-y:auto;scrollbar-width:thin}.ah-main-catalog .back{align-self:flex-start;min-height:44px;font-size:13px}.ah-main-catalog input{width:100%;margin:8px 0}.ah-main-catalog .lesson-head{flex:none;display:grid;gap:5px;padding:3px 0}.ah-main-catalog .footer-note{color:#a4b9b0;font-size:11px;flex:none}.app-shell:has(.ah-main-catalog) .topbar{background:#0a1510d9;border-bottom:1px solid #b4e9cd17}.app-shell:has(.ah-main-catalog) .bottom-nav{background:#0c1711ed;border-color:#c2eed520;box-shadow:0 -10px 30px #00000055}.app-shell:has(.ah-main-catalog) .nav-btn.is-active .nav-icon-wrap{background:linear-gradient(135deg,#b3e6c630,#80cfaa15);border-color:#b3e6c655;box-shadow:inset 0 1px 0 #fff2}.app-shell:has(.ah-main-catalog) .nav-btn.is-active .nav-label{color:#c1f3d8}.app-shell:has(.ah-main-catalog) .nav-btn.is-active svg{color:#c1f3d8;stroke:#c1f3d8}
@media(max-height:700px){.ah-main-catalog{gap:8px;padding:6px 12px 8px}.ah-main-catalog .track{flex-basis:228px;min-height:228px}.ah-main-catalog .topic-card{gap:7px;padding:13px}.ah-main-catalog .topic-art{min-height:50px}.ah-main-catalog .emblem{width:68px}.ah-main-catalog .topic-card .primary{min-height:44px}.ah-main-catalog .catalog-row{min-height:48px;padding:6px 9px}.ah-main-catalog .lesson-list{gap:5px}}@media(prefers-reduced-motion:reduce){.ah-main-catalog button:active{transform:none}}

.ah-main-catalog .lesson-head{gap:8px}.ah-main-catalog .lesson-head .back{margin-bottom:3px;justify-self:start}.ah-main-catalog .lesson-track{flex:1 0 250px}.ah-main-catalog .lesson-card{background:radial-gradient(ellipse at 65% 18%,#244b34a8,transparent 64%),linear-gradient(145deg,#14271dd9,#09110ddf);border-color:#9ee2bb35;padding:20px;gap:14px}.ah-main-catalog .lesson-art{flex:1;min-height:65px;position:relative;display:grid;place-items:center;isolation:isolate}.ah-main-catalog .lesson-art .emblem{z-index:1;width:clamp(66px,12dvh,100px);border-radius:50%;background:radial-gradient(circle at 32% 20%,#a3ecc533,#163b2690);box-shadow:inset 0 1px 1px #c8ffda38,0 10px 36px #0009}.ah-main-catalog .orbital{position:absolute;width:min(78%,200px);aspect-ratio:1;display:grid;place-items:center;pointer-events:none}.ah-main-catalog .orbital span{position:absolute;width:100%;height:55%;border:1px solid #85d9a64d;border-radius:50%;box-shadow:0 0 16px #66d79513,inset 0 0 18px #66d7950a;transform:rotate(-29deg)}.ah-main-catalog .orbital span:nth-child(2){transform:rotate(39deg);border-color:#8bd9b23d}.ah-main-catalog .orbital span:nth-child(3){transform:rotate(100deg);border-color:#b4f7c52e}.ah-main-catalog .eyebrow{color:#9bd7b3;letter-spacing:2px;font-size:11px;font-weight:650}.ah-main-catalog .lesson-card .topic-copy h2{font-size:clamp(21px,6vw,29px);font-weight:680;letter-spacing:-.6px}.ah-main-catalog .lesson-dots{display:flex;gap:2px;align-items:center;justify-content:center}.ah-main-catalog .lesson-dots button{position:relative;min-height:28px;height:28px;width:23px;min-width:23px;border:0;background:transparent;box-shadow:none;border-radius:0}.ah-main-catalog .lesson-dots button:after{content:'';position:absolute;width:6px;height:6px;border-radius:5px;background:#456453;left:50%;top:50%;transform:translate(-50%,-50%)}.ah-main-catalog .lesson-dots button.active:after{width:17px;background:#a6e5bf}.ah-main-catalog .track{position:relative}.ah-main-catalog .topic-card{border-radius:28px}.ah-main-catalog .primary{box-shadow:0 6px 18px #0006,inset 0 1px 0 #f2fff5}.app-shell:has(.ah-main-catalog) .nav-btn.is-active .nav-icon-wrap svg *{stroke:#c1f3d8!important}.app-shell:has(.ah-main-catalog) .menu-btn{background:#c0e9d013;border-color:#b5eac72e}.ah-main-catalog .footer-note{color:#9aafa1;text-align:center;font-size:10px}
@media(max-height:700px){.ah-main-catalog .lesson-card{padding:14px;gap:8px}.ah-main-catalog .lesson-track{flex-basis:228px}.ah-main-catalog .lesson-head{gap:4px}.ah-main-catalog .lesson-head .back{margin-bottom:0}.ah-main-catalog .orbital{width:116px}.ah-main-catalog .lesson-art .emblem{width:60px}}
`;document.head.append(s)}
export function renderMainStages(root){
 addStyles();const section=element('section','','ah-main-catalog');root.replaceChildren(section);
 const alive=()=>section.isConnected;
 let viewKind='levels';
 function alphabet(){/* Alphabet is part of the authenticated course catalog. */}
 function legacyLock(){if(!alive())return;section.replaceChildren(element('h2','AHOJ · Хичээлүүд'),element('p','Шинэ сургалтын сан · хувийн туршилт','muted'));alphabet();const card=element('div','','catalog-card');card.append(element('h2','Хичээл нээх'),element('p','Эзэмшигчийн түлхүүрийг нэг удаа оруулна. JSON файл сонгох шаардлагагүй.','muted'));const form=element('form');const input=element('input');input.type='password';input.autocomplete='current-password';input.placeholder='Нэвтрэх түлхүүр';input.setAttribute('aria-label','Нэвтрэх түлхүүр');input.required=true;const submit=element('button','Нээх','primary full');submit.type='submit';const status=element('p','','warning');status.setAttribute('role','status');form.append(input,submit,status);card.append(form);section.append(card);form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;status.textContent='Нээж байна…';try{const r=await fetch('/api/private-lessons/unlock',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:input.value})});if(!r.ok)throw Error(r.status===401?'Түлхүүр тохирохгүй байна.':'Серверийн сургалтын сан бэлэн биш.');input.value='';const data=await fetchPack();if(!data)throw Error('Нэвтрэх эрх баталгаажаагүй.');if(alive())showCatalog()}catch(err){status.textContent=err.message}finally{submit.disabled=false}})}
 function lock(){if(!alive())return;mountCourseAuth(section,async()=>{const data=await fetchPack();if(!data)throw Error('Нэвтрэх эрх баталгаажаагүй.');await ensureProgress();if(alive())showCatalog()},legacyLock).catch(fail)}
 function fail(err){if(!alive())return;section.replaceChildren(element('h2','Сургалтын сан'),element('p',err.message,'warning'));alphabet();section.append(button('Дахин шалгах',()=>renderMainStages(root),'primary full'))}
 function openLesson(l){if(!runner)runner=mountPrivateLesson(document.body,{showLaunch:false,progress:{get:progressFor,save:saveProgress}});runner.open(pack,l.id)}
 function showLessons(m,ls){
  if(!alive()||!ls.length)return;viewKind='lessons';section.classList.remove('ah-stage-focus');section.classList.add('ah-lesson-scene');section.dataset.scene='lesson-autumn';section.replaceChildren();
  const head=element('div','','lesson-head');const back=button('‹  Сэдвүүд',()=>showCatalog('topics'),'back');head.append(back,element('p',level+' · '+m.title_cs,'muted'),element('h2',m.title_mn));section.append(head);
  if(m.id==='A0-M01')head.append(button('Авиа · Сонсох сан',()=>window.AhojPhonetics?.open(),'back'));
  const track=element('div','','track lesson-track');track.setAttribute('aria-label','Хичээл сонгох');
  let i=Math.max(0,ls.findIndex(l=>l.id===lessonByModule.get(m.id)));
  for(const [j,l] of ls.entries()){
   const card=element('article','','topic-card lesson-card');
   const copy=element('div','','topic-copy');copy.append(element('p',`ХИЧЭЭЛ ${String(j+1).padStart(2,'0')}`,'eyebrow'),element('h2',l.objective_mn),element('p',l.alphabet?.length ? l.alphabet.map(a=>a.letter).join(' · ')+' · '+l.exercises.length+' дасгал' : '9 алхам · Сонсох, ойлгох, ярих','topic-meta'));
   const cta=button('Хичээл эхлэх',()=>{lessonByModule.set(m.id,l.id);openLesson(l)},'primary');cta.dataset.progressLesson=l.id;const saved=progressFor(l.id);if(saved)cta.textContent=saved.events.length<saved.total?'Үргэлжлүүлэх · '+saved.events.length+'/'+saved.total:'Дахин үзэх · '+saved.total+'/'+saved.total;card.append(copy,cta);track.append(card);
  }
  section.append(track);const nav=element('div','','catalog-nav');const prev=button('‹',()=>go(i-1));prev.setAttribute('aria-label','Өмнөх хичээл');const next=button('›',()=>go(i+1));next.setAttribute('aria-label','Дараагийн хичээл');const count=element('div','','counter');const n=element('strong');const dots=element('div','','lesson-dots');for(let j=0;j<ls.length&&ls.length<=8;j++){const d=button('',()=>go(j));d.setAttribute('aria-label',`${j+1}-р хичээл`);dots.append(d)}count.append(n,dots);nav.append(prev,count,next);section.append(nav,element('p','Ноорог сургалт · ярианы үнэлгээ баталгаажаагүй','footer-note'));
  function sync(j){i=j;lessonByModule.set(m.id,ls[i].id);n.textContent=`${i+1} / ${ls.length} · Хичээл`;prev.disabled=i===0;next.disabled=i===ls.length-1;for(const [k,card] of [...track.children].entries()){card.setAttribute('aria-hidden',String(k!==i));card.querySelector('button').tabIndex=k===i?0:-1;if(dots.children[k]){dots.children[k].classList.toggle('active',k===i);dots.children[k].setAttribute('aria-current',String(k===i))}}}
  function go(j,behavior='smooth'){j=Math.max(0,Math.min(ls.length-1,j));track.scrollTo({left:track.children[j].offsetLeft-track.children[0].offsetLeft,behavior});sync(j)}
  track.addEventListener('scroll',()=>{const j=Math.max(0,Math.min(ls.length-1,Math.round(track.scrollLeft/(track.clientWidth+12))));if(j!==i)sync(j)},{passive:true});go(i,'instant');requestAnimationFrame(()=>{if(alive()&&track.isConnected)go(i,'instant')});section.scrollTop=0;
 }
 function symbol(m){const icons={letter:'<path d="M3 18 9 5l6 13M5 14h8m4-4c5-3 6 2 6 4v4m0-5c-5-2-8 4-4 5 2 1 4-1 4-3"/>',chat:'<path d="M20 11a8 8 0 0 1-8 8H5l1.5-4A8 8 0 1 1 20 11Z"/><path d="M8 10h8m-8 4h5"/>',number:'<path d="M9 3 6 21m12-18-3 18M4 9h17M3 15h17"/>',people:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-6a5 5 0 0 1 6 5v1"/>',home:'<path d="m3 11 9-8 9 8M5 10v11h14V10m-9 11v-7h4v7"/>',food:'<path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18m10-18c-3 3-4 7-4 10h4m0-10v18"/>',travel:'<rect x="4" y="3" width="16" height="16" rx="4"/><path d="M4 13h16M8 19l-2 2m10-2 2 2M8 7h8"/>',work:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M9 7V4h6v3M3 13h18m-11 0v2h4v-2"/>',health:'<path d="M12 21 4 13C-1 7 7 1 12 7c5-6 13 0 8 6Z"/><path d="M8 12h3l1-3 2 6 1-3h3"/>',nature:'<path d="M19 4C6 2 3 9 7 15c4 7 14 1 12-11Z"/><path d="m5 21 9-10"/>',book:'<path d="M12 6C8 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-5-1-9 2v15"/>',shape:'<rect x="3" y="3" width="8" height="8" rx="2"/><circle cx="17" cy="7" r="4"/><path d="m3 21 5-8 5 8Zm13-7h5v7h-5z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',shop:'<path d="M4 8h16l1 13H3L4 8Zm4 0V6a4 4 0 0 1 8 0v2"/>',document:'<path d="M5 3h9l5 5v13H5zM14 3v5h5M8 12h8m-8 4h6"/>',culture:'<path d="M4 17h16M3 9l9-6 9 6H3Zm3 2v6m6-6v6m6-6v6M3 21h18"/>'};const t=m.title_cs.toLowerCase();const kind=/abeceda/.test(t)?'letter':/pozdrav|kontakt|komunikac|diskus|seznam/.test(t)?'chat':/čísla/.test(t)?'number':/rodin|vztah|lidé|osobní/.test(t)?'people':/bydlení|dům/.test(t)?'home':/jídlo|stravov/.test(t)?'food':/cestov|doprav/.test(t)?'travel':/práce|profes/.test(t)?'work':/zdrav|tělo|pojišt|kriz/.test(t)?'health':/přírod|počas|země|zvíř/.test(t)?'nature':/škol|vzděl|četb|češtin/.test(t)?'book':/barvy/.test(t)?'shape':/čas|režim/.test(t)?'clock':/naku|obchod|obleč|finance/.test(t)?'shop':/úřad|úřední|životopis/.test(t)?'document':'culture';const art=element('div','','emblem');art.setAttribute('aria-hidden','true');art.innerHTML='<svg viewBox="0 0 24 24">'+icons[kind]+'</svg>';return art}

 let disposeStageWatch=null;
 function showCatalog(kind='levels',initialLevel=null){
  if(!alive())return;
  disposeStageWatch?.();
  section.replaceChildren();
  section.classList.remove('ah-lesson-scene');section.classList.add('ah-stage-focus');
  viewKind=kind;
  const isLevel=kind==='levels';
  const groups=levels.map((l,j)=>({id:l,level:l,title_mn:['Суурь бэлтгэл','Анхан шат','Өдөр тутмын харилцаа','Бие даан харилцах','Ахисан түвшин'][j],title_cs:l+' · '+['Суурь','Анхан','Дунд шатны суурь','Дунд шат','Ахисан дунд шат'][j]})).filter(g=>pack.modules.some(m=>m.level===g.level));
  const modules=isLevel?groups:pack.modules.filter(m=>m.level===level);
  const itemLessons=m=>isLevel?lessonsForLevel(m.level):lessonsFor(m);
  if(!modules.length){section.append(element('p','Сэдэв олдсонгүй.','warning'));return;}
  let i=modules.findIndex(m=>m.id===(isLevel?(initialLevel||learningLevel()):moduleId));
  if(i<0){
   i=modules.findIndex(m=>{const ls=itemLessons(m);const summary=stageOverview(ls,progressFor,progressPhase());return summary.finished!==ls.length;});
   if(i<0)i=modules.length-1;
  }
  const head=element('header','','stage-focus-head');
  if(!isLevel)head.append(button('‹ Түвшнүүд',()=>showCatalog('levels',level),'stage-back'));
  head.append(element('h1',isLevel?'Үе давах':'Сэдэв сонгох'),element('p',isLevel?'Чех хэлийг шат дараатай сур.':level+' · Сургалтын сэдвүүд','stage-subtitle'));
  const open=element('div','','stage-open-space');
  open.setAttribute('aria-hidden','true');
  const nav=element('div','','stage-focus-nav');
  const prev=button('‹',()=>move(-1));prev.setAttribute('aria-label',isLevel?'Өмнөх түвшин':'Өмнөх сэдэв');
  const next=button('›',()=>move(1));next.setAttribute('aria-label',isLevel?'Дараагийн түвшин':'Дараагийн сэдэв');
  const counter=element('span','','stage-counter');counter.setAttribute('aria-live','polite');
  nav.append(prev,counter,next);
  const card=element('article','','stage-focus-card');
  const eyebrow=element('p','','stage-number'),title=element('h2'),subtitle=element('p','','stage-subtitle');
  const meter=element('div','','stage-meter'),pct=element('strong','—'),bar=element('div','','stage-meter-track'),fill=element('span'),completed=element('span','','stage-completed');
  bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Бүртгэгдсэн дасгалын явц');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.append(fill);
  meter.append(pct,bar,completed);
  const startBtn=button(isLevel?'Сэдвүүдийг харах':'Хичээлүүдийг харах',()=>{const m=modules[i];if(isLevel){if(level!==m.level)moduleId=null;level=m.level;showCatalog('topics');}else showLessons(m,itemLessons(m));},'primary stage-start');
  const audioState=element('p','','stage-status');audioState.hidden=true;audioState.setAttribute('role','status');
  const progressStatus=element('p','','stage-status');progressStatus.hidden=true;progressStatus.setAttribute('role','status');
  card.append(eyebrow,title,subtitle,meter,startBtn,audioState,progressStatus);
  section.append(head,open,nav,card);
  function updateProgress(){
   if(!alive())return;
   const m=modules[i],ls=itemLessons(m),summary=stageOverview(ls,progressFor,progressPhase());
   pct.textContent=summary.percent===null?'—':summary.percent+'%';
   if(isLevel){const topics=pack.modules.filter(t=>t.level===m.level);const known=summary.finished!==null;const finished=known?topics.filter(t=>{const items=lessonsFor(t);return items.length>0&&stageOverview(items,progressFor,progressPhase()).finished===items.length;}).length:null;completed.textContent=(finished===null?'—':finished)+' / '+topics.length+' сэдэв';}
   else completed.textContent=(summary.finished===null?'—':summary.finished)+' / '+ls.length+(m.id==='A0-M01'?' багц':' хичээл');
   fill.style.width=(summary.percent??0)+'%';
   if(summary.percent===null){bar.removeAttribute('aria-valuenow');bar.setAttribute('aria-valuetext','Ахиц уншигдаагүй');}
   else{bar.setAttribute('aria-valuenow',String(summary.percent));bar.removeAttribute('aria-valuetext');}
   const phase=progressPhase();
   progressStatus.hidden=!['unavailable','local-error'].includes(phase);
   progressStatus.textContent=phase==='local-error'?'Төхөөрөмжийн хадгалалт дүүрсэн':phase==='unavailable'?'Ахицын мэдээлэл түр боломжгүй':'';
   for(const b of section.querySelectorAll('[data-progress-lesson]')){
    const p=progressFor(b.dataset.progressLesson);
    if(p)b.textContent=p.events.length<p.total?'Үргэлжлүүлэх · '+p.events.length+'/'+p.total:'Дахин үзэх · '+p.total+'/'+p.total;
   }
  }
  function paint(){
   const m=modules[i];if(!isLevel){moduleId=m.id;level=m.level;}
   section.dataset.scene=isLevel?'railway':'castle';
   counter.textContent=(i+1)+' / '+modules.length;
   eyebrow.textContent=(i+1)+(isLevel?'-р үе':'-р сэдэв');
   title.textContent=m.title_mn;subtitle.textContent=m.title_cs;
   prev.disabled=i===0;next.disabled=i===modules.length-1;
   startBtn.disabled=itemLessons(m).length===0;
   updateProgress();
  }
  function move(delta){const target=Math.max(0,Math.min(modules.length-1,i+delta));if(target!==i){i=target;paint();}}
  let touch=null;
  const onStart=e=>{if(!section.classList.contains('ah-stage-focus')||e.touches.length!==1||e.target.closest('button')){touch=null;return;}const t=e.touches[0];touch={x:t.clientX,y:t.clientY};};
  const onEnd=e=>{if(!touch||!section.classList.contains('ah-stage-focus')){touch=null;return;}const t=e.changedTouches[0];const delta=stageSwipe(t.clientX-touch.x,t.clientY-touch.y);touch=null;if(delta)move(delta);};
  const onCancel=()=>{touch=null;};
  const onKey=e=>{if(!section.classList.contains('ah-stage-focus')||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}};
  section.addEventListener('touchstart',onStart,{passive:true});section.addEventListener('touchend',onEnd,{passive:true});section.addEventListener('touchcancel',onCancel,{passive:true});section.addEventListener('keydown',onKey);
  paint();
  progressOff?.();const stopProgress=watchProgress(updateProgress);progressOff=stopProgress;
  const stopAudio=watchCourseAudio(s=>{
   audioState.hidden=!['downloading','verifying','error'].includes(s.phase);
   audioState.textContent=s.phase==='downloading'?'Аудио татаж байна · '+(s.total?Math.floor(s.done/s.total*100):0)+'%':s.phase==='verifying'?'Аудио шалгаж байна':s.phase==='error'?'Аудио таталт амжилтгүй · хичээлээс дахин оролдоно уу.':'';
  });
  const observer=new MutationObserver(()=>{if(!alive())disposeStageWatch?.();});observer.observe(root,{childList:true});
  disposeStageWatch=()=>{observer.disconnect();stopProgress();stopAudio();if(progressOff===stopProgress)progressOff=null;section.removeEventListener('touchstart',onStart);section.removeEventListener('touchend',onEnd);section.removeEventListener('touchcancel',onCancel);section.removeEventListener('keydown',onKey);disposeStageWatch=null;};
  section.scrollTop=0;
 }

 // Keep the same forest layout during genuine first-load; cached navigation renders immediately.
 function startAudio(){setTimeout(()=>{if(alive())void fetchPack(true).catch(()=>{});},0);}
 if(pack){showCatalog();void ensureProgress();startAudio();return;}
 section.classList.add('ah-stage-focus');section.dataset.scene='railway';
 const loadingHead=element('header','','stage-focus-head');loadingHead.append(element('h1','Үе давах'),element('p','Чех хэлийг шат дараатай сур.','stage-subtitle'));
 const loadingCard=element('article','','stage-focus-card');const loading=element('p','Сургалтын мэдээлэл бэлтгэж байна…','stage-status');loading.setAttribute('role','status');loadingCard.append(loading);
 section.append(loadingHead,element('div','','stage-open-space'),loadingCard);
 fetchPack(false).then(d=>{if(!alive())return;if(d){showCatalog();void ensureProgress();startAudio()}else{section.classList.remove('ah-stage-focus');lock()}}).catch(err=>{section.classList.remove('ah-stage-focus');fail(err);});
}

/** Existing private course vocabulary only; no generated translations or invented counts. */
export function courseDictionary(data){
 const entries=new Map();
 function add(cs,mn,kind){
  if(typeof cs!=='string'||typeof mn!=='string'||!cs.trim()||!mn.trim())return;
  cs=cs.trim();mn=mn.trim();const key=JSON.stringify([cs.normalize('NFC'),mn.normalize('NFC')]);
  if(!entries.has(key))entries.set(key,{cs,mn,kind});
 }
 for(const l of data?.lessons??[]){
  if(l.alphabet?.length)continue;
  for(const e of l.exercises??[]){
   add(e.term_cs,e.term_mn,'Үг, хэллэг');
   add(e.cs,e.mn,'Хэллэг, өгүүлбэр');
  }
 }
 return [...entries.values()].sort((a,b)=>a.cs.localeCompare(b.cs,'cs'));
}
export function renderDictionary(root){
 addStyles();const section=element('section','','ah-main-catalog');root.replaceChildren(section);
 const alive=()=>section.isConnected;
 const head=element('div','','catalog-head');head.append(element('h2','Толь'),element('p','Одоо байгаа хичээлийн үг, хэллэг','muted'));section.append(head);
 const status=element('p','Сургалтын санг уншиж байна…','muted');status.setAttribute('role','status');section.append(status);
 async function load(){
  try{
   const data=await fetchPack(false);if(!alive())return;
   if(!data){status.textContent='Эхлээд сургалтын бүртгэлээр нэвтэрнэ үү.';return;}
   const entries=courseDictionary(data),search=element('input');search.type='search';search.placeholder='Чех, монгол үг хайх';search.setAttribute('aria-label','Толь хайх');search.autocomplete='off';
   const list=element('div','','lesson-list');let limit=60;
   function fold(t){return t.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();}
   function paint(){
    const q=fold(search.value.trim()),found=entries.filter(e=>fold(e.cs).includes(q)||fold(e.mn).includes(q));
    status.textContent=found.length+' / '+entries.length+' үг, хэллэг · Орчуулгыг дарж харна';
    list.replaceChildren();
    for(const e of found.slice(0,limit)){
     const card=button('',()=>{meaning.hidden=!meaning.hidden;card.setAttribute('aria-expanded',String(!meaning.hidden));},'catalog-card full');
     card.style.textAlign='left';card.setAttribute('aria-expanded','false');
     const term=element('strong',e.cs),kind=element('span',e.kind,'muted'),meaning=element('span',e.mn);
     term.lang='cs';meaning.lang='mn';meaning.hidden=true;card.append(term,kind,meaning);list.append(card);
    }
    if(found.length>limit)list.append(button('Цааш харах',()=>{limit+=60;paint()},'full'));
    if(!found.length)list.append(element('p','Тохирох үг олдсонгүй.','muted'));
   }
   search.addEventListener('input',()=>{limit=60;paint()});section.insertBefore(search,status);section.append(list);paint();
  }catch{if(alive()){status.textContent='Сургалтын санг уншиж чадсангүй.';section.append(button('Дахин оролдох',()=>renderDictionary(root),'primary full'));}}
 }
 void load();
}

window.AhojMainLessonCatalog={render:renderMainStages,renderCards:renderLessonCards,renderDictionary,auditNine:()=>pack?auditNineStepLessons(pack):null,homeSnapshot,loadHomeSummary,watchProgress};window.__refreshLessonCards?.();window.__refreshDictionary?.();window.__refreshStages?.();window.__refreshHomeProgress?.();
