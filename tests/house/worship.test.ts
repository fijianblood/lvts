// Praying in Raiwai (worship.ts, qibla.ts): the Qibla's bearing and how the game turns it, the masjid's mihrab, minbar
// and rows, the salah's order, the church's pews, and the poses going to the shared world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KAABA, QIBLA_BEARING, QIBLA_YAW, initialBearing, qiblaFrom, bearingOfYaw, yawOfBearing, turnToQibla, compassPoint, facing, rightOf, qiblaCorners, MATS } from '../../src/game/house/qibla.ts';
import { TEMPLE, MASJID, MASJID_HALL, MIHRAB, MINBAR, QURAN_SHELF, PRAYER_MATS, heightAt, roomAtLevel, ROAD_Y, MASJID_YARD, DOORS, type HingedDoor } from '../../src/game/house/layout.ts';
import { SALAH, SALAH_SECS, salahAt, WORSHIP_POSES, WORSHIP_FIRST, worshipPoseNumber, worshipPoseOf, PEWS, CHURCH_PEWS, LINE_UP } from '../../src/game/house/worship.ts';
import { buildStaticWorld, blocked, churchSolids, doorOBB, moveAndSlide, PLAYER_R } from '../../src/game/house/collision.ts';
import { PLAN } from '../../src/game/house/raiwaiPlan.ts';
import { frame, latLonOf } from '../../src/game/suva/raiwaiPlace.ts';
import { cleanPos, WORSHIP_FIRST as SERVER_FIRST, WORSHIP_COUNT, POSES } from '../../workers/neighbourhood/src/world.ts';

const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1];

test('great-circle bearings: the plain cases', () => {
  assert.ok(near(initialBearing(0, 0, 10, 0), 0, 1e-9), 'due north');
  assert.ok(near(initialBearing(10, 0, 0, 0), 180, 1e-9), 'due south');
  assert.ok(near(initialBearing(0, 0, 0, 10), 90, 1e-9), 'due east along the equator');
  assert.ok(near(initialBearing(0, 10, 0, 0), 270, 1e-9), 'due west along the equator');
});

test('the Qibla from Suva is 281.9°, west-north-west (published Qibla finders give 281.9° for Suva)', () => {
  assert.deepEqual(KAABA, { lat: 21.4225, lon: 39.8262 });
  assert.ok(near(QIBLA_BEARING, 281.9, 0.1), `${QIBLA_BEARING}`);
  assert.equal(compassPoint(QIBLA_BEARING), 'WNW');
  // Suva's city middle (as the finders take it, 18.1416° S 178.4419° E) gives the same to a tenth of a degree
  assert.ok(near(qiblaFrom(-18.1416, 178.4419), QIBLA_BEARING, 0.05));
  // and the masjid's own spot on the real map is the same to well under a hundredth of a degree
  const index = JSON.parse(readFileSync(new URL('../../public/osm/suva/index.json', import.meta.url), 'utf8'));
  const [lat, lon] = latLonOf(frame(index.origin), MASJID.x + 2.5, MASJID.z + 1.4);
  assert.ok(near(qiblaFrom(lat, lon), QIBLA_BEARING, 0.01));
});

test('the game is turned from real north: its west is really north-north-west, and the Qibla yaw faces 281.9°', () => {
  assert.ok(near(bearingOfYaw(Math.PI / 2), 337.02, 0.01), 'the game west (-x) is 337° on a real compass');
  assert.ok(near(bearingOfYaw(0), 67.02, 0.01), 'the game north (-z) is 67°');
  assert.ok(near(bearingOfYaw(QIBLA_YAW), QIBLA_BEARING, 1e-9));
  for (const b of [0, 45, 90, 181.5, 281.9, 359]) assert.ok(near(bearingOfYaw(yawOfBearing(b)), b, 1e-9) || near(bearingOfYaw(yawOfBearing(b)), b - 360, 1e-9));
  // turning: facing 270° you turn right (clockwise) 11.9°; facing 300° you turn left 18.1°
  assert.ok(near(turnToQibla(yawOfBearing(270)), QIBLA_BEARING - 270, 1e-9));
  assert.ok(near(turnToQibla(yawOfBearing(300)), QIBLA_BEARING - 300, 1e-9));
  assert.ok(turnToQibla(yawOfBearing(100)) * turnToQibla(yawOfBearing(100)) <= 180 * 180, 'never more than half a turn');
  // and turning right is a smaller yaw (yaw grows to the left), as the engine turns you with A and D
  assert.ok(near(turnToQibla(yawOfBearing(270) - (5 * Math.PI) / 180), QIBLA_BEARING - 275, 1e-9));
});

test('the mihrab is square to the Qibla across the hall corner that faces it, and inside the hall', () => {
  const q = facing(QIBLA_YAW), ab = [MIHRAB.b[0] - MIHRAB.a[0], MIHRAB.b[1] - MIHRAB.a[1]];
  assert.ok(near(dot(ab, q), 0, 1e-9), 'the panel is square to the Qibla');
  assert.ok(dot(ab, rightOf(QIBLA_YAW)) > 0, 'a is on the left, b on the right');
  for (const p of [MIHRAB.a, MIHRAB.b]) assert.ok(p[0] > MASJID_HALL.x0 && p[0] < MASJID_HALL.x1 && p[1] > MASJID_HALL.z0 && p[1] < MASJID_HALL.z1);
  // the corner it fills is the one furthest toward the Qibla
  const corners = [[MASJID_HALL.x0, MASJID_HALL.z0], [MASJID_HALL.x1, MASJID_HALL.z0], [MASJID_HALL.x0, MASJID_HALL.z1], [MASJID_HALL.x1, MASJID_HALL.z1]];
  const best = corners.reduce((a, c) => (dot(c, q) > dot(a, q) ? c : a));
  assert.deepEqual(MIHRAB.fill[0], best);
  assert.equal(MIHRAB.yaw, QIBLA_YAW);
});

test('the prayer places: in rows square to the Qibla, inside the hall, not overlapping, clear of the doorway, minbar and shelf', () => {
  assert.ok(PRAYER_MATS.length >= 20, `${PRAYER_MATS.length} places`);
  assert.equal(PRAYER_MATS.filter((m) => m.row === -1).length, 1, "one imam's place, in front");
  const q = facing(QIBLA_YAW), r = rightOf(QIBLA_YAW);
  const imam = PRAYER_MATS.find((m) => m.row === -1)!;
  for (const m of PRAYER_MATS) {
    assert.equal(m.yaw, QIBLA_YAW);
    for (const p of qiblaCorners([m.cx, m.cz], m.w, m.l)) {
      assert.ok(p[0] > MASJID_HALL.x0 && p[0] < MASJID_HALL.x1 && p[1] > MASJID_HALL.z0 && p[1] < MASJID_HALL.z1, 'inside the hall');
      assert.ok(dot([p[0] - MIHRAB.mid[0], p[1] - MIHRAB.mid[1]], q) < 0, 'behind the mihrab');
      assert.ok(!(p[0] > QURAN_SHELF.x0 && p[0] < QURAN_SHELF.x1 && p[1] > QURAN_SHELF.z0 && p[1] < QURAN_SHELF.z1), 'clear of the shelf');
      assert.ok(!(p[0] < MASJID.x + 0.6 && p[1] < MASJID.z - 0.9), 'clear of the doorway');
    }
    // the imam stands in front of everyone
    if (m.row >= 0) assert.ok(dot([m.cx - imam.cx, m.cz - imam.cz], q) < -MATS.l, 'rows are behind the imam');
    // everyone in a row stands level with the rest of it (square to the Qibla)
    const row0 = PRAYER_MATS.find((o) => o.row === m.row)!;
    assert.ok(near(dot([m.cx - row0.cx, m.cz - row0.cz], q), 0, 1e-6));
  }
  for (let i = 0; i < PRAYER_MATS.length; i++) for (let j = i + 1; j < PRAYER_MATS.length; j++) {
    const a = PRAYER_MATS[i], b = PRAYER_MATS[j], d = [a.cx - b.cx, a.cz - b.cz];
    assert.ok(Math.abs(dot(d, q)) >= MATS.l - 1e-6 || Math.abs(dot(d, r)) >= MATS.w - 1e-6, `places ${i} and ${j} overlap`);
  }
  // the minbar is on the imam's right, as is usual, and nobody's place is on it
  assert.ok(dot([MINBAR.c[0] - imam.cx, MINBAR.c[1] - imam.cz], r) > 0, "the minbar is on the imam's right");
  for (const m of PRAYER_MATS) {
    const d = [m.cx - MINBAR.c[0], m.cz - MINBAR.c[1]];
    assert.ok(Math.abs(dot(d, q)) >= (MATS.l + MINBAR.l) / 2 || Math.abs(dot(d, r)) >= (MATS.w + MINBAR.w) / 2);
  }
});

test('you can stand on every prayer place: on the hall floor, nothing in the way', () => {
  const world = buildStaticWorld({ mode: 'explore' });
  const floor = ROAD_Y + MASJID_YARD.lift;
  for (const m of PRAYER_MATS) {
    assert.ok(near(heightAt(m.x, m.z), floor, 1e-6), 'on the hall floor');
    assert.equal(roomAtLevel(m.x, m.z, floor)?.id, 'masjidhall');
    assert.ok(!blocked([m.x, m.z], PLAYER_R, world, [], floor), `place at ${m.x.toFixed(2)}, ${m.z.toFixed(2)} is blocked`);
  }
});

test('the salah: two rakʿahs in their order, from the takbir to the salam, then a duʿā', () => {
  const poses = SALAH.map((s) => s.pose);
  assert.equal(poses[0], 'takbir');
  assert.equal(poses.filter((p) => p === 'ruku').length, 2, 'one bow each rakʿah');
  assert.equal(poses.filter((p) => p === 'sujood').length, 4, 'two prostrations each rakʿah');
  assert.deepEqual(poses.slice(-3), ['salamR', 'salamL', 'dua']);
  // each rakʿah: stand, bow, stand up, prostrate, sit, prostrate
  const rakah = ['qiyam', 'ruku', 'itidal', 'sujood', 'jalsa', 'sujood'];
  assert.deepEqual(poses.slice(1, 7), rakah);
  assert.deepEqual(poses.slice(7, 13), rakah);
  assert.equal(poses[13], 'jalsa', 'the tashahhud sitting before the salam');
  assert.ok(SALAH.slice(0, 7).every((s) => s.rakah === 1) && SALAH.slice(7).every((s) => s.rakah === 2));
  assert.ok(SALAH_SECS > 40 && SALAH_SECS < 90, `${SALAH_SECS} s`);
  // where it is: the first step at the start, the second after the first's time, done at the end
  assert.deepEqual(salahAt(0), { i: 0, k: 0, done: false });
  assert.equal(salahAt(SALAH[0].secs + 0.01).i, 1);
  assert.equal(salahAt(SALAH_SECS + 0.01).done, true);
  assert.ok(LINE_UP.within > 0 && LINE_UP.within <= 5, 'lined up means within a few degrees');
});

test('the praying poses go to the shared world and back, and the server keeps them', () => {
  assert.equal(SERVER_FIRST, WORSHIP_FIRST);
  assert.equal(WORSHIP_COUNT, WORSHIP_POSES.length);
  assert.ok(WORSHIP_FIRST > POSES, 'apart from the seats and the vehicles');
  for (const p of WORSHIP_POSES) {
    const n = worshipPoseNumber(p);
    assert.equal(worshipPoseOf(n), p);
    assert.deepEqual(cleanPos([204, 0.6, 41, 2.5, n]), [204, 0.6, 41, 2.5, n]);
  }
  assert.equal(worshipPoseOf(WORSHIP_FIRST - 1), null);
  assert.equal(worshipPoseOf(WORSHIP_FIRST + WORSHIP_POSES.length), null);
  assert.deepEqual(cleanPos([204, 0.6, 41, 2.5, WORSHIP_FIRST + WORSHIP_COUNT]), [204, 0.6, 41, 2.5], 'past the last: standing');
  assert.deepEqual(cleanPos([204, 0.6, 41, 2.5, 17]), [204, 0.6, 41, 2.5], 'between the vehicles and praying: standing');
});

test("the church's pews: three places to a pew, facing the altar, on the seats; getting up leaves you free to walk", () => {
  const it = PLAN.find((p) => p.kind === 'church')!;
  const rows = Math.floor((CHURCH_PEWS.z1 - CHURCH_PEWS.z0) / CHURCH_PEWS.step + 1e-6) + 1;
  assert.equal(PEWS.length, rows * 2 * 3);
  const solids = churchSolids(it);
  const pews = solids.filter((s) => near(s.x1 - s.x0, 5.2, 1e-6));
  const world = buildStaticWorld({ mode: 'explore' });
  for (const pw of PEWS) {
    // the altar is at the far end from the entrance: the church faces the road, so you face away from it (-z)
    assert.ok(near(pw.yaw, 0, 1e-9));
    assert.ok(pews.some((s) => pw.x > s.x0 && pw.x < s.x1 && pw.z > s.z0 && pw.z < s.z1), 'sitting on a pew');
    assert.ok(!blocked(pw.stand, PLAYER_R, world, [], heightAt(pw.stand[0], pw.stand[1])), 'room to stand in front of it');
  }
  // the pew's back is behind you (toward the entrance, +z), not between you and the altar
  for (const s of pews) assert.ok(near(s.z1 - s.z0, 0.65, 1e-9));
  const pw = PEWS[0], pew = pews.find((s) => pw.x > s.x0 && pw.x < s.x1 && pw.z > s.z0 && pw.z < s.z1)!;
  assert.ok(pew.z1 - pw.z > pw.z - pew.z0, 'more of the pew behind the seat than in front of it');
});

test("the temple's shrine: Brahma and his lamps aren't walked through, and there's room to stand before the offerings", () => {
  const world = buildStaticWorld({ mode: 'explore' });
  const floor = heightAt(TEMPLE.x, TEMPLE.z - 5.6);
  assert.equal(roomAtLevel(TEMPLE.x, TEMPLE.z - 5.6, floor)?.id, 'templehall');
  assert.ok(blocked([TEMPLE.x, TEMPLE.z - 5.6], PLAYER_R, world, [], floor), 'the statue is solid');
  assert.ok(blocked([TEMPLE.x + 1.9, TEMPLE.z - 4.9], PLAYER_R, world, [], floor), 'a lamp stand is solid');
  assert.ok(!blocked([TEMPLE.x, TEMPLE.z - 3.9], PLAYER_R, world, [], floor), 'room to stand in front');
  for (const sx of [-3, 3]) assert.ok(!blocked([TEMPLE.x + sx, TEMPLE.z - 5.6], PLAYER_R, world, [], floor), 'the hall is open either side');
});

test('masjid: the prayer hall has a door that keeps you out when shut, and pushes open away from you from either side', () => {
  const door = DOORS.find((d) => d.id === 'masjid-door')! as HingedDoor;
  assert.ok(door.bothWays, 'it opens away from you');
  const world = buildStaticWorld({ mode: 'explore' }), y = ROAD_Y + MASJID_YARD.lift, x = MASJID.x - 0.95;
  const walk = (from: number, dz: number, open: number, swing: number) => {
    let p: [number, number] = [x, from];
    for (let i = 0; i < 60; i++) p = moveAndSlide(p, 0, dz, 0.28, world, [doorOBB({ ...door, swing }, open)], y);
    return p[1];
  };
  const out = MASJID.z - 3.6, inside = MASJID.z - 1.3, line = MASJID.z - 2.5, S = Math.abs(door.swing);
  assert.ok(walk(out, 0.05, 0, door.swing) < line && walk(inside, -0.05, 0, door.swing) > line, 'shut: no way through');
  assert.ok(walk(out, 0.05, 1, -S) > line + 1, 'pushed in from the veranda');
  assert.ok(walk(inside, -0.05, 1, S) < line - 0.8, 'pushed out from the hall');
});
