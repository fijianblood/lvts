// Your Noqublox account on this device: signing up and in, and keeping your stars and progress the same everywhere.
//
// The game goes on saving to this device just as it does without an account (localStorage). This file copies those
// saved things to your account (workers/neighbourhood/src/accounts.ts) and back:
// - Stars: each time you earn some, what you did goes in a queue here; the queue is sent to the server, which does
//   the counting. Offline, the queue waits.
// - Everything else (clothes, pets, best times…): sent when it changes. If two devices changed things, they're merged.
// - Signing in puts what was on the device to one side, and signing out brings it back, so brothers and sisters can
//   share a phone without mixing up their stars.

import { PRIZE, SAVE_KEYS, STARS, STAR_VALUES, cleanSave, type AccountView, type PrizeView, type Save, type SaveKey } from '../../../workers/neighbourhood/src/accounts.ts';
import { fijiDay } from '../../../workers/neighbourhood/src/riddles.ts';
import { API } from './neighbourhood.ts';
import { STAR_ITEMS } from './starShop.ts';

export const STARS_KEY = 'house-hunt-stars-v1';
const ME = 'noqublox-account', QUEUE = 'noqublox-account-queue', GUEST = 'noqublox-account-guest';

/** Who's signed in on this device. `base`: the progress the server had when we last spoke. `expired`: the server signed us out. */
export interface Me { id: string; name: string; token: string; code?: string; stars: number; v: number; base: Save; prize?: PrizeView; expired?: boolean }
interface Did { id: string; what: string; day: string }

const read = <T>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };

export const me = (): Me | null => { const m = read<Me>(ME); return m && typeof m.token === 'string' && typeof m.id === 'string' ? { ...m, base: cleanSave(m.base) ?? {} } : null; };
const queue = (): Did[] => { const q = read<Did[]>(QUEUE); return Array.isArray(q) ? q.filter((d) => d && Object.hasOwn(STAR_VALUES, d.what)) : []; };
const worth = (q: Did[]) => q.reduce((t, d) => t + STAR_VALUES[d.what], 0);
/** Stars earned here that the server hasn't counted yet. */
export const waiting = () => worth(queue());

/** How far you are towards the prize, with the stars still waiting to be counted. Null if you're not signed in (or it isn't known yet). */
export function prizeNow(): PrizeView | null {
  const m = me(), p = m?.prize;
  if (!m || m.expired || !p) return null;
  const more = p.daysLeft > 0 ? Math.min(waiting(), Math.max(0, PRIZE.perDay - p.today)) : 0;
  return { ...p, stars: Math.min(PRIZE.goal, p.stars + more), today: p.today + more };
}

export const deviceStars = (): number => { const n = Number(read<{ stars?: number }>(STARS_KEY)?.stars); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
const setDeviceStars = (n: number) => write(STARS_KEY, n > 0 ? { stars: n } : null);

/** What this device has saved now. */
export function deviceSave(): Save {
  const out: Save = {};
  for (const k of SAVE_KEYS) { try { const v = localStorage.getItem(k); if (v !== null) out[k] = v; } catch { /* storage unavailable */ } }
  return out;
}
function putOnDevice(s: Save) {
  for (const k of SAVE_KEYS) { try { if (s[k] === undefined) localStorage.removeItem(k); else localStorage.setItem(k, s[k]!); } catch { /* storage unavailable */ } }
}

// ── Merging two devices' progress ──────────────────────────────────────────
const json = (s: string | undefined): Record<string, unknown> | null => { try { const v: unknown = JSON.parse(s ?? 'null'); return v && typeof v === 'object' ? v as Record<string, unknown> : null; } catch { return null; } };
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const union = (a: unknown, b: unknown) => [...new Set([...list(a), ...list(b)])];

/** Two versions of one saved thing, for the things that only ever grow: nothing you've bought, solved or befriended is lost. */
const GROW: Partial<Record<SaveKey, (a: string, b: string, mineIsNew: boolean) => string>> = {
  // everything either device bought; what it cost is worked out again
  'noqublox-wardrobe': (mine, theirs, mineIsNew) => {
    const m = json(mine), t = json(theirs);
    if (!m || !t) return m ? mine : theirs;
    const owned = union(m.owned, t.owned);
    return JSON.stringify({ spent: STAR_ITEMS.filter((i) => owned.includes(i.id)).reduce((n, i) => n + i.price, 0), owned, worn: list(mineIsNew ? m.worn : t.worn) });
  },
  'noqublox-pets': (mine, theirs) => {
    const m = json(mine), t = json(theirs);
    if (!m || !t) return m ? mine : theirs;
    const points: Record<string, number> = {};
    for (const p of [m.points, t.points]) for (const [id, n] of Object.entries((p ?? {}) as Record<string, number>)) points[id] = Math.max(points[id] ?? 0, Number(n) || 0);
    return JSON.stringify({ points, pals: union(m.pals, t.pals) });
  },
  'noqublox-riddles-today': (mine, theirs) => {
    const m = json(mine), t = json(theirs);
    if (!m || !t) return m ? mine : theirs;
    if (m.day !== t.day) return String(m.day) > String(t.day) ? mine : theirs;
    const a = list(m.tries), b = list(t.tries);
    return JSON.stringify({ day: m.day, done: union(m.done, t.done), tries: Array.from({ length: Math.max(a.length, b.length) }, (_, i) => Math.max(Number(a[i]) || 0, Number(b[i]) || 0)) });
  },
  'noqublox-hop-best': fastest,
  'lvts_househunt_best_v1': fastest,
};
function fastest(a: string, b: string) { const x = Number(a), y = Number(b); return !(x > 0) ? b : !(y > 0) ? a : x <= y ? a : b; }

/** This device's progress and the server's, made one. `base` is what both started from: a thing only one side changed keeps the change. */
export function merge(mine: Save, theirs: Save, base: Save): Save {
  const out: Save = {};
  for (const k of SAVE_KEYS) {
    const m = mine[k], t = theirs[k], changed = m !== base[k];
    const grow = GROW[k];
    const v = m === t ? m : grow && m !== undefined && t !== undefined ? grow(m, t, changed) : grow ? m ?? t : changed ? m : t;
    if (v !== undefined) out[k] = v;
  }
  return out;
}
const same = (a: Save, b: Save) => SAVE_KEYS.every((k) => a[k] === b[k]);

// ── Talking to the server ──────────────────────────────────────────────────
interface Answer { status: number; data: Record<string, unknown> }
async function ask(method: string, path: string, body?: unknown, token?: string, last = false): Promise<Answer> {
  if (!API) return { status: 0, data: { error: 'Accounts are not switched on yet.' } };
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12_000);
  try {
    const res = await fetch(API + path, {
      method, signal: stop.signal, keepalive: last,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) as Record<string, unknown> };
  } catch { return { status: 0, data: { error: "Can't reach Noqublox. Check your internet and try again." } }; } finally { clearTimeout(t); }
}
const why = (r: Answer) => (typeof r.data.error === 'string' ? r.data.error : 'Something went wrong. Try again.');

/** You earned stars (the game calls this each time): remember what for, until the server has counted it. */
export function earned(what: string) {
  if (!me() || !Object.hasOwn(STAR_VALUES, what)) return;
  const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  write(QUEUE, [...queue(), { id, what, day: fijiDay(new Date()) }]);
}

export type Synced = 'ok' | 'offline' | 'expired' | 'none';
let busy: Promise<Synced> | null = null;
/** Send what's new: the stars waiting, then the progress if it changed. `last`: the page is closing. */
export function sync(last = false): Promise<Synced> {
  return busy ??= doSync(last).finally(() => { busy = null; });
}
async function doSync(last: boolean): Promise<Synced> {
  let m = me();
  if (!m) return 'none';
  if (m.expired) return 'expired';
  const token = m.token;
  /** Keep a change to who's signed in, unless they've signed out while we waited. */
  const keep = (change: Partial<Me>) => { const now = me(); if (now?.token !== token) return false; write(ME, m = { ...now, ...change }); return true; };
  const failed = (r: Answer): Synced => { if (r.status !== 401) return 'offline'; keep({ expired: true }); return 'expired'; };

  for (let q = queue(); q.length; q = queue()) {
    const batch = q.slice(0, STARS.batch), r = await ask('POST', '/account/stars', { did: batch }, token, last);
    if (r.status !== 200) return failed(r);
    if (!keep({ stars: Number(r.data.stars) || 0, prize: r.data.prize as PrizeView | undefined })) return 'none';
    const sent = new Set(batch.map((d) => d.id));
    write(QUEUE, queue().filter((d) => !sent.has(d.id)));
  }
  for (let go = 0; go < 3; go++) {
    // never send less than the server already has: a second device's news may not be in this game yet
    const next = merge(deviceSave(), m.base, m.base);
    if (same(next, m.base)) return 'ok';
    const r = await ask('PUT', '/account/save', { v: m.v, save: next }, token, last);
    if (r.status === 200) return keep({ v: Number(r.data.v), base: next }) ? 'ok' : 'none';
    if (r.status !== 409) return failed(r);
    const theirs = cleanSave(r.data.save) ?? {}, mine = merge(deviceSave(), theirs, m.base);
    if (!keep({ v: Number(r.data.v), base: theirs })) return 'none';
    putOnDevice(mine);
  }
  return 'offline';
}

/** Before the game starts: bring this device up to date with the account. */
export async function refresh(): Promise<Synced> {
  const m = me();
  if (!m) return 'none';
  const first = await sync();
  if (first !== 'ok') return first;
  const r = await ask('GET', '/account', undefined, m.token);
  const now = me();
  if (now?.token !== m.token) return 'none';
  if (r.status === 401) { write(ME, { ...now, expired: true }); return 'expired'; }
  if (r.status !== 200) return 'offline';
  settle(r.data.account as AccountView, now.token, now.code);
  return 'ok';
}

/** The account's stars and progress, onto this device. */
function settle(a: AccountView, token: string, code?: string) {
  const save = cleanSave(a.save) ?? {};
  write(ME, { id: a.id, name: a.name, token, code, stars: a.stars, prize: a.prize, v: a.v, base: save } satisfies Me);
  putOnDevice(save);
  setDeviceStars(a.stars + waiting());
}

/** Make an account. `bring`: put the stars and progress already on this device in it. */
export async function signUp(name: string, grownUp: boolean, bring: boolean): Promise<{ ok: true; code: string } | { ok: false; why: string }> {
  const save = deviceSave(), stars = deviceStars();
  const r = await ask('POST', '/account', { name, grownUp, ...(bring ? { stars, save } : {}) });
  if (r.status !== 201) return { ok: false, why: why(r) };
  write(GUEST, bring ? null : { stars, save });
  write(QUEUE, null);
  const code = String(r.data.code);
  settle(r.data.account as AccountView, String(r.data.token), code);
  return { ok: true, code };
}

export async function signIn(name: string, code: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const was = me();
  const r = await ask('POST', '/account/signin', { name, code });
  if (r.status !== 200) return { ok: false, why: why(r) };
  const a = r.data.account as AccountView, token = String(r.data.token);
  if (was?.id === a.id) {
    // signing in again (this device had been signed out): what it did meanwhile still counts
    const mine = merge(deviceSave(), cleanSave(a.save) ?? {}, was.base);
    settle(a, token, code);
    putOnDevice(mine);
    return { ok: true };
  }
  // someone else, on a device the server had signed out: don't throw away stars that were never sent
  if (was && waiting()) return { ok: false, why: `This device still has ${was.name}'s newest ${waiting()} ⭐. Sign in as ${was.name} first, or sign out.` };
  if (!was) write(GUEST, { stars: deviceStars(), save: deviceSave() });
  write(QUEUE, null);
  settle(a, token, code);
  return { ok: true };
}

/** This device goes back to how it was before you signed in. */
function leave() {
  const g = read<{ stars: number; save: Save }>(GUEST);
  for (const k of [ME, QUEUE, GUEST]) write(k, null);
  putOnDevice(cleanSave(g?.save) ?? {});
  setDeviceStars(Number(g?.stars) || 0);
}
/** Sign out. If the newest stars can't be sent first, it says so and stays signed in, unless `anyway`. */
export async function signOut(anyway = false): Promise<{ ok: boolean; why?: string }> {
  const m = me();
  if (!m) return { ok: true };
  const s = await sync();
  if (s !== 'ok' && !anyway) return { ok: false, why: `Your newest progress isn't saved yet${waiting() ? ` (${waiting()} ⭐)` : ''}. ${s === 'expired' ? 'Sign in again to save it.' : 'Connect to the internet and try again.'}` };
  void ask('POST', '/account/signout', {}, m.token, true);
  leave();
  return { ok: true };
}
export async function newCode(): Promise<{ ok: true; code: string } | { ok: false; why: string }> {
  const m = me();
  if (!m) return { ok: false, why: 'Please sign in again.' };
  await sync();
  const r = await ask('POST', '/account/code', {}, m.token), now = me();
  if (r.status !== 200 || !now) return { ok: false, why: why(r) };
  write(ME, { ...now, token: String(r.data.token), code: String(r.data.code) });
  return { ok: true, code: String(r.data.code) };
}
export async function deleteAccount(): Promise<{ ok: boolean; why?: string }> {
  const m = me();
  if (!m) return { ok: true };
  const r = await ask('DELETE', '/account', undefined, m.token);
  if (r.status !== 200) return { ok: false, why: why(r) };
  leave();
  return { ok: true };
}
