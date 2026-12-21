const catalogueURL=new URL('../medien/freie-uhr/index.json?v=rc10-v1',import.meta.url);
const mediaRoot=new URL('../medien/freie-uhr/',import.meta.url);
let catalogue;

export const spokenTextKey=text=>text.normalize('NFC').trim().toLowerCase();
export function voiceClip(index,text){
 const name=index?.byText?.[spokenTextKey(text)];
 return typeof name==='string'&&/^clock(?:-v|-alt)?-\d+\.mp3$/.test(name)?new URL(name,mediaRoot).href:null;
}
export function loadClockAudio(){
 catalogue??=fetch(catalogueURL,{credentials:'same-origin',redirect:'error'})
   .then(res=>{if(!res.ok)throw Error('missing free clock audio');return res.json()})
   .then(data=>{if(data.version!==1||typeof data.byText!=='object'||!data.byText)throw Error('invalid clock audio');return data})
   .catch(error=>{catalogue=null;throw error;});
 return catalogue;
}
