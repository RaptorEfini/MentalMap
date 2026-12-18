import {COLORS,ROOT,makeMap,visibleNodes,addNode,addDetachedNode,removeNode,descendants,validateMap} from './model.js?v=9';
import {layoutOrbit} from './orbit.js?v=9';
import {worldToScreen,screenToWorld,transformCamera,gestureSnapshot,applyGesture,fitCamera,gridGeometry,screenAlignedPlacement,normalizeAngle,edgeCurve} from './camera.js?v=9';
import {createHold,HOLD_SLOP} from './hold.js?v=9';
import {createViewportController,compareViewport} from './viewport.js?v=9';
const $=id=>document.getElementById(id);
const board=$('board'),world=$('world'),nodesEl=$('nodes'),edgesEl=$('connections'),inspector=$('inspector');
const orbitEl=$('node-orbit'),paletteEl=$('orbit-palette'),gridEl=$('canvas-grid'),holdMarker=$('hold-marker');
const hold=createHold({onReady:p=>{
 holdMarker.hidden=!p;
 if(p){holdMarker.style.left=p.x+'px';holdMarker.style.top=p.y+'px';}
}});
const KEY='mentalmap.document.v1';
let loadError=false;
let map;
try{const stored=localStorage.getItem(KEY);map=stored?validateMap(JSON.parse(stored)):makeMap(true);}catch{map=makeMap(true);loadError=true;}
let selected=ROOT,view={x:0,y:0,scale:1,angle:0},undo=[],redo=[],toastTimer,installPrompt=null;
const phone=matchMedia("(max-width:650px), (max-height:500px) and (pointer:coarse)");
const portrait=matchMedia("(orientation:portrait)");
const overlayInspector=()=>phone.matches&&!portrait.matches&&innerWidth<560;
const workspace=board.parentElement;
let sheetExpanded=false,writing=null,cameraResizeGuard=0;
let panelOpen=!phone.matches,drag=null,pointers=new Map(),pinch=null,orbitOpen=false;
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
 const zoom=Math.round(view.scale*100)+'%';
 $('zoom-level').textContent=zoom;$('zoom-menu').textContent=zoom;
 $('zoom-menu').setAttribute('aria-label','Controles de zoom, actual '+zoom);
 const degrees=Math.round(view.angle*180/Math.PI),rotation=$('rotation-reset');
 rotation.textContent=degrees+'°';rotation.classList.toggle('is-rotated',Math.abs(view.angle)>.001);
 rotation.setAttribute('aria-label','Restablecer rotación del lienzo, actual '+degrees+' grados');
 positionOrbit();
}
function fit(){
 const ns=visibleNodes(map);if(!ns.length)return;
 const w=board.clientWidth,h=phone.matches?Math.max(1,board.clientHeight-board.querySelector('.canvas-controls').offsetHeight-16):board.clientHeight,pad=Math.min(112,w*.12,h*.16);
 const rects=ns.map(n=>{const el=elements.get(n.id);return {x:n.x,y:n.y,angle:n.angle,halfWidth:Math.max(120,(el?.offsetWidth??186)/2+12),halfHeight:Math.max(48,(el?.offsetHeight??58)/2+10)};});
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
  const pe=elements.get(p.id),ne=elements.get(n.id);
  const {start,c1,c2,end}=edgeCurve({...p,halfWidth:(pe?.offsetWidth??186)/2},{...n,halfWidth:(ne?.offsetWidth??186)/2});
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M '+start.x+' '+start.y+' C '+c1.x+' '+c1.y+', '+c2.x+' '+c2.y+', '+end.x+' '+end.y);
  path.setAttribute('stroke',n.color);edgesEl.append(path);
 }
}
function renderNodes(){
 nodesEl.replaceChildren();elements.clear();
 for(const n of visibleNodes(map)){
  const el=document.createElement('button');el.type='button';el.className='node'+(n.id===ROOT?' root':'')+(n.id===selected?' selected':'');el.dataset.id=n.id;
  el.style.setProperty('--node-color',n.color);el.style.setProperty('--node-angle',(n.angle??0)+'rad');el.style.left=n.x+'px';el.style.top=n.y+'px';el.setAttribute('aria-label',n.title);el.setAttribute('aria-pressed',String(n.id===selected));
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
 $('node-title').value=n.title;$('node-notes').value=n.notes;$('selected-dot').style.background=n.color;$('node-kind').textContent=n.id===ROOT?'Idea central':n.parent===null?'Idea independiente':'Idea';
 $('add-sibling').disabled=n.parent===null;$('delete-node').disabled=n.id===ROOT;$('collapse').disabled=!map.nodes.some(child=>child.parent===n.id);$('collapse').textContent=n.collapsed?'Desplegar ramas':'Plegar ramas';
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
  ...(n.parent!==null?[{id:'sibling',label:'Añadir idea hermana',run:()=>createIdea(true)}]:[]),
  ...(n.id!==ROOT?[{id:'remove',label:'Eliminar idea',run:deleteIdea}]:[]),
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
 const h=board.clientHeight,controls=board.querySelector('.canvas-controls').getBoundingClientRect();
 const top=phone.matches?30:Math.min(80,h/3),bottom=phone.matches?controls.top-canvas.top-30:h-Math.min(68,h/3);
 const buttons=[...orbitEl.children],positions=layoutOrbit(rect,{width:board.clientWidth,height:h,top,bottom},buttons.map(b=>b.dataset.action));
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
 const bottom=phone.matches?board.querySelector('.canvas-controls').getBoundingClientRect().top-canvas.top-8:board.clientHeight-8;
 let y=r.bottom-canvas.top+8;if(y+height>bottom)y=r.top-canvas.top-height-8;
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
function setSheetExpanded(expanded){
 sheetExpanded=expanded;inspector.classList.toggle('is-expanded',expanded);
 $('sheet-size').setAttribute('aria-expanded',String(expanded));
 $('sheet-size').setAttribute('aria-label',expanded?'Contraer panel':'Ampliar panel');
 if(expanded)showOrbit(false);
}
function showPanel(open){
 if(open&&overlayInspector())showOrbit(false);
 if(!open){if(inspector.contains(document.activeElement))document.activeElement.blur();setSheetExpanded(false);}
 panelOpen=open;inspector.hidden=!open;workspace.classList.toggle('panel-open',open);
 $('toggle-inspector').setAttribute('aria-expanded',String(open));
 $('toggle-inspector').setAttribute('aria-label',open?'Ocultar propiedades':'Mostrar propiedades');
 $('toggle-inspector').title=open?'Ocultar propiedades':'Mostrar propiedades';
}
function focusNodeTitle(){
 if(!current())return;
 if(touchEditing())startWriting('node');
 showOrbit(false);showPanel(true);
 // Direct focus in the tap handler also allows the virtual keyboard on iOS.
 inspector.scrollTop=0;$('inspector-body').scrollTop=0;
 $('node-title').focus({preventScroll:true});$('node-title').select();
}
function setMenu(name,open){
 const toggle=$(name==='file'?'file-menu':'zoom-menu'),options=$(name==='file'?'file-actions':'zoom-options');
 options.classList.toggle('is-open',open);toggle.setAttribute('aria-expanded',String(open));
}
const menuOpen=name=>$(name==='file'?'file-menu':'zoom-menu').getAttribute('aria-expanded')==='true';
$('file-menu').onclick=()=>{setMenu('zoom',false);setMenu('file',!menuOpen('file'));};
$('zoom-menu').onclick=()=>{setMenu('file',false);setMenu('zoom',!menuOpen('zoom'));};
$('file-actions').addEventListener('click',e=>{if(e.target.closest('button'))setMenu('file',false);});
document.addEventListener('pointerdown',e=>{
 if(!board.contains(e.target)||e.target.closest('.canvas-controls,.node-orbit,.orbit-palette'))hold.cancel();
 if(!e.target.closest('#file-menu,#file-actions'))setMenu('file',false);
 if(!e.target.closest('#zoom-menu,#zoom-options'))setMenu('zoom',false);
});
const sheetHandle=$('sheet-size');let sheetDrag=null,skipSheetClick=false;
sheetHandle.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;sheetDrag={id:e.pointerId,y:e.clientY};skipSheetClick=false;sheetHandle.setPointerCapture(e.pointerId);
});
sheetHandle.addEventListener('pointerup',e=>{
 if(sheetDrag?.id!==e.pointerId)return;
 const delta=e.clientY-sheetDrag.y;sheetDrag=null;
 if(Math.abs(delta)<24)return;
 skipSheetClick=true;
 if(delta<0)setSheetExpanded(true);else if(sheetExpanded)setSheetExpanded(false);else showPanel(false);
});
sheetHandle.addEventListener('pointercancel',()=>{sheetDrag=null;skipSheetClick=false;});
sheetHandle.onclick=e=>{if(skipSheetClick&&e.detail){skipSheetClick=false;return;}skipSheetClick=false;setSheetExpanded(!sheetExpanded);};
// The editor can float above the visual viewport without resizing or
// reparenting the actual focused field (important for iOS).
const touchEditing=()=>phone.matches||matchMedia('(any-pointer:coarse)').matches;
const fieldKind=el=>el?.id==='map-title'?'map':el?.id==='node-title'||el?.id==='node-notes'?'node':null;
const topbar=document.querySelector('.topbar');
function setWritingKind(kind){
 document.body.classList.toggle('writing-node',kind==='node');
 document.body.classList.toggle('writing-map',kind==='map');
}
function startWriting(kind){
 if(!touchEditing())return;
 if(writing){
  clearTimeout(writing.timeout);clearTimeout(writing.recovery);writing.recovery=null;writing.closing=false;writing.kind=kind;setWritingKind(kind);
 }else{
  const root=document.documentElement.style;
  const dimensions={shell:document.body.clientHeight,header:topbar.offsetHeight,
   'board-width':board.clientWidth,'board-height':board.clientHeight};
  for(const [key,value] of Object.entries(dimensions))root.setProperty('--writing-'+key,value+'px');
  writing={kind,baseline:viewportController.read(),restorePanel:panelOpen,restoreOrbit:orbitOpen,
   closing:false,sawReduction:false,timeout:null,recovery:null};
  document.body.classList.add('is-writing');setWritingKind(kind);
  hold.cancel();setMenu('file',false);setMenu('zoom',false);showOrbit(false);
  previousBoardSize={width:board.clientWidth,height:board.clientHeight};
 }
 viewportController.sync();
}
function revealWritingField(){
 if(!writing||writing.kind!=='node'||writing.closing)return;
 const field=document.activeElement;
 if(fieldKind(field)!=='node')return;
 const scroller=$('inspector-body'),box=scroller.getBoundingClientRect(),rect=field.getBoundingClientRect();
 if(!box.height)return;
 const top=box.top+4,bottom=box.bottom-4;
 // Scroll only the editor's internal scroller, never the document/canvas.
 if(rect.top<top||rect.height>bottom-top)scroller.scrollTop+=rect.top-top;
 else if(rect.bottom>bottom)scroller.scrollTop+=rect.bottom-bottom;
}
function completeWriting(session=writing){
 if(!session||session!==writing)return;
 clearTimeout(session.timeout);clearTimeout(session.recovery);
 writing=null;
 // Some engines deliver one last layout resize after the visual viewport has recovered.
 cameraResizeGuard=performance.now()+500;
 document.body.classList.remove('is-writing','writing-node','writing-map','has-viewport-reduction');
 for(const key of ['shell','header','board-width','board-height'])document.documentElement.style.removeProperty('--writing-'+key);
 if(!session.restorePanel&&panelOpen)showPanel(false);
 // Absorb the layout restoration without re-centering the camera.
 previousBoardSize={width:board.clientWidth,height:board.clientHeight};updateView();
 if(session.restoreOrbit&&!panelOpen&&current())showOrbit(true);
}
function finishWriting(){
 const session=writing;if(!session||session.closing)return;
 session.closing=true;clearTimeout(session.recovery);session.recovery=null;
 if(fieldKind(document.activeElement))document.activeElement.blur();
 const {reduced}=compareViewport(session.baseline,viewportController.read());
 if(!reduced){completeWriting(session);return;}
 // Keep the canvas frozen throughout keyboard dismissal. Recovery is driven
 // by viewport events; the timeout only releases a session if geometry never returns.
 session.timeout=setTimeout(()=>completeWriting(session),1200);
}
function writingViewportChanged(rect){
 const session=writing;if(!session)return;
 const {reduced,comparable}=compareViewport(session.baseline,rect);
 document.body.classList.toggle('has-viewport-reduction',reduced);
 if(session.closing){if(!reduced)completeWriting(session);return;}
 if(reduced){
  session.sawReduction=true;clearTimeout(session.recovery);session.recovery=null;
 }else if(session.sawReduction&&comparable&&session.recovery===null){
  // A native keyboard can hide without blurring a field. Require recovery
  // to settle briefly, so changing fields doesn't prematurely close editing.
  session.recovery=setTimeout(()=>{
   session.recovery=null;
   if(writing===session&&!session.closing){
    const current=compareViewport(session.baseline,viewportController.read());
    if(current.comparable&&!current.reduced)finishWriting();
   }
  },160);
 }
 revealWritingField();
}
document.addEventListener('focusin',e=>{
 const kind=fieldKind(e.target);
 if(kind&&touchEditing()){startWriting(kind);requestAnimationFrame(revealWritingField);}
});
document.addEventListener('focusout',e=>{
 if(!writing||!fieldKind(e.target))return;
 requestAnimationFrame(()=>{if(writing&&!fieldKind(document.activeElement))finishWriting();});
});
for(const id of ['finish-writing','finish-map-title']){
 $(id).addEventListener('pointerdown',e=>e.preventDefault());
 $(id).onclick=finishWriting;
}
phone.addEventListener('change',()=>{setMenu('file',false);setMenu('zoom',false);});
portrait.addEventListener('change',()=>{
 setMenu('file',false);setMenu('zoom',false);
 // A keyboard may change the CSS orientation on some browsers.
 if(!writing)setSheetExpanded(false);
});

function createIdea(sibling=false){const n=current();const parent=sibling?n?.parent:n?.id;if(!parent)return;
 change(()=>{const child=addNode(map,parent,'Nueva idea',normalizeAngle(-view.angle));selected=child.id;});const {x,y}=worldToScreen(view,current());
 if(x<100||x>board.clientWidth-100||y<90||y>board.clientHeight-90){view.x+=board.clientWidth/2-x;view.y+=board.clientHeight/2-y;updateView();}
 focusNodeTitle();
}
function createDetachedAt(point){
 const pos=screenAlignedPlacement(view,point),before=clone(),node=addDetachedNode(map,pos);
 if(!node){toast('No se puede crear otra idea en este punto.');return;}
 selected=node.id;history(before);render();persist();
 // An already-open inspector may change height from empty to selected.
 // Refresh grid geometry and absorb that resize without moving the camera.
 previousBoardSize={width:board.clientWidth,height:board.clientHeight};updateView();showOrbit(true);
 // No fit, focus, panel toggles or camera changes: the idea appears right at the press.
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
 e.preventDefault();if(writing)return;hold.cancel();const p=point(e),unit=e.deltaMode===1?16:e.deltaMode===2?board.clientHeight:1;
 const delta=(e.deltaY||e.deltaX)*unit;
 if(e.shiftKey)rotateAt(view.angle+delta*.004,p.x,p.y);
 else zoomAt(view.scale*Math.exp(-delta*.0015),p.x,p.y);
},{passive:false});
function point(e){const r=board.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}
const pinchInfo=()=>{const [a,b]=[...pointers.values()];return gestureSnapshot(a,b);};
board.addEventListener('pointerdown',e=>{
 if(writing){e.preventDefault();finishWriting();return;}
 if(e.target.closest('.canvas-controls,.node-orbit,.orbit-palette')||pointers.size>=2||e.button>0&&e.pointerType==='mouse')return;
 const p=point(e);pointers.set(e.pointerId,p);board.setPointerCapture(e.pointerId);showOrbit(false);if(pointers.size===2){
  hold.cancel();
  // A second finger switches to a camera gesture, not a map edit.
  if(drag?.kind==='node'&&drag.moved){const n=map.nodes.find(n=>n.id===drag.id);n.x=drag.x;n.y=drag.y;renderNodes();}
  drag=null;pinch=pinchInfo();return;
 }
 if(document.activeElement?.matches('input,textarea'))document.activeElement.blur();
 board.focus({preventScroll:true});
 const el=e.target.closest('.node');if(el){select(el.dataset.id);const n=current();drag={kind:'node',id:n.id,start:p,grab:screenToWorld(view,p),x:n.x,y:n.y,before:clone(),moved:false};}else{drag={kind:'pan',start:p,x:view.x,y:view.y,moved:false};hold.start(e.pointerId,p);}
 board.classList.add('dragging');
});
board.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;const p=point(e);pointers.set(e.pointerId,p);hold.move(e.pointerId,p);
 if(pinch&&pointers.size===2){const next=pinchInfo();view=applyGesture(view,pinch,next);pinch=next;updateView();return;}
 if(!drag||pointers.size!==1)return;const dx=p.x-drag.start.x,dy=p.y-drag.start.y;if(Math.hypot(dx,dy)>(drag.kind==='pan'?HOLD_SLOP:4))drag.moved=true;if(!drag.moved)return;
 if(drag.kind==='pan'){view.x=drag.x+dx;view.y=drag.y+dy;updateView();}else{const n=map.nodes.find(n=>n.id===drag.id);const pointer=screenToWorld(view,p);n.x=drag.x+pointer.x-drag.grab.x;n.y=drag.y+pointer.y-drag.grab.y;const el=elements.get(n.id);el.style.left=n.x+'px';el.style.top=n.y+'px';renderEdges();}
});
function release(e){
 if(!pointers.has(e.pointerId))return;
 const press=e.type==='pointerup'?hold.end(e.pointerId,point(e)):(hold.cancel(),null);
 pointers.delete(e.pointerId);
 if(pinch){pinch=null;drag=null;}
 else if(drag?.kind==='node'){
  if(drag.moved){history(drag.before);persist();}
  if(e.type==='pointerup'){if(!drag.moved&&overlayInspector()&&panelOpen)showPanel(false);showOrbit(true);}
 }else if(drag?.kind==='pan'&&!drag.moved&&e.type==='pointerup'){
  if(press)createDetachedAt(press);else select(null);
 }
 drag=null;board.classList.remove('dragging');
}
board.addEventListener('pointerup',release);board.addEventListener('pointercancel',release);
board.addEventListener('lostpointercapture',release);
board.addEventListener('contextmenu',e=>{
 if(!e.target.closest('.canvas-controls,.node-orbit,.orbit-palette'))e.preventDefault();
});
window.addEventListener('blur',()=>hold.cancel());
document.addEventListener('visibilitychange',()=>{if(document.hidden)hold.cancel();});
board.addEventListener('dblclick',e=>{if(e.target.closest('.node'))focusNodeTitle();});
nodesEl.addEventListener('click',e=>{if(e.detail===0&&e.target.closest('.node'))select(e.target.closest('.node').dataset.id,true);});
document.addEventListener('keydown',e=>{
 if(writing&&e.key==='Escape'){e.preventDefault();finishWriting();return;}
 if(writing)return;
 if(e.target.closest('input,textarea,dialog')||$('confirm-dialog').open)return;
 if(e.key==='Escape')hold.cancel();
 if(e.key==='Escape'&&(menuOpen('file')||menuOpen('zoom'))){e.preventDefault();const name=menuOpen('file')?'file':'zoom';setMenu(name,false);$(name+'-menu').focus();return;}
 if(e.key==='Escape'&&orbitOpen){e.preventDefault();showOrbit(false);board.focus({preventScroll:true});return;}
 const mod=e.ctrlKey||e.metaKey;
 if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?restore(redo,undo):restore(undo,redo);return;}
 if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();restore(redo,undo);return;}
 if(!mod&&(e.target===board||e.target.closest('.node'))){const k=e.key.toLowerCase();if(k==='q'||k==='e'){e.preventDefault();rotateAt(view.angle+(k==='q'?-1:1)*Math.PI/12);return;}}
 if(e.target.closest('button')||mod)return;
 if(e.key==='Tab'&&!e.shiftKey&&e.target===board&&current()){e.preventDefault();createIdea();}
 else if(e.key==='Enter'&&current()?.parent!=null){e.preventDefault();createIdea(true);}
 else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteIdea();}
 else if(e.key==='F2'){e.preventDefault();focusNodeTitle();}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install').hidden=true;}};
window.addEventListener('appinstalled',()=>{$('install').hidden=true;installPrompt=null;});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js?v=9').catch(()=>{});
showPanel(panelOpen);render();requestAnimationFrame(fit);
let previousBoardSize={width:board.clientWidth,height:board.clientHeight};
function resizeBoard(){
 const next={width:board.clientWidth,height:board.clientHeight},old=previousBoardSize;
 if(!next.width||!next.height)return;
 if(next.width!==old.width||next.height!==old.height){
  if(writing||performance.now()<cameraResizeGuard){previousBoardSize=next;updateView();return;}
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
const viewportController=createViewportController({onChange:writingViewportChanged});
if('ResizeObserver'in window)new ResizeObserver(resizeBoard).observe(board);else window.addEventListener('resize',resizeBoard);if(loadError)toast('No fue posible recuperar el mapa anterior.');
