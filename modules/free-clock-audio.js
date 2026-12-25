import {readClockJSON} from './clock-fetch.js?v=app-clock-v2';
const catalogueURL=new URL('../medien/freie-uhr/index.json?v=rc10-v1',import.meta.url);
const mediaRoot=new URL('../medien/freie-uhr/',import.meta.url);
let catalogue;

export const spokenTextKey=text=>text.normalize('NFC').trim().toLowerCase();
export function voiceClip(index,text){
 const name=index?.byText?.[spokenTextKey(text)];
 return typeof name==='string'&&/^clock(?:-v|-alt)?-\d+\.mp3$/.test(name)?new URL(name,mediaRoot).href:null;
}
export async function loadClockAudio(signal){
 if(signal?.aborted)throw Error('clock audio cancelled');
 if(catalogue)return catalogue;
 const data=await readClockJSON(catalogueURL,{signal});
 if(signal?.aborted)throw Error('clock audio cancelled');
 if(data.version!==1||typeof data.byText!=='object'||!data.byText||Array.isArray(data.byText))throw Error('invalid clock audio');
 catalogue=data;
 return catalogue;
}
