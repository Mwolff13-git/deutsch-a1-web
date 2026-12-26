import {clockExpressions} from './free-clock-model.js?v=qa-clock-content-p1-20261226';
export const timeText=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
export const shuffled=(values,rng=Math.random)=>{
 const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
};
const key=s=>s.normalize('NFC').trim().toLowerCase();
const basic=m=>[0,15,30,45].includes(m);
const middle=m=>m%5===0||[1,59].includes(m);
const validLevel=(minute,level)=>level===1?basic(minute):level===2?middle(minute):true;
export const timeMatches=(guess,target,format)=>Number.isInteger(guess)&&guess>=0&&guess<1440&&(format==='12h'?guess%720===target%720:guess===target);
export function makeTimePool(index,level,mode){
 if(![1,2,3].includes(level)||!['listen-set','time-expression'].includes(mode))throw Error('invalid clock mode');
 const rows=Array.from({length:1440},(_,t)=>clockExpressions(Math.floor(t/60),t%60));
 const meanings=new Map();
 for(let t=0;t<1440;t++)for(const e of rows[t]){
  if(['regional','dayEnd'].includes(e.register))continue;
  const k=key(e.text);if(!meanings.has(k))meanings.set(k,new Set());meanings.get(k).add(t);
 }
 const recorded=e=>typeof index?.byText?.[key(e.text)]==='string'&&/^clock(?:-v|-alt)?-\d+\.mp3$/.test(index.byText[key(e.text)]);
 const eligible=(e,t)=>recorded(e)&&!['regional','dayEnd'].includes(e.register)&&(
  e.text==='Mitternacht'||e.register==='official'||e.register==='conversation'||e.register==='contextual'&&meanings.get(key(e.text)).size===1);
 const result=[];
 for(let t=0;t<1440;t++){
  if(!validLevel(t%60,level))continue;
  for(const e of rows[t].filter(e=>eligible(e,t))){
   const format=meanings.get(key(e.text)).size===1?'24h':'12h';
   if(mode==='listen-set'&&format==='12h'&&t>=720)continue;
   if(level===1&&e.register==='contextual')continue;
   if(mode==='time-expression'&&e.register==='contextual')continue;
   const candidates=[];
   if(mode==='time-expression'){
    const register=e.register;
    for(const delta of [5,-5,10,-10,30,-30,60,-60,15,-15,1,-1,120]){
     const x=(t+delta+1440)%1440;
     if(timeMatches(x,t,format))continue;
     for(const other of rows[x]){
      if(other.register!==register||!eligible(other,x)||meanings.get(key(other.text)).has(t)||key(other.text)===key(e.text))continue;
      if(!candidates.some(p=>p.target===x||key(p.text)===key(other.text)))candidates.push({text:other.text,target:x});
      break;
     }
     if(candidates.length>=3)break;
    }
    if(candidates.length<3)continue;
   }
   result.push({id:mode+'-'+t+'-'+key(e.text),target:t,format,register:e.register,text:e.text,distractors:candidates.map(c=>c.text)});
  }
 }
 return result;
}
export function selectTimeRound(pool,count=6,rng=Math.random){
 const seen=new Set(),out=[];
 for(const question of shuffled(pool,rng)){
  const k=question.format==='12h'?question.target%720:question.target;
  if(seen.has(k)||out.some(q=>q.format==='12h'&&q.target%720===question.target%720||question.format==='12h'&&q.target%720===question.target%720))continue;
  seen.add(k);out.push(question);if(out.length===count)break;
 }
 return out;
}
const bilingual=v=>v&&typeof v.de==='string'&&v.de.trim()&&typeof v.zh==='string'&&v.zh.trim();
const safeID=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(x);
const audioValid=a=>a&&typeof a.url==='string'&&/^medien\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(wav|mp3|ogg|m4a)$/i.test(a.url)&&/^[a-f0-9]{64}$/.test(a.sha256)&&Number.isSafeInteger(a.bytes)&&a.bytes>0;
// Runtime completeness of the approved corpus. Editorial provenance and
// exact audio hashes are additionally checked by the release validator.
const dialogueRoster=new Map(Object.entries({"m03-l02-listen":[2,3],"m10-l03-listen":[3,2],"m11-l03-listen":[2,2],"m08-l04-listen":[2,2],"m03-l04-listen":[2,2],"m08-l02-listen":[1,2],"m11-l03-lh2":[1,2],"m02-l02-listen":[1,2],"m02-l03-listen":[3,2],"m09-l02-listen":[3,3],"m12-l01-listen":[2,3],"m08-l04-lh1":[1,2],"m10-l03-lh2":[3,2],"zugfahrt":[3,3],"baeckerei":[3,2],"arzttermin":[3,2],"arbeit":[3,3],"kino":[3,3],"restaurant":[3,2],"sprachkurs":[3,3],"lieferung":[3,3],"flughafen":[3,3],"hotel":[3,3]}));
export function validateDialogueCatalogue(data){
 if(data?.schema!==1||!Array.isArray(data.stimuli)||data.stimuli.length!==dialogueRoster.size)throw Error('invalid dialogue catalogue');
 const ids=new Set(),audio=new Set();
 for(const s of data.stimuli){
  if(!safeID(s.id)||ids.has(s.id)||!['dialogue','notice'].includes(s.kind)||![1,2,3].includes(s.level)||!bilingual(s.title)||!bilingual(s.transcript)||!audioValid(s.audio?.normal)||audio.has(s.audio.normal.sha256)||(s.audio.slow&&!audioValid(s.audio.slow))||!Array.isArray(s.questions)||s.questions.length<2||s.questions.length>4)throw Error('invalid dialogue');
  const expected=dialogueRoster.get(s.id);
  if(!expected||s.level!==expected[0]||s.questions.length!==expected[1])throw Error('incomplete dialogue catalogue');
  ids.add(s.id);audio.add(s.audio.normal.sha256);
  const facts=new Set(),qids=new Set();
  for(const q of s.questions){
   const factKey=q.factId??q.factRole;
   if(!safeID(q.id)||qids.has(q.id)||typeof q.factRole!=='string'||!q.factRole||(q.factId!==undefined&&!safeID(q.factId))||facts.has(factKey)||!bilingual(q.prompt)||!bilingual(q.feedback)||!Array.isArray(q.options)||q.options.length<2||q.options.length>4||!q.options.every(bilingual)||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length||['de','zh'].some(l=>new Set(q.options.map(o=>key(o[l]))).size!==q.options.length))throw Error('invalid dialogue question');
   facts.add(factKey);qids.add(q.id);
  }
 }
 return data.stimuli;
}
// Round result is deliberately in-memory. One atomic result per stimulus, no retry points.
export function createPracticeRound(questions){
 const answers=new Map(),keys=new Set(questions.map(q=>q.id));
 if(keys.size!==questions.length)throw Error('duplicate round IDs');
 return {
  submit(id,results){
   if(!keys.has(id)||answers.has(id)||!Array.isArray(results)||!results.length||results.some(x=>typeof x!=='boolean'))return false;
   const question=questions.find(q=>q.id===id);
   if(results.length!==(question.questions?.length??1))return false;
   answers.set(id,[...results]);return true;
  },
  has:id=>answers.has(id),
  summary:()=>({answered:answers.size,total:questions.length,correct:[...answers.values()].flat().filter(Boolean).length,points:questions.reduce((n,q)=>n+(q.questions?.length??1),0),complete:[...answers.values()].filter(a=>a.every(Boolean)).length})
 };
}
