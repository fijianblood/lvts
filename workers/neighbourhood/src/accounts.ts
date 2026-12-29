// Noqublox accounts: sign up once, and your stars and progress follow you to any device.
//
// Made for children, so it asks for as little as it can: a player name (a first name or nickname) and nothing
// else. No email, age, full name or phone number. The server makes a secret code (four words and a number); the
// name and the code together sign you in. Only a hash of the code is kept, so a lost code can't be looked up,
// only swapped for a new one (by LvTS, on the admin page).
//
// Stars: the game says WHAT was done ("chore:dishes"), and the server decides what it's worth, counts each thing
// once, and adds it up per Fiji day. Any prize rule (a daily limit, a time window) can be worked out from the days.
// It can't prove a child really did the chore: a changed copy of the game could still claim it. So STARS.perDay
// limits the damage, and LvTS should look at the days before paying a prize.
//
// Plain logic over a small storage interface, so it runs in the Durable Object (SQLite) or in a test (in memory).

import { cleanName } from './rules.ts';
import { addDays, fijiDay } from './riddles.ts';
import { WORDS } from './codeWords.ts';

/** What each thing you can do is worth. A test checks these against the game's own numbers. */
export const STAR_VALUES: Readonly<Record<string, number>> = {
  'chore:dishes': 2, 'chore:laundry': 3, 'chore:sweep': 2, 'chore:mop': 2, 'chore:dust': 2, 'chore:windows': 2,
  'chore:babysit': 2, 'chore:rubbish': 1, 'chore:plants': 2, 'chore:cat': 1, 'chore:shoes': 1, 'chore:beds': 2,
  'chore:toys': 1, 'chore:table': 1, 'chore:bathroom': 2, 'chore:leaves': 2, 'chore:carwash': 2, 'chore:garden': 2,
  bonus: 3, cook: 1, hard: 3, fix: 2,
  'riddle:0': 1, 'riddle:1': 1, 'riddle:2': 1, 'riddle:3': 1, 'riddle:4': 1, 'riddle:5': 1,
  'pet:loma': 2, 'pet:bingo': 2, 'pet:snowy': 2, 'pet:kitty': 2,
};

export const STARS = {
  /** The most one account can add in a Fiji day: over 2 hours of chores without a break for the fastest player, over 4 for most. */
  perDay: 1000,
  /** The most stars a device's earlier play can bring into a new account. Kept apart from the ones the server counted. */
  carry: 2000,
  /** How many days late stars earned offline can arrive. */
  lateDays: 7,
  /** Stars sent in one go. */
  batch: 50,
} as const;

/** The star prize (owner, 29 Dec 2026): one phone, for the first player to reach this many stars within 6 months of signing up. */
export const PRIZE = {
  goal: 10_000,
  what: 'a phone',
  /** The most stars a day that count towards it, so it's a little play on many days and not long days of it. (The rest still count as stars.) */
  perDay: 100,
  /** How long you have from the day you sign up: 6 months. */
  days: 183,
} as const;
/**
 * Everyone who has reached the goal is written down with the moment the server counted their last star, so there's no
 * doubt who was first. LvTS then checks the first one: 'won' (the prize is theirs, and it's over) or 'out' (the stars
 * weren't real, so the next one is first).
 */
export type RacerState = 'waiting' | 'won' | 'out';
export interface Racer { account: string; at: string; state: RacerState }
/** What a player sees of the race: nobody's there yet; you're first (being checked); you won; someone else is first; it's been won. */
export type Race = 'open' | 'first' | 'won' | 'checking' | 'over';
/** Who's first, of the ones still in it. `racers` in the order they got there. */
export const leader = (racers: Racer[]) => racers.find((r) => r.state === 'won') ?? racers.find((r) => r.state === 'waiting');
export function raceFor(account: string, racers: Racer[]): Race {
  const l = leader(racers);
  return !l ? 'open' : l.account === account ? (l.state === 'won' ? 'won' : 'first') : l.state === 'won' ? 'over' : 'checking';
}
export interface PrizeView { stars: number; today: number; daysLeft: number; race?: Race }
/** How far someone is towards the prize: only stars the server counted, at most PRIZE.perDay a day, in their 6 months. */
export function prizeOf(createdAt: string, days: StarDay[], now: Date): PrizeView {
  const first = fijiDay(new Date(createdAt)), end = addDays(first, PRIZE.days), today = fijiDay(now);
  const n = (d: StarDay) => Math.min(PRIZE.perDay, d.n), mine = days.filter((d) => d.day >= first && d.day < end);
  return {
    stars: Math.min(PRIZE.goal, mine.reduce((t, d) => t + n(d), 0)), today: mine.filter((d) => d.day === today).reduce((t, d) => t + n(d), 0),
    daysLeft: Math.max(0, Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000)),
  };
}

export const ACCOUNTS = {
  /** New accounts a day from one internet connection (a school shares one). */
  signUpsPerDay: 40,
  /** Wrong codes a day from one internet connection. */
  wrongPerDay: 100,
  /** Devices signed in at once; the longest unused one is signed out. */
  devices: 10,
  /** All accounts. */
  max: 20_000,
  /** Saved progress: characters in all. */
  saveChars: 16_000,
} as const;

/** The saved things an account keeps, by the name the game stores them under on the device. Stars aren't here: the server counts those. (Nor builds: they can be big, and approved ones are on the plots for everyone.) */
export const SAVE_KEYS = [
  'noqublox-wardrobe', 'noqublox-pets', 'noqublox-outfits', 'noqublox-riddles-today', 'noqublox-hop-best',
  'neighbourhood-me-v1', 'lvts_househunt_best_v1', 'lvts_househunt_character_v1', 'noqublox-bus-paint',
] as const;
export type SaveKey = (typeof SAVE_KEYS)[number];
export type Save = Partial<Record<SaveKey, string>>;

export interface AccountRow { id: string; name: string; codeHash: string; createdAt: string; seenAt: string; carried: number; save: string; ver: number }
export interface StarDay { day: string; n: number }

export interface AccountStore {
  add(a: AccountRow): void;
  get(id: string): AccountRow | undefined;
  byCode(codeHash: string): AccountRow | undefined;
  /** Everyone, newest first, with the stars the server has counted. */
  list(limit: number): (AccountRow & { earned: number })[];
  count(): number;
  remove(id: string): boolean;
  setCode(id: string, codeHash: string): void;
  setSave(id: string, save: string, ver: number): void;
  seen(id: string, at: string): void;
  addSession(tokenHash: string, account: string, at: string, keep: number): void;
  session(tokenHash: string): string | undefined;
  dropSession(tokenHash: string): void;
  dropSessions(account: string): void;
  days(account: string): StarDay[];
  /** Has this been counted? If not, remember it (under `day`) and answer true. */
  once(account: string, key: string, day: string): boolean;
  addStars(account: string, day: string, n: number): void;
  /** They've reached the goal (only the first time is kept). */
  reached(account: string, at: string): void;
  /** Everyone who has, first to last. */
  racers(): Racer[];
  setRacer(account: string, state: RacerState): void;
  /** Forget what was counted before `day`, except things that count once ever (keys starting "pet:"). */
  forget(account: string, day: string): void;
  tries(key: string, day: string): number;
  bump(key: string, day: string): number;
}

export interface AccountCtx {
  store: AccountStore;
  now: Date;
  random: (bytes: number) => string;
  /** `n` random bytes, for the code. */
  bytes: (n: number) => Uint8Array;
  hash: (s: string) => Promise<string>;
  visitor: string;
  authorization: string | null;
  isAdmin: boolean;
}

export interface AccountResult { status: number; body: unknown }
const ok = (body: unknown, status = 200): AccountResult => ({ status, body });
const err = (status: number, error: string, more: object = {}): AccountResult => ({ status, body: { error, ...more } });

/** A new secret code, like "mango-kite-turtle-drum-417": 4 words out of 256 and 100 to 899, about 41 bits. */
export function makeCode(bytes: (n: number) => Uint8Array): string {
  const w = bytes(4);
  let n = 0;
  do { const [a, b] = bytes(2); n = ((a << 8) | b) & 1023; } while (n >= 800);   // no lean towards some numbers
  return `${[...w].map((i) => WORDS[i]).join('-')}-${100 + n}`;
}
/** What was typed, tidied: capitals, spaces and commas don't matter. Null if it can't be a code. */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 100) return null;
  const c = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return /^[a-z]+(-[a-z]+){3}-\d{3}$/.test(c) ? c : null;
}

/** Only the known things, as text, and not too much of it. Null if it's not a save. */
export function cleanSave(raw: unknown): Save | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Save = {};
  let size = 0;
  for (const k of SAVE_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string') return null;
    size += v.length;
    out[k] = v;
  }
  return size <= ACCOUNTS.saveChars ? out : null;
}

const readSave = (s: string): Save => { try { return cleanSave(JSON.parse(s)) ?? {}; } catch { return {}; } };
const sum = (d: StarDay[]) => d.reduce((t, x) => t + x.n, 0);
const sameName = (a: string, b: string) => a.toLocaleLowerCase('en') === b.toLocaleLowerCase('en');

/** What a signed-in player's own device gets. */
export interface AccountView { id: string; name: string; createdAt: string; stars: number; today: number; prize: PrizeView; save: Save; v: number }
function view(c: AccountCtx, a: AccountRow): AccountView {
  const days = c.store.days(a.id), today = fijiDay(c.now);
  return { id: a.id, name: a.name, createdAt: a.createdAt, stars: a.carried + sum(days), today: days.find((d) => d.day === today)?.n ?? 0, prize: { ...prizeOf(a.createdAt, days, c.now), race: raceFor(a.id, c.store.racers()) }, save: readSave(a.save), v: a.ver };
}

async function newSession(c: AccountCtx, account: string): Promise<string> {
  const token = c.random(24);
  c.store.addSession(await c.hash(`session|${token}`), account, c.now.toISOString(), ACCOUNTS.devices);
  return token;
}
const codeHash = (c: AccountCtx, code: string) => c.hash(`noqublox-code|${code}`);
/** A code nobody has yet. */
async function freshCode(c: AccountCtx): Promise<{ code: string; hash: string }> {
  for (;;) { const code = makeCode(c.bytes), hash = await codeHash(c, code); if (!c.store.byCode(hash)) return { code, hash }; }
}

/** Is this path one of ours? */
export const isAccountPath = (path: string) => /^\/(admin\/)?accounts?(\/|$)/.test(path);

// POST   /account            { name, grownUp: true, stars?, save? } -> { code, token, account }
// POST   /account/signin     { name, code } -> { token, account }
// GET    /account            (Authorization: Bearer token, like everything below) -> { account }
// POST   /account/stars      { did: [{ id, what, day }] } -> { stars, today, prize }
// PUT    /account/save       { v, save } -> { v }, or 409 { v, save } when another device saved first
// POST   /account/code       a new code; every other device is signed out -> { code, token }
// POST   /account/signout    DELETE /account
// GET    /admin/accounts     GET /admin/accounts/:id/days   POST /admin/accounts/:id/code   POST /admin/accounts/:id/prize { state }   DELETE /admin/accounts/:id
export async function handleAccount(method: string, path: string, body: unknown, c: AccountCtx): Promise<AccountResult> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const today = fijiDay(c.now);

  if (path.startsWith('/admin/')) {
    if (!c.isAdmin) return err(401, 'Admin key needed.');
    const [, , id, what] = path.split('/').filter(Boolean);
    if (!id) {
      if (method !== 'GET') return err(404, 'Not found.');
      const racers = c.store.racers(), first = leader(racers)?.account;
      return ok({ total: c.store.count(), accounts: c.store.list(500).map((a) => ({ id: a.id, name: a.name, createdAt: a.createdAt, seenAt: a.seenAt, earned: a.earned, carried: a.carried, prize: prizeOf(a.createdAt, c.store.days(a.id), c.now), racer: racers.find((r) => r.account === a.id), first: a.id === first })) });
    }
    const a = c.store.get(id);
    if (!a) return err(404, 'Not found.');
    if (method === 'GET' && what === 'days') return ok({ days: c.store.days(id) });
    if (method === 'POST' && what === 'code') {
      const f = await freshCode(c);
      c.store.setCode(id, f.hash);
      c.store.dropSessions(id);
      return ok({ code: f.code });
    }
    // the star prize: the first one is checked, and the phone is theirs, or they're out of it
    if (method === 'POST' && what === 'prize') {
      const racers = c.store.racers(), r = racers.find((x) => x.account === id);
      if (!r || (b.state !== 'won' && b.state !== 'out' && b.state !== 'waiting')) return err(400, "They haven't reached the star prize.");
      if (b.state === 'won' && leader(racers)?.account !== id) return err(409, 'Someone else got there first. Check them before this player.');
      c.store.setRacer(id, b.state);
      return ok({ state: b.state });
    }
    if (method === 'DELETE' && !what) { c.store.remove(id); return ok({ removed: id }); }
    return err(404, 'Not found.');
  }

  if (method === 'POST' && path === '/account') {
    const name = cleanName(b.name);
    if (!name) return err(400, 'Pick a first name or nickname: 2 to 16 letters, no numbers or symbols.');
    if (b.grownUp !== true) return err(400, 'Ask a parent or another grown-up first, then tick the box.');
    const save = b.save === undefined ? {} : cleanSave(b.save);
    if (!save) return err(400, "This device's progress couldn't be read.");
    if (c.store.count() >= ACCOUNTS.max) return err(503, 'Noqublox is full for new players right now. Please tell LvTS.');
    if (c.store.bump(`new:${c.visitor}`, today) > ACCOUNTS.signUpsPerDay) return err(429, 'Lots of players have signed up from this internet connection today. Try again tomorrow.');
    const carried = typeof b.stars === 'number' && Number.isFinite(b.stars) ? Math.min(STARS.carry, Math.max(0, Math.floor(b.stars))) : 0;
    const f = await freshCode(c), at = c.now.toISOString();
    const a: AccountRow = { id: c.random(9), name, codeHash: f.hash, createdAt: at, seenAt: at, carried, save: JSON.stringify(save), ver: 1 };
    c.store.add(a);
    return ok({ code: f.code, token: await newSession(c, a.id), account: view(c, a) }, 201);
  }

  if (method === 'POST' && path === '/account/signin') {
    if (c.store.tries(`bad:${c.visitor}`, today) >= ACCOUNTS.wrongPerDay) return err(429, 'Too many wrong codes from this internet connection today. Try again tomorrow.');
    const name = cleanName(b.name), code = cleanCode(b.code);
    const a = name && code ? c.store.byCode(await codeHash(c, code)) : undefined;
    if (!name || !a || !sameName(a.name, name)) {
      c.store.bump(`bad:${c.visitor}`, today);
      return err(401, "That name and code don't match. Check the spelling: four words and a number.");
    }
    c.store.seen(a.id, c.now.toISOString());
    return ok({ token: await newSession(c, a.id), account: view(c, a) });
  }

  // everything else needs a signed-in player
  const token = /^Bearer ([\w-]{20,64})$/.exec(c.authorization ?? '')?.[1];
  const th = token ? await c.hash(`session|${token}`) : '';
  const a = th ? c.store.get(c.store.session(th) ?? '') : undefined;
  if (!a) return err(401, 'Please sign in again.');

  if (method === 'GET' && path === '/account') { c.store.seen(a.id, c.now.toISOString()); return ok({ account: view(c, a) }); }

  if (method === 'POST' && path === '/account/stars') {
    const did = Array.isArray(b.did) ? b.did : null;
    if (!did || did.length > STARS.batch) return err(400, 'Bad stars.');
    const first = [addDays(today, -STARS.lateDays), fijiDay(new Date(a.createdAt))].sort()[1];
    const got = new Map(c.store.days(a.id).map((d) => [d.day, d.n]));
    for (const e of did as Record<string, unknown>[]) {
      const what = typeof e?.what === 'string' ? e.what : '', id = typeof e?.id === 'string' ? e.id : '';
      if (!Object.hasOwn(STAR_VALUES, what) || !/^[\w-]{8,40}$/.test(id)) continue;
      const day = typeof e.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.day) && e.day >= first && e.day <= today ? e.day : today;
      const n = STAR_VALUES[what];
      if ((got.get(day) ?? 0) + n > STARS.perDay) continue;
      // a riddle post counts once a day and a best friend once ever, whichever device it was on; the rest once each time it's done
      const key = what.startsWith('riddle:') ? `${what}:${day}` : what.startsWith('pet:') ? what : `e:${id}`;
      if (!c.store.once(a.id, key, day)) continue;
      c.store.addStars(a.id, day, n);
      got.set(day, (got.get(day) ?? 0) + n);
    }
    // a day longer than stars can be late, so a repeat can't be counted twice
    c.store.forget(a.id, addDays(today, -STARS.lateDays - 1));
    if (prizeOf(a.createdAt, c.store.days(a.id), c.now).stars >= PRIZE.goal) c.store.reached(a.id, c.now.toISOString());
    const v = view(c, a);
    return ok({ stars: v.stars, today: v.today, prize: v.prize });
  }

  if (method === 'PUT' && path === '/account/save') {
    const save = cleanSave(b.save);
    if (!save) return err(400, 'That progress is too big to save.');
    if (b.v !== a.ver) return err(409, 'Another device saved first.', { v: a.ver, save: readSave(a.save) });
    c.store.setSave(a.id, JSON.stringify(save), a.ver + 1);
    return ok({ v: a.ver + 1 });
  }

  if (method === 'POST' && path === '/account/code') {
    const f = await freshCode(c);
    c.store.setCode(a.id, f.hash);
    c.store.dropSessions(a.id);
    return ok({ code: f.code, token: await newSession(c, a.id) });
  }
  if (method === 'POST' && path === '/account/signout') { c.store.dropSession(th); return ok({ out: true }); }
  if (method === 'DELETE' && path === '/account') { c.store.remove(a.id); return ok({ deleted: true }); }
  return err(404, 'Not found.');
}

/** An in-memory store, for tests. */
export function memoryAccounts(): AccountStore {
  const rows = new Map<string, AccountRow>(), sessions = new Map<string, { account: string; at: string }>();
  const days = new Map<string, Map<string, number>>(), log = new Map<string, Map<string, string>>(), hits = new Map<string, number>();
  const of = <V>(m: Map<string, Map<string, V>>, k: string) => { let v = m.get(k); if (!v) m.set(k, v = new Map()); return v; };
  const race = new Map<string, Racer>();
  const list = (id: string) => [...of(days, id)].map(([day, n]) => ({ day, n })).sort((a, b) => a.day.localeCompare(b.day));
  return {
    add: (a) => { rows.set(a.id, { ...a }); },
    get: (id) => { const r = rows.get(id); return r && { ...r }; },
    byCode: (h) => [...rows.values()].find((r) => r.codeHash === h),
    list: (n) => [...rows.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n).map((r) => ({ ...r, earned: sum(list(r.id)) })),
    count: () => rows.size,
    remove: (id) => { if (race.get(id)?.state !== 'won') race.delete(id); days.delete(id); log.delete(id); for (const [t, s] of sessions) if (s.account === id) sessions.delete(t); return rows.delete(id); },
    setCode: (id, h) => { rows.get(id)!.codeHash = h; },
    setSave: (id, save, ver) => { Object.assign(rows.get(id)!, { save, ver }); },
    seen: (id, at) => { rows.get(id)!.seenAt = at; },
    addSession: (t, account, at, keep) => {
      sessions.set(t, { account, at });
      const mine = [...sessions].filter(([, s]) => s.account === account);
      for (const [old] of mine.slice(0, Math.max(0, mine.length - keep))) sessions.delete(old);
    },
    session: (t) => sessions.get(t)?.account,
    dropSession: (t) => { sessions.delete(t); },
    dropSessions: (id) => { for (const [t, s] of sessions) if (s.account === id) sessions.delete(t); },
    days: list,
    once: (id, key, day) => { const l = of(log, id); if (l.has(key)) return false; l.set(key, day); return true; },
    addStars: (id, day, n) => { const d = of(days, id); d.set(day, (d.get(day) ?? 0) + n); },
    forget: (id, day) => { const l = of(log, id); for (const [k, d] of l) if (d < day && !k.startsWith('pet:')) l.delete(k); },
    reached: (account, at) => { if (!race.has(account)) race.set(account, { account, at, state: 'waiting' }); },
    racers: () => [...race.values()].map((r) => ({ ...r })),
    setRacer: (id, state) => { race.get(id)!.state = state; },
    tries: (k, day) => hits.get(`${k}|${day}`) ?? 0,
    bump: (k, day) => { const n = (hits.get(`${k}|${day}`) ?? 0) + 1; hits.set(`${k}|${day}`, n); return n; },
  };
}
