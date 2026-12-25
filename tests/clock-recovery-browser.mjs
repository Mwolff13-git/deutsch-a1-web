// Real browser regressions for the four independently reproduced clock issues.
// Run at exact candidate checkout with Playwright and CHROMIUM/EDGE_PATH.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]||'.');
const {chromium}=createRequire(path.join(dir,'package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const prefix='/deutsch-a1-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
   const url=new URL(req.url,'http://localhost');
   if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
   const rel=decodeURIComponent(url.pathname.slice(prefix.length));
   const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   const body=await readFile(file);
   const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-store'};
   if(headers['Content-Type'].startsWith('audio/')){
    headers['Accept-Ranges']='bytes';const range=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
    if(range){const from=+range[1],to=range[2]?Math.min(+range[2],body.length-1):body.length-1;
      if(from>to)return res.writeHead(416,{'Content-Range':'bytes */'+body.length}).end();
      return res.writeHead(206,{...headers,'Content-Length':to-from+1,'Content-Range':'bytes '+from+'-'+to+'/'+body.length}).end(req.method==='HEAD'?undefined:body.subarray(from,to+1));}
   }
   res.writeHead(200,headers).end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
let browser;
const release=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const retryLessons=p=>p.getByRole('button',{name:/Lektionen erneut laden/});
const retryAudio=p=>p.getByRole('button',{name:/Aufnahmen erneut laden/});
const readTime=p=>p.locator('.dial-readout time').innerText();
const chooseMode=(p,mode)=>p.locator('[data-mode='+mode+']').click();
const readyLessons=p=>p.waitForFunction(()=>!document.querySelector('[data-mode=learn]').disabled&&!document.querySelector('[data-mode=practice]').disabled);
const setTime=async(p,h,m)=>{
 const selects=p.locator('.free-clock-field select');
 await selects.nth(0).selectOption(String(h));await selects.nth(1).selectOption(String(m));
};
const awaitAudio=p=>p.locator('.free-voice-button').first().waitFor({timeout:12000});
async function session(width,fn){
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{await fn(page);assert.deepEqual(errors,[]);}
 finally{await context.close();}
}
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  await session(width,async p=>{
   await p.goto(home);await readyLessons(p);await chooseMode(p,'free');await awaitAudio(p);
   await setTime(p,7,59);await p.getByRole('button',{name:/Stundenzeiger/}).click();
   const face=p.locator('.free-clock-face');await face.scrollIntoViewIfNeeded();
   let box=await face.boundingBox();assert.ok(box);
   let cx=box.x+box.width/2,cy=box.y+box.height/2;
   const angle=(7+59/60)*Math.PI/6,point=r=>({x:cx+Math.sin(angle)*box.width*r/100,y:cy-Math.cos(angle)*box.height*r/100});
   const from=point(14),to=point(20);
   assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,from),'hour');
   await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y);await p.mouse.up();
   assert.equal(await readTime(p),'07:59');
   await setTime(p,0,0);await p.getByRole('button',{name:/Stundenzeiger/}).click();await face.scrollIntoViewIfNeeded();
   box=await face.boundingBox();const overlap={x:box.x+box.width/2,y:box.y+box.height*.35};
   assert.equal(await face.getAttribute('data-active-hand'),'hour');
   assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,overlap),'minute');
   await p.mouse.click(overlap.x,overlap.y);
   assert.equal(await face.getAttribute('data-active-hand'),'hour');assert.equal(await readTime(p),'00:00');
   console.log('PASS '+width+'px actual pointer: radial hour drag preserves 07:59, overlap honors explicit hour selection.');
  });
  await session(width,async p=>{
   const seen=release(),permit=release();let requests=0;
   await p.route('**/inhalte/module.json',async route=>{
    if(++requests===1){seen.resolve();await permit.promise;await route.abort('failed').catch(()=>{});}
    else await route.continue();
   });
   try{
    await p.goto(home);await seen.promise;await chooseMode(p,'free');await setTime(p,7,59);await awaitAudio(p);
    await p.evaluate(()=>{window.sameFreePanel=document.querySelector('.free-clock');});
    permit.resolve();await retryLessons(p).waitFor();
    assert.equal(await p.locator('[data-mode=learn]').isDisabled(),true);
    assert.equal(await p.locator('[data-mode=practice]').isDisabled(),true);
    assert.equal(await readTime(p),'07:59');
    await retryLessons(p).click();await readyLessons(p);
    assert.equal(requests,2);assert.equal(await readTime(p),'07:59');
    assert.equal(await p.evaluate(()=>window.sameFreePanel===document.querySelector('.free-clock')),true);
    assert.equal(await p.locator('[data-clock-catalogue-status]').count(),0);
    await chooseMode(p,'learn');assert.equal(await p.locator('.clock-packages button').count(),14);
    await chooseMode(p,'free');assert.equal(await readTime(p),'07:59');
    console.log('PASS '+width+'px lesson request failure recoverable while free clock remains alive, retains time, then opens all 14 lessons.');
   }finally{permit.resolve();}
  });
  await session(width,async p=>{
   const seen=release(),permit=release();let requests=0;
   await p.route('**/medien/freie-uhr/index.json*',async route=>{
    if(++requests===1){seen.resolve();await permit.promise;await route.abort('failed').catch(()=>{});}
    else await route.continue();
   });
   try{
    await p.goto(home);await readyLessons(p);await chooseMode(p,'free');await seen.promise;await setTime(p,8,8);
    await chooseMode(p,'learn');await chooseMode(p,'free');await awaitAudio(p);
    assert.equal(requests,2);assert.equal(await readTime(p),'08:08');
    // An obsolete stalled request must neither block the current panel nor overwrite its status.
    permit.resolve();await p.locator('.free-voice-button').first().waitFor();
    assert.equal(await retryAudio(p).isVisible(),false);
    console.log('PASS '+width+'px stalled index cancellation on mode change; second request returns and old panel cannot overwrite time/audio.');
   }finally{permit.resolve();}
  });
  await session(width,async p=>{
   const seen=release(),permit=release();let requests=0;
   await p.route('**/medien/freie-uhr/index.json*',async route=>{
    if(++requests===1){seen.resolve();await permit.promise;await route.abort('failed').catch(()=>{});}
    else await route.continue();
   });
   try{
    await p.goto(home);await readyLessons(p);await chooseMode(p,'free');await seen.promise;await setTime(p,8,8);
    // No synthetic timers: actual 8s timeout in readClockJSON.
    await retryAudio(p).waitFor({timeout:12000});
    assert.match(await p.locator('.free-audio-status').innerText(),/Sprechweisen bleiben lesbar/);
    assert.equal(await p.locator('.free-expression').count(),3);
    assert.equal(await readTime(p),'08:08');
    await retryAudio(p).click();await awaitAudio(p);assert.equal(requests,2);assert.equal(await readTime(p),'08:08');
    assert.equal(await retryAudio(p).isVisible(),false);
    // Verify actual original recording path and playback after retry, same origin.
    await p.evaluate(()=>{
      const play=HTMLMediaElement.prototype.play;window.audioPlayed=[];
      HTMLMediaElement.prototype.play=function(...args){
       const item={src:this.src,ended:false};window.audioPlayed.push(item);
       this.addEventListener('ended',()=>{item.ended=true;},{once:true});return play.apply(this,args);
      };
    });
    const index=JSON.parse(await readFile(path.join(dir,'medien/freie-uhr/index.json'),'utf8'));
    await p.getByRole('button',{name:/Anhören · 播放: acht Uhr acht$/}).click();
    await p.waitForFunction(()=>window.audioPlayed[0]?.ended,{},{timeout:12000});
    assert.equal(await p.evaluate(()=>window.audioPlayed[0].src),new URL('medien/freie-uhr/'+index.byText['acht uhr acht'],home).href);
    console.log('PASS '+width+'px stalled recording index timeout, visible retry, retained 08:08 and completed exact original audio.');
   }finally{permit.resolve();}
  });
 }
}finally{await browser?.close();server.close();}
