// A screen-space camera: translation, uniform scale and clockwise rotation.
// All geometry in saved documents stays in unrotated world coordinates.
export const MIN_SCALE=.12;
export const MAX_SCALE=3;
const TAU=2*Math.PI;
export const normalizeAngle=radians=>((radians+Math.PI)%TAU+TAU)%TAU-Math.PI;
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
 for(const {x,y,halfWidth,halfHeight} of rectangles){
  for(const dx of [-halfWidth,halfWidth])for(const dy of [-halfHeight,halfHeight]){
   const p=rotateVector({x:x+dx,y:y+dy},camera.angle);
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
