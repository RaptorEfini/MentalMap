import test from 'node:test';
import assert from 'node:assert/strict';
import {createHold,HOLD_DELAY,HOLD_SLOP} from '../src/hold.js';
import {addDetachedNode,makeMap} from '../src/model.js';
import {screenAlignedPlacement,worldToScreen} from '../src/camera.js';

function rig(){
 let time=0,id=0;const timers=new Map(),cues=[];
 const hold=createHold({now:()=>time,schedule:(fn,delay)=>{timers.set(++id,{fn,at:time+delay});return id;},unschedule:i=>timers.delete(i),onReady:p=>cues.push(p)});
 const tick=ms=>{time+=ms;for(const [i,t] of timers){if(t.at<=time){timers.delete(i);t.fn();}}};
 return {hold,tick,cues,timers};
}
const p={x:120,y:240};
test('a stationary hold shows a cue then commits only once on release',()=>{
 const {hold,tick,cues,timers}=rig();hold.start(1,p);tick(HOLD_DELAY-1);
 assert.deepEqual(cues,[]);tick(1);assert.deepEqual(cues,[p]);
 assert.deepEqual(hold.end(1,{x:123,y:241}),p);
 assert.deepEqual(cues,[p,null]);assert.equal(hold.end(1,p),null);assert.equal(timers.size,0);
});
test('quick tap does not insert',()=>{
 const {hold,tick,cues,timers}=rig();hold.start(1,p);tick(100);
 assert.equal(hold.end(1,p),null);tick(HOLD_DELAY);assert.deepEqual(cues,[]);assert.equal(timers.size,0);
});
test('moving past slop cancels even if finger returns to its origin',()=>{
 const {hold,tick,cues}=rig();hold.start(1,p);hold.move(1,{x:p.x+HOLD_SLOP+1,y:p.y});hold.move(1,p);
 tick(HOLD_DELAY);assert.equal(hold.end(1,p),null);assert.deepEqual(cues,[]);
});
test('cancellation before or after cue prevents insertion during pinch or lost capture',()=>{
 for(const delay of [100,HOLD_DELAY+50]){
  const {hold,tick,cues,timers}=rig();hold.start(1,p);tick(delay);hold.cancel();tick(HOLD_DELAY);
  assert.equal(hold.end(1,p),null);assert.equal(timers.size,0);
  assert.deepEqual(cues,delay<HOLD_DELAY?[]:[p,null]);
 }
});
test('release outside slop cancels even if no move event was delivered',()=>{
 const {hold,tick}=rig();hold.start(1,p);tick(HOLD_DELAY);
 assert.equal(hold.end(1,{x:p.x,y:p.y+HOLD_SLOP+1}),null);
});
test('held screen point becomes an independent node under a rotated scaled translated camera',()=>{
 const {hold,tick}=rig(),map=makeMap(true),camera={x:171,y:-92,angle:Math.PI*.37,scale:1.83},before={...camera};
 hold.start(1,p);tick(HOLD_DELAY);
 const node=addDetachedNode(map,screenAlignedPlacement(camera,hold.end(1,p)));
 const anchor=worldToScreen(camera,node);
 assert.ok(Math.abs(anchor.x-p.x)<1e-9&&Math.abs(anchor.y-p.y)<1e-9);
 assert.equal(node.parent,null);assert.ok(Math.abs(node.angle+camera.angle)<1e-9);assert.deepEqual(camera,before);
});
