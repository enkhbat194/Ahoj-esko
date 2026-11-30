import fs from 'node:fs';
import assert from 'node:assert/strict';
import {unpackWeights,modelFeatures,logitsFor,logSoftmax,align} from '../public/cesky-reading-uiux/prak-core.mjs';
const f=JSON.parse(fs.readFileSync('prak-js-evidence/fixture.json','utf8'));
const b=fs.readFileSync('public/cesky-reading-uiux/prak-weights.bin');
const w=unpackWeights(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
for(const row of f){
 const feat=modelFeatures(Float32Array.from(row.pcm)),logits=logitsFor(feat.frames,w);
 assert.equal(feat.frames.length,row.frames.length);
 const max=(a,b)=>a.reduce((m,v,i)=>Math.max(m,...Array.from(v,(x,j)=>Math.abs(x-b[i][j]))),0);
 const fd=max(feat.frames,row.frames),ld=max(logits,row.logits);
 console.log(row.name,'feature max error',fd,'logit max error',ld);
 assert.equal(feat.fallback,row.fallback);
 assert(fd<0.03,'MFCC/feature parity failed');assert(ld<0.15,'acoustic parity failed');
 const a=align(logits.map(logSoftmax),row.target);
 assert.equal(a.phones.length,row.target.length);
 assert(Math.abs(a.pathMean-row.pathMean)<0.05,'alignment parity failed');
}
assert.throws(()=>modelFeatures(new Float32Array(16000)),/Дуу/);
console.log('PRAK_JS_PARITY_PASS');
