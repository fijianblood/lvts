import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CinematicSky, cloudAt, lightAt, lightDir, wetAt, TALLER } from '../../src/game/house/sky.ts';
import { SKYLINE } from '../../src/game/house/skyline.ts';
import { ANGLE_DEG } from '../../src/game/suva/raiwaiTurn.ts';

/** A direction in the game as a real compass bearing. */
const bearing = (around: number) => (around + ANGLE_DEG + 90) % 360;

test('the sun comes up in the real east, is high at midday and goes down in the real west', () => {
  assert.ok(Math.abs(bearing(lightAt(6).around) - 90) < 2);
  assert.ok(Math.abs(bearing(lightAt(18.6).around) - 270) < 2);
  assert.ok(lightAt(12.5).up > 50);
  assert.ok(lightAt(6).up < 10 && lightAt(18.6).up < 10);
});

test('the light never jumps or goes under the ground, all day and night', () => {
  let was = lightDir(0);
  for (let m = 1; m <= 24 * 60; m++) {
    const now = lightDir(m / 60);
    assert.ok(now.y > 0.1, `at ${m / 60}`);
    assert.ok(Math.abs(now.length() - 1) < 1e-6);
    assert.ok(now.angleTo(was) < 0.1, `jumps at ${m / 60}`);
    was = now;
  }
});

test('the roads are wet at night and nearly dry at midday', () => {
  for (let h = 0; h < 24; h += 0.25) assert.ok(wetAt(h) >= 0 && wetAt(h) <= 1);
  assert.ok(wetAt(22) > 0.75 && wetAt(12) < 0.2);
});

test('the skyline: three bands all the way round, hills to the north and west, open sea to the south', () => {
  assert.equal(SKYLINE.length, 3);
  for (const band of SKYLINE) { assert.equal(band.length, 720); for (const v of band) assert.ok(v >= 0 && v < 300); }
  const at = (b: number) => Math.max(...SKYLINE.map((band) => band[Math.round((((b - ANGLE_DEG - 90) % 360 + 360) % 360) * 2) % 720]));
  assert.ok(at(340) > 200);
  for (let b = 150; b <= 210; b += 10) assert.ok(at(b) < 30, `sea at ${b}: ${at(b)}`);
  assert.ok((Math.max(...SKYLINE.flat()) / 100) * TALLER < 10);
});

test('the clouds never bunch up on one side of the sky, however long they drift', () => {
  const noise = (new CinematicSky().uniforms.uNoise.value.image as { data: Uint8Array }).data;
  for (let time = 0; time < 7200; time += 60) {
    const sum = Array(8).fill(0), n = Array(8).fill(0);
    for (let i = 0; i < 4000; i++) {
      const a = i * 2.39996, up = 0.1 + 0.7 * ((i * 0.6180339) % 1), flat = Math.sqrt(1 - up * up);
      const k = Math.floor((((a / (2 * Math.PI)) % 1)) * 8);
      sum[k] += cloudAt(noise, Math.cos(a) * flat, up, Math.sin(a) * flat, time); n[k]++;
    }
    const part = sum.map((v, k) => v / n[k]), all = part.reduce((x, y) => x + y) / 8;
    assert.ok(all > 0.12 && all < 0.5, `cover ${all.toFixed(2)} at ${time}s`);
    for (let k = 0; k < 4; k++) {
      const one = part.reduce((t, v, j) => t + ((j - k + 8) % 8 < 4 ? v : 0), 0) / 4, other = all * 2 - one;
      assert.ok(Math.min(one, other) > 0.08 && Math.max(one / other, other / one) < 3.2, `one side ${one.toFixed(2)}, the other ${other.toFixed(2)} at ${time}s`);
    }
  }
});
