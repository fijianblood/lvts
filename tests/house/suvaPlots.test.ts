// The build plots out in the real Suva (suvaPlots.ts, placed by suvaBuild.ts), and builds from a photo
// (workers/neighbourhood/src/builds.ts cleanPhoto, registry.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SUVA_PLOTS } from '../../src/game/house/suvaPlots.ts';
import { placeSuvaPlots } from '../../src/game/house/suvaBuild.ts';
import { PLOTS, PLOT_SIZE, CELL, GRID, toPlot, fromPlot, onPlot, plotMiddle, buildObstacles, localBrickBox, type Brick } from '../../src/game/house/buildZone.ts';
import { BIG_PLOT_FROM, PLOT_COUNT, ZONE_PLOT_COUNT, SUVA_PLOT_COUNT, MAX_PHOTO_BYTES, cleanPhoto, type BrickReply, type BuildPhoto } from '../../workers/neighbourhood/src/builds.ts';
import { handle, memoryStore, type Ctx } from '../../workers/neighbourhood/src/registry.ts';
import { frame, toRaiwai, insideEdge, groupPlacement } from '../../src/game/suva/raiwaiPlace.ts';
import { decodeTile } from '../../src/game/suva/data.ts';
import { unpackRing, SERVICE, type Building, type Road } from '../../src/game/suva/format.ts';
import { pointInRing, ringsOverlap } from '../../src/game/suva/geo.ts';
import { ROAD_Y } from '../../src/game/house/layout.ts';

const DIR = 'public/osm/suva/';
const index = JSON.parse(readFileSync(`${DIR}index.json`, 'utf8'));
const land = (JSON.parse(readFileSync(`${DIR}base.json`, 'utf8')).land as number[][]).map((r) => unpackRing(r));
const roads: Road[] = [], buildings: Building[] = [];
for (const file of readdirSync(DIR).filter((n) => /^t_\d+_\d+\.json$/.test(n))) {
  const raw = JSON.parse(readFileSync(DIR + file, 'utf8'));
  const t = decodeTile(raw, index.tileX0 + raw.i * index.tile, index.tileZ0 + raw.j * index.tile);
  roads.push(...t.roads); buildings.push(...t.buildings);
}
const f = frame(index.origin);
/** A spot of a Suva plot's own frame, in map metres. */
const mapAt = (sp: { x: number; z: number; rot: number }, u: number, v: number): [number, number] =>
  [sp.x + u * Math.cos(sp.rot) + v * Math.sin(sp.rot), sp.z - u * Math.sin(sp.rot) + v * Math.cos(sp.rot)];
function roadGap(x: number, z: number, only?: (r: Road) => boolean): { d: number; r: Road } {
  let best = { d: Infinity, r: roads[0] };
  for (const r of roads) {
    if (only && !only(r)) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], dx = r.p[i + 2] - x1, dz = r.p[i + 3] - z1, l2 = dx * dx + dz * dz || 1;
      if (Math.min(x1, x1 + dx) > x + 60 || Math.max(x1, x1 + dx) < x - 60 || Math.min(z1, z1 + dz) > z + 60 || Math.max(z1, z1 + dz) < z - 60) continue;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
      const d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t) - r.w / 2;
      if (d < best.d) best = { d, r };
    }
  }
  return best;
}

test('plot numbers: the Build Zone\'s six, then the ones in Suva', () => {
  assert.equal(SUVA_PLOTS.length, SUVA_PLOT_COUNT);
  assert.equal(BIG_PLOT_FROM, ZONE_PLOT_COUNT + SUVA_PLOTS.length);
  assert.equal(PLOTS.length, ZONE_PLOT_COUNT);
});

test('Suva plots: on land, out of Raiwai, clear of every road and of the named buildings that stay, facing a named road, spread out', () => {
  const named = buildings.filter((b) => b.n);
  for (const [k, sp] of SUVA_PLOTS.entries()) {
    const what = `plot ${ZONE_PLOT_COUNT + k + 1} (${sp.road})`;
    for (const [u, v] of [[0, 0], [PLOT_SIZE, 0], [0, PLOT_SIZE], [PLOT_SIZE, PLOT_SIZE]]) assert.ok(land.some((r) => r.length >= 6 && pointInRing(...mapAt(sp, u, v), r)), `${what}: a corner in the sea`);
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) assert.ok(roadGap(...mapAt(sp, (PLOT_SIZE * i) / 6, (PLOT_SIZE * j) / 6)).d >= 0.99, `${what}: on a road`);
    const ring = [...mapAt(sp, 0, 0), ...mapAt(sp, PLOT_SIZE, 0), ...mapAt(sp, PLOT_SIZE, PLOT_SIZE), ...mapAt(sp, 0, PLOT_SIZE)];
    assert.ok(!named.some((b) => ringsOverlap(b.p, ring)), `${what}: on a named building`);
    const [mx, mz] = mapAt(sp, PLOT_SIZE / 2, PLOT_SIZE / 2);
    assert.ok(!insideEdge(...toRaiwai(f, mx, mz), 30), `${what}: inside Raiwai`);
    // its front (local +z) is right by its road
    const front = roadGap(...mapAt(sp, PLOT_SIZE / 2, PLOT_SIZE + 1.5), (r) => r.n === sp.road && r.c <= SERVICE);
    assert.ok(front.d < 0.6, `${what}: its front is ${front.d.toFixed(1)} m from ${sp.road}`);
    for (const [j, o] of SUVA_PLOTS.entries()) if (j > k) assert.ok(Math.hypot(o.x - sp.x, o.z - sp.z) > 300, `${what} and plot ${ZONE_PLOT_COUNT + j + 1} are too close`);
  }
});

test('Suva plots in the hand-built world: the same place and turn as the map, and a build\'s bricks and walls go with them', () => {
  const placed = placeSuvaPlots(f);
  const at = groupPlacement(f);
  for (const [k, p] of placed.entries()) {
    const sp = SUVA_PLOTS[k];
    assert.equal(p.y, ROAD_Y);
    // any spot of the plot: plot frame → world is the same as plot frame → map → world
    for (const [u, v] of [[0, 0], [PLOT_SIZE, 0], [3.3, 9.1], [PLOT_SIZE, PLOT_SIZE]]) {
      const a = fromPlot(p, u, v), b = toRaiwai(f, ...mapAt(sp, u, v));
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `plot ${k}: ${a} vs ${b}`);
      const back = toPlot(p, ...a);
      assert.ok(Math.hypot(back[0] - u, back[1] - v) < 1e-6);
    }
    assert.ok(Math.abs((p.rot ?? 0) - (sp.rot + at.rotY)) < 1e-9);
    assert.ok(!onPlot(p, p.sign.x, p.sign.z) && onPlot(p, p.sign.x, p.sign.z, 1), 'the sign is just in front');
    assert.ok(onPlot(p, ...plotMiddle(p)));
  }
  // a wall along the plot's x: one strip, turned with the plot, inside it
  const p = placed[3], wall: Brick[] = [[0, 0, 5, 4, 1, 1], [4, 0, 5, 4, 1, 1], [8, 0, 5, 4, 1, 1]];
  const obbs = buildObstacles(p, wall);
  assert.equal(obbs.length, 1);
  assert.ok(Math.abs(obbs[0].angle + (p.rot ?? 0)) < 1e-9);
  assert.equal(obbs[0].hx, (12 * CELL) / 2);
  assert.ok(onPlot(p, obbs[0].cx, obbs[0].cz));
  const [u, v] = toPlot(p, obbs[0].cx, obbs[0].cz);
  assert.ok(Math.abs(u - 6 * CELL) < 1e-9 && Math.abs(v - 5.5 * CELL) < 1e-9);
  assert.deepEqual(localBrickBox([GRID - 1, 0, 0, 1, 1, 0]).x1, GRID * CELL);
});

// a tiny real-looking JPEG: the right first bytes, then filler
const jpeg = (bytes: number) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes - 4, 7)]).toString('base64')}`;

test('photos: only a real JPEG, PNG or WebP, and not too big', () => {
  const ok = cleanPhoto(jpeg(5000));
  assert.ok(ok.ok && ok.type === 'image/jpeg');
  for (const bad of [null, 42, 'hello', jpeg(5000).replace('image/jpeg', 'image/png'), jpeg(5000).replace('image/jpeg', 'image/gif'), `data:image/jpeg;base64,${Buffer.alloc(5000, 1).toString('base64')}`, jpeg(500), `${jpeg(5000)}<script>`])
    assert.equal(cleanPhoto(bad).ok, false, String(bad).slice(0, 40));
  const big = cleanPhoto(jpeg(MAX_PHOTO_BYTES + 3000));
  assert.ok(!big.ok && /too big/.test(big.why));
});

const ADMIN = 'admin-key-admin-key-1234';
let n = 0;
test('a build from a photo: the builder sees the photo, LvTS sees it until the build is checked, then it\'s gone', async () => {
  const store = memoryStore();
  const got: { prompt: string; photo?: BuildPhoto }[] = [];
  const makeBricks = async (prompt: string, _add?: unknown, photo?: BuildPhoto): Promise<BrickReply> => { got.push({ prompt, photo }); return { ok: true, name: 'Blue house', bricks: [[0, 0, 0, 2, 2, 1]] }; };
  const ctx = (extra: Partial<Ctx> = {}): Ctx => ({ store, now: new Date('2026-12-16T00:00:00Z'), random: (b) => `p${n++}x${b}`, hash: async (s) => `h:${s}`, visitor: 'v1', adminToken: ADMIN, authorization: null, makeBricks, ...extra });
  const admin = { authorization: `Bearer ${ADMIN}` };
  // a photo alone is enough; a Suva plot number is fine
  const made = await handle('POST', '/builds', { prompt: '', plot: PLOT_COUNT - 1, photo: jpeg(5000) }, ctx());
  assert.equal(made.status, 201);
  const build = (made.body as { build: Record<string, unknown> }).build;
  assert.equal(build.prompt, '📷 from a photo');
  assert.ok(!('photo' in build), 'the photo never goes back out to players');
  assert.equal(got[0].prompt, 'the building in the photo');
  assert.equal(got[0].photo?.type, 'image/jpeg');
  assert.equal((await handle('POST', '/builds', { prompt: 'a house', plot: PLOT_COUNT, photo: jpeg(5000) }, ctx())).status, 400, 'no such plot');
  // LvTS sees that it has a photo, and can look at it
  const list = (await handle('GET', '/admin/builds', null, ctx(admin))).body as { pending: { id: string; hasPhoto?: boolean }[] };
  assert.equal(list.pending[0].hasPhoto, true);
  const pic = await handle('GET', `/admin/builds/${build.id}/photo`, null, ctx(admin));
  assert.equal((pic.body as { photo: string }).photo, jpeg(5000));
  assert.equal((await handle('GET', `/admin/builds/${build.id}/photo`, null, ctx())).status, 401, 'admin only');
  // approved: the photo is deleted
  assert.equal((await handle('POST', `/admin/builds/${build.id}/approve`, null, ctx(admin))).status, 200);
  assert.equal((await handle('GET', `/admin/builds/${build.id}/photo`, null, ctx(admin))).status, 404);
  // words with a photo are kept; a bad photo or a photo for furniture is refused
  const two = await handle('POST', '/builds', { prompt: 'the blue one', plot: 7, photo: jpeg(4000) }, ctx());
  assert.equal(((two.body as { build: { prompt: string } }).build).prompt, '📷 the blue one');
  assert.equal((await handle('POST', '/builds', { prompt: 'a house', plot: 7, photo: 'data:image/jpeg;base64,AAAA' }, ctx())).status, 400);
  assert.equal((await handle('POST', '/builds', { prompt: 'a bed', plot: PLOT_COUNT - 1, parent: build.id, at: [3, 3], photo: jpeg(4000) }, ctx())).status, 400);
  // the builder says no to the photo: a friendly word about photos
  const no = await handle('POST', '/builds', { plot: 8, photo: jpeg(4000) }, ctx({ makeBricks: async () => ({ ok: false, why: 'refused' }) }));
  assert.equal(no.status, 422);
  assert.match((no.body as { error: string }).error, /photo/);
});
