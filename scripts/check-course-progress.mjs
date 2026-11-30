import assert from 'node:assert/strict';
import {progressIndex,validateProgress,progressKey,signProgress,mergeProgress,getProgress,putProgress} from '../src/utils/course-progress-store.mjs';
const index=progressIndex({lessons:[{id:'A0-M02-L01',exercises:[{id:'e1'},{id:'e2'}]},{id:'A0-M02-L02',exercises:[{id:'e3'}]}]});
const first='A0-M02-L01',second='A0-M02-L02',one=[{id:'e1',status:'correct'}],two=[...one,{id:'e2',status:'skipped'}];
assert.throws(()=>validateProgress(index,first,[{id:'e2',status:'correct'}]),/INVALID_PROGRESS/);
assert.throws(()=>validateProgress(index,first,[{id:'e1',status:'mastered'}]),/INVALID_PROGRESS/);
assert.throws(()=>validateProgress(index,'unknown',one),/INVALID_PROGRESS/);
assert.notEqual(progressKey('u1'),progressKey('u2'));assert.ok(!progressKey('../u').includes('..'));
const cfg={account:'a'.repeat(32),bucket:'test-bucket',access:'test',secret:'test-secret'},objects=new Map();let serial=0,conflict=false;
const fetcher=async(url,opts)=>{
 const old=objects.get(url);
 if(opts.method!=='PUT')return old?new Response(old.body,{headers:{etag:old.etag}}):new Response(null,{status:404});
 assert.ok(opts.headers.Authorization.includes('SignedHeaders='));
 if(conflict){conflict=false;return new Response(null,{status:412})}
 if(old?opts.headers['if-match']!==old.etag:opts.headers['if-none-match']!=='*')return new Response(null,{status:412});
 objects.set(url,{etag:'"'+(++serial)+'"',body:opts.body});return new Response(null,{status:200});
};
assert.deepEqual(Object.keys(await getProgress(cfg,'u1',index,fetcher)),[]);
await putProgress(cfg,'u1',index,first,one,fetcher);
conflict=true;
await putProgress(cfg,'u1',index,first,two,fetcher);
await putProgress(cfg,'u1',index,second,[{id:'e3',status:'unverified'}],fetcher);
await putProgress(cfg,'u1',index,first,one,fetcher);
let result=await getProgress(cfg,'u1',index,fetcher);assert.equal(result[first].events.length,2);assert.equal(result[second].events.length,1);assert.deepEqual(Object.keys(await getProgress(cfg,'u2',index,fetcher)),[]);
await putProgress(cfg,'u1',index,first,[...one,{id:'e2',status:'recognized'}],fetcher);
result=await getProgress(cfg,'u1',index,fetcher);assert.equal(result[first].events[1].status,'recognized');
assert.equal(signProgress(cfg,'u1','PUT','{}',null).headers['if-none-match'],'*');
assert.equal(signProgress(cfg,'u1','PUT','{}','"1"').headers['if-match'],'"1"');
console.log('COURSE_PROGRESS_MOCK_PASS');
