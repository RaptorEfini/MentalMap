import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutOrbit,BUTTON_SIZE} from '../src/orbit.js';
const actions=['edit','color','child','sibling','remove','collapse'];
function verify(rect,viewport){
 const positions=layoutOrbit(rect,viewport,actions);
 assert.equal(positions.length,actions.length);
 for(const p of positions){
  assert.ok(p.x>=BUTTON_SIZE/2+8&&p.x<=viewport.width-BUTTON_SIZE/2-8);
  assert.ok(p.y>=viewport.top&&p.y<=viewport.bottom);
  for(const q of positions.filter(q=>q!==p))assert.ok(Math.abs(p.x-q.x)>=BUTTON_SIZE+4||Math.abs(p.y-q.y)>=BUTTON_SIZE+4);
 }
 return positions;
}
test('normal selection places controls around the node',()=>{
 const rect={left:300,right:500,top:220,bottom:290};
 const p=verify(rect,{width:800,height:600,top:65,bottom:540});
 assert.ok(p.find(p=>p.id==='edit').y<rect.top);
 assert.ok(p.find(p=>p.id==='child').x>rect.right);
 assert.ok(p.find(p=>p.id==='remove').y>rect.bottom);
 assert.ok(p.find(p=>p.id==='collapse').x<rect.left);
});
test('narrow mobile viewport keeps buttons inside the canvas',()=>verify({left:135,right:245,top:340,bottom:380},{width:390,height:760,top:65,bottom:700}));
test('selection near top right is repositioned',()=>verify({left:290,right:380,top:15,bottom:65},{width:390,height:760,top:65,bottom:700}));
test('oversized node and tiny zoom keep controls usable',()=>{
 verify({left:-310,right:720,top:280,bottom:480},{width:390,height:760,top:65,bottom:700});
 verify({left:186,right:202,top:368,bottom:376},{width:390,height:760,top:65,bottom:700});
});
