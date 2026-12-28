import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnWanted, easeTurn, TURN_RATE } from '../../src/game/house/turning.ts';

test('turning: none for a thumb nearly straight ahead, more the further it is pushed, the same both ways', () => {
  assert.equal(turnWanted(0.1), 0);
  let last = 0;
  for (let s = 0.2; s <= 1; s += 0.1) { const t = turnWanted(s); assert.ok(t > last); assert.equal(turnWanted(-s), -t); last = t; }
  assert.equal(turnWanted(1), TURN_RATE);
  assert.equal(turnWanted(5), TURN_RATE);
});

test('turning: builds up and stops without a jerk, the same at 30 and 120 frames a second', () => {
  const run = (fps: number) => {
    let v = 0, yaw = 0, jump = 0;
    for (let i = 0; i < fps * 2; i++) { const n = easeTurn(v, i < fps ? TURN_RATE : 0, 1 / fps); jump = Math.max(jump, Math.abs(n - v)); v = n; yaw += v / fps; }
    return { v, yaw, jump };
  };
  const a = run(30), b = run(120);
  assert.equal(a.v, 0);
  assert.ok(Math.abs(a.yaw - b.yaw) < 0.05, `${a.yaw} and ${b.yaw}`);
  assert.ok(a.jump < TURN_RATE / 3, 'no sudden start or stop');
});
