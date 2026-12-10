import test from 'node:test';
import assert from 'node:assert/strict';
import {createCoordinator} from './core.mjs';
test('retry recovers failed dependency and blocked descendants without reloading healthy modules',async()=>{let fail=true,healthy=0;const c=createCoordinator([{id:'a',initialize:()=>{if(fail)throw Error('failed')}},{id:'b',dependencies:['a'],initialize:()=>{}},{id:'healthy',initialize:()=>healthy++}]);await c.start('s');assert.equal(c.getSnapshot().modules.b,'blocked');fail=false;await c.retry('b');assert.deepEqual(c.getSnapshot().modules,{a:'ready',b:'ready',healthy:'ready'});assert.equal(healthy,1);});
test('retry is scoped and cannot start after logout',async()=>{let calls=0;const c=createCoordinator([{id:'a',initialize:()=>{calls++;throw Error('failed')}}]);await c.start('s');c.stop();await c.retry('a');assert.equal(calls,1);});
test('retry failure stays isolated',async()=>{const c=createCoordinator([{id:'a',initialize:()=>{throw Error('failed')}},{id:'b',initialize:()=>{}}]);await c.start('s');await c.retry('a');assert.deepEqual(c.getSnapshot().modules,{a:'error',b:'ready'});});
