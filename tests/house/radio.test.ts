import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIVE } from '../../src/game/house/radio.ts';

test('radio: the live Fiji stations, each with its own secure stream and name', () => {
  assert.equal(LIVE.length, 15);
  for (const s of LIVE) assert.ok(s.url.startsWith('https://') && !s.url.includes('?'), `${s.name}: https, no token that runs out`);
  for (const k of ['id', 'name'] as const) assert.equal(new Set(LIVE.map((c) => c[k])).size, LIVE.length, `no two with the same ${k}`);
  assert.equal(new Set(LIVE.map((s) => s.url)).size, LIVE.length, 'no two on the same stream');
});
