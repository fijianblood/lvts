// Election season: the countdown (election.ts), the polling place (pollingPlace.ts) and the Noqublox Vote
// (workers/neighbourhood/src/vote.ts, registry.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BALLOTS, POLLS_CLOSE, REAL_ELECTION, VOTERS_PER_VISITOR, VOTE_OVER, cleanPicks, cleanVoter, electionDays, electionText, votingSeason } from '../../src/game/house/election.ts';
import { HALL, HALL_Y, VOTE_SPOT } from '../../src/game/house/pollingPlace.ts';
import { buildStaticWorld, blocked, moveAndSlide } from '../../src/game/house/collision.ts';
import { floorAt, heightAt, MCFARLANE } from '../../src/game/house/layout.ts';
import { YARD_SIGNS } from '../../src/game/house/raiwaiPlan.ts';
import { VEHICLES } from '../../src/game/house/vehicles.ts';
import { handle, memoryStore, type Ctx } from '../../workers/neighbourhood/src/registry.ts';

test('election: the days to 3 February 2027, one less at each midnight in Fiji', () => {
  assert.equal(electionDays(new Date('2026-12-27T00:30:00Z')), 38);
  assert.equal(electionDays(new Date('2026-12-27T11:59:00Z')), 38, 'still the 27th in Fiji');
  assert.equal(electionDays(new Date('2026-12-27T12:00:00Z')), 37, 'midnight in Fiji');
  assert.equal(electionDays(new Date('2027-02-02T11:59:00Z')), 1);
  assert.equal(electionDays(new Date('2027-02-02T12:00:00Z')), 0, 'Election Day starts');
  assert.equal(electionDays(new Date('2027-02-03T11:59:00Z')), 0);
  assert.equal(electionDays(new Date('2027-02-03T12:00:00Z')), null, 'and then it is over');
  assert.equal(new Date('2027-02-03T00:00:00Z').getUTCDay(), 3, 'a Wednesday');
  assert.deepEqual([38, 1, 0].map(electionText), ['38 days to Election Day', '1 day to Election Day', 'Election Day is today!']);
  const fiji = (t: number) => new Date(t + 12 * 3600_000).toISOString().slice(0, 16);
  assert.equal(fiji(POLLS_CLOSE), '2027-02-03T18:00');
  assert.equal(fiji(REAL_ELECTION.postalCloses), '2027-01-13T17:00', "the Fijian Elections Office's leaflet");
  assert.ok(votingSeason(new Date(VOTE_OVER - 1)) && !votingSeason(new Date(VOTE_OVER)));
});

test('election: the polling place is walked into from the road, holds you, and is clear of cars', () => {
  const world = buildStaticWorld({ mode: 'explore' });
  let p: [number, number] = [24.5, MCFARLANE.z0 + 1];
  for (let i = 0; i < 40; i++) p = moveAndSlide(p, 0, -0.15, 0.3, world, [], floorAt(p[0], p[1], heightAt(p[0], p[1])));
  assert.ok(Math.hypot(p[0] - VOTE_SPOT.x, p[1] - VOTE_SPOT.z) < VOTE_SPOT.reach, `walked in to ${p}`);
  assert.equal(heightAt(...p), HALL_Y);
  assert.ok(Math.abs(heightAt(25, HALL.z1 + 0.1) - HALL_Y) < 0.25, 'only a small step at the front');
  // the back and side walls hold (the ground behind is higher)
  for (const [dx, dz] of [[0, -0.2], [0.2, 0], [-0.2, 0]]) {
    let q: [number, number] = [VOTE_SPOT.x, VOTE_SPOT.z];
    for (let i = 0; i < 80; i++) q = moveAndSlide(q, dx, dz, 0.3, world, [], HALL_Y);
    assert.ok(q[0] > HALL.x0 && q[0] < HALL.x1 && q[1] > HALL.z0, `held at ${q}`);
  }
  for (const v of VEHICLES) assert.ok(v.x < HALL.x0 - 2 || v.x > HALL.x1 + 2 || v.z < HALL.z0 - 2 || v.z > HALL.z1 + 2, `${v.id} isn't parked in it`);
});

test('election: a countdown sign on the lawns along McFarlane Road, off the road and not in a wall', () => {
  const world = buildStaticWorld({ mode: 'explore' });
  assert.ok(YARD_SIGNS.length >= 10);
  for (const s of YARD_SIGNS) {
    assert.ok(s.z < MCFARLANE.z0 - 0.5 || s.z > MCFARLANE.z1, `off the road at ${s.x}, ${s.z}`);
    for (const dx of [-0.8, 0.8]) assert.ok(!blocked([s.x + dx, s.z], 0.05, world, [], heightAt(s.x, s.z)), `clear at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  }
});

const ADMIN = 'a-long-test-admin-key-0123456789';
const store = () => memoryStore();
const ctx = (s: ReturnType<typeof memoryStore>, now: number, visitor = 'v1', auth: string | null = null): Ctx => ({
  store: s, now: new Date(now), random: () => 'x', hash: async (t: string) => createHash('sha256').update(t).digest('hex'), visitor, adminToken: ADMIN, authorization: auth,
});
const id = (n: number) => `device-${String(n).padStart(12, '0')}`;
const NOW = Date.UTC(2026, 11, 28);

test('vote: one vote each, the count kept back until the polls close, then shown to everyone', async () => {
  const s = store();
  assert.deepEqual((await handle('GET', '/vote', null, ctx(s, NOW))).body, { open: true, voters: 0 });
  assert.deepEqual((await handle('POST', '/vote', { voter: id(1), picks: [2, 0] }, ctx(s, NOW))).body, { open: true, voters: 1 }, 'no counts while it is open');
  assert.equal((await handle('POST', '/vote', { voter: id(1), picks: [1, 1] }, ctx(s, NOW))).status, 409, 'not twice');
  assert.equal((await handle('POST', '/vote', { voter: id(2), picks: [2, 1] }, ctx(s, NOW, 'v2'))).status, 200);
  assert.equal((await handle('GET', '/admin/vote', null, ctx(s, NOW))).status, 401);
  assert.deepEqual((await handle('GET', '/admin/vote', null, ctx(s, NOW, 'v1', `Bearer ${ADMIN}`))).body, { voters: 2, counts: [[0, 0, 2, 0], [1, 1]] });
  assert.equal((await handle('POST', '/vote', { voter: id(3), picks: [0, 0] }, ctx(s, POLLS_CLOSE - 1))).status, 200, 'the last minute');
  assert.equal((await handle('POST', '/vote', { voter: id(4), picks: [0, 0] }, ctx(s, POLLS_CLOSE))).status, 410, 'closed at 6 pm');
  assert.deepEqual((await handle('GET', '/vote', null, ctx(s, POLLS_CLOSE))).body, { open: false, voters: 3, counts: [[1, 0, 2, 0], [2, 1]] });
});

test('vote: a family can all vote from one house, but not a robot; bad ballots are turned away', async () => {
  const s = store();
  for (let i = 0; i < VOTERS_PER_VISITOR; i++) assert.equal((await handle('POST', '/vote', { voter: id(i), picks: [0, 0] }, ctx(s, NOW))).status, 200);
  assert.equal((await handle('POST', '/vote', { voter: id(99), picks: [0, 0] }, ctx(s, NOW))).status, 429);
  assert.equal((await handle('POST', '/vote', { voter: id(99), picks: [0, 0] }, ctx(s, NOW, 'next-door'))).status, 200);
  for (const picks of [[0], [0, 2], [4, 0], [0.5, 0], [-1, 0], ['0', 0], null, [0, 0, 0]]) assert.equal(cleanPicks(picks), null, JSON.stringify(picks));
  for (const v of ['short', 'has spaces in it here', 7, null, 'x'.repeat(65)]) assert.equal(cleanVoter(v), null);
  assert.equal((await handle('POST', '/vote', { voter: id(98), picks: [0, 9] }, ctx(s, NOW, 'v3'))).status, 400);
});

test('vote: about the game only, nothing about parties, candidates or the real referendum', () => {
  const words = JSON.stringify(BALLOTS).toLowerCase();
  for (const w of ['party', 'candidate', 'constitution', 'parliament', 'minister', 'government', 'referendum']) assert.ok(!words.includes(w), w);
});
