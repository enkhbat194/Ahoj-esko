import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectLessonPack,selectDraftLesson,evaluateObjective} from '../public/cesky-reading-uiux/lesson-data-adapter.mjs';
const pack=JSON.parse(readFileSync(process.argv[2],'utf8'));
const index=inspectLessonPack(pack);
console.log(JSON.stringify({counts:index.counts,issues:index.issues},null,2));
assert.equal(index.issues.length,0);
assert.equal(index.releaseReady,false);
for(const lesson of pack.lessons){
 const selected=selectDraftLesson(index,lesson.id);
 if(lesson.alphabet?.length){assert.equal(selected.kind,'existing-alphabet-route');continue;}
 assert.equal(selected.steps.length,9);
 for(const e of selected.steps){
  if(e.answer_mode==='single_choice'||e.answer_mode==='order'){assert.equal(evaluateObjective(e,e.answer),'correct');assert.equal(evaluateObjective(e,null),'retry');}
  else if(e.answer_mode==='match')for(const p of e.subtasks?.length?e.subtasks:[e]){const task={...p,answer_mode:'match'};assert.equal(evaluateObjective(task,p.answer),'correct');assert.equal(evaluateObjective(task,[]),'retry');}
  else assert.equal(evaluateObjective(e,e.expected_cs),'assessment-required');
 }
}
const bad=structuredClone(pack);bad.lessons.find(l=>!l.alphabet.length).exercises[0].audio_ids=['missing-test'];assert(inspectLessonPack(bad).issues.some(x=>x.startsWith('missing-audio:')));
assert.throws(()=>inspectLessonPack({}));assert.throws(()=>selectDraftLesson(index,'nonexistent'));
console.log('PASS: all lesson routes, objective checks, speech gate, invalid inputs');
