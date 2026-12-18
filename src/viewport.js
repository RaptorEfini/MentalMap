// No keyboard-specific browser API is required. Publish the visible rectangle
// in layout-viewport CSS pixels, independently of the application's camera.
const positive=(value,fallback)=>Number.isFinite(value)&&value>0?value:fallback;
const finite=value=>Number.isFinite(value)?value:0;
export function readViewport(win){
 const vv=win.visualViewport;
 return {
  left:finite(vv?.offsetLeft),top:finite(vv?.offsetTop),
  width:positive(vv?.width,win.innerWidth),height:positive(vv?.height,win.innerHeight),
  scale:positive(vv?.scale,1)
 };
}
// Used only to recognize recovery when finishing an editing session, not to
// size the editor or infer a particular keyboard height. Normalize page zoom.
export function compareViewport(before,after){
 const width=before.width*before.scale,height=before.height*before.scale;
 const comparable=Math.abs(after.width*after.scale-width)<=Math.max(24,width*.08);
 const reduced=comparable&&height-after.height*after.scale>Math.max(36,height*.08);
 return {comparable,reduced};
}
export function createViewportController({win=window,root=document.documentElement,onChange=()=>{}}={}){
 let frame=null,disposed=false;
 const vv=win.visualViewport;
 function sync(){
  if(disposed)return;
  const rect=readViewport(win);
  for(const key of ['left','top','width','height'])root.style.setProperty('--visual-'+key,rect[key]+'px');
  onChange(rect);
  return rect;
 }
 function schedule(){
  if(disposed||frame!==null)return;
  frame=win.requestAnimationFrame(()=>{frame=null;sync();});
 }
 const listeners=[[win,'resize'],[vv,'resize'],[vv,'scroll'],[win.screen?.orientation,'change']];
 for(const [target,event] of listeners)target?.addEventListener(event,schedule);
 sync();
 return {read:()=>readViewport(win),sync,dispose(){
  disposed=true;
  if(frame!==null)win.cancelAnimationFrame(frame);
  frame=null;
  for(const [target,event] of listeners)target?.removeEventListener(event,schedule);
  for(const key of ['left','top','width','height'])root.style.removeProperty('--visual-'+key);
 }};
}
