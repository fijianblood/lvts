// The treehouse's two floors (treehouse.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TREEHUT, TREEHOUSE_Y, floorAt, heightAt, roomAtLevel, SEATS } from '../../src/game/house/layout.ts';
import { TREEHOUSE, TREE_BED } from '../../src/game/house/treehouse.ts';
import { buildStaticWorld, blocked, moveAndSlide, PLAYER_R } from '../../src/game/house/collision.ts';
import { HomeState, thingIndex, TREE_THINGS, PLATES, COOK_SECS, EAT_SECS } from '../../src/game/house/homeThings.ts';

type P = [number, number];
for (const mode of ['hunt', 'explore'] as const) {
  const world = buildStaticWorld({ mode });
  /** Walk through these points on foot, a few centimetres at a time, as the game does; where you end up. */
  const walk = (from: P, feet0: number, points: P[]) => {
    let p = from, feet = feet0;
    for (const [tx, tz] of points) for (let i = 0; i < 400 && Math.hypot(tx - p[0], tz - p[1]) > 0.04; i++) {
      const d = Math.hypot(tx - p[0], tz - p[1]), k = Math.min(0.04, d) / d;
      p = moveAndSlide(p, (tx - p[0]) * k, (tz - p[1]) * k, PLAYER_R, world, [], feet) as P;
      const floor = floorAt(p[0], p[1], feet);
      assert.ok(Math.abs(floor - feet) < 0.3, `a drop of ${(feet - floor).toFixed(2)} m at ${p.map((v) => v.toFixed(2))}`);
      feet = floor;
    }
    return { p, feet };
  };
  const got = (r: { p: P }, to: P) => Math.hypot(r.p[0] - to[0], r.p[1] - to[1]) < 0.1;

  test(`treehouse (${mode}): up the ladder, up the inside stairs, to the bed and the bean bags, and back down to the garden`, () => {
    const s = walk([3, 21.2], heightAt(3, 21.2), [[3, 18.9], [2.7, 18.95], [0.2, 18.95], [0.2, 18.0]]);
    assert.ok(got(s, [0.2, 18.0]), `stopped at ${s.p}`);
    assert.equal(s.feet, TREEHUT.up);
    assert.equal(roomAtLevel(s.p[0], s.p[1], s.feet)?.id, 'treetop');
    const bed = walk(s.p, s.feet, [[0.8, 17.6]]);
    assert.ok(got(bed, [0.8, 17.6]) && Math.hypot(0.8 - (TREE_BED.x0 + TREE_BED.x1) / 2, 17.6 - (TREE_BED.z0 + TREE_BED.z1) / 2) < 2.1, 'beside the bed');
    for (const b of SEATS.filter((q) => q.y !== undefined)) {
      const r = walk(bed.p, bed.feet, [[1.9, 17.9], [b.stand[0], 17.9], b.stand]);
      assert.ok(got(r, b.stand), `can't get to ${b.id}`);
      assert.equal(blocked(b.stand, PLAYER_R, world, [], r.feet), false);
    }
    const down = walk(bed.p, bed.feet, [[0.2, 18.0], [0.2, 18.95], [3, 18.95], [3, 21.2]]);
    assert.ok(got(down, [3, 21.2]), `stopped at ${down.p}`);
  });

  test(`treehouse (${mode}): you can't fall out of it upstairs, or down the stairwell`, () => {
    const T = TREEHOUSE;
    for (const [from, to] of [[[3.4, 18], [3.4, 21]], [[3.6, 18.9], [6, 18.9]], [[0.2, 18], [-2, 18]], [[2.0, 17.8], [2.0, 15]], [[1.5, 18], [1.5, 19.2]], [[3.0, 18.9], [1.5, 18.9]]] as [P, P][]) {
      let p = from;
      for (let i = 0; i < 120; i++) p = moveAndSlide(p, (to[0] - from[0]) / 120, (to[1] - from[1]) / 120, PLAYER_R, world, [], TREEHUT.up) as P;
      assert.ok(p[0] > T.x0 && p[0] < T.x1 && p[1] > T.z0 && p[1] < T.z1, `out at ${p}`);
      assert.equal(floorAt(p[0], p[1], TREEHUT.up), TREEHUT.up, `fell at ${p}`);
    }
  });
}

test('treehouse kitchen: cook there and it is served there; the TV and the console only work upstairs', () => {
  const s = new HomeState(), here = (room: string) => ({ room, explore: true, crawl: false });
  for (const t of TREE_THINGS) assert.ok(s.available(thingIndex(t.id), here(t.room)) && !s.available(thingIndex(t.id), here('garden')), t.id);
  assert.deepEqual(s.use(thingIndex('tree-stove'), 0), { menu: 'cook' });
  s.pick('cook', 0, 0);
  assert.ok(s.cookingT(1, 'tree-stove') > 0 && s.cookingT(1) < 0, 'on the treehouse stove, not the one at home');
  assert.match(s.step(COOK_SECS)[0].say!, /treehouse table/);
  const k = PLATES.findIndex((p) => p.room === 'treehouse');
  assert.equal(s.plates[k], 0);
  s.use(thingIndex(PLATES[k].id), 20); s.step(20 + EAT_SECS);
  assert.equal(s.plates[k], null);
  s.use(thingIndex('tree-console'), 0); assert.ok(s.game);
  s.use(thingIndex('tree-tv'), 0); assert.ok(!s.game && s.treeTv === 1 && s.tv === 0, 'its own channel, apart from the lounge TV');
});

test('treehouse: the deck is one floor up, and upstairs is high enough to stand under', () => {
  assert.ok(TREEHUT.up - TREEHOUSE_Y > 2.2);
});
