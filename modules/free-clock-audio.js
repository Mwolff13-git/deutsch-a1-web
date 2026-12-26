import {readClockJSON} from './clock-fetch.js?v=qa-clock-content-p1-20261226';
import {clockExpressions} from './free-clock-model.js?v=qa-clock-content-p1-20261226';
const catalogueURL=new URL('../medien/freie-uhr/index.json?v=rc10-v1',import.meta.url);
const mediaRoot=new URL('../medien/freie-uhr/',import.meta.url);
let catalogue;

export const spokenTextKey=text=>text.normalize('NFC').trim().toLowerCase();
export function voiceClip(index,text){
 const name=index?.byText?.[spokenTextKey(text)];
 return typeof name==='string'&&/^clock(?:-v|-alt)?-\d+\.mp3$/.test(name)?new URL(name,mediaRoot).href:null;
}
// Complete coverage is required before caching: the free dial and both dynamic
// rounds draw from the same reviewed 1,440 times / 3,674 distinct recordings.
export function validateClockAudioIndex(data){
 const byText=data?.byText;
 if(data?.version!==1||data.source!=='uhrzeit-rc10-stimme27'||!byText||typeof byText!=='object'||Array.isArray(byText))throw Error('invalid clock audio index');
 const expected=new Set();
 for(let hour=0;hour<24;hour++)for(let minute=0;minute<60;minute++)
  for(const {text} of clockExpressions(hour,minute))expected.add(spokenTextKey(text));
 if(Object.keys(byText).length!==expected.size)throw Error('incomplete clock audio index');
 const names=new Set();
 for(const key of expected){
  if(!Object.hasOwn(byText,key)||!voiceClip(data,key)||names.has(byText[key]))throw Error('invalid or incomplete clock audio index');
  names.add(byText[key]);
 }
 return Object.freeze({...data,byText:Object.freeze({...byText})});
}
export async function loadClockAudio(signal){
 if(signal?.aborted)throw Error('clock audio cancelled');
 if(catalogue)return catalogue;
 const data=await readClockJSON(catalogueURL,{signal,cache:'no-store'});
 if(signal?.aborted)throw Error('clock audio cancelled');
 catalogue=validateClockAudioIndex(data);
 return catalogue;
}
