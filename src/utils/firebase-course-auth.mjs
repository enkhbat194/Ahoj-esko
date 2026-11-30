import {createHmac,timingSafeEqual} from 'node:crypto';
const COOKIE_AGE=12*60*60*1000;
export const sessionAge=COOKIE_AGE;
export function authConfig(env=process.env){
 const apiKey=env.AHOJ_FIREBASE_API_KEY||'',projectId=env.AHOJ_FIREBASE_PROJECT_ID||'',appId=env.AHOJ_FIREBASE_APP_ID||'';
 const secret=env.AHOJ_AUTH_SESSION_SECRET||'';
 if(!/^AIza[A-Za-z0-9_-]{30,60}$/.test(apiKey)||!/^[a-z0-9-]{6,60}$/.test(projectId)||!/^1:[0-9]+:web:[a-f0-9]+$/.test(appId)||!/^([a-f0-9]{64})$/.test(secret))return null;
 return {client:{apiKey,projectId,appId,authDomain:projectId+'.firebaseapp.com'},secret};
}
export async function verifyFirebaseAccount(config,token,fetcher=fetch,now=Date.now()){
 if(!config||typeof token!=='string'||token.length>8192||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))throw Error('INVALID_TOKEN');
 let claims;try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'))}catch{throw Error('INVALID_TOKEN')}
 const project=config.client.projectId,sec=Math.floor(now/1000);
 if(claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128||!Number.isInteger(claims.exp)||claims.exp<=sec||!Number.isInteger(claims.iat)||claims.iat>sec+60)throw Error('INVALID_TOKEN');
 const r=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(config.client.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error(r.status===400||r.status===401||r.status===403?'INVALID_TOKEN':'AUTH_UNAVAILABLE');
 const u=(await r.json()).users?.[0];
 if(!u||u.localId!==claims.sub||u.disabled||!u.email)throw Error('INVALID_TOKEN');
 if(u.emailVerified!==true)throw Error('EMAIL_UNVERIFIED');
 if(!['google.com','password'].includes(claims.firebase?.sign_in_provider))throw Error('INVALID_TOKEN');
 return {uid:u.localId};
}
function signature(config,body){return createHmac('sha256',config.secret).update('ahoj-course-v1.'+body).digest('base64url')}
export function makeSession(config,uid,now=Date.now()){
 const body=Buffer.from(JSON.stringify({uid,exp:now+COOKIE_AGE})).toString('base64url');
 return body+'.'+signature(config,body);
}
export function readSession(config,value,now=Date.now()){
 if(!config||typeof value!=='string'||value.length>1024||!/^[-\w]+\.[-\w]+$/.test(value))return null;
 const [body,sig]=value.split('.'),expected=signature(config,body),a=Buffer.from(sig),b=Buffer.from(expected);
 if(a.length!==b.length||!timingSafeEqual(a,b))return null;
 try{const data=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));return typeof data.uid==='string'&&data.uid.length>0&&data.uid.length<=128&&Number.isSafeInteger(data.exp)&&data.exp>now&&data.exp<=now+COOKIE_AGE?data.uid:null}catch{return null}
}
