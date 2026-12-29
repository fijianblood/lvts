// Run with: node --test tests/house/
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { ACCOUNTS, PRIZE, STARS, prizeOf, STAR_VALUES, cleanCode, cleanSave, handleAccount, isAccountPath, makeCode, memoryAccounts, type AccountCtx, type AccountView } from '../../workers/neighbourhood/src/accounts.ts';
import { WORDS } from '../../workers/neighbourhood/src/codeWords.ts';
import { cleanName } from '../../workers/neighbourhood/src/rules.ts';
import { ALL_DONE_BONUS, CHORES } from '../../src/game/house/chores.ts';
import { HARD_STARS, RIDDLE_POSTS } from '../../src/game/house/hopClimb.ts';
import { FIX_STARS } from '../../src/game/house/fixit.ts';
import { COOK_STARS } from '../../src/game/house/homeThings.ts';
import { BEST_STARS, PALS } from '../../src/game/house/pets.ts';

const store = memoryAccounts();
let now = new Date('2026-12-30T00:00:00Z');   // noon in Fiji
type R = { status: number; body: Record<string, any> };   // eslint-disable-line @typescript-eslint/no-explicit-any
const call = (method: string, path: string, body?: unknown, token?: string, more: Partial<AccountCtx> = {}) => handleAccount(method, path, body, {
  store, now, random: (n) => randomBytes(n).toString('base64url'), bytes: (n) => new Uint8Array(randomBytes(n)), hash: async (s) => createHash('sha256').update(s).digest('hex'),
  visitor: 'v1', authorization: token ? `Bearer ${token}` : null, isAdmin: false, ...more,
}) as Promise<R>;
const join = async (name = 'Zane', more: object = {}) => { const r = await call('POST', '/account', { name, grownUp: true, ...more }, undefined, { visitor: `v${Math.random()}` }); assert.equal(r.status, 201); return r.body as { code: string; token: string; account: AccountView }; };
let n = 0;
const did = (what: string, day = '2026-12-30') => ({ id: `event-${String(n++).padStart(6, '0')}`, what, day });
beforeEach(() => { now = new Date('2026-12-30T00:00:00Z'); });

test('the server and the game agree on what everything is worth', () => {
  const game: Record<string, number> = { bonus: ALL_DONE_BONUS, cook: COOK_STARS, hard: HARD_STARS, fix: FIX_STARS };
  for (const c of CHORES) game[`chore:${c.id}`] = c.stars;
  RIDDLE_POSTS.forEach((_, i) => { game[`riddle:${i}`] = 1; });
  for (const p of PALS) game[`pet:${p.id}`] = BEST_STARS;
  assert.deepEqual({ ...STAR_VALUES }, game);
});

test('codes: 256 different plain words, and typing it loosely still works', () => {
  assert.equal(WORDS.length, 256);
  assert.equal(new Set(WORDS).size, 256);
  for (const w of WORDS) assert.match(w, /^[a-z]{2,10}$/);
  for (let i = 0; i < 300; i++) { const c = makeCode((k) => new Uint8Array(randomBytes(k))); assert.equal(cleanCode(c), c); }
  assert.equal(cleanCode('  Mango, kite  TURTLE drum 417 '), 'mango-kite-turtle-drum-417');
  for (const bad of ['', 'mango', 'mango-kite-turtle-417', 'a-b-c-d-4171', 5, null]) assert.equal(cleanCode(bad), null);
});

test('sign up, then sign in on another device with the name and the code', async () => {
  const a = await join('Mahala', { stars: 12, save: { 'noqublox-pets': '{}', hack: 'x' } });
  assert.equal(a.account.stars, 12);
  assert.deepEqual(a.account.save, { 'noqublox-pets': '{}' });
  const b = await call('POST', '/account/signin', { name: 'mahala', code: a.code.toUpperCase().replaceAll('-', ' ') });
  assert.equal(b.status, 200);
  assert.equal(b.body.account.id, a.account.id);
  assert.notEqual(b.body.token, a.token);
  assert.equal((await call('POST', '/account/signin', { name: 'Zane', code: a.code })).status, 401);
  assert.equal((await call('GET', '/account', undefined, 'x'.repeat(32))).status, 401);
  // the code and tokens are never kept as they are
  assert.ok(!JSON.stringify(store.get(a.account.id)).includes(a.code));
});

test('sign-up needs a clean name and a grown-up, and two players can share a name', async () => {
  for (const name of ['', 'Z', 'Zane2015', 'admin', 'x'.repeat(17)]) assert.equal((await call('POST', '/account', { name, grownUp: true })).status, 400);
  assert.equal((await call('POST', '/account', { name: 'Zane' })).status, 400);
  const a = await join('Zane'), b = await join('Zane');
  assert.notEqual(a.account.id, b.account.id);
  assert.ok(cleanName('Zane'));
});

test('stars: the server sets the value, counts each once, and adds them up by day', async () => {
  const a = await join(), first = did('chore:laundry');
  let r = await call('POST', '/account/stars', { did: [first, first, did('bonus'), did('million'), did('__proto__'), did('constructor')] }, a.token);
  assert.deepEqual(r.body, { stars: 6, today: 6, prize: { stars: 6, today: 6, daysLeft: 183, race: 'open' } });
  r = await call('POST', '/account/stars', { did: [first] }, a.token);   // sent again after a lost answer
  assert.equal(r.body.stars, 6);
  r = await call('POST', '/account/stars', { did: [did('riddle:2'), did('riddle:2'), did('pet:kitty'), did('pet:kitty')] }, a.token);
  assert.equal(r.body.stars, 9);
  now = new Date('2026-12-31T00:00:00Z');
  r = await call('POST', '/account/stars', { did: [did('riddle:2', '2026-12-31'), did('pet:kitty', '2026-12-31')] }, a.token);
  assert.deepEqual(r.body, { stars: 10, today: 1, prize: { stars: 10, today: 1, daysLeft: 182, race: 'open' } });
  assert.deepEqual(store.days(a.account.id), [{ day: '2026-12-30', n: 9 }, { day: '2026-12-31', n: 1 }]);
});

test('stars: late ones keep their day, made-up days become today, and a day has a limit', async () => {
  const a = await join();
  now = new Date('2027-01-02T00:00:00Z');
  await call('POST', '/account/stars', { did: [did('fix', '2026-12-31'), did('fix', '2026-12-01'), did('fix', '2027-06-01'), did('fix', 'x')] }, a.token);
  assert.deepEqual(store.days(a.account.id), [{ day: '2026-12-31', n: 2 }, { day: '2027-01-02', n: 6 }]);
  for (let i = 0; i < 8; i++) await call('POST', '/account/stars', { did: Array.from({ length: STARS.batch }, () => did('chore:laundry', '2027-01-02')) }, a.token);
  const most = store.days(a.account.id).find((d) => d.day === '2027-01-02')!.n;
  assert.ok(most <= STARS.perDay && most > STARS.perDay - 3, String(most));
  assert.equal((await call('POST', '/account/stars', { did: Array.from({ length: STARS.batch + 1 }, () => did('fix')) }, a.token)).status, 400);
});

test('the star prize: at most 100 a day, only within 6 months of signing up, and never the stars you brought', async () => {
  const signed = '2026-12-30T00:00:00Z', at = (d: string) => new Date(`${d}T00:00:00Z`);
  const day = (i: number) => new Date(Date.parse('2026-12-30') + i * 86_400_000).toISOString().slice(0, 10);
  const run = (from: number, to: number, k: number) => Array.from({ length: to - from }, (_, i) => ({ day: day(from + i), n: k }));
  assert.deepEqual(prizeOf(signed, run(0, 99, 900), at(day(98))), { stars: 9900, today: 100, daysLeft: 85 });
  assert.equal(prizeOf(signed, run(0, 100, 100), at(day(99))).stars, PRIZE.goal);
  assert.equal(prizeOf(signed, run(0, 150, 100), at(day(149))).stars, PRIZE.goal);
  assert.deepEqual(prizeOf(signed, run(180, 190, 100), at(day(189))), { stars: 300, today: 0, daysLeft: 0 });   // the last 3 days in time, the rest too late
  assert.equal(prizeOf(signed, [], at(day(182))).daysLeft, 1);
  assert.ok(PRIZE.perDay * PRIZE.days > PRIZE.goal, 'the prize has to be reachable');
  const a = await join('Zane', { stars: 2000 });
  assert.deepEqual([a.account.stars, a.account.prize.stars], [2000, 0]);
});

test('one phone: the first to get there, checked by LvTS, then it is over for everyone', async () => {
  const s = memoryAccounts(), here = (m: string, p: string, b?: unknown, t?: string, isAdmin = false) => call(m, p, b, t, { store: s, isAdmin, visitor: `r${Math.random()}` });
  const make = async (name: string) => (await here('POST', '/account', { name, grownUp: true })).body as { token: string; account: AccountView };
  const a = await make('Zane'), b = await make('Mahala'), other = await make('Yash');
  const start = now.getTime();
  const at = (i: number) => { now = new Date(start + i * 86_400_000); };
  // 98 full days for both, put straight in; then they race for the last ones
  for (let i = 0; i < 99; i++) for (const x of [a, b]) s.addStars(x.account.id, new Date(start + i * 86_400_000).toISOString().slice(0, 10), 100);
  at(99);
  const day = now.toISOString().slice(0, 10), go = (t: string) => here('POST', '/account/stars', { did: Array.from({ length: 34 }, () => did('chore:laundry', day)) }, t);
  const race = async (t: string) => (await here('GET', '/account', undefined, t)).body.account.prize.race;
  assert.equal((await go(b.token)).body.prize.race, 'first');
  assert.equal((await go(a.token)).body.prize.race, 'checking');
  await go(b.token);   // more stars later don't lose a place
  assert.deepEqual(await Promise.all([a, b, other].map((x) => race(x.token))), ['checking', 'first', 'checking']);
  const pick = (id: string, state: string, admin = true) => here('POST', `/admin/accounts/${id}/prize`, { state }, undefined, admin);
  assert.equal((await pick(b.account.id, 'won', false)).status, 401);
  assert.equal((await pick(a.account.id, 'won')).status, 409);
  assert.equal((await pick(other.account.id, 'won')).status, 400);
  assert.equal((await pick(b.account.id, 'out')).status, 200);   // not real: the next one is first
  assert.deepEqual(await Promise.all([a, b, other].map((x) => race(x.token))), ['first', 'checking', 'checking']);
  assert.equal((await pick(a.account.id, 'won')).status, 200);
  assert.deepEqual(await Promise.all([a, b, other].map((x) => race(x.token))), ['won', 'over', 'over']);
  const l = (await here('GET', '/admin/accounts', undefined, undefined, true)).body.accounts;
  assert.deepEqual(l.filter((x: { first: boolean }) => x.first).map((x: { name: string }) => x.name), ['Zane']);
  await here('DELETE', '/account', undefined, a.token);   // a deleted account doesn't put the phone back
  assert.equal(await race(other.token), 'over');
});

test('saved progress: the second device to save is told what the first one saved', async () => {
  const a = await join();
  assert.deepEqual((await call('PUT', '/account/save', { v: 1, save: { 'noqublox-hop-best': '20' } }, a.token)).body, { v: 2 });
  const late = await call('PUT', '/account/save', { v: 1, save: {} }, a.token);
  assert.equal(late.status, 409);
  assert.deepEqual([late.body.v, late.body.save], [2, { 'noqublox-hop-best': '20' }]);
  assert.equal((await call('PUT', '/account/save', { v: 2, save: { 'noqublox-pets': 'x'.repeat(ACCOUNTS.saveChars + 1) } }, a.token)).status, 400);
  assert.equal(cleanSave([]), null);
});

test('limits: guessing codes and mass sign-ups are stopped, for that connection only', async () => {
  for (let i = 0; i < ACCOUNTS.wrongPerDay; i++) assert.equal((await call('POST', '/account/signin', { name: 'Zane', code: 'nope' }, undefined, { visitor: 'bad' })).status, 401);
  assert.equal((await call('POST', '/account/signin', { name: 'Zane', code: 'nope' }, undefined, { visitor: 'bad' })).status, 429);
  assert.equal((await call('POST', '/account/signin', { name: 'Zane', code: 'nope' }, undefined, { visitor: 'good' })).status, 401);
  for (let i = 0; i < ACCOUNTS.signUpsPerDay; i++) await call('POST', '/account', { name: 'Bot', grownUp: true }, undefined, { visitor: 'bots' });
  assert.equal((await call('POST', '/account', { name: 'Bot', grownUp: true }, undefined, { visitor: 'bots' })).status, 429);
});

test('a new code, signing out, and deleting an account', async () => {
  const a = await join('Aisha');
  const c = await call('POST', '/account/code', {}, a.token);
  assert.equal((await call('GET', '/account', undefined, a.token)).status, 401);
  assert.equal((await call('POST', '/account/signin', { name: 'Aisha', code: a.code })).status, 401);
  const back = await call('POST', '/account/signin', { name: 'Aisha', code: c.body.code });
  await call('POST', '/account/signout', {}, back.body.token);
  assert.equal((await call('GET', '/account', undefined, back.body.token)).status, 401);
  assert.equal((await call('DELETE', '/account', undefined, c.body.token)).status, 200);
  assert.equal(store.get(a.account.id), undefined);
  assert.equal((await call('POST', '/account/signin', { name: 'Aisha', code: c.body.code })).status, 401);
});

test('admin: only with the key; lists accounts, gives a new code, never shows secrets', async () => {
  const a = await join('Kahaani');
  for (const p of ['/admin/accounts', `/admin/accounts/${a.account.id}/days`]) assert.equal((await call('GET', p, undefined, a.token)).status, 401);
  assert.equal((await call('DELETE', `/admin/accounts/${a.account.id}`, undefined, a.token)).status, 401);
  const l = await call('GET', '/admin/accounts', undefined, undefined, { isAdmin: true });
  assert.ok(l.body.accounts.some((x: { id: string }) => x.id === a.account.id));
  assert.ok(!/hash|save/i.test(JSON.stringify(l.body)));
  const c = await call('POST', `/admin/accounts/${a.account.id}/code`, undefined, undefined, { isAdmin: true });
  assert.equal((await call('POST', '/account/signin', { name: 'Kahaani', code: c.body.code })).status, 200);
  assert.ok(isAccountPath('/account') && isAccountPath('/admin/accounts/x') && !isAccountPath('/admin/pending') && !isAccountPath('/accounting'));
});
