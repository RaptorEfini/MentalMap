// A stationary press is committed only on release. A second pointer, travel
// beyond the slop, or cancellation invalidates it even after the visual cue.
export const HOLD_DELAY=520;
export const HOLD_SLOP=8;
export function createHold({onReady=()=>{},now=()=>performance.now(),schedule=setTimeout,unschedule=clearTimeout}={}){
 let press=null,timer=null;
 function cancel(){
  if(timer!==null)unschedule(timer);
  timer=null;
  const ready=press?.ready;press=null;
  if(ready)onReady(null);
 }
 function start(id,p){
  cancel();const candidate={id,point:{...p},started:now(),ready:false};press=candidate;
  timer=schedule(()=>{
   if(press!==candidate)return;
   timer=null;candidate.ready=true;onReady(candidate.point);
  },HOLD_DELAY);
 }
 function move(id,p){
  if(press?.id===id&&Math.hypot(p.x-press.point.x,p.y-press.point.y)>HOLD_SLOP)cancel();
 }
 function end(id,p){
  if(press?.id!==id)return null;
  move(id,p);
  const result=press&&now()-press.started>=HOLD_DELAY?press.point:null;
  cancel();return result;
 }
 return {start,move,end,cancel};
}
