import {clockStorageCoordinator} from './clock-storage-coordination.js?v=qa-clock-r1-20261226';
import {readClockJSON} from './clock-fetch.js?v=qa-media-20261226';
import {renderClockPractice,renderClockPracticeMenu} from './clock-practice-ui.js?v=qa-clock-r1-20261226';
import {renderClockPackages,getLessonOrder} from './clock-packages.js?v=qa-clock-r1-20261226';
import {renderFreeClock} from './free-clock-ui.js?v=qa-clock-r1-20261226';

import {validateContent,createListeningGate,readProgress,recordAnswer} from './clock-model.js?v=qa-clock-r1-20261226';

const base = new URL('../', import.meta.url);
const page = document.querySelector('#inhalt');
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const pathOK = /^[a-z0-9-]+\/[a-z0-9-]+\.json$/u;
const mediaOK = /^medien\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:ogg|wav|mp3|m4a|mp4)$/iu;

let catalogue = [], media, mode = 'learn', lessonIndex = 0, screen = null;
const freeTime={hour:9,minute:0};
let controller=new AbortController();
let catalogueState='loading',cataloguePending=false;
let storage;
try { storage = window.localStorage; } catch { storage = null; }

function element(tag, options={}) {
  const n = document.createElement(tag);
  if (options.className) n.className = options.className;
  if (options.lang) n.lang = options.lang;
  if (options.text !== undefined) n.textContent = options.text;
  return n;
}
function dual(tag,de,zh,cls) {
  const e=element(tag,{className:cls}); e.append(de+' · ', element('span',{text:zh,lang:'zh-Hans'})); return e;
}
function button(de,zh,fn,cls) {
  const e=dual('button',de,zh,cls); e.type='button'; e.addEventListener('click',fn); return e;
}
function group(cls) {return element('div',{className:cls});}
function writeDual(e,de,zh) {
  e.replaceChildren(de+' · ',element('span',{text:zh,lang:'zh-Hans'}));
}
function focused(h) {h.tabIndex=-1; h.focus();}
async function json(path,signal) {
  const url = new URL(path,base);
  if (url.origin!==base.origin || !url.pathname.startsWith(base.pathname)) throw Error('unexpected path');
  return readClockJSON(url,{signal});
}
function safeAudio(asset) {
  if (typeof asset?.path!=='string' || !mediaOK.test(asset.path)) throw Error('invalid audio path');
  const url = new URL(asset.path,base);
  if (url.origin!==base.origin || !url.pathname.startsWith(base.pathname+'medien/')) throw Error('invalid audio location');
  return url.href;
}
function analog(time) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 100 100'); svg.setAttribute('class','clock'); svg.setAttribute('aria-hidden','true');
  function shape(tag,a) {
    const el=document.createElementNS(ns,tag);
    for(const [key,v] of Object.entries(a)) el.setAttribute(key,v);
    svg.append(el);
  }
  shape('circle',{cx:50,cy:50,r:47,fill:'#11162a',stroke:'currentColor','stroke-width':2});
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    shape('line',{x1:50+36*Math.sin(angle),y1:50-36*Math.cos(angle),x2:50+42*Math.sin(angle),y2:50-42*Math.cos(angle),stroke:'currentColor','stroke-width':i%3===0?2:1});
  }
  const [hours,minutes]=time.split(':').map(Number);
  function hand(angle,len,color,width){
    shape('line',{x1:50,y1:50,x2:50+len*Math.sin(angle),y2:50-len*Math.cos(angle),stroke:color,'stroke-width':width,'stroke-linecap':'round'});
  }
  hand((hours%12+minutes/60)*Math.PI/6,23,'#f2f4ff',4);
  hand(minutes*Math.PI/30,33,'#a9ffda',2.5);
  shape('circle',{cx:50,cy:50,r:3,fill:'#a9ffda'});
  return svg;
}
function setMode(next) {
  if (controller.signal.aborted || (next!=='free'&&!catalogue.length) || next===mode) return;
  mode=next; render();
}
function permute(options) {
  const a=[...options];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function render(move=true){
  if(controller.signal.aborted)return;
  screen?.dispose();
  const current={dispose(){}}; screen=current;
  for(const item of modeButtons){
    if(item.dataset.mode===mode||item.dataset.mode==='practice'&&['quiz','listen-set','time-expression','dialogue'].includes(mode)) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  if(mode==='free'){
    const {panel,heading,dispose,interrupt}=renderFreeClock(freeTime,{signal:controller.signal});
    current.dispose=dispose;current.interrupt=interrupt;
    page.replaceChildren(panel);syncCatalogueStatus();
    if(move)focused(heading);
    return;
  }
  if(mode==='practice'||['listen-set','time-expression','dialogue'].includes(mode)){
    const rendered=mode==='practice'?renderClockPracticeMenu({onChoose:setMode}):renderClockPractice({mode,signal:controller.signal,base,onBack:()=>setMode('practice')});
    current.dispose=rendered.dispose;current.interrupt=rendered.interrupt;
    page.replaceChildren(rendered.panel);if(move)focused(rendered.heading);return;
  }
  const lesson=catalogue[lessonIndex], storedProgress=readProgress(storage);
  const generic=lesson.quiz;
  const panel=element('section',{className:'panel'});
  const heading=mode==='learn'?dual('h2','Uhrzeit lernen','学习时间表达'):dual('h2','Hörquiz','听力测验');
  panel.append(heading);
  const order=getLessonOrder(catalogue),displayPosition=order.indexOf(lessonIndex)+1;
  const counter=dual('p','Übung '+displayPosition+' / '+catalogue.length,'第 '+displayPosition+' / '+catalogue.length+' 课','counter');
  panel.append(counter);
  const controls=group('controls'), status=element('p',{className:'hint'});
  status.setAttribute('role','status'); status.setAttribute('aria-atomic','true');
  const choices=group('choices'), feedback=element('p',{className:'feedback'}); feedback.hidden=true;
  feedback.setAttribute('role','status');
  const progress=element('p',{className:'counter'});
  progress.setAttribute('role','status');
  function showProgress(snapshot,saved=true){
    if(!snapshot){
      writeDual(progress,'Lernstand gerade nicht verfügbar.'+(saved?'':' Antwort nicht gespeichert.'),'暂时无法读取学习进度。'+(saved?'':'答案未保存。'));
      return;
    }
    const result=snapshot.lessons[lesson.id]??{attempts:0,correct:0};
    writeDual(progress,result.correct+' von '+result.attempts+' Hörfragen richtig'+(saved?'':' (Antwort nicht gespeichert)'),
      result.attempts+' 次练习，答对 '+result.correct+' 次'+(saved?'':'（答案未保存）'));
  }
  showProgress(storedProgress);
  let audio=null, gate=null, answered=false, available=false, ticket=0;
  const optionButtons=[];
  function sync() {for(const x of optionButtons) x.disabled=answered||!available;}
  function stop(report=false) {
    ticket++;
    const a=audio;
    gate?.invalidate(); gate?.dispose(); gate=null;
    if(a){audio=null; a.pause(); a.removeAttribute('src'); a.load();}
    available=false; sync();
    stopButton.disabled=true;
    if(report)writeDual(status,'Wiedergabe gestoppt.','已停止播放。');
  }
  current.dispose=()=>stop();
  current.interrupt=()=>{
    if(!audio||answered)return;
    stop();writeDual(status,'Wiedergabe unterbrochen. Bitte erneut starten.','播放已中断，请重新播放。');
  };
  const stopButton=button('Stopp','停止',()=>stop(true));
  stopButton.disabled=true;

  function play(id,rate=1){
    stop(); if(!id||answered)return;
    const own=++ticket;
    let a;
    function alive(){return screen===current&&ticket===own&&audio===a;}
    try{
      a=document.createElement('audio');
      a.preload='metadata'; a.setAttribute('playsinline',''); audio=a;
      if(mode==='quiz'){
        gate=createListeningGate(a,{document,isCurrent:alive,onChange(deeplyHeard){
          if(!alive())return;
          available=deeplyHeard; sync();
          if(deeplyHeard)writeDual(status,'Jetzt kannst du antworten.','现在可以回答。');
        }});
      }
      a.addEventListener('waiting',ev=>{
        if(ev.isTrusted&&alive()&&!a.ended&&!available)
          writeDual(status,'Audio lädt nach …','音频正在缓冲……');
      });
      a.addEventListener('playing',ev=>{
        if(ev.isTrusted&&alive()&&!available)writeDual(status,'Audio läuft …','正在播放……');
      });
      a.addEventListener('ended',()=>{
        if(!alive())return;
        stopButton.disabled=true;
        if(mode==='learn')writeDual(status,'Audio vollständig abgespielt.','音频播放完毕。');
        else if(!available)writeDual(status,'Bitte hör die Aufnahme noch einmal vollständig.','请重新完整地听一遍。');
      });
      function failed(){
        if(!alive())return; stop();
        writeDual(status,'Audio nicht verfügbar. Versuch es erneut.','音频无法播放，请重试。');
      }
      a.addEventListener('error',failed,{once:true});
      a.src=safeAudio(media.assets[id]);
      a.playbackRate=mode==='learn'&&Number.isFinite(rate)&&rate>=0.5&&rate<=1?rate:1;
      stopButton.disabled=false;
      writeDual(status,'Audio läuft …','正在播放……');
      const pending=a.play();
      pending?.catch(failed);
    }catch{
      stop();writeDual(status,'Audio nicht verfügbar. Versuch es erneut.','音频无法播放，请重试。');
    }
  }
  controls.append(button(mode==='quiz'?'Anhören':'Normal anhören','播放',()=>play(lesson.audio.normal),'primary'));
  if(mode==='learn'&&lesson.audio.slow)controls.append(button('Langsamer anhören','慢速播放',()=>play(lesson.audio.slow,lesson.audio.slowRate ?? 1)));
  controls.append(stopButton);
  if(mode==='learn'){
    const grid=group('learn-grid'), text=group();
    if(!generic)text.append(element('p',{text:lesson.time,className:'time'}));
    text.append(element('p',{text:lesson.de,className:'phrase'}),element('p',{text:lesson.zh,lang:'zh-Hans'}));
    if(typeof lesson.rule?.de==='string'&&lesson.rule.de.trim()&&typeof lesson.rule.zh==='string'&&lesson.rule.zh.trim()){
      text.append(dual('p',lesson.rule.de,lesson.rule.zh,'lesson-rule'));
    }
    if(!generic)grid.append(analog(lesson.time),text);
    panel.append(generic?text:grid,controls,status,dual('p','Höre dir die Uhrzeit an.','听一听这个时间。','note'),
      button('Zum Hörquiz','进入听力测验',()=>setMode('quiz')));
  }else{
    const question=generic?.question ?? {de:'Welche Uhrzeit hörst du?',zh:'你听到的是几点？'};
    panel.append(dual('p',question.de,question.zh),controls,status,choices,feedback,progress);
    writeDual(status,'Hör zuerst die ganze Aufnahme.','请先完整听完录音。');
    const options=generic?.options ?? lesson.options;
    for(const {option,index} of permute(options.map((option,index)=>({option,index})))){
      const choose=generic?dual('button',option.de,option.zh):element('button',{text:option});
      choose.type='button';
      choose.addEventListener('click',async()=>{
        if(answered||!available||!gate?.isUnlocked())return;
        answered=true; stop(); sync();
        for(const c of controls.querySelectorAll('button')) c.disabled=true;
        const correct=generic?index===generic.correct:option===lesson.time;
        const updated=await clockStorageCoordinator()(()=>screen===current&&!controller.signal.aborted?recordAnswer(storage,lesson.id,correct):{saved:false,progress:null});
        if(screen!==current||controller.signal.aborted)return;
        feedback.hidden=false; feedback.dataset.correct=String(correct);
        const solutionDe=generic?options[generic.correct].de:lesson.de+' = '+lesson.time;
        const solutionZh=generic?options[generic.correct].zh:lesson.zh+'（'+lesson.time+'）';
        writeDual(feedback,(correct?'Richtig: ':'Richtig ist: ')+solutionDe,
          (correct?'答对了：':'正确答案是：')+solutionZh);
        if(!correct&&typeof lesson.rule?.de==='string'&&lesson.rule.de.trim()&&typeof lesson.rule?.zh==='string'&&lesson.rule.zh.trim()){
          feedback.append(document.createElement('br'),dual('span',lesson.rule.de,lesson.rule.zh,'lesson-rule'));
        }
        showProgress(updated.progress??null,updated.saved===true);
        writeDual(status,'Frage abgeschlossen.','本题已完成。');
        const retry=button('Frage wiederholen','再听一遍',()=>render());
        feedback.after(retry);
        focused(feedback);
      });
      choices.append(choose); optionButtons.push(choose);
    }
    sync();
  }
  if(mode==='learn'){
    const order=getLessonOrder(catalogue),position=order.indexOf(lessonIndex);
    const nav=group('controls');
    const prev=button('Zurück','上一课',()=>{lessonIndex=order[position-1];render();});
    const next=button('Weiter','下一课',()=>{lessonIndex=order[position+1];render();});
    prev.disabled=position<=0;next.disabled=position>=order.length-1;nav.append(prev,next);
    panel.append(nav,renderClockPackages({catalogue,lessonIndex,progress:storedProgress,onChoose:index=>{lessonIndex=index;render();}}));
    page.replaceChildren(panel);if(move)focused(heading);return;
  }
  panel.append(button('Zurück zu Üben','返回练习',()=>setMode('practice')));
  const lessonBar=group('lesson-bar');
  lessonBar.setAttribute('role','group');
  lessonBar.setAttribute('aria-label','Lektion wechseln · 更换课程');
  order.forEach((index,position)=>{
    const btn=button('Lektion '+(position+1),'第 '+(position+1)+' 课',()=>{if(index===lessonIndex)return;lessonIndex=index;render();});
    if(index===lessonIndex)btn.setAttribute('aria-current','true');
    lessonBar.append(btn);
  });
  panel.append(lessonBar);page.replaceChildren(panel);
  if(move) focused(heading);
}

for(const item of modeButtons) {item.disabled=item.dataset.mode!=='free';item.addEventListener('click',()=>setMode(item.dataset.mode));}
document.addEventListener('visibilitychange',()=>{if(document.hidden)screen?.interrupt?.();});
// Catalogue status is independent of the free-clock recording index. A
// lesson retry never rebuilds the current free clock or resets its time.
const catalogueStatus=element('section',{className:'panel clock-catalogue-status'});
catalogueStatus.dataset.clockCatalogueStatus='';
const catalogueMessage=element('p',{className:'hint'});catalogueMessage.setAttribute('role','status');
const catalogueRetry=button('Lektionen erneut laden','重新加载课程',()=>void start());
catalogueStatus.append(catalogueMessage,catalogueRetry);
function syncCatalogueStatus(){
 if(controller.signal.aborted)return;
 if(catalogueState==='ready'){catalogueStatus.remove();return;}
 if(catalogueState==='loading')writeDual(catalogueMessage,'Lektionen werden geladen …','正在加载课程……');
 else writeDual(catalogueMessage,'Die Lektionen konnten nicht geladen werden. Die frei einstellbare Uhr bleibt verfügbar.','课程暂时无法加载，仍可使用自由设置时间的时钟。');
 catalogueRetry.hidden=catalogueState!=='failed';catalogueRetry.disabled=cataloguePending;
 if(mode==='free'){if(catalogueStatus.parentNode!==page)page.append(catalogueStatus);}
 else if(catalogueStatus.parentNode!==page)page.replaceChildren(catalogueStatus);
}
window.addEventListener('pagehide',()=>{
  screen?.interrupt?.();
  // Free panel's in-flight index request must not survive a page exit.
  controller.abort();
  if(mode==='free'||['listen-set','time-expression','dialogue'].includes(mode)){screen?.dispose();screen=null;}
});
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  controller=new AbortController();
  cataloguePending=false;
  if(mode==='free'||['listen-set','time-expression','dialogue'].includes(mode))render(false);
  if(catalogueState!=='ready')void start();
});
async function start(){
  if(controller.signal.aborted||cataloguePending||catalogueState==='ready')return;
  cataloguePending=true;catalogueState='loading';syncCatalogueStatus();
  const parent=controller;
  const batch=new AbortController(),cancelBatch=()=>batch.abort();
  parent.signal.addEventListener('abort',cancelBatch,{once:true});
  try{
    const [registration,library]=await Promise.all([json('inhalte/module.json',batch.signal),json('medien/manifest.json',batch.signal)]);
    if(registration?.version!==1||!Array.isArray(registration.modules))throw Error('invalid module directory');
    const clocks=registration.modules.filter(x=>x?.id==='uhr');
    if(clocks.length!==1||!Array.isArray(clocks[0].lessons)||!clocks[0].lessons.length||clocks[0].lessons.length>100||
      new Set(clocks[0].lessons).size!==clocks[0].lessons.length||
      !clocks[0].lessons.every(p=>typeof p==='string'&&pathOK.test(p)&&p.startsWith('uhr/')))throw Error('invalid clock lessons');
    const lessons=await Promise.all(clocks[0].lessons.map(p=>json('inhalte/'+p,batch.signal)));
    const errors=validateContent({version:1,lessons},library);
    if(!Array.isArray(errors)||errors.length)throw Error('invalid clock content');
    for(const x of lessons){safeAudio(library.assets[x.audio.normal]);if(x.audio.slow)safeAudio(library.assets[x.audio.slow]);}
    if(parent.signal.aborted||controller!==parent)return;
    catalogue=lessons; media=library;catalogueState='ready';
    for(const item of modeButtons)item.disabled=false;
    if(mode!=='free')render(false);else syncCatalogueStatus();
  }catch{
    if(!parent.signal.aborted&&controller===parent)catalogueState='failed';
  }finally{
    cancelBatch();parent.signal.removeEventListener('abort',cancelBatch);
    if(controller===parent){
      cataloguePending=false;
      syncCatalogueStatus();
    }
  }
}
void start();
