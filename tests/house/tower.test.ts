// Noqu Tower and its building site (towerSite.ts, towerScene.ts, workers/neighbourhood/src/tower.ts),
// and the site machines' moving parts (vehicles.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TOWER, EMPTY_TOWER, cleanTower, deliver, lift, type TowerState } from '../../workers/neighbourhood/src/tower.ts';
import { handle, memoryStore, type Ctx } from '../../workers/neighbourhood/src/registry.ts';
import { SITE, TOWER_RECT, CRANE, CRANE_BOX, PALLETS, TIP_BAY, SOIL, GRAVEL, MACHINE_SPOTS, GATES, LOAD_REACH, WORK_REACH, inRect, nearHeap, hookSpot, palletUnder, overTower, fenceLines, swingTo, jibHeight, towerTop } from '../../src/game/house/towerSite.ts';
import { VEHICLES, DIMS, rigPose, outline } from '../../src/game/house/vehicles.ts';
import { WORLD_EDGE } from '../../src/game/house/layout.ts';
import { frame, toRaiwai } from '../../src/game/suva/raiwaiPlace.ts';
import { decodeTile } from '../../src/game/suva/data.ts';
import { unpackRing } from '../../src/game/suva/format.ts';
import { pointInRing, ringsOverlap } from '../../src/game/suva/geo.ts';
import { placeSuvaPlots } from '../../src/game/house/suvaBuild.ts';
import { PLOT_SIZE, fromPlot } from '../../src/game/house/buildZone.ts';

test('the tower rules: three loads make a pallet, the crane makes it a floor, 50 floors and done', () => {
  let s: TowerState = EMPTY_TOWER;
  for (let i = 0; i < TOWER.loadsPerFloor - 1; i++) { const r = deliver(s); assert.ok(r.ok && !r.made); s = r.ok ? r.state : s; }
  const p = deliver(s);
  assert.ok(p.ok && p.made === 'pallet');
  s = p.ok ? p.state : s;
  assert.deepEqual(s, { floors: 0, loads: 0, pallets: 1 });
  const f = lift(s);
  assert.ok(f.ok && f.made === 'floor');
  s = f.ok ? f.state : s;
  assert.deepEqual(s, { floors: 1, loads: 0, pallets: 0 });
  assert.deepEqual(lift(s), { ok: false, why: 'none' });
  // only three pallets wait at once
  s = { floors: 3, loads: 0, pallets: TOWER.maxPallets };
  assert.deepEqual(deliver(s), { ok: false, why: 'full' });
  // near the top: no more pallets than floors left
  s = { floors: TOWER.floors - 1, loads: 2, pallets: 1 };
  assert.deepEqual(deliver(s), { ok: false, why: 'full' });
  const last = lift(s);
  assert.ok(last.ok && last.made === 'finished' && last.state.floors === TOWER.floors);
  assert.deepEqual(deliver(last.ok ? last.state : s), { ok: false, why: 'finished' });
  // whatever comes in is put in range
  assert.deepEqual(cleanTower({ floors: 99, loads: 7, pallets: -2 }), { floors: 50, loads: 0, pallets: 0 });
  assert.deepEqual(cleanTower({ floors: 12.7, loads: 9, pallets: 9 }), { floors: 12, loads: 2, pallets: 3 });
  assert.deepEqual(cleanTower('nope'), EMPTY_TOWER);
});

const ADMIN = 'admin-key-admin-key-1234';
test('the server keeps one count for everyone, spaces each player\'s work out, and tells the shared world', async () => {
  const store = memoryStore(), said: unknown[] = [];
  let now = Date.parse('2026-12-16T01:00:00Z');
  const ctx = (visitor = 'v1', extra: Partial<Ctx> = {}): Ctx => ({ store, now: new Date(now), random: () => 'r', hash: async (s) => `h:${s}`, visitor, adminToken: ADMIN, authorization: null, announce: (m) => said.push(m), ...extra });
  assert.deepEqual((await handle('GET', '/tower', null, ctx())).body, { tower: EMPTY_TOWER });
  assert.deepEqual((await handle('POST', '/tower/deliver', null, ctx())).body, { tower: { floors: 0, loads: 1, pallets: 0 } });
  assert.equal((await handle('POST', '/tower/deliver', null, ctx())).status, 429, 'too soon after the last one');
  // another player can deliver straight away; the two count together
  assert.equal((await handle('POST', '/tower/deliver', null, ctx('v2'))).status, 200);
  now += TOWER.deliverGapMs;
  const third = await handle('POST', '/tower/deliver', null, ctx());
  assert.deepEqual(third.body, { tower: { floors: 0, loads: 0, pallets: 1 }, made: 'pallet' });
  assert.deepEqual(said.at(-1), { t: 'tower', floors: 0, loads: 0, pallets: 1 });
  const up = await handle('POST', '/tower/lift', null, ctx('v3'));
  assert.deepEqual(up.body, { tower: { floors: 1, loads: 0, pallets: 0 }, made: 'floor' });
  const none = await handle('POST', '/tower/lift', null, ctx('v4'));
  assert.equal(none.status, 409);
  assert.match((none.body as { error: string }).error, /No pallet/);
  // LvTS can set it (admin only)
  assert.equal((await handle('POST', '/admin/tower', { floors: 49 }, ctx())).status, 401);
  assert.deepEqual((await handle('POST', '/admin/tower', { floors: 49, pallets: 1 }, ctx('v1', { authorization: `Bearer ${ADMIN}` }))).body, { tower: { floors: 49, loads: 0, pallets: 1 } });
  now += TOWER.liftGapMs;
  assert.equal(((await handle('POST', '/tower/lift', null, ctx('v3'))).body as { made: string }).made, 'finished');
});

// the site, against OpenStreetMap: on land, clear of every road, the map's named buildings and the build plots
const DIR = 'public/osm/suva/';
const index = JSON.parse(readFileSync(`${DIR}index.json`, 'utf8'));
const f = frame(index.origin);
const conv = (r: number[]) => { const o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(...toRaiwai(f, r[i], r[i + 1])); return o; };

test('the site: just past Raiwai\'s west end, on land, clear of every road, the named buildings and the build plots', () => {
  assert.ok(SITE.x1 < WORLD_EDGE.x0 && WORLD_EDGE.x0 - SITE.x1 < 60, 'the first block past the west end');
  const land = (JSON.parse(readFileSync(`${DIR}base.json`, 'utf8')).land as number[][]).map((r) => conv(unpackRing(r)));
  const roads: { p: number[]; w: number }[] = [], named: number[][] = [];
  for (const file of readdirSync(DIR).filter((n) => /^t_\d+_\d+\.json$/.test(n))) {
    const raw = JSON.parse(readFileSync(DIR + file, 'utf8'));
    const t = decodeTile(raw, index.tileX0 + raw.i * index.tile, index.tileZ0 + raw.j * index.tile);
    for (const r of t.roads) { const p = conv(r.p); if (p.some((v, i) => i % 2 === 0 && v > -700 && v < 0)) roads.push({ p, w: r.w }); }
    for (const b of t.buildings) if (b.n) named.push(conv(b.p));
  }
  const gap = (x: number, z: number) => Math.min(...roads.map((r) => {
    let best = Infinity;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], dx = r.p[i + 2] - x1, dz = r.p[i + 3] - z1, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
      best = Math.min(best, Math.hypot(x - x1 - dx * t, z - z1 - dz * t) - r.w / 2);
    }
    return best;
  }));
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 8; j++) {
    const x = SITE.x0 + ((SITE.x1 - SITE.x0) * i) / 10, z = SITE.z0 + ((SITE.z1 - SITE.z0) * j) / 8;
    assert.ok(gap(x, z) > 1.4, `a road through the site at ${x}, ${z}`);
    if ((i === 0 || i === 10) && (j === 0 || j === 8)) assert.ok(land.some((r) => r.length >= 6 && pointInRing(x, z, r)), 'a corner in the sea');
  }
  const ring = [SITE.x0, SITE.z0, SITE.x1, SITE.z0, SITE.x1, SITE.z1, SITE.x0, SITE.z1];
  assert.ok(!named.some((b) => ringsOverlap(b, ring)), 'a named building on the site');
  for (const p of placeSuvaPlots(f)) assert.ok(!ringsOverlap([...fromPlot(p, 0, 0), ...fromPlot(p, PLOT_SIZE, 0), ...fromPlot(p, PLOT_SIZE, PLOT_SIZE), ...fromPlot(p, 0, PLOT_SIZE)], ring), 'a build plot on the site');
});

test('the site\'s layout: everything inside it, the crane reaches the pallets and the tower, the machines fit, the gates are open', () => {
  const inside = (x: number, z: number, m = 0) => inRect(SITE, x, z, -m);
  for (const r of [TOWER_RECT, TIP_BAY]) assert.ok(inside(r.x0, r.z0, 1) && inside(r.x1, r.z1, 1));
  for (const h of [SOIL, GRAVEL]) assert.ok(inside(h.x, h.z, h.r));
  for (const p of [...PALLETS, CRANE, CRANE_BOX]) assert.ok(inside(p.x, p.z, 1));
  assert.ok(!inRect(TOWER_RECT, CRANE.x, CRANE.z, 2) && !inRect(TIP_BAY, CRANE.x, CRANE.z, 1));
  // the hook reaches every pallet and the middle of the tower, and knows which it's over
  for (const [i, p] of PALLETS.entries()) {
    const slew = Math.atan2(p.z - CRANE.z, p.x - CRANE.x), reach = Math.hypot(p.x - CRANE.x, p.z - CRANE.z);
    assert.ok(reach >= CRANE.reachMin && reach <= CRANE.reachMax);
    assert.equal(palletUnder(hookSpot(slew, reach), 3), i);
    assert.equal(palletUnder(hookSpot(slew, reach), i), -1, 'not if that pallet isn\'t there yet');
  }
  const tx = (TOWER_RECT.x0 + TOWER_RECT.x1) / 2, tz = (TOWER_RECT.z0 + TOWER_RECT.z1) / 2;
  assert.ok(overTower(hookSpot(Math.atan2(tz - CRANE.z, tx - CRANE.x), Math.hypot(tx - CRANE.x, tz - CRANE.z))));
  assert.ok(!overTower(hookSpot(0, 10)));
  // the jib is always well above the tower
  for (const n of [0, 10, 50]) assert.ok(jibHeight(n) > towerTop(n) + 10);
  // the machines start inside the site, apart, clear of the tower; the excavator and loader can reach their heaps
  const machines = VEHICLES.filter((v) => v.id === 'excavator' || v.id === 'backhoe' || v.id === 'dumper');
  assert.equal(machines.length, 3);
  for (const v of machines) {
    const o = outline(v.x, v.z, v.yaw, DIMS[v.kind]);
    assert.ok(inside(o.cx, o.cz, Math.hypot(o.hx, o.hz)), `${v.id} inside the site`);
    assert.ok(!inRect(TOWER_RECT, v.x, v.z, 4) && !inRect(TIP_BAY, v.x, v.z, 1));
  }
  assert.ok(Math.hypot(MACHINE_SPOTS.excavator.x - SOIL.x, MACHINE_SPOTS.excavator.z - SOIL.z) < SOIL.r + WORK_REACH + 4);
  assert.ok(nearHeap(SOIL, SOIL.x - SOIL.r - 3, SOIL.z) && !nearHeap(SOIL, SOIL.x - SOIL.r - WORK_REACH - 1, SOIL.z));
  assert.ok(LOAD_REACH > DIMS.dumper.halfW + DIMS.excavator.halfW + 2);
  // the fence leaves every gate open, wide enough for the dump truck
  const lines = fenceLines();
  for (const g of GATES) {
    assert.ok(g.to - g.from > DIMS.dumper.halfW * 2 + 3);
    const mid = (g.from + g.to) / 2;
    const hit = lines.some(([x0, z0, x1, z1]) => (g.side === 'south' ? z0 === SITE.z1 && z1 === SITE.z1 && mid > Math.min(x0, x1) && mid < Math.max(x0, x1) : x0 === SITE.x1 && x1 === SITE.x1 && mid > Math.min(z0, z1) && mid < Math.max(z0, z1)));
    assert.ok(!hit, `the ${g.side} gate is open`);
  }
  // turning toward something straight ahead is no turn; to the right is a quarter turn one way, to the left the other
  assert.ok(Math.abs(swingTo(0, 0, 0, 0, -10)) < 1e-9);
  assert.ok(Math.abs(Math.abs(swingTo(0, 0, 0, 10, 0)) - Math.PI / 2) < 1e-9);
  assert.ok(Math.sign(swingTo(0, 0, 0, 10, 0)) === -Math.sign(swingTo(0, 0, 0, -10, 0)));
});

test('the machines\' moving parts: at rest before and after a job, working in the middle', () => {
  for (const k of ['excavator', 'backhoe', 'dumper'] as const) {
    assert.deepEqual(rigPose(k, 0), rigPose(k, -1));
    assert.deepEqual(rigPose(k, 1), rigPose(k, -1));
    for (let t = 0; t < 1; t += 0.05) for (const v of Object.values(rigPose(k, t))) assert.ok(typeof v === 'boolean' || Number.isFinite(v));
  }
  assert.ok(rigPose('excavator', 0.5).full && rigPose('excavator', 0.65).swing > 0.9, 'a bucketful, swung to the truck');
  assert.ok(!rigPose('excavator', 0.9).full, 'emptied into the truck');
  assert.ok(rigPose('dumper', 0.5).bed < -0.8, 'the tipper is up');
  assert.ok(rigPose('backhoe', 0.75).boom < -0.5, 'the loader arms lift the bucket');
});
