import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {clockExpressions} from '../modules/free-clock-model.js';
import {voiceClip,spokenTextKey} from '../modules/free-clock-audio.js';

const root=new URL('../medien/freie-uhr/',import.meta.url);
const index=JSON.parse(await readFile(new URL('index.json',root),'utf8'));
assert.equal(index.version,1);
assert.equal(index.source,'uhrzeit-rc10-stimme27');
const expected=new Set();let rows=0;
for(let h=0;h<24;h++)for(let m=0;m<60;m++)for(const {text} of clockExpressions(h,m)){
 ++rows;const name=index.byText[spokenTextKey(text)];
 assert.ok(voiceClip(index,text),'Missing recording for '+text);
 expected.add(name);
}
assert.equal(rows,4442);assert.equal(expected.size,3674);
assert.deepEqual((await readdir(root)).sort(),['index.json',...expected].sort());
for(const name of expected){
 const p=new URL(name,root);assert.ok((await stat(p)).size>1000);
 const head=(await readFile(p)).subarray(0,3);
 assert.ok(head.toString()==='ID3'||(head[0]===0xff&&(head[1]&0xe0)===0xe0),name);
}
assert.equal(index.byText['acht uhr acht'],'clock-0488.mp3');
assert.equal(index.byText['acht nach acht'],'clock-v-0984.mp3');
assert.equal(index.byText['acht nach acht morgens'],'clock-v-0985.mp3');
console.log('PASS: 1.440 Uhrzeiten, 4.442 Sprechweisen, 3.674 vorhandene Originalaufnahmen (MP3-Webkonvertierung).');
