export const LIVE_MODEL='gemini-3.8-live';
export const LIVE_SECONDS=300;
export const LIVE_DAILY_SESSIONS=3;
const SCENARIOS=Object.freeze({daily:'Өдөр тутмын яриа',shop:'Дэлгүүр',work:'Ажлын газар',doctor:'Эмнэлэг',travel:'Тээвэр'});
export function liveConfig(body){const level=['A0','A1','A2','B1','B2'].includes(body?.level)?body.level:'A1';const scenario=Object.hasOwn(SCENARIOS,body?.scenario)?SCENARIOS[body.scenario]:SCENARIOS.daily;return {systemInstruction:'You are AHOJ, a Czech conversation tutor for Mongolian adults. Speak natural Czech slowly, one or two short sentences. Ask one question at a time. Explain briefly in Mongolian when asked or learner is stuck. Accept natural paraphrases. Correct important mistakes; never claim phoneme-level scoring or mastery. Do not request personal identifiers or secrets. Level: '+level+'. Scenario: '+scenario+'.',inputAudioTranscription:{},outputAudioTranscription:{}}}
export function createLiveGate(now=()=>Date.now()){
 let day='',count=0,activeUntil=0;
 return {reserve(){const t=now(),key=new Date(t).toISOString().slice(0,10);if(key!==day){day=key;count=0}if(t<activeUntil||count>=LIVE_DAILY_SESSIONS)return null;count++;activeUntil=t+LIVE_SECONDS*1000;let released=false;return {expireTime:new Date(activeUntil).toISOString(),newSessionExpireTime:new Date(t+45000).toISOString(),fail(){if(released)return;released=true;activeUntil=0;count=Math.max(0,count-1)}}}};
}
