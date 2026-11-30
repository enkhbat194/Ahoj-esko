// Provisional Czech spelling-to-phone references; never a mastery gate.
import {LABELS} from './prak-core.mjs';
const map={'a':'a','aː':'á','a:':'á','ɛ':'e','e':'e','ɛː':'é','eː':'é','ɪ':'y','i':'y','iː':'ý','o':'o','oː':'ó','u':'u','uː':'ú','t͡s':'c','ts':'c','t͡ʃ':'č','tʃ':'č','d͡z':'Z','d͡ʒ':'Ž','ʃ':'š','ʒ':'ž','r̝̊':'Ř','r̝':'ř','ɦ':'h','x':'H','ɟ':'ď','c':'ť','ɲ':'ň','ŋ':'N','ou̯':'O','au̯':'A','eu̯':'E','oʊ':'O','ʔ':'?','b':'b','d':'d','f':'f','g':'g','ɡ':'g','j':'j','k':'k','l':'l','m':'m','n':'n','p':'p','r':'r','s':'s','t':'t','v':'v','z':'z'};
const keys=Object.keys(map).sort((a,b)=>b.length-a.length);
export function fromIPA(input){
 let s=String(input??'').normalize('NFC').replace(/[\/\[\]ˈˌ\s.]/gu,'');
 if(!s||s.length>120)return null;
 let out='';while(s){const k=keys.find(k=>s.startsWith(k));if(!k)return null;out+=map[k];s=s.slice(k.length)}
 return Array.from(out).every(p=>LABELS.includes(p))?out:null;
}
const known={'dobrý den':'dobrýden','citrón':'cytrón','ananas':'ananas','banán':'banán','dort':'dort','dobrý':'dobrý','den':'den','rada':'rada','řada':'řada','byt':'byt','být':'být','pas':'pas','pás':'pás','cena':'cena','čena':'čena','sila':'syla','šila':'šyla','hora':'hora','chora':'Hora'};
export function displayPhone(p){const m={y:'ɪ',ý:'iː',á:'aː',é:'ɛː',ó:'oː',ú:'uː',e:'ɛ',c:'t͡s',č:'t͡ʃ',š:'ʃ',ž:'ʒ',ř:'r̝',Ř:'r̝̊',H:'x',h:'ɦ',ď:'ɟ',ť:'c',ň:'ɲ',N:'ŋ',O:'ou̯',A:'au̯',E:'eu̯',Z:'d͡z',Ž:'d͡ʒ','|':'чимээгүй'};return m[p]||p}
export function resolveTarget(text,ipa=null){
 if(ipa){const p=fromIPA(ipa);return p?{phones:p,source:'source-ipa'}:null}
 const s=String(text??'').normalize('NFC').toLocaleLowerCase('cs-CZ').trim().replace(/[.,!?;:]+$/u,'').replace(/\s+/g,' ');
 if(!s||s.length>100)return null;
 if(Object.hasOwn(known,s))return {phones:known[s],source:'pilot-reference'};
 // Use only straightforward spelling with no ambiguous foreign letters,
 // diphthongs, clusters requiring voicing assimilation, or ě/di/ti/ni.
 // Unsupported items keep the existing transcript recognizer.
 if(!/^[abcčdďeéfghíijklmnňoópřrsštťuúůvýyzžá]+(?: [abcčdďeéfghíijklmnňoópřrsštťuúůvýyzžá]+)*$/u.test(s))return null;
 if(s.includes(' '))return null; // cross-word voicing and segmentation not yet verified
 if(/(?:[dtn][ií]|[aeo]u|[bdďgghvzž][kptťsfšcčh]|[kptťsfšcčh][bdďgvgzž]|[kptťsfšcčh]ř|ř[kptťsfšcčh]|n[k g]|[bdďgvzžř]$)/u.test(s))return null;
 const p=s.replaceAll('ch','H').replaceAll('i','y').replaceAll('í','ý').replaceAll('ů','ú');
 if(!Array.from(p).every(x=>LABELS.includes(x)))return null;
 return {phones:p,source:'provisional-spelling'};
}
