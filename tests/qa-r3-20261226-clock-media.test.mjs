import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const course=existsSync(new URL('../uhr/modules/clock-ui.js',import.meta.url));
const root=new URL(course?'../uhr/':'../',import.meta.url);
const mod=name=>import(new URL('modules/'+name,root));
const read=url=>JSON.parse(readFileSync(fileURLToPath(url),'utf8'));
const key=course?'a1-kurs:uhr:deutsch-a1-web.clock.v1':'deutsch-a1-web.clock.v1';
const sleep=()=>new Promise(r=>setTimeout(r,0));

class Element extends EventTarget{
 constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.attrs={};this.own='';this.disabled=false;this.hidden=false;this.style={};this._value=undefined;}
 get textContent(){return this.own+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 set textContent(value){this.own=String(value??'');this.children=[];}
 get value(){return this._value??(this.tag==='select'?this.children[0]?.value:'')??'';}
 set value(v){this._value=String(v);}
 get lastChild(){return this.children.at(-1);}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='data-hand')this.dataset.hand=v;}
 hasAttribute(k){return Object.hasOwn(this.attrs,k);}
 removeAttribute(k){delete this.attrs[k];if(k==='src')this.src='';}
 append(...cs){this.children.push(...cs);for(const c of cs)if(c instanceof Element)c.parentNode=this;}
 replaceChildren(...cs){this.children=[];this.own='';this.append(...cs);}
 remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null;}
 after(c){const par=this.parentNode;par.children.splice(par.children.indexOf(this)+1,0,c);c.parentNode=par;}
 focus(){}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 find(pred){return this.all(pred)[0];}
 all(pred){return [...(pred(this)?[this]:[]),...this.children.flatMap(c=>c instanceof Element?c.all(pred):[])];}
 querySelectorAll(tags){return this.all(e=>tags.split(',').includes(e.tag));}
 getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
 setPointerCapture(){}
}
async function fixture(t){
 const globals=['document','window','fetch','localStorage','addEventListener','removeEventListener','indexedDB','performance'];
 const originals=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 t.after(()=>{for(const [k,d] of Object.entries(originals)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const page=new Element('main'),modeButtons=['learn','free','practice'].map(mode=>{const b=new Element('button');b.dataset.mode=mode;return b;});
 const doc=new EventTarget(),win=new EventTarget();let now=0;const players=[],values=new Map();
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))};
 class Audio extends Element{
  constructor(){super('audio');this.duration=1;this.paused=true;this.currentTime=0;this.events={};this.ended=false;this.playbackRate=1;}
  get currentSrc(){return this.src??'';}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  removeEventListener(name,fn){this.events[name]=(this.events[name]??[]).filter(f=>f!==fn);}
  emit(name){for(const fn of [...this.events[name]??[]])fn({isTrusted:true});}
  play(){this.paused=false;this.ended=false;this.emit('play');this.emit('playing');return Promise.resolve();}
  pause(){this.paused=true;this.emit('pause');}
  load(){}
  complete(){now+=1000;this.currentTime=this.duration;this.ended=this.paused=true;this.emit('timeupdate');this.emit('ended');}
 }
 Object.assign(doc,{body:new Element('body'),hidden:false,visibilityState:'visible',defaultView:win,querySelector:()=>page,querySelectorAll:()=>modeButtons,createElement:tag=>{if(tag!=='audio')return new Element(tag);const a=new Audio();players.push(a);return a;},createElementNS:(_,tag)=>new Element(tag)});
 win.localStorage=storage;
 Object.assign(globalThis,{document:doc,window:win,localStorage:storage,addEventListener:win.addEventListener.bind(win),removeEventListener:win.removeEventListener.bind(win),indexedDB:undefined,
  fetch:async url=>({ok:true,json:async()=>read(url)})});
 Object.defineProperty(globalThis,'performance',{value:{now:()=>now},writable:true,configurable:true});
 const ui=await import(new URL('modules/clock-ui.js?clock-r3='+Math.random(),root));
 await ui.startup;
 const wait=async(predicate)=>{for(let i=0;i<120&&!predicate();i++)await sleep();assert.ok(predicate(),'waiting for observed DOM state');};
 const node=(tag,re)=>page.find(e=>e.tag===tag&&re.test(e.textContent));
 const btn=re=>node('button',re);
 const hide=()=>{doc.hidden=true;doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));doc.hidden=false;doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'));};
 const progress=()=>values.get(key)??null;
 const latest=()=>players.at(-1);
 return {doc,page,modeButtons,wait,node,btn,hide,progress,players,latest};
}

test('R3M01: lesson visibility reports only interrupted playback; completed listening is still revoked for unanswered quiz',async t=>{
 const f=await fixture(t);await f.wait(()=>f.page.textContent.includes('Uhrzeit lernen'));
 const noAudio=f.page.textContent;
 f.hide();assert.equal(f.page.textContent,noAudio);
 f.btn(/^Normal anhören/).click();assert.equal(f.latest().paused,false);
 f.hide();assert.equal(f.latest().paused,true);assert.match(f.page.textContent,/Wiedergabe unterbrochen/);assert.equal(f.btn(/^Stopp/).disabled,true);
 f.btn(/^Normal anhören/).click();f.latest().complete();assert.match(f.page.textContent,/Audio vollständig abgespielt/);
 f.hide();assert.match(f.page.textContent,/Audio vollständig abgespielt/);assert.doesNotMatch(f.page.textContent,/Wiedergabe unterbrochen/);
 f.btn(/Zum Hörquiz/).click();
 const choice=f.page.find(e=>e.className==='choices').children[0];assert.ok(choice.disabled);
 f.btn(/^Anhören/).click();f.latest().complete();assert.equal(choice.disabled,false);
 f.hide();assert.equal(choice.disabled,true);assert.match(f.page.textContent,/noch einmal vollständig/);assert.doesNotMatch(f.page.textContent,/unterbrochen/);
 assert.equal(f.progress(),null);
});

test('R3M01: free dial keeps idle/completed states and stops/removes actual interrupted audio; replay still available',async t=>{
 const f=await fixture(t);
 f.modeButtons[1].click();await f.wait(()=>!!f.btn(/^Anhören/));
 const status=f.page.find(e=>e.className==='hint free-audio-status');assert.equal(status.textContent,'');
 f.hide();assert.equal(status.textContent,'');
 f.btn(/^Anhören/).click();assert.match(status.textContent,/Audio wird abgespielt/);
 const previous=f.latest();f.hide();assert.equal(previous.paused,true);assert.equal(previous.parentNode,null);assert.equal(f.btn(/^Stopp/).disabled,true);
 assert.match(status.textContent,/Wiedergabe unterbrochen/);
 const interrupted=status.textContent;f.hide();assert.equal(status.textContent,interrupted);
 f.btn(/^Anhören/).click();assert.notEqual(f.latest(),previous);f.latest().complete();assert.equal(status.textContent,'');
 f.hide();assert.equal(status.textContent,'');assert.equal(f.progress(),null);
});

test('R3M01: post-answer practice interrupted/replayed without score change; an ended replay never becomes interrupted',async t=>{
 const f=await fixture(t);await f.wait(()=>!f.modeButtons[2].disabled);f.modeButtons[2].click();
 f.page.find(e=>e.dataset.practiceMode==='time-expression').click();
 f.btn(/^Runde starten/).click();await f.wait(()=>!!f.btn(/^Antwort prüfen/));
 const before=f.page.find(e=>e.attrs.role==='status').textContent;
 f.hide();assert.equal(f.page.find(e=>e.attrs.role==='status').textContent,before);
 f.page.find(e=>e.className==='clock-option-list').children[0].click();f.btn(/^Antwort prüfen/).click();
 const feedback=f.page.find(e=>e.className==='feedback'),status=f.page.find(e=>e.attrs.role==='status'),answer=feedback.textContent;
 assert.equal(feedback.hidden,false);assert.match(status.textContent,/Aufgabe abgeschlossen/);
 f.hide();assert.match(status.textContent,/Aufgabe abgeschlossen/);
 f.btn(/^Audio anhören/).click();assert.match(status.textContent,/Audio läuft/);
 const previous=f.latest();f.hide();
 assert.match(status.textContent,/Wiedergabe unterbrochen/);assert.equal(previous.parentNode,null);assert.equal(previous.paused,true);
 assert.equal(f.btn(/^Stopp/).disabled,true);assert.equal(feedback.textContent,answer);assert.equal(f.btn(/^Antwort prüfen/).disabled,true);
 f.btn(/^Audio anhören/).click();f.latest().complete();assert.match(status.textContent,/Audio vollständig abgespielt/);
 f.hide();assert.match(status.textContent,/Audio vollständig abgespielt/);assert.equal(feedback.textContent,answer);
 f.btn(/^Weiter/).click();assert.match(f.page.textContent,/Aufgabe 2 \/ 6/);assert.equal(f.progress(),null);
});

test('R3 standalone release closure: every reachable local module shares the current content package 1 cache key', {skip:course}, ()=>{
 const html=readFileSync(new URL('index.html',root),'utf8');
 const token='qa-clock-content-p1-20261226';
 const entry=/<script type="module" src="\.\/modules\/([\w-]+\.js)\?v=([^"]+)"/.exec(html);
 assert.equal(entry?.[2],token);
 const visited=new Set();
 function walk(name){
  if(visited.has(name))return;
  visited.add(name);
  const text=readFileSync(new URL('modules/'+name,root),'utf8');
  for(const match of text.matchAll(/from\s+['"]\.\/([\w-]+\.js)(?:\?v=([^'"]+))?['"]/g)){
   assert.equal(match[2],token,name+' → '+match[1]);walk(match[1]);
  }
 }
 walk(entry[1]);assert.deepEqual([...visited].sort(),readdirSync(new URL('modules/',root)).filter(f=>f.endsWith('.js')).sort());
});
