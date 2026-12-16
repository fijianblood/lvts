// Other players as solid things in the shared world: seats and getting out (rides.ts), stopping for people and vehicles
// (collision.ts runsInto, crowd.ts), and two vehicles that can't drive through each other even with a laggy connection.
// Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIMS, VEHICLES, bumpers, drive, nextSpeed, outline, type VehicleKind } from '../../src/game/house/vehicles.ts';
import { RIDE_SEATS, inVehicle, pickSeat, alightSpot } from '../../src/game/house/rides.ts';
import { runsInto, depthInto, circleHitsOBB, bodyOBB, resolve, type OBB } from '../../src/game/house/collision.ts';
import { vehicleBody, walkerBody, padFor, LAG, MAX_PAD } from '../../src/game/house/crowd.ts';

const KINDS: VehicleKind[] = ['car', 'pickup', 'bus'];

// ── seats ───────────────────────────────────────────────────────────────────
test('seats: every passenger seat is inside its vehicle, away from the driver and from each other', () => {
  for (const kind of KINDS) {
    const d = DIMS[kind], seats = RIDE_SEATS[kind];
    assert.ok(seats.length >= 1, `${kind} has a seat to ride in`);
    for (const [i, s] of seats.entries()) {
      assert.ok(Math.abs(s[0]) < d.halfW - 0.2, `${kind} seat ${i} is between the sides`);
      assert.ok(Math.abs(s[2]) < d.halfL - 0.3, `${kind} seat ${i} is between the ends`);
      assert.ok(s[1] > 0.3 && s[1] < 1.6, `${kind} seat ${i} is at a sensible height`);
      assert.ok(Math.hypot(s[0] - d.seat[0], s[2] - d.seat[2]) > 0.8, `${kind} seat ${i} isn't on the driver`);
      for (const [j, t] of seats.entries()) if (j > i) assert.ok(Math.hypot(s[0] - t[0], s[2] - t[2]) > 0.8, `${kind} seats ${i} and ${j} are apart`);
    }
  }
  assert.deepEqual(KINDS.map((k) => RIDE_SEATS[k].length), [1, 7, 11]);   // the pickup: twin cab and four in the tray
});

test('seats: a seat in the vehicle is where it should be in the world, whichever way it faces', () => {
  // facing -z (yaw 0): right is +x, back is +z
  assert.deepEqual(inVehicle(10, 20, 0, [1, 0.5, 2]).map((v) => Math.round(v * 1e6) / 1e6), [11, 22]);
  // turned a quarter to the left (yaw +90°) it faces -x: its right is -z... the nose is at -x, the back at +x? forward is (-sin yaw, -cos yaw) = (-1, 0)
  const [x, z] = inVehicle(0, 0, Math.PI / 2, [0, 0.5, 3]);       // 3 m back from the middle: behind a vehicle facing -x is +x
  assert.ok(Math.abs(x - 3) < 1e-9 && Math.abs(z) < 1e-9);
  const [rx, rz] = inVehicle(0, 0, Math.PI / 2, [1, 0.5, 0]);     // 1 m to its right: a vehicle facing -x has +z... its right is (cos yaw, -sin yaw) = (0, -1)
  assert.ok(Math.abs(rx) < 1e-9 && Math.abs(rz + 1) < 1e-9);
  // the driver's own seat agrees with how the game places the driver (the same rule)
  for (const kind of KINDS) for (const yaw of [0, 1, 2.5, -2]) {
    const [sx, sz] = inVehicle(5, 7, yaw, DIMS[kind].seat);
    const fwd: [number, number] = [-Math.sin(yaw), -Math.cos(yaw)];
    const back = (sx - 5) * -fwd[0] + (sz - 7) * -fwd[1];
    assert.ok(Math.abs(back - DIMS[kind].seat[2]) < 1e-9, 'z is toward the back');
  }
});

test('seats: pickSeat takes the nearest free seat, and none when they are all taken', () => {
  const at = { x: 0, z: 0, yaw: 0 };
  // a walker beside the bus, level with the third row, on the left (x < 0): the left seat of that row
  const bus = RIDE_SEATS.bus;
  const row3 = bus.findIndex((s) => s[2] === 0.4 && s[0] < 0);
  assert.equal(pickSeat('bus', new Set(), at, [-3, 0.4]), row3);
  // that one taken: the one beside it (across the aisle) or the next row, but never the taken one
  const next = pickSeat('bus', new Set([row3]), at, [-3, 0.4]);
  assert.notEqual(next, row3);
  assert.ok(next >= 0);
  // all taken
  assert.equal(pickSeat('car', new Set([0]), at, [0, 0]), -1);
  assert.equal(pickSeat('bus', new Set(bus.map((_, i) => i)), at, [0, 0]), -1);
  // the car's one seat is on the left of the driver's (Fiji drives on the left, the driver sits on the right of the car)
  assert.equal(pickSeat('car', new Set(), at, [5, 5]), 0);
});

test('seats: getting out puts you beside your seat, clear of the vehicle, or finds another spot, or says there is none', () => {
  for (const kind of KINDS) for (const yaw of [0, 0.7, Math.PI / 2, 3, -1.2]) for (const seat of RIDE_SEATS[kind].keys()) {
    const at = { x: 30, z: 40, yaw }, out = outline(at.x, at.z, yaw, DIMS[kind]);
    const spot = alightSpot(kind, seat, at, () => true)!;
    assert.ok(spot, `${kind} seat ${seat} yaw ${yaw}: somewhere`);
    assert.ok(!circleHitsOBB(spot, 0.28, out), `${kind} seat ${seat} yaw ${yaw}: clear of the vehicle`);
    assert.ok(Math.hypot(spot[0] - at.x, spot[1] - at.z) < DIMS[kind].halfL + 2, `${kind} seat ${seat}: not far off`);
  }
  // a left seat gets out on the left, a right seat on the right (the first choice)
  const left = alightSpot('bus', RIDE_SEATS.bus.findIndex((s) => s[0] < 0), { x: 0, z: 0, yaw: 0 }, () => true)!;
  const right = alightSpot('bus', RIDE_SEATS.bus.findIndex((s) => s[0] > 0), { x: 0, z: 0, yaw: 0 }, () => true)!;
  assert.ok(left[0] < -DIMS.bus.halfW && right[0] > DIMS.bus.halfW);
  // the left is blocked: the other side
  const other = alightSpot('bus', RIDE_SEATS.bus.findIndex((s) => s[0] < 0), { x: 0, z: 0, yaw: 0 }, (x) => x > 0)!;
  assert.ok(other[0] > DIMS.bus.halfW);
  // walled in: nothing
  assert.equal(alightSpot('car', 0, { x: 0, z: 0, yaw: 0 }, () => false), null);
});

// ── stopping for people ─────────────────────────────────────────────────────
const R = DIMS.car.halfW * 0.9;
const circles = (x: number, z: number, yaw: number, kind: VehicleKind = 'car') => bumpers(x, z, yaw, DIMS[kind]);

test('runsInto: stopped by someone in the way, free to go anywhere else, and able to back out of someone it is already in', () => {
  const person = [bodyOBB(0, -10, 0.22)];
  // a car at the origin facing -z (north), someone 10 m ahead
  assert.equal(runsInto(circles(0, 0, 0), circles(0, -1, 0), R, person), false, 'a metre on is fine');
  assert.equal(runsInto(circles(0, -6, 0), circles(0, -7.7, 0), R, person), true, 'the nose would be in them');
  assert.equal(runsInto(circles(0, -6, 0), circles(0.5, -5.5, 0.3), R, person), false, 'away from them is fine');
  assert.equal(runsInto(circles(0, -6, 0), circles(0, -6, 0), R, []), false, 'nobody there');
  // already in them (they walked into the car on a slow connection): can back out or slide, can't go deeper
  const inside = [bodyOBB(0, -8.2, 0.22)];
  assert.ok(circles(0, -6, 0).some((p) => depthInto(p, R, inside[0]) > 0), 'the setup really overlaps');
  assert.equal(runsInto(circles(0, -6, 0), circles(0, -5.7, 0), R, inside), false, 'backing out');
  assert.equal(runsInto(circles(0, -6, 0), circles(0, -6.4, 0), R, inside), true, 'driving on in');
});

test('crowd: a body is stretched ahead of a player who is moving, by about what they cover while we are behind them', () => {
  assert.equal(padFor(0, 0), 0);
  assert.ok(Math.abs(padFor(10, 0) - 10 * LAG) < 1e-9);
  assert.equal(padFor(100, 0), MAX_PAD);
  const still = walkerBody(0, 0), moving = walkerBody(0, 0, 0, -5, true);
  assert.equal(still.hz, 0.22);
  assert.ok(moving.hz > 0.22 + padFor(0, 5) / 2 - 1e-9 && moving.cz < 0, 'longer, and toward where they are going (north)');
  // a vehicle: longer in its own direction, towards the way it goes (forwards or backwards)
  const v = vehicleBody('car', 0, 0, 0, 0, -10, true);                  // facing north, going north
  const back = vehicleBody('car', 0, 0, 0, 0, 5, true);                 // facing north, reversing
  assert.ok(v.hz > DIMS.car.halfL && v.cz < 0 && back.hz > DIMS.car.halfL && back.cz > 0);
  assert.deepEqual(vehicleBody('car', 3, 4, 1, 0, 0, true), outline(3, 4, 1, DIMS.car), 'parked: the plain outline');
  assert.deepEqual(vehicleBody('bus', 3, 4, 1, 9, 9), outline(3, 4, 1, DIMS.bus), 'not asked to stretch: the plain outline');
});

// ── two vehicles that can't drive through each other ─────────────────────────
interface Sim { x: number; z: number; yaw: number; speed: number; steer: number; hist: { x: number; z: number; yaw: number }[] }
/** Two vehicles driving at each other down one road; each only sees the other as it was `lagSteps` steps ago. */
function headOn(a: VehicleKind, b: VehicleKind, lagSteps: number, speedFactor = 1) {
  const dt = 1 / 30;
  const A: Sim = { x: -40, z: 0, yaw: -Math.PI / 2, speed: 0, steer: 0, hist: [] };   // facing +x
  const B: Sim = { x: 40, z: 0, yaw: Math.PI / 2, speed: 0, steer: 0, hist: [] };     // facing -x
  const kinds = [a, b];
  const sims = [A, B];
  let overlap = 0, crossed = false;
  for (let step = 0; step < 30 * 14; step++) {
    for (const [i, me] of sims.entries()) {
      const d = DIMS[kinds[i]], other = sims[1 - i], ok = kinds[1 - i];
      me.speed = nextSpeed(me.speed, speedFactor, d, dt);
      const [nx, nz, ny] = drive(me.x, me.z, me.yaw, me.speed, 0, d, dt);
      // what this one sees of the other: where it was, and how fast it was going then
      const seen = other.hist[Math.max(0, other.hist.length - 1 - lagSteps)] ?? other;
      const before = other.hist[Math.max(0, other.hist.length - 2 - lagSteps)] ?? seen;
      const body = vehicleBody(ok, seen.x, seen.z, seen.yaw, (seen.x - before.x) / dt, (seen.z - before.z) / dt, true);
      if (runsInto(circles(me.x, me.z, me.yaw, kinds[i]), circles(nx, nz, ny, kinds[i]), d.halfW * 0.9, [body])) me.speed *= -0.25;
      else { me.x = nx; me.z = nz; me.yaw = ny; }
    }
    for (const s of sims) s.hist.push({ x: s.x, z: s.z, yaw: s.yaw });
    // how far into each other they really are
    const oa = outline(A.x, A.z, A.yaw, DIMS[a]), ob = outline(B.x, B.z, B.yaw, DIMS[b]);
    const depth = Math.max(...circles(A.x, A.z, A.yaw, a).map((p) => depthInto(p, DIMS[a].halfW * 0.9, ob)));
    void oa;
    overlap = Math.max(overlap, depth);
    if (A.x > B.x) crossed = true;
  }
  return { A, B, overlap, crossed, gap: B.x - A.x - DIMS[a].halfL - DIMS[b].halfL };
}

test('vehicles: two driven at each other stop and stay apart; no connection delay at all, or a slow one', () => {
  for (const [a, b] of [['car', 'car'], ['car', 'bus'], ['bus', 'pickup']] as const) {
    for (const lag of [0, 6, 12]) {        // 0, 0.2 s and 0.4 s behind
      const r = headOn(a, b, lag);
      assert.ok(!r.crossed, `${a} and ${b} with ${lag} steps of lag: neither got through the other`);
      assert.ok(Math.abs(r.A.speed) < 3 && Math.abs(r.B.speed) < 3, `${a} and ${b}: both have stopped`);
      // how far into each other (the deepest a bumper circle goes into the other's outline)
      assert.ok(r.overlap < 0.75, `${a} and ${b} with ${lag} steps of lag: under three quarters of a metre into each other (was ${r.overlap.toFixed(2)})`);
      if (lag < 6) assert.ok(r.overlap < 0.05, `${a} and ${b} with ${lag} steps of lag: not touching (was ${r.overlap.toFixed(2)})`);
    }
  }
  // and with no lag they stop nose to nose (a hair of overlap: the bumpers are round circles a little inside the corners)
  const r = headOn('car', 'car', 0);
  assert.ok(r.gap >= -0.25 && r.gap < 3, `no lag: ${r.gap.toFixed(2)} m apart`);
});

test('vehicles: stopping for a person: close to them if they stand still, never through them if they run at the car late', () => {
  /** A car driving east at a person, who runs at it (vx < 0) or stands. The person stops when they'd be in the car (as they see it: late). */
  const meet = (lagSteps: number, vx: number) => {
    const dt = 1 / 30;
    let x = -40, speed = 0, yaw = -Math.PI / 2, px = 12;
    const carHist: { x: number; yaw: number }[] = [], perHist: number[] = [];
    let deepest = 0;
    for (let step = 0; step < 30 * 12; step++) {
      // the person: runs at the car unless the car (as drawn to them, late) is in the way
      const seenCar = carHist[Math.max(0, carHist.length - 1 - lagSteps)] ?? { x, yaw };
      const nextPx = px + vx * dt;
      if (!circleHitsOBB([nextPx, 0], 0.28, outline(seenCar.x, 0, seenCar.yaw, DIMS.car))) px = nextPx;
      perHist.push(px);
      carHist.push({ x, yaw });
      // the car: drives east unless the person (as drawn to them, late, and stretched ahead) is in the way
      const seen = perHist[Math.max(0, perHist.length - 1 - lagSteps)];
      const before = perHist[Math.max(0, perHist.length - 2 - lagSteps)] ?? seen;
      speed = nextSpeed(speed, 1, DIMS.car, dt);
      const [nx, nz, ny] = drive(x, 0, yaw, speed, 0, DIMS.car, dt);
      if (runsInto(circles(x, 0, yaw), circles(nx, nz, ny), R, [walkerBody(seen, 0, (seen - before) / dt, 0, true)])) speed *= -0.25;
      else { x = nx; yaw = ny; }
      deepest = Math.max(deepest, ...circles(x, 0, yaw).map((p) => depthInto(p, R, bodyOBB(px, 0, 0.22))));
    }
    return { nose: x + DIMS.car.halfL, px, deepest };
  };
  const still = meet(0, 0);
  assert.ok(still.nose < 12 && still.nose > 12 - 2.4, `standing person: the nose stops just short of them (nose ${still.nose.toFixed(2)}, person at 12)`);
  // a person running at a car (or the car at them) with a connection that is a fifth of a second behind: still stopped, still not through
  for (const lag of [0, 6]) {
    const r = meet(lag, -5);
    assert.ok(r.nose < r.px + 0.1, `running person, ${lag} steps late: the car doesn't end up past them (nose ${r.nose.toFixed(2)}, person ${r.px.toFixed(2)})`);
    assert.ok(r.deepest < 0.5, `running person, ${lag} steps late: never more than half a metre in them (was ${r.deepest.toFixed(2)})`);
  }
  // on a very slow connection (0.4 s behind) the person sees the car about five metres late, so they can run a little into a car
  // that has already stopped; their own game then pushes them out of it (the walking step does that)
  const slow = meet(12, -5);
  assert.ok(slow.deepest < 2.2, `running person, 12 steps late: briefly inside the car by ${slow.deepest.toFixed(2)} m, no more`);
});

test('walking: two players can resolve out of each other, whichever side they come from, and the vehicle list matches', () => {
  const a: OBB = bodyOBB(0, 0), p: [number, number] = [0.1, 0.1];
  const out = resolve(p, 0.28, { rects: [], circles: [] }, [a]);
  assert.ok(Math.hypot(out[0], out[1]) >= 0.5 - 1e-6, 'pushed out to at least touching');
  assert.equal(VEHICLES.length, 11);   // the blue and red cars, the LvTS pickup, the Nasese bus, the white pickup, the Fiji truck, the two supercars, and the excavator, backhoe loader and dump truck at the tower site
});
