// Christmas (christmas.ts), the round arena and Malvin's new look: the kids' ideas, Dec 2026. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isFestive, treeUp, TREE, TREE_R, christmasSolids } from '../../src/game/house/christmas.ts';
import { buildStaticWorld, blocked, roamSolids } from '../../src/game/house/collision.ts';
import { heightAt, PARKED } from '../../src/game/house/layout.ts';
import { PLAN } from '../../src/game/house/raiwaiPlan.ts';
import { CHARACTERS } from '../../src/game/house/characters.ts';
import { damodarCity } from '../../src/game/house/damodarCity.ts';

test('Christmas: up from 1 December to 6 January, away the rest of the year', () => {
  for (const d of ['2026-12-01', '2026-12-25', '2027-01-06']) assert.ok(isFestive(new Date(`${d}T12:00:00`)), d);
  for (const d of ['2026-11-30', '2027-01-07', '2027-06-15']) assert.equal(isFestive(new Date(`${d}T12:00:00`)), false, d);
  for (const d of ['2026-12-01', '2026-12-27', '2027-12-25']) assert.ok(treeUp(new Date(`${d}T12:00:00`)), `tree up ${d}`);
  for (const d of ['2026-11-30', '2026-12-28', '2027-01-03']) assert.equal(treeUp(new Date(`${d}T12:00:00`)), false, `tree down ${d}`);
  assert.deepEqual(christmasSolids(new Date('2026-12-28T12:00:00')), [], 'nothing left to bump into in the car park');
  assert.deepEqual(christmasSolids(new Date('2027-03-01T12:00:00')), [], 'nothing to bump into after Christmas');
});

test('Christmas: the tree stands in Damodar City\'s car park, clear of the shops, the palms and the parked cars, with room to drive round it', () => {
  const mine = new Set(christmasSolids(new Date('2026-12-20T12:00:00')).map((r) => JSON.stringify(r)));
  const st = buildStaticWorld({ mode: 'explore' });
  const others = { rects: st.rects.filter((r) => !mine.has(JSON.stringify(r))), circles: st.circles };
  for (let a = 0; a < 16; a++) for (const r of [0, TREE_R]) {
    const x = TREE.x + Math.cos((a / 16) * Math.PI * 2) * r, z = TREE.z + Math.sin((a / 16) * Math.PI * 2) * r;
    assert.ok(!blocked([x, z], 0.3, others, [], heightAt(x, z)), `tree clear at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  const cars = [...PARKED, ...damodarCity(heightAt(TREE.x, TREE.z)).parked];
  for (const c of cars) assert.ok(Math.hypot(c.x - TREE.x, c.z - TREE.z) > TREE_R + 3, `parked car at ${c.x}, ${c.z}`);
  // a car (2.1 m wide) fits past it on both sides of the aisle
  for (const s of [-1, 1]) assert.ok(!blocked([TREE.x + s * (1.6 + 1.6), TREE.z], 1.05, st, [], heightAt(TREE.x, TREE.z)), `room to drive past on the ${s < 0 ? 'west' : 'east'}`);
});

test('the arena: round to bump into (no invisible wall at its square\'s corners), and in through its doorways', () => {
  const arena = PLAN.find((p) => p.kind === 'arena')!;
  const w = roamSolids();
  assert.ok(!w.rects.some((r) => r.x0 < arena.x && r.x1 > arena.x && r.z0 < arena.z && r.z1 > arena.z), 'no square footprint');
  assert.ok(w.circles.some((c) => c.x === arena.x && c.z === arena.z && c.r > 33), 'a round one');
  // the corner of the old square, 45° out from the middle, is open ground now
  const d = 34 / Math.SQRT2 + 3;
  assert.ok(!blocked([arena.x - d, arena.z - d], 0.3, w, []), 'walk past the corner');
  // inside since Dec 2026: through the doorway on each side, along its aisle to the court; not through the wall or the stands
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, -1]]) {
    for (let r = 36; r >= 0; r -= 1) assert.ok(!blocked([arena.x + dx * r, arena.z + dz * r], 0.3, w, []), `doorway and aisle at ${dx}, ${dz}, ${r} m out`);
  }
  const a = Math.PI / 4;
  assert.ok(blocked([arena.x + Math.cos(a) * 34, arena.z + Math.sin(a) * 34], 0.3, w, []), 'through the wall');
  assert.ok(blocked([arena.x + Math.cos(a) * 21, arena.z + Math.sin(a) * 21], 0.3, w, []), "into the stands' front");
  assert.ok(blocked([arena.x + 27, arena.z + 3.5], 0.3, w, []), "off the aisle into the stands");
});

test('Malvin: almost bald (a tiny bit of short hair), no beard', () => {
  const m = CHARACTERS.find((c) => c.id === 'malvin')!;
  assert.equal(m.look.hairStyle, 'shaved');
  assert.ok(!m.look.beard);
});
