import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..');
const read=(p)=>JSON.parse(fs.readFileSync(p,'utf8'));
const equal=(a,b,msg)=>assert.deepEqual(a,b,msg);
const ensure=(condition,msg)=>assert.ok(condition,msg);
const nonempty=x=>typeof x==='string' && x.trim().length>0;
const bilingual=(value,where)=>ensure(value && nonempty(value.de) && nonempty(value.zh) && /\p{Script=Han}/u.test(value.zh),where+' must contain DE/ZH');
const normalized=x=>x.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const optionKey=x=>normalized(x).replace(/\s*uhr$/,'').replace(/^(0)(?=\d:)/,'');
function verifyAsset(audio,label,sourceType,verifyLocal,base) {
  ensure(audio && /^([0-9a-f]{64})$/.test(audio.sha256),label+' hash is invalid');
  ensure(Number.isInteger(audio.bytes)&&audio.bytes>44,label+' bytes are invalid');
  ensure(typeof audio.url==='string'&&!/\.\.|\\|[?#]/.test(audio.url),label+' path is invalid');
  if(sourceType==='course'){
    equal(audio.url,'medien/lernen/'+audio.sha256+'.wav',label+' must use exact course WAV');
  } else {
    // A separately reviewed manifest must contain exact approved URLs and file bytes/hash.
    ensure(/^\.?\/?medien\/uhr-dialog\/[A-Za-z0-9._/-]+\.(wav|mp3|ogg)$/i.test(audio.url),label+' new asset outside dedicated mount');
  }
  if(verifyLocal) {
      const file=path.resolve(base,audio.url.replace(/^\//,''));
      const buf=fs.readFileSync(file);
      equal(buf.length,audio.bytes,label+' bytes mismatch');
      equal(crypto.createHash('sha256').update(buf).digest('hex'),audio.sha256,label+' SHA mismatch');
  }
}
export function validateClockDialogData(data,course,google={allowed:{}},opts={}){
  const ids=new Set(),qids=new Set(),count=[0,0,0];
  ensure(data?.schema===1 && Array.isArray(data.stimuli)&&data.stimuli.length>0,'unsupported schema or empty quiz');
  for (const item of data.stimuli) {
    const id=item?.id;
    ensure(nonempty(id)&&/^[a-z0-9-]+$/.test(id)&&!ids.has(id), 'duplicate or invalid stimulus ID '+id);
    ids.add(id);
    ensure(['dialogue','notice'].includes(item.kind),id+' kind invalid');
    ensure([1,2,3].includes(item.level),id+' level invalid');
    count[item.level-1]++;
    bilingual(item.title,id+' title'); bilingual(item.transcript,id+' transcript');
    ensure(!item.pendingAudio,id+' draft cannot ship');
    ensure(['course','google'].includes(item.source?.type),id+' provenance invalid');
    const manifest=item.source.type==='course'?course:google;
    const approved=manifest.allowed?.[id];
    ensure(approved,id+' source not approved');
    equal(item.source.reference,approved.source,id+' reference mismatch');
    equal(item.transcript.de,approved.transcriptDe,id+' transcript mismatch');
    equal(item.audio,approved.audio,id+' audio not exact approved manifest');
    ensure(!course.excluded?.includes(id),id+' excluded by provenance');
    ensure(item.audio?.normal,id+' missing normal audio');
    ensure(Object.keys(item.audio).every(k=>['normal','slow'].includes(k)),id+' unsupported audio key');
    for(const [speed,asset] of Object.entries(item.audio)){
      verifyAsset(asset,id+'/'+speed,item.source.type,opts.verifyLocal!==false,opts.root||root);
    }
    ensure(Array.isArray(item.questions)&&item.questions.length>=2,id+' needs multiple independent questions');
    const facts=new Set();
    for(const q of item.questions){
      ensure(nonempty(q.id)&&!qids.has(q.id),id+' duplicate question ID '+q.id); qids.add(q.id);
      const fact=q.factId||q.factRole;
      ensure(nonempty(fact)&&!facts.has(fact),q.id+' asks same fact twice'); facts.add(fact);
      bilingual(q.prompt,q.id+' prompt'); bilingual(q.feedback,q.id+' feedback');
      ensure(Array.isArray(q.options)&&q.options.length>=3,q.id+' insufficient options');
      for(const option of q.options)ensure(nonempty(option.de)&&nonempty(option.zh),q.id+' missing translated option');
      for(const locale of ['de','zh']){
        ensure(new Set(q.options.map(o=>optionKey(o[locale]))).size===q.options.length,q.id+' duplicate '+locale+' option');
      }
      ensure(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length,q.id+' invalid correct index');
    }
  }
  ensure(count.every(n=>n>0),'all difficulty tiers must be represented');
  // Every approved course item must remain included; omissions require explicit manifest review.
  for(const id of Object.keys(course.allowed))ensure(ids.has(id),'approved course item missing: '+id);
  return {stimuli:ids.size,questions:qids.size,levels:count};
}
export function loadClockDialogData(base=root){
  const candidate=path.join(base,'scripts/uhr-dialog-google-allowlist.json');
  return [read(path.join(base,'inhalte/uhr-dialog-quiz.json')),read(path.join(base,'scripts/uhr-dialog-course-allowlist.json')),fs.existsSync(candidate)?read(candidate):{allowed:{}}];
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(JSON.stringify(validateClockDialogData(...loadClockDialogData()),null,2));
}
