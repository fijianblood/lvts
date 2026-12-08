// Drive Suva (src/game/suva): the OpenStreetMap files and what reads them, the collider,
// the search, and the Monsta Autocare car wash's rules (where the bay is, what each job
// does to the car). The 3D parts need a browser; these are the parts that don't.
// Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { packRing, unpackRing, ATTRIBUTION, ROAD_WIDTH, ROAD_CLASSES, POI_KINDS, type Places } from '../../src/game/suva/format.ts';
import { toXZ, toLatLon, metresPerDegree, pointInRing, ringArea, ringCentroid, clipLine, simplify, ringsOverlap, osmLink, lineLength } from '../../src/game/suva/geo.ts';
import { Collider } from '../../src/game/suva/collider.ts';
import { SuvaData } from '../../src/game/suva/data.ts';
import { searchPlaces, km, stayLabel } from '../../src/game/suva/search.ts';
import {
  LOT, BAYS, BAY_V, BUS_BAY, SOLIDS, SERVICES, WashRun, serviceById, serviceSecs, FX_CLEAN, dirtier,
  lotToWorld, worldToLot, yawInLot, yawFromLot, lotCorners, approachCorners, inLot, lotPush, pushFromRect, bayFor, type Lot, type ServiceId,
} from '../../src/game/suva/carWash.ts';
import { BUS_DIMS, BAY_MAX, busBumpers, busBayFor } from '../../src/game/suva/buses.ts';
import { drive } from '../../src/game/house/vehicles.ts';
import { SPOTS, MEDIA, MONSTA_JOBS, spotById, mediaFor, mediaUrl } from '../../src/game/suva/spots.ts';

const OSM_DIR = 'public/osm/suva/';
const MEDIA_DIR = 'public/suva/media/';
const near = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b} (±${eps})`.trim());
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

async function openReal() {
  const data = await SuvaData.open('', (url) => Promise.resolve(JSON.parse(readFileSync(join(OSM_DIR, url), 'utf8'))));
  return data;
}

// ── maths ───────────────────────────────────────────────────────────────────
test('geo: latitude/longitude to metres and back; north is -z, east is +x', () => {
  const o = { lat: -18.14, lon: 178.445 };
  const here = toXZ(o, o.lat, o.lon);
  near(here[0], 0, 1e-9); near(here[1], 0, 1e-9);
  const [x, z] = toXZ(o, o.lat + 0.001, o.lon + 0.001);
  assert.ok(x > 100 && x < 110, `0.001° of longitude at 18°S is about 106 m, got ${x}`);
  assert.ok(z < -110 && z > -112, `0.001° north is about 110.6 m to the north (z negative), got ${z}`);
  for (const [px, pz] of [[0, 0], [1234.5, -987.6], [-5000, 4000]]) {
    const [la, lo] = toLatLon(o, px, pz);
    const [bx, bz] = toXZ(o, la, lo);
    near(bx, px, 1e-6); near(bz, pz, 1e-6);
  }
  const m = metresPerDegree(-18.14);
  near(m.lat, 110_600, 300, 'metres per degree of latitude'); near(m.lon, 105_900, 300, 'metres per degree of longitude');
  assert.match(osmLink(-18.14, 178.445), /^https:\/\/www\.openstreetmap\.org\/\?mlat=-18\.140000&mlon=178\.445000#map=18\//);
});

test('geo: rings, points in rings, clipping, simplifying, overlap', () => {
  const sq = [0, 0, 10, 0, 10, 10, 0, 10];
  assert.equal(ringArea(sq), 100);
  assert.deepEqual(ringCentroid(sq), [5, 5]);
  assert.ok(pointInRing(5, 5, sq) && !pointInRing(11, 5, sq) && !pointInRing(-0.1, 5, sq));
  // a line through the square comes out as one piece cut on its edges
  assert.deepEqual(clipLine([-5, 5, 15, 5], 0, 10, 0, 10), [[0, 5, 10, 5]]);
  // a line that leaves and comes back is two pieces
  assert.equal(clipLine([2, 5, 20, 5, 20, 8, 2, 8], 0, 10, 0, 10).length, 2);
  assert.deepEqual(clipLine([20, 20, 30, 30], 0, 10, 0, 10), []);
  // simplifying drops points that are within the tolerance and keeps both ends
  const line = [0, 0, 5, 0.2, 10, 0, 15, 5, 20, 0];
  const s = simplify(line, 0.5);
  assert.deepEqual(s.slice(0, 2), [0, 0]); assert.deepEqual(s.slice(-2), [20, 0]);
  assert.ok(s.length < line.length && s.includes(15), 'the real bend stays');
  near(lineLength([0, 0, 3, 4]), 5, 1e-12);
  assert.ok(ringsOverlap(sq, [5, 5, 15, 5, 15, 15, 5, 15]));
  assert.ok(ringsOverlap(sq, [2, 2, 3, 2, 3, 3, 2, 3]), 'one inside the other');
  assert.ok(!ringsOverlap(sq, [20, 20, 30, 20, 30, 30, 20, 30]));
});

test('format: rings pack to decimetres and come back within 5 cm', () => {
  const ring: number[] = [];
  for (let i = 0; i < 40; i++) ring.push(100 + Math.cos(i) * 37.123 + i * 0.77, -250 + Math.sin(i * 1.3) * 12.987 + i * 1.1);
  const packed = packRing(ring, 100, -250);
  assert.ok(packed.every(Number.isInteger), 'whole decimetres only');
  const back = unpackRing(packed, 100, -250);
  assert.equal(back.length, ring.length);
  ring.forEach((v, i) => near(back[i], v, 0.051));
  // errors do not pile up: the packing rounds each point, not each step
  near(back[back.length - 2], ring[ring.length - 2], 0.051);
  assert.deepEqual(unpackRing(packRing([])), []);
});

// ── walls ───────────────────────────────────────────────────────────────────
test('collider: pushes a circle out of a building, from either side, and forgets a removed tile', () => {
  const c = new Collider();
  c.add('a', [0, 0, 10, 0, 10, 10, 0, 10]);
  assert.equal(c.count, 1);
  assert.equal(c.push(50, 50, 1), null, 'far away');
  assert.equal(c.push(5, -3, 1), null, 'near but clear');
  const out = c.push(5, -0.5, 1)!;
  near(out[0], 0, 1e-9); near(out[1], -0.5, 1e-9, 'pushed back north by the overlap');
  const east = c.push(10.4, 5, 1)!;
  near(east[0], 0.6, 1e-9); near(east[1], 0, 1e-9);
  const inside = c.push(8, 5, 1)!;   // 2 m from the east wall: out through it, and clear of it by the radius
  near(inside[0], 3, 1e-9); near(inside[1], 0, 1e-9);
  // a circle after the push is clear (nothing more to push)
  assert.equal(c.push(5 + out[0], -0.5 + out[1], 0.999), null);
  c.removeTile('a');
  assert.equal(c.count, 0);
  assert.equal(c.push(5, 5, 1), null);
});

test('collider: a building across several grid cells counts once', () => {
  const c = new Collider();
  c.add('t', [0, 0, 100, 0, 100, 3, 0, 3]);   // long and thin: spans five 24 m cells
  const p = c.push(50, 3.5, 1)!;
  near(p[1], 0.5, 1e-9, 'pushed once, not once per cell');
});

// ── the real OpenStreetMap files ────────────────────────────────────────────
test('osm/suva: the files on disk agree with their index', async () => {
  const data = await openReal();
  const idx = data.index;
  assert.equal(idx.id, 'suva');
  assert.equal(idx.attribution, ATTRIBUTION);
  assert.equal(ATTRIBUTION, '© OpenStreetMap contributors');
  assert.ok(idx.tiles.length > 30, 'a city\'s worth of tiles');
  let buildings = 0, stays = 0;
  for (const [i, j] of idx.tiles) {
    assert.ok(existsSync(join(OSM_DIR, `t_${i}_${j}.json`)), `tile ${i}_${j} is in the folder`);
    const t = await data.tile(i, j);
    assert.ok(t && t.i === i && t.j === j);
    buildings += t.buildings.length;
    for (const r of t.roads) {
      assert.ok(r.c >= 0 && r.c < ROAD_CLASSES.length && r.w > 0 && r.w <= 30 && r.p.length >= 4, `road ${r.id}`);
      assert.equal(r.p.length % 2, 0);
      assert.ok(r.w >= 1, 'has a width');
    }
    for (const p of t.pois) { assert.ok(p.n && POI_KINDS.includes(p.k)); if (p.k === 'stay') stays++; }
  }
  // extra tiles in the folder that the index doesn't list would be waste
  const onDisk = readdirSync(OSM_DIR).filter((f) => f.startsWith('t_'));
  assert.equal(onDisk.length, idx.tiles.length);
  assert.equal(buildings, idx.counts.buildings);
  const places = await data.places();
  assert.equal(places.streets.length, idx.counts.streets);
  assert.equal(places.pois.filter((p) => p.k === 'stay').length, idx.counts.stays);
  assert.equal(places.pois.length, idx.counts.named);
  assert.ok(stays >= idx.counts.stays - 2, 'the stays are in the tiles too (a stay on a tile edge is listed once)');
  // the data stays light enough to serve a phone
  let bytes = 0;
  for (const f of readdirSync(OSM_DIR)) if (f.endsWith('.json')) bytes += statSync(join(OSM_DIR, f)).size;
  assert.ok(bytes < 4_000_000, `the map files are ${(bytes / 1e6).toFixed(2)} MB`);
});

test('osm/suva: the places to stay are real entries with names; websites are web addresses', async () => {
  const data = await openReal();
  const places = await data.places();
  const stays = places.pois.filter((p) => p.k === 'stay');
  assert.ok(stays.length >= 20, `${stays.length} places to stay`);
  for (const s of stays) {
    assert.ok(s.n.trim().length > 1, 'named');
    assert.ok(Math.abs(s.x) < 7000 && Math.abs(s.z) < 5200, `${s.n} is inside the map`);
    if (s.web) assert.match(s.web, /^https?:\/\//, `${s.n}'s website`);
    if (s.s !== undefined) assert.ok(s.s >= 1 && s.s <= 5);
  }
  assert.ok(new Set(stays.map((s) => s.n)).size > stays.length * 0.8, 'not a pile of duplicates');
});

test('osm/suva: street names come from the map, and the start is on a named road', async () => {
  const data = await openReal();
  const places = await data.places();
  const names = new Set(places.streets.map((s) => s.n));
  for (const n of ['Burerua Street', 'Carpenter Street', 'Grantham Road', 'McFarlane Road']) assert.ok(names.has(n), `${n} is in OpenStreetMap's Suva`);
  const { start } = data.index;
  const [i, j] = data.tileIJ(start.x, start.z);
  await data.tile(i, j);
  const hit = data.roadAt(start.x, start.z, 15, true);
  assert.equal(hit?.road.n, start.street, 'the start point is on the road it says');
  assert.equal(data.nearestPlace(start.x, start.z)?.n, 'Raiwai', 'McFarlane Road is in Raiwai');
  assert.ok(data.isLand(start.x, start.z));
  assert.ok(!data.isLand(0, 4800), 'south of the peninsula is sea');
  assert.ok(!data.isLand(-6000, 4900), 'out in the bay');
  assert.ok(data.isLand(0, 0), 'the origin, in Raiwai, is land');
});

test('osm/suva: the hand-picked spots are on land, near the streets they are said to be on', async () => {
  const data = await openReal();
  const dist = async (x: number, z: number, street: string) => {
    for (const t of data.tilesNear(x, z, 150)) await data.tile(...t);
    let best = Infinity;
    for (const [i, j] of data.tilesNear(x, z, 150)) for (const r of data.tileNow(i, j)!.roads) {
      if (r.n !== street) continue;
      for (let k = 0; k + 3 < r.p.length; k += 2) {
        const dx = r.p[k + 2] - r.p[k], dz = r.p[k + 3] - r.p[k + 1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - r.p[k]) * dx + (z - r.p[k + 1]) * dz) / l2));
        best = Math.min(best, Math.hypot(x - (r.p[k] + dx * t), z - (r.p[k + 1] + dz * t)) - r.w / 2);
      }
    }
    return best;
  };
  const at = (id: string) => { const s = spotById(id)!; return toXZ(data.index.origin, s.lat, s.lon); };
  for (const s of SPOTS) { const [x, z] = at(s.id); assert.ok(data.isLand(x, z), `${s.name} is on land`); assert.equal(data.nearestPlace(x, z)?.n, 'Raiwai', `${s.name} is in Raiwai`); }
  // Damodar City is the middle of OpenStreetMap's own "Damodar Car Park" area, not a guess; the other two are placed by hand and say so
  assert.equal(spotById('damodar-city')!.approx, undefined);
  assert.equal(spotById('garden-city'), undefined, 'the car park photo is Damodar City, and nothing here says where Garden City is');
  assert.equal(spotById('monsta-autocare')!.approx, true);
  assert.equal(spotById('sardar-complex')!.approx, true);
  // Sardar's street is Burerua Street (the owner's correction): both pins are within a short walk of it
  assert.ok(await dist(...at('monsta-autocare'), 'Burerua Street') < 40, 'the car wash is just off Burerua Street');
  assert.ok(await dist(...at('sardar-complex'), 'Burerua Street') < 60, 'Sardar Complex is by Burerua Street');
});

test('osm/suva: the Damodar City pin is the middle of OpenStreetMap\'s Damodar Car Park, beside its Damodar City building', async () => {
  const data = await openReal();
  const s = spotById('damodar-city')!;
  const [x, z] = toXZ(data.index.origin, s.lat, s.lon);
  const [i, j] = data.tileIJ(x, z);
  const t = (await data.tile(i, j))!;
  const park = t.areas.find((a) => a.n === 'Damodar Car Park')!;
  const mall = t.buildings.find((b) => b.n === 'Damodar City')!;
  assert.ok(park && mall, 'both are in the OpenStreetMap files');
  const [cx, cz] = ringCentroid(park.p);
  assert.ok(Math.hypot(x - cx, z - cz) < 2, 'the pin is the car park\'s centre (to the 6th decimal of the coordinates)');
  assert.ok(pointInRing(x, z, park.p), 'on the car park');
  assert.ok(!pointInRing(x, z, mall.p), 'not inside the building');
  assert.ok(Math.hypot(x - ringCentroid(mall.p)[0], z - ringCentroid(mall.p)[1]) < 60, 'the building is right beside it');
  assert.deepEqual(mediaFor('damodar-city').map((m) => m.id), ['shopping-centre']);
});

test('osm/suva: the car wash lot sits beside the street, not on a road (checked on the real roads)', async () => {
  const data = await openReal();
  const s = spotById('monsta-autocare')!;
  const [ox, oz] = toXZ(data.index.origin, s.lat, s.lon);
  const lot: Lot = { x: ox, z: oz, heading: s.facing ?? Math.PI / 2 };
  for (const t of data.tilesNear(ox, oz, 150)) await data.tile(...t);
  const roads = data.tilesNear(ox, oz, 150).flatMap(([i, j]) => data.tileNow(i, j)!.roads);
  const onRoad = (x: number, z: number) => {
    for (const r of roads) {
      for (let k = 0; k + 3 < r.p.length; k += 2) {
        const dx = r.p[k + 2] - r.p[k], dz = r.p[k + 3] - r.p[k + 1], l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - r.p[k]) * dx + (z - r.p[k + 1]) * dz) / l2));
        if (Math.hypot(x - (r.p[k] + dx * t), z - (r.p[k + 1] + dz * t)) < r.w / 2) return r.n ?? 'an unnamed road';
      }
    }
    return null;
  };
  // the east edge of the lot is where the red tent meets the street, and the pin is only good to a few metres: leave that strip out
  const bad: string[] = [];
  for (let u = LOT.u0; u <= LOT.u1 - 2; u += 1.5) for (let v = LOT.v0; v <= LOT.v1; v += 1.5) {
    const hit = onRoad(...lotToWorld(lot, u, v));
    if (hit) bad.push(`${u},${v} on ${hit}`);
  }
  assert.deepEqual(bad, [], 'no part of the lot is on a road');
  // and the street is close by: the way in is from Burerua Street
  const front = lotToWorld(lot, BUS_BAY.u, LOT.v1 + 8);
  assert.ok(data.roadAt(front[0], front[1], 14)?.road.n === 'Burerua Street', 'Burerua Street is within a few metres of the front of the bus bay lane');
});

test('osm/suva: every bus up to 15 m long drives in from Burerua Street and parks in the bus bay without touching anything (the real map)', async () => {
  const data = await openReal();
  const s = spotById('monsta-autocare')!;
  const [ox, oz] = toXZ(data.index.origin, s.lat, s.lon);
  const lot: Lot = { x: ox, z: oz, heading: s.facing ?? Math.PI / 2 };
  for (const t of data.tilesNear(ox, oz, 200)) await data.tile(...t);
  // the buildings the game builds: all the map's, except the ones in the lot and on the way in (engine.ts)
  const skip = [lotCorners(lot, 2).flat(), approachCorners(lot).flat()];
  const col = new Collider();
  let built = 0;
  for (const [i, j] of data.tilesNear(ox, oz, 200)) for (const b of data.tileNow(i, j)!.buildings) {
    if (skip.some((e) => ringsOverlap(b.p, e))) continue;
    col.add(`${i}_${j}`, b.p); built++;
  }
  assert.ok(built > 100, 'the buildings around the car wash are there');
  // the real street: Burerua Street from the junction with Grantham Road, then the way in along the bus lane
  const roadHere = (u: number, v: number) => data.roadAt(...lotToWorld(lot, u, v), 0.5)?.road.n;
  const path: [number, number][] = [[1.2, 44.5], [5.4, 37.3], [BUS_BAY.u, 30], [BUS_BAY.u, 22], [BUS_BAY.u, BUS_BAY.v - 4]];
  assert.equal(roadHere(...path[0]), 'Burerua Street', 'the way in starts on Burerua Street');
  for (const [kind, d] of [['local', BUS_DIMS.local], ['coach', BUS_DIMS.coach], ['the biggest bus', BAY_MAX]] as const) {
    // heading along the first stretch, then pure pursuit at walking pace with the brick car's own steering limits
    const toW = path.map(([u, v]) => lotToWorld(lot, u, v));
    let [x, z] = toW[0];
    let yaw = Math.atan2(-(toW[1][0] - toW[0][0]), -(toW[1][1] - toW[0][1]));
    const speed = 3, dt = 1 / 30, look = 6;
    let reached = false, worst = 0;
    for (let step = 0; step < 30 * 60 && !reached; step++) {
      // the first path point still ahead of the bus's middle by `look` metres along the path
      let k = path.length - 1;
      for (let q = 0; q < toW.length; q++) if (Math.hypot(toW[q][0] - x, toW[q][1] - z) >= look && Math.hypot(toW[q][0] - toW[toW.length - 1][0], toW[q][1] - toW[toW.length - 1][1]) <= Math.hypot(x - toW[toW.length - 1][0], z - toW[toW.length - 1][1]) + 1e-9) { k = q; break; }
      const [tx, tz] = toW[k];
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), lx = -Math.cos(yaw), lz = Math.sin(yaw);   // forward and left
      const lat = (tx - x) * lx + (tz - z) * lz, ahead = (tx - x) * fx + (tz - z) * fz;
      const Ld = Math.max(1, Math.hypot(tx - x, tz - z));
      const maxSteer = 0.55 * (1 - Math.min(speed / d.maxSpeed, 1) * 0.55);
      const want = Math.atan((d.base * 2 * lat) / (Ld * Ld));
      const steer = Math.max(-maxSteer, Math.min(maxSteer, ahead < 0 ? Math.sign(lat || 1) * maxSteer : want));
      [x, z, yaw] = drive(x, z, yaw, speed, steer, d, dt);
      for (const [bx, bz] of busBumpers(x, z, yaw, d)) {
        assert.equal(col.push(bx, bz, d.halfW), null, `${kind}: touched a building at ${worldToLot(lot, bx, bz).map((n) => n.toFixed(1))}`);
        assert.equal(lotPush(lot, bx, bz, d.halfW), null, `${kind}: touched the car wash at ${worldToLot(lot, bx, bz).map((n) => n.toFixed(1))}`);
      }
      worst = Math.max(worst, Math.abs(steer) / maxSteer);
      const [u, v] = worldToLot(lot, x, z);
      if (v <= BUS_BAY.v + 0.2 && Math.abs(u - BUS_BAY.u) < 1.5) reached = true;
    }
    assert.ok(reached, `${kind}: made it to the mark`);
    const st = busBayFor(lot, x, z, yaw, 0, d);
    assert.ok(st?.ready, `${kind}: stopped on the mark, straight and in the lane: ${JSON.stringify(st)}`);
    assert.ok(worst < 1, `${kind}: never had to steer harder than the wheels allow (${worst.toFixed(2)})`);
  }
});

// ── search ──────────────────────────────────────────────────────────────────
test('search: streets and places by name, best match first, stays lifted a little', () => {
  const places: Places = {
    streets: [
      { n: 'Burerua Street', c: 5, x: 362, z: 476, len: 200 },
      { n: 'Queen Elizabeth Drive', c: 3, x: 0, z: 2000, len: 4000 },
      { n: 'Grantham Road', c: 2, x: 464, z: -272, len: 900 },
    ],
    pois: [
      { k: 'stay', n: 'Grantham Lodge', x: 400, z: 0, t: 'guest_house' },
      { k: 'food', n: 'The Grantham Cafe', x: 10, z: 10 },
      { k: 'stay', n: 'Bethany Hostel', x: 100, z: 100, t: 'hostel' },
    ],
  };
  assert.deepEqual(searchPlaces(places, '', { x: 0, z: 0 }), []);
  assert.deepEqual(searchPlaces(places, 'g', { x: 0, z: 0 }), [], 'one letter is too little');
  const g = searchPlaces(places, 'grantham', { x: 0, z: 0 });
  // names that start with it come before names that only contain it, and a place to stay is lifted a little
  assert.deepEqual(g.map((h) => h.name), ['Grantham Lodge', 'Grantham Road', 'The Grantham Cafe']);
  assert.equal(g[1].kind, 'street'); assert.equal(g[1].sub, 'Street · primary');
  const byName = searchPlaces(places, 'BURERUA st', { x: 0, z: 0 });
  assert.equal(byName.length, 1);
  assert.equal(byName[0].name, 'Burerua Street');
  assert.equal(byName[0].sub, 'Street · residential');
  assert.equal(searchPlaces(places, 'hostel', { x: 0, z: 0 })[0].sub, 'Hostel');
  assert.equal(searchPlaces(places, 'zzz', { x: 0, z: 0 }).length, 0);
  assert.equal(searchPlaces(places, 'grantham', { x: 0, z: 0 }, 2).length, 2, 'max');
  assert.equal(km(120), '120 m'); assert.equal(km(949), '950 m'); assert.equal(km(1400), '1.4 km');
  assert.equal(stayLabel('guest_house'), 'Guest house'); assert.equal(stayLabel(undefined), 'Place to stay');
});

test('search: Burerua Street is found in the real data', async () => {
  const data = await openReal();
  const hits = searchPlaces(await data.places(), 'burerua', { x: 0, z: 0 });
  assert.equal(hits[0]?.name, 'Burerua Street');
  const stays = searchPlaces(await data.places(), 'hostel', { x: 0, z: 0 }, 20).filter((h) => h.poi?.k === 'stay');
  assert.ok(stays.length >= 1, 'hostels in Suva');
});

// ── the car wash ────────────────────────────────────────────────────────────
const LOTS: Lot[] = [
  { x: 414, z: 468, heading: Math.PI / 2 },   // as placed
  { x: 0, z: 0, heading: 0 },
  { x: -73.2, z: 51.9, heading: 2.2 },
  { x: 10, z: -40, heading: -1.1 },
];

test('car wash: lot coordinates and the world agree, for any way round', () => {
  for (const lot of LOTS) {
    for (const [u, v] of [[0, 0], [-3.5, -3.4], [12, 15], [-14, 17.5]]) {
      const [x, z] = lotToWorld(lot, u, v);
      const [bu, bv] = worldToLot(lot, x, z);
      near(bu, u, 1e-9); near(bv, v, 1e-9);
    }
    // the shed is at the back (v < 0): going up the lot's -v axis is going toward it, and a car with lot heading 0 faces that way
    const yaw = yawFromLot(lot, 0);
    const [x0, z0] = lotToWorld(lot, 0, 0), [x1, z1] = lotToWorld(lot, 0, -1);
    near(-Math.sin(yaw), x1 - x0, 1e-9, 'nose x'); near(-Math.cos(yaw), z1 - z0, 1e-9, 'nose z');
    for (const y of [0, 0.7, -2.9, 3.1]) near(wrapPi(yawInLot(lot, yawFromLot(lot, y)) - y), 0, 1e-9);
  }
});

test('car wash: the lot, its corners, and what is in it', () => {
  for (const lot of LOTS) {
    const corners = lotCorners(lot, 0);
    assert.equal(corners.length, 4);
    // the corners are the lot's corners: just inside with a small pad
    for (const [x, z] of corners) assert.ok(inLot(lot, x, z, 0.01));
    assert.ok(inLot(lot, ...lotToWorld(lot, -3.5, 12)));
    assert.ok(!inLot(lot, ...lotToWorld(lot, 0, 40)));
    assert.ok(!inLot(lot, ...lotToWorld(lot, -40, 0)));
    assert.ok(inLot(lot, ...lotToWorld(lot, LOT.u1 + 3, 0), 4), 'with a margin');
  }
});

test('car wash: the bay is free to drive into from the yard, and the cars in the other bays are solid', () => {
  assert.equal(BAYS.length, 3);
  const free = BAYS.filter((b) => !b.npc);
  assert.equal(free.length, 1, 'one bay is yours');
  const bay = free[0];
  const lot = LOTS[0];
  // drive a car-sized circle (0.9 m) in a straight line from the yard to the back of the bay: nothing in the way
  for (let v = 15; v >= BAY_V; v -= 0.25) {
    const [x, z] = lotToWorld(lot, bay.u, v);
    assert.equal(lotPush(lot, x, z, 0.9), null, `clear at v=${v}`);
  }
  // but the other two bays are blocked by the cars being washed
  for (const b of BAYS.filter((x) => x.npc)) {
    const [x, z] = lotToWorld(lot, b.u, BAY_V);
    assert.ok(lotPush(lot, x, z, 0.9), `${b.name} is in the way`);
  }
  // the back wall, the cabin and the fence stop you
  for (const [u, v] of [[0, -7.5], [9, -3], [LOT.u0 - 0.2, 5], [LOT.u1 + 0.2, 5]]) {
    const [x, z] = lotToWorld(lot, u, v);
    assert.ok(lotPush(lot, x, z, 0.9), `solid at ${u},${v}`);
  }
  // far from the lot: nothing to push (and fast to answer)
  assert.equal(lotPush(lot, lot.x + 300, lot.z, 0.9), null);
});

test('car wash: the push really does get you clear (lot frame and world frame agree)', () => {
  for (const lot of LOTS) {
    // a circle overlapping the back wall, the fence and the cabin, pushed out
    for (const [u, v] of [[-5, -6.4], [13.1, 4], [9.5, -1], [-3.5, -7.2]]) {
      const [x, z] = lotToWorld(lot, u, v);
      const p = lotPush(lot, x, z, 0.9);
      assert.ok(p, `hit at ${u},${v}`);
      const after = lotPush(lot, x + p[0] * 1.001, z + p[1] * 1.001, 0.9 - 1e-3);
      assert.equal(after, null, `clear after the push at ${u},${v}`);
    }
  }
  // a single box: from the left, from inside
  const box = { u0: 0, u1: 2, v0: 0, v1: 2 };
  assert.deepEqual(pushFromRect(box, -0.5, 1, 1), [-0.5, 0]);
  assert.equal(pushFromRect(box, -2, 1, 1), null);
  const inside = pushFromRect(box, 1.8, 1, 0.5)!;   // nearest side is the east one
  near(inside[0], 0.7, 1e-9); near(inside[1], 0, 1e-9);
});

test('car wash: it only starts when the car is in the free bay, straight, and almost stopped', () => {
  const lot = LOTS[0];
  const free = BAYS.find((b) => !b.npc)!;
  const pose = (u: number, v: number, yawLot = 0): [number, number, number] => { const [x, z] = lotToWorld(lot, u, v); return [x, z, yawFromLot(lot, yawLot)]; };
  const ok = bayFor(lot, ...pose(free.u, BAY_V), 0);
  assert.equal(ok?.bay.id, free.id); assert.equal(ok?.ready, true);
  assert.equal(bayFor(lot, ...pose(free.u + 0.8, BAY_V), 0)?.ready, true, 'a little off the middle is fine');
  assert.equal(bayFor(lot, ...pose(free.u + 1.6, BAY_V), 0)?.ready, false, 'too far to one side to start (but in the bay)');
  assert.equal(bayFor(lot, ...pose(free.u, BAY_V, 0.9), 0)?.ready, false, 'crooked');
  assert.equal(bayFor(lot, ...pose(free.u, BAY_V), 5)?.ready, false, 'still driving');
  assert.equal(bayFor(lot, ...pose(free.u, BAY_V), -0.5)?.ready, true, 'rolling slowly backwards counts as stopped');
  assert.equal(bayFor(lot, ...pose(free.u, 8), 0), null, 'out in the yard');
  assert.equal(bayFor(lot, ...pose(free.u, -6), 0), null, 'in the back wall');
  const a = BAYS[0];
  assert.equal(bayFor(lot, ...pose(a.u, BAY_V), 0), null, 'the bay with the black Prius in it is not yours');
  // the same pose in every orientation of the lot
  for (const l of LOTS) {
    const [x, z] = lotToWorld(l, free.u, BAY_V);
    assert.equal(bayFor(l, x, z, yawFromLot(l, 0), 0)?.ready, true);
    assert.equal(bayFor(l, x, z, yawFromLot(l, Math.PI), 0)?.ready, false, 'facing the wrong way');
  }
});

test('car wash: the four jobs from the sign, each in order, each ending as it should', () => {
  assert.deepEqual(SERVICES.map((s) => s.id).sort(), ['engine', 'interior', 'polish', 'wash']);
  assert.deepEqual(MONSTA_JOBS.map((j) => j.id).sort(), SERVICES.map((s) => s.id).sort(), 'the menu has what the code can do');
  assert.deepEqual(MONSTA_JOBS.map((j) => j.text), ['General Washing', 'Body Polishing', 'Interior Cleaning', 'Engine Cleaning'], "the shop's own words");
  for (const s of SERVICES) {
    assert.ok(s.phases.length >= 3 && s.name && s.emoji && s.blurb);
    assert.ok(serviceSecs(s) > 8 && serviceSecs(s) < 30, `${s.id} takes ${serviceSecs(s)} s: long enough to see, short enough to enjoy`);
    for (const p of s.phases) assert.ok(p.secs > 0 && p.label);
  }
  assert.equal(serviceById('polish').id, 'polish');

  const run = (id: ServiceId, dirt: number, shine = 0) => {
    const r = new WashRun(serviceById(id), dirt, shine);
    let step = r.step(0), last = -1, n = 0, sawSpray = false, sawFoam = false;
    while (!step.done && n++ < 100_000) {
      step = r.step(1 / 30);
      assert.ok(step.progress >= last - 1e-9, 'progress never goes back');
      last = step.progress;
      if (step.fx.spray > 0.5) sawSpray = true;
      if (step.fx.foam > 0.3) sawFoam = true;
      for (const v of Object.values(step.fx)) assert.ok(Number.isFinite(v) && v >= -1e-9 && v <= 1 + 1e-9, 'every channel stays within 0..1');
    }
    assert.ok(step.done && n < 100_000);
    assert.equal(step.progress, 1);
    assert.equal(r.step(5), step, 'once done, it stays done');
    return { fx: step.fx, sawSpray, sawFoam, seconds: n / 30 };
  };

  const wash = run('wash', 0.8);
  assert.equal(wash.fx.dirt, 0, 'a general wash gets all the dirt off');
  assert.equal(wash.fx.foam, 0); assert.equal(wash.fx.spray, 0, 'and turns the hose off');
  assert.ok(wash.fx.shine > 0.3 && wash.fx.shine < 0.8, 'dried, a bit shiny');
  assert.ok(wash.sawSpray && wash.sawFoam, 'it sprayed and it foamed');
  near(wash.seconds, serviceSecs(serviceById('wash')), 0.1, 'the run lasts as long as its phases');

  const polish = run('polish', 0.5);
  assert.equal(polish.fx.dirt, 0); assert.equal(polish.fx.shine, 1, 'polishing gives the full shine');
  const interior = run('interior', 0.6);
  assert.equal(interior.fx.dirt, 0.6, 'vacuuming the seats does not wash the outside');
  assert.equal(interior.fx.vac, 0, 'the vacuum is off at the end');
  assert.ok(interior.fx.shine > 0 && interior.fx.shine <= 0.3 + 1e-9);
  const engine = run('engine', 0.4);
  assert.equal(engine.fx.dirt, 0.4); assert.equal(engine.fx.steam, 0, 'steam has cleared'); assert.equal(engine.fx.foam, 0);
  assert.ok(engine.sawSpray);
  // a shiny car stays shiny through a wash that does not touch the shine
  assert.equal(run('engine', 0, 0.7).fx.shine, 0.7);
  assert.deepEqual(new WashRun(serviceById('wash'), 0.3).fx, { ...FX_CLEAN, dirt: 0.3 }, 'before the first step the car is as it drove in');
});

test('car wash: driving makes the car dirtier, faster off the road, never past 1', () => {
  const road = dirtier(0, 1000, 'road'), track = dirtier(0, 1000, 'track'), off = dirtier(0, 1000, 'off');
  assert.ok(road > 0 && road < track && track < off, `${road} < ${track} < ${off}`);
  assert.ok(road < 0.2, 'a long drive on tarmac only dusts the car');
  assert.equal(dirtier(0.99, 100000, 'off'), 1);
  assert.equal(dirtier(0.5, 0, 'road'), 0.5);
  // a drive across Suva (about 12 km of road) is not enough to ruin the car
  assert.ok(dirtier(0, 12000, 'road') < 1.6 && dirtier(0, 6000, 'road') < 1);
});

test('car wash: the solid boxes fit inside (or just beside) the lot, and the bay is in the shed', () => {
  for (const r of SOLIDS) { assert.ok(r.u0 < r.u1 && r.v0 < r.v1); assert.ok(r.u0 >= LOT.u0 - 1 && r.u1 <= LOT.u1 + 1 && r.v0 >= LOT.v0 && r.v1 <= LOT.v1, 'inside the lot'); }
  for (const b of BAYS) { assert.ok(b.u > LOT.u0 && b.u < LOT.u1); assert.ok(BAY_V < 0 && BAY_V > LOT.v0, 'under the roof'); }
  const gaps = BAYS.slice(1).map((b, i) => b.u - BAYS[i].u);
  assert.ok(gaps.every((g) => g >= 4.5), 'bays are far enough apart for a car each');
  assert.equal(ROAD_WIDTH.length, ROAD_CLASSES.length);
});

// ── what the visitors are shown ─────────────────────────────────────────────
test('spots and media: every picture is a real file, with no location data in it, and belongs to a spot', () => {
  const ids = new Set<string>();
  for (const m of MEDIA) {
    assert.ok(!ids.has(m.id), `${m.id} is unique`); ids.add(m.id);
    assert.ok(spotById(m.spot), `${m.id} belongs to a spot that exists`);
    assert.ok(m.title && m.caption);
    assert.doesNotMatch(m.file, /[\\/]/, 'a file name, not a path');
    const path = join(MEDIA_DIR, m.file);
    assert.ok(existsSync(path), `${path} exists`);
    const size = statSync(path).size;
    assert.ok(size > 10_000 && size < 3_000_000, `${m.file} is ${size} bytes`);
    if (m.kind === 'photo') {
      const bytes = readFileSync(path);
      assert.equal(bytes[0], 0xff); assert.equal(bytes[1], 0xd8, 'a JPEG');
      // photos from a drone or phone carry where they were taken in their EXIF block; the site's copies must not
      assert.ok(!bytes.subarray(0, 4096).includes(Buffer.from('Exif\0\0')), `${m.file} has no EXIF`);
    }
    if (m.kind === 'video' && m.poster) assert.ok(existsSync(join(MEDIA_DIR, m.poster)), `${m.id}'s poster exists`);
    if (m.taken) assert.match(m.taken, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.equal(readdirSync(MEDIA_DIR).filter((f) => /\.(jpe?g|png|webp|mp4|webm)$/i.test(f)).length, MEDIA.length + MEDIA.filter((m) => m.poster).length, 'no stray files, none missing');
  for (const s of SPOTS) assert.ok(mediaFor(s.id).length >= 1, `${s.name} has a picture`);
  assert.equal(mediaUrl('/lvts/', 'a.jpg'), '/lvts/suva/media/a.jpg');
  assert.equal(mediaUrl('/', 'a.jpg'), '/suva/media/a.jpg');
});

test('spots: places are where Suva is, each with a blurb, and only the car wash has something to do', () => {
  assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length);
  for (const s of SPOTS) {
    assert.ok(s.lat < -18.1 && s.lat > -18.2 && s.lon > 178.4 && s.lon < 178.5, `${s.name} is in Suva`);
    assert.ok(s.blurb.length > 20 && s.emoji);
  }
  assert.deepEqual(SPOTS.filter((s) => s.action).map((s) => `${s.id}:${s.action}`), ['monsta-autocare:carwash']);
  // the sign's phone number is not copied into the code or the page (it belongs to a business, not to this site)
  const src = [SPOTS.map((s) => s.blurb).join(' '), MEDIA.map((m) => `${m.title} ${m.caption}`).join(' ')].join(' ');
  assert.doesNotMatch(src, /\d{3}[ -]?\d{4}/, 'no phone numbers');
});
