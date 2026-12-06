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
 if(opts.method!=='PUT'){assert.equal(opts.headers['accept-encoding'],'identity');return old?new Response(old.body,{headers:{etag:old.etag}}):new Response(null,{status:404});}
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

import {tutorContext,contextInstruction} from '../src/utils/tutor-learning-context.mjs';
await putProgress(cfg,'u1',index,first,[{id:'e1',status:'correct',review:{objective:3}},{id:'e2',status:'recognized',review:{recognition:2,pronunciation:1}}],fetcher);
await putProgress(cfg,'u1',index,first,[{id:'e1',status:'correct'},{id:'e2',status:'skipped'}],fetcher);
result=await getProgress(cfg,'u1',index,fetcher);
assert.equal(result[first].events[0].review.objective,3);
assert.equal(result[first].events[1].status,'recognized');
const pack={lessons:[{id:first,objective_mn:'Мэндчилгээ',exercises:[{id:'e1',answer:'Ahoj'},{id:'e2',expected_cs:'Dobrý den'}]},{id:second,exercises:[{id:'e3'}]}]};
const c=tutorContext(pack,result);assert.equal(c.totals.review.objective,3);assert.equal(c.totals.review.recognition,2);assert.equal(c.totals.recognized,1);assert(c.reviewItems.some(x=>x.target==='Ahoj'));assert(contextInstruction(c).includes('not lifetime error totals'));
assert.equal(tutorContext(pack,await getProgress(cfg,'u2',index,fetcher)).totals.exercises,0);
console.log('PASS account-specific learning context and review preservation');

// Preserve unknown historical records rather than deleting them on the next write.
const key1=[...objects.keys()][0];const stored=objects.get(key1);const raw=JSON.parse(stored.body);raw.lessons['historic-id']={events:[{id:'historic-step',status:'correct'}],total:1};objects.set(key1,{...stored,body:JSON.stringify(raw)});
await putProgress(cfg,'u1',index,first,[{id:'e1',status:'correct',review:{objective:4}},{id:'e2',status:'recognized'}],fetcher);
assert.deepEqual(JSON.parse(objects.get(key1).body).lessons['historic-id'],raw.lessons['historic-id']);
console.log('PASS historical records preserved');
