// Firebase user authentication, loaded only on the course entry screen.
const SDK='https://www.gstatic.com/firebasejs/11.10.0/';
let configPromise, authPromise;
function config(){return configPromise??=(async()=>{const r=await fetch('/api/private-lessons/auth/config',{cache:'no-store',credentials:'same-origin'});if(r.status===404)return null;if(!r.ok)throw Error('Нэвтрэх тохиргоо уншиж чадсангүй.');return (await r.json()).firebase})().catch(e=>{configPromise=null;throw e})}
async function client(){const cfg=await config();if(!cfg)return null;return authPromise??=(async()=>{const [app,api]=await Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-auth.js')]);const auth=api.getAuth(app.getApps().find(x=>x.name==='ahoj-course')||app.initializeApp(cfg,'ahoj-course'));await auth.authStateReady();return {api,auth}})().catch(e=>{authPromise=null;throw e})}
async function request(path,body={}){const r=await fetch('/api/private-lessons/auth/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'AUTH_UNAVAILABLE'),{code:data.error});return data}
async function enter(user){await user.reload();if(!user.emailVerified)throw Object.assign(Error('EMAIL_UNVERIFIED'),{code:'EMAIL_UNVERIFIED'});await request('session',{idToken:await user.getIdToken(true)})}
const message=e=>({'auth/invalid-credential':'И-мэйл эсвэл нууц үг буруу байна.','auth/invalid-email':'И-мэйл хаягаа зөв оруулна уу.','auth/email-already-in-use':'Энэ и-мэйл бүртгэлтэй байна. Нэвтэрнэ үү.','auth/weak-password':'Нууц үг хамгийн багадаа 6 тэмдэгттэй байна.','auth/popup-blocked':'Google нэвтрэх цонх хориглогдлоо. Safari дээр нээгээд дахин оролдоно уу.','auth/popup-closed-by-user':'Google нэвтрэх цонх хаагдсан.','auth/unauthorized-domain':'Энэ домэйн Firebase-д зөвшөөрөгдөөгүй байна.','auth/network-request-failed':'Интернэт холболтоо шалгана уу.','auth/too-many-requests':'Хэт олон оролдлого. Түр хугацааны дараа оролдоно уу.','auth/account-exists-with-different-credential':'Энэ и-мэйл өөр аргаар бүртгэлтэй байна. Өмнөх аргаар нэвтэрнэ үү.','EMAIL_UNVERIFIED':'И-мэйл рүү ирсэн баталгаажуулах холбоосыг дараад дахин нэвтэрнэ үү.','INVALID_TOKEN':'Нэвтрэх эрх дууссан. Дахин оролдоно уу.','AUTH_UNAVAILABLE':'Нэвтрэх сервер бэлэн биш байна.'}[e?.code]||'Нэвтрэх үед алдаа гарлаа. Дахин оролдоно уу.');
function el(tag,txt='',cls=''){const x=document.createElement(tag);x.textContent=txt;x.className=cls;return x}
function btn(txt,cls=''){const b=el('button',txt,cls);b.type='button';return b}
export async function mountCourseAuth(section,onSuccess,legacy){
 const cfg=await config();if(!section.isConnected)return;if(!cfg){legacy();return}
 section.replaceChildren();const card=el('div','','catalog-card');card.style.cssText='width:min(100%,440px);margin:auto;gap:14px';const brand=el('h2','AHOJ');brand.style.cssText='font-size:34px;color:#c1f3d8;text-align:center;letter-spacing:2px';const subtitle=el('p','Чех хэл сурцгаая','muted');subtitle.style.textAlign='center';
 const google=btn('Google-ээр нэвтрэх','full');google.style.cssText='background:#f5f7f6;color:#183026;font-weight:700';const g=el('span','G  ');g.style.cssText='color:#4285F4;font-weight:800;margin-right:6px';google.prepend(g);
 const sep=el('p','эсвэл','muted');sep.style.textAlign='center';
 const form=el('form');form.style.cssText='display:grid;gap:8px';const heading=el('h2','Нэвтрэх');heading.style.fontSize='20px';const mail=el('input');mail.type='email';mail.autocomplete='email';mail.placeholder='И-мэйл хаяг';mail.setAttribute('aria-label','И-мэйл хаяг');mail.required=true;mail.style.margin='0';const pw=el('input');pw.type='password';pw.autocomplete='current-password';pw.placeholder='Нууц үг';pw.setAttribute('aria-label','Нууц үг');pw.required=true;pw.style.margin='0';const submit=btn('Нэвтрэх','primary full');submit.type='submit';const toggle=btn('Шинээр бүртгүүлэх','full');const reset=btn('Нууц үгээ мартсан?','full');reset.style.cssText='border:0;background:transparent;box-shadow:none;min-height:38px;font-size:13px';const verify=btn('Баталгаажуулах и-мэйл дахин илгээх','full');verify.hidden=true;
 const status=el('p','Нэвтрэх систем ачаалж байна…','muted');status.setAttribute('role','status');status.style.overflowWrap='anywhere';
 form.append(heading,mail,pw,submit,reset);section.append(card);
 let revealLogin=()=>{};

 if(section.id==='ahoj-auth-gate'){
  section.classList.add('sage-entry');brand.classList.add('sage-login-brand');
  const scene=el('div','','sage-login-scene');scene.setAttribute('aria-hidden','true');
  const back=btn('‹ Буцах','sage-back');
  card.append(back,scene,brand,subtitle,form,sep,google,toggle,verify,status);
  const welcome=el('div','','sage-welcome');
  const mark=el('div','AHOJ','sage-wordmark');
  const sub=el('p','Чех хэлний сургалтын апп','muted');
  const title=el('h1','Чех хэлийг бодитоор ярьж сурцгаая');
  const desc=el('p','A0–B2 · Насанд хүрэгчдэд зориулсан сургалт','muted');
  const art=el('div','','sage-welcome-art');art.setAttribute('aria-hidden','true');
  const features=el('div','','sage-features');for(const label of ['Ярих дасгал','Сонсгол хөгжүүлэх','Унших, ойлгох','Бодит амьдралын хэллэг'])features.append(el('span',label));
  const start=btn('Эхлэх →','primary'),signin=btn('Бүртгэлтэй юу? Нэвтрэх');
  const showLogin=()=>{welcome.hidden=true;card.hidden=false;heading.focus?.()};
  revealLogin=showLogin;start.onclick=showLogin;signin.onclick=showLogin;
  back.onclick=()=>{card.hidden=true;welcome.hidden=false;start.focus()};
  welcome.append(mark,sub,title,desc,art,features,start,signin);section.prepend(welcome);card.hidden=true;
 }else{card.append(brand,subtitle,google,sep,form,toggle,verify,status)}

 const controls=[google,submit,toggle,reset,verify];const busy=v=>controls.forEach(x=>x.disabled=v);busy(true);
 let register=false,active;const done=async user=>{active=user;await enter(user);if(section.isConnected)await onSuccess()};
 const run=async fn=>{busy(true);status.textContent='Шалгаж байна…';try{await fn()}catch(e){status.textContent=message(e);verify.hidden=e?.code!=='EMAIL_UNVERIFIED'}finally{busy(false)}};
 let state;try{state=await client();if(!state)throw Error('AUTH_UNAVAILABLE')}catch(e){revealLogin();status.textContent=message(e);return}
 if(!section.isConnected)return;const {auth,api}=state;
 toggle.onclick=()=>{register=!register;heading.textContent=register?'Бүртгүүлэх':'Нэвтрэх';submit.textContent=heading.textContent;toggle.textContent=register?'Бүртгэлтэй — нэвтрэх':'Шинээр бүртгүүлэх';pw.autocomplete=register?'new-password':'current-password';pw.minLength=register?6:0;reset.hidden=register;status.textContent='';verify.hidden=true};
 google.onclick=()=>run(async()=>{const provider=new api.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const result=await api.signInWithPopup(auth,provider);await done(result.user)});
 form.onsubmit=e=>{e.preventDefault();run(async()=>{const email=mail.value.trim();const result=register?await api.createUserWithEmailAndPassword(auth,email,pw.value):await api.signInWithEmailAndPassword(auth,email,pw.value);pw.value='';active=result.user;if(register&&!active.emailVerified){await api.sendEmailVerification(active);verify.hidden=false;status.textContent='Баталгаажуулах и-мэйл илгээлээ. Холбоосыг дарсны дараа нэвтэрнэ үү.';return}await done(active)})};
 reset.onclick=()=>{if(!mail.reportValidity())return;run(async()=>{try{await api.sendPasswordResetEmail(auth,mail.value.trim())}catch(e){if(e.code!=='auth/user-not-found')throw e}status.textContent='Бүртгэлтэй хаяг бол нууц үг сэргээх и-мэйл очно.'})};
 verify.onclick=()=>run(async()=>{const u=active||auth.currentUser;if(!u)throw Error('No user');await u.reload();if(u.emailVerified){await done(u);return}await api.sendEmailVerification(u);status.textContent='Баталгаажуулах и-мэйл илгээлээ.';verify.hidden=false});
 busy(false);status.textContent='';
 if(auth.currentUser){revealLogin();mail.value=auth.currentUser.email||'';await run(()=>done(auth.currentUser))}
}
export async function logoutCourse(){const state=await client();if(state)await state.api.signOut(state.auth);await request('logout');location.reload()}
