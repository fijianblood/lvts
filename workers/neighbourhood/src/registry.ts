// The character registry: every character a visitor has made, and whether it
// has been approved yet. Plain logic over a tiny storage interface, so it can
// run inside the Durable Object (SQLite) or in a test (in memory).

import { cleanBricks, cleanBuildName, cleanPhoto, cleanPrompt, mergeBricks, GRID, MAX_ADD, PLOT_COUNT, BIG_LAYERS, isBigPlot, type AddTo, type Build, type BrickReply, type BuildPhoto } from './builds.ts';
import { cleanLook, cleanName, type VisitorCharacter, type VisitorLook } from './rules.ts';
import { RIDDLE_DAY, addDays, cleanRiddles, fijiDay, riddleKey, type DayRiddle, type RiddleReply } from './riddles.ts';
import { RIDDLE_BANK } from './riddleBank.ts';
import { VOTERS_PER_VISITOR, VOTE_WHY, cleanPicks, cleanVoter, noVotes, pollsOpen, voteNews, type Counts } from './vote.ts';
import { TOWER, TOWER_WHY, EMPTY_TOWER, cleanTower, deliver, lift, type TowerState } from './tower.ts';

export type Status = 'pending' | 'approved';
export interface Row { id: string; name: string; look: VisitorLook; status: Status; createdAt: string; keyHash: string }
/** A player reported from the shared world, with their last lines of chat. `target` and `reporter` are hashed visitor ids. */
export interface ReportRow { id: string; createdAt: string; reporter: string; target: string; label: string; family?: string; why: string; lines: { at: string; text: string }[] }
/** A visitor kept out of the shared world until `until` (ISO time). */
export interface BanRow { visitor: string; until: string; reason: string; createdAt: string }
/** One Fiji day's riddles for the Riddle Hunt (riddles.ts), written by Loma's riddle brain. */
export interface RiddleDayRow { day: string; riddles: DayRiddle[]; madeAt: string }

export interface Store {
  insert(row: Row): void;
  get(id: string): Row | undefined;
  list(status: Status, limit: number): Row[];
  count(status: Status): number;
  setStatus(id: string, status: Status): boolean;
  remove(id: string): boolean;
  update(id: string, name: string, look: VisitorLook, status: Status): boolean;
  /** How many times this (hashed) visitor has created a character today; bumps the count. */
  bump(visitor: string, day: string): number;
  addReport(r: ReportRow): void;
  listReports(limit: number): ReportRow[];
  countReports(): number;
  removeReport(id: string): boolean;
  ban(b: BanRow): void;
  unban(visitor: string): boolean;
  /** Bans still running at `now` (ISO time). */
  listBans(now: string): BanRow[];
  // builds (builds.ts): pending until LvTS approves; one approved build per plot
  addBuild(b: BuildRow): void;
  getBuild(id: string): BuildRow | undefined;
  listBuilds(status: Status, limit: number): BuildRow[];
  countBuilds(status: Status): number;
  /** Approve a build: it replaces the approved build on its plot. */
  approveBuild(id: string): boolean;
  removeBuild(id: string): boolean;
  /** The photo a waiting build was made from (a data URL), for LvTS to compare; gone once the build is approved or removed. */
  buildPhoto(id: string): string | undefined;
  // riddles (riddles.ts): one set per Fiji day
  getRiddleDay(day: string): RiddleDayRow | undefined;
  putRiddleDay(r: RiddleDayRow): void;
  /** The newest days first. */
  listRiddleDays(limit: number): RiddleDayRow[];
  removeRiddleDay(day: string): boolean;
  /** Forget days (and their tries) before `day`. */
  dropRiddleDays(before: string): void;
  /** How many times a day's riddles have been asked for; bumps the count. */
  riddleTry(day: string): number;
  // Noqu Tower (tower.ts): one shared count
  getTower(): TowerState | undefined;
  putTower(s: TowerState): void;
  // the Noqublox Vote (vote.ts): who has voted (hashes) and the counts are kept apart, so nobody can tell how anyone voted
  hasVoted(voter: string): boolean;
  /** People on the voting roll: all of them, or from one visitor's connection. */
  countVoters(visitor?: string): number;
  castVote(voter: string, visitor: string, picks: number[]): void;
  voteCounts(): Counts;
}

/** `photo`: the photo it was built from (a data URL), kept only while it waits for LvTS. */
export interface BuildRow extends Build { status: Status; visitor: string; photo?: string; hasPhoto?: boolean }

export const LIMITS = {
  /** Characters one visitor can make per day. */
  perVisitorPerDay: 3,
  /** Stop taking new ones while this many are waiting for approval. */
  maxPending: 300,
  /** Approved characters sent to the game (most recent first). */
  publicList: 60,
  /** Stop keeping new reports while this many are waiting. */
  maxReports: 500,
  /** Longest ban, in days. */
  maxBanDays: 365,
  /** Builds one visitor can ask for per day (each one is a call to Claude). */
  buildsPerDay: 10,
  /** Stop taking new builds while this many are waiting for approval. */
  maxPendingBuilds: 200,
};

const VISITOR_RE = /^[0-9a-f]{24}$/;

export interface Result { status: number; body: unknown }
const ok = (body: unknown, status = 200): Result => ({ status, body });
const err = (status: number, error: string): Result => ({ status, body: { error } });

const pubBuild = (b: BuildRow): Build => ({ id: b.id, plot: b.plot, name: b.name, prompt: b.prompt, bricks: b.bricks, createdAt: b.createdAt, ...(b.parent ? { parent: b.parent, added: b.added } : {}) });
const pub = (r: Row): VisitorCharacter => ({ id: r.id, name: r.name, look: r.look, createdAt: r.createdAt });

export interface Ctx {
  store: Store;
  now: Date;
  /** A random id and a random secret, from the platform. */
  random: (bytes: number) => string;
  hash: (s: string) => Promise<string>;
  /** Hashed visitor (from their IP and a salt), for the daily limit. */
  visitor: string;
  adminToken: string | undefined;
  authorization: string | null;
  /** The shared world: who's in it now, and removing a visitor LvTS has just banned. */
  online?: () => unknown[];
  onBan?: (visitor: string) => void;
  /** Ask Loma's brick builder for a build (a service binding to the Loma Worker), from words and maybe a photo. */
  makeBricks?: (prompt: string, add?: AddTo, photo?: BuildPhoto, big?: boolean) => Promise<BrickReply>;
  /** Tell everyone in the shared world something changed (a build was approved or removed). */
  announce?: (msg: unknown) => void;
  /** Today's riddles aren't there yet: write them in the background (the server spaces out its tries). */
  wantRiddles?: (day: string) => void;
  /** Write a day's riddles now (LvTS on the admin page). */
  remakeRiddles?: (day: string) => Promise<boolean>;
}

/** Loma's riddle brain: writes `count` riddles for `day`, avoiding the riddles in `avoid`. */
export type MakeRiddles = (day: string, count: number, avoid: string[]) => Promise<RiddleReply>;

/**
 * Write and keep a day's riddles, unless it has them already. Only riddles that pass cleanRiddles (and aren't
 * built in or used in the last RIDDLE_DAY.keepDays days) are kept, and at least RIDDLE_DAY.minKeep of them.
 * At most RIDDLE_DAY.maxTries tries a day, unless `force` (LvTS asked). True if the day has riddles now.
 */
export async function makeRiddleDay(store: Store, make: MakeRiddles, day: string, now: Date, force = false): Promise<boolean> {
  if (store.getRiddleDay(day)) return true;
  if (store.riddleTry(day) > RIDDLE_DAY.maxTries && !force) return false;
  const earlier = store.listRiddleDays(RIDDLE_DAY.keepDays).filter((d) => d.day !== day).flatMap((d) => d.riddles.map((r) => r.q));
  const avoid = [...RIDDLE_BANK.map((r) => r.q), ...earlier.slice(0, RIDDLE_DAY.avoid)];
  let reply: RiddleReply;
  try { reply = await make(day, RIDDLE_DAY.ask, avoid); } catch { reply = { ok: false, why: 'failed' }; }
  if (!reply.ok) return false;
  const riddles = cleanRiddles(reply.riddles, [...RIDDLE_BANK.map((r) => r.q), ...earlier].map(riddleKey));
  if (riddles.length < RIDDLE_DAY.minKeep) return false;
  if (store.getRiddleDay(day)) return true;
  store.putRiddleDay({ day, riddles, madeAt: now.toISOString() });
  store.dropRiddleDays(addDays(day, -RIDDLE_DAY.keepDays));
  return true;
}

/** The name of a visitor's own character, if the id and secret key match and LvTS has approved it. */
export async function approvedName(store: Store, hash: (s: string) => Promise<string>, id: string, key: string): Promise<string | null> {
  const row = store.get(id);
  if (!row || row.status !== 'approved' || !key || !sameText(await hash(key), row.keyHash)) return null;
  return row.name;
}

/** Is this visitor banned from the shared world right now? */
export const isBanned = (store: Store, visitor: string, now: Date) => store.listBans(now.toISOString()).some((b) => b.visitor === visitor);

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Is this request's Authorization header LvTS's admin key? */
export const isAdminKey = (key: string | undefined, authorization: string | null) => !!key && key.length >= 16 && !!authorization && sameText(authorization, `Bearer ${key}`);
const isAdmin = (c: Ctx) => isAdminKey(c.adminToken, c.authorization);

/** When each player last delivered or lifted (`deliver:visitor`), to space them out. In memory: a fresh start after the server sleeps is fine. */
const towerLast = new Map<string, number>();

/** Handle one API call. `path` is like "/characters" or "/admin/abc123/approve". */
export async function handle(method: string, path: string, body: unknown, c: Ctx): Promise<Result> {
  const parts = path.split('/').filter(Boolean);

  // the game: everyone's approved characters
  if (method === 'GET' && path === '/characters') return ok({ characters: c.store.list('approved', LIMITS.publicList).map(pub) });

  // a visitor makes their character
  if (method === 'POST' && path === '/characters') {
    const b = (body ?? {}) as Record<string, unknown>;
    const name = cleanName(b.name), look = cleanLook(b.look);
    if (!name) return err(400, 'Please use a first name or nickname: 2 to 16 letters, no numbers or symbols.');
    if (!look) return err(400, 'That character look is not allowed.');
    if (c.store.count('pending') >= LIMITS.maxPending) return err(503, 'Lots of new characters are waiting to be checked. Please try again tomorrow.');
    if (c.store.bump(c.visitor, c.now.toISOString().slice(0, 10)) > LIMITS.perVisitorPerDay) return err(429, 'You have made enough characters for today. Try again tomorrow.');
    const id = c.random(9), key = c.random(18);
    c.store.insert({ id, name, look, status: 'pending', createdAt: c.now.toISOString(), keyHash: await c.hash(key) });
    return ok({ id, key, status: 'pending' }, 201);
  }

  // builds: the approved ones (one per plot), and a player asking for a new one
  if (method === 'GET' && path === '/builds') return ok({ builds: c.store.listBuilds('approved', PLOT_COUNT).map(pubBuild) });
  if (method === 'POST' && path === '/builds') {
    const b = (body ?? {}) as Record<string, unknown>;
    const plot = typeof b.plot === 'number' && Number.isInteger(b.plot) && b.plot >= 0 && b.plot < PLOT_COUNT ? b.plot : -1;
    // a photo of a house or shop to build (for a new build), with or without words
    const photo = b.photo === undefined || b.photo === null || b.photo === '' ? null : cleanPhoto(b.photo);
    if (photo && !photo.ok) return err(400, photo.why);
    if (photo && b.parent !== undefined) return err(400, 'Photos are for new builds. To add something inside, type what it is.');
    const typed = typeof b.prompt === 'string' ? b.prompt.trim() : '';
    const v = photo && !typed ? { ok: true as const, prompt: 'the building in the photo' } : cleanPrompt(b.prompt);
    if (plot < 0) return err(400, 'Pick a build plot.');
    if (!v.ok) return err(400, v.why);
    // adding to a build (a bed inside a house…): the build it goes on, and where the player stands
    let parent: BuildRow | undefined;
    let at: [number, number] = [0, 0];
    if (b.parent !== undefined) {
      parent = typeof b.parent === 'string' ? c.store.getBuild(b.parent) : undefined;
      if (!parent || parent.plot !== plot) return err(404, 'That build has changed. Close this and try again.');
      const a = Array.isArray(b.at) ? b.at : [];
      const sx = Number.isInteger(a[0]) ? Math.min(GRID - 1, Math.max(0, a[0])) : GRID >> 1, sz = Number.isInteger(a[1]) ? Math.min(GRID - 1, Math.max(0, a[1])) : GRID >> 1;
      at = [sx, sz];
    }
    if (!c.makeBricks) return err(503, 'Building is not switched on yet.');
    if (isBanned(c.store, c.visitor, c.now)) return err(403, "You can't build right now.");
    if (c.store.countBuilds('pending') >= LIMITS.maxPendingBuilds) return err(503, 'Lots of builds are waiting to be checked. Please try again tomorrow.');
    if (c.store.bump(`b:${c.visitor}`, c.now.toISOString().slice(0, 10)) > LIMITS.buildsPerDay) return err(429, `That's ${LIMITS.buildsPerDay} builds today. Come back tomorrow for more!`);
    let reply: BrickReply;
    const pic = photo?.ok ? { type: photo.type, data: photo.data } : undefined;
    try { reply = await c.makeBricks(v.prompt, parent ? { bricks: parent.bricks, at } : undefined, pic, isBigPlot(plot)); } catch { reply = { ok: false, why: 'failed' }; }
    if (!reply.ok) return reply.why === 'refused' ? err(422, pic ? "That photo can't be built. Send a photo of a house or a shop, with no people in it." : "Let's build something friendly instead. Try a house, a boat, an animal or a tree!") : err(503, 'The builder is busy. Try again in a minute.');
    const made = cleanBricks(reply.bricks, parent ? MAX_ADD : undefined, isBigPlot(plot) ? BIG_LAYERS : undefined);
    if (!made) return err(503, "The builder couldn't make that one. Try saying it another way.");
    let row: BuildRow;
    if (parent) {
      const m = mergeBricks(parent.bricks, made);
      if (!m.added) return err(503, "There's no room for that here. Try a smaller thing or another spot.");
      row = { id: c.random(9), plot, name: parent.name, prompt: v.prompt, bricks: m.bricks, createdAt: c.now.toISOString(), status: 'pending', visitor: c.visitor, parent: parent.id, added: m.added };
    } else {
      row = { id: c.random(9), plot, name: cleanBuildName(reply.name, v.prompt), prompt: pic ? (typed ? `📷 ${v.prompt}` : '📷 from a photo') : v.prompt, bricks: made, createdAt: c.now.toISOString(), status: 'pending', visitor: c.visitor, ...(pic ? { photo: `data:${pic.type};base64,${pic.data}` } : {}) };
    }
    c.store.addBuild(row);
    return ok({ build: pubBuild(row), status: 'pending' }, 201);
  }

  // the Riddle Hunt: today's riddles in Fiji (none yet: the game uses its built-in ones, and the brain is asked for some)
  if (method === 'GET' && path === '/riddles/today') {
    const day = fijiDay(c.now);
    const row = c.store.getRiddleDay(day);
    if (!row) c.wantRiddles?.(day);
    return ok({ day, riddles: row?.riddles ?? [] });
  }

  // Noqu Tower: how far everyone has got, a truckload tipped at it, and a pallet the crane put on top
  if (method === 'GET' && path === '/tower') return ok({ tower: c.store.getTower() ?? EMPTY_TOWER });
  if (method === 'POST' && (path === '/tower/deliver' || path === '/tower/lift')) {
    const what = path === '/tower/deliver' ? 'deliver' : 'lift';
    const now = c.now.getTime(), key = `${what}:${c.visitor}`;
    const state = c.store.getTower() ?? EMPTY_TOWER;
    if (now - (towerLast.get(key) ?? -Infinity) < (what === 'deliver' ? TOWER.deliverGapMs : TOWER.liftGapMs)) return { status: 429, body: { error: TOWER_WHY.soon, tower: state } };
    const step = what === 'deliver' ? deliver(state) : lift(state);
    if (!step.ok) return { status: 409, body: { error: TOWER_WHY[step.why], why: step.why, tower: state } };
    if (c.store.bump(`t${what[0]}:${c.visitor}`, c.now.toISOString().slice(0, 10)) > TOWER.perDay) return { status: 429, body: { error: TOWER_WHY.today, tower: state } };
    towerLast.set(key, now);
    if (towerLast.size > 5000) towerLast.clear();
    c.store.putTower(step.state);
    c.announce?.({ t: 'tower', ...step.state });
    return ok({ tower: step.state, ...(step.made ? { made: step.made } : {}) });
  }

  // the Noqublox Vote: how many have voted (and the results once the polls close), and putting a ballot in the box
  if (method === 'GET' && path === '/vote') return ok(voteNews(c.now.getTime(), c.store.countVoters(), c.store.voteCounts()));
  if (method === 'POST' && path === '/vote') {
    const b = (body ?? {}) as Record<string, unknown>;
    const voter = cleanVoter(b.voter), picks = cleanPicks(b.picks);
    if (!voter || !picks) return err(400, VOTE_WHY.bad);
    const roll = await c.hash(`vote|${voter}`);
    if (!pollsOpen(c.now.getTime())) return err(410, VOTE_WHY.closed);
    if (c.store.hasVoted(roll)) return err(409, VOTE_WHY.twice);
    if (c.store.countVoters(c.visitor) >= VOTERS_PER_VISITOR) return err(429, VOTE_WHY.many);
    c.store.castVote(roll, c.visitor, picks);
    return ok(voteNews(c.now.getTime(), c.store.countVoters(), c.store.voteCounts()));
  }

  // the creator checks on, changes or deletes their own character (with the secret key they were given)
  if (parts[0] === 'characters' && parts.length === 2) {
    const row = c.store.get(parts[1]);
    const b = (body ?? {}) as Record<string, unknown>;
    const key = typeof b.key === 'string' ? b.key : '';
    if (!row || !key || !sameText(await c.hash(key), row.keyHash)) return err(404, 'Character not found.');
    if (method === 'POST') return ok({ id: row.id, status: row.status, name: row.name, look: row.look });
    if (method === 'PUT') {
      const name = cleanName(b.name), look = cleanLook(b.look);
      if (!name || !look) return err(400, 'That name or look is not allowed.');
      // a new name has to be checked again; a new look alone keeps an approved character approved
      const status: Status = name === row.name ? row.status : 'pending';
      c.store.update(row.id, name, look, status);
      return ok({ id: row.id, status });
    }
    if (method === 'DELETE') { c.store.remove(row.id); return ok({ deleted: true }); }
  }

  // LvTS: approve or remove characters
  if (parts[0] === 'admin') {
    if (!isAdmin(c)) return err(401, 'Admin key needed.');
    if (method === 'GET' && parts[1] === 'pending') return ok({ characters: c.store.list('pending', 200).map(pub) });
    if (method === 'GET' && parts[1] === 'approved') return ok({ characters: c.store.list('approved', 500).map(pub) });
    if (method === 'POST' && parts.length === 3 && parts[2] === 'approve') return c.store.setStatus(parts[1], 'approved') ? ok({ approved: parts[1] }) : err(404, 'Not found.');
    // builds waiting to be checked, and the ones on the plots now
    if (method === 'GET' && path === '/admin/builds') return ok({ pending: c.store.listBuilds('pending', 100).map((b) => ({ ...pubBuild(b), hasPhoto: !!(b.photo || b.hasPhoto) })), approved: c.store.listBuilds('approved', PLOT_COUNT).map(pubBuild) });
    if (parts[1] === 'builds' && parts.length >= 3) {
      const id = parts[2];
      // the photo a waiting build was made from
      if (method === 'GET' && parts[3] === 'photo' && parts.length === 4) { const ph = c.store.buildPhoto(id); return ph ? ok({ photo: ph }) : err(404, 'No photo.'); }
      if (method === 'POST' && parts[3] === 'approve' && parts.length === 4) {
        if (!c.store.approveBuild(id)) return err(404, 'Not found.');
        c.announce?.({ t: 'builds' });
        return ok({ approved: id });
      }
      if ((method === 'POST' && parts[3] === 'reject' && parts.length === 4) || (method === 'DELETE' && parts.length === 3)) {
        const was = c.store.getBuild(id)?.status;
        if (!c.store.removeBuild(id)) return err(404, 'Not found.');
        if (was === 'approved') c.announce?.({ t: 'builds' });
        return ok({ removed: id });
      }
    }
    // riddles: today's and tomorrow's (written at 6 pm Fiji time), so LvTS can take any out, or write a day again
    if (method === 'GET' && path === '/admin/riddles') return ok({ today: fijiDay(c.now), days: c.store.listRiddleDays(4) });
    if (parts[1] === 'riddles' && parts.length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(parts[2])) {
      const day = parts[2];
      if (method === 'DELETE' && parts.length === 4) {
        const row = c.store.getRiddleDay(day), n = Number(parts[3]);
        if (!row || !Number.isInteger(n) || n < 0 || n >= row.riddles.length) return err(404, 'Not found.');
        const riddles = row.riddles.filter((_, i) => i !== n);
        c.store.putRiddleDay({ ...row, riddles });
        return ok({ removed: n, left: riddles.length });
      }
      if (method === 'POST' && parts[3] === 'make' && parts.length === 4) {
        if (!c.remakeRiddles) return err(503, 'The riddle brain is not switched on yet.');
        if (day < fijiDay(c.now) || day > addDays(fijiDay(c.now))) return err(400, "Only today's or tomorrow's riddles can be written again.");
        c.store.removeRiddleDay(day);
        const made = await c.remakeRiddles(day);
        return made ? ok({ day: c.store.getRiddleDay(day) }) : err(503, "The riddle brain couldn't write them just now. The game is using its built-in riddles; try again in a few minutes.");
      }
    }
    // the shared world: reports, bans, and who's in it now
    if (method === 'GET' && path === '/admin/reports') return ok({ reports: c.store.listReports(200) });
    if (method === 'DELETE' && parts[1] === 'reports' && parts.length === 3) return c.store.removeReport(parts[2]) ? ok({ dismissed: parts[2] }) : err(404, 'Not found.');
    if (method === 'GET' && path === '/admin/bans') return ok({ bans: c.store.listBans(c.now.toISOString()) });
    if (method === 'POST' && path === '/admin/bans') {
      const b = (body ?? {}) as Record<string, unknown>;
      const visitor = typeof b.visitor === 'string' ? b.visitor : '';
      const days = typeof b.days === 'number' && Number.isInteger(b.days) ? b.days : 0;
      if (!VISITOR_RE.test(visitor)) return err(400, 'Unknown visitor.');
      if (days < 1 || days > LIMITS.maxBanDays) return err(400, `Ban for 1 to ${LIMITS.maxBanDays} days.`);
      const reason = typeof b.reason === 'string' ? b.reason.replace(/[\p{Cc}]/gu, '').slice(0, 120) : '';
      const until = new Date(c.now.getTime() + days * 86_400_000).toISOString();
      c.store.ban({ visitor, until, reason, createdAt: c.now.toISOString() });
      c.onBan?.(visitor);
      return ok({ banned: visitor, until });
    }
    if (method === 'DELETE' && parts[1] === 'bans' && parts.length === 3) return c.store.unban(parts[2]) ? ok({ unbanned: parts[2] }) : err(404, 'Not found.');
    if (method === 'GET' && path === '/admin/online') return ok({ players: c.online?.() ?? [] });
    // the Noqublox Vote: LvTS can see the count any time
    if (method === 'GET' && path === '/admin/vote') return ok({ voters: c.store.countVoters(), counts: c.store.voteCounts() });
    // Noqu Tower: LvTS can set how far it has got (to start again, or fix a mistake)
    if (method === 'POST' && path === '/admin/tower') {
      const t = cleanTower(body);
      c.store.putTower(t);
      c.announce?.({ t: 'tower', ...t });
      return ok({ tower: t });
    }
    if ((method === 'POST' && parts.length === 3 && parts[2] === 'reject') || (method === 'DELETE' && parts.length === 2)) return c.store.remove(parts[1]) ? ok({ removed: parts[1] }) : err(404, 'Not found.');
  }

  return err(404, 'Not found.');
}

/** An in-memory store, for tests. */
export function memoryStore(): Store {
  const rows = new Map<string, Row>();
  const visits = new Map<string, number>();
  const reports = new Map<string, ReportRow>();
  const bans = new Map<string, BanRow>();
  const builds = new Map<string, BuildRow>();
  const riddleDays = new Map<string, RiddleDayRow>();
  const riddleTries = new Map<string, number>();
  let tower: TowerState | undefined;
  const roll = new Map<string, string>();
  const counts = noVotes();
  const buildsBy = (s: Status) => [...builds.values()].filter((b) => b.status === s).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const byNewest = (s: Status) => [...rows.values()].filter((r) => r.status === s).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    insert: (r) => { rows.set(r.id, { ...r }); },
    get: (id) => rows.get(id),
    list: (s, n) => byNewest(s).slice(0, n),
    count: (s) => byNewest(s).length,
    setStatus: (id, s) => { const r = rows.get(id); if (!r) return false; r.status = s; return true; },
    remove: (id) => rows.delete(id),
    update: (id, name, look, s) => { const r = rows.get(id); if (!r) return false; Object.assign(r, { name, look, status: s }); return true; },
    bump: (v, day) => { const k = `${v}|${day}`; const n = (visits.get(k) ?? 0) + 1; visits.set(k, n); return n; },
    addReport: (r) => { reports.set(r.id, { ...r }); },
    listReports: (n) => [...reports.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, n),
    countReports: () => reports.size,
    removeReport: (id) => reports.delete(id),
    ban: (b) => { bans.set(b.visitor, { ...b }); },
    unban: (v) => bans.delete(v),
    listBans: (now) => [...bans.values()].filter((b) => b.until > now).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    addBuild: (b) => { builds.set(b.id, { ...b }); },
    buildPhoto: (id) => builds.get(id)?.photo,
    getBuild: (id) => builds.get(id),
    listBuilds: (s, n) => buildsBy(s).slice(0, n),
    countBuilds: (s) => buildsBy(s).length,
    approveBuild: (id) => {
      const b = builds.get(id);
      if (!b) return false;
      for (const o of buildsBy('approved')) if (o.plot === b.plot) builds.delete(o.id);
      b.status = 'approved';
      delete b.photo;
      return true;
    },
    removeBuild: (id) => builds.delete(id),
    getRiddleDay: (day) => riddleDays.get(day),
    putRiddleDay: (r) => { riddleDays.set(r.day, { ...r, riddles: [...r.riddles] }); },
    listRiddleDays: (n) => [...riddleDays.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, n),
    removeRiddleDay: (day) => riddleDays.delete(day),
    dropRiddleDays: (before) => { for (const d of [...riddleDays.keys(), ...riddleTries.keys()]) if (d < before) { riddleDays.delete(d); riddleTries.delete(d); } },
    riddleTry: (day) => { const n = (riddleTries.get(day) ?? 0) + 1; riddleTries.set(day, n); return n; },
    getTower: () => (tower ? { ...tower } : undefined),
    putTower: (t) => { tower = { ...t }; },
    hasVoted: (v) => roll.has(v),
    countVoters: (visitor) => (visitor === undefined ? roll.size : [...roll.values()].filter((v) => v === visitor).length),
    castVote: (v, visitor, picks) => { roll.set(v, visitor); picks.forEach((p, i) => { counts[i][p]++; }); },
    voteCounts: () => counts.map((c) => [...c]),
  };
}
