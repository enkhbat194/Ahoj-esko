// Provisional evidence-based practice feedback, not calibrated correctness or a mastery score.
import {displayPhone} from './prak-target.mjs';
const longShort={á:'a',é:'e',ý:'y',ó:'o',ú:'u'},shortLong={a:'á',e:'é',y:'ý',o:'ó',u:'ú'};
export function practiceFeedback(result){
 const phones=result?.phones;
 if(!Array.isArray(phones)||!phones.length||phones.some(p=>!Number.isFinite(p.margin)||!Number.isFinite(p.posterior)||!Number.isFinite(p.duration)))return {kind:'uncertain',title:'Дахин хэлээрэй',hint:'Дуугаа тод хэлнэ үү.'};
 const weak=[...phones].sort((a,b)=>a.margin-b.margin)[0];
 const strong=phones.every(p=>p.margin>=0.5&&p.posterior>=0.35&&p.duration>=0.025);
 if(strong)return {kind:'close',title:'Ойролцоо сонсогдлоо',hint:'Дараагийн дасгалд шилжиж болно.'};
 if(weak.margin<=-0.7&&weak.alternative!==weak.phone&&weak.alternative!=='|'&&weak.alternative!=='?'){
  let hint=displayPhone(weak.phone)+' авиаг дахин тод хэлээрэй.';
  if(longShort[weak.phone]===weak.alternative)hint=displayPhone(weak.phone)+' авиаг арай удаан сунгаж хэлээрэй.';
  else if(shortLong[weak.phone]===weak.alternative)hint=displayPhone(weak.phone)+' авиаг богино хэлээрэй.';
  return {kind:'retry',title:'Дахин хэлээрэй',hint,alternative:displayPhone(weak.alternative)};
 }
 return {kind:'uncertain',title:'Дахин хэлээрэй',hint:'Зорьсон авиаг илүү тод хэлнэ үү.'};
}
