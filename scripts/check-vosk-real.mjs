import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('public/cesky-reading-uiux');
const server=createServer((req,res)=>{
 try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+sep))throw Error('path');const st=statSync(p);if(!st.isFile())throw Error('file');
 const types={'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.gz':'application/gzip','.json':'application/json','.f32':'application/octet-stream'};
 res.setHeader('Content-Type',types[extname(p)]||'application/octet-stream');res.setHeader('Content-Length',st.size);
 if(req.method==='HEAD')return res.end();createReadStream(p).pipe(res);
 }catch{res.statusCode=404;res.end('not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let failed=0;
try{
 for(const type of [chromium,webkit]){
  let browser;
  try{
   browser=await type.launch({headless:true});const page=await browser.newPage();
   page.on('console',m=>console.log(type.name(),m.type(),m.text().slice(0,500)));
   page.on('pageerror',e=>console.log(type.name(),'PAGE ERROR',e.message));
   page.on('requestfailed',r=>console.log(type.name(),'REQUEST FAILED',r.url(),r.failure()));
   await page.goto(origin+'/vosk-test.html');await page.click('#load');
   await page.waitForFunction(()=>!document.querySelector('#load').disabled||!document.querySelector('#start').disabled,{},{timeout:130000});
   const status=await page.locator('#status').textContent();console.log(type.name(),'LOAD STATUS',status);
   assert.equal(await page.locator('#start').isEnabled(),true,status);
   // Exercise actual recognizer independently on a deterministic Czech PCM fixture.
   const report=await page.evaluate(async()=>{
    const {loadVoskModel}=await import('/vosk-loader.mjs');
    const {Vosk}=await import('/vosk-mem-model.mjs');
    const {recognizeCoursePCM}=await import('/course-vosk.mjs');
    document.querySelector('#unload').click();
    const model=await loadVoskModel(Vosk,new URL('/vosk-assets/cs-direct-v1/manifest.json',location.href).href);
    try{
     const pcm=new Float32Array(await (await fetch('/vosk-assets/fixture.f32')).arrayBuffer());
     const baseline=await recognizeCoursePCM(pcm,{getModel:async()=>model});
     const rows=[];
     const cases=[['ahoj','ahoj'],['evo','ahoj evo'],['petre','čau petře'],['wrong','dobrý den'],['partial','ahoj'],['other','kočka spí']];
     const grammar=['ahoj','ahoj evo','čau petře','dobrý den','dobrý večer','na shledanou','děkuji','prosím','kočka spí','ahoj nebo','časopis','[unk]'];
     const norm=s=>String(s??'').normalize('NFC').toLocaleLowerCase('cs-CZ').match(/[\p{L}\p{N}]+/gu)?.join(' ')||'';
     for(const [id,expected] of cases){
      const response=await fetch('/vosk-assets/qa-'+id+'.f32');if(!response.ok)throw Error('Missing fixture '+id);
      const samples=new Float32Array(await response.arrayBuffer());
      const unrestricted=await recognizeCoursePCM(samples,{getModel:async()=>model});
      const contextual=await recognizeCoursePCM(samples,{getModel:async()=>model,grammar});
      rows.push({id,expected,unrestricted:unrestricted.text,contextual:contextual.text,baselineExact:norm(unrestricted.text)===expected,contextExact:norm(contextual.text)===expected,wordEvidence:contextual.words});
     }
     console.log('CONTEXT_DIAGNOSTIC',JSON.stringify(rows));
     // Negative cases must not become the desired full answer merely because the grammar contains it.
     return {...baseline,rows};
    }finally{model.terminate()}
   });
   console.log(type.name(),'REAL VOSK',JSON.stringify(report));assert.ok(report.text.trim(),'empty transcript');
   assert.equal(report.rows.length,6);
   assert.ok(report.rows.every(r=>typeof r.contextual==='string'),'No contextual transcript');
   const pos=report.rows.slice(0,3),neg=report.rows.slice(3);
   const falseAccepts=neg.filter(r=>['ahoj evo','čau petře'].includes(String(r.contextual).trim().toLowerCase()));
   console.log('CONTEXT_SUMMARY',type.name(),JSON.stringify({baseline:pos.filter(r=>r.baselineExact).length,context:pos.filter(r=>r.contextExact).length,negativeFalseAccepts:falseAccepts.length}));
   assert.equal(falseAccepts.length,0,'Context falsely accepted unrelated or incomplete speech');
   assert.equal(pos.filter(r=>r.contextExact).length,3,'Context must recognize all three synthetic positive fixtures before adoption');
  }catch(e){failed++;console.error(type.name(),e.stack||e)}finally{await browser?.close()}
 }
 assert.equal(failed,0,'browser runtime failures');
}finally{await new Promise(r=>server.close(r))}
