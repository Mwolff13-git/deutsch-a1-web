import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeClockDial} from '../modules/free-clock-dial.js';
import {readProgress,recordAnswer,PROGRESS_KEY} from '../modules/clock-model.js';
import {validateDialogueCatalogue} from '../modules/clock-practice-model.js';
import {getLessonOrder,renderClockPackages} from '../modules/clock-packages.js';
import {clockStorageCoordinator as coordinate} from '../modules/clock-storage-coordination.js';

const doc=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const lessons=doc('inhalte/module.json').modules[0].lessons.map(p=>doc('inhalte/'+p));
const dialogue=doc('inhalte/uhr-dialog-quiz.json');
class Node{
 constructor(tag){this.tag=tag;this.attrs={};this.dataset={};this.listeners={};this.children=[];this.textContent='';}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='data-hand')this.dataset.hand=v;}
 append(...v){this.children.push(...v);}
 addEventListener(k,fn){this.listeners[k]=fn;}
 closest(selector){return selector==='[data-hand]'&&this.dataset.hand?this:null;}
 getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
 setPointerCapture(){}
 get text(){return this.textContent+this.children.map(x=>typeof x==='string'?x:x.text).join('');}
}
function withDoc(fn){
 const before=globalThis.document;
 globalThis.document={createElement:tag=>new Node(tag),createElementNS:(_,tag)=>new Node(tag)};
 try{return fn();}finally{globalThis.document=before;}
}
test('TM01: numeral taps honor selected hand, real drag chooses hit hand, stationary inner hit and cancellation safe',()=>withDoc(()=>{
 let state={hour:9,minute:0},hand='hour';
 const dial=makeClockDial({readTime:()=>state,readHand:()=>hand,chooseHand:v=>{hand=v;},change:(hour,minute)=>{state={hour,minute};}}),svg=dial.svg;
 const hit=name=>svg.children.find(c=>c.dataset?.hand===name);
 const ev=(name,x,y,target=svg)=>svg.listeners[name]({pointerId:1,button:0,clientX:x,clientY:y,target});
 // Actual painted minute hit through numeral 12: do not select it by down.
 ev('pointerdown',50,17,hit('minute'));assert.equal(hand,'hour');assert.deepEqual(state,{hour:9,minute:0});
 ev('pointerup',50,17,hit('minute'));assert.equal(hand,'hour');assert.deepEqual(state,{hour:0,minute:0});
 state={hour:21,minute:0};ev('pointerdown',50,17,hit('minute'));ev('pointerup',50,17,hit('minute'));
 assert.equal(hand,'hour');assert.deepEqual(state,{hour:12,minute:0});
 // Drag the actual minute hand with hour selected.
 state={hour:9,minute:0};ev('pointerdown',50,12,hit('minute'));ev('pointermove',83,50);ev('pointerup',83,50);
 assert.equal(hand,'minute');assert.deepEqual(state,{hour:9,minute:15});
 // Selected minute tap remains a dial position change.
 ev('pointerdown',50,83);ev('pointerup',50,83);assert.deepEqual(state,{hour:9,minute:30});
 // Coincident inner hand hit keeps the explicitly selected hand.
 state={hour:0,minute:0};hand='hour';ev('pointerdown',50,35,hit('minute'));ev('pointerup',50,35,hit('minute'));
 assert.equal(hand,'hour');assert.deepEqual(state,{hour:0,minute:0});
 state={hour:9,minute:0};ev('pointerdown',50,17,hit('minute'));ev('pointercancel',50,17);ev('pointerup',50,17);
 assert.equal(hand,'hour');assert.deepEqual(state,{hour:9,minute:0});
}));
test('TM02: strict complete roster rejects partial, empty, substitutions and shifted tier/question counts',()=>{
 const valid=validateDialogueCatalogue(dialogue);
 assert.equal(valid.length,23);assert.deepEqual([1,2,3].map(l=>valid.filter(s=>s.level===l).length),[4,5,14]);
 assert.equal(valid.reduce((n,s)=>n+s.questions.length,0),56);
 for(const mutate of [
  d=>{d.stimuli=[]},d=>{d.stimuli=d.stimuli.filter(s=>s.level===3).slice(0,1)},d=>{d.stimuli.pop()},
  d=>{d.stimuli[0].id='replacement'},d=>{d.stimuli[0].level=1},
  d=>{d.stimuli[0].questions.pop()}
 ]){const d=structuredClone(dialogue);mutate(d);assert.throws(()=>validateDialogueCatalogue(d));}
});
const raw=JSON.stringify({version:1,lessons:{'halb-acht':{attempts:7,correct:6}}});
test('TM03/UI07: one strict read preserves transiently unreadable or malformed/future raw and reports unavailable, not zero',()=>{
 let value=raw,reads=0,writes=0;
 const fake={getItem(){if(++reads===1)throw Error('transient');return value;},setItem(_,v){writes++;value=v;}};
 assert.deepEqual(recordAnswer(fake,'uhr-volle-stunden',true),{progress:null,saved:false});
 assert.equal(reads,1);assert.equal(writes,0);assert.equal(value,raw);
 assert.equal(readProgress(fake).lessons['halb-acht'].attempts,7);
 for(const bad of ['{',JSON.stringify({version:2,lessons:{}}),JSON.stringify({version:1,lessons:{'halbe-stunde':{attempts:2,correct:1}}}),JSON.stringify({version:1,lessons:{'halb-acht':{attempts:2,correct:3}}}),JSON.stringify({version:1,lessons:{'halb-acht':{attempts:1,correct:0,extra:true}}})]){
  value=bad;assert.equal(readProgress(fake),null);assert.equal(recordAnswer(fake,'halb-acht',true).saved,false);assert.equal(value,bad);
 }
 assert.equal(writes,0);
 value=null;assert.deepEqual(Object.keys(readProgress(fake).lessons),[]);assert.equal(recordAnswer(fake,'halb-acht',true).saved,true);assert.equal(writes,1);
 value=raw;const denied={getItem:()=>raw,setItem(){throw Error('quota');}};
 const result=recordAnswer(denied,'halb-acht',false);assert.equal(result.saved,false);assert.equal(result.progress.lessons['halb-acht'].attempts,7);
});
test('TM03: package progress never prints false zero when storage unavailable',()=>withDoc(()=>{
 const root=renderClockPackages({catalogue:lessons,lessonIndex:0,progress:null,onChoose(){}});
 assert.match(root.text,/Lernstand nicht verfügbar/);assert.match(root.text,/暂时无法读取学习进度/);assert.doesNotMatch(root.text,/0\/\d+ versucht/);
 const healthy=renderClockPackages({catalogue:lessons,lessonIndex:0,progress:readProgress({getItem:()=>null}),onChoose(){}});
 assert.match(healthy.text,/0\/3 versucht/);
}));
// Model a real IndexedDB readwrite store's exclusive latch: requests from a
// second tab queue while A's synchronous storage callback is executing.
function dbArbiter(){
 const queue=[];let busy=false;
 function pump(){if(busy||!queue.length)return;busy=true;queueMicrotask(()=>{try{queue.shift().onsuccess();}finally{busy=false;pump();}});}
 return {open(){const request={result:{close(){},transaction(){return {objectStore(){return {get(){const latch={};queue.push(latch);pump();return latch;}};}};}}};queueMicrotask(()=>request.onsuccess());return request;}};
}
test('TM04: coordinated concurrent distinct/same-ID writes preserve both answers; no lock no write',async()=>{
 const idb=dbArbiter(),lockA=coordinate(idb),lockB=coordinate(idb);
 let value=raw,second,launch=true;
 const b={getItem:()=>value,setItem(_,v){value=v;}};
 const a={getItem(){const prior=value;if(launch){launch=false;second=lockB(()=>recordAnswer(b,'uhr-unterwegs',false));}return prior;},setItem(_,v){value=v;}};
 const one=await lockA(()=>recordAnswer(a,'halb-acht',true));const two=await second;
 assert.ok(one.saved&&two.saved);let snap=readProgress(b);assert.deepEqual(snap.lessons['halb-acht'],{attempts:8,correct:7});assert.deepEqual(snap.lessons['uhr-unterwegs'],{attempts:1,correct:0});
 const [a2,b2]=await Promise.all([lockA(()=>recordAnswer(b,'halb-acht',true)),lockB(()=>recordAnswer(b,'halb-acht',false))]);
 assert.ok(a2.saved&&b2.saved);snap=readProgress(b);assert.deepEqual(snap.lessons['halb-acht'],{attempts:10,correct:8});
 const denied=await coordinate({open(){throw Error('unavailable');}})(()=>assert.fail('uncoordinated write'));
 assert.equal(denied.ok,false);
});
test('TM05: canonical 14 ordered lesson identities with unchanged underlying IDs',()=>{
 const ordered=getLessonOrder(lessons).map(i=>lessons[i].id);
 assert.equal(ordered.length,14);assert.equal(new Set(ordered).size,14);assert.equal(ordered[11],'uhr-unterwegs');assert.equal(ordered[12],'uhr-regional');
 const ui=readFileSync(new URL('../modules/clock-ui.js',import.meta.url),'utf8');
 assert.match(ui,/displayPosition=order.indexOf\(lessonIndex\)\+1/);
 assert.match(ui,/order.forEach\(\(index,position\)=>/);
 assert.match(ui,/if\(!correct&&typeof lesson.rule\?.de==='string'/);
 assert.match(ui,/feedback.append\(document.createElement\('br'\),dual\('span',lesson.rule.de,lesson.rule.zh,'lesson-rule'\)\)/);
 assert.equal(PROGRESS_KEY,'deutsch-a1-web.clock.v1');
 assert.ok(lessons.every(x=>x.rule?.de&&x.rule?.zh));
});
