import test from "node:test";
import assert from "node:assert/strict";
import {createReadSession} from "./readSession.mjs";
test("obsolete nonshared operation cannot return success", async () => {
  const s=createReadSession(); s.setScope("a"); let finish;
  const task=s.guard(()=>new Promise(r=>finish=r)); s.setScope("b"); finish(1);
  await assert.rejects(task,{name:"AbortError"}); assert.equal(await s.guard(()=>2),2);
});
test("obsolete nonshared failure is rejected as cancellation", async () => {
  const s=createReadSession(); s.setScope("a"); let fail;
  const task=s.guard(()=>new Promise((_,r)=>fail=r)); s.setScope(null); fail(Error("old failure"));
  await assert.rejects(task,{name:"AbortError"});
});
test("guard forwards cancellation without retry", async () => {
  const s=createReadSession(); s.setScope("a"); let n=0; const c=new AbortController();
  await assert.rejects(s.guard(signal=>{n++;c.abort();signal.throwIfAborted();},c.signal),{name:"AbortError"}); assert.equal(n,1);
});
test("same scope retains epoch, changed scope replaces epoch",()=>{const s=createReadSession();s.setScope("a");const epoch=s.epoch();s.setScope("a");assert.equal(s.epoch(),epoch);s.setScope("b");assert.notEqual(s.epoch(),epoch);assert.equal(epoch.signal.aborted,true);});
