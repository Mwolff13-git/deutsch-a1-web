import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadClockDialogData,validateClockDialogData} from '../tools/validate-clock-dialog-data.mjs';
const [data,course,google]=loadClockDialogData();
const check=d=>validateClockDialogData(d,course,google,{verifyLocal:false});
test('approved dataset includes all tiered ordinary-course dialogues and messages',()=>{
 const result=check(data);
 assert.ok(result.stimuli>=13);
 assert.ok(result.questions>=29);
 assert.ok(result.levels.every(n=>n>=4));
});
for(const [name,mutate] of [
 ['unverified audio URL',x=>x.stimuli[0].audio.normal.url='https://example.test/file.wav'],
 ['altered hash',x=>x.stimuli[0].audio.normal.sha256='a'.repeat(64)],
 ['missing audio',x=>delete x.stimuli[0].audio.normal],
 ['provenance changed',x=>x.stimuli[0].source.reference='finder'],
 ['transcript changed',x=>x.stimuli[0].transcript.de+=' Änderung'],
 ['duplicate question',x=>x.stimuli[0].questions.push(x.stimuli[0].questions[0])],
 ['duplicate fact',x=>{x.stimuli[0].questions[1].factRole=x.stimuli[0].questions[0].factRole;}],
 ['duplicate answer',x=>x.stimuli[0].questions[0].options[1]=x.stimuli[0].questions[0].options[0]],
 ['invalid answer key',x=>x.stimuli[0].questions[0].correct=99],
 ['pending stimulus',x=>x.stimuli[0].pendingAudio=true],
 ['excluded source',x=>x.stimuli[0].id=course.excluded[0]]
]){
 test('rejects '+name,()=>{const changed=structuredClone(data);mutate(changed);assert.throws(()=>check(changed));});
}

const googleItem=d=>d.stimuli.find(i=>i.source.type==='google');
const courseItem=d=>d.stimuli.find(i=>i.source.type==='course');
test('all physical approved WAV files and content hashes match',()=>{
  const result=validateClockDialogData(data,course,google);
  assert.equal(result.stimuli,Object.keys(course.allowed).length+Object.keys(google.allowed).length);
});
test('rejects a valid-looking altered course answer',()=>{
  const x=structuredClone(data); const q=courseItem(x).questions[0];
  q.correct=(q.correct+1)%q.options.length;
  assert.throws(()=>check(x),/reviewed questions mismatch/);
});
test('rejects omitted course question',()=>{
  const x=structuredClone(data); courseItem(x).questions.pop();
  assert.throws(()=>check(x),/reviewed questions mismatch/);
});
test('rejects literal but wrong evidence for reviewed course question',()=>{
  const x=structuredClone(data); const i=courseItem(x); i.questions[0].evidenceDe=i.transcript.de;
  assert.throws(()=>check(x),/reviewed questions mismatch/);
});
test('rejects missing and nonliteral evidence',()=>{
  for(const missing of [true,false]){
    const x=structuredClone(data); const q=courseItem(x).questions[0];
    if(missing) delete q.evidenceDe; else q.evidenceDe='Die Uhr ist kaputt.';
    assert.throws(()=>check(x),/missing or nonliteral evidence/);
  }
});
if(Object.keys(google.allowed).length) {
 for(const [name,mutate,expected] of [
  ['omitted approved Google item',x=>x.stimuli=x.stimuli.filter(i=>i.id!==googleItem(x).id),/approved Google item missing/],
  ['missing Google fact map',x=>delete googleItem(x).facts,/missing Google fact map/],
  ['nonliteral Google fact quote',x=>googleItem(x).facts[0].quoteDe='Kein Originalzitat.',/missing or nonliteral fact quote/],
  ['changed Google fact',x=>googleItem(x).facts[0].value='00:00',/reviewed Google facts mismatch/],
  ['missing Google question fact id',x=>delete googleItem(x).questions[0].factId,/missing Google fact mapping/],
  ['unknown Google question fact id',x=>googleItem(x).questions[0].factId='no-fact',/missing Google fact mapping/],
  ['mismatched Google question fact role',x=>googleItem(x).questions[0].factRole='cancelled',/Google fact role mismatch/],
  ['valid-looking altered Google answer',x=>{const q=googleItem(x).questions[0];q.correct=(q.correct+1)%q.options.length;},/reviewed questions mismatch/],
  ['missing Google question evidence',x=>delete googleItem(x).questions[0].evidenceDe,/missing or nonliteral evidence/],
  ['wrong literal Google question evidence',x=>googleItem(x).questions[0].evidenceDe=googleItem(x).facts[0].quoteDe,/evidence does not match mapped fact/],
 ]){
   test('rejects '+name,()=>{const x=structuredClone(data);mutate(x);assert.throws(()=>check(x),expected);});
 }
}
