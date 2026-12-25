import test from 'node:test';
import assert from 'node:assert/strict';
import {validateContent,createListeningGate,readProgress,recordAnswer,PROGRESS_KEY} from '../modules/clock-model.js';

const valid = {version:1,lessons:[
  {id:'halb-acht',time:'07:30',de:'halb acht',zh:'七点半',options:['07:30','08:30'],audio:{normal:'halb-normal',slow:'halb-slow'}},
  {id:'viertel-vor-acht',time:'07:45',de:'Viertel vor acht',zh:'差一刻八点',options:['08:45','07:45'],audio:{normal:'viertel-normal'}}
]};
const manifest = {version:1,assets:{
  'halb-normal':{path:'medien/uhr/halb-normal.mp3'},
  'halb-slow':{path:'medien/uhr/halb-slow.mp3'},
  'viertel-normal':{path:'medien/uhr/viertel-normal.ogg'}
}};
test('two bilingual lessons validate; absent slow playback stays optional',()=>{
  assert.deepEqual(validateContent(valid,manifest),[]);
  const clone=structuredClone(valid);
  clone.lessons[1].audio.slow=null;
  assert.deepEqual(validateContent(clone,manifest),[]);
  clone.lessons[1].audio.slow='viertel-normal';
  assert.equal(validateContent(clone,manifest).length,1);
  clone.lessons[1].audio.slowRate=.82;
  assert.deepEqual(validateContent(clone,manifest),[]);
  clone.lessons[1].audio.slowRate=1;
  assert.equal(validateContent(clone,manifest).length,1);
});
test('rejects invalid IDs, duplicate options, invalid paths, unknown media and invalid manifests',()=>{
  const c=structuredClone(valid),m=structuredClone(manifest);
  c.lessons[0].options=['08:30','08:30'];
  c.lessons[0].audio.slow='invalid-slow';
  c.lessons[1].id=c.lessons[0].id;
  c.lessons[1].zh='wrong language';
  m.assets['viertel-normal'].path='medien/../secret.wav';
  m.assets['halb-slow'].path=m.assets['halb-normal'].path;
  assert.equal(validateContent(c,m).length,6);
  assert.ok(validateContent(null,null).length);
});
test('media byte/hash metadata checks and shipped duplicate paths',()=>{
 const m=structuredClone(manifest);
 m.assets['halb-slow'].bytes=-2;
 m.assets['viertel-normal'].sha256='X';
 assert.equal(validateContent(valid,m).length,2);
 m.assets['halb-slow'].bytes=20;
 m.assets['viertel-normal'].sha256='1'.repeat(64);
 assert.deepEqual(validateContent(valid,m),[]);
});
class Surface {
  handlers=new Map();
  addEventListener(k,f){if(!this.handlers.has(k))this.handlers.set(k,new Set());this.handlers.get(k).add(f);}
  removeEventListener(k,f){this.handlers.get(k)?.delete(f);}
  fire(k, trusted=true){for(const f of this.handlers.get(k)||[]) f({isTrusted:trusted});}
}
function prep(){
  const a=Object.assign(new Surface(),{duration:1.5,currentTime:0, currentSrc:'https://example.org/test.mp3',playbackRate:1,paused:true,ended:false});
  const doc=Object.assign(new Surface(),{visibilityState:'visible',hidden:false,defaultView:new Surface()});
  let clock=1000, current=true;
  const changes=[];
  const gate=createListeningGate(a,{document:doc,onChange:x=>changes.push(x),isCurrent:()=>current,now:()=>clock});
  return {a,doc,gate,changes,advance(ms){clock+=ms;},navigate(){current=false;}};
}
function start(x){x.a.paused=false;x.a.fire('play');x.a.fire('playing');}
function end(x,ms=1500,trusted=true){
  x.advance(ms);x.a.currentTime=x.a.duration;x.a.ended=true;x.a.paused=true;
  x.a.fire('timeupdate');x.a.fire('pause');x.a.fire('ended',trusted);
}
test('a complete, uninterrupted real playback with native ending pause unlocks once',()=>{
  const x=prep();start(x);assert.equal(x.gate.isUnlocked(),false);
  end(x);assert.equal(x.gate.isUnlocked(),true);
  assert.deepEqual(x.changes,[true]);
  x.gate.dispose();assert.equal(x.gate.isUnlocked(),false);
  assert.deepEqual(x.changes,[true,false]);
});
test('first loadstart before playing does not reject a correctly loaded clip',()=>{
  const x=prep();x.a.currentSrc='';x.a.paused=false;x.a.fire('play');
  x.a.currentSrc='https://example.org/test.mp3';x.a.fire('loadstart');x.a.fire('playing');
  end(x);
  assert.equal(x.gate.isUnlocked(),true);
});
test('no answer release after explicit stop, seek, rate change, error, abort, or an unresumed stall',()=>{
  for(const interruption of ['pause','seeking','seeked','ratechange','error','abort','waiting','emptied']){
    const x=prep();start(x);x.advance(500);x.a.currentTime=.5;
    x.a.fire('timeupdate');x.a.fire(interruption);
    end(x,1000);assert.equal(x.gate.isUnlocked(),false,interruption);
  }
});
function update(x, pos, ms) {
  x.advance(ms); x.a.currentTime=pos; x.a.fire('timeupdate');
}
test('an initial delay and two native rebuffering pauses resume and unlock only after all audio',()=>{
  const x=prep();x.a.paused=false;x.a.fire('play');
  x.advance(600);x.a.fire('waiting');x.a.fire('playing');
  update(x,.5,500);x.a.fire('waiting');
  update(x,.5,600);x.a.fire('waiting'); // repeated stalled notifications
  x.a.fire('playing');
  update(x,.95,450);x.a.fire('waiting');
  x.advance(700);x.a.fire('playing');
  assert.equal(x.gate.isUnlocked(),false);
  end(x,550);
  assert.equal(x.gate.isUnlocked(),true);
  assert.deepEqual(x.changes,[true]);
});
test('buffering time must not unlock if the remaining media is skipped or jumps during the stall',()=>{
  for(const cause of ['skim','ahead','behind','fake-wait','fake-resume']){
    const x=prep();start(x);update(x,.5,500);
    x.a.fire('waiting',cause!=='fake-wait');
    update(x,cause==='ahead'?1.1:cause==='behind'?.25:.5,1100);
    x.a.fire('playing',cause!=='fake-resume');
    end(x,cause==='skim'?40:1000);
    assert.equal(x.gate.isUnlocked(),false,cause);
  }
});
test('actual interruptions still invalidate during buffering even if full duration passes afterward',()=>{
  for(const cause of ['pause','seeking','ratechange','emptied','visibilitychange','pagehide']){
    const x=prep();start(x);update(x,.5,500);x.a.fire('waiting');x.advance(1200);
    if(cause==='visibilitychange'){x.doc.hidden=true;x.doc.fire(cause);x.doc.hidden=false;}
    else if(cause==='pagehide')x.doc.defaultView.fire(cause);
    else x.a.fire(cause);
    x.a.fire('playing');end(x,1000);
    assert.equal(x.gate.isUnlocked(),false,cause);
  }
});
test('no answer release after hiding, route switch, loading a different clip, artificial end or prematurely short run',()=>{
  for(const cause of ['hidden','route','different','fake','fast','explicit']){
    const x=prep(); start(x);
    if(cause==='hidden'){x.doc.hidden=true;x.doc.fire('visibilitychange');x.doc.hidden=false;}
    if(cause==='route')x.navigate();
    if(cause==='different')x.a.currentSrc='https://example.org/another.mp3';
    if(cause==='explicit')x.gate.invalidate();
    end(x,cause==='fast'?300:1500,cause!=='fake');
    assert.equal(x.gate.isUnlocked(),false,cause);
  }
});
test('later seeking revokes unlocked answer',()=>{
  const x=prep();start(x);end(x);
  x.a.fire('seeking');
  assert.deepEqual(x.changes,[true,false]);assert.equal(x.gate.isUnlocked(),false);
});
test('progress is isolated, counted once per call, and resilient to unavailable storage',()=>{
  const data=new Map([['another.project','intact']]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  assert.equal(recordAnswer(storage,'halb-acht',true).saved,true);
  assert.equal(recordAnswer(storage,'halb-acht',false).saved,true);
  assert.deepEqual(readProgress(storage).lessons['halb-acht'],{attempts:2,correct:1});
  assert.equal(data.get('another.project'),'intact');
  data.set(PROGRESS_KEY,'invalid JSON');
  assert.equal(readProgress(storage),null);
  assert.equal(recordAnswer(storage,'halb-acht',true).saved,false);
  assert.equal(data.get(PROGRESS_KEY),'invalid JSON');
  assert.equal(recordAnswer({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}},'halb-acht',true).saved,false);
  assert.equal(recordAnswer(storage,'constructor',true).saved,false);
});


const question = {de:'Wie lange?', zh:'多长时间？'};
const options = [{de:'15 Minuten', zh:'15 分钟'}, {de:'eine Stunde', zh:'一小时'}];
function generic(n = 1) {
  const lesson = {id:'textquiz-'+n,time:null,de:'eine Stunde',zh:'一小时',
    audio:{normal:'viertel-normal'},quiz:{question,options,correct:n % options.length}};
  return structuredClone(lesson);
}
test('both pilot time lessons and twelve extension fixtures validate together',()=>{
  const lessons=[...valid.lessons,...Array.from({length:12},(_,i)=>generic(i+1))];
  assert.deepEqual(validateContent({version:1,lessons},manifest),[]);
});
test('text quiz rejects invalid discriminator, fields, duplicate options and answer indexes',()=>{
  const bad = [
    l=>{delete l.time;},
    l=>{l.time='07:45';},
    l=>{l.options=['07:45','07:30'];},
    l=>{l.quiz=null;},
    l=>{l.quiz.question={de:' ',zh:'多长时间？'};},
    l=>{l.quiz.question.zh='English';},
    l=>{l.quiz.options=[];},
    l=>{l.quiz.options[0]=null;},
    l=>{l.quiz.options[0].zh='15';},
    l=>{l.quiz.options[0].de=' EINE   STUNDE ';},
    l=>{l.quiz.options[0].zh=' 一小时 ';},
    l=>{l.quiz.correct='1';},
    l=>{l.quiz.correct=1.5;},
    l=>{l.quiz.correct=-1;},
    l=>{l.quiz.correct=l.quiz.options.length;},
    l=>{l.audio.normal='missing';}
  ];
  for (const mutate of bad) {
    const l=generic();
    mutate(l);
    assert.ok(validateContent({version:1,lessons:[l]},manifest).length, mutate.toString());
  }
  const duplicate=generic(); duplicate.id=valid.lessons[0].id;
  assert.ok(validateContent({version:1,lessons:[...valid.lessons,duplicate]},manifest).length);
});
