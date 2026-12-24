// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSources } from '../../src/lib/sources.ts';

test('only real web links become sources', () => {
  assert.deepEqual(cleanSources([
    { url: 'https://met.gov.fj/a', title: 'Fiji Met' }, { url: 'javascript:alert(1)', title: 'bad' }, { url: 'nope' }, null, { url: 'http://a.example/x', title: '' },
  ]), [{ url: 'https://met.gov.fj/a', title: 'Fiji Met', site: 'met.gov.fj' }, { url: 'http://a.example/x', title: 'a.example', site: 'a.example' }]);
});

test('an older server without sources is fine, and the list stays short', () => {
  assert.deepEqual(cleanSources(undefined), []);
  assert.equal(cleanSources(Array.from({ length: 20 }, (_, i) => ({ url: `https://a.example/${i}`, title: 'x' }))).length, 6);
});
