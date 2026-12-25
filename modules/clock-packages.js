export const CLOCK_PACKAGES=[
 {de:'Grundlagen',zh:'基础',ids:['uhr-volle-stunden','uhr-stunden-minuten','uhr-sieben-neunzehn']},
 {de:'Alltagsuhr',zh:'日常时间',ids:['uhr-vor-nach','halb-acht','viertel-vor-acht','uhr-rund-um-halb','uhr-tageszeiten']},
 {de:'Termine und unterwegs',zh:'约会与出行',ids:['uhr-zeit-im-satz','uhr-ungefaehr','uhr-zeitraeume','uhr-unterwegs']},
 {de:'Ergänzung und Wiederholung',zh:'补充与复习',ids:['uhr-regional','uhr-wiederholung']}
];
export function getLessonOrder(catalogue){
 const order=CLOCK_PACKAGES.flatMap(p=>p.ids.map(id=>catalogue.findIndex(x=>x.id===id)));
 return order.length===catalogue.length&&order.every(i=>i>=0)&&new Set(order).size===catalogue.length?order:catalogue.map((_,i)=>i);
}
export function renderClockPackages({catalogue,lessonIndex,progress,onChoose}){
 const root=document.createElement('div');root.className='clock-packages';
 for(const p of CLOCK_PACKAGES){
  const indices=p.ids.map(id=>catalogue.findIndex(x=>x.id===id)).filter(i=>i>=0);
  if(!indices.length)continue;
  const box=document.createElement('details');box.open=indices.includes(lessonIndex);
  const title=document.createElement('summary');
  const results=indices.map(i=>progress?.lessons?.[catalogue[i].id]);
  const zhTitle=document.createElement('span');zhTitle.lang='zh-Hans';zhTitle.textContent=p.zh;
  const zhProgress=document.createElement('span');zhProgress.lang='zh-Hans';
  const attempted=results.filter(x=>x?.attempts>0).length,correct=results.filter(x=>x?.correct>0).length;
  zhProgress.textContent=progress?attempted+'/'+indices.length+' 已练习，'+correct+'/'+indices.length+' 至少答对一次':'暂时无法读取学习进度';
  title.append(p.de+' · ',zhTitle,progress?' — '+attempted+'/'+indices.length+' versucht, '+correct+'/'+indices.length+' mindestens einmal richtig · ':' — Lernstand nicht verfügbar · ',zhProgress);
  box.append(title);
  for(const i of indices){
   const lesson=catalogue[i],button=document.createElement('button');button.type='button';
   button.dataset.clockLessonId=lesson.id;const zh=document.createElement('span');zh.lang='zh-Hans';zh.textContent=lesson.title?.zh??'课程';button.append(lesson.title?.de??lesson.id,' · ',zh);
   if(i===lessonIndex)button.setAttribute('aria-current','true');
   button.addEventListener('click',()=>onChoose(i));box.append(button);
  }
  root.append(box);
 }
 return root;
}
