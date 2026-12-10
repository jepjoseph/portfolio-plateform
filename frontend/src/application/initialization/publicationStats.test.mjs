import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizePublications as summarize} from './publicationStats.mjs';
const record=(id,allowView=true)=>({id,details:{documentId:'pdf',allowView}});
const pub=(records,visible=true)=>({snapshot:{sections:[{sectionKey:'resume',isVisible:visible}],resumeRecords:records}});
test('distinct published resume IDs',()=>assert.deepEqual(summarize([pub([record('A'),record('a')]),pub([record('A'),record('B',false)])]).sharedIds,['a']));
test('hidden sections excluded',()=>assert.deepEqual(summarize([pub([record('a')],false)]).sharedIds,[]));
test('empty publications',()=>assert.deepEqual(summarize([]).sharedIds,[]));
test('malformed snapshot rejected',()=>assert.throws(()=>summarize([{}])));

import {verifyPublications} from './publicationStats.mjs';
const portfolios = ['a','b','c'].map(id=>({id,title:id}));
const mockApi = (bad, calls) => ({
  async getPublication(id) { calls.push(id); return {publication:{isPublished:id !== 'c',version:1},primaryRoute:id}; },
  async getPublicPortfolio(id) { if (id === bad) throw Error('404'); return {...pub([record('same')]),version:1,primaryRoute:id}; }
});
test('one failed publication preserves healthy and offline entries',async()=>{
 const entries=await verifyPublications(portfolios,mockApi('b',[]));
 assert.deepEqual(entries.map(x=>x.state),['online','failed','offline']);
 assert.deepEqual(summarize(entries.filter(x=>x.record).map(x=>x.record)).sharedIds,['same']);
});
test('retry checks only failed entries and deduplicates recovered resumes',async()=>{
 const first=await verifyPublications(portfolios,mockApi('b',[])); const calls=[];
 const next=await verifyPublications(portfolios,mockApi(null,calls),first);
 assert.deepEqual(calls,['b']); assert.deepEqual(next.map(x=>x.state),['online','online','offline']);
 assert.deepEqual(summarize(next.filter(x=>x.record).map(x=>x.record)).sharedIds,['same']);
});
test('invalid snapshot and mismatched version are isolated',async()=>{
 const api=mockApi(null,[]); api.getPublicPortfolio=async id=>id==='a'?{version:1,primaryRoute:id,snapshot:{}}:{...pub([]),version:2,primaryRoute:id};
 assert.deepEqual((await verifyPublications(portfolios,api)).map(x=>x.state),['failed','failed','offline']);
});
test('obsolete run stops before further requests',async()=>{
 let active=true; const calls=[]; const api=mockApi(null,calls); api.getPublication=async id=>{calls.push(id);active=false;return {};};
 assert.equal(await verifyPublications(portfolios,api,[],()=>active),null);assert.deepEqual(calls,['a']);
});
