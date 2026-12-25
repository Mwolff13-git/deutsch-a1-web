import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import path from 'node:path';
import {makeTimePool,selectTimeRound,shuffled} from '../modules/clock-practice-model.js';
const root=path.resolve(process.argv[2]||'.');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep))throw Error();
  const b=await fs.readFile(file),h={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':b.length};
  if(h['Content-Type'].startsWith('audio/')){
   h['Accept-Ranges']='bytes';const match=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
   if(match){const a=+match[1],z=match[2]?Math.min(+match[2],b.length-1):b.length-1;
    if(a>z)return res.writeHead(416).end();
    return res.writeHead(206,{...h,'Content-Length':z-a+1,'Content-Range':'bytes '+a+'-'+z+'/'+b.length}).end(b.subarray(a,z+1));}
  }
  res.writeHead(200,h).end(b);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const audio=JSON.parse(await fs.readFile(path.join(root,'medien/freie-uhr/index.json')));
const dialogues=JSON.parse(await fs.readFile(path.join(root,'inhalte/uhr-dialog-quiz.json'))).stimuli;
const rand=()=>.5;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const btn=(p,name)=>p.getByRole('button',{name:new RegExp('^'+name)});
const mode=async(p,key)=>{await p.locator('[data-mode=practice]').click();await p.locator('[data-practice-mode='+key+']').click();};
const waitUnlocked=async(p,b)=>await p.waitForFunction(text=>[...document.querySelectorAll('button')].some(n=>n.textContent.startsWith(text)&&!n.disabled),b,{timeout:45000});
try{
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:850},isMobile:true,hasTouch:true});
  await ctx.addInitScript(()=>{Math.random=()=>.5;window.played=[];const real=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){const r={src:this.src,ended:false};window.played.push(r);this.addEventListener('ended',()=>r.ended=true,{once:true});return real.apply(this,args);};});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.locator('.clock-packages').waitFor();
  assert.equal(await p.locator('.clock-packages details').count(),4);assert.equal(await p.locator('[data-clock-lesson-id]').count(),14);
  await p.locator('.clock-packages details').nth(2).locator('summary').click();
  await p.locator('[data-clock-lesson-id=uhr-unterwegs]').click();await btn(p,'Weiter').click();
  assert.equal(await p.locator('[data-clock-lesson-id=uhr-regional]').getAttribute('aria-current'),'true');assert.match(await p.locator('.counter').first().innerText(),/Übung 13 \/ 14/);
  const starting=await p.evaluate(()=>localStorage.getItem('deutsch-a1-web.clock.v1'));
  await mode(p,'listen-set');await btn(p,'Runde starten').click();
  const q=selectTimeRound(makeTimePool(audio,1,'listen-set'),6,rand)[0];
  await p.locator('[data-clock-practice-question]').waitFor();
  assert.ok(await btn(p,'Antwort prüfen').isDisabled());
  assert.ok(!(await p.locator('main').innerText()).includes(q.text));
  await btn(p,'Audio anhören').click();await btn(p,'Stopp').click();assert.ok(await btn(p,'Antwort prüfen').isDisabled());
  await btn(p,'Audio anhören').click();await p.waitForFunction(()=>window.played.at(-1)?.ended);assert.ok(await btn(p,'Antwort prüfen').isDisabled());
  const seen=await p.evaluate(()=>window.played.at(-1));assert.equal(seen.ended,true);
  assert.equal(seen.src,new URL('medien/freie-uhr/'+audio.byText[q.text.toLowerCase()],url).href);
  const selects=p.locator('.clock-answer-device select');
  await selects.nth(1).selectOption(String((q.target%60+1)%60));
  assert.ok(await btn(p,'Antwort prüfen').isDisabled());await btn(p,'Uhrzeit übernehmen').click();await waitUnlocked(p,'Antwort prüfen');await btn(p,'Antwort prüfen').click();assert.match(await p.locator('.feedback').innerText(),/Lösung/);
  assert.ok(await btn(p,'Antwort prüfen').isDisabled());assert.equal(await p.evaluate(()=>localStorage.getItem('deutsch-a1-web.clock.v1')),starting);
  await btn(p,'Runde abbrechen').click();assert.equal(await p.locator('[data-clock-practice-question]').count(),0);
  await mode(p,'time-expression');await btn(p,'Runde starten').click();
  const pool=selectTimeRound(makeTimePool(audio,1,'time-expression'),6,rand);
  for(const q of pool){
   await p.locator('[data-clock-practice-question]').waitFor();assert.ok(await btn(p,'Antwort prüfen').isDisabled());
   await p.getByRole('button',{name:q.text,exact:true}).click();await btn(p,'Antwort prüfen').click();
   assert.match(await p.locator('.feedback').innerText(),/Richtig!/);if(q===pool[0]){await btn(p,'Noch einmal üben').click();await p.getByRole('button',{name:q.distractors[0],exact:true}).click();await btn(p,'Antwort prüfen').click();assert.match(await p.locator('.feedback').innerText(),/nicht gewertet/);}await btn(p,'Weiter').click();
  }
  assert.match(await p.locator('main').innerText(),/6\/6 Erstantworten richtig/);
  assert.equal(await p.evaluate(()=>localStorage.getItem('deutsch-a1-web.clock.v1')),starting);
  await mode(p,'dialogue');await p.locator('.clock-practice select').first().selectOption('3');await btn(p,'Runde starten').click();
  const dialogue=shuffled(dialogues.filter(s=>s.level===3),rand)[0];
  await p.locator('[data-clock-practice-question]').waitFor();
  assert.equal(await p.locator('.clock-dialogue-question').count(),dialogue.questions.length);
  assert.equal(await p.locator('.clock-transcript').count(),0);assert.ok(await btn(p,'Alle Antworten prüfen').isDisabled());
  for(const [i,q] of dialogue.questions.entries()){
   await p.locator('.clock-dialogue-question').nth(i).getByRole('button',{name:q.options[q.correct].de+' · '+q.options[q.correct].zh,exact:true}).click();
  }
  assert.ok(await btn(p,'Alle Antworten prüfen').isDisabled());
  await btn(p,'Audio anhören').click();
  await p.waitForFunction(()=>document.querySelector('.clock-practice audio')?.currentTime>0);
  await p.locator('.clock-practice audio').evaluate(a=>a.currentTime=a.duration-.05);
  await p.waitForTimeout(300);assert.ok(await btn(p,'Alle Antworten prüfen').isDisabled());
  await btn(p,'Audio anhören').click();await waitUnlocked(p,'Alle Antworten prüfen');
  assert.equal(await p.evaluate(()=>window.played.at(-1).ended),true);
  await btn(p,'Alle Antworten prüfen').click();
  assert.match(await p.locator('.feedback').innerText(),/Richtig!/);assert.equal(await p.locator('.clock-transcript:visible').count(),0);
  await p.locator('.feedback details summary').click();assert.equal(await p.locator('.clock-transcript:visible').count(),2);
  assert.ok(await p.locator('.clock-transcript mark').count()>0);
  const generated=shuffled(dialogues.filter(s=>s.level===3),rand)[1];assert.equal(generated.source.type,'google');
  await btn(p,'Weiter').click();assert.equal(await p.locator('.clock-dialogue-question').count(),generated.questions.length);
  for(const [i,q] of generated.questions.entries())await p.locator('.clock-dialogue-question').nth(i).getByRole('button',{name:q.options[q.correct].de+' · '+q.options[q.correct].zh,exact:true}).click();
  await btn(p,'Audio anhören').click();await waitUnlocked(p,'Alle Antworten prüfen');
  assert.equal(await p.locator('.clock-practice audio').getAttribute('src'),url+generated.audio.normal.url);
  await btn(p,'Alle Antworten prüfen').click();
  await btn(p,'Langsam anhören').click();await p.waitForFunction(()=>document.querySelector('.clock-practice audio')?.currentTime>0);
  assert.equal(await p.locator('.clock-practice audio').evaluate(a=>a.playbackRate),.85);
  assert.equal(await p.locator('.clock-practice audio').getAttribute('src'),url+generated.audio.normal.url);

  assert.equal(await p.evaluate(()=>localStorage.getItem('deutsch-a1-web.clock.v1')),starting);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px: packages, real audio gating/seek/retry, clock input, six expression questions and full dialogue submission; original storage unchanged.');
  await ctx.close();
 }
}finally{await browser.close();server.close();}
