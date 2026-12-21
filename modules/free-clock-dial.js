import {setClockAngle} from './free-clock-model.js';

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
 let pointer=null,start=null;
 function onPosition(e){
  const rect=svg.getBoundingClientRect();
  const dx=e.clientX-(rect.left+rect.width/2),dy=e.clientY-(rect.top+rect.height/2);
  if(Math.hypot(dx,dy)<rect.width*.075)return;
  const deg=Math.atan2(dx,-dy)*180/Math.PI;
  const state=readTime(),next=setClockAngle(state.hour,state.minute,readHand(),deg);
  if(next.hour!==state.hour||next.minute!==state.minute)change(next.hour,next.minute);
 }
 svg.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0)return;
  pointer=e.pointerId;
  const hit=e.target.closest('[data-hand]')?.dataset.hand;
  if(hit)chooseHand(hit);
  start=hit?{x:e.clientX,y:e.clientY}:null;
  svg.setPointerCapture?.(pointer);
  if(!hit)onPosition(e);
 });
 svg.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer||start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<3)return;
  start=null;onPosition(e);
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])
  svg.addEventListener(event,e=>{if(e.pointerId===pointer){pointer=null;start=null}});
 return {svg,render};
}
