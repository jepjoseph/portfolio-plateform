import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadSession} from './readSession.mjs';
test('same session shares pending read only',async()=>{const s=createReadSession();s.setScope('a');let n=0;const run=async()=>({n:++n});const [a,b]=await Promise.all([s.read('x',run),s.read('x',run)]);assert.equal(n,1);assert.notEqual(a,b);await s.read('x',run);assert.equal(n,2);});
test('session change rejects stale results',async()=>{const s=createReadSession();s.setScope('a');let done;const old=s.read('x',()=>new Promise(r=>done=r));await Promise.resolve();s.setScope('b');assert.equal(await s.read('x',()=>2),2);done(1);await assert.rejects(old,{name:'AbortError'});});
test('guest reads never share',async()=>{const s=createReadSession();let n=0;await Promise.all([s.read('x',()=>++n),s.read('x',()=>++n)]);assert.equal(n,2);});
test('caller cancellation isolated',async()=>{const s=createReadSession();s.setScope('a');const c=new AbortController();c.abort();await assert.rejects(s.read('x',()=>1,c.signal));assert.equal(await s.read('x',()=>2),2);});
test('failure releases pending entry',async()=>{const s=createReadSession();s.setScope('a');await assert.rejects(s.read('x',()=>{throw Error('failure')}));assert.equal(await s.read('x',()=>3),3);});
