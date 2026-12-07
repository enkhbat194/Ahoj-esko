import {reviewEvent,mergeReviewProgress} from './progress-review.mjs';
// Account-specific local queue, reconciled with authenticated server snapshots.
let uid=null,lessons=Object.create(null),pending=Object.create(null),running=null,epoch=0,phase='idle',listeners=new Set();
const choose=mergeReviewProgress;
const key=u=>'ahoj-course-progress-v1:'+encodeURIComponent(u);
function notify(){for(const fn of listeners)try{fn(phase)}catch{}}
function persist(){if(!uid)return false;try{localStorage.setItem(key(uid),JSON.stringify({lessons,pending}));return true}catch{phase='local-error';notify();return false}}
function readLocal(u){try{const v=JSON.parse(localStorage.getItem(key(u))||'{}');return {lessons:v.lessons||{},pending:v.pending||{}}}catch{return {lessons:{},pending:{}}}}
export function progressFor(id){return lessons[id]||null}
export function progressPhase(){return phase}
export function hasPendingProgress(){return Object.keys(pending).length>0}
export function progressSessionReady(){return !!uid&&phase!=='loading'&&phase!=='local-error'}
export function watchProgress(fn){listeners.add(fn);fn(phase);return()=>listeners.delete(fn)}
function merge(id,r){if(r&&Array.isArray(r.events)&&Number.isInteger(r.total))lessons[id]=choose(lessons[id],r)}
export async function initProgress(){
 const gen=++epoch;uid=null;lessons=Object.create(null);pending=Object.create(null);running=null;phase='loading';notify();
 try{
  const r=await fetch('/api/private-lessons/progress',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)}),data=await r.json();
  if(gen!==epoch)return;
  if(typeof data.uid!=='string'||!data.uid){phase='unavailable';notify();return}
  uid=data.uid;const local=readLocal(uid);
  for(const [id,v] of Object.entries(local.lessons))merge(id,v);
  for(const [id,v] of Object.entries(local.pending)){merge(id,v);pending[id]=v}
  for(const [id,v] of Object.entries(data.lessons||{}))merge(id,v);
  phase=r.ok?'saved':'local';persist();notify();if(r.ok)void flushProgress();
 }catch{if(gen===epoch){phase='unavailable';notify()}}
}
export function saveProgress(id,events,total){
 if(!uid||!events.length)return false;
 const record={events:events.map(reviewEvent),total};
 const old=lessons[id],best=choose(old,record);if(old===best)return phase!=='local-error'||persist();
 const previous=pending[id];
 lessons[id]=best;pending[id]=choose(pending[id],best);phase='local';
 if(!persist()){if(old)lessons[id]=old;else delete lessons[id];if(previous)pending[id]=previous;else delete pending[id];phase='local-error';notify();return false;}
 notify();void flushProgress();return true;
}
export function flushProgress(){
 if(!uid)return Promise.resolve(false);
 if(running)return running;
 const account=uid,gen=epoch;
 const task=(async()=>{
  let hadError=false;
  for(const id of Object.keys(pending)){
   if(gen!==epoch||account!==uid)return;
   const item=pending[id];
   try{
    const r=await fetch('/api/private-lessons/progress',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid:account,id,events:item.events}),signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('sync '+r.status);
    const data=await r.json();if(gen!==epoch||account!==uid)return;
    if(data.uid!==account||data.id!==id)throw Error('account mismatch');
    merge(id,data.lesson);
    if(pending[id]===item)delete pending[id];
    persist();
   }catch{hadError=true;break}
  }
  if(gen!==epoch)return;
  phase=hadError||Object.keys(pending).length?'local':'saved';const durable=persist();notify();
  return !hadError&&durable;
 })();
 running=task;void task.then(ok=>{if(gen!==epoch)return;running=null;if(ok===true&&Object.keys(pending).length)void flushProgress();else if(ok===false&&phase==='local'&&Object.keys(pending).length){/* Retry on next save/online; do not busy-loop on failure. */}},()=>{if(gen===epoch)running=null});return task;
}
export function clearProgressSession(){epoch++;uid=null;lessons=Object.create(null);pending=Object.create(null);running=null;phase='idle';notify()}
if(typeof window!=='undefined'){window.addEventListener('online',()=>void flushProgress());document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void flushProgress()})}
