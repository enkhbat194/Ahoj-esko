// Real inference on a local isolated browser, using synthetic Czech fixture only.
// Does not validate native Czech pronunciation or actual iPhone performance.
import assert from 'node:assert/strict';
import http from 'node:http';
import {createReadStream,statSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright-core';
const root=resolve('public/cesky-reading-uiux'), fixture=resolve('stt-fixture');
const mime={'.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.bin':'application/octet-stream','.f32':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 res.setHeader('Cross-Origin-Opener-Policy','same-origin');
 res.setHeader('Cross-Origin-Embedder-Policy','require-corp');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET'){res.writeHead(405);return res.end()}
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta charset="utf-8"><title>STT CI</title>')}
 const dir=path.startsWith('/fixture/')?fixture:root;
 const relative=path.startsWith('/fixture/')?path.slice(9):path.slice(1);
 const file=resolve(dir,relative);
 if(!file.startsWith(dir+sep)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');
 res.setHeader('Content-Length',statSync(file).size);createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;const report={synthetic:true,iphone:false,pronunciation:'unassessed',runs:[],blocked:[]};
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const ctx=await browser.newContext({serviceWorkers:'block'});
 await ctx.route('**/*',route=>{const u=route.request().url();if(!u.startsWith(origin+'/')){report.blocked.push(u);return route.abort()}return route.continue()});
 const page=await ctx.newPage();page.on('console',m=>console.log('BROWSER',m.type(),m.text()));page.on('pageerror',e=>console.error('PAGE ERROR',e));
 await page.goto(origin);assert.equal(await page.evaluate(()=>crossOriginIsolated),true);
 for(const id of ['tiny','base','small']){
  try{
  const result=await page.evaluate(async id=>{
   const {MODELS,saveModel,storedModel}=await import('/offline-models.mjs');
   const {createOfflineSpeech}=await import('/offline-stt-client.mjs');
   const model=MODELS.find(m=>m.id===id);
   const blob=await (await fetch('/fixture/'+id+'.bin')).blob();
   await saveModel(model,undefined,()=>{},blob);
   if(!(await storedModel(model)))throw Error('OPFS verification failed');
   localStorage.setItem('ahoj-whisper-choice',id);
   const pcm=new Float32Array(await (await fetch('/fixture/speech.f32')).arrayBuffer());
   const result=await createOfflineSpeech({timeoutMs:240000}).recognize(pcm,'Dobrý den. Jak se máte?');
   return result;
  },id);
  assert.equal(result.model,id);assert.equal(result.engine,'whisper.cpp-wasm');assert.equal(result.pronunciation,'unassessed');
  assert.equal(typeof result.text,'string');
  const row={...result,runtimePass:true,exactMatch:result.status==='text-match'};
  report.runs.push(row);console.log('REAL INFERENCE',JSON.stringify(row));
  }catch(e){const row={model:id,runtimePass:false,exactMatch:false,error:String(e.stack||e)};report.runs.push(row);console.error('MODEL FAILURE',JSON.stringify(row))}
 }
 report.runtimePass=report.runs.length===3&&report.runs.every(r=>r.runtimePass)&&report.blocked.length===0;
 report.exactMatchModels=report.runs.filter(r=>r.runtimePass&&r.exactMatch).map(r=>r.model);
 // Keep recognition errors visible; a single synthetic exact match is only a smoke-test gate.
 report.qualitySmokePass=report.exactMatchModels.some(id=>id==='base'||id==='small');
 assert.equal(report.blocked.length,0,'unexpected external browser request');
 assert.equal(report.runtimePass,true,'one or more runtime failures');
 assert.equal(report.qualitySmokePass,true,'neither Base nor Small exactly recognized the synthetic fixture');
 report.pass=true;
}catch(e){report.pass=false;report.error=String(e.stack||e);throw e}
finally{mkdirSync('stt-evidence',{recursive:true});writeFileSync('stt-evidence/report.json',JSON.stringify(report,null,2));await browser?.close();await new Promise(r=>server.close(r))}
