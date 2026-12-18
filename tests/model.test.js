import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMap,addNode,addDetachedNode,removeNode,visibleNodes,validateMap,ROOT} from '../src/model.js';
test('add and remove nested branches',()=>{const m=makeMap();const a=addNode(m,ROOT),b=addNode(m,a.id);assert.equal(b.parent,a.id);assert.equal(m.nodes.length,3);assert.equal(removeNode(m,ROOT),false);removeNode(m,a.id);assert.equal(m.nodes.length,1);});
test('collapsed descendants are invisible and adding a child unfolds branch',()=>{const m=makeMap();const a=addNode(m,ROOT);addNode(m,a.id);a.collapsed=true;assert.equal(visibleNodes(m).length,2);addNode(m,a.id);assert.equal(visibleNodes(m).length,4);});
test('JSON round trip',()=>{const m=makeMap(true);assert.deepEqual(validateMap(JSON.parse(JSON.stringify(m))),m);});
test('invalid imports are rejected',()=>{const m=makeMap();const a=addNode(m,ROOT),b=addNode(m,a.id);a.parent=b.id;assert.throws(()=>validateMap(m));assert.throws(()=>validateMap({}));});

test('independent ideas keep exact world coordinates and survive JSON round trip',()=>{
 const m=makeMap(true),n=addDetachedNode(m,{x:123.45,y:-678.9}),child=addNode(m,n.id);
 assert.equal(n.parent,null);assert.equal(n.x,123.45);assert.equal(n.y,-678.9);assert.equal(child.parent,n.id);
 assert.deepEqual(validateMap(JSON.parse(JSON.stringify(m))),m);
 assert.equal(m.nodes.filter(n=>n.parent===null).length,2);
});
test('independent branches can collapse and be removed without affecting the central tree',()=>{
 const m=makeMap(true),before=structuredClone(m),n=addDetachedNode(m,{x:13,y:42}),child=addNode(m,n.id);
 n.collapsed=true;assert.ok(!visibleNodes(m).includes(child));assert.ok(visibleNodes(m).includes(n));
 assert.equal(removeNode(m,n.id),true);assert.deepEqual(m,before);
});
test('invalid positions, missing central idea and cycles in detached trees are rejected',()=>{
 const m=makeMap(),n=addDetachedNode(m,{x:0,y:0}),child=addNode(m,n.id);
 assert.equal(addDetachedNode(m,{x:Infinity,y:0}),null);
 assert.equal(addDetachedNode(m,{x:1e6+1,y:0}),null);
 n.parent=child.id;assert.throws(()=>validateMap(m));
 n.parent=null;assert.throws(()=>validateMap({...m,nodes:m.nodes.filter(n=>n.id!==ROOT)}));
 child.parent='missing';assert.throws(()=>validateMap(m));
});

test('older maps without node angles import as horizontal world panels',()=>{
 const m=makeMap(true);for(const n of m.nodes)delete n.angle;
 const migrated=validateMap(m);
 assert.ok(migrated.nodes.every(n=>n.angle===0));assert.equal(migrated.nodes.length,5);
});
test('independent and connected node angles survive JSON export and import',()=>{
 const m=makeMap(),a=addDetachedNode(m,{x:42,y:17,angle:89*Math.PI/180}),b=addNode(m,a.id,'Rama',-.5234);
 assert.equal(a.angle,89*Math.PI/180);assert.equal(b.angle,-.5234);
 assert.deepEqual(validateMap(JSON.parse(JSON.stringify(m))),m);
 b.angle='no válido';assert.throws(()=>validateMap(m));
});
