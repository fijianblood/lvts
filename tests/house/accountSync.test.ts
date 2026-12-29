// The game's side of accounts (src/game/house/account.ts), against the real server logic, with two pretend devices.
// Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { handleAccount, memoryAccounts } from '../../workers/neighbourhood/src/accounts.ts';

(globalThis as Record<string, unknown>).__NEIGHBOURHOOD_API__ = 'http://test';
let disk = new Map<string, string>(), online = true;
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, String(v)); }, removeItem: (k: string) => { disk.delete(k); },
};
const store = memoryAccounts();
globalThis.fetch = (async (url: string, o: RequestInit) => {
  if (!online) throw new TypeError('offline');
  const r = await handleAccount(o.method!, new URL(url).pathname, o.body ? JSON.parse(o.body as string) : null, {
    store, now: new Date(), random: (n) => randomBytes(n).toString('base64url'), bytes: (n) => new Uint8Array(randomBytes(n)), hash: async (s) => createHash('sha256').update(s).digest('hex'),
    visitor: 'v', authorization: (o.headers as Record<string, string>).Authorization ?? null, isAdmin: false,
  });
  return new Response(JSON.stringify(r.body), { status: r.status });
}) as typeof fetch;

const g = await import('../../src/game/house/account.ts');
const { loadProgress, saveProgress } = await import('../../src/game/house/chores.ts');
const { loadWardrobe, saveWardrobe, buy } = await import('../../src/game/house/starShop.ts');
const { loadPets, savePets, befriend } = await import('../../src/game/house/pets.ts');
/** As the game does it: more stars on the device, and what for. */
const earn = (what: string, n: number) => { saveProgress({ stars: loadProgress().stars + n }); g.earned(what); };
const device = () => { const d = new Map<string, string>(); return () => { disk = d; }; };

test('stars and progress follow the account to another device, and back', async () => {
  const phone = device(), laptop = device();
  phone();
  saveProgress({ stars: 10 });
  saveWardrobe(buy(loadWardrobe(), 'sunhat', 10)!);
  const up = await g.signUp('Zane', true, true);
  assert.ok(up.ok);
  earn('chore:laundry', 3);
  assert.equal(await g.sync(), 'ok');
  assert.equal(g.waiting(), 0);

  laptop();
  saveProgress({ stars: 4 });   // someone's play on the laptop before
  assert.deepEqual(await g.signIn('zane', up.ok ? up.code : ''), { ok: true });
  assert.equal(loadProgress().stars, 13);
  assert.deepEqual(loadWardrobe().owned, ['sunhat']);
  earn('fix', 2);
  savePets(befriend(loadPets(), 'kitty', 5).memory);
  await g.sync();

  phone();
  assert.equal(await g.refresh(), 'ok');
  assert.equal(loadProgress().stars, 15);
  assert.equal(loadPets().points.kitty, 5);

  laptop();
  assert.equal((await g.signOut()).ok, true);
  assert.equal(g.me(), null);
  assert.equal(loadProgress().stars, 4);   // the laptop's own stars are back, and Zane's are gone from it
  assert.deepEqual(loadWardrobe().owned, []);
});

test('two devices playing at once: nothing bought, befriended or earned is lost', async () => {
  const a = device(), b = device();
  a();
  saveProgress({ stars: 20 });
  const up = await g.signUp('Mahala', true, true);
  b();
  await g.signIn('Mahala', up.ok ? up.code : '');
  saveWardrobe(buy(loadWardrobe(), 'shades', 20)!);
  savePets(befriend(loadPets(), 'bingo', 9).memory);
  earn('hard', 3);
  a();
  saveWardrobe(buy(loadWardrobe(), 'backpack', 20)!);
  savePets(befriend(loadPets(), 'bingo', 4).memory);
  earn('bonus', 3);
  await g.sync();
  b(); assert.equal(await g.sync(), 'ok');
  a(); await g.refresh();
  assert.equal(loadProgress().stars, 26);
  assert.deepEqual([...loadWardrobe().owned].sort(), ['backpack', 'shades']);
  assert.equal(loadWardrobe().spent, 9);
  assert.equal(loadPets().points.bingo, 9);
  // a game still running with older pets can't undo the newer ones
  savePets({ points: { bingo: 4 }, pals: [] });
  await g.sync(); await g.refresh();
  assert.equal(loadPets().points.bingo, 9);
});

test('offline: stars wait, signing out warns first, and they arrive later', async () => {
  device()();
  const up = await g.signUp('Yash', true, false);
  assert.ok(up.ok);
  online = false;
  earn('chore:dishes', 2);
  assert.deepEqual([g.prizeNow()!.stars, g.prizeNow()!.today], [2, 2]);   // the bar moves before the server has counted them
  assert.equal(await g.sync(), 'offline');
  assert.equal(await g.refresh(), 'offline');
  assert.equal(loadProgress().stars, 2);
  assert.equal((await g.signOut()).ok, false);
  assert.ok(g.me());
  online = true;
  assert.equal(await g.refresh(), 'ok');
  assert.equal(g.me()!.stars, 2);
  assert.equal(g.prizeNow()!.stars, 2);
  assert.equal(loadProgress().stars, 2);
});

test('a new code signs the other device out; signing in there again keeps what it earned', async () => {
  const a = device(), b = device();
  a(); const up = await g.signUp('Maanvi', true, false);
  b(); await g.signIn('Maanvi', up.ok ? up.code : '');
  a(); const c = await g.newCode();
  assert.ok(c.ok);
  assert.equal(await g.sync(), 'ok');
  b(); earn('fix', 2);
  assert.equal(await g.sync(), 'expired');
  assert.equal(g.waiting(), 2);
  const other = await g.signUp.call(null, 'Q', true, false);
  assert.equal(other.ok, false);
  assert.deepEqual(await g.signIn('Maanvi', c.ok ? c.code : ''), { ok: true });
  assert.equal(await g.sync(), 'ok');
  assert.equal(g.me()!.stars, 2);
});

test('without an account nothing is queued or sent', async () => {
  device()();
  g.earned('fix');
  assert.equal(g.waiting(), 0);
  assert.equal(g.prizeNow(), null);
  assert.equal(await g.sync(), 'none');
  assert.equal(disk.size, 0);
});
