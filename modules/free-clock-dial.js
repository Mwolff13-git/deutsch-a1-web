import {setClockAngle} from './free-clock-model.js?v=qa-clock-content-p1-20261226';

const ns='http://www.w3.org/2000/svg';
const point=(radius,degrees)=>{
 const radians=degrees*Math.PI/180;
 return {x:50+Math.sin(radians)*radius,y:50-Math.cos(radians)*radius};
};

export function makeClockDial({readTime,readHand,chooseHand,change}){
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 100 100');
 svg.setAttribute('class','free-clock-face');
 svg.setAttribute('aria-hidden','true');
 function shape(tag,attrs,text){
  const el=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(text!==undefined)el.textContent=text;
  svg.append(el);return el;
 }
 shape('circle',{cx:50,cy:50,r:47,class:'dial-rim'});
 for(let i=0;i<60;i++){
  const thick=i%5===0,a=point(thick?39:43,i*6),b=point(44,i*6);
  shape('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:thick?'dial-major':'dial-minor'});
 }
 for(let h=1;h<=12;h++){
  const p=point(33,h*30);
  shape('text',{x:p.x,y:p.y,class:'dial-numeral'},String(h));
 }
 const makeHand=(hand)=>({
  paint:shape('line',{x1:50,y1:50,class:'dial-hand dial-'+hand}),
  area:shape('line',{x1:50,y1:50,class:'dial-hand-hit','data-hand':hand})
 });
 const hour=makeHand('hour'),minute=makeHand('minute');
 shape('circle',{cx:50,cy:50,r:2.6,class:'dial-center'});
 function render(){
  const state=readTime();
  for(const [hand,distance,degrees] of [[hour,21,(state.hour%12+state.minute/60)*30],[minute,40,state.minute*6]]){
   const p=point(distance,degrees);
   for(const line of [hand.paint,hand.area]){
    line.setAttribute('x2',p.x);line.setAttribute('y2',p.y);
   }
  }
  svg.dataset.activeHand=readHand();
 }
 let pointer=null,start=null,dragHand=null,dragging=false;
 function onPosition(e,tap=false){
  const rect=svg.getBoundingClientRect();
  const dx=e.clientX-(rect.left+rect.width/2),dy=e.clientY-(rect.top+rect.height/2);
  if(Math.hypot(dx,dy)<rect.width*.075)return;
  const deg=Math.atan2(dx,-dy)*180/Math.PI;
  const state=readTime(),next=setClockAngle(state.hour,state.minute,readHand(),deg,{tap});
  if(next.hour!==state.hour||next.minute!==state.minute)change(next.hour,next.minute);
 }
 svg.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0)return;
  pointer=e.pointerId;
  let hit=e.target.closest('[data-hand]')?.dataset.hand;
  if(hit){
   // The thicker hit regions overlap near hour/minute coincidences. Pick
   // the nearest painted segment, not SVG DOM paint order; equal segments
   // honor the explicitly chosen hand.
   const rect=svg.getBoundingClientRect();
   const x=(e.clientX-rect.left)/rect.width*100-50,y=(e.clientY-rect.top)/rect.height*100-50;
   const state=readTime();
   const distance=(radius,degrees)=>{
    const end=point(radius,degrees),dx=end.x-50,dy=end.y-50;
    const t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-dx*t,y-dy*t);
   };
   const h=distance(21,(state.hour%12+state.minute/60)*30),m=distance(40,state.minute*6);
   hit=Math.abs(h-m)<.25?readHand():h<m?'hour':'minute';
  }
  // Do not select an overlapping hand until a drag is actually established.
  // The numeral ring is a face tap, even where the long minute hand crosses it.
  dragHand=hit??null;
  start={x:e.clientX,y:e.clientY};dragging=false;
  svg.setPointerCapture?.(pointer);
 });
 function drag(e){
  if(!dragging&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<3)return false;
  if(!dragging){dragging=true;if(dragHand)chooseHand(dragHand);}
  onPosition(e,!dragHand);return true;
 }
 svg.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer||!start)return;
  drag(e);
 });
 function clear(){pointer=null;start=null;dragHand=null;dragging=false;}
 svg.addEventListener('pointerup',e=>{
  if(e.pointerId!==pointer||!start)return;
  // The release event is the last sampled pointer position as well.
  // A pointermove is not guaranteed to precede pointerup at that position.
  if(!drag(e)){
   const rect=svg.getBoundingClientRect();
   const x=(e.clientX-(rect.left+rect.width/2))/rect.width;
   const y=(e.clientY-(rect.top+rect.height/2))/rect.height;
   // A stationary inner-hand click still selects the hand without moving it.
   // Numerals are centered at radius 33; their entire hit zone is outside 28.
   if(dragHand&&Math.hypot(x,y)<.28)chooseHand(dragHand);
   else onPosition(e,true);
  }
  clear();
 });
 for(const event of ['pointercancel','lostpointercapture'])
  svg.addEventListener(event,e=>{if(e.pointerId===pointer)clear();});
 return {svg,render};
}
