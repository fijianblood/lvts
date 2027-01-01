// The drone airfield (droneField.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BENCH, CONTROLS, DOORWAY, DRONE_PARTS, FACTORY, FIELD, FLY, PAD, RUNWAY, batteryLeft, canFit, flyStep, missing, overPad, type Flight } from '../../src/game/house/droneField.ts';
import { blocked, buildStaticWorld } from '../../src/game/house/collision.ts';
import { ROAD_Y, heightAt, roomAtLevel } from '../../src/game/house/layout.ts';
import { bigPlots, onPlot } from '../../src/game/house/buildZone.ts';
import { buy, loadWardrobe, shopItems, toggleWear, type Wardrobe } from '../../src/game/house/starShop.ts';

const st = buildStaticWorld({ mode: 'explore' });
const free = (x: number, z: number, r: number) => !blocked([x, z], r, st, [], heightAt(x, z));

test('the airfield is flat, its runway and pad are clear, and none of it is on a giant plot', () => {
  for (let x = FIELD.x0; x <= FIELD.x1; x += 2) for (let z = FIELD.z0; z <= FIELD.z1; z += 2) {
    assert.ok(Math.abs(heightAt(x, z) - ROAD_Y) < 1e-6, `not flat at ${x}, ${z}`);
    for (const p of bigPlots(ROAD_Y)) assert.ok(!onPlot(p, x, z));
  }
  for (let x = RUNWAY.x0 + 2; x < RUNWAY.x1 - 2; x++) for (let z = RUNWAY.z0 + 2; z < RUNWAY.z1 - 1; z++) assert.ok(free(x, z, 1), `something on the runway at ${x}, ${z}`);
  for (let a = 0; a < 6.28; a += 0.2) for (const r of [0, 2, 4]) assert.ok(free(PAD.x + Math.cos(a) * r, PAD.z + Math.sin(a) * r, 0.5), 'something on the pad');
});

test('you can walk in from the lane, through the factory to the runway, and stand at the workbench and the controls', () => {
  for (let z = -40; z > RUNWAY.z1; z -= 0.5) assert.ok(free(z > -64 ? 218.5 : 244, z, 0.4), `blocked at z ${z}`);
  for (let x = 218; x < 244; x += 0.5) assert.ok(free(x, -65, 0.4));
  assert.ok(free(BENCH.x + 2, BENCH.z, 0.4) && free(CONTROLS.x, CONTROLS.z + 1, 0.4));
  assert.ok(!free(FACTORY.x0 + 0.2, -76, 0.3) && !free(DOORWAY.x0 - 3, FACTORY.z1 - 0.2, 0.3), 'the walls are not solid');
  assert.equal(roomAtLevel(244, -76, ROAD_Y)?.id, 'dronefactory');
});

test('the parts: bought with stars, never fitted for you, and only in an order that works', () => {
  assert.deepEqual(shopItems('drones').map((i) => i.id), DRONE_PARTS.map((p) => p.id));
  let w: Wardrobe = { ...loadWardrobe(), spent: 0, owned: [], worn: [] };
  const cost = shopItems('drones').reduce((n, i) => n + i.price, 0);
  assert.equal(buy(w, 'drone-frame', 5), null, 'not enough stars');
  for (const p of DRONE_PARTS) { w = buy(w, p.id, cost)!; assert.ok(!w.worn.includes(p.id)); }
  assert.equal(w.spent, cost);
  assert.ok(!canFit([], 'drone-props') && !canFit(['drone-frame'], 'drone-props') && canFit([], 'drone-frame') && canFit(['drone-frame', 'drone-motors'], 'drone-props'));
  assert.equal(missing(w.worn).length, 6);
  for (const p of DRONE_PARTS) { assert.ok(canFit(w.worn, p.id)); w = toggleWear(w, p.id); }
  assert.equal(missing(w.worn).length, 0);
  // a hard bump: the propellers come off, still yours, and go back on for nothing
  w = { ...w, worn: w.worn.filter((id) => id !== 'drone-props') };
  assert.deepEqual(missing(w.worn).map((p) => p.id), ['drone-props']);
  assert.equal(toggleWear(w, 'drone-props').spent, cost);
});

test('flying: goes where you look, never under the ground, over its ceiling or out of range, and hovers when you let go', () => {
  const at: Flight = { x: PAD.x, y: 2, z: PAD.z, vx: 0, vy: 0, vz: 0, t: 0 };
  const fly = (f: Flight, s: Partial<Parameters<typeof flyStep>[1]>, seconds: number) => { for (let i = 0; i < seconds * 30; i++) f = flyStep(f, { fwd: 0, side: 0, up: 0, yaw: 0, pitch: 0, ...s }, ROAD_Y, PAD, 1 / 30); return f; };
  const north = fly(at, { fwd: 1 }, 3);
  assert.ok(north.z < PAD.z - 35 && Math.abs(north.x - PAD.x) < 0.01);
  assert.ok(fly(at, { fwd: 1, pitch: 0.6 }, 3).y > 15, 'looking up climbs');
  assert.ok(Math.abs(fly(at, { up: -1 }, 20).y - (ROAD_Y + FLY.low)) < 1e-6);
  assert.ok(fly(at, { up: 1 }, 60).y <= ROAD_Y + FLY.top);
  const far = fly(at, { fwd: 1 }, 90);
  assert.ok(Math.hypot(far.x - PAD.x, far.z - PAD.z) <= FLY.range + 1e-6);
  const still = fly(north, {}, 4);
  assert.ok(Math.hypot(still.vx, still.vy, still.vz) < 0.01);
  assert.equal(batteryLeft(fly(at, {}, FLY.battery + 1)), 0);
  assert.ok(overPad(PAD.x + 1, PAD.z) && !overPad(PAD.x + 9, PAD.z));
});
