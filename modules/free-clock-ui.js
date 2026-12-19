import {adjustTime,describeTime} from './free-clock-model.js';
function element(tag,text,cls){
  const n=document.createElement(tag); if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;
}
function dual(tag,de,zh,cls){
  const n=element(tag,de,cls),tr=element('span',zh);tr.lang='zh-Hans';n.append(' · ',tr);return n;
}
function select(labelDe,labelZh,count){
  const label=dual('label',labelDe,labelZh,'free-clock-field');
  const input=element('select');
  for(let i=0;i<count;i++){
    const option=element('option',String(i).padStart(2,'0'));option.value=String(i);input.append(option);
  }
  label.append(input);return {label,input};
}
function stepButton(text,meaning,fn){
  const b=element('button',text);b.type='button';b.setAttribute('aria-label',meaning);b.addEventListener('click',fn);return b;
}
export function renderFreeClock(state,analog){
  const panel=element('section',undefined,'panel free-clock');
  const heading=dual('h2','Uhr frei einstellen','自由设置时间');
  panel.append(heading,dual('p','Wähle eine Stunde und eine Minute. Die Zeiger ändern sich sofort.','选择小时和分钟，钟表的指针会立即变化。','hint'));
  const hour=select('Stunde','小时',24),minute=select('Minute','分钟',60);
  const fields=element('div',undefined,'free-clock-fields');fields.append(hour.label,minute.label);
  const grid=element('div',undefined,'learn-grid');
  const dial=element('div',undefined,'free-clock-dial');
  const announcement=element('div',undefined,'free-clock-result'); announcement.setAttribute('aria-live','polite');announcement.setAttribute('aria-atomic','true');
  grid.append(dial,announcement);
  function update(h,m){
    const info=describeTime(h,m);state.hour=h;state.minute=m;
    hour.input.value=String(h);minute.input.value=String(m);
    const t=element('time',info.time,'time');t.dateTime=info.time;
    const time=element('p');time.append(t);
    const periodZh=element('span',info.period.zh);periodZh.lang='zh-Hans';
    const period=element('p',info.period.de+' · ','hint');period.append(periodZh);
    const formal=dual('p','24-Stunden-Form','24 小时制','hint');
    const result=[time,period,formal,element('p',info.formal,'phrase')];
    if(info.informal){result.push(dual('p','Im Alltag','日常说法','hint'),element('p',info.informal));}
    dial.replaceChildren(analog(info.time));announcement.replaceChildren(...result);
  }
  function step(delta){
    const next=adjustTime(state.hour,state.minute,delta);
    update(next.hour,next.minute);
  }
  hour.input.addEventListener('change',()=>update(Number(hour.input.value),state.minute));
  minute.input.addEventListener('change',()=>update(state.hour,Number(minute.input.value)));
  const controls=element('div',undefined,'controls free-clock-steps');
  controls.append(stepButton('−1 h','Eine Stunde zurück · 减一小时',()=>step(-60)),stepButton('+1 h','Eine Stunde vor · 加一小时',()=>step(60)),
    stepButton('−1 min','Eine Minute zurück · 减一分钟',()=>step(-1)),stepButton('+1 min','Eine Minute vor · 加一分钟',()=>step(1)));
  panel.append(fields,controls,grid);update(state.hour,state.minute);
  return {panel,heading};
}
