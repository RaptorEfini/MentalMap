import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAngle,worldToScreen,screenToWorld,screenDeltaToWorld,transformCamera,gestureSnapshot,applyGesture,fitCamera,gridGeometry,screenAlignedPlacement,rotateVector,edgeCurve} from '../src/camera.js';
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
const pointClose=(a,b)=>{close(a.x,b.x);close(a.y,b.y);};
const camera={x:310,y:240,scale:1.4,angle:Math.PI/3};
test('world/screen transforms are inverses with rotation and scale',()=>{
 const p={x:-120,y:77};pointClose(screenToWorld(camera,worldToScreen(camera,p)),p);
 pointClose(screenDeltaToWorld({x:0,y:0,scale:2,angle:Math.PI/2},{x:0,y:80}),{x:40,y:0});
});
test('zoom and rotate keep the screen anchor fixed',()=>{
 const anchor={x:120,y:380},p=screenToWorld(camera,anchor);
 const next=transformCamera(camera,anchor,anchor,{scale:2.1,angle:-Math.PI/4});
 pointClose(worldToScreen(next,p),anchor);
});
test('two fingers can translate, rotate and zoom simultaneously',()=>{
 const before=gestureSnapshot({x:100,y:100},{x:200,y:100});
 const after=gestureSnapshot({x:200,y:100},{x:200,y:300});
 const v={x:0,y:0,scale:1,angle:0},next=applyGesture(v,before,after);
 close(next.scale,2);close(next.angle,Math.PI/2);
 pointClose(worldToScreen(next,screenToWorld(v,before)),after);
 pointClose(worldToScreen(next,{x:100,y:100}),{x:200,y:100});
 pointClose(worldToScreen(next,{x:200,y:100}),{x:200,y:300});
});
test('angle wraps smoothly across the half turn',()=>{
 close(normalizeAngle(-179*Math.PI/180-179*Math.PI/180),2*Math.PI/180);
 const before={x:10,y:10,distance:100,angle:179*Math.PI/180};
 const after={...before,angle:-179*Math.PI/180};
 close(applyGesture({x:0,y:0,scale:1,angle:0},before,after).angle,2*Math.PI/180);
});
test('near-coincident fingertips do not cause erratic rotation or scale',()=>{
 const next=applyGesture(camera,{x:0,y:0,distance:2,angle:0},{x:10,y:20,distance:100,angle:Math.PI});
 close(next.angle,camera.angle);close(next.scale,camera.scale);
 pointClose(worldToScreen(next,screenToWorld(camera,{x:0,y:0})),{x:10,y:20});
});
test('fit retains rotation and fits rotated node corners',()=>{
 const rects=[{x:-200,y:-100,halfWidth:100,halfHeight:35},{x:250,y:140,halfWidth:100,halfHeight:40}];
 const view=fitCamera({...camera,angle:Math.PI*.4},rects,500,600,35);
 close(view.angle,Math.PI*.4);
 for(const r of rects)for(const dx of [-r.halfWidth,r.halfWidth])for(const dy of [-r.halfHeight,r.halfHeight]){
  const p=worldToScreen(view,{x:r.x+dx,y:r.y+dy});
  assert.ok(p.x>=35-1e-8&&p.x<=465+1e-8&&p.y>=35-1e-8&&p.y<=565+1e-8);
 }
});
test('grid covers viewport at rotation and repeats with bounded phase',()=>{
 const g=gridGeometry(camera,390,760);
 assert.ok(g.size>=Math.hypot(390,760));close(g.step,28*camera.scale);
 assert.ok(g.x>=0&&g.x<g.step&&g.y>=0&&g.y<g.step);
});

test('new panels face the screen at different camera angles and retain their world orientation',()=>{
 const point={x:195,y:310};
 for(const angle of [89*Math.PI/180,-37*Math.PI/180,Math.PI,-Math.PI,0]){
  const view={...camera,angle},before={...view},node=screenAlignedPlacement(view,point);
  pointClose(worldToScreen(view,node),point);
  close(normalizeAngle(angle+node.angle),0);
  const reset=transformCamera(view,point,point,{angle:0});
  close(normalizeAngle(reset.angle+node.angle),normalizeAngle(-angle));
  assert.deepEqual(view,before);
 }
});
test('fit accounts for node angle and camera angle together',()=>{
 const rects=[{x:-110,y:28,halfWidth:130,halfHeight:29,angle:89*Math.PI/180},{x:170,y:90,halfWidth:105,halfHeight:45,angle:-.64}];
 const view=fitCamera({...camera,angle:.37},rects,420,490,20);
 for(const r of rects)for(const dx of [-r.halfWidth,r.halfWidth])for(const dy of [-r.halfHeight,r.halfHeight]){
  const local=rotateVector({x:dx,y:dy},r.angle),p=worldToScreen(view,{x:r.x+local.x,y:r.y+local.y});
  assert.ok(p.x>=20-1e-8&&p.x<=400+1e-8&&p.y>=20-1e-8&&p.y<=470+1e-8);
 }
});
test('edge curves attach to local sides of independently rotated nodes',()=>{
 const from={x:0,y:0,halfWidth:100,angle:Math.PI/2},to={x:80,y:240,halfWidth:80,angle:-Math.PI/4};
 const curve=edgeCurve(from,to);
 for(const [node,point,handle] of [[from,curve.start,curve.c1],[to,curve.end,curve.c2]]){
  const local=rotateVector({x:point.x-node.x,y:point.y-node.y},-node.angle);
  close(Math.abs(local.x),node.halfWidth);close(local.y,0);
  const tangent=rotateVector({x:handle.x-point.x,y:handle.y-point.y},-node.angle);
  close(tangent.y,0);assert.ok(tangent.x*local.x>0);
 }
});
test('unrotated connectors keep the original curve',()=>{
 assert.deepEqual(edgeCurve({x:0,y:0,halfWidth:100},{x:300,y:60,halfWidth:90}),
 {start:{x:100,y:0},c1:{x:155,y:0},c2:{x:155,y:60},end:{x:210,y:60}});
});
