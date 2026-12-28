import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoQuality, LEVELS, type Level } from '../../src/game/house/quality.ts';

/** Play for `secs`, each frame as long as `len` says for the level it's on. */
const play = (q: AutoQuality, secs: number, len: (l: Level) => number) => { const seen: Level[] = []; for (let t = 0; t < secs;) { const dt = len(q.level); t += dt; const n = q.frame(dt); if (n) seen.push(n); } return seen; };

test('quality: a phone that keeps up stays on High', () => assert.deepEqual(play(new AutoQuality(), 60, () => 1 / 55), []));
test('quality: a slow phone steps down until it is smooth, and stays there', () => {
  assert.deepEqual(play(new AutoQuality(), 60, (l) => ({ high: 1 / 25, medium: 1 / 45, low: 1 / 60 })[l]), ['medium']);
  assert.deepEqual(play(new AutoQuality(), 60, (l) => ({ high: 1 / 21, medium: 1 / 27, low: 1 / 40 })[l]), ['medium', 'low']);
});
test('quality: a phone held at 30 frames by its battery saver goes back to High, with no flicking up and down', () => {
  assert.deepEqual(play(new AutoQuality(), 120, () => 1 / 30), ['medium', 'high']);
});
test('quality: a short hiccup changes nothing', () => { const q = new AutoQuality(); play(q, 5, () => 1 / 60); assert.deepEqual([...play(q, 1, () => 1 / 15), ...play(q, 20, () => 1 / 60)], []); });
test('quality: each level draws less than the one above', () => { assert.ok(LEVELS.high.sharp > LEVELS.medium.sharp && LEVELS.medium.sharp > LEVELS.low.sharp && LEVELS.high.far > LEVELS.medium.far && LEVELS.medium.far > LEVELS.low.far); });
