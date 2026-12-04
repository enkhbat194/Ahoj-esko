import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve('public/cesky-reading-uiux');
const words=['ahoj','ano','ne','voda','káva','řada','rada','pás','pas','být','byt','dobrý','den','prosím','děkuji','čaj','škola','práce','vlak','autobus','mléko','rodina','město','chléb'];
const phrases=['dobrý den','jak se máte','mám dvě děti','kde je nádraží','dám si kávu','prosím jednu vodu','dnes jdu do práce','zítra pojedu domů'];
const pairs=[['ahoj','ano'],['řada','rada'],['pás','pas'],['být','byt'],['voda','káva'],['prosím','děkuji']];
const rows=[];
await mkdir(resolve(root,'vosk-assets/context-fixtures'),{recursive:true});
let items=[];
for(const [kind,targets] of [['word',words],['sentence',phrases]])for(const [i,t] of targets.entries()){
 const wav=execFileSync('espeak-ng',['-v','cs','-s','145','--stdout',t]);
 const pcm=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','f32le','pipe:1'],{input:wav,maxBuffer:16*1024*1024});
 const rel='vosk-assets/context-fixtures/'+kind+i+'.f32';await writeFile(resolve(root,rel),pcm);
 const wrong=pairs.find(a=>a[0]===t)?.[1]??targets[(i+1)%targets.length];
 items.push({kind,t,wrong,rel,grammar:[...targets,'[unk]']});
}
const silent='vosk-assets/context-fixtures/silence.f32';await writeFile(resolve(root,silent),Buffer.alloc(64000));
items.push({kind:'silence',t:'',wrong:'ahoj',rel:silent,grammar:[...words,'[unk]']});
const types={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.json':'application/json','.gz':'application/gzip','.f32':'application/octet-stream'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+sep))throw Error('path');const s=await stat(p);if(!s.isFile())throw Error('file');res.setHeader('Content-Type',types[extname(p)]||'application/octet-stream');res.setHeader('Content-Length',s.size);if(req.method==='HEAD')return res.end();createReadStream(p).pipe(res)}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const norm=t=>String(t??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)?.join(' ')??'';
try{
 for(const type of [chromium,webkit]){
  const b=await type.launch({headless:true});
  try{
   const page=await b.newPage();
   await page.goto(origin+'/vosk-test.html');
   await page.evaluate(async()=>{const {loadCourseVosk}=await import('/course-vosk.mjs');await loadCourseVosk()});
   for(const item of items){
    for(const mode of ['free','context']){
     let result;
     try{result=await page.evaluate(async({rel,grammar})=>{const {recognizeCoursePCM}=await import('/course-vosk.mjs');const pcm=new Float32Array(await (await fetch('/'+rel)).arrayBuffer());const t=performance.now();const r=await recognizeCoursePCM(pcm,{grammar});return {text:r.text,confidence:r.words?.length?Math.min(...r.words.map(w=>w.conf)):null,ms:performance.now()-t}}, {rel:item.rel,grammar:mode==='context'?item.grammar:undefined})}
     catch(e){result={text:'',error:String(e),ms:null}}
     rows.push({browser:type.name(),mode,kind:item.kind,target:item.t,wrong:item.wrong,...result,accepted:!!item.t&&norm(result.text)===item.t&&!result.text.includes('[unk]'),falseAccept:norm(result.text)===item.wrong&&!result.text.includes('[unk]')});
    }
   }
  }finally{await b.close()}
 }
}finally{await new Promise(r=>server.close(r));await writeFile('vosk-browser-context-report.json',JSON.stringify(rows,null,2))}
const summary=[];
for(const browser of ['chromium','webkit'])for(const mode of ['free','context']){
 const rs=rows.filter(r=>r.browser===browser&&r.mode===mode);
 summary.push({browser,mode,wordCorrect:rs.filter(r=>r.kind==='word'&&r.accepted).length,wordTotal:words.length,sentenceCorrect:rs.filter(r=>r.kind==='sentence'&&r.accepted).length,sentenceTotal:phrases.length,pairedWrong:rs.filter(r=>r.falseAccept).length,silenceText:rs.filter(r=>r.kind==='silence').map(r=>r.text),errors:rs.filter(r=>r.error).length});
}
console.log('BROWSER_CONTEXT_SUMMARY '+JSON.stringify(summary));
if(rows.length!==items.length*4||rows.some(r=>r.error))process.exitCode=1;
