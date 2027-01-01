// The avenue, its trees and the giant plots (avenue.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AVENUE, AVENUE_TREES, KIOSK, LANES, avenueSolids } from '../../src/game/house/avenue.ts';
import { PLOTS, bigPlots, buildObstacles, onPlot, plotMiddle, plotSize, toPlot, CELL, type Brick } from '../../src/game/house/buildZone.ts';
import { BIG_LAYERS, BIG_PLOT_COUNT, BIG_PLOT_FROM, BIG_SIZE, LAYERS, PLOT_COUNT, cleanBricks, isBigPlot } from '../../workers/neighbourhood/src/builds.ts';
import { blocked, buildStaticWorld } from '../../src/game/house/collision.ts';
import { ROAD_Y, WORLD_EDGE, heightAt, roomAtLevel } from '../../src/game/house/layout.ts';
import { PLAN, footprint } from '../../src/game/house/raiwaiPlan.ts';

const st = buildStaticWorld({ mode: 'explore' });
const free = (x: number, z: number, r: number, world = st) => !blocked([x, z], r, world, [], heightAt(x, z));
const plots = bigPlots(ROAD_Y);

test('the avenue is open: a bus can drive both lanes to the edge of Raiwai, and so can you in the lanes', () => {
  assert.equal(AVENUE.x1, WORLD_EDGE.x1);
  for (let x = 196; x < AVENUE.x1; x += 0.5) for (const z of [24.6, 27.2]) assert.ok(free(x, z, 1.35), `something on the road at ${x}, ${z}`);
  for (const l of LANES) for (let x = l.x0 + 1.5; x < l.x1 - 1; x++) for (let z = l.z0 + 1.5; z < l.z1 - 1; z++) assert.ok(free(x, z, 1), `something in ${l.id} at ${x}, ${z}`);
});

test('the giant plots: six, flat, level with the road, with nothing on them, apart from each other and the lanes', () => {
  assert.equal(plots.length, BIG_PLOT_COUNT);
  assert.equal(PLOT_COUNT, BIG_PLOT_FROM + BIG_PLOT_COUNT);
  for (const [k, p] of plots.entries()) {
    assert.equal(plotSize(p), BIG_SIZE);
    for (let u = 0; u <= BIG_SIZE; u += 1) for (let v = 0; v <= BIG_SIZE; v += 1) {
      const x = p.x0 + u, z = p.z0 + v;
      assert.ok(Math.abs(heightAt(x, z) - ROAD_Y) < 1e-6, `plot ${k + 1} isn't flat at ${x}, ${z}`);
      assert.ok(free(x, z, 0.5), `something on plot ${k + 1} at ${x}, ${z}`);
    }
    const box = { x0: p.x0, x1: p.x0 + BIG_SIZE, z0: p.z0, z1: p.z0 + BIG_SIZE };
    const hits = (b: { x0: number; x1: number; z0: number; z1: number }) => b.x0 < box.x1 && b.x1 > box.x0 && b.z0 < box.z1 && b.z1 > box.z0;
    for (const it of PLAN) assert.ok(!hits(footprint(it)), `a ${it.kind} on plot ${k + 1}`);
    for (const l of LANES) assert.ok(!hits(l), `${l.id} on plot ${k + 1}`);
    for (const t of AVENUE_TREES) assert.ok(!onPlot(p, t.x, t.z, 1), `a tree on plot ${k + 1}`);
    for (const [j, o] of plots.entries()) if (j !== k) assert.ok(!onPlot(o, ...plotMiddle(p), 1));
    assert.ok(free(p.sign.x, p.sign.z + 1.2, 0.4), `can't stand at plot ${k + 1}'s sign`);
  }
});

test('a brick on a giant plot is two and a half times bigger, and blocks the ground it covers', () => {
  const p = plots[0], brick: Brick = [4, 0, 6, 4, 2, 0];
  const obbs = buildObstacles(p, [brick]);
  const area = obbs.reduce((n, o) => n + o.hx * 2 * o.hz * 2, 0);
  assert.ok(Math.abs(area - 4 * 2 * 1 * 1) < 1e-6);
  const [u, v] = toPlot(p, obbs[0].cx, obbs[0].cz);
  assert.ok(Math.abs(u - 6) < 1e-6 && Math.abs(v - 6.5) < 1e-6);
  assert.equal(plotSize(PLOTS[0]), 30 * CELL);
});

test('only giant plots can go higher than the others', () => {
  const top: Brick[] = [[0, BIG_LAYERS - 1, 0, 2, 2, 0]];
  assert.equal(cleanBricks(top), null);
  assert.equal(cleanBricks(top, undefined, BIG_LAYERS)?.length, 1);
  assert.ok(BIG_LAYERS > LAYERS);
  assert.ok(!isBigPlot(BIG_PLOT_FROM - 1) && isBigPlot(BIG_PLOT_FROM) && isBigPlot(PLOT_COUNT - 1) && !isBigPlot(PLOT_COUNT));
});

test('the USP Room Finder kiosk stands in the campus, clear of everything else', () => {
  const mine = new Set(avenueSolids().map((r) => JSON.stringify(r)));
  const others = { rects: st.rects.filter((r) => !mine.has(JSON.stringify(r))), circles: st.circles };
  assert.ok(free(KIOSK.x, KIOSK.z, 0.7, others));
  assert.equal(roomAtLevel(KIOSK.x, KIOSK.z, heightAt(KIOSK.x, KIOSK.z))?.id, 'usp');
});
