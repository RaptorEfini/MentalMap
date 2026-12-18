import {COLORS,ROOT,makeMap,visibleNodes,addNode,removeNode,descendants,validateMap} from './model.js?v=5';
import {layoutOrbit} from './orbit.js?v=5';
import {worldToScreen,screenToWorld,transformCamera,gestureSnapshot,applyGesture,fitCamera,gridGeometry} from './camera.js?v=5';
const $=id=>document.getElementById(id);
const board=$('board'),world=$('world'),nodesEl=$('nodes'),edgesEl=$('connections'),inspector=$('inspector');
const orbitEl=$('node-orbit'),paletteEl=$('orbit-palette'),gridEl=$('canvas-grid');
const KEY='mentalmap.document.v1';
let loadError=false;
let map;
try{const stored=localStorage.getItem(KEY);map=stored?validateMap(JSON.parse(stored)):makeMap(true);}catch{map=makeMap(true);loadError=true;}
let selected=ROOT,view={x:0,y:0,scale:1,angle:0},undo=[],redo=[],toastTimer,installPrompt=null;
const overlayInspector=()=>matchMedia("(max-width:650px) and (orientation:landscape)").matches;
let panelOpen=innerWidth>650,drag=null,pointers=new Map(),pinch=null,orbitOpen=false;
const clone=()=>structuredClone(map);
const current=()=>map.nodes.find(n=>n.id===selected);
const history=before=>{undo.push(before);if(undo.length>100)undo.shift();redo=[];updateHistory();};
function persist(){try{localStorage.setItem(KEY,JSON.stringify(map));$('save-status').textContent='Guardado localmente';}catch{$('save-status').textContent='Sin guardar';toast('No se pudo guardar. Exporta una copia JSON.');}}
function updateHistory(){$('undo').disabled=!undo.length;$('redo').disabled=!redo.length;}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function updateView(){
 world.style.transform='translate('+view.x+'px,'+view.y+'px) rotate('+view.angle+'rad) scale('+view.scale+')';
 const g=gridGeometry(view,board.clientWidth,board.clientHeight);
 gridEl.style.width=g.size+'px';gridEl.style.height=g.size+'px';
 gridEl.style.transform='translate(-50%,-50%) rotate('+view.angle+'rad)';
 gridEl.style.backgroundSize=g.step+'px '+g.step+'px';gridEl.style.backgroundPosition=g.x+'px '+g.y+'px';
 $('zoom-level').textContent=Math.round(view.scale*100)+'%';
 const degrees=Math.round(view.angle*180/Math.PI),rotation=$('rotation-reset');
 rotation.textContent=degrees+'°';rotation.classList.toggle('is-rotated',Math.abs(view.angle)>.001);
 rotation.setAttribute('aria-label','Restablecer rotación del lienzo, actual '+degrees+' grados');
 positionOrbit();
}
function fit(){
 const ns=visibleNodes(map);if(!ns.length)return;
 const w=board.clientWidth,h=board.clientHeight,pad=Math.min(112,w*.12,h*.16);
 const rects=ns.map(n=>{const el=elements.get(n.id);return {x:n.x,y:n.y,halfWidth:Math.max(120,(el?.offsetWidth??186)/2+12),halfHeight:Math.max(48,(el?.offsetHeight??58)/2+10)};});
 view=fitCamera(view,rects,w,h,pad);updateView();
}
function zoomAt(scale,x=board.clientWidth/2,y=board.clientHeight/2){
 const anchor={x,y};view=transformCamera(view,anchor,anchor,{scale});updateView();
}
function rotateAt(angle,x=board.clientWidth/2,y=board.clientHeight/2){
 const anchor={x,y};view=transformCamera(view,anchor,anchor,{angle});updateView();
}
const elements=new Map();
function renderEdges(){
 edgesEl.replaceChildren();
 for(const n of visibleNodes(map)){
  const p=map.nodes.find(p=>p.id===n.parent);if(!p)continue;
  const sign=n.x>=p.x?1:-1, pe=elements.get(p.id), ne=elements.get(n.id);
  const x1=p.x+sign*(pe?.offsetWidth??186)/2,x2=n.x-sign*(ne?.offsetWidth??186)/2,mid=(x1+x2)/2;
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M '+x1+' '+p.y+' C '+mid+' '+p.y+', '+mid+' '+n.y+', '+x2+' '+n.y);
  path.setAttribute('stroke',n.color);edgesEl.append(path);
 }
}
function renderNodes(){
 nodesEl.replaceChildren();elements.clear();
 for(const n of visibleNodes(map)){
  const el=document.createElement('button');el.type='button';el.className='node'+(n.id===ROOT?' root':'')+(n.id===selected?' selected':'');el.dataset.id=n.id;
  el.style.setProperty('--node-color',n.color);el.style.left=n.x+'px';el.style.top=n.y+'px';el.setAttribute('aria-label',n.title);el.setAttribute('aria-pressed',String(n.id===selected));
  const dot=document.createElement('span');dot.className='node-dot';const label=document.createElement('span');label.className='node-label';label.textContent=n.title;el.append(dot,label);
  if(n.notes){const note=document.createElement('span');note.className='note-mark';note.textContent='✎';note.title='Tiene notas';el.append(note);}
  if(n.collapsed){const count=document.createElement('span');count.className='node-count';count.textContent='+'+(descendants(map,n.id).size-1);el.append(count);}
  nodesEl.append(el);elements.set(n.id,el);
 }
 renderEdges();positionOrbit();
}
function renderInspector(){
 const n=current();$('node-properties').hidden=!n;$('empty-selection').hidden=!!n;$('node-count').textContent=map.nodes.length+' idea'+(map.nodes.length===1?'':'s');
 if(!n)return;
 $('node-title').value=n.title;$('node-notes').value=n.notes;$('selected-dot').style.background=n.color;$('node-kind').textContent=n.id===ROOT?'Idea central':'Idea';
 $('add-sibling').disabled=n.id===ROOT;$('delete-node').disabled=n.id===ROOT;$('collapse').disabled=!map.nodes.some(child=>child.parent===n.id);$('collapse').textContent=n.collapsed?'Desplegar ramas':'Plegar ramas';
 $('colors').replaceChildren(...COLORS.map((c,i)=>{const b=document.createElement('button');b.type='button';b.className='swatch';b.style.setProperty('--swatch',c);b.setAttribute('aria-label',['Menta','Azul','Ámbar','Rosa','Cian','Violeta'][i]);b.setAttribute('aria-pressed',String(n.color===c));b.onclick=()=>{if(current().color!==c)change(()=>{current().color=c;});};return b;}));
}
function render(){if(selected&&!visibleNodes(map).some(n=>n.id===selected))selected=ROOT;renderNodes();renderInspector();renderOrbit();$('map-title').value=map.title;updateHistory();}
function select(id,open=false){selected=id;for(const [nid,el] of elements){el.classList.toggle('selected',nid===id);el.setAttribute('aria-pressed',String(nid===id));}renderInspector();showOrbit(open);}
const ICONS={
 edit:'<path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z"/>',
 color:'<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5h-1a1.5 1.5 0 0 1 0-3H16a5 5 0 0 0 5-5c0-2.8-4-5-9-5Z"/><circle cx="7.5" cy="10" r=".7"/><circle cx="10" cy="6.5" r=".7"/><circle cx="15" cy="6.5" r=".7"/>',
 child:'<path d="M12 5v14M5 12h14"/>',
 sibling:'<path d="M5 5v14h4m-4-7h7m5-4v8m-4-4h8"/>',
 collapse:'<path d="m8 9 4 4 4-4M5 18h14"/>',
 expand:'<path d="m8 14 4-4 4 4M5 5h14"/>',
 remove:'<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>'
};
const colorNames=['Menta','Azul','Ámbar','Rosa','Cian','Violeta'];
function orbitActions(n){
 return [
  {id:'edit',label:'Editar idea',run:focusNodeTitle},
  {id:'color',label:'Cambiar color',run:toggleOrbitPalette},
  {id:'child',label:'Añadir rama',run:()=>createIdea()},
  ...(n.id!==ROOT?[{id:'sibling',label:'Añadir idea hermana',run:()=>createIdea(true)},{id:'remove',label:'Eliminar idea',run:deleteIdea}]:[]),
  ...(map.nodes.some(c=>c.parent===n.id)?[{id:'collapse',label:n.collapsed?'Desplegar ramas':'Plegar ramas',icon:n.collapsed?'expand':'collapse',run:toggleCollapse}]:[])
 ];
}
function showOrbit(open){orbitOpen=!!open&&!!current();renderOrbit();}
function renderOrbit(){
 paletteEl.hidden=true;orbitEl.hidden=!orbitOpen;orbitEl.replaceChildren();
 const n=current();if(!orbitOpen||!n)return;
 for(const action of orbitActions(n)){
  const b=document.createElement('button');b.type='button';b.className='orbit-action';b.dataset.action=action.id;
  b.setAttribute('aria-label',action.label);b.title=action.label;
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[action.icon??action.id]+'</svg>';
  if(action.id==='color'){b.style.setProperty('--node-color',n.color);b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','orbit-palette');}
  b.addEventListener('click',e=>{e.stopPropagation();if(action.id!=='color')closePalette();action.run();});
  orbitEl.append(b);
 }
 positionOrbit();
}
function positionOrbit(){
 if(!orbitOpen)return;
 const el=elements.get(selected);if(!el){orbitEl.hidden=true;closePalette();return;}
 const target=el.getBoundingClientRect(),canvas=board.getBoundingClientRect();
 const rect={left:target.left-canvas.left,right:target.right-canvas.left,top:target.top-canvas.top,bottom:target.bottom-canvas.top};
 if(rect.right<0||rect.left>board.clientWidth||rect.bottom<0||rect.top>board.clientHeight){orbitEl.hidden=true;closePalette();return;}
 orbitEl.hidden=false;
 const buttons=[...orbitEl.children],positions=layoutOrbit(rect,{width:board.clientWidth,height:board.clientHeight,top:Math.min(80,board.clientHeight/3),bottom:board.clientHeight-Math.min(68,board.clientHeight/3)},buttons.map(b=>b.dataset.action));
 for(const button of buttons){const p=positions.find(p=>p.id===button.dataset.action);button.hidden=!p;if(p){button.style.left=p.x+'px';button.style.top=p.y+'px';}}
 if(!paletteEl.hidden)positionPalette();
}
function closePalette(){
 paletteEl.hidden=true;
 orbitEl.querySelector('[data-action="color"]')?.setAttribute('aria-expanded','false');
}
function positionPalette(){
 const button=orbitEl.querySelector('[data-action="color"]');if(!button||button.hidden){closePalette();return;}
 const r=button.getBoundingClientRect(),canvas=board.getBoundingClientRect();
 const width=paletteEl.offsetWidth,height=paletteEl.offsetHeight;
 const x=Math.max(8,Math.min(board.clientWidth-width-8,r.left-canvas.left+r.width/2-width/2));
 let y=r.bottom-canvas.top+8;if(y+height>board.clientHeight-8)y=r.top-canvas.top-height-8;
 paletteEl.style.left=x+'px';paletteEl.style.top=Math.max(8,y)+'px';
}
function toggleOrbitPalette(){
 const n=current();if(!n)return;
 if(!paletteEl.hidden){closePalette();return;}
 paletteEl.replaceChildren(...COLORS.map((color,i)=>{
  const swatch=document.createElement('button');swatch.type='button';swatch.className='swatch';swatch.style.setProperty('--swatch',color);
  swatch.setAttribute('aria-label',colorNames[i]);swatch.setAttribute('aria-pressed',String(n.color===color));swatch.title=colorNames[i];
  swatch.addEventListener('click',()=>{closePalette();if(current()?.color!==color)change(()=>{current().color=color;});});
  return swatch;
 }));
 paletteEl.hidden=false;
 orbitEl.querySelector('[data-action="color"]')?.setAttribute('aria-expanded','true');positionPalette();
}
function change(fn){const before=clone();fn();history(before);render();persist();}
function showPanel(open){if(open&&overlayInspector())showOrbit(false);panelOpen=open;inspector.hidden=!open;$('toggle-inspector').setAttribute('aria-expanded',String(open));}
function focusNodeTitle(){if(!current())return;showOrbit(false);showPanel(true);requestAnimationFrame(()=>{$('node-title').focus();$('node-title').select();});}
function createIdea(sibling=false){const n=current();const parent=sibling?n?.parent:n?.id;if(!parent)return;
 change(()=>{const child=addNode(map,parent);selected=child.id;});const {x,y}=worldToScreen(view,current());
 if(x<100||x>board.clientWidth-100||y<90||y>board.clientHeight-90){view.x+=board.clientWidth/2-x;view.y+=board.clientHeight/2-y;updateView();}
 focusNodeTitle();
}
function restore(from,to){if(!from.length)return;to.push(clone());map=from.pop();render();persist();}
function confirmAction(title,copy){return new Promise(resolve=>{const d=$('confirm-dialog');$('dialog-title').textContent=title;$('dialog-copy').textContent=copy;d.returnValue='cancel';d.addEventListener('close',()=>resolve(d.returnValue==='confirm'),{once:true});d.showModal();});}
async function deleteIdea(){const n=current();if(!n||n.id===ROOT)return;const count=descendants(map,n.id).size;if(count>1&&!await confirmAction('Eliminar rama','Se eliminarán esta idea y '+(count-1)+' ideas dependientes. Puedes deshacer el cambio.'))return;
 change(()=>{selected=n.parent;removeNode(map,n.id);});}
function toggleCollapse(){const n=current();if(!n||!map.nodes.some(c=>c.parent===n.id))return;change(()=>{n.collapsed=!n.collapsed;});}
function download(){const blob=new Blob([JSON.stringify(map,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(map.title.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,90)||'mentalmap')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);toast('Mapa exportado.');}
async function importFile(file){if(!file)return;try{if(file.size>25*1024*1024)throw Error('El archivo supera 25 MB.');const imported=validateMap(JSON.parse(await file.text()));if(!await confirmAction('Importar mapa','Se reemplazará el mapa actual. Puedes exportarlo antes de continuar o deshacer el cambio.'))return;change(()=>{map=imported;selected=ROOT;});fit();toast('Mapa importado.');}catch(e){toast(e instanceof SyntaxError?'El archivo no contiene JSON válido.':e.message);}}
function bindField(id,read,write){const input=$(id);let before=null;input.addEventListener('focus',()=>{before=clone();});input.addEventListener('input',()=>{write(input.value);persist();renderNodes();});input.addEventListener('blur',()=>{if(before&&JSON.stringify(before)!==JSON.stringify(map)){history(before);}before=null;const v=read();if(typeof v==='string')input.value=v;});}
bindField('map-title',()=>map.title,v=>map.title=v.trim()||'Mi mapa mental');
bindField('node-title',()=>current()?.title,v=>{if(current())current().title=v.trim()||'Sin título';});
bindField('node-notes',()=>current()?.notes,v=>{if(current())current().notes=v;});
$('add-child').onclick=()=>createIdea();$('add-sibling').onclick=()=>createIdea(true);$('delete-node').onclick=deleteIdea;$('collapse').onclick=toggleCollapse;
$('undo').onclick=()=>restore(undo,redo);$('redo').onclick=()=>restore(redo,undo);
$('rotation-reset').onclick=()=>rotateAt(0);
$('zoom-in').onclick=()=>zoomAt(view.scale*1.2);$('zoom-out').onclick=()=>zoomAt(view.scale/1.2);$('zoom-level').onclick=()=>zoomAt(1);$('fit').onclick=fit;
$('toggle-inspector').onclick=()=>showPanel(!panelOpen);$('close-inspector').onclick=()=>showPanel(false);$('select-root').onclick=()=>select(ROOT,true);
$('export-map').onclick=download;$('import-map').onclick=()=>$('import-file').click();$('import-file').onchange=e=>{importFile(e.target.files[0]);e.target.value='';};
$('new-map').onclick=async()=>{if(await confirmAction('Crear un nuevo mapa','El mapa actual será reemplazado. Puedes exportarlo antes o deshacer el cambio.')){change(()=>{map=makeMap();selected=ROOT;});fit();focusNodeTitle();}};
board.addEventListener('wheel',e=>{
 e.preventDefault();const p=point(e),unit=e.deltaMode===1?16:e.deltaMode===2?board.clientHeight:1;
 const delta=(e.deltaY||e.deltaX)*unit;
 if(e.shiftKey)rotateAt(view.angle+delta*.004,p.x,p.y);
 else zoomAt(view.scale*Math.exp(-delta*.0015),p.x,p.y);
},{passive:false});
function point(e){const r=board.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
const pinchInfo=()=>{const [a,b]=[...pointers.values()];return gestureSnapshot(a,b);};
board.addEventListener('pointerdown',e=>{
 if(e.target.closest('.board-toolbar,.board-bottom,.node-orbit,.orbit-palette')||pointers.size>=2||e.button>0&&e.pointerType==='mouse')return;
 const p=point(e);pointers.set(e.pointerId,p);board.setPointerCapture(e.pointerId);showOrbit(false);if(pointers.size===2){
  // A second finger switches to a camera gesture, not a map edit.
  if(drag?.kind==='node'&&drag.moved){const n=map.nodes.find(n=>n.id===drag.id);n.x=drag.x;n.y=drag.y;renderNodes();}
  drag=null;pinch=pinchInfo();return;
 }
 if(document.activeElement?.matches('input,textarea'))document.activeElement.blur();
 board.focus({preventScroll:true});
 const el=e.target.closest('.node');if(el){select(el.dataset.id);const n=current();drag={kind:'node',id:n.id,start:p,grab:screenToWorld(view,p),x:n.x,y:n.y,before:clone(),moved:false};}else{drag={kind:'pan',start:p,x:view.x,y:view.y,moved:false};}
 board.classList.add('dragging');
});
board.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;const p=point(e);pointers.set(e.pointerId,p);
 if(pinch&&pointers.size===2){const next=pinchInfo();view=applyGesture(view,pinch,next);pinch=next;updateView();return;}
 if(!drag||pointers.size!==1)return;const dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(!drag.moved)return;
 if(drag.kind==='pan'){view.x=drag.x+dx;view.y=drag.y+dy;updateView();}else{const n=map.nodes.find(n=>n.id===drag.id);const pointer=screenToWorld(view,p);n.x=drag.x+pointer.x-drag.grab.x;n.y=drag.y+pointer.y-drag.grab.y;const el=elements.get(n.id);el.style.left=n.x+'px';el.style.top=n.y+'px';renderEdges();}
});
function release(e){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);if(pinch){pinch=null;drag=null;}else if(drag?.kind==='node'){if(drag.moved){history(drag.before);persist();}if(e.type==='pointerup'){if(!drag.moved&&overlayInspector()&&panelOpen)showPanel(false);showOrbit(true);}}else if(drag?.kind==='pan'&&!drag.moved&&e.type==='pointerup')select(null);drag=null;board.classList.remove('dragging');}
board.addEventListener('pointerup',release);board.addEventListener('pointercancel',release);
board.addEventListener('dblclick',e=>{if(e.target.closest('.node'))focusNodeTitle();});
nodesEl.addEventListener('click',e=>{if(e.detail===0&&e.target.closest('.node'))select(e.target.closest('.node').dataset.id,true);});
document.addEventListener('keydown',e=>{
 if(e.target.closest('input,textarea,dialog')||$('confirm-dialog').open)return;
 if(e.key==='Escape'&&orbitOpen){e.preventDefault();showOrbit(false);board.focus({preventScroll:true});return;}
 const mod=e.ctrlKey||e.metaKey;
 if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?restore(redo,undo):restore(undo,redo);return;}
 if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();restore(redo,undo);return;}
 if(!mod&&(e.target===board||e.target.closest('.node'))){const k=e.key.toLowerCase();if(k==='q'||k==='e'){e.preventDefault();rotateAt(view.angle+(k==='q'?-1:1)*Math.PI/12);return;}}
 if(e.target.closest('button')||mod)return;
 if(e.key==='Tab'&&!e.shiftKey&&e.target===board&&current()){e.preventDefault();createIdea();}
 else if(e.key==='Enter'&&current()&&current().id!==ROOT){e.preventDefault();createIdea(true);}
 else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteIdea();}
 else if(e.key==='F2'){e.preventDefault();focusNodeTitle();}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install').hidden=true;}};
window.addEventListener('appinstalled',()=>{$('install').hidden=true;installPrompt=null;});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js?v=5').catch(()=>{});
showPanel(panelOpen);render();requestAnimationFrame(fit);
let previousBoardSize={width:board.clientWidth,height:board.clientHeight};
function resizeBoard(){
 const next={width:board.clientWidth,height:board.clientHeight},old=previousBoardSize;
 if(!next.width||!next.height)return;
 if(next.width!==old.width||next.height!==old.height){
  // Keep the same map-space point at the center of the resized canvas.
  const n=current(),pos=n?worldToScreen(view,n):null,wasVisible=pos&&pos.x>=0&&pos.x<=old.width&&pos.y>=0&&pos.y<=old.height;
  view.x+=(next.width-old.width)/2;view.y+=(next.height-old.height)/2;
  if(wasVisible&&panelOpen&&matchMedia('(orientation:portrait)').matches){
   const {x:px,y:py}=worldToScreen(view,n),padX=Math.min(70,next.width/4),padY=Math.min(70,next.height/4);
   view.x+=Math.max(padX,Math.min(next.width-padX,px))-px;
   view.y+=Math.max(padY,Math.min(next.height-padY,py))-py;
  }
  previousBoardSize=next;updateView();
 }else positionOrbit();
}
if('ResizeObserver'in window)new ResizeObserver(resizeBoard).observe(board);else window.addEventListener('resize',resizeBoard);if(loadError)toast('No fue posible recuperar el mapa anterior.');
