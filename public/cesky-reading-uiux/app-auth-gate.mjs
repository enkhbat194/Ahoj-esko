import {mountCourseAuth,logoutCourse} from './course-auth.mjs?v=sage1';
import {flushProgress,clearProgressSession,progressPhase} from './course-progress.mjs?v=forest17';
const gate=document.getElementById('ahoj-auth-gate');
let authorized=false,checking=false,leaving=false;
async function sessionStatus(){
 const r=await fetch('/api/private-lessons/auth/status',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(r.status===401)return false;
 if(!r.ok)throw Error('AUTH_STATUS_UNAVAILABLE');
 return (await r.json()).ok===true;
}
function retry(message){
 gate.replaceChildren();
 const p=document.createElement('p');p.textContent=message;p.setAttribute('role','status');
 const b=document.createElement('button');b.textContent='Дахин шалгах';b.className='primary';b.onclick=boot;
 gate.append(p,b);
}
function activate(){
 if(authorized)return;
 authorized=true;
 gate.remove();
 document.documentElement.setAttribute('data-ahoj-authenticated','');
 window.dispatchEvent(new Event('ahoj-authenticated'));
}
async function boot(){
 if(checking||authorized)return;checking=true;
 try{
  if(await sessionStatus()){activate();return}
  await mountCourseAuth(gate,async()=>{if(!await sessionStatus())throw Error('AUTH_STATUS_UNAVAILABLE');activate()},()=>retry('Нэвтрэх тохиргоо бэлэн биш байна.'));
 }catch{if(!authorized)retry('Сервертэй холбогдож чадсангүй. Интернэтээ шалгана уу.')}
 finally{checking=false}
}
async function recheck(){
 if(!authorized||checking||leaving||document.visibilityState!=='visible')return;
 checking=true;
 try{if(!await sessionStatus()){document.documentElement.removeAttribute('data-ahoj-authenticated');clearProgressSession();location.reload()}}catch{/* Existing active view can continue during a temporary network outage; server APIs remain protected. */}
 finally{checking=false}
}
window.__ahojLogout=async()=>{
 if(leaving)return;leaving=true;
 try{await Promise.race([Promise.resolve(flushProgress()),new Promise(r=>setTimeout(r,2000))]);if(progressPhase()==='local-error')throw Error('LOCAL_STORAGE');await logoutCourse();clearProgressSession()}
 catch{leaving=false;alert('Гарахад алдаа гарлаа. Дахин оролдоно уу.')}
};
document.addEventListener('visibilitychange',recheck);
window.addEventListener('pageshow',recheck);
setInterval(recheck,60000);
void boot();
