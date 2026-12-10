import test from "node:test";
import assert from "node:assert/strict";
import {createRefreshGuard} from "./refreshGuard.mjs";
import {createModuleSync} from "./moduleSync.mjs";
test("new refresh supersedes old success and failure",()=>{const g=createRefreshGuard();const a=g.begin(),b=g.begin();assert.equal(a.current(),false);assert.equal(a.latest(),false);assert.equal(b.current(),true);});
test("mutation invalidates only affected module",()=>{const bus=createModuleSync();const a=createRefreshGuard(()=>bus.revision("project")).begin();const b=createRefreshGuard(()=>bus.revision("skill")).begin();bus.publish(["project"]);assert.equal(a.current(),false);assert.equal(a.latest(),true);assert.equal(b.current(),true);});
test("cleanup invalidates pending refresh",()=>{const g=createRefreshGuard();const a=g.begin();g.invalidate();assert.equal(a.current(),false);assert.equal(g.begin().current(),true);});
