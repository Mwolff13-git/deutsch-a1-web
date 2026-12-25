const dayMinutes=24*60;
const pad=n=>String(n).padStart(2,'0');
const ones=['null','eins','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn','elf','zwölf','dreizehn','vierzehn','fünfzehn','sechzehn','siebzehn','achtzehn','neunzehn'];
const tens=['','','zwanzig','dreißig','vierzig','fünfzig'];
function word(n){
  if(n<20)return ones[n];
  const unit=n%10;
  return (unit?(unit===1?'ein':ones[unit])+'und':'')+tens[Math.floor(n/10)];
}
function assertTime(hour,minute){
  if(!Number.isInteger(hour)||hour<0||hour>=24||!Number.isInteger(minute)||minute<0||minute>=60)throw RangeError('invalid time');
}
export function adjustTime(hour,minute,delta){
  assertTime(hour,minute);
  if(!Number.isSafeInteger(delta))throw RangeError('invalid interval');
  const total=((hour*60+minute+delta%dayMinutes)%dayMinutes+dayMinutes)%dayMinutes;
  return {hour:Math.floor(total/60),minute:total%60};
}
export function describeTime(hour,minute){
  assertTime(hour,minute);
  const time=pad(hour)+':'+pad(minute);
  const formal=(hour===1?'ein':word(hour))+' Uhr'+(minute?' '+word(minute):'');
  const period=hour<6?{de:'nachts',zh:'凌晨'}:hour<10?{de:'morgens',zh:'早上'}:hour<12?{de:'vormittags',zh:'上午'}:hour<14?{de:'mittags',zh:'中午'}:hour<18?{de:'nachmittags',zh:'下午'}:{de:'abends',zh:'晚上'};
  const h12=hour%12||12;
  const next=word(h12%12+1);
  let informal;
  if(minute===0)informal=(h12===1?'ein':word(h12))+' Uhr '+period.de;
  else if(minute===15)informal='Viertel nach '+word(h12)+' ('+period.de+')';
  else if(minute===30)informal='halb '+next+' ('+period.de+')';
  else if(minute===45)informal='Viertel vor '+next+' ('+period.de+')';
  return {time,formal,period,informal:informal??null};
}

// These register rules mirror the original rc10 Android clock.
export function clockExpressions(hour,minute){
 const {formal}=describeTime(hour,minute);
 const m=hour*60+minute;
 const period=m<240||m>=1320?'nachts':m<600?'morgens':m<720?'vormittags':m<810?'mittags':m<1080?'nachmittags':'abends';
 const on=hour%12||12,after=(hour+1)%12||12;
 const n=word(on),next=word(after);
 let c;
 if(!minute)c=n;
 else if(minute===15)c='Viertel nach '+n;
 else if(minute===30)c='halb '+next;
 else if(minute===45)c='Viertel vor '+next;
 else if(minute===25)c='fünf vor halb '+next;
 else if(minute===35)c='fünf nach halb '+next;
 else if(minute<30)c=(minute===1?'eine Minute':word(minute))+' nach '+n;
 else c=(minute===59?'eine Minute':word(60-minute))+' vor '+next;
 const entries=[[formal,'official'],[c,'conversation'],[c+' '+period,'contextual']];
 if(minute===20)entries.push(['zehn vor halb '+next,'conversation']);
 if(minute===40)entries.push(['zehn nach halb '+next,'conversation']);
 if(minute===0)entries.push([(on===1?'ein':n)+' Uhr '+period,'contextual']);
 if(minute===15||minute===45)entries.push([(minute===15?'Viertel ':'dreiviertel ')+next,'regional']);
 if(m===0)entries.push(['Mitternacht','conversation'],['vierundzwanzig Uhr','dayEnd']);
 return [...new Map(entries.map(([text,register])=>[text,{text,register}])).values()];
}

export function setClockAngle(hour,minute,hand,degrees,{tap=false}={}){
 assertTime(hour,minute);
 if(!Number.isFinite(degrees)||!['hour','minute'].includes(hand))throw RangeError('invalid clock angle');
 const normalized=((degrees%360)+360)%360;
 if(hand==='minute')return {hour,minute:Math.round(normalized/6)%60};
 // The dial is 12-hour: retain the selected AM/PM half and existing minutes.
 // A drag points at the rendered hour hand, including its minute offset.
 // A deliberate numeral tap still selects that numeral while retaining minutes.
 const index=Math.round(normalized/30-(tap?0:minute/60));
 return {hour:(hour>=12?12:0)+(index+12)%12,minute};
}
