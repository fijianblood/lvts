import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixIt, FIX_SECS, GENERATOR, GEN_USE } from '../../src/game/house/fixit.ts';
import { buildStaticWorld, blocked } from '../../src/game/house/collision.ts';
import { floorAt } from '../../src/game/house/layout.ts';

test('fix-it: a parked car breaks down now and then; fixing it takes holding still, then it can break again later', () => {
  const f = new FixIt(() => 0.5);
  let broke = -1;
  for (let t = 0; t < 400 && broke < 0; t++) for (const e of f.step(1, { parked: [0, 2, 4], night: false, home: false })) if (e.t === 'broke') broke = e.car;
  assert.ok([0, 2, 4].includes(broke), 'one of the parked ones');
  assert.equal(f.start('car', broke === 0 ? 2 : 0), false, 'only the broken one');
  assert.ok(f.start('car', broke));
  assert.equal(f.work(1, false), null, 'walking off stops the fix');
  assert.equal(f.job, null);
  f.start('car', broke);
  let done = null;
  for (let t = 0; t <= FIX_SECS + 0.1 && !done; t += 0.25) done = f.work(0.25, true);
  assert.deepEqual(done, { t: 'fixed', job: 'car', car: broke });
  assert.equal(f.broken, -1);
});

test('fix-it: blackouts only at night with you at home, fixed at the generator, over by morning', () => {
  const f = new FixIt(() => 0);
  for (let t = 0; t < 500; t++) f.step(1, { parked: [], night: false, home: true });
  assert.equal(f.blackout, false, 'never by day');
  for (let t = 0; t < 500; t++) f.step(1, { parked: [], night: true, home: false });
  assert.equal(f.blackout, false, 'not while you are away');
  f.step(1, { parked: [], night: true, home: true });
  assert.equal(f.blackout, true);
  assert.ok(f.start('power'));
  let done = null;
  for (let t = 0; t < 10 && !done; t++) done = f.work(1, true);
  assert.equal(done?.job, 'power');
  assert.equal(f.blackout, false);
  const g = new FixIt(() => 0);
  g.step(1000, { parked: [], night: true, home: true });
  assert.equal(g.blackout, true);
  g.step(1, { parked: [], night: false, home: true });
  assert.equal(g.blackout, false, 'morning brings the power back');
});

test('fix-it: the generator is solid and you can stand by it to pull the cord', () => {
  const w = buildStaticWorld({ mode: 'explore' });
  const y = floorAt(GEN_USE.x, GEN_USE.z, 5);
  assert.ok(blocked([GENERATOR.x, GENERATOR.z], 0.2, w, [], y + 0.2), 'solid');
  assert.ok(!blocked([GEN_USE.x, GEN_USE.z], 0.3, w, [], y + 0.2), 'room to stand');
});
