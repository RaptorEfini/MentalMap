// A screen-space camera: translation, uniform scale and clockwise rotation.
// Positions and individual node orientations are stored in world coordinates.
export const MIN_SCALE=.12;
export const MAX_SCALE=3;
const TAU=2*Math.PI;
export const normalizeAngle=radians=>radians>=-Math.PI&&radians<Math.PI?radians||0:((radians+Math.PI)%TAU+TAU)%TAU-Math.PI;
export const clampScale=scale=>Math.max(MIN_SCALE,Math.min(MAX_SCALE,scale));

export function rotateVector({x,y},angle){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x:x*c-y*s,y:x*s+y*c};
}
export function worldToScreen(camera,point){
 const p=rotateVector(point,camera.angle);
 return {x:camera.x+p.x*camera.scale,y:camera.y+p.y*camera.scale};
}
export function screenToWorld(camera,point){
 return screenDeltaToWorld(camera,{x:point.x-camera.x,y:point.y-camera.y});
}
// A new panel faces the user at its creation angle, even on a rotated canvas.
export function screenAlignedPlacement(camera,point){
 return {...screenToWorld(camera,point),angle:normalizeAngle(-camera.angle)};
}
export function screenDeltaToWorld(camera,delta){
 return rotateVector({x:delta.x/camera.scale,y:delta.y/camera.scale},-camera.angle);
}
// Keep the world coordinate under a gesture anchor stationary, or move that
// coordinate to a new anchor when the two-finger centroid also translates.
export function transformCamera(camera,from,to,{scale=camera.scale,angle=camera.angle}={}){
 const anchor=screenToWorld(camera,from);
 const next={x:0,y:0,scale:clampScale(scale),angle:normalizeAngle(angle)};
 const projected=worldToScreen(next,anchor);
 next.x=to.x-projected.x;next.y=to.y-projected.y;
 return next;
}
export function gestureSnapshot(a,b){
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(b.x-a.x,b.y-a.y),angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
export function applyGesture(camera,before,after){
 // When fingertips nearly touch the rotation angle becomes unreliable.
 const stable=before.distance>=12&&after.distance>=12;
 return transformCamera(camera,before,after,{
  scale:stable?camera.scale*after.distance/before.distance:camera.scale,
  angle:stable?camera.angle+normalizeAngle(after.angle-before.angle):camera.angle
 });
}
// Fit oriented world rectangles while retaining camera rotation.
export function fitCamera(camera,rectangles,width,height,pad){
 if(!rectangles.length||width<=0||height<=0)return {...camera};
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const {x,y,halfWidth,halfHeight,angle=0} of rectangles){
  for(const dx of [-halfWidth,halfWidth])for(const dy of [-halfHeight,halfHeight]){
   const local=rotateVector({x:dx,y:dy},angle);
   const p=rotateVector({x:x+local.x,y:y+local.y},camera.angle);
   minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
   minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  }
 }
 const scale=clampScale(Math.min(1.15,(width-2*pad)/Math.max(1,maxX-minX),(height-2*pad)/Math.max(1,maxY-minY)));
 return {x:width/2-(minX+maxX)/2*scale,y:height/2-(minY+maxY)/2*scale,scale,angle:camera.angle};
}
// A finite grid plane covers the viewport at every angle. Its repeat phase
// follows the camera origin, not the screen, so the dots move with the map.
export function gridGeometry(camera,width,height){
 const step=28*camera.scale,size=Math.ceil(Math.hypot(width,height))+2*step;
 const local=rotateVector({x:camera.x-width/2,y:camera.y-height/2},-camera.angle);
 const mod=n=>((n%step)+step)%step;
 return {size,step,x:mod(size/2+local.x-step/2),y:mod(size/2+local.y-step/2)};
}

// Connect the local left/right sides of the two oriented rectangles.
// The handles follow each edge normal, so curves remain attached as nodes turn.
export function edgeCurve(from,to){
 const aAngle=from.angle??0,bAngle=to.angle??0,dx=to.x-from.x,dy=to.y-from.y;
 const sideA=rotateVector({x:dx,y:dy},-aAngle).x>=0?1:-1;
 const sideB=rotateVector({x:dx,y:dy},-bAngle).x>=0?-1:1;
 const normalA=rotateVector({x:sideA,y:0},aAngle),normalB=rotateVector({x:sideB,y:0},bAngle);
 const start={x:from.x+normalA.x*from.halfWidth,y:from.y+normalA.y*from.halfWidth};
 const end={x:to.x+normalB.x*to.halfWidth,y:to.y+normalB.y*to.halfWidth};
 if(aAngle===0&&bAngle===0){
  const mid=(start.x+end.x)/2;
  return {start,c1:{x:mid,y:start.y},c2:{x:mid,y:end.y},end};
 }
 const reach=Math.max(24,Math.min(220,Math.hypot(end.x-start.x,end.y-start.y)/2));
 return {start,c1:{x:start.x+normalA.x*reach,y:start.y+normalA.y*reach},
  c2:{x:end.x+normalB.x*reach,y:end.y+normalB.y*reach},end};
}
