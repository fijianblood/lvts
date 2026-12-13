import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waterAt, sinkAt, inSea, SEA, BEACH, SINK } from '../../src/game/house/swim.ts';
import { SISTER_HOUSE, HOUSE_NUMBER, sisterHousePush, sisterHouseWalls } from '../../src/game/house/sisterHouse.ts';
import { DC_SHOPS, GC_SHOPS, ALL_NEW_SHOPS } from '../../src/game/house/newShops.ts';
import { CINEMA_SCREEN, ROOMS, WORLD_EDGE, heightAt } from '../../src/game/house/layout.ts';
import { buildStaticWorld, blocked } from '../../src/game/house/collision.ts';
import { RAIWAI_TREES } from '../../src/game/house/raiwaiPlan.ts';

const world = buildStaticWorld({ mode: 'explore' });

test('sea: Raiwai Beach and its lagoon sit inside the map, west of the arena, clear to walk in and swim out', () => {
  assert.ok(SEA.z1 <= WORLD_EDGE.z1 && SEA.x0 > WORLD_EDGE.x0 && SEA.x1 < 228, 'inside the edge, short of the arena');
  assert.equal(waterAt(0, (SEA.z0 + SEA.z1) / 2), SEA.y);
  assert.equal(waterAt(0, BEACH.z0 + 1), null, 'the sand is dry');
  assert.ok(sinkAt(0, SEA.z0 + 0.2) < 0.4 && sinkAt(0, SEA.z1 - 1) === SINK, 'shallow at the sand, deep at the reef');
  assert.ok(!inSea(262, 255), 'not under the arena');
  for (let x = SEA.x0 + 2; x < SEA.x1 - 2; x += 6) for (let z = BEACH.z0; z < SEA.z1 - 0.5; z += 2) assert.ok(!blocked([x, z], 0.4, world, [], heightAt(x, z) + 0.2), `something in the way at ${x}, ${z}`);
  for (const t of RAIWAI_TREES) assert.ok(!(t.z > BEACH.z0 - 1 && t.x > SEA.x0 && t.x < SEA.x1), `a tree on the beach at ${t.x}, ${t.z}`);
});

test('the sister\'s house: number 123, a doorway in its front, rooms you can walk between', () => {
  assert.equal(HOUSE_NUMBER, '123');
  const { x, z, w } = SISTER_HOUSE;
  assert.equal(sisterHousePush(x + w / 2, z, 0.3), null, 'the front door is open');
  assert.equal(sisterHousePush(x, z - 1.0, 0.3), null, 'so is the inside doorway');
  assert.notEqual(sisterHousePush(x + w / 2, z - 3, 0.3), null, 'the front wall is solid');
  assert.notEqual(sisterHousePush(x - w / 2, z, 0.3), null, 'and the back');
  assert.ok(sisterHouseWalls().length >= 8);
});

test('the new shops: our own names, one for each Damodar City unit that was waiting, signs for Garden City', () => {
  assert.equal(DC_SHOPS.length, 7);
  assert.ok(GC_SHOPS.length >= 8);
  assert.equal(new Set(ALL_NEW_SHOPS.map((s) => s.id)).size, ALL_NEW_SHOPS.length);
  const opened = ROOMS.filter((r) => /^dc[uw]-/.test(r.id));
  assert.ok(opened.length >= 7 && opened.every((r) => r.name !== 'Coming soon'), 'no Damodar unit says coming soon');
});

test('Damodar Cinemas: through the lobby\'s doorways into Screen 1, where the film plays on the far wall', () => {
  assert.ok(CINEMA_SCREEN);
  const hall = ROOMS.find((r) => r.id === 'dcscreen1')!, lobby = ROOMS.find((r) => r.id === 'dccinema')!;
  assert.ok(hall && lobby && hall.z0 === lobby.z1);
  assert.ok(CINEMA_SCREEN!.z > hall.z1 - 0.3 && CINEMA_SCREEN!.x1 - CINEMA_SCREEN!.x0 > 8, 'a big screen on the back wall');
  // walk from the lobby to the front of the screen by a side doorway
  const mid = (hall.x0 + hall.x1) / 2, y = heightAt(mid, hall.z0);
  for (let z = lobby.z0 + 1.0; z < CINEMA_SCREEN!.z - 1.0; z += 0.1) assert.ok(!blocked([mid, z], 0.3, world, [], y + 0.2), `blocked at z ${z.toFixed(1)}`);
});
