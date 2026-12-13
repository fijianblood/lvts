// Stage 2 of the kids' ideas (Dec 2026): swimming in the pool, more chores, tray seats. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterAt, POOL_WATER, POOL_GATE, poolSolids } from '../../src/game/house/swim.ts';
import { roamSolids, blocked } from '../../src/game/house/collision.ts';
import { PLAN, footprint } from '../../src/game/house/raiwaiPlan.ts';
import { CHORES } from '../../src/game/house/chores.ts';
import { RIDE_SEATS } from '../../src/game/house/rides.ts';

test('swimming: the pool\'s water is where you swim, the deck round it is dry land', () => {
  const mid = [(POOL_WATER.x0 + POOL_WATER.x1) / 2, (POOL_WATER.z0 + POOL_WATER.z1) / 2];
  assert.equal(waterAt(mid[0], mid[1]), POOL_WATER.y);
  assert.equal(waterAt(POOL_WATER.x0 - 1, mid[1]), null, 'the deck');
  assert.equal(waterAt(0, 0), null, 'at home');
});

test('swimming: in through the pool\'s gate (the rest of its front fence holds), and nothing solid in the water', () => {
  const pool = PLAN.find((p) => p.kind === 'pool')!, f = footprint(pool), w = roamSolids();
  assert.ok(poolSolids().length > 0);
  const gateX = (POOL_GATE.x0 + POOL_GATE.x1) / 2;
  assert.ok(!blocked([gateX, f.z0], 0.3, w, []), 'through the gate');
  assert.ok(blocked([f.x0 + 3, f.z0], 0.3, w, []), 'not through the fence');
  for (let x = POOL_WATER.x0 + 1; x < POOL_WATER.x1; x += 2) for (let z = POOL_WATER.z0 + 0.5; z < POOL_WATER.z1; z += 2) assert.ok(!blocked([x, z], 0.3, w, []), `open water at ${x}, ${z}`);
});

test('chores: the new ones are there, with more stars to earn than before', () => {
  for (const id of ['beds', 'toys', 'table', 'bathroom', 'leaves', 'carwash']) assert.ok(CHORES.some((c) => c.id === id), id);
  assert.ok(CHORES.reduce((n, c) => n + c.stars, 0) >= 30);
  assert.equal(new Set(CHORES.flatMap((c) => c.steps.map((s) => s.id))).size, CHORES.reduce((n, c) => n + c.steps.length, 0), 'step ids are unique');
});

test('riding: the pickups have four more places in the open tray, behind the cab', () => {
  const tray = RIDE_SEATS.pickup.filter((s) => s[2] > 1.0);
  assert.equal(tray.length, 4);
});
