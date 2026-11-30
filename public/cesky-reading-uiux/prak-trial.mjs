import {unpackWeights,analyze,LABELS} from './prak-core.mjs';
import {toMono16k} from './speech-pcm.mjs';
// These are explicitly selected reference labels, not unrestricted Czech G2P.
const targets={"a":"a","á":"á","b":"b","r":"r","ř":"ř","s":"s","š":"š","c":"c","č":"č","h":"h","ch":"H","ananas":"ananas","banán":"banán","citrón":"cytrón","dort":"dort","dobrý":"dobrý","den":"den","dobrý den":"dobrýden","rada":"rada","řada":"řada","byt":"byt","být":"být","pas":"pas","pás":"pás","cena":"cena","čena":"čena","sila":"syla","šila":"šyla","hora":"hora","chora":"Hora"};
const ipa={y:"ɪ",ý:"iː",i:"i",á:"aː",é:"ɛː",ó:"oː",ú:"uː",e:"ɛ",c:"t͡s",č:"t͡ʃ",š:"ʃ",ž:"ʒ",ř:"r̝",Ř:"r̝̊",H:"x",h:"ɦ",ď:"ɟ",ť:"c",ň:"ɲ","|":"чимээгүй"};
let weightsPromise=null;
function weights(){if(!weightsPromise)weightsPromise=fetch(new URL('./prak-weights.bin',import.meta.url)).then(r=>{if(!r.ok)throw Error("Загвар татаж чадсангүй.");return r.arrayBuffer()}).then(unpackWeights).catch(e=>{weightsPromise=null;throw e});return weightsPromise}
function el(t,txt){const n=document.createElement(t);if(txt)n.textContent=txt;return n}
function button(txt,fn){const b=el('button',txt);b.type='button';b.onclick=fn;return b}
export function openPrakTrial(expected='Dobrý den'){
 const d=el('dialog');d.style.cssText='width:min(94vw,480px);max-height:90dvh;overflow:auto;border:1px solid #658a72;border-radius:18px;padding:18px;background:#11251b;color:#e8f4eb;font:15px system-ui;box-sizing:border-box';d.setAttribute('aria-label','Prak дуудлага туршилт');
 const style=el('style','dialog[aria-label="Prak дуудлага туршилт"] button,dialog[aria-label="Prak дуудлага туршилт"] select{font:inherit;color:inherit;background:#244633;border:1px solid #729d80;border-radius:12px;min-height:44px;padding:8px;margin:4px}dialog[aria-label="Prak дуудлага туршилт"] audio{width:100%}');
 const title=el('h2','Prak · Дуудлага туршилт'),note=el('p','Local · Түүхий акустик тохирол, баталгаажсан оноо биш. Хичээлийн явцад нөлөөлөхгүй.');
 const select=el('select');select.setAttribute('aria-label','Турших үг');
 const key=String(expected).toLocaleLowerCase('cs-CZ').normalize('NFC').replace(/[^\p{L}\p{M} ]/gu,'').trim();
 for(const s of Object.keys(targets)){const o=el('option',s);o.value=s;select.append(o)}
 select.value=targets[key]?key:'dobrý den';
 if(!targets[key])note.textContent+=' Одоогийн үгийн авиа баталгаажаагүй тул жагсаалтаас сонгоно.';
 const status=el('p','Бэлэн'),results=el('div'),audio=el('audio');status.setAttribute('role','status');audio.controls=true;audio.hidden=true;
 let stream,rec,timer,url,closed=false,busy=false;
 function stop(){clearTimeout(timer);if(rec?.state==='recording')rec.stop()}
 function cleanup(){closed=true;clearTimeout(timer);if(rec?.state==='recording')try{rec.stop()}catch{};stream?.getTracks().forEach(t=>t.stop());if(url)URL.revokeObjectURL(url);d.remove()}
 const close=button('Хаах',()=>d.close());d.addEventListener('close',cleanup,{once:true});
 const record=button('Микрофон асаах',async()=>{
  if(rec?.state==='recording'){stop();return}
  if(busy||closed)return;busy=true;select.disabled=true;results.replaceChildren();status.textContent='Микрофон зөвшөөрөл…';record.disabled=true;
  const target=select.value;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(closed){stream.getTracks().forEach(t=>t.stop());return}
   const chunks=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onerror=e=>{stream?.getTracks().forEach(t=>t.stop());busy=false;record.disabled=false;select.disabled=false;record.textContent='Дахин бичих';status.textContent='Бичлэгийн алдаа';clearTimeout(timer)};
   rec.onstop=async()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());if(closed)return;record.disabled=true;record.textContent='Дахин бичих';status.textContent='Утсан дээр боловсруулж байна…';let ctx;
    try{const blob=new Blob(chunks,{type:rec.mimeType});if(!blob.size)throw Error('Бичлэг хоосон.');if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob);audio.src=url;audio.hidden=false;
     const Ctx=window.AudioContext||window.webkitAudioContext;ctx=new Ctx();const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());const pcm=toMono16k(Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i)),decoded.sampleRate);
     const w=await weights();const t=performance.now(),a=analyze(pcm,w,targets[target]);if(closed)return;
     status.textContent='Local боловсруулалт: '+Math.round(performance.now()-t)+' ms. Үнэлгээ баталгаажаагүй.';
     for(const p of a.phones){const line=el('p',(ipa[p.phone]||p.phone)+' · '+Math.round(p.duration*1000)+' ms · тохирлын зөрүү '+p.margin.toFixed(2)+' · өрсөлдөгч '+(ipa[p.alternative]||p.alternative));results.append(line)}
    }catch(e){if(!closed)status.textContent=e.message}finally{if(ctx)await ctx.close().catch(()=>{});busy=false;if(!closed){record.disabled=false;select.disabled=false}}};
   rec.start();record.disabled=false;record.textContent='Зогсоож шалгах';status.textContent='Ярина уу…';timer=setTimeout(stop,6000);
  }catch(e){stream?.getTracks().forEach(t=>t.stop());busy=false;if(!closed){record.disabled=false;select.disabled=false;status.textContent=e.message}}});
 d.append(style,title,note,select,record,close,status,results,audio);document.body.append(d);d.showModal();
}
