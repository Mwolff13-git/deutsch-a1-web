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
