import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEST_AT, FRIEND_AT, HEARTS, PALS, PERCH, befriend, cleanMemory, heartsFor, isOrder, modeAfter, mustCatchUp, pairKey, reply, slotFor, understand, type PetMemory, type PetWord } from '../../src/game/house/pets.ts';
import { PetPals, type Boss } from '../../src/game/house/petPals.ts';
import { blocked, buildStaticWorld } from '../../src/game/house/collision.ts';
import { EXPLORE_SPAWN, heightAt, ROOMS } from '../../src/game/house/layout.ts';
import { DIMS, VEHICLES, bumpers } from '../../src/game/house/vehicles.ts';

const world = buildStaticWorld({ mode: 'explore' });

test('pets: they understand what a child would say', () => {
  const says: [string, PetWord, boolean?][] = [
    ['Follow me!', 'follow'], ['loma follow me please', 'follow'], ["Let's go!", 'follow'], ['everyone follow me', 'follow', true],
    ["don't follow me", 'stay'], ['Don’t come', 'stay'], ['stay here', 'stay'], ['wait', 'stay'], ['come here', 'come'], ['go home', 'home'], ['fly back to your perch', 'home'],
    ['do a trick', 'trick'], ['tell me a joke', 'joke'], ['will you be my friend?', 'friend'], ['I love you', 'love'], ['good boy', 'love'],
    ['Bula Loma', 'hello'], ['how are you', 'how'], ['who are you?', 'who'], ['vinaka', 'thanks'], ["I'm sad", 'sad'], ['are you hungry', 'food'],
  ];
  for (const [t, word, all] of says) assert.deepEqual(understand(t), { word, all: !!all }, t);
  for (const t of ['', '   ', '???', 'xylophone']) assert.equal(understand(t), null, t);
});

test('pets: every pet has something to say to everything, and it always names you where it should', () => {
  const words: (PetWord | 'lost')[] = ['follow', 'stay', 'come', 'home', 'trick', 'cuddle', 'hello', 'how', 'joke', 'friend', 'love', 'thanks', 'who', 'food', 'sad', 'lost'];
  for (const p of PALS) for (const w of words) for (let n = 0; n < 4; n++) {
    const s = reply(p.id, w, 'Mahala', n);
    assert.ok(s.length > 3 && !s.includes('{') , `${p.name} ${w}`);
  }
  for (const w of ['follow', 'stay', 'come', 'home'] as const) assert.ok(isOrder(w) && modeAfter(w));
  assert.equal(modeAfter('joke'), null);
});

test('pets: friendship grows a heart at a time, and says once when you become friends and best friends', () => {
  let m: PetMemory = { points: {}, pals: [] };
  const became: string[] = [];
  let last = 0;
  for (let i = 0; i < 40; i++) {
    const g = befriend(m, 'loma');
    assert.ok(g.hearts >= last && g.hearts - last <= 1);
    last = g.hearts; m = g.memory;
    if (g.became) became.push(g.became);
  }
  assert.deepEqual(became, ['friend', 'best']);
  assert.equal(heartsFor(0), 0);
  assert.equal(heartsFor(HEARTS[FRIEND_AT - 1]), FRIEND_AT);
  assert.equal(last, BEST_AT);
  assert.equal(m.points.bingo, undefined, 'the others wait their turn');
});

test('pets: what is saved on the device is checked when it is read', () => {
  const none = { points: {}, pals: [] };
  for (const bad of [null, 7, 'x', [], { points: 'no', pals: 4 }, { points: { loma: -3, bingo: 'x', dragon: 9 }, pals: ['loma+dragon', 3] }]) assert.deepEqual(cleanMemory(bad), none);
  const ok = { points: { loma: 12 }, pals: [pairKey('loma', 'bingo')] };
  assert.deepEqual(cleanMemory(JSON.parse(JSON.stringify(ok))), ok);
  assert.equal(pairKey('loma', 'bingo'), pairKey('bingo', 'loma'));
});

test('pets: Loma is on her perch on the grass, in view when you arrive, and the pickup backs down the drive past her', () => {
  const lawn = ROOMS.find((r) => r.id === 'frontyard')!;
  assert.ok(PERCH.x > lawn.x0 && PERCH.x + PERCH.r < 12.2 && PERCH.z > lawn.z0 && PERCH.z < lawn.z1, "on the lawn's side of the low wall");
  assert.ok(blocked([PERCH.x, PERCH.z], 0.1, world, [], heightAt(PERCH.x, PERCH.z)), 'her stand is solid');
  assert.ok(!blocked([PERCH.x - 0.8, PERCH.z], 0.3, world, [], heightAt(PERCH.x, PERCH.z)), 'room to stand by her');
  const dx = PERCH.x - EXPLORE_SPAWN.pos[0], dz = PERCH.z - EXPLORE_SPAWN.pos[2];
  assert.ok(dz < 0 && Math.abs(Math.atan2(dx, -dz)) < 0.6, 'ahead of you');
  assert.ok(Math.hypot(dx, dz) < 5);
  // from the driveway you can still talk to her over the low wall (within 2 m: engine.ts)
  assert.ok(12.7 - PERCH.x < 2);
  const v = VEHICLES.find((c) => c.id === 'pickup')!, d = DIMS[v.kind];
  for (let z = v.z; z < 21; z += 0.2) for (const [x, bz] of bumpers(v.x, z, v.yaw, d)) {
    assert.ok(Math.hypot(x - PERCH.x, bz - PERCH.z) > d.halfW + 0.3, 'her stand is clear of the truck');
    if (bz < 21) assert.ok(!blocked([x, bz], d.halfW * 0.9, world, [], heightAt(x, bz) + 0.25), `the drive is clear at ${bz.toFixed(1)}`);
  }
});

test('pets: each follower has its own place beside you, and one left far behind catches up', () => {
  const at = [0, 1, 2, 3].map((n) => slotFor([0, 0], 0, n));
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) > 0.5);
  assert.ok(at[0][0] > 0 && at[0][1] < 0, 'the first is ahead and to the right (north is -z)');
  assert.ok(mustCatchUp([30, 0, 0], [0, 0], 0) && mustCatchUp([1, 0, 0], [0, 0], 9) && !mustCatchUp([3, 0, 0], [0, 0], 0));
});

// the walking, without drawing: no canvas here, so the bubbles are never made
const boss = (over: Partial<Boss> = {}): Boss => ({ pos: [13.9, 20.6], floor: heightAt(13.9, 20.6), yaw: 0, speed: 0, away: false, swimming: false, world, bodies: () => [], ...over });

test('pets: told to follow, all four come from home, keep up through the yard without walking through anything, and become friends', () => {
  const pals = new PetPals(() => { throw new Error('no drawing in this test'); });
  const pairs = new Set<string>();
  pals.onPals = (a, b) => pairs.add(pairKey(a, b));
  pals.pals.forEach((_, i) => pals.setMode(i, 'follow'));
  let x = 13.9, z = 20.6;
  for (let i = 0; i < 60 * 40; i++) {
    const walking = i % 600 < 300, dz = walking ? (i % 1200 < 600 ? -1 : 1) * 1.6 / 60 : 0;
    z += dz;
    pals.step(1 / 60, boss({ pos: [x, z], floor: heightAt(x, z), yaw: dz > 0 ? Math.PI : 0, speed: Math.abs(dz) * 60 }));
    if (i > 240) for (const p of pals.pals) {
      assert.ok(Math.hypot(p.at[0] - x, p.at[2] - z) < 6, `${p.info.name} keeps up`);
      assert.ok(p.at.every(Number.isFinite));
      if (p.info.kind !== 'bird') assert.ok(!blocked([p.at[0], p.at[2]], 0.12, world, [], p.at[1]), `${p.info.name} is inside something at ${p.at}`);
    }
  }
  assert.equal(pairs.size, 6, 'every pair of the four');
});

test('pets: indoors they stay in the room with you: no wall between you and where they stand', () => {
  const pals = new PetPals(() => { throw new Error('no drawing in this test'); });
  pals.pals.forEach((_, i) => pals.setMode(i, 'follow'));
  // the kids' room (a small one), turning on the spot
  const x = 10, z = 0.8, floor = heightAt(x, z);
  assert.ok(!blocked([x, z], 0.3, world, [], floor), 'a clear place to stand');
  let hops = 0;
  const last = pals.pals.map((p) => [...p.at]);
  for (let i = 0; i < 60 * 24; i++) {
    pals.step(1 / 60, boss({ pos: [x, z], floor, yaw: Math.floor(i / 360) * Math.PI / 2, speed: 0 }));
    pals.pals.forEach((p, k) => { if (i > 300 && Math.hypot(p.at[0] - last[k][0], p.at[2] - last[k][2]) > 0.5) hops++; last[k] = [...p.at]; });
    if (i % 360 === 359) for (const p of pals.pals) for (let k = 1; k < 8; k++) {
      const q: [number, number] = [x + (p.at[0] - x) * k / 8, z + (p.at[2] - z) * k / 8];
      assert.ok(!blocked(q, 0.05, world, [], floor), `${p.info.name} is behind something at ${p.at}`);
    }
  }
  assert.equal(hops, 0, 'nobody blinks about');
});

test('pets: stay means stay, go home means home, and in a car only Loma flies along', () => {
  const pals = new PetPals(() => { throw new Error('no drawing in this test'); });
  const [loma, bingo] = pals.pals;
  const run = (s: number, b: Boss) => { for (let i = 0; i < s * 60; i++) pals.step(1 / 60, b); };
  const perch = [...loma.at];
  pals.setMode(0, 'follow'); pals.setMode(1, 'follow');
  run(8, boss());
  assert.ok(Math.hypot(loma.at[0] - 13.9, loma.at[2] - 20.6) < 4);
  assert.ok(loma.at[1] < boss().floor + 0.15 && loma.air < 0.1, 'she lands when you stand still');
  pals.setMode(1, 'stay');
  const was = [...bingo.at];
  run(2, boss({ pos: [13.9, 21], speed: 1 }));
  assert.deepEqual(bingo.at, was);
  pals.setMode(1, 'follow');
  let x = 13.9;
  for (let i = 0; i < 300; i++) { x -= 14 / 60; pals.step(1 / 60, boss({ pos: [x, 26], floor: heightAt(x, 26), speed: 14, yaw: Math.PI / 2, away: true })); }
  assert.ok(loma.g.visible && !bingo.g.visible);
  assert.ok(Math.hypot(loma.at[0] - x, loma.at[2] - 26) < 8 && loma.at[1] > heightAt(x, 26) + 2, 'over the car');
  run(1, boss({ pos: [x, 26], floor: heightAt(x, 26) }));
  assert.ok(bingo.g.visible && Math.hypot(bingo.at[0] - x, bingo.at[2] - 26) < 4, 'he hops out with you');
  pals.setMode(0, 'leaving');
  run(3, boss({ pos: [x, 26] }));
  assert.equal(loma.mode, 'home');
  assert.deepEqual(loma.at, perch);
});
