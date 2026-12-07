import assert from 'node:assert/strict';
import {inspectLessonPack,selectDraftLesson,auditNineStepLessons,evaluateObjective} from '../public/cesky-reading-uiux/lesson-data-adapter.mjs';
import {cleanCardPairs} from '../public/cesky-reading-uiux/lesson-cards.mjs';
const id='A0-QA-NINE-L01',bs=(i,exercise_id,v={})=>({id:id+'-S'+i,lesson_id:id,step:i,exercise_id,prompt_mn:'QA дасгал',...v});
const sentences=[{cs:'Ahoj, Evo!',mn:'Сайн уу, Эва!',term_cs:'ahoj',term_mn:'сайн уу'},{cs:'Čau, Petře!',mn:'Сайн уу, Петр!',term_cs:'čau',term_mn:'мэнд'},{cs:'Tak nashle!',mn:'За баяртай!',term_cs:'nashle',term_mn:'баяртай'}],pairs=sentences.map(({cs,mn})=>({cs,mn}));
const steps=[bs(1,'E06',{cs:'Ahoj!',mn:'Сайн уу!',expected_cs:'Ahoj!'}),...sentences.map((v,i)=>bs(i+2,'E06',{...v,expected_cs:v.cs})),bs(5,'E10',{answer_mode:'match',left:pairs.map(v=>v.cs),right:pairs.map(v=>v.mn),answer:pairs}),bs(6,'E14',{answer_mode:'single_choice',masked_cs:'____, Evo!',mn:'Сайн уу, Эва!',options:['Čau','Ahoj','Tak'],answer:'Ahoj'}),bs(7,'E15',{answer_mode:'order',mn:'Сайн уу, Эва!',tokens:['Evo!','Ahoj,'],answer:['Ahoj,','Evo!']}),bs(8,'E19',{scenario_mn:'Найзтай мэндэл',question_cs:'Ahoj!',question_mn:'Сайн уу!',expected_cs:'Ahoj!',answer_cs:'Ahoj!',answer_mn:'Сайн уу!',audio_ids:['q']}),bs(9,'E23',{subtasks:sentences.map((v,i)=>({id:id+'-P'+i,prompt_mn:v.mn,expected_cs:v.cs,display_policy:'MN_ONLY_CS_ON_REQUEST'}))})];
const pack={schema:'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP',audio_queue:[{id:'q',text_cs:'Ahoj!'}],lessons:[{id,objective_mn:'QA',exercises:steps}]};
const indexed=inspectLessonPack(pack);assert.deepEqual(indexed.issues,[]);
const selected=selectDraftLesson(indexed,id).steps;
assert.equal(selected.length,9);assert.deepEqual(selected.map(e=>e.id),steps.map(e=>e.id));assert.deepEqual(selected.map(e=>e.screen),['listen-repeat','listen-repeat','listen-repeat','listen-repeat','match','gap','order','dialogue','recall']);
assert.equal(selected[4].subtasks[0].answer.length,6);assert.equal(evaluateObjective({...selected[4].subtasks[0],answer_mode:'match'},selected[4].subtasks[0].answer),'correct');assert.equal(selected[8].subtasks.length,5);
assert.deepEqual(auditNineStepLessons(pack),{core:1,dialogue:1,questionAudio:1,missingDialogue:[],sixPair:1,fiveRecall:1,reviewOnly:0});
const clone=x=>JSON.parse(JSON.stringify(x));
const review=clone(pack);for(const e of review.lessons[0].exercises.slice(1,4)){delete e.term_cs;delete e.term_mn}const restored=selectDraftLesson(inspectLessonPack(review),id).steps;assert.equal(restored[4].answer.length,3);assert.equal(restored[8].subtasks.length,3);
const bad=clone(pack);bad.lessons[0].exercises.splice(7,1);assert.ok(inspectLessonPack(bad).issues.some(s=>s.startsWith('core-sequence:')));
const missing=clone(pack);delete missing.lessons[0].exercises[7].question_cs;assert.deepEqual(auditNineStepLessons(missing).missingDialogue,[id]);
assert.deepEqual(cleanCardPairs([{cs:' Ahoj ',mn:'Сайн уу'},{cs:'Ahoj',mn:'Сайн уу'},{cs:'',mn:'x'}]),[{cs:'Ahoj',mn:'Сайн уу'}]);
console.log('PASS nine-step projection and card dedupe');

import {courseReferenceIds,courseAudioCoverage,findCourseAudio} from '../public/cesky-reading-uiux/lesson-audio-store.mjs';
const aq=new Map([['a',{id:'a',text_cs:'Ahoj!',kind:'sentence'}],['b',{id:'b',text_cs:'Čau!',kind:'sentence'}],['p',{id:'p',text_cs:'Ahoj!',kind:'phoneme_manual'}],['x',{id:'x',text_cs:'Čau!',kind:'sentence'}]]);
assert.deepEqual(courseReferenceIds(aq,[],'Ahoj!'),['a']);
assert.deepEqual(courseReferenceIds(aq,[],'Čau!'),[]);
assert.deepEqual(courseReferenceIds(aq,[],'Ahoj'),[]);
assert.deepEqual(courseReferenceIds(aq,['b'],'Čau!'),['b']);
const ap={file:new Blob(['123']),start:0,entries:[{id:'a',text_cs:'Ahoj!',voice:'cs-CZ-Chirp3-HD-Sulafat',status:'GENERATED_TECHNICAL_CHECK_ONLY',offset:0,size:3},{id:'b',text_cs:'WRONG',voice:'cs-CZ-Chirp3-HD-Iapetus',status:'GENERATED_TECHNICAL_CHECK_ONLY'},{id:'p',text_cs:'Ahoj!',voice:'cs-CZ-Chirp3-HD-Sulafat',status:'GENERATED_TECHNICAL_CHECK_ONLY'}]};
assert.deepEqual(courseAudioCoverage(ap,aq),{matched:1,requests:4,unmatched:3});assert.equal(courseAudioCoverage(null,aq),null);
assert.equal(findCourseAudio(ap,aq,['a'],'Ahoj!').id,'a');assert.equal(findCourseAudio(ap,aq,['b'],'Čau!'),null);assert.equal(findCourseAudio(ap,aq,['p'],'Ahoj!'),null);
console.log('PASS exact course audio IDs and installed coverage');

import {dictionaryEntries,searchDictionary} from '../public/cesky-reading-uiux/course-dictionary.mjs';
const dict=dictionaryEntries({lessons:[{id:'A0-M02-L01',exercises:[{term_cs:'alternativa',term_mn:'өөр хувилбар',cs:'Jiná alternativa.',mn:'Өөр хувилбар.'},{term_cs:'Alternativa',term_mn:'сонголт'},{term_cs:'alternativa',term_mn:'өөр хувилбар'},{term_cs:'Čau',term_mn:'сайн уу'}]}]});
const alt=dict.find(e=>e.cs==='alternativa');assert.equal(alt.senses.length,2);assert.equal(alt.senses[0].examples.length,1);
assert.equal(searchDictionary(dict,'cau','term')[0].cs,'Čau');assert.equal(searchDictionary(dict,'сонголт','term')[0].cs,'alternativa');assert.equal(searchDictionary(dict,'','phrase').length,1);
console.log('PASS grouped dictionary senses and ranked search');

import {alignCourseSpeech,alignSpeech} from '../public/cesky-reading-uiux/private-lesson-ui.mjs';
for(const [target,heard,valid] of [
 ['Ahoj!','ahoj ahoj',true],['Ahoj!','AHOJ',true],['Ahoj!','ahoj ahoj ahoj',true],
 ['Dobrý den','dobrý den dobrý den',true],['Dobrý den','dobrý',false],
 ['Dobrý den','den dobrý',false],['Ahoj!','ahoj kočka',false],['Dobrý den','dobrý den ahoj',false],
 ['Dobrý den','dobry den',false],['Ahoj!','',false],['Ahoj!','kočka',false],
 ['ano ano','ano',false],['ano ano','ano ano',true],['Dobrý den','dobrý den dobrý',false]
])assert.equal(alignCourseSpeech(target,heard).exact,valid,JSON.stringify([target,heard]));
assert.deepEqual(alignCourseSpeech('Ahoj!','ahoj ahoj').matched,[0]);
assert.equal(alignSpeech('Ahoj!','ahoj ahoj').exact,false,'Alphabet strict evaluator unchanged');
console.log('PASS repeated complete course utterance and strict wrong/missing words');
