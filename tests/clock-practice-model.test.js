import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clockExpressions} from '../modules/free-clock-model.js';
import {timeMatches,makeTimePool,selectTimeRound,validateDialogueCatalogue,createPracticeRound} from '../modules/clock-practice-model.js';
import {getLessonOrder,CLOCK_PACKAGES} from '../modules/clock-packages.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const audio=read('medien/freie-uhr/index.json');
const lessons=read('inhalte/module.json').modules[0].lessons.map(p=>read('inhalte/'+p));
const data=read('inhalte/uhr-dialog-quiz.json');
test('four packages preserve every original ID exactly once and order lesson 13 before 12',()=>{
 const order=getLessonOrder(lessons);assert.equal(CLOCK_PACKAGES.length,4);assert.equal(order.length,14);
 assert.equal(new Set(order).size,14);assert.deepEqual(order.slice(10),[10,12,11,13]);
});
test('all dynamic time pools use exact indexed audio, unique goals, and unambiguous distractors',()=>{
 const rows=Array.from({length:1440},(_,t)=>clockExpressions(Math.floor(t/60),t%60));
 const normalized=s=>s.normalize('NFC').trim().toLowerCase();
 const meanings=new Map();
 rows.forEach((entries,t)=>entries.forEach(e=>{const key=normalized(e.text);if(!meanings.has(key))meanings.set(key,new Set());meanings.get(key).add(t);}));
 for(const mode of ['listen-set','time-expression'])for(const level of [1,2,3]){
  const pool=makeTimePool(audio,level,mode);
  assert.equal(new Set(pool.map(q=>q.target)).size,[0,96,336,1440][level]);
  for(const q of pool){
   assert.ok(audio.byText[normalized(q.text)]);assert.ok(!['dayEnd','regional'].includes(q.register));
   assert.ok(meanings.get(normalized(q.text)).has(q.target));
   if(q.format==='24h')assert.equal(meanings.get(normalized(q.text)).size,1);
   for(const other of q.distractors){assert.ok(!meanings.get(normalized(other)).has(q.target));}
   assert.equal(new Set(q.distractors.map(normalized)).size,q.distractors.length);
   if(mode==='time-expression')assert.equal(q.distractors.length,3);
  }
  for(const count of [6,10]){
   const sample=selectTimeRound(pool,count,()=>.42);
   assert.equal(sample.length,count);assert.equal(new Set(sample.map(q=>q.target)).size,count);
  }
 }
});
test('midnight, half day, confusion and invalid guesses',()=>{
 assert.ok(timeMatches(0,0,'24h'));assert.ok(!timeMatches(720,0,'24h'));
 assert.ok(timeMatches(19*60+30,7*60+30,'12h'));assert.ok(!timeMatches(19*60+30,7*60+30,'24h'));
 assert.ok(!timeMatches(7*60+25,7*60+35,'12h'));assert.ok(!timeMatches(1440,0,'12h'));
});
test('catalogue validates exact local paths and unique audio/question/fact IDs; score atomic and one-shot',()=>{
 const stimuli=validateDialogueCatalogue(data);assert.ok(stimuli.length>=12);
 const s=stimuli[0],r=createPracticeRound([s]),results=s.questions.map((_,i)=>i===0);
 assert.equal(r.submit(s.id,[true]),false);assert.equal(r.summary().answered,0);
 assert.equal(r.submit(s.id,results),true);assert.equal(r.submit(s.id,results.map(()=>true)),false);
 assert.equal(r.summary().correct,1);assert.equal(r.summary().complete,0);assert.equal(r.summary().answered,1);
 for(const mutate of [d=>d.stimuli[0].audio.normal.url='https://example.org/audio.wav',d=>d.stimuli.push(d.stimuli[0]),d=>d.stimuli[0].questions[1].factRole=d.stimuli[0].questions[0].factRole,d=>d.stimuli[0].questions[0].correct=99]){
  const copy=structuredClone(data);mutate(copy);assert.throws(()=>validateDialogueCatalogue(copy));
 }
});
test('new dialogue may have distinct confirmed facts and normal-only audio',()=>{
 const copy=structuredClone(data),s=copy.stimuli[0];
 delete s.audio.slow;
 s.questions.forEach((q,i)=>{q.factRole='confirmed';q.factId='fact-'+i;});
 assert.doesNotThrow(()=>validateDialogueCatalogue(copy));
 s.questions[1].factId=s.questions[0].factId;
 assert.throws(()=>validateDialogueCatalogue(copy));
 s.questions[1].factId='bad fact';
 assert.throws(()=>validateDialogueCatalogue(copy));
});
