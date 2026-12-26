import {createListeningGate} from './clock-model.js?v=qa-clock-content-p1-20261226';
import {readClockJSON} from './clock-fetch.js?v=qa-clock-content-p1-20261226';
import {adjustTime} from './free-clock-model.js?v=qa-clock-content-p1-20261226';
import {makeClockDial} from './free-clock-dial.js?v=qa-clock-content-p1-20261226';
import {loadClockAudio,voiceClip} from './free-clock-audio.js?v=qa-clock-content-p1-20261226';
import {timeText,timeMatches,shuffled,makeTimePool,selectTimeRound,validateDialogueCatalogue,createPracticeRound} from './clock-practice-model.js?v=qa-clock-content-p1-20261226';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const dual=(tag,de,zh,cls)=>{const n=el(tag,de,cls),s=el('span',zh);s.lang='zh-Hans';n.append(' · ',s);return n;};
const say=(n,de,zh)=>{const s=el('span',zh);s.lang='zh-Hans';n.replaceChildren(de+' · ',s);};
const button=(de,zh,fn,cls)=>{const n=dual('button',de,zh,cls);n.type='button';n.addEventListener('click',fn);return n;};
const focus=n=>{n.tabIndex=-1;n.focus();};
const modeNames={
 quiz:['Lektions-Hörquiz','课程听力'],
 'listen-set':['Hören → Uhr stellen','听音设置时间'],
 'time-expression':['Zeit → Ausdruck','看时间选说法'],
 dialogue:['Zeit im Gespräch','对话中的时间']
};
const instructions={
 quiz:['Wiederhole die bekannten Lektionen.','复习已学课程。'],
 'listen-set':['Höre eine Uhrzeit und stelle die Zeiger.','听录音并设置时钟。'],
 'time-expression':['Wähle die passende Zeitangabe.','选择正确的时间说法。'],
 dialogue:['Hör längere Gespräche und ordne mehrere Zeitangaben zu.','听较长对话，匹配多个时间信息。']
};
export function renderClockPracticeMenu({onChoose}){
 const panel=el('section',undefined,'panel clock-practice'),heading=dual('h2','Üben','练习');
 panel.append(heading);
 for(const [mode,title] of Object.entries(modeNames)){
  const b=button(...title,()=>onChoose(mode),'clock-practice-card');
  b.dataset.practiceMode=mode;b.append(dual('small',...instructions[mode]));panel.append(b);
 }
 return {panel,heading,dispose(){},interrupt(){}};
}
function evidenceParagraph(stimulus){
 const text=stimulus.transcript.de;
 const parts=new Set();
 for(const fact of (Array.isArray(stimulus.facts)?stimulus.facts:[]))if(typeof fact.quoteDe==='string'&&fact.quoteDe)parts.add(fact.quoteDe);
 for(const q of stimulus.questions){
  if(typeof q.evidenceDe==='string'&&q.evidenceDe)parts.add(q.evidenceDe);
  for(const match of q.feedback.de.matchAll(/„([^“]+)“/gu))parts.add(match[1]);
 }
 const ranges=[];
 for(const part of parts){
  let start=text.indexOf(part);
  while(start>=0){ranges.push([start,start+part.length]);start=text.indexOf(part,start+part.length);}
 }
 ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
 const n=el('p',undefined,'clock-transcript');n.lang='de';
 let cursor=0;
 for(const [start,end] of ranges){
  if(end<=cursor)continue;
  if(start>cursor)n.append(text.slice(cursor,start));
  n.append(el('mark',text.slice(Math.max(start,cursor),end)));cursor=end;
 }
 n.append(text.slice(cursor));return n;
}
function selectTimeField(de,zh,count,start=0){
 const label=dual('label',de,zh,'free-clock-field'),input=el('select');
 for(let i=start;i<start+count;i++){const o=el('option',String(i).padStart(2,'0'));o.value=String(i);input.append(o);}
 label.append(input);return {label,input};
}
// Uses existing free-dial geometry (no expression list or revealed target).
function answerClock(format,change,enabled,displayOnly=null){
 const state={hour:displayOnly===null?0:Math.floor(displayOnly/60),minute:displayOnly===null?0:displayOnly%60};
 let chosenHand='minute';
 const root=el('div',undefined,'clock-answer-device');
 const readout=el('p',undefined,'time');
 const h=selectTimeField('Stunde','小时',format==='12h'?12:24,format==='12h'?1:0);
 const m=selectTimeField('Minute','分钟',60);
 const tools=el('div',undefined,'dial-hand-mode'),fields=el('div',undefined,'free-clock-fields'),steps=el('div',undefined,'free-clock-steps');fields.append(h.label,m.label);
 const hands={hour:button('Stundenzeiger','时针',()=>choose('hour')),minute:button('Minutenzeiger','分针',()=>choose('minute'))};
 function choose(hand){if(!enabled())return;chosenHand=hand;paint();}
 for(const [k,b] of Object.entries(hands)){tools.append(b);b.setAttribute('aria-pressed',String(k===chosenHand));}
 const dial=makeClockDial({readTime:()=>state,readHand:()=>chosenHand,chooseHand:choose,change:update});
 function paint(){
  h.input.value=String(format==='12h'?(state.hour%12||12):state.hour);m.input.value=String(state.minute);
  readout.textContent=format==='12h'?timeText((state.hour%12||12)*60+state.minute):timeText(state.hour*60+state.minute);
  for(const [k,b] of Object.entries(hands))b.setAttribute('aria-pressed',String(k===chosenHand));dial.render();
 }
 function update(hour,minute){if(!enabled())return;state.hour=format==='12h'?hour%12:hour;state.minute=minute;paint();change(state.hour*60+state.minute);}
 h.input.addEventListener('change',()=>update(Number(h.input.value),state.minute));
 m.input.addEventListener('change',()=>update(state.hour,Number(m.input.value)));
 for(const [delta,label,zh] of [[-60,'−1 h','减一小时'],[60,'+1 h','加一小时'],[-1,'−1 min','减一分钟'],[1,'+1 min','加一分钟']])steps.append(button(label,zh,()=>{const t=adjustTime(state.hour,state.minute,delta);update(t.hour,t.minute);}));
 const dialWrap=el('div',undefined,'free-clock-dial');dialWrap.append(dial.svg);
 root.append(readout,dialWrap);
 if(displayOnly===null)root.append(tools,fields,steps);
 else dial.svg.style.pointerEvents='none';
 paint();
 return {root,value:()=>state.hour*60+state.minute,freeze:()=>{for(const n of root.querySelectorAll('button,select'))n.disabled=true;dial.svg.style.pointerEvents='none';}};
}
export function renderClockPractice({mode,allowed=()=>true,signal,base=new URL('../',import.meta.url),resolveDialogueAudio,onBack=()=>{}}){
 if(!['listen-set','time-expression','dialogue'].includes(mode))throw Error('invalid practice mode');
 const panel=el('section',undefined,'panel clock-practice free-clock');
 const heading=dual('h2',...modeNames[mode]),body=el('div');
 panel.append(heading,button('Zurück zu Üben','返回练习',()=>{if(active())onBack();}),body);
 let disposed=false,audio=null,gate=null,round=null,items=[],position=0,level=1,index=null,dialogues=null,generation=0,pending=false,abort=new AbortController(),onInterrupt=()=>{};
 const active=()=>!disposed&&!signal?.aborted&&allowed();
 const cancelLoad=()=>abort.abort();
 signal?.addEventListener('abort',cancelLoad,{once:true});
 function stop(){
  gate?.dispose();gate=null;
  if(audio){const a=audio;audio=null;a.pause();a.removeAttribute('src');a.load();a.remove();}
 }
 function resetLoad(){cancelLoad();abort=new AbortController();}
 function play(src,{gated=false,status,sync=()=>{},stopButton,slow=false}={}){
  stop();sync();if(!active())return;if(!src){stopButton.disabled=true;say(status,'Audio nicht verfügbar. Bitte erneut versuchen.','无法播放录音，请重试。');return;}
  const a=el('audio');audio=a;a.hidden=true;a.setAttribute('playsinline','');a.preload='auto';panel.append(a);
  const current=()=>active()&&audio===a;
  if(gated)gate=createListeningGate(a,{document,isCurrent:()=>current()&&(!a.currentSrc||a.currentSrc===src),onChange:unlocked=>{
   if(!current())return;sync();
   if(unlocked)say(status,'Jetzt kannst du prüfen.','现在可以检查答案。');
  }});
  function fail(){if(!current())return;stop();sync();stopButton.disabled=true;say(status,'Audio nicht verfügbar. Bitte erneut abspielen.','无法播放录音，请重试。');}
  a.addEventListener('waiting',()=>{if(current())say(status,'Audio lädt nach …','音频正在缓冲……');});
  a.addEventListener('playing',()=>{if(current())say(status,'Audio läuft …','正在播放……');});
  a.addEventListener('ended',()=>{if(!current())return;stopButton.disabled=true;sync();if(!gated)say(status,'Audio vollständig abgespielt.','录音播放完毕。');else if(!gate?.isUnlocked())say(status,'Bitte die Aufnahme vollständig erneut hören.','请重新完整听一遍。');});
  a.addEventListener('error',fail,{once:true});
  a.src=src;a.playbackRate=slow ? .85 : 1;a.preservesPitch=true;stopButton.disabled=false;
  say(status,'Audio lädt …','正在加载录音……');
  a.play().catch(fail);
 }
 function safeDialogueURL(asset){
  if(resolveDialogueAudio){try{return resolveDialogueAudio(asset)}catch{return null;}}
  const url=new URL(asset.url,base);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname+'medien/'))return null;
  return url.href;
 }
 function showSetup(message){
  generation++;delete body.dataset.clockPracticeQuestion;stop();resetLoad();round=null;items=[];pending=false;onInterrupt=()=>{};
  const setupHeading=dual('h3','Runde vorbereiten','准备本轮');body.replaceChildren(setupHeading,dual('p',...instructions[mode]));
  const labels=mode==='dialogue'?[['1 · Zwei Ereignisse','两个事件'],['2 · Alltag','日常情景'],['3 · Zeitbeziehungen','时间关系']]:[['1 · Volle, halbe und Viertelstunden','整点、半点和一刻钟'],['2 · Vor/nach und rund um halb','整点前后、半点前后'],['3 · Alle Uhrzeiten','所有时间']];
  const field=dual('label','Schwierigkeit','难度','free-clock-field'),choice=el('select');
  labels.forEach(([de,zh],i)=>{const o=el('option',de+' · '+zh);o.value=String(i+1);choice.append(o);});
  choice.value=String(level);field.append(choice);body.append(field);
  const length=dual('label','Rundenlänge','每轮题数','free-clock-field'),count=el('select');
  for(const n of [6,10]){const o=el('option',String(n));o.value=String(n);count.append(o);}
  length.append(count);if(mode!=='dialogue')body.append(length);
  const status=dual('p',...(message??['Wähle eine Stufe.','请选择难度。']),'hint');status.setAttribute('role','status');
  const start=button('Runde starten','开始练习',async()=>{
   if(!active()||pending)return;
   pending=true;start.disabled=true;choice.disabled=true;count.disabled=true;level=Number(choice.value);const countValue=Number(count.value),own=++generation,request=abort;
   say(status,'Aufgaben werden geladen …','正在加载练习……');
   try{
    if(mode==='dialogue'){
     dialogues??=validateDialogueCatalogue(await readClockJSON(new URL('inhalte/uhr-dialog-quiz.json?v=qa-clock-content-p1-20261226',base),{signal:request.signal,cache:'no-store'}));
     items=shuffled(dialogues.filter(x=>x.level===level)).slice(0,3);
     if(items.length!==3)throw Error('incomplete dialogue round');
    }else{
     index??=await loadClockAudio(request.signal);items=selectTimeRound(makeTimePool(index,level,mode),countValue);
     if(items.length!==countValue)throw Error('incomplete clock practice round');
    }
    if(!active()||generation!==own||request.signal.aborted)return;
    if(!items.length){showSetup(['Für diese Stufe sind noch keine geprüften Aufgaben verfügbar.','这一难度暂无经过审核的练习。']);return;}
    round=createPracticeRound(items);position=0;showQuestion();
   }catch{
    if(active()&&generation===own&&!request.signal.aborted){say(status,'Aufgaben konnten nicht geladen werden. Bitte erneut versuchen.','无法加载练习，请重试。');start.disabled=false;choice.disabled=false;count.disabled=false;}
   }finally{if(generation===own)pending=false;}
  },'primary');body.append(start,status);focus(setupHeading);
 }
 function resultScreen(){
  stop();delete body.dataset.clockPracticeQuestion;onInterrupt=()=>{};
  const r=round.summary(),resultHeading=dual('h3','Rundenergebnis','本轮结果');body.replaceChildren(resultHeading);
  body.append(dual('p',r.correct+'/'+r.points+' Erstantworten richtig',r.correct+'/'+r.points+' 道题首次答对','time'));
  if(mode==='dialogue')body.append(dual('p',r.complete+'/'+r.total+' Aufnahmen vollständig richtig',r.complete+'/'+r.total+' 段录音全部答对'));
  body.append(dual('p','Nur diese Runde; kein gespeicherter Lernstand.','仅本轮成绩，不写入学习进度。','hint'),
    button('Neue Runde','新一轮',()=>showSetup()));focus(resultHeading);
 }
 function showQuestion(retry=false){
  stop();const q=items[position];if(!q){resultScreen();return;}
  generation++;body.dataset.clockPracticeQuestion='';const questionHeading=dual('h3','Aufgabe '+(position+1)+' / '+items.length,'第 '+(position+1)+' / '+items.length+' 题','counter');body.replaceChildren(questionHeading);if(retry)body.append(dual('p','Wiederholung ohne Punkte','不计分复习','hint'));
  let submitted=false,choice=-1,answers=[],dial=null,check,timeConfirmed=false,confirmTime;
  const gateRequired=mode!=='time-expression';
  const status=dual('p',gateRequired?'Hör die Aufnahme vollständig.':'Wähle die richtige Form.',gateRequired?'请完整听完录音。':'选择正确的表达。','hint');status.setAttribute('role','status');
  const controls=el('div',undefined,'controls'),feedback=el('div',undefined,'feedback');feedback.hidden=true;
  const stopButton=button('Stopp','停止',()=>{stop();sync();stopButton.disabled=true;say(status,'Wiedergabe gestoppt.','已停止播放。');});stopButton.disabled=true;
  const playButton=button('Audio anhören','播放音频',()=>play(mode==='dialogue'?safeDialogueURL(q.audio.normal):voiceClip(index,q.text),{gated:gateRequired&&!submitted,status,sync,stopButton}),'primary');
  if(gateRequired)controls.append(playButton,stopButton);
  const optionElements=[];
  let optionOrder=[],questionOrders=[];
  function required(){return mode==='dialogue'?answers.length===q.questions.length&&q.questions.every((_,i)=>Number.isInteger(answers[i])&&answers[i]>=0):mode==='listen-set'?timeConfirmed:choice>=0;}
  function sync(){if(check)check.disabled=submitted||!active()||!required()||gateRequired&&!gate?.isUnlocked();}
  function select(index,buttons,current){
   if(!active()||submitted)return;current(index);
   for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',String(i===index));sync();
  }
  if(mode==='dialogue'){
   body.append(dual('h3',q.title.de,q.title.zh),dual('p',q.kind==='dialogue'?'Gespräch':'Mitteilung',q.kind==='dialogue'?'对话':'通知','hint'),controls);
   q.questions.forEach((x,i)=>{
    const block=el('section',undefined,'clock-dialogue-question');block.append(dual('h4',x.prompt.de,x.prompt.zh));
    const options=el('div',undefined,'clock-option-list'),buttons=[];
    const order=shuffled(x.options.map((_,j)=>j));questionOrders.push(order);
    order.forEach((j,k)=>{const b=button(x.options[j].de,x.options[j].zh,()=>select(k,buttons,v=>answers[i]=v));b.setAttribute('aria-pressed','false');buttons.push(b);optionElements.push(b);options.append(b);});
    block.append(options);body.append(block);
   });
  }else if(mode==='listen-set'){
   body.append(dual('p',q.format==='12h'?'Stelle die Uhrzeit im 12-Stunden-Format ein (ohne Tageshälfte).':'Stelle die Uhrzeit im 24-Stunden-Format ein.',q.format==='12h'?'设置12小时制时间（不区分上午下午）。':'设置24小时制时间。'),controls);
   dial=answerClock(q.format,()=>{timeConfirmed=false;confirmTime?.setAttribute('aria-pressed','false');sync();},()=>active()&&!submitted);body.append(dial.root);
   confirmTime=button('Uhrzeit übernehmen','确认设置时间',()=>{if(!active()||submitted)return;timeConfirmed=true;confirmTime.setAttribute('aria-pressed','true');sync();});confirmTime.setAttribute('aria-pressed','false');optionElements.push(confirmTime);body.append(confirmTime);
  }else{
   body.append(dual('p',q.register==='official'?'Welche 24-Stunden-Form passt?':'Welcher Alltagsausdruck passt?',q.register==='official'?'哪个24小时制说法正确？':'哪个日常时间说法正确？'));
   dial=answerClock('24h',()=>{},()=>false,q.target);body.append(dial.root);
   optionOrder=shuffled([q.text,...q.distractors]);const group=el('div',undefined,'clock-option-list');
   optionOrder.forEach((s,k)=>{const b=el('button',s);b.type='button';b.lang='de';b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>select(k,optionElements,v=>choice=v));optionElements.push(b);group.append(b);});body.append(group);
  }
  check=button(mode==='dialogue'?'Alle Antworten prüfen':'Antwort prüfen',mode==='dialogue'?'检查全部答案':'检查答案',()=>{
   if(submitted||!active()||!required()||gateRequired&&!gate?.isUnlocked())return;
   let results;
   if(mode==='dialogue')results=q.questions.map((x,i)=>questionOrders[i][answers[i]]===x.correct);
   else if(mode==='listen-set')results=[timeMatches(dial.value(),q.target,q.format)];
   else results=[optionOrder[choice]===q.text];
   if(retry?!round.has(q.id):!round.submit(q.id,results))return;
   submitted=true;stop();check.disabled=true;optionElements.forEach(b=>b.disabled=true);dial?.freeze();stopButton.disabled=true;
   feedback.hidden=false;feedback.replaceChildren(dual('h3',results.every(Boolean)?'Richtig!':'Lösung',results.every(Boolean)?'答对了！':'参考答案'));
   if(mode==='dialogue'){
    q.questions.forEach((x,i)=>{
     const result=el('section');result.append(dual('p',x.prompt.de,x.prompt.zh),dual('strong',(results[i]?'✓ ':'✗ ')+x.options[x.correct].de,x.options[x.correct].zh),dual('p',x.feedback.de,x.feedback.zh));feedback.append(result);
    });
    const transcript=el('details');transcript.append(dual('summary','Gespräch anzeigen','显示原文'),evidenceParagraph(q),el('p',q.transcript.zh,'clock-transcript'));transcript.lastChild.lang='zh-Hans';feedback.append(transcript);
    controls.append(button('Langsam anhören','慢速播放',()=>play(safeDialogueURL(q.audio.slow??q.audio.normal),{status,stopButton,slow:!q.audio.slow})));
   }else{
    const solution=q.format==='12h'&&mode==='listen-set'?timeText((Math.floor(q.target/60)%12||12)*60+q.target%60):timeText(q.target);
    feedback.append(dual('p',q.text+' = '+solution,q.text+' 表示 '+solution));
    if(mode==='time-expression')controls.append(playButton,stopButton);
   }
   say(status,'Aufgabe abgeschlossen.','本题已完成。');
   const next=button('Weiter','下一题',()=>{if(active()&&submitted){position++;showQuestion();}});feedback.append(button('Noch einmal üben','再练一次',()=>{if(active()&&submitted)showQuestion(true);}),next);if(retry)feedback.append(dual('p','Wiederholung: Ergebnis nicht gewertet.','复习结果不计分。','hint'));
   // Unscored voluntary replay is available above after the answer.
   focus(feedback);
  },'primary');
  if(mode==='time-expression')body.append(controls);
  body.append(status,check,feedback,button('Runde abbrechen','结束本轮',()=>{if(active())showSetup(['Runde beendet; keine Ergebnisse gespeichert.','已结束本轮，未保存成绩。']);}));
  onInterrupt=()=>{
   const hadAudio=!!audio,interrupted=hadAudio&&!audio.ended;
   // The visibility change still revokes every gated listening session.
   // Do not call completed or never-started recordings interrupted.
   stop();stopButton.disabled=true;sync();
   if(!submitted&&gateRequired&&hadAudio){
    if(interrupted)say(status,'Audio unterbrochen; bitte erneut vollständig anhören.','录音中断，请重新完整听一遍。');
    else say(status,'Bitte die Aufnahme erneut vollständig anhören.','请重新完整听一遍录音。');
   }else if(interrupted)say(status,'Wiedergabe unterbrochen. Bitte erneut starten.','播放已中断，请重新播放。');
  };
  sync();focus(questionHeading);
 }
 showSetup();
 return {panel,heading,dispose(){disposed=true;generation++;stop();cancelLoad();signal?.removeEventListener('abort',cancelLoad);},interrupt(){onInterrupt();}};
}
