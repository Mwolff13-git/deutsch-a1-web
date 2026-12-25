import test from 'node:test';
import assert from 'node:assert/strict';
import {adjustTime,describeTime,clockExpressions,setClockAngle} from '../modules/free-clock-model.js';
test('all 1440 selections produce unique correctly formatted digital times',()=>{
  const times=new Set();
  for(let h=0;h<24;h++)for(let m=0;m<60;m++){
    const r=describeTime(h,m);
    assert.equal(r.time,[h,m].map(n=>String(n).padStart(2,'0')).join(':'));
    assert.match(r.formal,/ Uhr/);assert.ok(r.period.zh);
    times.add(r.time);assert.equal(r.informal!==null,m%15===0);
  }
  assert.equal(times.size,1440);
});
test('minute stepping carries in both directions, including midnight',()=>{
  assert.deepEqual(adjustTime(23,59,1),{hour:0,minute:0});
  assert.deepEqual(adjustTime(0,0,-1),{hour:23,minute:59});
  assert.deepEqual(adjustTime(18,59,1),{hour:19,minute:0});
  assert.deepEqual(adjustTime(0,19,-60),{hour:23,minute:19});
  assert.deepEqual(adjustTime(23,57,60),{hour:0,minute:57});
});
test('correct German spellings and next-hour references',()=>{
  assert.equal(describeTime(1,0).formal,'ein Uhr');
  assert.equal(describeTime(21,21).formal,'einundzwanzig Uhr einundzwanzig');
  assert.equal(describeTime(13,1).formal,'dreizehn Uhr eins');
  assert.equal(describeTime(23,45).informal,'Viertel vor zwölf (abends)');
  assert.equal(describeTime(0,30).informal,'halb eins (nachts)');
});
test('model rejects invalid, coercive and fractional input',()=>{
  for(const [h,m] of [[24,0],[0,60],[-1,5],[NaN,0],['3',0],[5,8.5]])assert.throws(()=>describeTime(h,m),RangeError);
  assert.throws(()=>adjustTime(1,0,0.1),RangeError);
});

test('matches the original app registers and the selected example',()=>{
 assert.deepEqual(clockExpressions(8,8).map(x=>x.text),
  ['acht Uhr acht','acht nach acht','acht nach acht morgens']);
 assert.deepEqual(clockExpressions(20,8).map(x=>x.text),
  ['zwanzig Uhr acht','acht nach acht','acht nach acht abends']);
 for(const [h,m,phrase] of [[8,20,'zehn vor halb neun'],[8,25,'fünf vor halb neun'],
  [8,35,'fünf nach halb neun'],[8,40,'zehn nach halb neun'],[23,59,'eine Minute vor zwölf'],
  [8,15,'Viertel neun'],[8,45,'dreiviertel neun'],[0,0,'vierundzwanzig Uhr']]){
  assert.ok(clockExpressions(h,m).some(x=>x.text===phrase));
 }
 assert.ok(!clockExpressions(0,1).some(x=>x.register==='dayEnd'));
});
test('turning or tapping the dial preserves the other hand and keeps the day half',()=>{
 assert.deepEqual(setClockAngle(20,48,'hour',270,{tap:true}),{hour:21,minute:48});
 assert.deepEqual(setClockAngle(20,48,'hour',0,{tap:true}),{hour:12,minute:48});
 assert.deepEqual(setClockAngle(8,5,'minute',48),{hour:8,minute:8});
 assert.deepEqual(setClockAngle(8,5,'minute',-6),{hour:8,minute:59});
});

test('all rendered hand angles preserve their exact times; every numeral tap selects the intended hour',()=>{
 let exact=0,taps=0;
 for(let h=0;h<24;h++)for(let m=0;m<60;m++){
  assert.deepEqual(setClockAngle(h,m,'hour',(h%12+m/60)*30),{hour:h,minute:m});
  assert.deepEqual(setClockAngle(h,m,'minute',m*6),{hour:h,minute:m});
  exact++;
  for(let n=0;n<12;n++){assert.deepEqual(setClockAngle(h,m,'hour',n*30,{tap:true}),{hour:(h>=12?12:0)+n,minute:m});taps++;}
 }
 assert.equal(exact,1440);assert.equal(taps,17280);
 assert.deepEqual(setClockAngle(7,59,'hour',239.5),{hour:7,minute:59});
 assert.deepEqual(setClockAngle(11,45,'hour',352.5),{hour:11,minute:45});
 assert.deepEqual(setClockAngle(23,59,'hour',359.5),{hour:23,minute:59});
});
