// Authenticated lesson dictionary: only existing Czech/Mongolian pairs.
import {saveLessonCards} from './lesson-cards.mjs?v=forest13';
import {loadCourseAudio,ensureCourseAudio,findCourseAudio,courseReferenceIds} from './lesson-audio-store.mjs?v=3';
const clean=s=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' '):'';
const lower=s=>clean(s).toLocaleLowerCase('cs-CZ');
const folded=s=>lower(s).normalize('NFD').replace(/\p{M}/gu,'');
const levelList=['A0','A1','A2','B1','B2'];
export function dictionaryEntries(pack){
 const map=new Map();
 function add(cs,mn,kind,lesson,ids,example){
  cs=clean(cs);mn=clean(mn);if(!cs||!mn)return;
  const key=kind+'\0'+lower(cs);
  if(!map.has(key))map.set(key,{key,cs,kind,senses:new Map(),levels:new Set(),ids:new Set()});
  const e=map.get(key),level=lesson.id?.split('-')[0];
  if(levelList.includes(level))e.levels.add(level);
  for(const id of ids??[])if(typeof id==='string')e.ids.add(id);
  const mk=lower(mn);
  if(!e.senses.has(mk))e.senses.set(mk,{mn,examples:new Map()});
  if(example?.cs&&example?.mn&&lower(example.cs)!==lower(cs)){
   const x={cs:clean(example.cs),mn:clean(example.mn)};
   e.senses.get(mk).examples.set(JSON.stringify([x.cs,x.mn]),x);
  }
 }
 for(const l of pack?.lessons??[]){
  if(l.alphabet?.length)continue;
  for(const x of l.exercises??[]){
   add(x.term_cs,x.term_mn,'term',l,x.word_audio_id?[x.word_audio_id]:[],{cs:x.cs,mn:x.mn});
   add(x.cs,x.mn,'phrase',l,x.audio_ids);
  }
 }
 return [...map.values()].map(e=>({...e,levels:levelList.filter(l=>e.levels.has(l)),ids:[...e.ids],senses:[...e.senses.values()].map(s=>({...s,examples:[...s.examples.values()]}))})).sort((a,b)=>a.cs.localeCompare(b.cs,'cs'));
}
export function searchDictionary(entries,query,kind='all',level='all'){
 const q=lower(query),qf=folded(query);
 function rank(e){
  const cs=lower(e.cs),ms=e.senses.map(s=>lower(s.mn)),cf=folded(e.cs);
  if(!q)return 0;
  if(cs===q)return 0;
  if(ms.includes(q))return 1;
  if(cf===qf)return 2;
  if(cs.startsWith(q)||ms.some(m=>m.startsWith(q)))return 3;
  if(cf.startsWith(qf))return 4;
  if(cs.includes(q)||ms.some(m=>m.includes(q))||cf.includes(qf))return 5;
  return 99;
 }
 return entries.filter(e=>(kind==='all'||e.kind===kind)&&(level==='all'||e.levels.includes(level))).map(e=>({e,r:rank(e)})).filter(x=>x.r<99).sort((a,b)=>a.r-b.r||a.e.cs.localeCompare(b.e.cs,'cs')).map(x=>x.e);
}
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
const btn=(label,fn,cls='')=>{const n=el('button',label,cls);n.type='button';n.onclick=fn;return n};
function styles(){
 if(document.getElementById('ahoj-dictionary-style'))return;
 const s=el('style');s.id='ahoj-dictionary-style';s.textContent=
 '.ah-main-catalog.ah-dictionary{gap:10px;overflow:hidden;min-height:0}.ah-dictionary .dict-controls{display:grid;gap:9px;flex:none}.ah-dictionary .dict-controls input{margin:0}.ah-dictionary .dict-filters{display:flex;gap:7px;align-items:center;min-width:0}.ah-dictionary .dict-filters button{min-height:38px;font-size:12px;padding:6px 10px;flex:1;min-width:0}.ah-dictionary .dict-filters button[aria-pressed=true]{background:#c1f3d8;color:#10291d;font-weight:700}.ah-dictionary .dict-level{min-height:38px;max-width:86px;border:1px solid #b6edcd35;border-radius:12px;background:#173126;color:#edf6ef;padding:5px;font:inherit;font-size:13px}.ah-dictionary .dict-list{flex:1 1 0;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:9px;padding-bottom:14px;overscroll-behavior:contain}.ah-dictionary .dict-entry{flex:0 0 auto;display:block;min-height:0;height:auto;overflow:visible;border:1px solid #b6edcd35;border-radius:17px;background:#b6edcd0b;padding:0;min-width:0}.ah-dictionary .dict-entry .dict-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;height:auto;min-height:66px;padding:12px 14px;text-align:left;background:transparent;border:0;border-radius:16px;box-shadow:none;white-space:normal}.ah-dictionary .dict-title{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}.ah-dictionary .dict-title strong{font-size:19px;line-height:1.35;overflow-wrap:anywhere}.ah-dictionary .dict-meta{font-size:12px;color:#a4b9b0;line-height:1.4}.ah-dictionary .dict-arrow{color:#bce9cf;flex:none;font-size:21px}.ah-dictionary .dict-detail{display:flex;flex-direction:column;gap:12px;padding:0 14px 14px;min-width:0;height:auto;overflow:visible}.ah-dictionary [hidden]{display:none!important}.ah-dictionary .dict-sense{display:grid;gap:6px;border-top:1px solid #b6edcd26;padding-top:12px}.ah-dictionary .dict-meaning{color:#c1f3d8;font-size:17px;font-weight:650;line-height:1.45;overflow-wrap:anywhere}.ah-dictionary .dict-example{border-left:2px solid #b6edcd45;padding-left:10px;display:grid;gap:4px;overflow-wrap:anywhere}.ah-dictionary .dict-example p{font-size:14px;line-height:1.45}.ah-dictionary .dict-action{align-self:flex-start;min-height:44px;font-size:13px}.ah-dictionary audio{max-width:100%;width:100%;height:40px}.ah-dictionary .dict-count{flex:none;line-height:1.4}.ah-dictionary .dict-list>button{flex:none}';
 document.head.append(s);
}
export function renderDictionaryView(root,{loadPack,baseStyles}){
 baseStyles?.();styles();const section=el('section','','ah-main-catalog ah-dictionary');root.replaceChildren(section);
 const alive=()=>section.isConnected;
 const controls=el('div','','dict-controls'),head=el('div','','catalog-head');
 head.append(el('h2','Толь'),el('p','Чех — Монгол · Хичээлийн үгийн сан','muted'));controls.append(head);
 const status=el('p','Сургалтын санг уншиж байна…','muted dict-count');status.setAttribute('role','status');section.append(controls,status);
 let media=null,mediaUrl=null,playGen=0;
 function stop(){playGen++;if(media){media.pause();media.removeAttribute('src');media.load();media=null}if(mediaUrl){URL.revokeObjectURL(mediaUrl);mediaUrl=null}}
 const observer=new MutationObserver(()=>{if(!alive()){stop();observer.disconnect()}});observer.observe(root,{childList:true});
 async function load(){
  try{
   const data=await loadPack();if(!alive())return;
   if(!data){status.textContent='Эхлээд сургалтын бүртгэлээр нэвтэрнэ үү.';return;}
   const entries=dictionaryEntries(data),queue=new Map((data.audio_queue??[]).map(a=>[a.id,a]));
   const search=el('input');search.type='search';search.placeholder='Чех, монгол үг хайх';search.setAttribute('aria-label','Толь хайх');search.autocomplete='off';
   const filters=el('div','','dict-filters'),level=el('select','','dict-level');level.setAttribute('aria-label','Түвшин');
   for(const value of ['all',...levelList]){const o=el('option',value==='all'?'Бүх үе':value);o.value=value;level.append(o)}
   let kind='term',limit=40,opened=null;
   const kinds=[['term','Үг'],['phrase','Өгүүлбэр'],['all','Бүгд']];
   for(const [v,label] of kinds){const b=btn(label,()=>{kind=v;limit=40;for(const child of filters.querySelectorAll('button'))child.setAttribute('aria-pressed',String(child.dataset.kind===kind));paint()});b.dataset.kind=v;b.setAttribute('aria-pressed',String(v===kind));filters.append(b)}filters.append(level);
   controls.append(search,filters);const list=el('div','','dict-list');section.append(list);
   function paint(){
    stop();opened=null;
    const found=searchDictionary(entries,search.value,kind,level.value);
    status.textContent=found.length+' илэрц · '+entries.length+' ялгаатай үг, хэллэг';
    list.replaceChildren();list.scrollTop=0;
    for(const e of found.slice(0,limit)){
     const article=el('article','','dict-entry'),detail=el('div','','dict-detail');detail.hidden=true;
     const toggle=btn('',()=>{
      const show=detail.hidden;if(opened&&opened!==detail){opened.hidden=true;opened.previousElementSibling.setAttribute('aria-expanded','false');opened.previousElementSibling.querySelector('.dict-arrow').textContent='›';}
      stop();detail.hidden=!show;toggle.setAttribute('aria-expanded',String(show));arrow.textContent=show?'⌄':'›';opened=show?detail:null;
     },'dict-toggle');
     toggle.setAttribute('aria-expanded','false');const title=el('span','','dict-title'),word=el('strong',e.cs),arrow=el('span','›','dict-arrow');word.lang='cs';arrow.setAttribute('aria-hidden','true');
     title.append(word,el('span',[e.kind==='term'?'Үг, хэллэг':'Өгүүлбэр',e.levels.join(' · '),e.senses.length+' утга'].filter(Boolean).join(' · '),'dict-meta'));toggle.append(title,arrow);
     const ids=courseReferenceIds(queue,e.ids,e.cs);
     if(ids.some(id=>queue.get(id)?.text_cs===e.cs&&queue.get(id)?.kind!=='phoneme_manual')){
      const info=el('p','','muted');info.setAttribute('role','status');
      const sound=btn('Сонсох',async()=>{
       stop();const gen=playGen;sound.disabled=true;info.textContent='Аудиог шалгаж байна…';
       try{let pack=await loadCourseAudio().catch(()=>null);if(!pack)pack=await ensureCourseAudio(queue);if(gen!==playGen||!alive()||detail.hidden)return;const hit=findCourseAudio(pack,queue,ids,e.cs);if(!hit){info.textContent='Энэ үгийн бэлэн аудио байхгүй.';return;}mediaUrl=URL.createObjectURL(hit.blob);media=el('audio');media.controls=true;media.src=mediaUrl;audioHost.replaceChildren(media);info.textContent='';await media.play().catch(()=>{if(gen===playGen)info.textContent='Тоглуулах товчийг дарна уу.'});}
       catch{if(gen===playGen&&alive())info.textContent='Аудио одоогоор боломжгүй.';}finally{sound.disabled=false;}
      },'dict-action');const audioHost=el('div');detail.append(sound,info,audioHost);
     }
     for(const [i,s] of e.senses.entries()){
      const sense=el('div','','dict-sense'),meaning=el('p',(e.senses.length>1?(i+1)+'. ':'')+s.mn,'dict-meaning');meaning.lang='mn';sense.append(meaning);
      for(const x of s.examples.slice(0,3)){const example=el('div','','dict-example'),cs=el('p',x.cs),mn=el('p',x.mn,'muted');cs.lang='cs';mn.lang='mn';example.append(cs,mn);sense.append(example);}
      const save=btn('Карт +',async()=>{save.disabled=true;try{const n=await saveLessonCards([{cs:e.cs,mn:s.mn}]);if(alive())save.textContent=n?'Хадгаллаа':'Хадгалсан';}catch{if(alive()){save.textContent='Дахин оролдох';save.disabled=false;}}},'dict-action');sense.append(save);detail.append(sense);
     }
     article.append(toggle,detail);list.append(article);
    }
    if(found.length>limit)list.append(btn('Цааш харах',()=>{const y=list.scrollTop;limit+=40;paint();list.scrollTop=y},'full'));
    if(!found.length)list.append(el('p','Тохирох үг олдсонгүй. Шүүлтүүрээ өөрчилнө үү.','muted'));
   }
   search.addEventListener('input',()=>{limit=40;paint()});level.addEventListener('change',()=>{limit=40;paint()});paint();
  }catch{if(alive()){status.textContent='Сургалтын санг уншиж чадсангүй.';section.append(btn('Дахин оролдох',()=>renderDictionaryView(root,{loadPack,baseStyles}),'primary full'));}}
 }
 void load();
}
