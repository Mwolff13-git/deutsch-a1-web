import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateClockAudioIndex} from '../modules/free-clock-audio.js';
import {makeTimePool,selectTimeRound} from '../modules/clock-practice-model.js';
import {loadClockDialogData,validateClockDialogData} from '../tools/validate-clock-dialog-data.mjs';

const clockRoot=new URL('../',import.meta.url);
const raw=await readFile(new URL('medien/freie-uhr/index.json',clockRoot));
const index=JSON.parse(raw);

test('M04: exact 3,674 mappings validated, incomplete and malformed maps rejected',()=>{
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'f263daf82fdcf8a966f70daa558f95f2575d06ef');
 assert.equal(Object.keys(validateClockAudioIndex(index).byText).length,3674);
 const partial={version:1,source:index.source,byText:{'null uhr':index.byText['null uhr']}};
 assert.throws(()=>validateClockAudioIndex(partial),/incomplete clock audio index/);
 for(const mutate of [
   x=>delete x.byText['null uhr'],
   x=>{delete x.byText['null uhr'];x.byText['invented']='clock-99999.mp3'},
   x=>x.byText['null uhr']='../private.mp3',
   x=>x.byText['null uhr']=x.byText['eins'],
   x=>x.source='unreviewed',
 ]){const altered=structuredClone(index);mutate(altered);assert.throws(()=>validateClockAudioIndex(altered));}
 for(const level of [1,2,3])for(const mode of ['listen-set','time-expression']){
  const pool=makeTimePool(validateClockAudioIndex(index),level,mode);
  for(const count of [6,10])for(const seed of [.01,.2,.7,.99])assert.equal(selectTimeRound(pool,count,()=>seed).length,count);
 }
});

test('M04: a valid-looking partial HTTP response never populates cache; fresh retry succeeds',async t=>{
 const {loadClockAudio}=await import('../modules/free-clock-audio.js?qa-m04');
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 let calls=0;
 globalThis.fetch=async(_,options)=>{
  assert.equal(options.cache,'no-store');
  return Response.json(++calls===1?{version:1,source:index.source,byText:{'null uhr':index.byText['null uhr']}}:index);
 };
 await assert.rejects(loadClockAudio(),/incomplete clock audio index/);
 const recovered=await loadClockAudio();
 assert.deepEqual(recovered,index);
 assert.ok(Object.isFrozen(recovered.byText));
 assert.equal(await loadClockAudio(),recovered);
 assert.equal(calls,2);
});

test('M03: every item keeps its bound Chinese transcript, bilingual title, kind and learning level',()=>{
 const [data,course,google]=loadClockDialogData();
 assert.deepEqual(validateClockDialogData(data,course,google),{stimuli:23,questions:56,levels:[4,5,14]});
 for(const [mutate,expected] of [
  [i=>i.transcript.zh+='变更',/reviewed Chinese transcript mismatch/],
  [i=>i.title.zh+='新标题',/reviewed title mismatch/],
  [i=>i.title.de+=' geändert',/reviewed title mismatch/],
  [i=>i.kind=i.kind==='notice'?'dialogue':'notice',/reviewed kind mismatch/],
  [i=>i.level=i.level%3+1,/reviewed level mismatch/],
 ])for(let i=0;i<data.stimuli.length;i++){
  const changed=structuredClone(data);mutate(changed.stimuli[i]);
  assert.throws(()=>validateClockDialogData(changed,course,google,{verifyLocal:false}),expected);
 }
});
