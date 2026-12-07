// How the hand-built Raiwai and the OpenStreetMap map of Suva join up (src/game/suva/raiwaiLink.ts): where
// the join is on the real McFarlane Road, that you can drive out of one and into the other both ways without
// touching anything, and that you come out in the vehicle you went in. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SuvaData } from '../../src/game/suva/data.ts';
import { Collider } from '../../src/game/suva/collider.ts';
import { toXZ } from '../../src/game/suva/geo.ts';
import { BUS_DIMS, busBumpers } from '../../src/game/suva/buses.ts';
import {
  JOIN, PORTAL_RADIUS, ARRIVE_DIST, RAIWAI_ROAD, GATE_X, LANE, yawOf, gateReached, joinXZ, suvaArrival, portalHit, raiwaiArrival,
  raiwaiVehicleFor, rideForVehicle, type Side,
} from '../../src/game/suva/raiwaiLink.ts';
import { DIMS, VEHICLES, bumpers, drive, nextSpeed, steerFor } from '../../src/game/house/vehicles.ts';
import { buildStaticWorld, blocked } from '../../src/game/house/collision.ts';
import { floorAt, heightAt, roomAtLevel, MCFARLANE } from '../../src/game/house/layout.ts';
import { SIGNS } from '../../src/game/house/raiwaiPlan.ts';

const OSM_DIR = 'public/osm/suva/';
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const open = () => SuvaData.open('', (url) => Promise.resolve(JSON.parse(readFileSync(join(OSM_DIR, url), 'utf8'))));
const explore = buildStaticWorld({ mode: 'explore' });
const SIDES: Side[] = ['west', 'east'];

/** The real McFarlane Road's pieces near a point (tiles loaded first). */
async function mcfarlaneNear(data: SuvaData, x: number, z: number) {
  for (const t of data.tilesNear(x, z, 200)) await data.tile(...t);
  return data.tilesNear(x, z, 200).flatMap(([i, j]) => data.tileNow(i, j)!.roads).filter((r) => r.n === 'McFarlane Road');
}

test('raiwaiLink: the road the gates are on is the hand-built McFarlane Road, and both lanes run through both gates', () => {
  assert.deepEqual(RAIWAI_ROAD, { x0: MCFARLANE.x0, x1: MCFARLANE.x1, z0: MCFARLANE.z0, z1: MCFARLANE.z1 }, 'the same road as layout.ts');
  for (const side of SIDES) {
    assert.ok(GATE_X[side] > RAIWAI_ROAD.x0 && GATE_X[side] < RAIWAI_ROAD.x1, `${side} gate is on the road`);
    assert.ok(LANE[side] > RAIWAI_ROAD.z0 && LANE[side] < RAIWAI_ROAD.z1, `${side} lane is on the road`);
  }
  assert.ok(LANE.west < LANE.east, 'Fiji drives on the left: heading east (arriving at the west gate) keeps to the north side');
});

test('raiwaiLink: the join is on the real McFarlane Road, along it, in Raiwai (OpenStreetMap)', async () => {
  const data = await open();
  const [px, pz] = joinXZ(data.index.origin);
  const roads = await mcfarlaneNear(data, px, pz);
  assert.ok(roads.length > 0, 'McFarlane Road is in the tiles round the join');
  let best = Infinity, ax = 0, az = 0;
  for (const r of roads) for (let k = 0; k + 3 < r.p.length; k += 2) {
    const dx = r.p[k + 2] - r.p[k], dz = r.p[k + 3] - r.p[k + 1], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - r.p[k]) * dx + (pz - r.p[k + 1]) * dz) / l2));
    const d = Math.hypot(px - (r.p[k] + dx * t), pz - (r.p[k + 1] + dz * t));
    if (d < best) { best = d; const l = Math.sqrt(l2); ax = dx / l; az = dz / l; }
  }
  assert.ok(best < 2, `the join is ${best.toFixed(1)} m from McFarlane Road's middle (under 2 m)`);
  const ang = Math.acos(Math.min(1, Math.abs(ax * JOIN.dir[0] + az * JOIN.dir[1])));
  assert.ok(ang < (8 * Math.PI) / 180, `JOIN.dir runs along the road, within ${(ang * 180 / Math.PI).toFixed(1)}° of it`);
  assert.ok(Math.abs(Math.hypot(...JOIN.dir) - 1) < 0.01, 'JOIN.dir is a unit vector');
  assert.equal(data.nearestPlace(px, pz)?.n, 'Raiwai', 'the join is in the suburb of Raiwai');
  assert.equal(data.roadAt(px, pz, 4)?.road.n, 'McFarlane Road', 'the road under the join is called McFarlane Road');
});

test('raiwaiLink: out of a gate you come out past the join on the real road, going the same way, outside the hand-over circle', async () => {
  const data = await open();
  const o = data.index.origin;
  const [px, pz] = joinXZ(o);
  assert.ok(ARRIVE_DIST > PORTAL_RADIUS + 8, 'you arrive well outside the circle, so you are not handed straight back');
  for (const side of SIDES) {
    const a = suvaArrival(o, side);
    const d = Math.hypot(a.x - px, a.z - pz);
    assert.ok(Math.abs(d - ARRIVE_DIST) < 0.01, `${side}: ${ARRIVE_DIST} m from the join`);
    // heading: out of the west gate is heading west, so on to the north-west part of the road; out of the east gate on to the south-east part
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    const out = (a.x - px) * fx + (a.z - pz) * fz;
    assert.ok(out > 0, `${side}: you are heading away from the join`);
    assert.ok(Math.abs(fx * JOIN.dir[0] + fz * JOIN.dir[1]) > 0.999, `${side}: along the road`);
    assert.equal(side === 'east' ? fx * JOIN.dir[0] + fz * JOIN.dir[1] > 0 : fx * JOIN.dir[0] + fz * JOIN.dir[1] < 0, true, `${side}: ${side === 'east' ? 'towards the south-east' : 'towards the north-west'}`);
    await mcfarlaneNear(data, a.x, a.z);
    assert.equal(data.roadAt(a.x, a.z, 4)?.road.n, 'McFarlane Road', `${side}: on McFarlane Road`);
    assert.equal(portalHit(o, a.x, a.z, a.yaw, 8), null, `${side}: where you come out is not a hand-over (you are driving away)`);
  }
});

test('raiwaiLink: driving into the join from the real road sends you in by the right gate, and only if you are driving into it', () => {
  const o = { lat: -18.14, lon: 178.445 };
  const [px, pz] = joinXZ(o);
  const [dx, dz] = JOIN.dir;
  // coming from the north-west, heading south-east: in at the west gate, then heading east
  assert.equal(portalHit(o, px - dx * 8, pz - dz * 8, yawOf(dx, dz), 6), 'west');
  // coming from the south-east, heading north-west: in at the east gate
  assert.equal(portalHit(o, px + dx * 8, pz + dz * 8, yawOf(-dx, -dz), 6), 'east');
  // too slow, too far away, or going the wrong way: no hand-over
  assert.equal(portalHit(o, px - dx * 8, pz - dz * 8, yawOf(dx, dz), 0.4), null, 'stopped');
  assert.equal(portalHit(o, px - dx * (PORTAL_RADIUS + 2), pz - dz * (PORTAL_RADIUS + 2), yawOf(dx, dz), 6), null, 'outside the circle');
  assert.equal(portalHit(o, px - dx * 8, pz - dz * 8, yawOf(-dx, -dz), 6), null, 'heading away');
  assert.equal(portalHit(o, px - dx * 8, pz - dz * 8, yawOf(dz, -dx), 6), null, 'across the road');
  assert.equal(portalHit(o, px, pz, yawOf(dx, dz), 6), null, 'exactly on the join there is no way to say which gate, so neither');
});

test('raiwaiLink: out of Raiwai by a gate only if you are driving out of it, along the road', () => {
  const west = Math.PI / 2, east = -Math.PI / 2;   // the yaws that head west and east (forward is (-sin yaw, -cos yaw))
  assert.equal(gateReached(GATE_X.west - 1, LANE.east, west, 5), 'west', 'heading west past the west gate');
  assert.equal(gateReached(GATE_X.east + 1, LANE.east, east, 5), 'east', 'heading east past the east gate');
  assert.equal(gateReached(GATE_X.west - 1, LANE.west, east, 5), null, 'heading east at the west gate is coming in, not leaving');
  assert.equal(gateReached(GATE_X.east + 1, LANE.east, west, 5), null, 'heading west at the east gate is coming in, not leaving');
  assert.equal(gateReached(GATE_X.west + 5, LANE.east, west, 5), null, 'not there yet');
  assert.equal(gateReached(GATE_X.west - 1, LANE.east, west, 0.2), null, 'too slow');
  assert.equal(gateReached(GATE_X.west - 1, LANE.east, west, -5), null, 'reversing');
  assert.equal(gateReached(GATE_X.west - 1, RAIWAI_ROAD.z1 + 6, west, 5), null, 'off the road (the footpath, the shops)');
  assert.equal(gateReached(GATE_X.west - 1, LANE.east, 0, 5), null, 'heading across the road');
});

test('raiwaiLink: in by a gate you start on the road, in your lane, clear of everything, in the car or the bus', () => {
  for (const side of SIDES) {
    const a = raiwaiArrival(side);
    assert.ok(Math.abs(a.x - GATE_X[side]) > 6 && Math.abs(a.x - GATE_X[side]) < 12, `${side}: a few metres inside the gate`);
    assert.equal(a.z, LANE[side], `${side}: in its lane`);
    // heading along the road, away from the gate
    assert.ok(Math.abs(wrapPi(a.yaw - (side === 'west' ? -Math.PI / 2 : Math.PI / 2))) < 1e-9);
    assert.equal(gateReached(a.x, a.z, a.yaw, 8), null, `${side}: where you start is not a gate`);
    const y = floorAt(a.x, a.z, heightAt(a.x, a.z) + 0.3);
    for (const kind of ['car', 'pickup', 'bus'] as const) {
      const d = DIMS[kind];
      for (const [x, z] of bumpers(a.x, a.z, a.yaw, d)) {
        assert.ok(!blocked([x, z], d.halfW * 0.9, explore, [], y + 0.25), `${side}: a ${kind} at its start is clear at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        const room = roomAtLevel(x, z, y);
        assert.ok(!room || room.outside, `${side}: and outdoors`);
      }
    }
  }
});

test('raiwaiLink: the gate signs stand at the road ends, past the gates, facing the traffic', () => {
  const signs = SIGNS.filter((s) => s.title === 'SUVA CITY');
  assert.equal(signs.length, 2);
  const west = signs.find((s) => s.x < 0)!, east = signs.find((s) => s.x > 100)!;
  assert.ok(west.x < GATE_X.west && west.x > RAIWAI_ROAD.x0 - 1, 'the west sign is beyond the west gate: you are handed over before you reach it');
  assert.ok(east.x > GATE_X.east && east.x < RAIWAI_ROAD.x1 + 8, 'the east sign is beyond the east gate');
  assert.equal(west.face, 'e', 'it faces east: the traffic heading west sees its front');
  assert.equal(east.face, 'w', 'it faces west: the traffic heading east sees its front');
});

test('raiwaiLink: the brick car and the bus come out as the same kind of vehicle in the other world', () => {
  assert.equal(raiwaiVehicleFor('car'), 'blue-car', 'the brick car is the blue one, as in Drive Suva');
  assert.equal(raiwaiVehicleFor('nasese'), 'nasese-bus');
  for (const bus of ['sunbeam', 'shore', 'sunrise', 'vatuwaqa', 'custom']) assert.equal(raiwaiVehicleFor(bus), 'nasese-bus', `${bus}: Raiwai has one bus (the Nasese bus)`);
  assert.equal(rideForVehicle('blue-car'), 'car');
  assert.equal(rideForVehicle('red-car'), 'car');
  assert.equal(rideForVehicle('nasese-bus'), 'nasese');
  assert.equal(rideForVehicle('lvts-pickup'), 'car', 'the LvTS pickup comes out as the brick car');
  for (const id of ['blue-car', 'nasese-bus']) assert.ok(VEHICLES.some((v) => v.id === id), `${id} is a vehicle in Raiwai`);
});

/** Drive a vehicle along a straight run at a steady speed with the brick car's own steering (no steering input): does it keep clear of the buildings? */
function straightRun(col: Collider, x0: number, z0: number, yaw: number, metres: number, dims: typeof DIMS.car, bus: boolean) {
  let x = x0, z = z0, v = 6, run = 0;
  const bump = bus ? busBumpers : bumpers;
  while (run < metres) {
    v = nextSpeed(v, 0.4, dims, 1 / 30);
    const [nx, nz] = drive(x, z, yaw, v, steerFor(0, v, dims), dims, 1 / 30);
    run += Math.hypot(nx - x, nz - z);
    x = nx; z = nz;
    for (const [bx, bz] of bump(x, z, yaw, dims)) if (col.push(bx, bz, dims.halfW * 0.95)) return `touched a building at ${x.toFixed(1)}, ${z.toFixed(1)} after ${run.toFixed(0)} m`;
  }
  return null;
}

test('raiwaiLink: the real road through the join is clear of buildings for a car and a bus, from 60 m out to the junction with Leys Road (OpenStreetMap)', async () => {
  const data = await open();
  const [px, pz] = joinXZ(data.index.origin);
  for (const t of data.tilesNear(px, pz, 200)) await data.tile(...t);
  const col = new Collider();
  for (const [i, j] of data.tilesNear(px, pz, 200)) for (const b of data.tileNow(i, j)!.buildings) col.add(`${i}_${j}`, b.p);
  const [dx, dz] = JOIN.dir;
  // McFarlane Road ends 40 m south-east of the join, at a junction with Leys Road: the straight run stops short of it
  for (const [name, dims, bus] of [['car', DIMS.car, false], ['bus', DIMS.bus, true]] as const) {
    // the way you really come in: from 60 m out on the north-west side, or from just short of the junction on the south-east side
    assert.equal(straightRun(col, px - dx * 60, pz - dz * 60, yawOf(dx, dz), 60, dims, bus), null, `a ${name} heading south-east into the join`);
    assert.equal(straightRun(col, px + dx * 34, pz + dz * 34, yawOf(-dx, -dz), 34, dims, bus), null, `a ${name} heading north-west into the join`);
    // and the way you drive on after coming out of a gate
    const w = suvaArrival(data.index.origin, 'west'), e = suvaArrival(data.index.origin, 'east');
    assert.equal(straightRun(col, w.x, w.z, w.yaw, 40, dims, bus), null, `a ${name} out of the west gate and on north-west along the road`);
    assert.equal(straightRun(col, e.x, e.z, e.yaw, 8, dims, bus), null, `a ${name} out of the east gate and on towards the Leys Road junction`);
  }
  assert.ok(BUS_DIMS.local.halfW < 1.4);
});

test('raiwaiLink: the join and both arrival points are inside the shipped map', async () => {
  const data = await open();
  const b = data.index.bounds;
  const [px, pz] = joinXZ(data.index.origin);
  for (const [x, z] of [[px, pz], [suvaArrival(data.index.origin, 'west').x, suvaArrival(data.index.origin, 'west').z], [suvaArrival(data.index.origin, 'east').x, suvaArrival(data.index.origin, 'east').z]]) {
    assert.ok(x > b.x0 + 40 && x < b.x1 - 40 && z > b.z0 + 40 && z < b.z1 - 40, 'well inside the map edge');
  }
  // the latitude and longitude are where OpenStreetMap puts McFarlane Road in Raiwai (a place, not an exact survey)
  const [rx, rz] = toXZ(data.index.origin, -18.1412178, 178.4477797);   // OSM's Raiwai marker, from Nominatim
  assert.ok(Math.hypot(px - rx, pz - rz) < 250, `the join is ${Math.hypot(px - rx, pz - rz).toFixed(0)} m from OpenStreetMap's Raiwai marker`);
});
