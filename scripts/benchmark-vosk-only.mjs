import { chromium, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve('public/cesky-reading-uiux');
const words = ['dobrý','den','ahoj','děkuji','prosím','ano','ne','voda','chléb','mléko','káva','čaj','škola','práce','rodina','město','vlak','autobus','řeka','řada','rada','pás','pas','být','byt'];
const sentences = ['Dobrý den. Jak se máte?','Mám dvě děti.','Jmenuji se Petr.','Kde je nádraží?','Dám si kávu.','Prosím jednu vodu.','Dnes jdu do práce.','Zítra pojedu domů.','Mám rád český jazyk.','Kolik to stojí?','Kde bydlíte?','Mluvím trochu česky.','Nerozumím této otázce.','Můžete to zopakovat?','To je moje rodina.','Dnes je krásné počasí.','Chtěl bych koupit lístek.','Potřebuji najít lékaře.','Čekám na autobus.','Vlak přijede včas.','Děkuji za pomoc.','Učím se každý den.','Jdu do školy.','Mám velký hlad.','Přeji vám hezký den.'];
const speeds = [120,145,170,195];
const tokenize = s => String(s??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)??[];
const exact = (a,b) => {const x=tokenize(a),y=tokenize(b);return x.length>0&&x.length===y.length&&x.every((v,i)=>v===y[i]);};
const wrongFor = {'řada':'rada','rada':'řada','pás':'pas','pas':'pás','být':'byt','byt':'být','ano':'ne','ne':'ano','voda':'káva','káva':'voda'};
const items=[];
await mkdir(resolve(root,'vosk-assets/qa-audio'),{recursive:true});
for (const kind of ['word','sentence']) {
 const texts=kind==='word'?words:sentences;
 for(const [i,text] of texts.entries()) for(const speed of speeds){
  const id=kind+'-'+i+'-'+speed, rel='vosk-assets/qa-audio/'+id+'.f32';
  const wav=execFileSync('espeak-ng',['-v','cs','-s',String(speed),'--stdout',text]);
  const pcm=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],{input:wav,maxBuffer:16*1024*1024});
  await writeFile(resolve(root,rel),pcm);items.push({id,kind,text,speed,rel,wrong:kind==='word'?(wrongFor[text]??words[(i+1)%words.length]):null});
 }
}
const types={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.json':'application/json','.gz':'application/gzip','.f32':'application/octet-stream'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+sep))throw Error('path');const data=await readFile(p);res.setHeader('Content-Type',types[p.slice(p.lastIndexOf('.'))]??'application/octet-stream');res.setHeader('Content-Length',data.length);res.end(req.method==='HEAD'?undefined:data)}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port, reports=[];
const percentile=(a,q)=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*q)-1]:null;
try{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage();
   await page.goto(origin+'/vosk-test.html');
   const warmMs=await page.evaluate(async()=>{const {loadCourseVosk}=await import('/course-vosk.mjs');const t=performance.now();await loadCourseVosk();return performance.now()-t});
   const rows=[];
   for(const item of items){
    let result;
    try{result=await page.evaluate(async({rel})=>{const {recognizeCoursePCM}=await import('/course-vosk.mjs');const resp=await fetch('/'+rel);if(!resp.ok)throw Error('fixture load');const pcm=new Float32Array(await resp.arrayBuffer());const t=performance.now();const r=await recognizeCoursePCM(pcm);return {text:r.text,ms:performance.now()-t,firstPartialMs:r.firstPartialMs??null}},item)}catch(e){result={text:'',ms:null,error:String(e)}}
    rows.push({...item,...result,heard:result.text,expected:item.text,correct:exact(item.text,result.text)});
   }
   const w=rows.filter(r=>r.kind==='word'), s=rows.filter(r=>r.kind==='sentence');
   const reading=s.flatMap(r=>tokenize(r.expected).slice(0,2).map((v,i)=>({correct:tokenize(r.heard)[i]===v})));
   const wrong=w.filter(r=>exact(r.wrong,r.heard)).length, errors=rows.filter(r=>r.error).length;
   const ms=rows.map(r=>r.ms).filter(Number.isFinite);
   const summary={engine:engine.name(),warmMs,synthetic:true,recognitions:rows.length,checks:w.length+s.length+reading.length+w.length,word:{correct:w.filter(r=>r.correct).length,total:w.length},sentence:{correct:s.filter(r=>r.correct).length,total:s.length},readingPrefix:{correct:reading.filter(r=>r.correct).length,total:reading.length},wrongAccepted:wrong,wrongTotal:w.length,errors,p50Ms:percentile(ms,.5),p95Ms:percentile(ms,.95)};
   reports.push({summary,rows});console.log(JSON.stringify(summary));
  }finally{await browser.close()}
 }
}finally{await new Promise(r=>server.close(r));await writeFile('vosk-benchmark-report.json',JSON.stringify(reports,null,2))}
if(process.env.GITHUB_STEP_SUMMARY){const {appendFile}=await import('node:fs/promises');await appendFile(process.env.GITHUB_STEP_SUMMARY,'## Synthetic Vosk benchmark (not human microphone QA)\n\n'+reports.map(r=>'\n'+JSON.stringify(r.summary)).join('\n')+'\n')}
if(reports.length!==2||reports.some(({summary:s})=>s.errors>0||s.word.correct/s.word.total<.95||s.sentence.correct/s.sentence.total<.95||s.wrongAccepted/s.wrongTotal>.02||s.p95Ms===null||s.p95Ms>1000))process.exitCode=1;
