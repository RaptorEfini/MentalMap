import test from 'node:test';
import assert from 'node:assert/strict';
import {readViewport,compareViewport,createViewportController} from '../src/viewport.js';

function fixture(visual=true){
 const win=Object.assign(new EventTarget(),{innerWidth:390,innerHeight:844,screen:{orientation:new EventTarget()}});
 if(visual)win.visualViewport=Object.assign(new EventTarget(),{width:390,height:844,offsetLeft:0,offsetTop:0,scale:1});
 let next=0;const queue=new Map(),styles=new Map(),changes=[];
 win.requestAnimationFrame=fn=>{queue.set(++next,fn);return next;};
 win.cancelAnimationFrame=id=>queue.delete(id);
 const root={style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)}};
 const flush=()=>{const pending=[...queue];queue.clear();for(const [,fn] of pending)fn();};
 const controller=createViewportController({win,root,onChange:rect=>changes.push(rect)});
 return {win,queue,styles,changes,flush,controller};
}

test('publishes available visual rectangle including viewport offsets',()=>{
 const {win,styles,controller}=fixture();
 Object.assign(win.visualViewport,{height:431.5,width:370,offsetTop:42,offsetLeft:8});
 controller.sync();
 assert.equal(styles.get('--visual-height'),'431.5px');
 assert.equal(styles.get('--visual-top'),'42px');
 assert.equal(styles.get('--visual-width'),'370px');
 assert.equal(styles.get('--visual-left'),'8px');
 assert.equal(win.innerHeight,844);
});
test('falls back to window viewport when visualViewport is absent',()=>{
 const {win,styles}=fixture(false);
 assert.deepEqual(readViewport(win),{left:0,top:0,width:390,height:844,scale:1});
 assert.equal(styles.get('--visual-height'),'844px');
});
test('coalesces resize, scroll and orientation events into a single frame',()=>{
 const {win,queue,changes,flush,styles}=fixture();
 win.visualViewport.height=420;
 win.visualViewport.dispatchEvent(new Event('resize'));
 win.visualViewport.offsetTop=18;win.visualViewport.dispatchEvent(new Event('scroll'));
 win.dispatchEvent(new Event('resize'));win.screen.orientation.dispatchEvent(new Event('change'));
 assert.equal(queue.size,1);assert.equal(changes.length,1);
 flush();assert.equal(changes.length,2);assert.equal(styles.get('--visual-height'),'420px');assert.equal(styles.get('--visual-top'),'18px');
});
test('dispose cancels pending frame, removes listeners and CSS variables',()=>{
 const {win,queue,changes,flush,controller,styles}=fixture();
 win.visualViewport.dispatchEvent(new Event('resize'));
 controller.dispose();
 assert.equal(queue.size,0);assert.equal(styles.size,0);
 win.visualViewport.dispatchEvent(new Event('scroll'));win.dispatchEvent(new Event('resize'));
 flush();assert.equal(changes.length,1);assert.equal(styles.size,0);
});
test('detects a substantial loss of available height and recovery without guessing keyboard size',()=>{
 const initial={width:390,height:844,scale:1,left:0,top:0};
 assert.deepEqual(compareViewport(initial,{...initial,height:480,top:60}),{comparable:true,reduced:true});
 assert.deepEqual(compareViewport(initial,{...initial,height:825}),{comparable:true,reduced:false});
 assert.deepEqual(compareViewport(initial,initial),{comparable:true,reduced:false});
});
test('browser pinch zoom and rotation are not treated as keyboard-height changes',()=>{
 const initial={width:390,height:844,scale:1};
 assert.deepEqual(compareViewport(initial,{width:195,height:422,scale:2}),{comparable:true,reduced:false});
 assert.deepEqual(compareViewport(initial,{width:844,height:390,scale:1}),{comparable:false,reduced:false});
});
