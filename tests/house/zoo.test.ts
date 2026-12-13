import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZOO, ZOO_PENS, ZOO_PATH, TANK, PETS, zooSolids } from '../../src/game/house/zoo.ts';
import { wander, walkerIn } from '../../src/game/house/animals.ts';
import { buildStaticWorld, blocked } from '../../src/game/house/collision.ts';
import { heightAt, beyondEdge } from '../../src/game/house/layout.ts';
import { RAIWAI_TREES } from '../../src/game/house/raiwaiPlan.ts';

const world = buildStaticWorld({ mode: 'explore' });
const mine = new Set(zooSolids().map((r) => JSON.stringify(r)));
const others = world.rects.filter((r) => !mine.has(JSON.stringify({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 })));

test('zoo: its pens, path and tank sit on open, gently sloping ground inside the map, clear of everything else', () => {
  assert.ok(!beyondEdge(ZOO.x0, ZOO.z0) && !beyondEdge(ZOO.x1, ZOO.z1));
  for (const { pen } of ZOO_PENS) {
    assert.ok(pen.x0 >= ZOO.x0 && pen.x1 <= ZOO.x1 && pen.z0 >= ZOO.z0 && pen.z1 <= ZOO.z1);
    assert.ok(pen.x1 <= ZOO_PATH.x0 || pen.x0 >= ZOO_PATH.x1, 'the path stays open');
    assert.ok(Math.abs(heightAt(pen.x0, pen.z0) - heightAt(pen.x1, pen.z1)) < 1, 'no steep pen');
    for (const q of others) assert.ok(pen.x1 <= q.x0 || pen.x0 >= q.x1 || pen.z1 <= q.z0 || pen.z0 >= q.z1, `a pen overlaps a solid at ${q.x0}, ${q.z0}`);
  }
  for (const t of RAIWAI_TREES) assert.ok(!(t.x > ZOO.x0 - 1 && t.x < ZOO.x1 + 1 && t.z > ZOO.z0 - 1 && t.z < ZOO.z1 + 1), `a tree in the zoo at ${t.x}, ${t.z}`);
  // you can walk the path from the arch to the tank, and the fences are too tall to jump
  for (let z = ZOO.z0 - 3; z < TANK.z0 - 0.5; z += 0.5) assert.ok(!blocked([(ZOO_PATH.x0 + ZOO_PATH.x1) / 2, z], 0.35, world, [], heightAt(-37, z)), `the path is blocked at z ${z}`);
  assert.ok(zooSolids().every((s) => s.top === undefined), 'fences go all the way up');
});

test('zoo: the animals and the dogs at home stay in their pens as they wander', () => {
  let seed = 3;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const pen of [...ZOO_PENS.map((p) => p.pen), ...PETS.map((p) => p.pen)]) {
    const w = walkerIn(pen, rand);
    let moved = 0;
    for (let i = 0; i < 4000; i++) {
      const x = w.x, z = w.z;
      wander(w, pen, 0.05, rand);
      moved += Math.hypot(w.x - x, w.z - z);
      assert.ok(w.x > pen.x0 && w.x < pen.x1 && w.z > pen.z0 && w.z < pen.z1);
    }
    assert.ok(moved > 5, 'they get about');
  }
  for (const p of PETS) for (const x of [p.pen.x0 + 0.3, p.pen.x1 - 0.3]) for (const z of [p.pen.z0 + 0.3, p.pen.z1 - 0.3]) assert.ok(!blocked([x, z], 0.25, world, [], heightAt(x, z) + 0.2), `${p.name}'s yard is clear at ${x}, ${z}`);
});
