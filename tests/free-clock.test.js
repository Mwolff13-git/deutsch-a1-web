import test from 'node:test';
import assert from 'node:assert/strict';
import {adjustTime,describeTime} from '../modules/free-clock-model.js';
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
