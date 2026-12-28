// The Election House and its list of parties: all registered parties, all shown the same. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTIES, showLogos, showPhotos, type Party } from '../../src/game/house/parties.ts';
import { ELECTION_HOUSE as H, PANEL, PANEL_SPOTS } from '../../src/game/house/electionHouse.ts';
import { EHOUSE, heightAt, roomAt, PROPS } from '../../src/game/house/layout.ts';
import { PLAN, footprint, RAIWAI_TREES } from '../../src/game/house/raiwaiPlan.ts';
import { LOMA } from '../../src/game/house/playground.ts';
import { buildStaticWorld, moveAndSlide, blocked, PLAYER_R } from '../../src/game/house/collision.ts';

test('parties: all 11 registered ones, in alphabetical order, each with the same facts and none with extra', () => {
  assert.equal(PARTIES.length, 11);
  const key = (p: Party) => p.name.replace(/^The /, '').toLowerCase().replace(/[^a-z ]/g, '');
  assert.deepEqual(PARTIES.map(key), PARTIES.map(key).sort());
  assert.equal(new Set(PARTIES.map((p) => p.id)).size, 11);
  for (const p of PARTIES) { assert.ok(p.name && p.leader && p.role && p.registered, p.id); assert.deepEqual(Object.keys(p).filter((k) => !['id', 'name', 'short', 'role', 'leader', 'registered', 'logo', 'photo'].includes(k)), []); }
});

test('parties: logos and photos show for everyone or for no one', () => {
  const all = PARTIES.map((p) => ({ ...p, logo: 'a.webp', photo: 'b.webp' }));
  assert.ok(showLogos(all) && showPhotos(all));
  assert.ok(!showLogos([...all.slice(1), { ...all[0], logo: undefined }]) && !showPhotos([...all.slice(1), { ...all[0], photo: undefined }]));
});

test('the Election House: past the playground, on clear ground, one panel each with room between, and you can walk up to every one', () => {
  assert.ok(H.z1 < LOMA.z0, 'past the playground');
  for (const it of PLAN) { const f = footprint(it); assert.ok(f.x1 <= H.x0 || f.x0 >= H.x1 || f.z1 <= H.z0 || f.z0 >= H.z1, `${it.kind} is in it`); }
  for (const t of RAIWAI_TREES) assert.ok(t.x < H.x0 - 0.5 || t.x > H.x1 + 0.5 || t.z < H.z0 - 0.5 || t.z > H.z1 + 0.5, 'a tree in it');
  assert.equal(PANEL_SPOTS.length, PARTIES.length);
  for (let i = 0; i < 11; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(PANEL_SPOTS[i].x - PANEL_SPOTS[j].x, PANEL_SPOTS[i].z - PANEL_SPOTS[j].z) > PANEL.w / 2, 'panels overlap');
  const w = buildStaticWorld({ mode: 'explore' }), mz = (H.z0 + H.z1) / 2;
  assert.ok(PROPS.length > 0 && Math.abs(heightAt(H.x0 - 0.1, mz) - EHOUSE.y) < 0.25, 'only a small step in');
  assert.equal(roomAt(50, mz + 2)?.id, 'electionhouse');
  for (const s of PANEL_SPOTS) {
    let p: [number, number] = [38, mz + 1.4];
    const to: [number, number] = [s.x + Math.sin(s.yaw) * 1.5, s.z + Math.cos(s.yaw) * 1.5];
    const row = Math.abs(to[1] - mz) < 1 ? mz + 1.4 : to[1];
    for (const q of [[45, mz + 1.4], [45, row], [to[0], row], to]) for (let i = 0; i < 600 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.05; i++) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      p = moveAndSlide(p, ((q[0] - p[0]) / d) * Math.min(0.05, d), ((q[1] - p[1]) / d) * Math.min(0.05, d), PLAYER_R, w, [], EHOUSE.y) as [number, number];
    }
    assert.ok(Math.hypot(p[0] - to[0], p[1] - to[1]) < 0.15 && !blocked(p, PLAYER_R, w, [], EHOUSE.y), `can't reach the panel at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  }
});
