import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const prefix = '/deutsch-a1-web/';
const moduleIndex=JSON.parse(await readFile(resolve(root,'inhalte/module.json'),'utf8'));
const allLessons=await Promise.all(moduleIndex.modules[0].lessons.map(async x=>JSON.parse(await readFile(resolve(root,'inhalte',x),'utf8'))));
const half=allLessons.findIndex(x=>x.id==='halb-acht'), quarter=allLessons.findIndex(x=>x.id==='viertel-vor-acht');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.ogg':'audio/ogg','.wav':'audio/wav','.mp3':'audio/mpeg',
  '.m4a':'audio/mp4','.svg':'image/svg+xml'};
const server = createServer(async(req,res)=>{
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!pathname.startsWith(prefix)) return res.writeHead(404).end();
    const file=resolve(root,pathname.slice(prefix.length)||'index.html');
    if(!file.startsWith(root+sep)) return res.writeHead(404).end();
    const data=await readFile(file);
    const type=mime[extname(file)]||'application/octet-stream';
    const h={'Content-Type':type,'Content-Length':data.length,'Cache-Control':'no-store'};
    if(type.startsWith('audio/')){
      h['Accept-Ranges']='bytes';
      const m=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
      if(m){
        const from=Number(m[1]), to=m[2]?Math.min(Number(m[2]),data.length-1):data.length-1;
        if(from>to) return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
        return res.writeHead(206,{...h,'Content-Range':'bytes '+from+'-'+to+'/'+data.length,
          'Content-Length':to-from+1}).end(req.method==='HEAD'?undefined:data.subarray(from,to+1));
      }
    }
    res.writeHead(200,h).end(req.method==='HEAD'?undefined:data);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
const open=()=>new Promise(r=>server.listen(0,'127.0.0.1',r));
async function instrument(ctx){
  await ctx.addInitScript(()=>{
    window.probes={media:[], microphone:0, audioPaths:[]};
    const real=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      const item={src:this.src,rate:this.playbackRate,ended:false};
      window.probes.media.push(item);
      this.addEventListener('ended',()=>{item.ended=true;},{once:true});
      return real.apply(this,args);
    };
    if(navigator.mediaDevices){
      const deny=()=>{window.probes.microphone++;return Promise.reject(Error('Not an allowed operation'));};
      for(const prop of ['getUserMedia','getDisplayMedia'])
        Object.defineProperty(navigator.mediaDevices,prop,{configurable:true,value:deny});
    }
  });
}
const status=p=>p.locator('.panel [role="status"].hint');
const btn=(p,de)=>p.getByRole('button',{name:new RegExp('^'+de)});
const value=async(p,de)=>{await status(p).getByText(de,{exact:false}).waitFor();};
async function allChoicesLocked(p){
  const state=await p.locator('.choices button').evaluateAll(a=>a.map(b=>b.disabled));
  assert.ok(state.length>=2);assert.ok(state.every(Boolean));
}
const learn=p=>p.locator('[data-mode=learn]');
const quiz=p=>({tap:async()=>{await p.locator('[data-mode=practice]').tap();await p.locator('[data-practice-mode=quiz]').tap();}});
const prior=p=>p.locator('.panel .counter').last();
const lesson=(p,i)=>({tap:async()=>{const b=p.locator('[data-clock-lesson-id='+allLessons[i].id+']');if(await b.count()){const group=b.locator('..');if(!(await group.evaluate(n=>n.open)))await group.locator('summary').tap();await b.tap();}else await p.locator('.lesson-bar button').nth(i).tap();}});
const choice=(p,time)=>p.getByRole('button',{name:time,exact:true});
async function completeAudio(p,de,rate){
  const i=await p.evaluate(()=>window.probes.media.length);
  await btn(p,de).first().tap();
  await p.waitForFunction(n=>window.probes.media[n]?.ended,i);
  const actual=await p.evaluate(n=>window.probes.media[n],i);
  assert.equal(actual.rate,rate);
  assert.ok(new URL(actual.src).pathname.includes('/medien/'));
  return actual.src;
}

test('mobile clock pilot: all 14 bilingual lessons, both rates, sound gating, generic quizzes and no microphone',async()=>{
  await open();
  const local='http://127.0.0.1:'+server.address().port+prefix;
  const url=process.env.CLOCK_APP_LIVE||local;
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined});
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:320,height:790}});
  const outside=[], failed=[], errors=[], mediaRequests=new Set();
  await instrument(ctx);
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('request',req=>{
    const u=new URL(req.url());
    if(u.origin!==new URL(url).origin||req.method()!=='GET') outside.push(req.url());
    if(u.pathname.includes('/medien/')&&!u.pathname.endsWith('.json')) mediaRequests.add(u.pathname);
  });
  p.on('response',r=>{if(r.status()>=400)failed.push(r.url()+' '+r.status());});
  p.on('pageerror',error=>errors.push(error.message));
  try {
    await p.goto(url);
    await p.locator('.clock-packages').waitFor();
    await lesson(p,half).tap();
    assert.equal(await p.locator('.learn-grid .time').innerText(),'07:30');
    assert.equal(await p.locator('.learn-grid .phrase').innerText(),'halb acht morgens');
    assert.match(await p.locator('.learn-grid p[lang="zh-Hans"]').innerText(),/[\p{Script=Han}]/u);
    assert.equal(await p.locator('.panel .note').innerText(),'Höre dir die Uhrzeit an. · 听一听这个时间。');
    assert.match(await p.locator('footer').innerText(),/Kein Mikrofon/);
    assert.match(await p.locator('footer').innerText(),/不使用麦克风/);
    assert.match(await p.locator('.lesson-rule').innerText(),/nächste volle Stunde/);
    assert.match(await p.locator('.lesson-rule [lang="zh-Hans"]').innerText(),/[\p{Script=Han}]/u);
    const normal=await completeAudio(p,'Normal anhören',1);
    await value(p,'Audio vollständig abgespielt.');
    assert.match(await status(p).innerText(),/音频播放完毕/);
    assert.equal(await completeAudio(p,'Langsamer anhören',.82),normal);
    await value(p,'Audio vollständig abgespielt.');
    assert.match(await status(p).innerText(),/音频播放完毕/);
    await lesson(p,quarter).tap();
    assert.equal(await p.locator('.learn-grid .time').innerText(),'07:45');
    assert.equal(await p.locator('.learn-grid .phrase').innerText(),'Viertel vor acht morgens');
    const normal2=await completeAudio(p,'Normal anhören',1);
    assert.notEqual(normal2,normal);
    assert.equal(await completeAudio(p,'Langsamer anhören',.82),normal2);
    await lesson(p,half).tap();
    await quiz(p).tap();
    assert.equal(await p.locator('.learn-grid, .phrase, .clock, .lesson-rule').count(),0);
    assert.ok(!(await p.locator('.panel').innerText()).includes('halb acht'));
    assert.equal(await p.locator('.feedback:visible').count(),0);
    await allChoicesLocked(p);
    await btn(p,'Anhören').first().tap();
    await btn(p,'Stopp').tap();
    await value(p,'Wiedergabe gestoppt.');
    await allChoicesLocked(p);
    assert.equal(await completeAudio(p,'Anhören',1),normal);
    await value(p,'Jetzt kannst du antworten.');
    const times=await p.locator('.choices button').allTextContents();
    await choice(p,times.find(x=>x!=='07:30')).tap();
    assert.equal(await p.locator('.feedback').getAttribute('data-correct'),'false');
    assert.match(await p.locator('.feedback').innerText(),/halb acht morgens = 07:30/);
    assert.match(await prior(p).innerText(),/0 von 1 Hörfragen richtig/);
    await btn(p,'Frage wiederholen').tap();await allChoicesLocked(p);
    await completeAudio(p,'Anhören',1);await choice(p,'07:30').tap();
    assert.equal(await p.locator('.feedback').getAttribute('data-correct'),'true');
    assert.match(await prior(p).innerText(),/1 von 2 Hörfragen richtig/);
    assert.match(await p.locator('.feedback').innerText(),/halb acht morgens = 07:30/);
    await lesson(p,quarter).tap();await allChoicesLocked(p);
    assert.match(await prior(p).innerText(),/0 von 0 Hörfragen richtig/);
    await completeAudio(p,'Anhören',1);await choice(p,'07:45').tap();
    assert.equal(await p.locator('.feedback').getAttribute('data-correct'),'true');
    assert.match(await prior(p).innerText(),/1 von 1 Hörfragen richtig/);
    assert.match(await p.locator('.feedback').innerText(),/Viertel vor acht morgens = 07:45/);
    await p.reload();await p.locator('.learn-grid').waitFor();await lesson(p,half).tap();await quiz(p).tap();
    assert.match(await prior(p).innerText(),/1 von 2 Hörfragen richtig/);
    assert.equal(await p.locator('.feedback:visible').count(),0);
    await lesson(p,quarter).tap();assert.match(await prior(p).innerText(),/1 von 1 Hörfragen richtig/);
    await allChoicesLocked(p);
    const width=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2);
    assert.equal(width,true);
    await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
    await learn(p).tap();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
    assert.equal(await p.evaluate(()=>window.probes.microphone),0);
    assert.equal(mediaRequests.size,2);
    assert.equal(allLessons.length,14);
    for(const [i,data] of allLessons.entries()){
      await learn(p).tap(); await lesson(p,i).tap();
      assert.equal(await p.locator('.panel .phrase').innerText(),data.de);
      assert.ok((await p.locator('.lesson-rule').innerText()).includes(data.rule.de));
      const a=await completeAudio(p,'Normal anhören',1);
      assert.equal(await completeAudio(p,'Langsamer anhören',.82),a);
      await quiz(p).tap(); await allChoicesLocked(p);
      assert.equal(await p.locator('.learn-grid, .phrase, .clock, .lesson-rule').count(),0);
      assert.equal(await completeAudio(p,'Anhören',1),a);
      const correct=data.quiz?data.quiz.options[data.quiz.correct].de:data.time;
      const opts=p.locator('.choices button');
      if(data.quiz)await opts.filter({hasText:correct}).tap();else await choice(p,correct).tap();
      assert.equal(await p.locator('.feedback').getAttribute('data-correct'),'true',data.id);
    }
    assert.equal(mediaRequests.size,14);
    assert.equal(await p.evaluate(()=>window.probes.microphone),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(failed,[]);
    assert.deepEqual(outside,[]);
  }finally{
    await ctx.close();await browser.close();server.close();
  }
});

