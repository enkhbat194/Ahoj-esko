// Private draft input adapter; never fetches or publishes the corpus.
const CORE = ['E06','E06','E06','E06','E10','E14','E15','E19','E23'];
const SCREENS = {E06:'listen-repeat',E10:'match',E14:'gap',E15:'order',E19:'dialogue',E23:'recall'};
const sameBag = (a,b) => Array.isArray(a)&&Array.isArray(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export function inspectLessonPack(pack) {
  if (pack?.schema !== 'AHOJ_PHASE4_COMPATIBLE_WITH_SOURCE_LOOKUP' || !Array.isArray(pack.lessons) || !Array.isArray(pack.audio_queue)) throw new Error('Unsupported lesson data contract');
  const issues=[], lessons=new Map(), exercises=new Set(), audio=new Map();
  for (const a of pack.audio_queue) {
    if (!a.id || audio.has(a.id)) issues.push('audio-id:'+a.id);
    audio.set(a.id,a);
  }
  let core=0, alphabet=0, recall=0;
  function checkAudio(e) {
    for (const id of [...(e.audio_ids??[]), ...(e.word_audio_id?[e.word_audio_id]:[])]) if (!audio.has(id)) issues.push('missing-audio:'+e.id+':'+id);
  }
  for (const l of pack.lessons) {
    if (!l.id || lessons.has(l.id)) issues.push('lesson-id:'+l.id);
    lessons.set(l.id,l);
    if (!Array.isArray(l.exercises)) {issues.push('missing-exercises:'+l.id);continue;}
    const special=Array.isArray(l.alphabet)&&l.alphabet.length>0;
    if (special) alphabet++; else {core++; if (l.exercises.length!==9 || l.exercises.some((e,i)=>e.step!==i+1||e.exercise_id!==CORE[i])) issues.push('core-sequence:'+l.id);}
    for (const e of l.exercises) {
      if (!e.id || exercises.has(e.id)||e.lesson_id!==l.id) issues.push('exercise-id:'+e.id);
      exercises.add(e.id); checkAudio(e);
      if(e.answer_mode==='single_choice'&&(!Array.isArray(e.options)||!e.options.includes(e.answer))) issues.push('choice:'+e.id);
      if(e.answer_mode==='order'&&!sameBag(e.tokens,e.answer)) issues.push('order:'+e.id);
      if(e.answer_mode==='match') for (const p of e.subtasks?.length?e.subtasks:[e]) {
        if(!Array.isArray(p.answer)||!sameBag(p.left,p.answer.map(x=>x.cs))||!sameBag(p.right,p.answer.map(x=>x.mn))) issues.push('match:'+p.id);
      }
      for (const p of e.subtasks??[]) checkAudio(p);
      if(!special&&e.exercise_id==='E23') {
        const expected=l.exercises.slice(1,4).map(x=>x.expected_cs);
        const parts=e.subtasks??[]; recall+=parts.length;
        if(parts.length!==expected.length||parts.some((p,i)=>p.expected_cs!==expected[i]||!p.prompt_mn||p.display_policy!=='MN_ONLY_CS_ON_REQUEST')) issues.push('recall:'+e.id);
      }
    }
  }
  return {issues,counts:{lessons:lessons.size,core,alphabet,exercises:exercises.size,recall,audio:audio.size},lessons,audio,releaseReady:false};
}

export function prepareNineSteps(exercises){
 const steps=exercises.map(e=>({...e,screen:SCREENS[e.exercise_id]})),focus=steps.slice(1,4);
 const pairs=[...focus.map(e=>({cs:e.term_cs,mn:e.term_mn})),...focus.map(e=>({cs:e.cs,mn:e.mn}))];
 const complete=pairs.length===6&&pairs.every(p=>typeof p.cs==='string'&&p.cs.trim()&&typeof p.mn==='string'&&p.mn.trim())&&new Set(pairs.map(p=>p.cs)).size===6&&new Set(pairs.map(p=>p.mn)).size===6;
 if(complete){
  const e=steps[4],left=[2,5,0,4,1,3].map(i=>pairs[i].cs),right=[4,1,3,0,5,2].map(i=>pairs[i].mn);
  steps[4]={...e,left,right,answer:pairs,subtasks:[{id:e.subtasks?.[0]?.id||e.id,left,right,answer:pairs}]};
  const r=steps[8],words=focus.slice(0,2).map((f,i)=>({id:r.id+'-WORD'+(i+1),prompt_mn:f.term_mn,expected_cs:f.term_cs,audio_ids:f.word_audio_id?[f.word_audio_id]:[],display_policy:'MN_ONLY_CS_ON_REQUEST'}));
  if(r.subtasks?.length===3)steps[8]={...r,subtasks:[...words,...r.subtasks]};
 }
 return steps;
}
export function auditNineStepLessons(pack){
 const report={core:0,dialogue:0,questionAudio:0,missingDialogue:[],sixPair:0,fiveRecall:0,reviewOnly:0};
 const audio=new Map((pack.audio_queue||[]).map(a=>[a.id,a]));
 for(const l of pack.lessons||[]){
  if(l.alphabet?.length)continue;report.core++;
  const e=l.exercises?.[7];
  if(e?.exercise_id==='E19'&&[e.scenario_mn,e.question_cs,e.expected_cs||e.answer_cs].every(v=>typeof v==='string'&&v.trim())){report.dialogue++;if(e.audio_ids?.some(id=>audio.get(id)?.text_cs===e.question_cs))report.questionAudio++}else report.missingDialogue.push(l.id);
  if(l.exercises?.length===9&&l.exercises.every((v,i)=>v.exercise_id===CORE[i])){const s=prepareNineSteps(l.exercises);if(s[4].subtasks?.length===1&&s[4].subtasks[0].answer?.length===6)report.sixPair++;else report.reviewOnly++;if(s[8].subtasks?.length===5)report.fiveRecall++}
 }
 return report;
}

// Existing alphabet route stays separate. No learner mastery is written here.
export function selectDraftLesson(index,id) {
  if(index.issues.length) throw new Error('Invalid lesson pack');
  const lesson=index.lessons.get(id);
  if(!lesson) throw new Error('Unknown lesson ID');
  if(lesson.alphabet?.length) return {kind:'existing-alphabet-route',id};
  return {kind:'private-draft',id,objective_mn:lesson.objective_mn,steps:prepareNineSteps(lesson.exercises)};
}
// Objective checks only. Speech requires a separate verified assessment service.
export function evaluateObjective(exercise,response) {
  switch(exercise.answer_mode) {
    case 'single_choice': return response===exercise.answer?'correct':'retry';
    case 'order': return JSON.stringify(response)===JSON.stringify(exercise.answer)?'correct':'retry';
    case 'match': {
      const a=exercise.answer;
      return Array.isArray(a)&&Array.isArray(response)&&sameBag(response.map(x=>JSON.stringify([x.cs,x.mn])),a.map(x=>JSON.stringify([x.cs,x.mn])))?'correct':'retry';
    }
    default: return 'assessment-required';
  }
}
