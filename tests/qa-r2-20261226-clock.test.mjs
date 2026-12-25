import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const course=existsSync(new URL('../uhr/modules/clock-ui.js',import.meta.url));
const root=new URL(course?'../uhr/':'../',import.meta.url);
const mod=name=>import(new URL('modules/'+name,root));
const {makeClockDial}=await mod('free-clock-dial.js');
const {getLessonOrder,PRIMARY_CLOCK_LESSON_COUNT}=await mod('clock-packages.js');
const {validateContent}=await mod('clock-model.js');
const key=course?'a1-kurs:uhr:deutsch-a1-web.clock.v1':'deutsch-a1-web.clock.v1';
const read=url=>JSON.parse(readFileSync(fileURLToPath(url),'utf8'));
const registration=read(new URL('inhalte/module.json',root));
const library=read(new URL('medien/manifest.json',root));
const lessons=registration.modules[0].lessons.map(p=>read(new URL('inhalte/'+p,root)));
const sleep=()=>new Promise(r=>setTimeout(r,0));

class Element extends EventTarget{
 constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.own='';this.disabled=false;}
 get textContent(){return this.own+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 set textContent(value){this.own=value;this.children=[];}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='data-hand')this.dataset.hand=v;}
 hasAttribute(k){return Object.hasOwn(this.attrs,k);}
 removeAttribute(k){delete this.attrs[k];}
 append(...cs){this.children.push(...cs);for(const c of cs)if(c instanceof Element)c.parentNode=this;}
 replaceChildren(...cs){this.children=[];this.own='';this.append(...cs);}
 remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}
 after(c){const par=this.parentNode;par.children.splice(par.children.indexOf(this)+1,0,c);c.parentNode=par;}
 focus(){}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 find(pred){return this.all(pred)[0];}
 all(pred){return [...(pred(this)?[this]:[]),...this.children.flatMap(c=>c instanceof Element?c.all(pred):[])];}
 querySelectorAll(tag){return this.all(e=>e.tag===tag);}
 closest(s){return s==='[data-hand]'&&this.dataset.hand?this:null;}
 getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
 setPointerCapture(){}
}
function ev(svg,name,x,y,target=svg){
 const e=new Event(name);Object.assign(e,{pointerId:1,button:0,clientX:x,clientY:y});Object.defineProperty(e,'target',{value:target});
 svg.dispatchEvent(e);
}
test('M2-01: use final independent pointerup sample, also keep cancel and tap semantics',t=>{
 const before=globalThis.document;t.after(()=>{globalThis.document=before;});
 globalThis.document={createElementNS:(_,tag)=>new Element(tag)};
 let state={hour:9,minute:0},hand='minute';
 const {svg}=makeClockDial({readTime:()=>state,readHand:()=>hand,chooseHand:v=>hand=v,change:(hour,minute)=>state={hour,minute}});
 const hit=svg.find(n=>n.dataset.hand==='minute');
 ev(svg,'pointerdown',50,12,hit);ev(svg,'pointermove',90,50);assert.equal(state.minute,15);
 ev(svg,'pointerup',50,90);assert.deepEqual(state,{hour:9,minute:30});
 ev(svg,'pointerdown',50,90,hit);ev(svg,'pointermove',10,50);assert.equal(state.minute,45);
 ev(svg,'pointercancel',50,10);ev(svg,'pointerup',50,10);assert.equal(state.minute,45);
 state={hour:9,minute:0};hand='hour';ev(svg,'pointerdown',50,17,hit);ev(svg,'pointerup',50,17,hit);
 assert.deepEqual(state,{hour:0,minute:0});assert.equal(hand,'hour');
});
test('M2-02: exact primary 14 IDs, irrespective of registration order; reject valid-looking partial and substitution',()=>{
 assert.equal(PRIMARY_CLOCK_LESSON_COUNT,14);
 assert.deepEqual(getLessonOrder(lessons).map(i=>lessons[i].id),getLessonOrder([...lessons].reverse()).map(i=>[...lessons].reverse()[i].id));
 for(const array of [lessons.slice(0,13),lessons.slice(0,1),[...lessons.slice(0,13),{...lessons[13],id:'replacement-valid-id'}],[...lessons.slice(0,13),lessons[0]]]){
  // Original structural validator is intentionally reusable for small fixtures;
  // readiness requires the extra canonical roster validator.
  if(array[13]!==lessons[0])assert.deepEqual(validateContent({version:1,lessons:array},library),[]);
  assert.throws(()=>getLessonOrder(array),/incomplete primary/);
 }
});
async function fixture(t,{partial=false}={}){
 const globals=['document','window','fetch','localStorage','addEventListener','removeEventListener','indexedDB','performance'];
 const originals=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 t.after(()=>{for(const [k,d] of Object.entries(originals)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const page=new Element('main'),modeButtons=['learn','free','practice'].map(mode=>{const b=new Element('button');b.dataset.mode=mode;return b;});
 const doc=new EventTarget(),win=new EventTarget();let now=0,audio,denied=false,lockMode='hold',latch;
 const values=new Map(),fetches=[];
 const storage={
  getItem(k){if(denied&&k===key)throw Error('unavailable');return values.get(k)??null;},
  setItem(k,v){values.set(k,String(v));}
 };
 class Audio extends Element{
  constructor(){super('audio');this.duration=1;this.paused=true;this.currentTime=0;this.events={};}
  get currentSrc(){return this.src??'';}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  removeEventListener(name,fn){this.events[name]=(this.events[name]??[]).filter(f=>f!==fn);}
  emit(name){for(const fn of [...this.events[name]??[]])fn({isTrusted:true});}
  play(){this.paused=false;this.ended=false;this.emit('play');this.emit('playing');return Promise.resolve();}
  pause(){this.paused=true;}
  load(){}
  complete(){now+=1000;this.currentTime=this.duration;this.ended=this.paused=true;this.emit('timeupdate');this.emit('ended');}
 }
 Object.assign(doc,{body:new Element('body'),hidden:false,visibilityState:'visible',defaultView:win,querySelector:()=>page,querySelectorAll:()=>modeButtons,createElement:tag=>tag==='audio'?(audio=new Audio()):new Element(tag),createElementNS:(_,tag)=>new Element(tag)});
 win.localStorage=storage;
 const idb={open(){
  if(lockMode==='denied')throw Error('unavailable');
  const request={result:{close(){},transaction(){return {objectStore(){return {get(){latch={};return latch;}};}};}}};
  queueMicrotask(()=>request.onsuccess());return request;
 }};
 let primaryRequest=0;
 Object.assign(globalThis,{document:doc,window:win,localStorage:storage,addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),indexedDB:idb,
  fetch:async(url,options)=>{fetches.push([String(url),options.cache]);const json=read(url);if(String(url).endsWith('inhalte/module.json')&&++primaryRequest===1&&partial)json.modules[0].lessons.pop();return {ok:true,json:async()=>json};}});
 Object.defineProperty(globalThis,'performance',{value:{now:()=>now},writable:true,configurable:true});
 const ui=await import(new URL('modules/clock-ui.js?clock-test='+Math.random(),root));
 await ui.startup;
 const wait=async(predicate)=>{for(let i=0;i<120&&!predicate();i++)await sleep();assert.ok(predicate(),'waiting for observed DOM state');};
 const node=(tag,re)=>page.find(e=>e.tag===tag&&re.test(e.textContent));
 const btn=re=>node('button',re);
 const dispatch=(type,props={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(props))Object.defineProperty(e,k,{value:v,writable:true});win.dispatchEvent(e);return e;};
 const peer=(lessons,eventKey=key)=>{storage.setItem(key,JSON.stringify({version:1,lessons}));dispatch('storage',{key:eventKey});};
 const progress=()=>JSON.parse(values.get(key)??'{"lessons":{}}').lessons;
 return {doc,page,modeButtons,storage,fetches,wait,node,btn,peer,progress,dispatch,complete:()=>audio.complete(),setDenied:v=>denied=v,setLock:v=>{lockMode=v;latch=null;},getLatch:()=>latch,release:()=>latch.onsuccess()};
}
test('M2-02: production start rejects partial response; no-store retry opens exact roster',async t=>{
 const f=await fixture(t,{partial:true});
 await f.wait(()=>f.page.textContent.includes('Die Lektionen konnten nicht geladen werden'));
 assert.deepEqual(f.modeButtons.map(b=>b.disabled),[true,false,true]);
 f.btn(/Lektionen erneut laden/).click();
 await f.wait(()=>f.page.textContent.includes('Uhrzeit lernen'));
 assert.equal(f.page.all(e=>e.dataset.clockLessonId).length,14);
 assert.deepEqual(f.modeButtons.map(b=>b.disabled),[false,false,false]);
 const retry=f.fetches.slice(2);assert.equal(retry.length,16);assert.ok(retry.every(([,cache])=>cache==='no-store'));
});
test('S2-02/M2-03: mounted package/counter updates only; deferred, denied and exited answers do not lose or fake progress',async t=>{
 const f=await fixture(t);await f.wait(()=>f.page.textContent.includes('Uhrzeit lernen'));
 const box=f.page.find(e=>e.tag==='details');box.open=false;
 assert.match(f.page.textContent,/0\/3 versucht/);
 f.peer({'uhr-volle-stunden':{attempts:1,correct:1}},'unrelated');
 assert.match(f.page.textContent,/0\/3 versucht/);
 f.dispatch('focus');assert.match(f.page.textContent,/1\/3 versucht/);assert.equal(f.page.find(e=>e.tag==='details'),box);assert.equal(box.open,false);
 f.btn(/Zum Hörquiz/).click();assert.match(f.page.textContent,/1 von 1 Hörfragen richtig/);
 const choice=f.page.find(e=>e.className==='choices').children[0];assert.ok(choice.disabled);
 f.peer({'uhr-volle-stunden':{attempts:2,correct:2}});
 assert.match(f.page.textContent,/2 von 2 Hörfragen richtig/);assert.equal(f.page.find(e=>e.className==='choices').children[0],choice);assert.ok(choice.disabled);
 f.setDenied(true);f.dispatch('focus');assert.match(f.page.textContent,/Lernstand gerade nicht verfügbar/);
 f.setDenied(false);f.dispatch('pageshow',{persisted:false});assert.match(f.page.textContent,/2 von 2 Hörfragen richtig/);
 f.btn(/^Anhören/).click();f.complete();assert.equal(choice.disabled,false);
 const correct=f.btn(new RegExp('^'+lessons[0].time+'$'));
 assert.ok(correct);
 f.setLock('hold');correct.click();await f.wait(()=>!!f.getLatch());
 assert.match(f.page.textContent,/Antwort wird gespeichert/);assert.ok(f.modeButtons.every(b=>b.disabled));
 const other=f.btn(/^Lektion 2 ·/);assert.ok(other.disabled);other.dispatchEvent(new Event('click'));f.modeButtons[1].dispatchEvent(new Event('click'));
 assert.match(f.page.textContent,/Übung 1 \/ 14/);
 assert.equal(f.dispatch('beforeunload',{returnValue:true}).defaultPrevented,true);
 f.release();await f.wait(()=>f.page.textContent.includes('Frage abgeschlossen.'));
 assert.match(f.page.textContent,/3 von 3 Hörfragen richtig/);assert.equal(f.progress()['uhr-volle-stunden'].attempts,3);
 assert.equal(other.disabled,false);assert.equal(f.dispatch('beforeunload',{returnValue:true}).defaultPrevented,false);
 f.btn(/Frage wiederholen/).click();f.btn(/^Anhören/).click();f.complete();
 f.setLock('denied');f.btn(new RegExp('^'+lessons[0].time+'$')).click();await f.wait(()=>f.page.textContent.includes('Frage beantwortet. Antwort nicht gespeichert'));
 assert.ok(f.modeButtons.every(b=>!b.disabled));assert.equal(f.progress()['uhr-volle-stunden'].attempts,3);
 f.peer({'uhr-volle-stunden':{attempts:4,correct:4}});assert.match(f.page.textContent,/4 von 4 Hörfragen richtig \(Antwort nicht gespeichert\)/);
 f.btn(/Frage wiederholen/).click();f.btn(/^Anhören/).click();f.complete();f.setLock('hold');
 f.btn(new RegExp('^'+lessons[0].time+'$')).click();await f.wait(()=>!!f.getLatch());
 if(course){f.doc.body.setAttribute('data-exam-blocked','');f.dispatch('focus');}
 else f.dispatch('pagehide');
 f.release();await sleep();assert.equal(f.progress()['uhr-volle-stunden'].attempts,4);
 assert.equal(f.dispatch('beforeunload',{returnValue:true}).defaultPrevented,false);
 if(!course){
  f.dispatch('pageshow',{persisted:true});
  assert.ok(f.modeButtons.every(b=>!b.disabled));assert.match(f.page.textContent,/4 von 4 Hörfragen richtig/);
 }
});
