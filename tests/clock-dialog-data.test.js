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
