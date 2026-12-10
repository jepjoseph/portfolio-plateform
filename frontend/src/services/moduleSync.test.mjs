import test from "node:test";
import assert from "node:assert/strict";
import {affectedModules, createModuleSync, bindModuleSync} from "./moduleSync.mjs";
import {createReadSession} from "./readSession.mjs";
const wait = () => new Promise(r => setTimeout(r, 30));
test("maps only known write routes", () => { assert.deepEqual(affectedModules("PATCH", "/certifications/1"), ["certification", "training"]); assert.deepEqual(affectedModules("GET", "/resumes"), []); assert.deepEqual(affectedModules("POST", "/auth/login"), []); });
test("coalesces affected modules and isolates refresh failures", async () => { const bus = createModuleSync(); const seen = []; const stop = bindModuleSync(bus, [{id:"training",initialize:()=>{seen.push("training");throw Error("failed");}},{id:"certification",initialize:()=>seen.push("certification")}],()=>true,1); bus.publish(["training"]);bus.publish(["training","certification"]);await wait();stop();assert.deepEqual(seen,["training","certification"]); });
test("obsolete scope and cleanup prevent refresh", async () => { const bus=createModuleSync();let current=true,n=0;const stop=bindModuleSync(bus,[{id:"resume",initialize:()=>n++}],()=>current,1);bus.publish(["resume"]);current=false;await wait();stop();current=true;bus.publish(["resume"]);await wait();assert.equal(n,0); });
test("invalidation prevents joining a pre-mutation read", async () => { const s=createReadSession();s.setScope("a");let resolve;const first=s.read("x",()=>new Promise(r=>resolve=r));await Promise.resolve();s.invalidate();assert.equal(await s.read("x",()=>2),2);resolve(1);assert.equal(await first,1); });
