import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizePublications as summarize} from './publicationStats.mjs';
const record=(id,allowView=true)=>({id,details:{documentId:'pdf',allowView}});
const pub=(records,visible=true)=>({snapshot:{sections:[{sectionKey:'resume',isVisible:visible}],resumeRecords:records}});
test('distinct published resume IDs',()=>assert.deepEqual(summarize([pub([record('A'),record('a')]),pub([record('A'),record('B',false)])]).sharedIds,['a']));
test('hidden sections excluded',()=>assert.deepEqual(summarize([pub([record('a')],false)]).sharedIds,[]));
test('empty publications',()=>assert.deepEqual(summarize([]).sharedIds,[]));
test('malformed snapshot rejected',()=>assert.throws(()=>summarize([{}])));
