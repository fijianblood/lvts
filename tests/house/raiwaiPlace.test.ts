// Raiwai and the real Suva as one world (src/game/suva/raiwaiPlace.ts): the hand-built map's road lies on the real
// McFarlane Road, the real road leads out of the west end, nothing from OpenStreetMap is inside the hand-built map,
// and you can go out and in on any side (Dec 2026). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SuvaData } from '../../src/game/suva/data.ts';
import { Collider } from '../../src/game/suva/collider.ts';
import { ringsOverlap, pointInRing, segDist2 } from '../../src/game/suva/geo.ts';
import { BUS_DIMS, busBumpers } from '../../src/game/suva/buses.ts';
import { HAND_ROAD, ROAD_OUT, frame, toMap, toRaiwai, vecToRaiwai, groupPlacement, worldRing, insideEdge, latLonOf, roadsIn } from '../../src/game/suva/raiwaiPlace.ts';
import { DIMS, bumpers, drive, nextSpeed, steerFor } from '../../src/game/house/vehicles.ts';
import { buildStaticWorld, blocked, moveAndSlide } from '../../src/game/house/collision.ts';
import { SERVICE, TUNNEL } from '../../src/game/suva/format.ts';
import { inSea, SEA } from '../../src/game/house/swim.ts';
import { WORLD_EDGE, EDGE_SLOPE, MCFARLANE, ROAD_Y, beyondEdge, heightAt, floorAt } from '../../src/game/house/layout.ts';

const OSM_DIR = 'public/osm/suva/';
const open = () => SuvaData.open('', (url) => Promise.resolve(JSON.parse(readFileSync(join(OSM_DIR, url), 'utf8'))));
const explore = buildStaticWorld({ mode: 'explore' });

/** The real McFarlane Road as map-metre polylines (every tile loaded). */
async function realRoad(data: SuvaData) {
  for (const t of data.allTiles) await data.tile(...t);
  return data.allTiles.flatMap(([i, j]) => data.tileNow(i, j)!.roads).filter((r) => r.n === 'McFarlane Road');
}
/** How far a map point is from the real McFarlane Road's middle. */
function distToRoad(roads: Awaited<ReturnType<typeof realRoad>>, X: number, Z: number) {
  let best = Infinity;
  for (const r of roads) for (let k = 0; k + 3 < r.p.length; k += 2) best = Math.min(best, Math.sqrt(segDist2(X, Z, r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3]).d2));
  return best;
}

test('raiwaiPlace: the hand-built road is the one in layout.ts, and the placement is a turn and a shift, not a stretch', async () => {
  assert.equal(HAND_ROAD.x0, MCFARLANE.x0);
  assert.equal(HAND_ROAD.x1, MCFARLANE.x1);
  assert.ok(HAND_ROAD.z > MCFARLANE.z0 && HAND_ROAD.z < MCFARLANE.z1, 'the middle line is on the road');
  const data = await open();
  const f = frame(data.index.origin);
  // there and back again, anywhere
  for (const [x, z] of [[0, 0], [-62, 25.75], [216, 25.75], [-150, -130], [300, 264], [-1234, 5678]]) {
    const [X, Z] = toMap(f, x, z);
    const [x2, z2] = toRaiwai(f, X, Z);
    assert.ok(Math.hypot(x2 - x, z2 - z) < 1e-6, `(${x}, ${z}) comes back`);
  }
  // distances and angles are kept: 100 m in Raiwai is 100 m on the map
  const [A, B] = [toMap(f, 0, 0), toMap(f, 60, 80)];
  assert.ok(Math.abs(Math.hypot(B[0] - A[0], B[1] - A[1]) - 100) < 1e-6, 'a 60 by 80 step is 100 m on the map');
  // the three.js group's turn and shift agree with the maths
  const g = groupPlacement(f);
  for (const [X, Z] of [[0, 0], [100, -50], [-300, 200]]) {
    const gx = X * Math.cos(g.rotY) + Z * Math.sin(g.rotY) + g.x, gz = -X * Math.sin(g.rotY) + Z * Math.cos(g.rotY) + g.z;
    const [rx, rz] = toRaiwai(f, X, Z);
    assert.ok(Math.hypot(gx - rx, gz - rz) < 1e-6, `the group puts map (${X}, ${Z}) at Raiwai (${rx.toFixed(2)}, ${rz.toFixed(2)})`);
  }
  // a push on the map, turned into Raiwai's directions, is the same length
  const [px, pz] = vecToRaiwai(f, 3, 4);
  assert.ok(Math.abs(Math.hypot(px, pz) - 5) < 1e-9);
});

test('raiwaiPlace: both ends of the hand-built road lie on the real McFarlane Road (OpenStreetMap), 278 m apart', async () => {
  const data = await open();
  const f = frame(data.index.origin);
  const roads = await realRoad(data);
  assert.ok(roads.length > 0);
  for (const [name, x] of [['west end', HAND_ROAD.x0], ['east end', HAND_ROAD.x1]] as const) {
    const [X, Z] = toMap(f, x, HAND_ROAD.z);
    const d = distToRoad(roads, X, Z);
    assert.ok(d < 1.5, `the ${name} is ${d.toFixed(2)} m from the real road's middle (under 1.5 m)`);
    assert.equal(data.roadAt(X, Z, 3)?.road.n, 'McFarlane Road', `the ${name} is on McFarlane Road`);
    assert.equal(data.nearestPlace(X, Z)?.n, 'Raiwai', `the ${name} is in the suburb of Raiwai`);
  }
  const [a, b] = [toMap(f, HAND_ROAD.x0, HAND_ROAD.z), toMap(f, HAND_ROAD.x1, HAND_ROAD.z)];
  assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - (HAND_ROAD.x1 - HAND_ROAD.x0)) < 1e-6, '278 m apart on the map');
  const [lat, lon] = latLonOf(f, HAND_ROAD.x0, HAND_ROAD.z);
  assert.ok(lat < -18.13 && lat > -18.15 && lon > 178.44 && lon < 178.45, `in Raiwai on the map (${lat.toFixed(5)}, ${lon.toFixed(5)})`);
});

test('raiwaiPlace: the real road past the west end (ROAD_OUT) is the real road, out to the edge', async () => {
  const data = await open();
  const f = frame(data.index.origin);
  const roads = await realRoad(data);
  assert.deepEqual(ROAD_OUT[0], [HAND_ROAD.x0, HAND_ROAD.z], 'it starts where the hand-built road ends');
  for (const [x, z] of ROAD_OUT) {
    const [X, Z] = toMap(f, x, z);
    assert.ok(distToRoad(roads, X, Z) < 1, `(${x}, ${z}) is on the real road (${distToRoad(roads, X, Z).toFixed(2)} m off)`);
  }
  for (let i = 1; i < ROAD_OUT.length; i++) assert.ok(ROAD_OUT[i][0] < ROAD_OUT[i - 1][0], 'it runs west');
  const last = ROAD_OUT[ROAD_OUT.length - 1];
  assert.ok(last[0] < WORLD_EDGE.x0, 'it reaches the edge of the hand-built map, where the real map takes over');
  // and it carries on as the real road outside the edge
  const [X, Z] = toMap(f, last[0] - 6, last[1] + 1);
  assert.equal(data.roadAt(X, Z, 12)?.road.n, 'McFarlane Road', 'the real road is there just past the edge');
});

test('raiwaiPlace: nothing from OpenStreetMap stands inside the hand-built map, and the buildings round it are all kept', async () => {
  const data = await open();
  const f = frame(data.index.origin);
  const ring = worldRing(f, 2);
  assert.equal(ring.length, 8);
  // the ring is the edge of the map: its corners in map metres are the edge's corners
  const [c0x, c0z] = toRaiwai(f, ring[0], ring[1]);
  assert.ok(Math.abs(c0x - (WORLD_EDGE.x0 - 2)) < 1e-6 && Math.abs(c0z - (WORLD_EDGE.z0 - 2)) < 1e-6);
  let inside = 0, outside = 0;
  for (const [i, j] of data.tilesNear(...toMap(f, 60, 60), 900)) {
    const tile = await data.tile(i, j);
    for (const b of tile!.buildings) {
      const overlaps = ringsOverlap(b.p, ring);
      const corners: [number, number][] = [];
      for (let k = 0; k + 1 < b.p.length; k += 2) corners.push(toRaiwai(f, b.p[k], b.p[k + 1]));
      if (corners.every(([rx, rz]) => insideEdge(rx, rz, -3))) { inside++; assert.ok(overlaps, 'a building well inside the hand-built map is left out'); }
      else if (corners.every(([rx, rz]) => !insideEdge(rx, rz, 30))) { outside++; assert.ok(!overlaps, 'one clear of it is kept'); }
    }
  }
  assert.ok(inside > 30, `${inside} real buildings were where Raiwai is built (the real Raiwai is dense)`);
  assert.ok(outside > 500, `${outside} real buildings stand round it`);
  assert.ok(pointInRing(...toMap(f, 100, 30), ring), 'the middle of the hand-built map is inside the ring');
});

test('raiwaiPlace: out in the real Suva the ground is flat, and Raiwai comes down to it at the edge with no step', () => {
  const e = WORLD_EDGE;
  for (const [x, z] of [[-151, 0], [-400, -50], [-160, 30], [500, 100], [0, 300], [10, -200]]) {
    assert.equal(heightAt(x, z), ROAD_Y, `(${x}, ${z}) is at the road's level`);
    assert.equal(floorAt(x, z, ROAD_Y + 0.3), ROAD_Y);
  }
  // all the way round, just inside the edge is level with just outside it
  for (let x = e.x0; x <= e.x1; x += 5) for (const z of [e.z0 + 0.1, e.z1 - 0.1]) assert.ok(Math.abs(heightAt(x, z) - ROAD_Y) < 0.03, `no step at ${x}, ${z}`);
  for (let z = e.z0; z <= e.z1; z += 5) for (const x of [e.x0 + 0.1, e.x1 - 0.1]) assert.ok(Math.abs(heightAt(x, z) - ROAD_Y) < 0.03, `no step at ${x}, ${z}`);
  // the slope is gentle enough for the bus: a vehicle won't go where a bumper's ground is over 0.6 m off its middle's (engine carHits)
  const reach = Math.max(...bumpers(0, 0, 0, DIMS.bus).map(([x, z]) => Math.hypot(x, z)));
  assert.ok((3 / EDGE_SLOPE) * reach < 0.6, `a bus on the edge's slope: ${((3 / EDGE_SLOPE) * reach).toFixed(2)} m over its length`);
  assert.equal(heightAt(-150 + EDGE_SLOPE, -60), heightAt(-60, -60), 'and further in the ground is as it was');
});

const walk = (x: number, z: number, dx: number, dz: number, n = 90): [number, number] => {
  let p: [number, number] = [x, z];
  for (let i = 0; i < n; i++) p = moveAndSlide(p, dx, dz, 0.3, explore, [], floorAt(p[0], p[1], heightAt(p[0], p[1])));
  return p;
};
test('raiwaiPlace: you walk out of Raiwai and back in on every side, not only by the road', () => {
  const e = WORLD_EDGE, tried = { west: 0, east: 0, north: 0, south: 0 }, through = { ...tried };
  const go = (side: keyof typeof tried, x: number, z: number, dx: number, dz: number, out: (p: [number, number]) => boolean) => { tried[side]++; if (out(walk(x, z, dx, dz))) through[side]++; };
  for (let z = e.z0 + 4; z < e.z1; z += 4) {
    go('west', e.x0 + 8, z, -0.4, 0, (p) => p[0] < e.x0 - 5); go('west', e.x0 - 8, z, 0.4, 0, (p) => p[0] > e.x0 + 5);
    go('east', e.x1 - 3, z, 0.4, 0, (p) => p[0] > e.x1 + 5); go('east', e.x1 + 8, z, -0.4, 0, (p) => p[0] < e.x1 - 3);
  }
  for (let x = e.x0 + 4; x < e.x1; x += 4) {
    go('north', x, e.z0 + 8, 0, -0.4, (p) => p[1] < e.z0 - 5); go('north', x, e.z0 - 8, 0, 0.4, (p) => p[1] > e.z0 + 5);
    if (x < 220) { go('south', x, e.z1 - 8, 0, 0.4, (p) => p[1] > e.z1 + 5); go('south', x, e.z1 + 8, 0, -0.4, (p) => p[1] < e.z1 - 5); }
  }
  for (const s of ['west', 'east', 'north', 'south'] as const) assert.ok(through[s] / tried[s] > 0.95, `${s}: ${through[s]} of ${tried[s]} walks got across`);
});

test('raiwaiPlace: the real roads run on into Raiwai on every side, clear of everything, and cross the lagoon on dry land', async () => {
  const data = await open(), f = frame(data.index.origin);
  const roads = [];
  for (const t of data.tilesNear(...toMap(f, 75, 67), 320)) roads.push(...(await data.tile(...t))!.roads.filter((r) => r.c <= SERVICE && !(r.f & TUNNEL)));
  const clear = (x: number, z: number, r: number) => !inSea(x, z) && !blocked([x, z], r, explore, [], heightAt(x, z));
  const into = roadsIn(roads, f, clear);
  const e = WORLD_EDGE, sides = new Set<string>();
  for (const r of into) {
    const [x, z] = r.p[0];
    sides.add(x < e.x0 ? 'west' : x > e.x1 ? 'east' : z < e.z0 ? 'north' : 'south');
    for (const [px, pz] of r.p.slice(1)) assert.ok(insideEdge(px, pz) && clear(px, pz, r.w / 2), `${r.name} is clear at ${px.toFixed(0)}, ${pz.toFixed(0)}`);
  }
  assert.deepEqual([...sides].sort(), ['east', 'north', 'south', 'west'], into.map((r) => r.name).join(', '));
  // both roads from the south get over the water
  for (const n of ['Nailuva Road', 'Rakua Street']) assert.ok(into.some((r) => r.name === n && r.p[0][1] > e.z1 && r.p[r.p.length - 1][1] < SEA.z0), `${n} crosses the lagoon`);
});

/** The real McFarlane Road as one line from its south-east end to its north-west end (map metres), its pieces chained at their shared ends. */
function chain(roads: Awaited<ReturnType<typeof realRoad>>): [number, number][] {
  const pieces = roads.map((r) => { const a: [number, number][] = []; for (let k = 0; k + 1 < r.p.length; k += 2) a.push([r.p[k], r.p[k + 1]]); return a; });
  const near = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
  let line = pieces.shift()!;
  while (pieces.length) {
    const i = pieces.findIndex((p) => near(p[0], line[line.length - 1]) || near(p[p.length - 1], line[line.length - 1]) || near(p[0], line[0]) || near(p[p.length - 1], line[0]));
    assert.ok(i >= 0, 'the real road is one line');
    const p = pieces.splice(i, 1)[0];
    if (near(p[0], line[line.length - 1])) line = line.concat(p.slice(1));
    else if (near(p[p.length - 1], line[line.length - 1])) line = line.concat(p.slice(0, -1).reverse());
    else if (near(p[p.length - 1], line[0])) line = p.slice(0, -1).concat(line);
    else line = p.slice(1).reverse().concat(line);
  }
  if (line[0][0] + line[0][1] < line[line.length - 1][0] + line[line.length - 1][1]) line.reverse();
  return line;
}

/**
 * Drive a vehicle along the road's middle (steering to follow it) from 40 m inside the hand-built road's west end, out over
 * the edge and on down the real road for `metres`: does any bumper touch a solid of Raiwai (walls, fences, the edge) or a
 * building of the real Suva?
 */
async function driveOut(kind: 'car' | 'bus', metres: number) {
  const data = await open();
  const f = frame(data.index.origin);
  const roads = await realRoad(data);
  const tiles = data.tilesNear(...toMap(f, -250, 30), 800);
  for (const t of tiles) await data.tile(...t);
  const col = new Collider();
  const ring = worldRing(f, 2);
  for (const [i, j] of tiles) for (const b of data.tileNow(i, j)!.buildings) if (!ringsOverlap(b.p, ring)) col.add(`${i}_${j}`, b.p);
  const line = chain(roads).map(([X, Z]) => toRaiwai(f, X, Z));
  const path: [number, number][] = [[HAND_ROAD.x0 + 40, HAND_ROAD.z], [HAND_ROAD.x0, HAND_ROAD.z], ...line.filter((p) => p[0] < HAND_ROAD.x0 - 1)];
  const dims = DIMS[kind];
  const bump = kind === 'bus' ? busBumpers : bumpers;
  let x = path[0][0], z = path[0][1], yaw = Math.PI / 2, v = 5, run = 0, wp = 1;
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const lookAhead = kind === 'bus' ? 9 : 6;
  while (run < metres && wp < path.length) {
    // steer for the next point of the road that is a little way off
    while (wp < path.length - 1 && Math.hypot(path[wp][0] - x, path[wp][1] - z) < lookAhead) wp++;
    const [tx, tz] = path[wp];
    const want = Math.atan2(-(tx - x), -(tz - z));
    const side = -Math.max(-1, Math.min(1, wrap(want - yaw) * 2.5));   // A is left (negative): a want to the left (positive) is A
    v = nextSpeed(v, v < 6 ? 0.5 : 0, dims, 1 / 30);
    const [nx, nz, ny] = drive(x, z, yaw, v, steerFor(side, v, dims), dims, 1 / 30);
    run += Math.hypot(nx - x, nz - z);
    x = nx; z = nz; yaw = ny;
    const y = floorAt(x, z, ROAD_Y + 0.3);
    for (const [bx, bz] of bump(x, z, yaw, dims)) {
      const hit = (beyondEdge(bx, bz) && col.push(...toMap(f, bx, bz), dims.halfW * 0.9)) || blocked([bx, bz], dims.halfW * 0.9, explore, [], y + 0.25);
      if (hit) return `touched something at ${x.toFixed(1)}, ${z.toFixed(1)} after ${run.toFixed(0)} m (road point ${wp} of ${path.length})`;
    }
  }
  return { run, x, z };
}

for (const kind of ['car', 'bus'] as const) {
  test(`raiwaiPlace: a ${kind} drives out of the hand-built road, over the edge and on down the real McFarlane Road without touching anything`, async () => {
    const r = await driveOut(kind, 300);
    assert.equal(typeof r === 'string' ? r : 'ok', 'ok', typeof r === 'string' ? r : '');
    if (typeof r !== 'string') {
      assert.ok(r.x < WORLD_EDGE.x0 - 100, `it got ${(WORLD_EDGE.x0 - r.x).toFixed(0)} m past the edge`);
      assert.ok(BUS_DIMS.local.halfW < 1.4);
    }
  });
}
