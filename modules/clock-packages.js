export const CLOCK_PACKAGES=[
 {de:'Grundlagen',zh:'基础',ids:['uhr-volle-stunden','uhr-stunden-minuten','uhr-sieben-neunzehn']},
 {de:'Alltagsuhr',zh:'日常时间',ids:['uhr-vor-nach','halb-acht','viertel-vor-acht','uhr-rund-um-halb','uhr-tageszeiten']},
 {de:'Termine und unterwegs',zh:'约会与出行',ids:['uhr-zeit-im-satz','uhr-ungefaehr','uhr-zeitraeume','uhr-unterwegs']},
 {de:'Ergänzung und Wiederholung',zh:'补充与复习',ids:['uhr-regional','uhr-wiederholung']}
];
const lessonIds=CLOCK_PACKAGES.flatMap(p=>p.ids);
export const PRIMARY_CLOCK_LESSON_COUNT=lessonIds.length;
// A complete primary roster, not just any nonempty valid lesson array.
// Preserve the existing learning order independently from registration order.
export function getLessonOrder(catalogue){
 const order=lessonIds.map(id=>catalogue.findIndex(x=>x?.id===id));
 if(catalogue.length!==lessonIds.length||order.some(i=>i<0)||new Set(order).size!==catalogue.length)
  throw Error('incomplete primary clock lesson roster');
 return order;
}
const packageSummaries=new WeakMap();
export function refreshClockPackages(root,progress){
 for(const {de,zh,ids} of packageSummaries.get(root)??[]){
  const results=ids.map(id=>progress?.lessons?.[id]);
  const attempted=results.filter(x=>x?.attempts>0).length,correct=results.filter(x=>x?.correct>0).length;
  de.textContent=progress?' — '+attempted+'/'+ids.length+' versucht, '+correct+'/'+ids.length+' mindestens einmal richtig · ':' — Lernstand nicht verfügbar · ';
  zh.textContent=progress?attempted+'/'+ids.length+' 已练习，'+correct+'/'+ids.length+' 至少答对一次':'暂时无法读取学习进度';
 }
}
export function renderClockPackages({catalogue,lessonIndex,progress,onChoose}){
 const root=document.createElement('div');root.className='clock-packages';
 const summaries=[];packageSummaries.set(root,summaries);
 for(const p of CLOCK_PACKAGES){
  const indices=p.ids.map(id=>catalogue.findIndex(x=>x.id===id)).filter(i=>i>=0);
  if(!indices.length)continue;
  const box=document.createElement('details');box.open=indices.includes(lessonIndex);
  const title=document.createElement('summary');
  const zhTitle=document.createElement('span');zhTitle.lang='zh-Hans';zhTitle.textContent=p.zh;
  const deProgress=document.createElement('span');
  const zhProgress=document.createElement('span');zhProgress.lang='zh-Hans';
  summaries.push({de:deProgress,zh:zhProgress,ids:indices.map(i=>catalogue[i].id)});
  title.append(p.de+' · ',zhTitle,deProgress,zhProgress);
  box.append(title);
  for(const i of indices){
   const lesson=catalogue[i],button=document.createElement('button');button.type='button';
   button.dataset.clockLessonId=lesson.id;const zh=document.createElement('span');zh.lang='zh-Hans';zh.textContent=lesson.title?.zh??'课程';button.append(lesson.title?.de??lesson.id,' · ',zh);
   if(i===lessonIndex)button.setAttribute('aria-current','true');
   button.addEventListener('click',()=>onChoose(i));box.append(button);
  }
  root.append(box);
 }
 refreshClockPackages(root,progress);
 return root;
}
