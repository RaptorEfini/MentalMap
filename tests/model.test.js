import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMap,addNode,removeNode,visibleNodes,validateMap,ROOT} from '../src/model.js';
test('add and remove nested branches',()=>{const m=makeMap();const a=addNode(m,ROOT),b=addNode(m,a.id);assert.equal(b.parent,a.id);assert.equal(m.nodes.length,3);assert.equal(removeNode(m,ROOT),false);removeNode(m,a.id);assert.equal(m.nodes.length,1);});
test('collapsed descendants are invisible and adding a child unfolds branch',()=>{const m=makeMap();const a=addNode(m,ROOT);addNode(m,a.id);a.collapsed=true;assert.equal(visibleNodes(m).length,2);addNode(m,a.id);assert.equal(visibleNodes(m).length,4);});
test('JSON round trip',()=>{const m=makeMap(true);assert.deepEqual(validateMap(JSON.parse(JSON.stringify(m))),m);});
test('invalid imports are rejected',()=>{const m=makeMap();const a=addNode(m,ROOT),b=addNode(m,a.id);a.parent=b.id;assert.throws(()=>validateMap(m));assert.throws(()=>validateMap({}));});
