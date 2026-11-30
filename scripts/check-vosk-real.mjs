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
    const {createVoskUtterance}=await import('/vosk-utterance.mjs');
    document.querySelector('#unload').click();
    const model=await loadVoskModel(Vosk,new URL('/vosk-assets/cs-direct-v1/manifest.json',location.href).href);
    try{const pcm=new Float32Array(await (await fetch('/vosk-assets/fixture.f32')).arrayBuffer());return await new Promise((resolve,reject)=>{const u=createVoskUtterance(model,{onResult:resolve,onError:reject});for(let i=0;i<pcm.length;i+=4096)u.push(pcm.slice(i,i+4096));u.stop()})}finally{model.terminate()}
   });
   console.log(type.name(),'REAL VOSK',JSON.stringify(report));assert.ok(report.text.trim(),'empty transcript');
  }catch(e){failed++;console.error(type.name(),e.stack||e)}finally{await browser?.close()}
 }
 assert.equal(failed,0,'browser runtime failures');
}finally{await new Promise(r=>server.close(r))}
