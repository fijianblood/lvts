// Noqublox's shared world: everyone exploring Raiwai at the same time, seeing
// each other move and chatting. Plain logic over a tiny connection interface,
// so it runs inside the Durable Object (WebSockets) or in a test (fakes).
//
// The messages (JSON). From a player:
//   { t: 'join', who: { kind: 'family', id, o? } | { kind: 'mine', look, id?, key? }, p: [x, y, z, yaw] }   (o: what the family character wears, rules.ts cleanOutfit)
//   { t: 'm', p: [x, y, z, yaw, pose?] }   where I am now (a few times a second while moving); pose, when
//                                          not standing: 1 sitting on a seat, 2 on the ground, 3 on a swing,
//                                          4 to 9 driving the blue car, the red car, the LvTS pickup, the Nasese bus, the white pickup or the Fiji truck
//   { t: 'c', text }                       say something
//   { t: 'report', id, why }               report a player to LvTS
//   { t: 'ride', d, s }                    get in as a passenger: seat s of the vehicle player d is driving
//   { t: 'ride' }                          get out again
// From the world:
//   { t: 'welcome', you, label, max, players: [Pub], parked: [[vehicle, x, y, z, yaw], ...] }    { t: 'join', p: Pub }    { t: 'leave', id }
//   { t: 's', m: [[id, x, y, z, yaw, pose?], ...] }      everyone who moved since last time
//   { t: 'ride', id, d, s }  { t: 'ride', id }           someone got in as a passenger / got out (or was put out)
//   { t: 'busy', v }                                     "someone else is driving that vehicle": you're out of it
//   { t: 'c', id, text }    { t: 'no', why, text }    { t: 'muted', until }    { t: 'reported', id }
// "ping" is answered with "pong" by the platform without waking the world.

import { cleanLook, cleanOutfit, type VisitorLook, type Outfit } from './rules.ts';
import { CHAT, CHAT_WHY, cleanChat } from './chat.ts';

export const WORLD = {
  /** Players in the world at once; anyone after that is told it's full and plays on their own. */
  maxPlayers: 40,
  /** How often moves are sent out (ms). */
  flushMs: 150,
  /** Moves closer together than this from one player are dropped (ms). */
  minMoveMs: 90,
  /** More messages than this in a second and the connection is closed. */
  maxPerSecond: 25,
  /** A player who hasn't been heard from (not even a ping) for this long is dropped (ms). */
  idleMs: 120_000,
  /** A connection that hasn't joined within this long is closed (ms). Generous: a slow phone may still be busy drawing. */
  joinMs: 30_000,
  /** Lines of each player's chat kept (in memory only) for a report. */
  history: 20,
  /** One report per reporter per player in this long (ms). */
  reportGapMs: 10 * 60_000,
} as const;

/** Close codes the game understands. */
export const CLOSE = { full: 4000, banned: 4001, badJoin: 4002, kicked: 4003, flood: 4004, idle: 4005 } as const;

export const REPORT_WHY = ['rude', 'personal', 'spam', 'other'] as const;
export type ReportWhy = (typeof REPORT_WHY)[number];

/** A player as everyone else sees them. `f` is the family member they play as (`o`: in what clothes); `l` their own character's look. */
/** A position: x, y, z, facing, and how they're posed when they aren't standing (POSES). */
export type Pos = [number, number, number, number] | [number, number, number, number, number];
/** The poses a player can be in besides standing: sitting on a seat, sitting on the ground, on a swing, and driving a vehicle (4 to POSES). */
export const POSES = 14;
/** The pose of the first vehicle: poses 4 to POSES are the vehicles (the blue car, the red car, the pickup, the Nasese bus, the white pickup, the Fiji truck, the two supercars, and the excavator, backhoe loader and dump truck at the Noqu Tower site), vehicle 0 to 10. */
export const DRIVE_FIRST = 4;
/** The vehicle (0 to 5) a pose is driving, or -1 if it isn't one. */
export const vehicleOf = (pose: number | undefined): number => (pose !== undefined && pose >= DRIVE_FIRST && pose <= POSES ? pose - DRIVE_FIRST : -1);
/** Praying (the game's worship.ts): in a church pew, and the positions of the salah in the masjid, poses WORSHIP_FIRST on. */
export const WORSHIP_FIRST = 20;
/** How many praying poses there are (20 to 29). A test checks these against the game's. */
export const WORSHIP_COUNT = 10;
/** A pose a player can be in: sitting, on a swing, driving (1 to POSES), or praying. */
export const isPose = (pose: unknown): pose is number => Number.isInteger(pose) && (((pose as number) >= 1 && (pose as number) <= POSES) || ((pose as number) >= WORSHIP_FIRST && (pose as number) < WORSHIP_FIRST + WORSHIP_COUNT));
/** Passenger seats in each vehicle, besides the driver's: the car, the red car, the pickup (front, two behind and four in the tray), the bus, the two new pickups (the same), the supercars, and the site machines (only the dump truck has a seat beside the driver). A test checks these against the seats the game draws (vehicles.ts). */
export const PASSENGER_SEATS: readonly number[] = [1, 1, 7, 11, 7, 7, 1, 1, 0, 0, 1];
/** How near (m, between the middles) a player must be to the vehicle they get into. */
export const RIDE_REACH = 9;
export interface Pub { id: string; n: string; f?: string; o?: Outfit; l?: VisitorLook; p: Pos; /** Riding as a passenger: the driver's id and the seat. */ r?: [string, number] }

/** What's kept with each connection, so the world can be rebuilt after the Durable Object sleeps. */
export interface Saved {
  visitor: string;
  joinedAt: number;
  player?: { id: string; num: number; label: string; family?: string; outfit?: Outfit; look?: VisitorLook; p: Pos; mutedUntil: number; ride?: { d: string; s: number } };
}

/** One connection, as the world sees it (a WebSocket in the Durable Object; a fake in tests). */
export interface Conn {
  send(msg: string): void;
  close(code: number, reason: string): void;
  save(s: Saved): void;
}

export interface ReportIn { reporter: string; target: string; label: string; family?: string; why: ReportWhy; lines: { at: string; text: string }[] }

export interface Hooks {
  now(): number;
  random(bytes: number): string;
  /** The name of a visitor's own character, if the id and key are right and LvTS has approved it. */
  approvedName(id: string, key: string): Promise<string | null>;
  isBanned(visitor: string): boolean;
  /** Keep a report for LvTS; false if too many are waiting already. */
  report(r: ReportIn): boolean;
  /** Call `fn` once in `ms` (the moves going out). */
  later(fn: () => void, ms: number): void;
  /** When the platform last answered this connection's "ping" (ms), if it has. */
  lastPing?(c: Conn): number | null;
}

interface Live {
  conn: Conn;
  saved: Saved;
  lastSeen: number;
  lastMove: number;
  second: number;
  inSecond: number;
  chats: number[];
  strikes: number[];
  history: { at: string; text: string }[];
}

const FAMILY_ID = /^[a-z][a-z-]{1,23}$/;
const round = (v: number, d = 100) => Math.round(v * d) / d;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How far from the middle of Raiwai a position can be (m): the map of Suva reaches about 12 km from it, in the hand-built map's own metres. */
export const WORLD_REACH = 15000;

/**
 * A position from a message, kept inside the world (Raiwai and the real Suva all round it, which is about 13 km across: the
 * whole free-roam map, the streets beyond its west end, and up to the lookout's roof) and rounded; null if it isn't one.
 * A fifth number is how they're posed: kept when it's one of the poses (1 to
 * POSES, or praying: WORSHIP_FIRST on), dropped otherwise (standing).
 */
export function cleanPos(raw: unknown): Pos | null {
  if (!Array.isArray(raw) || (raw.length !== 4 && raw.length !== 5) || !raw.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const [x, y, z, r, pose] = raw as number[];
  const yaw = Math.atan2(Math.sin(r), Math.cos(r));
  const at: [number, number, number, number] = [round(clamp(x, -WORLD_REACH, WORLD_REACH)), round(clamp(y, -30, 60)), round(clamp(z, -WORLD_REACH, WORLD_REACH)), round(yaw, 1000)];
  return isPose(pose) ? [...at, pose] : at;
}

const pub = (s: Saved): Pub => {
  const p = s.player!;
  return { id: p.id, n: p.label, ...(p.family ? { f: p.family } : {}), ...(p.family && p.outfit ? { o: p.outfit } : {}), ...(p.look ? { l: p.look } : {}), p: p.p, ...(p.ride ? { r: [p.ride.d, p.ride.s] as [string, number] } : {}) };
};

export class World {
  private live = new Map<Conn, Live>();
  private moved = new Set<Conn>();
  private flushing = false;
  private reported = new Map<string, number>();
  /** Where each vehicle was left by the last player to drive it (vehicle index → x, y, z, facing), so a new arrival sees it there. Kept in memory only: when the world sleeps the vehicles go home. */
  private parked = new Map<number, [number, number, number, number]>();
  private hooks: Hooks;

  constructor(hooks: Hooks) { this.hooks = hooks; }

  /** Players in the world now. */
  get players(): Pub[] { return [...this.live.values()].filter((l) => l.saved.player).map((l) => pub(l.saved)); }
  /** For the admin page: who's in the world now, with their (hashed) visitor id. */
  online(): { label: string; family?: string; visitor: string; since: string }[] {
    return [...this.live.values()].filter((l) => l.saved.player).map((l) => ({ label: l.saved.player!.label, family: l.saved.player!.family, visitor: l.saved.visitor, since: new Date(l.saved.joinedAt).toISOString() }));
  }

  /** A new connection (not in the world until it sends 'join'). */
  connect(conn: Conn, visitor: string) {
    if (this.hooks.isBanned(visitor)) { conn.close(CLOSE.banned, 'banned'); return; }
    const saved: Saved = { visitor, joinedAt: this.hooks.now() };
    conn.save(saved);
    this.track(conn, saved);
  }

  /** A connection brought back after the Durable Object woke up. */
  restore(conn: Conn, saved: Saved) {
    if (!saved || typeof saved.visitor !== 'string') { conn.close(CLOSE.badJoin, 'lost'); return; }
    this.track(conn, saved);
  }

  private track(conn: Conn, saved: Saved) {
    const now = this.hooks.now();
    this.live.set(conn, { conn, saved, lastSeen: now, lastMove: 0, second: 0, inSecond: 0, chats: [], strikes: [], history: [] });
  }

  /** The connection closed (or errored). */
  leave(conn: Conn) {
    const l = this.live.get(conn);
    if (!l) return;
    const p = l.saved.player;
    // driving when they went: the vehicle stays where it was, and their passengers are put out
    if (p && vehicleOf(p.p[4]) >= 0) this.stoppedDriving(p, vehicleOf(p.p[4]));
    this.live.delete(conn);
    this.moved.delete(conn);
    if (p) this.broadcast({ t: 'leave', id: p.id });
  }

  /** LvTS banned this visitor: out of the world now. */
  kick(visitor: string) {
    for (const l of [...this.live.values()]) if (l.saved.visitor === visitor) { l.conn.close(CLOSE.kicked, 'removed by LvTS'); this.leave(l.conn); }
  }

  async message(conn: Conn, raw: string) {
    const l = this.live.get(conn);
    if (!l) return;
    const now = this.hooks.now();
    l.lastSeen = now;
    // flood guard
    const sec = Math.floor(now / 1000);
    if (sec !== l.second) { l.second = sec; l.inSecond = 0; }
    if (++l.inSecond > WORLD.maxPerSecond) { conn.close(CLOSE.flood, 'too many messages'); this.leave(conn); return; }
    if (raw.length > 2000) return;
    let m: Record<string, unknown>;
    try { m = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (m.t === 'join') { await this.join(l, m); return; }
    const p = l.saved.player;
    if (!p) return;
    if (m.t === 'm') {
      if (now - l.lastMove < WORLD.minMoveMs) return;
      if (p.ride) return;   // a passenger goes where the vehicle goes
      const pos = cleanPos(m.p);
      if (!pos) return;
      const was = vehicleOf(p.p[4]), drives = vehicleOf(pos[4]);
      // one driver to a vehicle: someone else has it, so this player is told they're out of it
      if (drives >= 0 && drives !== was && this.driverOf(drives, p.id)) { l.conn.send(JSON.stringify({ t: 'busy', v: drives })); return; }
      l.lastMove = now;
      if (was >= 0 && drives !== was) this.stoppedDriving(p, was);
      p.p = pos;
      this.moved.add(conn);
      this.scheduleFlush();
      return;
    }
    if (m.t === 'ride') { this.ride(l, m.d, m.s); return; }
    if (m.t === 'c') { this.chat(l, m.text); return; }
    if (m.t === 'report') { this.report(l, m.id, m.why); return; }
  }

  private async join(l: Live, m: Record<string, unknown>) {
    if (l.saved.player) return;
    const now = this.hooks.now();
    if (this.hooks.isBanned(l.saved.visitor)) { l.conn.close(CLOSE.banned, 'banned'); this.leave(l.conn); return; }
    this.sweep(now);   // make room: anyone gone quiet is dropped before deciding the world is full
    if (this.players.length >= WORLD.maxPlayers) { l.conn.send(JSON.stringify({ t: 'full', max: WORLD.maxPlayers })); l.conn.close(CLOSE.full, 'full'); this.leave(l.conn); return; }
    let pos = cleanPos(m.p);
    const who = (m.who ?? {}) as Record<string, unknown>;
    if (!pos) { l.conn.close(CLOSE.badJoin, 'bad join'); this.leave(l.conn); return; }
    if (vehicleOf(pos[4]) >= 0 && this.driverOf(vehicleOf(pos[4]))) pos = [pos[0], pos[1], pos[2], pos[3]];   // someone else is driving that one: on foot
    let family: string | undefined, outfit: Outfit | undefined, look: VisitorLook | undefined, name: string | null = null;
    if (who.kind === 'family' && typeof who.id === 'string' && FAMILY_ID.test(who.id)) { family = who.id; outfit = cleanOutfit(who.o) ?? undefined; }
    else if (who.kind === 'mine') {
      look = cleanLook(who.look) ?? undefined;
      if (!look) { l.conn.close(CLOSE.badJoin, 'bad look'); this.leave(l.conn); return; }
      // only a name LvTS has approved is shown; anyone else is "Visitor 12"
      if (typeof who.id === 'string' && typeof who.key === 'string' && who.id.length < 40 && who.key.length < 80) name = await this.hooks.approvedName(who.id, who.key);
    } else { l.conn.close(CLOSE.badJoin, 'bad join'); this.leave(l.conn); return; }
    if (!this.live.has(l.conn) || l.saved.player) return;   // left (or joined twice) while we were checking the name
    if (this.players.length >= WORLD.maxPlayers) { l.conn.send(JSON.stringify({ t: 'full', max: WORLD.maxPlayers })); l.conn.close(CLOSE.full, 'full'); this.leave(l.conn); return; }
    const num = this.freeNumber();
    const label = name ?? `Visitor ${num}`;
    const id = this.hooks.random(6);
    l.saved.player = { id, num, label, family, ...(outfit ? { outfit } : {}), look, p: pos, mutedUntil: 0 };
    l.saved.joinedAt = now;
    l.conn.save(l.saved);
    l.conn.send(JSON.stringify({ t: 'welcome', you: id, label, max: WORLD.maxPlayers, chat: CHAT, players: this.players.filter((x) => x.id !== id), parked: [...this.parked].map(([v, at]) => [v, ...at]) }));
    this.broadcast({ t: 'join', p: pub(l.saved) }, l.conn);
  }

  /** The player driving vehicle `v` now (not counting `except`), if anyone is. */
  private driverOf(v: number, except?: string) {
    for (const l of this.live.values()) { const p = l.saved.player; if (p && p.id !== except && vehicleOf(p.p[4]) === v) return p; }
    return undefined;
  }

  private playerById(id: unknown) {
    for (const l of this.live.values()) if (l.saved.player?.id === id) return l;
    return undefined;
  }

  /** `p` has stopped driving vehicle `v` (got out, or went): it stays where they left it, and anyone riding in it is put out. */
  private stoppedDriving(p: NonNullable<Saved['player']>, v: number) {
    this.parked.set(v, [p.p[0], p.p[1], p.p[2], p.p[3]]);
    for (const l of this.live.values()) {
      const q = l.saved.player;
      if (q?.ride?.d === p.id) { delete q.ride; l.conn.save(l.saved); this.broadcast({ t: 'ride', id: q.id }); }
    }
  }

  /** Get in as a passenger (d: the driver, s: the seat), or out (no d). Said back to everyone, so each game can seat them. */
  private ride(l: Live, d: unknown, s: unknown) {
    const p = l.saved.player!;
    const no = (text: string) => l.conn.send(JSON.stringify({ t: 'no', why: 'ride', text }));
    if (d === undefined) {
      if (p.ride) { delete p.ride; l.conn.save(l.saved); this.broadcast({ t: 'ride', id: p.id }); }
      return;
    }
    if (p.ride) return;
    const target = this.playerById(d)?.saved.player;
    const v = target ? vehicleOf(target.p[4]) : -1;
    if (!target || target.id === p.id || v < 0) { no('That vehicle has just gone.'); return; }
    if (vehicleOf(p.p[4]) >= 0) { no("You're driving: get out first."); return; }
    if (target.ride) { no('That vehicle has just gone.'); return; }
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s >= PASSENGER_SEATS[v]) { no("There's no seat there."); return; }
    if (Math.hypot(target.p[0] - p.p[0], target.p[2] - p.p[2]) > RIDE_REACH || Math.abs(target.p[1] - p.p[1]) > 6) { no("You're too far away to get in."); return; }
    for (const l2 of this.live.values()) if (l2.saved.player?.ride?.d === target.id && l2.saved.player.ride.s === s) { no("That seat's taken."); return; }
    p.ride = { d: target.id, s };
    l.conn.save(l.saved);
    this.broadcast({ t: 'ride', id: p.id, d: target.id, s });
  }

  private freeNumber(): number {
    const used = new Set([...this.live.values()].map((l) => l.saved.player?.num).filter((n) => n !== undefined));
    for (let n = 1; n < 1000; n++) if (!used.has(n)) return n;
    return 1000;
  }

  private chat(l: Live, raw: unknown) {
    const p = l.saved.player!;
    const now = this.hooks.now();
    if (p.mutedUntil > now) { l.conn.send(JSON.stringify({ t: 'muted', until: p.mutedUntil })); return; }
    l.chats = l.chats.filter((t) => now - t < CHAT.burstMs);
    if ((l.chats.length && now - l.chats[l.chats.length - 1] < CHAT.gapMs) || l.chats.length >= CHAT.burst) {
      l.conn.send(JSON.stringify({ t: 'no', why: 'slow', text: 'Slow down a little.' }));
      return;
    }
    const v = cleanChat(raw);
    if (!v.ok) {
      l.conn.send(JSON.stringify({ t: 'no', why: v.why, text: CHAT_WHY[v.why] }));
      if (v.why === 'rude' || v.why === 'personal') {
        // kept for a report as what it was, never as what it said (it may be someone's phone number)
        this.remember(l, `(not sent: ${v.why === 'rude' ? 'rude' : 'personal details'})`);
        l.strikes = [...l.strikes.filter((t) => now - t < CHAT.strikeMs), now];
        if (l.strikes.length >= CHAT.strikes) {
          p.mutedUntil = now + CHAT.muteMs;
          l.strikes = [];
          l.conn.save(l.saved);
          l.conn.send(JSON.stringify({ t: 'muted', until: p.mutedUntil }));
        }
      }
      return;
    }
    l.chats.push(now);
    this.remember(l, v.text);
    this.broadcast({ t: 'c', id: p.id, text: v.text });
  }

  private remember(l: Live, text: string) {
    l.history.push({ at: new Date(this.hooks.now()).toISOString(), text });
    if (l.history.length > WORLD.history) l.history.shift();
  }

  private report(l: Live, id: unknown, why: unknown) {
    const reason = (REPORT_WHY as readonly unknown[]).includes(why) ? (why as ReportWhy) : 'other';
    const target = [...this.live.values()].find((x) => x.saved.player?.id === id);
    if (!target || target === l) return;
    const key = `${l.saved.visitor}>${target.saved.visitor}`;
    const now = this.hooks.now();
    const last = this.reported.get(key);
    if (last === undefined || now - last >= WORLD.reportGapMs) {
      const tp = target.saved.player!;
      const kept = this.hooks.report({ reporter: l.saved.visitor, target: target.saved.visitor, label: tp.label, family: tp.family, why: reason, lines: [...target.history] });
      if (kept) this.reported.set(key, now);
    }
    // the same answer either way, so a reporter can't tell whether a repeat counted
    l.conn.send(JSON.stringify({ t: 'reported', id }));
  }

  private scheduleFlush() {
    if (this.flushing) return;
    this.flushing = true;
    this.hooks.later(() => this.flush(), WORLD.flushMs);
  }

  /** Drop connections that never joined, and players not heard from (not even a ping) for a while. */
  private sweep(now: number) {
    for (const l of [...this.live.values()]) {
      const heard = Math.max(l.lastSeen, this.hooks.lastPing?.(l.conn) ?? 0);
      if (!l.saved.player && now - l.saved.joinedAt > WORLD.joinMs && now - heard > WORLD.joinMs) { l.conn.close(CLOSE.badJoin, 'no join'); this.leave(l.conn); continue; }
      if (now - heard > WORLD.idleMs) { l.conn.close(CLOSE.idle, 'idle'); this.leave(l.conn); }
    }
  }

  /** Send everyone the moves since last time (and drop anyone gone quiet). */
  flush() {
    this.flushing = false;
    this.sweep(this.hooks.now());
    if (!this.moved.size) return;
    const m: (string | number)[][] = [];
    for (const conn of this.moved) {
      const l = this.live.get(conn);
      if (!l?.saved.player) continue;
      m.push([l.saved.player.id, ...l.saved.player.p]);
      conn.save(l.saved);
    }
    this.moved.clear();
    if (m.length) this.broadcast({ t: 's', m });
  }

  /** Tell everyone in the world (a build was approved or removed). */
  announce(msg: unknown) { this.broadcast(msg); }

  private broadcast(msg: unknown, except?: Conn) {
    const s = JSON.stringify(msg);
    for (const l of this.live.values()) {
      if (l.conn === except || !l.saved.player) continue;
      try { l.conn.send(s); } catch { /* closing; its close event will tidy up */ }
    }
  }
}
