import {normalizeAngle} from './camera.js?v=8';
export const COLORS=['#79e3c5','#a6b5ff','#f4c675','#f093a9','#69c9ef','#cba0ef'];
export const ROOT='root';
export const VERSION=1;
const MAX_NODES=2000,MAX_COORD=1e6;
export const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
export const makeMap=(demo=false)=>{
 const base={version:VERSION,title:'Mi mapa mental',nodes:[{id:ROOT,parent:null,title:'Idea central',notes:'',color:COLORS[0],x:0,y:0,angle:0,collapsed:false}]};
 if(demo){ base.nodes.push(
 {id:'a',parent:ROOT,title:'Conceptos',notes:'',color:COLORS[1],x:-270,y:-135,angle:0,collapsed:false},
 {id:'b',parent:ROOT,title:'Objetivos',notes:'',color:COLORS[2],x:270,y:-135,angle:0,collapsed:false},
 {id:'c',parent:ROOT,title:'Preguntas',notes:'',color:COLORS[3],x:-270,y:135,angle:0,collapsed:false},
 {id:'d',parent:ROOT,title:'Próximos pasos',notes:'',color:COLORS[4],x:270,y:135,angle:0,collapsed:false});}
 return base;
};
export const descendants=(map,id)=>{const found=new Set([id]);let changed=true;while(changed){changed=false;for(const n of map.nodes)if(found.has(n.parent)&&!found.has(n.id)){found.add(n.id);changed=true;}}return found;};
export const visibleNodes=map=>{
 const byId=new Map(map.nodes.map(n=>[n.id,n]));
 return map.nodes.filter(n=>{let parent=byId.get(n.parent);while(parent){if(parent.collapsed)return false;parent=byId.get(parent.parent);}return true;});
};
export function addNode(map,parentId,title='Nueva idea',angle=0){
 const p=map.nodes.find(n=>n.id===parentId);if(!p)return null;
 p.collapsed=false;const siblings=map.nodes.filter(n=>n.parent===p.id);const sign=p.id===ROOT?(siblings.filter(n=>n.x>p.x).length<=siblings.filter(n=>n.x<p.x).length?1:-1):(p.x>=0?1:-1);
 const x=p.x+sign*260;let y=p.y;const occupied=map.nodes.filter(n=>Math.abs(n.x-x)<215);
 for(let i=0;occupied.some(n=>Math.abs(n.y-y)<100);i++)y=p.y+(i%2===0?1:-1)*Math.ceil((i+1)/2)*115;
 const n={id:uid(),parent:p.id,title,notes:'',color:p.id===ROOT?COLORS[(siblings.length+1)%COLORS.length]:p.color,x,y,angle:normalizeAngle(angle),collapsed:false};map.nodes.push(n);return n;
}
// Disconnected ideas are roots of their own branches, but only ROOT is the
// protected central idea. Their exact world position is supplied by the caller.
export function addDetachedNode(map,{x,y,angle=0},title='Nueva idea'){
 if(map.nodes.length>=MAX_NODES||!Number.isFinite(angle)||!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(x)>MAX_COORD||Math.abs(y)>MAX_COORD)return null;
 const roots=map.nodes.filter(n=>n.parent===null).length;
 const n={id:uid(),parent:null,title,notes:'',color:COLORS[roots%COLORS.length],x,y,angle:normalizeAngle(angle),collapsed:false};
 map.nodes.push(n);return n;
}
export function removeNode(map,id){if(id===ROOT)return false;const removed=descendants(map,id);map.nodes=map.nodes.filter(n=>!removed.has(n.id));return true;}
export function validateMap(value){
 if(!value||value.version!==VERSION||typeof value.title!=='string'||!Array.isArray(value.nodes)||value.nodes.length<1||value.nodes.length>MAX_NODES)throw Error('Formato de mapa no válido.');
 const ids=new Set(),nodes=value.nodes.map(n=>{
  if(!n||typeof n.id!=='string'||!n.id||n.id.length>100||ids.has(n.id)||typeof n.title!=='string'||(n.parent!==null&&typeof n.parent!=='string')||!Number.isFinite(n.x)||!Number.isFinite(n.y)||Math.abs(n.x)>MAX_COORD||Math.abs(n.y)>MAX_COORD||(n.angle!==undefined&&!Number.isFinite(n.angle)))throw Error('Hay ideas con datos no válidos.');
  ids.add(n.id);return {id:n.id,parent:n.parent,title:n.title.trim().slice(0,140)||'Sin título',notes:typeof n.notes==='string'?n.notes.slice(0,10000):'',color:COLORS.includes(n.color)?n.color:COLORS[0],x:n.x,y:n.y,angle:normalizeAngle(n.angle??0),collapsed:n.collapsed===true};
 });
 const byId=new Map(nodes.map(n=>[n.id,n]));
 if(byId.get(ROOT)?.parent!==null)throw Error('Debe existir una idea central.');
 for(const n of nodes){let p=n;const seen=new Set();while(p.parent!==null){if(seen.has(p.id)||!byId.has(p.parent))throw Error('Las conexiones tienen ciclos o referencias inválidas.');seen.add(p.id);p=byId.get(p.parent);}}
 return {version:VERSION,title:value.title.trim().slice(0,100)||'Mi mapa mental',nodes};
}
