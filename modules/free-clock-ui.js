import {adjustTime,describeTime,clockExpressions} from './free-clock-model.js?v=qa-clock-content-p1-20261226';
import {makeClockDial} from './free-clock-dial.js?v=qa-clock-content-p1-20261226';
import {loadClockAudio,voiceClip} from './free-clock-audio.js?v=qa-clock-content-p1-20261226';
function element(tag,text,cls){
 const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;
}
function dual(tag,de,zh,cls){
 const n=element(tag,de,cls),tr=element('span',zh);tr.lang='zh-Hans';n.append(' · ',tr);return n;
}
function say(node,de,zh){
 const tr=element('span',zh);tr.lang='zh-Hans';node.replaceChildren(de+' · ',tr);
}
function select(labelDe,labelZh,count){
 const label=dual('label',labelDe,labelZh,'free-clock-field'),input=element('select');
 for(let i=0;i<count;i++){
  const option=element('option',String(i).padStart(2,'0'));option.value=String(i);input.append(option);
 }
 label.append(input);return {label,input};
}
function stepButton(text,meaning,fn){
 const b=element('button',text);b.type='button';b.setAttribute('aria-label',meaning);b.addEventListener('click',fn);return b;
}
const types={official:['24-Stunden-Form','24 小时制'],conversation:['Im Gespräch','日常说法'],contextual:['Mit Tageszeit','带时段'],regional:['Regional','地区说法'],dayEnd:['24:00 als Ende des Vortags','前一天结束时的 24:00']};
const periods={nachts:'夜间',morgens:'早上',vormittags:'上午',mittags:'中午',nachmittags:'下午',abends:'晚上'};
export function renderFreeClock(state,{allowed=()=>true,signal}={}){
 const panel=element('section',undefined,'panel free-clock');
 const heading=dual('h2','Uhr frei einstellen','自由设置时间');
 const help=dual('p','Tippe auf das Zifferblatt oder ziehe einen Zeiger.','点按钟面，或拖动指针。','hint');
 const time=element('time',undefined,'time'),period=element('p',undefined,'hint');
 const readout=element('div',undefined,'dial-readout');readout.append(time,period);
 const mode=element('div',undefined,'dial-hand-mode');mode.setAttribute('role','group');mode.setAttribute('aria-label','Welchen Zeiger einstellen? · 选择要调整的指针');
 const hour=select('Stunde','小时',24),minute=select('Minute','分钟',60);
 const fields=element('div',undefined,'free-clock-fields');fields.append(hour.label,minute.label);
 const status=element('p',undefined,'hint free-audio-status');status.setAttribute('role','status');
 const options=element('div',undefined,'free-expression-list');
 const stopButton=dual('button','Stopp','停止');stopButton.type='button';stopButton.disabled=true;
 const slowLabel=element('label',undefined,'free-slow');
 const slow=element('input');slow.type='checkbox';slowLabel.append(slow,dual('span','Langsam','慢速'));
 const audioTools=element('div',undefined,'free-audio-tools');audioTools.append(slowLabel,stopButton);
 let activeHand='minute',audioIndex=null,sourceFailed=false,disposed=false,player=null,pending=false;
 const loadAbort=new AbortController();
 const cancelLoad=()=>loadAbort.abort();
 if(signal?.aborted)cancelLoad(); else signal?.addEventListener('abort',cancelLoad,{once:true});
 const retry=dual('button','Aufnahmen erneut laden','重新加载录音');retry.type='button';retry.hidden=true;
 retry.addEventListener('click',()=>requestAudio());
 const handMap={hour:dual('button','Stundenzeiger','时针'),minute:dual('button','Minutenzeiger','分针')};
 for(const [id,b] of Object.entries(handMap)){b.type='button';b.addEventListener('click',()=>chooseHand(id));mode.append(b);}
 function chooseHand(hand){
  if(!allowed()||disposed)return;
  activeHand=hand;
  for(const [k,b] of Object.entries(handMap))b.setAttribute('aria-pressed',String(k===hand));
  clock.render();
 }
 const clock=makeClockDial({readTime:()=>state,readHand:()=>activeHand,chooseHand,change:update});
 function stop(report=false){
  if(player){const previous=player;player=null;previous.pause();previous.removeAttribute('src');previous.load();previous.remove();}
  stopButton.disabled=true;
  if(report)say(status,'Wiedergabe gestoppt.','已停止播放。');
 }
 stopButton.addEventListener('click',()=>stop(true));
 function play(src){
  if(!allowed()||disposed)return;
  stop();const current=element('audio');player=current;
  current.setAttribute('playsinline','');current.preload='auto';current.hidden=true;panel.append(current);
  current.src=src;current.playbackRate=slow.checked ? .85 : 1;current.preservesPitch=true;
  stopButton.disabled=false;
  const failure=()=>{if(player===current){stop();say(status,'Audio konnte nicht abgespielt werden.','无法播放录音。')}};
  current.addEventListener('error',failure);
  current.addEventListener('ended',()=>{if(player===current){stop();status.replaceChildren();}});
  say(status,'Audio wird abgespielt …','正在播放录音……');
  current.play().catch(failure);
 }
 function renderPhrases(expressions){
  options.replaceChildren();
  for(const entry of expressions){
   const row=element('div',undefined,'free-expression');
   const src=voiceClip(audioIndex,entry.text);
   const name=dual('small',...types[entry.register],'hint');
   const phrase=element('strong',entry.text);phrase.lang='de';
   const words=element('div');words.append(name,phrase);row.append(words);
   if(src){
    const b=dual('button','Anhören','播放','free-voice-button');b.type='button';
    b.setAttribute('aria-label','Anhören · 播放: '+entry.text);
    b.addEventListener('click',()=>play(src));row.append(b);
   }else if(audioIndex){
    row.append(dual('small','Keine Aufnahme','暂无录音','hint'));
   }
   options.append(row);
  }
 }
 function update(h,m){
  if(!allowed()||disposed)return;
  stop();
  const info=describeTime(h,m);
  state.hour=h;state.minute=m;
  hour.input.value=String(h);minute.input.value=String(m);
  time.textContent=info.time;time.dateTime=info.time;
  const instant=h*60+m,key=instant<240||instant>=1320?'nachts':instant<600?'morgens':instant<720?'vormittags':instant<810?'mittags':instant<1080?'nachmittags':'abends';
  say(period,key,periods[key]);
  clock.render();
  if(!audioIndex&&!sourceFailed)say(status,'Aufnahmen werden geladen …','正在加载录音……');
  else if(!sourceFailed)status.replaceChildren();
  renderPhrases(clockExpressions(h,m));
 }
 function step(delta){const n=adjustTime(state.hour,state.minute,delta);update(n.hour,n.minute);}
 hour.input.addEventListener('change',()=>update(Number(hour.input.value),state.minute));
 minute.input.addEventListener('change',()=>update(state.hour,Number(minute.input.value)));
 const controls=element('div',undefined,'free-clock-steps');
 controls.append(stepButton('−1 h','Eine Stunde zurück · 减一小时',()=>step(-60)),stepButton('+1 h','Eine Stunde vor · 加一小时',()=>step(60)),
  stepButton('−1 min','Eine Minute zurück · 减一分钟',()=>step(-1)),stepButton('+1 min','Eine Minute vor · 加一分钟',()=>step(1)));
 const dial=element('div',undefined,'free-clock-dial');dial.append(clock.svg);
 panel.append(heading,help,readout,dial,mode,fields,controls,dual('h3','So kannst du es sagen','时间的不同说法'),audioTools,options,status,retry);
 chooseHand('minute');update(state.hour,state.minute);
 async function requestAudio(){
  if(disposed||!allowed()||pending||audioIndex)return;
  pending=true;sourceFailed=false;retry.hidden=true;
  say(status,'Aufnahmen werden geladen …','正在加载录音……');
  try{
   const index=await loadClockAudio(loadAbort.signal);
   if(disposed||!allowed())return;
   audioIndex=index;update(state.hour,state.minute);
  }catch{
   if(disposed||!allowed())return;
   sourceFailed=true;say(status,'Die Aufnahmen sind gerade nicht verfügbar. Die Sprechweisen bleiben lesbar.','录音暂时无法加载，仍可查看各种说法。');
   retry.hidden=false;
  }finally{pending=false;}
 }
 void requestAudio();
 return {panel,heading,dispose:()=>{disposed=true;cancelLoad();signal?.removeEventListener('abort',cancelLoad);stop();},interrupt:()=>{if(player&&!player.ended){stop();say(status,'Wiedergabe unterbrochen. Bitte erneut starten.','播放已中断，请重新播放。');}}};
}
