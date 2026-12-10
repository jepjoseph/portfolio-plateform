import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
test('root binds nine adapters and keys providers by authenticated scope',()=>{
 const root=read('../../main.jsx');
 for(const id of ['profile','skill','experience','education','training','certification','project','resume','portfolio']) assert.ok(root.includes(`id: "${id}"`));
 assert.ok(root.includes('key={scope ?? "guest"}'));
 assert.ok(root.includes('<ApplicationInitializer modules={modules}>'));
});
test('legacy draft keys are not read or written directly by providers',()=>{
 for(const name of ['ResumeData','PortfolioDraft']) {
  const source=read(`../../context/${name}Context.jsx`);
  assert.ok(source.includes('encodeURIComponent(ownerId)'));
  assert.ok(source.includes('if (!storageKey) return'));
  assert.ok(source.includes('getItem(storageKey)'));
  assert.doesNotMatch(source,/getItem\((RESUME_STORAGE_KEY|EDITOR_STORAGE_KEY)\)/);
 }
});
