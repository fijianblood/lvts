// The Riddle Hunt's daily riddles: Loma's riddle brain (workers/loma/src/riddles.ts), the
// checks and the day's set (workers/neighbourhood/src/riddles.ts), the server's store and
// routes (registry.ts) and the game's side (hopClimb.ts). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIDDLE_DAY, addDays, bankForDay, cleanRiddle, cleanRiddles, fijiDay, forCheck, keepChecked, nextMakeTime, postRiddle, riddleKey, riddlesForDay, type DayRiddle } from '../../workers/neighbourhood/src/riddles.ts';
import { RIDDLE_BANK } from '../../workers/neighbourhood/src/riddleBank.ts';
import { handle, makeRiddleDay, memoryStore, type Ctx, type MakeRiddles } from '../../workers/neighbourhood/src/registry.ts';
import { readProgress } from '../../src/game/house/hopClimb.ts';

const R = (q: string, a = 'Right one', b = 'Wrong one', c = 'Other one', answer: 0 | 1 | 2 = 0): DayRiddle => ({ q, options: [a, b, c], answer });
/** `n` different riddles, as the brain would send them. */
const made = (n: number, tag = 'x') => Array.from({ length: n }, (_, i) => R(`I am riddle number ${tag} ${i} for today. What am I?`));

test('the day in Fiji, whatever the time zone (UTC+12)', () => {
  assert.equal(fijiDay(new Date('2026-12-15T11:59:00Z')), '2026-12-15');
  assert.equal(fijiDay(new Date('2026-12-15T12:00:00Z')), '2026-12-16', 'midnight in Suva');
  assert.equal(addDays('2026-12-31'), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  // tomorrow's riddles are written at 6 pm in Fiji (06:00 UTC), always after now
  assert.equal(new Date(nextMakeTime(Date.parse('2026-12-16T05:00:00Z'))).toISOString(), '2026-12-16T06:00:00.000Z');
  assert.equal(new Date(nextMakeTime(Date.parse('2026-12-16T06:00:00Z'))).toISOString(), '2026-12-17T06:00:00.000Z');
});

test('every built-in riddle passes the same checks as the brain\'s', () => {
  for (const r of RIDDLE_BANK) assert.deepEqual(cleanRiddle(r), r, r.q);
  assert.equal(cleanRiddles(RIDDLE_BANK, [], 999).length, RIDDLE_BANK.length, 'no repeats in the bank');
});

test('riddles: only plain, friendly three-choice riddles with one right answer get through', () => {
  const good = R('What has a neck but no head?', 'A bottle', 'A snake', 'A chair');
  assert.deepEqual(cleanRiddle({ ...good, q: '  What has a   neck but no head?  ' }), good, 'tidied');
  const bad: unknown[] = [
    null, 'riddle', { ...good, q: 'Too short?' }, { ...good, q: 'What has a neck but no head' }, { ...good, q: `${'very '.repeat(40)}long?` },
    { ...good, options: ['A bottle', 'A snake'] }, { ...good, options: ['A bottle', 'a bottle!', 'A chair'] }, { ...good, options: ['A bottle', '', 'A chair'] },
    { ...good, answer: 3 }, { ...good, answer: '0' }, { ...good, options: ['A bottle', 'A snake', 'x'.repeat(41)] },
    { ...good, q: 'What is at www.example.com today?' }, { ...good, q: 'Who has the number 833 1088 to call?' }, { ...good, q: 'What makes you say shit?' },
    { ...good, options: ['A bottle 🍾', 'A snake', 'A chair'] }, { ...good, q: 'What has a <b>neck</b>?' },
  ];
  for (const b of bad) assert.equal(cleanRiddle(b), null, JSON.stringify(b));
  // no repeats, nothing already used, and no more than asked for
  const list = cleanRiddles([good, { ...good, q: 'what has a NECK, but no head?' }, R('What gets wetter the more it dries?', 'A towel', 'Rain', 'A fish'), 7], [riddleKey('What gets wetter the more it dries')]);
  assert.deepEqual(list, [good]);
  assert.equal(cleanRiddles(made(40)).length, RIDDLE_DAY.perDay);
});

test('the blind check: a riddle is kept only if the checker picked the right answer itself and passed it', () => {
  const w = { q: 'What has keys but opens no doors?', right: 'A piano', wrong1: 'A car', wrong2: 'A jail' };
  const asked = [0, 1, 2, 3, 4].map((i) => forCheck(w, i));
  assert.deepEqual(asked.map((r) => r.answer), [0, 1, 2, 0, 1], 'the right answer moves around');
  for (const r of asked) assert.equal(r.options[r.answer], 'A piano');
  const kept = keepChecked(asked, [
    { n: 0, pick: 0, oneRight: true, suitable: true },    // kept
    { n: 1, pick: 0, oneRight: true, suitable: true },    // picked the wrong one: the riddle isn't clear
    { n: 2, pick: 2, oneRight: false, suitable: true },   // two answers could be right
    { n: 3, pick: 0, oneRight: true, suitable: false },   // not for children
    // 4: not checked at all
    { n: 0, pick: 1, oneRight: true, suitable: true },    // a second answer for 0 doesn't count
  ]);
  assert.deepEqual(kept, [asked[0]]);
  assert.deepEqual(keepChecked(asked, 'nope'), []);
});

test('a day\'s set: the same for everyone, new riddles first, the built-in ones change every day', () => {
  const a = bankForDay(RIDDLE_BANK, '2026-12-16'), b = bankForDay(RIDDLE_BANK, '2026-12-17');
  assert.equal(a.length, RIDDLE_DAY.perDay);
  assert.deepEqual(a, bankForDay(RIDDLE_BANK, '2026-12-16'), 'the same day, the same riddles');
  assert.equal(a.filter((r) => b.includes(r)).length, 0, 'the next day shares none');
  const fresh = made(10);
  const day = riddlesForDay('2026-12-16', [...fresh, RIDDLE_BANK[0]], RIDDLE_BANK);
  assert.deepEqual(day.slice(0, 10), fresh);
  assert.equal(new Set(day.map((r) => riddleKey(r.q))).size, day.length, 'no riddle twice');
  // post 1 starts with riddle 1 and moves on six at a time
  assert.equal(postRiddle(day, 0, 0), day[0]);
  assert.equal(postRiddle(day, 2, 1), day[8]);
  assert.ok(postRiddle(day, 5, 99), 'never runs out');
});

test('today\'s progress on a device: kept for the day, fresh the next', () => {
  const saved = JSON.stringify({ day: '2026-12-16', done: [0, 3, 3, 9], tries: [1, 2, 'x', 0, 0, 5] });
  assert.deepEqual(readProgress(saved, '2026-12-16', 6), { day: '2026-12-16', done: [0, 3], tries: [1, 2, 0, 0, 0, 5] });
  assert.deepEqual(readProgress(saved, '2026-12-17', 6), { day: '2026-12-17', done: [], tries: [0, 0, 0, 0, 0, 0] });
  assert.deepEqual(readProgress('{bad', '2026-12-16', 6).done, []);
});

test('the server writes a day once, keeps only good new riddles, and tries a limited number of times', async () => {
  const store = memoryStore(), now = new Date('2026-12-16T06:00:00Z');
  let calls = 0, avoided: string[] = [];
  const brain = (list: unknown): MakeRiddles => async (_d, _n, avoid) => { calls++; avoided = avoid; return { ok: true, riddles: list }; };
  // too few good ones: not kept
  assert.equal(await makeRiddleDay(store, brain(made(5)), '2026-12-17', now), false);
  // a built-in riddle and a repeat are dropped; the rest kept
  assert.equal(await makeRiddleDay(store, brain([RIDDLE_BANK[3], ...made(20, 'a'), made(1, 'a')[0]]), '2026-12-17', now), true);
  assert.equal(store.getRiddleDay('2026-12-17')!.riddles.length, 20);
  assert.ok(avoided.includes(RIDDLE_BANK[0].q), 'the brain is told not to repeat the built-in ones');
  // already made: the brain isn't asked again
  const before = calls;
  assert.equal(await makeRiddleDay(store, brain(made(30, 'b')), '2026-12-17', now), true);
  assert.equal(calls, before);
  // the next day: yesterday's riddles can't come back
  assert.equal(await makeRiddleDay(store, brain([...made(20, 'a'), ...made(12, 'c')]), '2026-12-18', now), true);
  assert.equal(store.getRiddleDay('2026-12-18')!.riddles.length, 12);
  assert.ok(avoided.includes(made(1, 'a')[0].q));
  // a brain that's down or busy: nothing stored, and only so many tries a day
  const down: MakeRiddles = async () => { calls++; return { ok: false, why: 'busy' }; };
  for (let i = 0; i < RIDDLE_DAY.maxTries; i++) assert.equal(await makeRiddleDay(store, down, '2026-12-19', now), false);
  const c = calls;
  assert.equal(await makeRiddleDay(store, down, '2026-12-19', now), false);
  assert.equal(calls, c, 'no more calls to Claude that day');
  assert.equal(await makeRiddleDay(store, brain(made(20, 'd')), '2026-12-19', now, true), true, 'LvTS can still ask');
  const throws: MakeRiddles = async () => { throw new Error('boom'); };
  assert.equal(await makeRiddleDay(store, throws, '2026-12-20', now), false);
});

const ADMIN = 'admin-key-admin-key-1234';
const ctx = (store = memoryStore(), extra: Partial<Ctx> = {}): Ctx => ({
  store, now: new Date('2026-12-16T01:00:00Z'), random: () => 'r', hash: async (s) => `h:${s}`, visitor: 'v1', adminToken: ADMIN, authorization: null, ...extra,
});

test('GET /riddles/today: today\'s set in Fiji, or none yet (and the brain is asked)', async () => {
  const store = memoryStore();
  const wanted: string[] = [];
  let r = await handle('GET', '/riddles/today', null, ctx(store, { wantRiddles: (d) => wanted.push(d) }));
  assert.deepEqual(r, { status: 200, body: { day: '2026-12-16', riddles: [] } });
  assert.deepEqual(wanted, ['2026-12-16']);
  store.putRiddleDay({ day: '2026-12-16', riddles: made(12), madeAt: 'x' });
  r = await handle('GET', '/riddles/today', null, ctx(store, { wantRiddles: (d) => wanted.push(d) }));
  assert.equal((r.body as { riddles: unknown[] }).riddles.length, 12);
  assert.equal(wanted.length, 1);
});

test('admin: see today\'s and tomorrow\'s riddles, take one out, write a day again', async () => {
  const store = memoryStore();
  store.putRiddleDay({ day: '2026-12-16', riddles: made(12), madeAt: 'x' });
  store.putRiddleDay({ day: '2026-12-17', riddles: made(12, 't'), madeAt: 'x' });
  const auth = { authorization: `Bearer ${ADMIN}` };
  assert.equal((await handle('GET', '/admin/riddles', null, ctx(store))).status, 401, 'admin key needed');
  const list = await handle('GET', '/admin/riddles', null, ctx(store, auth));
  assert.deepEqual((list.body as { days: { day: string }[] }).days.map((d) => d.day), ['2026-12-17', '2026-12-16']);
  const gone = store.getRiddleDay('2026-12-17')!.riddles[3];
  assert.deepEqual((await handle('DELETE', '/admin/riddles/2026-12-17/3', null, ctx(store, auth))).body, { removed: 3, left: 11 });
  assert.ok(!store.getRiddleDay('2026-12-17')!.riddles.includes(gone));
  assert.equal((await handle('DELETE', '/admin/riddles/2026-12-17/99', null, ctx(store, auth))).status, 404);
  // writing a day again: only today or tomorrow, and only with the brain switched on
  assert.equal((await handle('POST', '/admin/riddles/2026-12-17/make', null, ctx(store, auth))).status, 503);
  const remake = async (day: string) => { store.putRiddleDay({ day, riddles: made(15, 'n'), madeAt: 'y' }); return true; };
  assert.equal((await handle('POST', '/admin/riddles/2026-12-14/make', null, ctx(store, { ...auth, remakeRiddles: remake }))).status, 400);
  const res = await handle('POST', '/admin/riddles/2026-12-17/make', null, ctx(store, { ...auth, remakeRiddles: remake }));
  assert.equal(res.status, 200);
  assert.equal(store.getRiddleDay('2026-12-17')!.riddles.length, 15);
});
