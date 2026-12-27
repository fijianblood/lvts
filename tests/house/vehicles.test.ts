// The drivable brick vehicles (vehicles.ts): handling, where they park, and the
// pose other players see. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLES, DIMS, nextSpeed, steerFor, drive, glance, bumpers, outline, poseForVehicle, vehicleForPose, DRIVE_POSE } from '../../src/game/house/vehicles.ts';
import { buildStaticWorld, blocked, circleHitsOBB, type OBB } from '../../src/game/house/collision.ts';
import { floorAt, heightAt, roomAtLevel, MCFARLANE, PARKED } from '../../src/game/house/layout.ts';
import { BUS_DIMS } from '../../src/game/suva/buses.ts';
import { cleanPos, POSES } from '../../workers/neighbourhood/src/world.ts';

const explore = buildStaticWorld({ mode: 'explore' });

/** Would a vehicle of this kind fit at (x, z) facing yaw, on its floor at y? (what the engine checks, minus doors and people) */
function fits(kind: keyof typeof DIMS, x: number, z: number, yaw: number, y: number, others: OBB[] = []): string | null {
  const d = DIMS[kind];
  for (const [px, pz] of bumpers(x, z, yaw, d)) {
    if (blocked([px, pz], d.halfW * 0.9, explore, others, y + 0.25)) return `blocked at ${px.toFixed(1)}, ${pz.toFixed(1)}`;
    const room = roomAtLevel(px, pz, y);
    if (room && !room.outside) return `indoors (${room.id}) at ${px.toFixed(1)}, ${pz.toFixed(1)}`;
    if (Math.abs(floorAt(px, pz, y) - y) > 0.6) return `a drop at ${px.toFixed(1)}, ${pz.toFixed(1)}`;
  }
  return null;
}

test('vehicles: speed up to the limit, brake hard, roll to a stop, and reverse slowly', () => {
  const d = DIMS.car;
  let v = 0;
  for (let i = 0; i < 600; i++) v = nextSpeed(v, 1, d, 1 / 60);
  assert.equal(v, d.maxSpeed);
  const braking = nextSpeed(v, -1, d, 1 / 60);
  assert.ok(v - braking > d.accel / 60 * 2, 'braking is harder than speeding up');
  let coast = 5;
  for (let i = 0; i < 300; i++) coast = nextSpeed(coast, 0, d, 1 / 60);
  assert.equal(coast, 0);
  let back = 0;
  for (let i = 0; i < 600; i++) back = nextSpeed(back, -1, d, 1 / 60);
  assert.equal(back, -d.maxSpeed * 0.4);
});

test('vehicles: right turns right and left turns left, going forward and backward', () => {
  const d = DIMS.car;
  // facing -z (yaw 0), right is +x
  let [x, z, yaw] = [0, 0, 0];
  for (let i = 0; i < 60; i++) [x, z, yaw] = drive(x, z, yaw, 8, steerFor(1, 8, d), d, 1 / 60);
  assert.ok(x > 1 && z < -4, `turned right: ${x.toFixed(2)}, ${z.toFixed(2)}`);
  [x, z, yaw] = [0, 0, 0];
  for (let i = 0; i < 60; i++) [x, z, yaw] = drive(x, z, yaw, 8, steerFor(-1, 8, d), d, 1 / 60);
  assert.ok(x < -1 && z < -4, `turned left: ${x.toFixed(2)}, ${z.toFixed(2)}`);
  // less lock at speed
  assert.ok(Math.abs(steerFor(1, d.maxSpeed, d)) < Math.abs(steerFor(1, 0, d)));
});

test('vehicles: each one parks somewhere clear, on its own floor, outdoors, apart from the others', () => {
  for (const v of VEHICLES) {
    const y = floorAt(v.x, v.z, heightAt(v.x, v.z) + 0.3);
    assert.equal(fits(v.kind, v.x, v.z, v.yaw, y), null, `${v.name} at ${v.x}, ${v.z}`);
  }
  for (const a of VEHICLES) for (const b of VEHICLES) {
    if (a === b) continue;
    for (const p of bumpers(a.x, a.z, a.yaw, DIMS[a.kind])) assert.ok(!circleHitsOBB(p, DIMS[a.kind].halfW, outline(b.x, b.z, b.yaw, DIMS[b.kind])), `${a.name} overlaps ${b.name}`);
  }
  // the cars and the bus keep left on McFarlane Road: eastbound on the north side, westbound on the south
  for (const v of VEHICLES.filter((q) => q.kind === 'car' || q.kind === 'bus')) {
    assert.ok(v.z > MCFARLANE.z0 && v.z < MCFARLANE.z1, `${v.name} is on McFarlane Road`);
    const east = -Math.sin(v.yaw) > 0.9, mid = (MCFARLANE.z0 + MCFARLANE.z1) / 2;
    assert.ok(east ? v.z < mid : v.z > mid, `${v.name} keeps left`);
  }
});

test('vehicles: the LvTS pickup backs out of the carport, down the driveway and onto McFarlane Road', () => {
  const p = VEHICLES.find((v) => v.kind === 'pickup')!;
  let y = floorAt(p.x, p.z, heightAt(p.x, p.z) + 0.3);
  for (let z = p.z; z <= MCFARLANE.z0 + 3; z += 0.1) {
    const ny = floorAt(p.x, z, y);
    assert.equal(fits('pickup', p.x, z, p.yaw, ny), null, `stuck at z ${z.toFixed(1)}`);
    y = ny;
  }
  assert.ok(Math.abs(y - floorAt(p.x, MCFARLANE.z0 + 3, y)) < 0.01);
});

test('vehicles: other players see you driving (poses 4 to 9), and the server passes those on', () => {
  VEHICLES.forEach((_, i) => {
    assert.equal(vehicleForPose(poseForVehicle(i)), i);
    assert.deepEqual(cleanPos([1, 2, 3, 0, poseForVehicle(i)]), [1, 2, 3, 0, poseForVehicle(i)]);
  });
  assert.equal(POSES, DRIVE_POSE + VEHICLES.length - 1);
  for (const p of [0, 1, 2, 3, DRIVE_POSE + VEHICLES.length]) assert.equal(vehicleForPose(p), -1);
});

test('vehicles: the Nasese bus is the Drive Suva bus (same body), long enough to need five bumpers, and the other vehicles still have three', () => {
  const d = DIMS.bus, local = BUS_DIMS.local;
  assert.deepEqual([d.halfL, d.halfW, d.base, d.wheelR], [local.halfL, local.halfW, local.base, local.wheelR]);
  assert.ok(d.maxSpeed <= local.maxSpeed && d.accel <= local.accel, 'a little slower than in Drive Suva: the street is short');
  assert.equal(bumpers(0, 0, 0, d).length, 5);
  assert.equal(bumpers(0, 0, 0, DIMS.car).length, 3);
  assert.equal(bumpers(0, 0, 0, DIMS.pickup).length, 3);
  // from the nose to the tail, and no gap between two circles bigger than the circles are wide, so a pole can't slip between them
  const pts = bumpers(10, 20, Math.PI / 2, d);       // facing west
  assert.ok(pts[0][0] < pts[pts.length - 1][0], 'nose first');
  for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) <= d.halfW * 1.8 + 1e-9, 'no gap');
  // the car's own three points are where they always were
  const [n, m, t] = bumpers(0, 0, 0, DIMS.car);
  assert.deepEqual([n[1], m[1], t[1]], [-(DIMS.car.halfL - DIMS.car.halfW), 0, DIMS.car.halfL - DIMS.car.halfW]);
});

test('vehicles: the Nasese bus can drive the whole of McFarlane Road, both ways, between the parked cars and the brick cars', () => {
  const b = VEHICLES.find((v) => v.kind === 'bus')!;
  // the other drivable vehicles that are parked on the road (the pickup is in its carport, off the road)
  const brick = VEHICLES.filter((v) => v.kind === 'car').map((v) => outline(v.x, v.z, v.yaw, DIMS.car));
  assert.equal(brick.length, 2);
  assert.ok(!PARKED.some((p) => (p as { kind: string }).kind === 'bus'), 'the old parked bus prop is gone: this one is it');
  for (const yaw of [Math.PI / 2, -Math.PI / 2]) {
    for (const z of [25.4, 25.7]) {
      let y = floorAt(MCFARLANE.x0 + 6, z, heightAt(MCFARLANE.x0 + 6, z) + 0.3);
      for (let x = MCFARLANE.x0 + 6; x <= MCFARLANE.x1 - 6; x += 0.5) {
        y = floorAt(x, z, y);
        assert.equal(fits('bus', x, z, yaw, y, brick), null, `the bus is stopped at x ${x}, z ${z}, facing ${yaw > 0 ? 'west' : 'east'}`);
      }
    }
  }
  // it starts at the stop by the pool, on the south side, nose to the west (and the whole road is clear along z 25.4 to 26, past the cars parked along the north kerb and the van opposite the gate)
  assert.ok(b.z > MCFARLANE.z0 && b.z < MCFARLANE.z1 && -Math.sin(b.yaw) < -0.9);
});

test('every vehicle can leave where it is parked: whichever way you steer, it is never pinned (the Zane 1 supercar was, Dec 2026)', () => {
  const world = buildStaticWorld({ mode: 'explore' });
  VEHICLES.forEach((v, i) => {
    const d = DIMS[v.kind], others = VEHICLES.filter((_, j) => j !== i).map((o) => outline(o.x, o.z, o.yaw, DIMS[o.kind]));
    const hits = (x: number, z: number, yaw: number) => bumpers(x, z, yaw, d).some(([px, pz]) => {
      const y = floorAt(x, z, heightAt(x, z) + 0.3), room = roomAtLevel(px, pz, y);
      return blocked([px, pz], d.halfW * 0.9, world, others, y + 0.25) || (!!room && !room.outside) || Math.abs(floorAt(px, pz, y) - y) > 0.6;
    });
    assert.ok(!hits(v.x, v.z, v.yaw), `${v.id} starts clear`);
    for (const side of [-1, 0, 1]) {
      // the better of forward and back: how far it gets in 4 seconds
      const far = [1, -1].map((fwd) => {
        let x = v.x, z = v.z, yaw = v.yaw, speed = 0, steer = 0, best = 0;
        for (let k = 0; k < 240; k++) {
          speed = nextSpeed(speed, fwd, d, 1 / 60);
          steer += (steerFor(side, speed, d) - steer) * (1 - Math.exp(-8 / 60));
          const [nx, nz, ny] = drive(x, z, yaw, speed, steer, d, 1 / 60);
          if (!hits(nx, nz, ny)) { x = nx; z = nz; yaw = ny; }
          else { const p = glance(x, z, yaw, nx, nz, hits); if (p) [x, z] = p; else speed *= -0.25; }
          best = Math.max(best, Math.hypot(x - v.x, z - v.z));
        }
        return best;
      });
      assert.ok(Math.max(...far) > 1.5, `${v.id} steering ${side}: got ${Math.max(...far).toFixed(1)} m`);
    }
  });
});
