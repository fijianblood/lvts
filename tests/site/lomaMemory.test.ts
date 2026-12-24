// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearOldLomaMemory } from '../../src/lib/lomaMemory.ts';

test('old saved answers are removed from the browser', () => {
  const removed: string[] = [];
  clearOldLomaMemory({ removeItem: (k) => { removed.push(k); } });
  assert.deepEqual(removed, ['lvts_loma_learned_v1']);
});

test('blocked or missing storage does not crash', () => {
  assert.doesNotThrow(() => clearOldLomaMemory(null));
  assert.doesNotThrow(() => clearOldLomaMemory({ removeItem: () => { throw new Error('blocked'); } }));
});

test('the chat no longer talks to the shared answers table', () => {
  const src = readFileSync(new URL('../../src/lib/useLvtsChat.ts', import.meta.url), 'utf8').toLowerCase();
  for (const gone of ['supabase', 'loma_conversations', 'localstorage.setitem']) assert.ok(!src.includes(gone), gone);
});
