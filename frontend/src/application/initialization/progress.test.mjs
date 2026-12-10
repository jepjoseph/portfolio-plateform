import test from "node:test";
import assert from "node:assert/strict";
import {initializationProgress as progress} from "./progress.mjs";
test("initial progress does not report zero modules",()=>assert.deepEqual(progress(),{ready:0,failed:0,total:9,pending:9}));
test("failed modules are not counted ready",()=>assert.deepEqual(progress({a:"ready",b:"error",c:"blocked"}),{ready:1,failed:2,total:9,pending:6}));
test("future modules expand total",()=>assert.equal(progress(Object.fromEntries(Array.from({length:10},(_,i)=>[i,"ready"]))).total,10));
