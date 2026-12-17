// Menu coordinates use viewport pixels rather than map coordinates, so the
// controls stay finger-sized even when the map is zoomed out.
export const BUTTON_SIZE=44;
export const MENU_GAP=12;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const box=(x,y,size=BUTTON_SIZE)=>({left:x-size/2,right:x+size/2,top:y-size/2,bottom:y+size/2});
const SLOTS={
 edit:[-.43,-1],color:[.43,-1],child:[1,0],sibling:[.43,1],remove:[-.43,1],collapse:[-1,0]
};
export function layoutOrbit(rect,viewport,actions){
 const half=BUTTON_SIZE/2, margin=8, separation=BUTTON_SIZE+8;
 const bounds={left:margin+half,right:viewport.width-margin-half,top:viewport.top??margin+half,bottom:viewport.bottom??viewport.height-margin-half};
 if(bounds.left>bounds.right||bounds.top>bounds.bottom)return [];
 const cx=(rect.left+rect.right)/2,cy=(rect.top+rect.bottom)/2;
 const rx=Math.max((rect.right-rect.left)/2+half+MENU_GAP,60),ry=(rect.bottom-rect.top)/2+half+MENU_GAP;
 // The preferred positions form a static orbit. Extra perimeter candidates
 // allow controls to move to the visible side when a node sits near an edge.
 const preferred=Object.fromEntries(actions.map(id=>{const [x,y]=SLOTS[id];return [id,{x:cx+(y===0?rx*x:Math.max(rx*.43,32)*Math.sign(x)),y:cy+ry*y}];}));
 const candidates=Object.values(preferred);
 for(const y of [cy-ry,cy+ry]){
  const start=Math.max(bounds.left,Math.min(cx-rx,bounds.right));
  const end=Math.min(bounds.right,Math.max(cx+rx,bounds.left));
  for(let x=start;x<=end;x+=separation)candidates.push({x,y});
  candidates.push({x:end,y});
 }
 for(const x of [cx-rx,cx+rx]){
  const start=Math.max(bounds.top,Math.min(cy-ry,bounds.bottom));
  const end=Math.min(bounds.bottom,Math.max(cy+ry,bounds.top));
  for(let y=start;y<=end;y+=separation)candidates.push({x,y});
  candidates.push({x,y:end});
 }
 const placed=[];
 const valid=p=>p.x>=bounds.left&&p.x<=bounds.right&&p.y>=bounds.top&&p.y<=bounds.bottom&&!intersects(box(p.x,p.y,BUTTON_SIZE+8),rect)&&placed.every(q=>!intersects(box(p.x,p.y,BUTTON_SIZE+8),box(q.x,q.y,BUTTON_SIZE)));
 for(const id of actions){
  const p=preferred[id];
  const available=candidates.filter(valid).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
  if(available.length){placed.push({...available[0],id});continue;}
  // At extreme zoom or with very little available space, dock a compact
  // column/row at the nearest visible margin instead of clipping actions.
  const fallback=[];
  for(let x=bounds.left;x<=bounds.right;x+=separation){fallback.push({x,y:bounds.top},{x,y:bounds.bottom});}
  for(let y=bounds.top;y<=bounds.bottom;y+=separation){fallback.push({x:bounds.left,y},{x:bounds.right,y});}
  const free=fallback.filter(q=>placed.every(r=>!intersects(box(q.x,q.y,BUTTON_SIZE+8),box(r.x,r.y,BUTTON_SIZE))));
  const safe=free.filter(valid);
  const nearest=(safe.length?safe:free).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
  if(nearest)placed.push({...nearest,id});
 }
 return placed.map(p=>({...p,x:clamp(p.x,bounds.left,bounds.right),y:clamp(p.y,bounds.top,bounds.bottom)}));
}
