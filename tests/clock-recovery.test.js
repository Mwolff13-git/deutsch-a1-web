import test from 'node:test';
import assert from 'node:assert/strict';
import {readClockJSON} from '../modules/clock-fetch.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {clockExpressions} from '../modules/free-clock-model.js';
import {voiceClip} from '../modules/free-clock-audio.js';

test('clock JSON timeout bounds both fetch and body; retry and cancellation are independent',async()=>{
 let firstSignal;
 await assert.rejects(readClockJSON('local',{timeoutMs:10,fetcher:(_,{signal})=>{firstSignal=signal;return new Promise(()=>{});}}),/timed out/);
 assert.equal(firstSignal.aborted,true);
 await assert.rejects(readClockJSON('local',{timeoutMs:10,fetcher:async()=>({ok:true,json:()=>new Promise(()=>{})})}),/timed out/);
 assert.deepEqual(await readClockJSON('local',{timeoutMs:100,fetcher:async()=>({ok:true,json:async()=>({ok:true})})}),{ok:true});
 const parent=new AbortController();let request;
 const pending=readClockJSON('local',{signal:parent.signal,timeoutMs:2000,fetcher:(_,{signal})=>{request=signal;return new Promise(()=>{});}});
 await Promise.resolve();parent.abort();
 await assert.rejects(pending,/cancelled/);assert.equal(request.aborted,true);
 let calls=0;
 await assert.rejects(readClockJSON('local',{signal:parent.signal,fetcher:()=>{calls++;}}),/cancelled/);
 assert.equal(calls,0);
});

test('audio index does not reuse a cancelled or failed pending promise and caches only successful live data',async()=>{
 const original=globalThis.fetch;
 try{
  const {loadClockAudio}=await import('../modules/free-clock-audio.js?test=cache-retry');
  let calls=0,firstSignal,lateBody;
  const data=JSON.parse(await readFile(new URL('../medien/freie-uhr/index.json',import.meta.url)));
  globalThis.fetch=async(_,{signal})=>{
   calls++;
   if(calls===1){firstSignal=signal;return {ok:true,json:()=>new Promise(resolve=>lateBody=resolve)};}
   if(calls===2)return {ok:false};
   if(calls===3)return {ok:true,json:async()=>({version:1,byText:[]})};
   return {ok:true,json:async()=>data};
  };
  const parent=new AbortController(),first=loadClockAudio(parent.signal);
  for(let i=0;i<20&&!lateBody;i++)await Promise.resolve();assert.ok(lateBody);
  parent.abort();await assert.rejects(first,/cancelled/);assert.equal(firstSignal.aborted,true);
  await assert.rejects(loadClockAudio(),/could not load/);
  await assert.rejects(loadClockAudio(),/invalid clock audio/);
  assert.deepEqual(await loadClockAudio(),data);lateBody({version:1,byText:{bad:'late'}});
  await Promise.resolve();assert.deepEqual(await loadClockAudio(),data);assert.equal(calls,4);
  await assert.rejects(loadClockAudio(parent.signal),/cancelled/);
 }finally{globalThis.fetch=original;}
});

test('all 4442 time expressions keep their exact original local MP3 index',async()=>{
 const raw=await readFile(new URL('../medien/freie-uhr/index.json',import.meta.url)),index=JSON.parse(raw);
 const git=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 assert.equal(git,'f263daf82fdcf8a966f70daa558f95f2575d06ef');
 const expectedRoot=new URL('../medien/freie-uhr/',import.meta.url).href;
 let count=0;const paths=new Set();
 for(let h=0;h<24;h++)for(let m=0;m<60;m++)for(const v of clockExpressions(h,m)){
  const clip=voiceClip(index,v.text);assert.ok(clip?.startsWith(expectedRoot),v.text);paths.add(clip);count++;
 }
 assert.equal(count,4442);assert.equal(paths.size,3674);
 assert.equal(voiceClip({byText:{x:'../private.mp3'}},'x'),null);
});

test('morning wording in both lesson records matches the documented recordings without changing score options',async()=>{
 const a=JSON.parse(await readFile(new URL('../inhalte/uhr/halb.json',import.meta.url)));
 const b=JSON.parse(await readFile(new URL('../inhalte/uhr/viertel-vor.json',import.meta.url)));
 const index=JSON.parse(await readFile(new URL('../medien/freie-uhr/index.json',import.meta.url)));
 for(const [l,id,time,text,recording,evening,options,clip] of [
  [a,'halb-acht','07:30','halb acht morgens','uhr-0730-normal','19:30',['07:00','08:30','07:30'],'clock-v-0908.mp3'],
  [b,'viertel-vor-acht','07:45','Viertel vor acht morgens','uhr-0745-normal','19:45',['07:45','07:15','08:15'],'clock-v-0938.mp3']
 ]){
  assert.equal(l.id,id);assert.equal(l.time,time);assert.equal(l.de,text);
  assert.deepEqual(l.audio,{normal:recording,slow:recording,slowRate:.82});
  assert.deepEqual(l.options,options);
  assert.equal(index.byText[text.toLowerCase()],clip);
  assert.ok(l.rule.de.toLowerCase().includes(text.toLowerCase())&&l.rule.de.includes(evening));
  assert.ok(l.rule.zh.includes('早上')&&l.rule.zh.includes('晚上'));
 }
});
