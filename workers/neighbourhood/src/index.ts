// LvTS Neighbourhood server: keeps the characters visitors make for Noqublox,
// and runs the shared world where everyone exploring sees each other and
// chats. One Durable Object holds it all: the characters, reports and bans in
// its own SQLite database, and the players' WebSockets (free on the Workers
// Free plan; it sleeps when nobody is connected).
//
// GET    /characters                 approved characters (what the game shows)
// POST   /characters                 { name, look } -> { id, key, status: 'pending' }
// POST   /characters/:id             { key } -> the creator checks their status
// PUT    /characters/:id             { key, name, look } -> change it (a new name is checked again)
// DELETE /characters/:id             { key } -> delete it
// GET    /admin/pending | /admin/approved          (Authorization: Bearer ADMIN_TOKEN)
// POST   /admin/:id/approve | /admin/:id/reject    DELETE /admin/:id
// GET    /admin/reports   DELETE /admin/reports/:id   GET|POST /admin/bans   DELETE /admin/bans/:visitor   GET /admin/online
// GET    /builds                     the approved builds (one per build plot)
// POST   /builds                     { prompt, plot, photo? } -> Claude makes the bricks (via Loma) -> { build, status: 'pending' }
// GET    /admin/builds   GET /admin/builds/:id/photo   POST /admin/builds/:id/approve | /reject   DELETE /admin/builds/:id
// GET    /riddles/today              today's riddles in Fiji, written by Loma's riddle brain (riddles.ts); [] until there are some
// GET    /admin/riddles   DELETE /admin/riddles/:day/:n   POST /admin/riddles/:day/make
// GET    /tower   POST /tower/deliver | /tower/lift   POST /admin/tower { floors, loads, pallets }   Noqu Tower (tower.ts)
// GET    /vote   POST /vote { voter, picks }   GET /admin/vote   the Noqublox Vote (vote.ts)
// /account…  /admin/accounts…      players' accounts, their stars and saved progress: see accounts.ts (their own Durable Object)
// GET    /world   (WebSocket)  the shared world: see world.ts for the messages

import { DurableObject } from 'cloudflare:workers';
import { approvedName, handle, isAdminKey, isBanned, LIMITS, makeRiddleDay, type BanRow, type BuildRow, type ReportRow, type RiddleDayRow, type Row, type Status, type Store } from './registry.ts';
import { MAX_PHOTO_BYTES, type AddTo, type BrickReply, type BuildPhoto } from './builds.ts';
import { RIDDLE_DAY, addDays, fijiDay, nextMakeTime, type RiddleReply } from './riddles.ts';
import { noVotes } from './vote.ts';
import { handleAccount, isAccountPath, ACCOUNTS, type AccountRow, type AccountStore, type RacerState } from './accounts.ts';
import { World, type Conn, type Saved } from './world.ts';

export interface Env {
  REGISTRY: DurableObjectNamespace<Registry>;
  /** Players' accounts (accounts.ts), kept apart from the shared world so neither slows the other down. */
  ACCOUNTS: DurableObjectNamespace<Accounts>;
  ADMIN_TOKEN?: string;
  /** Comma-separated sites allowed to call the API from a browser. */
  ALLOWED_ORIGINS?: string;
  /** Salt for hashing visitors' IP addresses (the IPs themselves are never stored). */
  VISITOR_SALT?: string;
  /** Loma's brick builder (a service binding to the lvts-loma Worker's BrickBuilder). */
  BRICKS?: { build(prompt: string, add?: AddTo, photo?: BuildPhoto, big?: boolean): Promise<BrickReply> };
  /** Loma's riddle brain (a service binding to the lvts-loma Worker's RiddleMaker). Without it, the game uses its built-in riddles. */
  RIDDLES?: { make(day: string, count: number, avoid: string[]): Promise<RiddleReply> };
}

// The site's two homes (GitHub Pages and the "lvts" Worker on Cloudflare), plus local testing.
const DEFAULT_ORIGINS = ['https://fijianblood.github.io', 'https://lomavata.com.fj', 'https://www.lomavata.com.fj', 'https://lvts.lomavatatechfiji.workers.dev', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];

function cors(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) : DEFAULT_ORIGINS;
  const h: Record<string, string> = { 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  if (origin && allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = (bytes: number) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin');
    const headers: Record<string, string> = { ...cors(origin, env), 'Content-Type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    if (url.pathname === '/' && req.method === 'GET') return new Response(JSON.stringify({ ok: true, service: 'lvts-neighbourhood' }), { headers });

    let body: unknown = null;
    if (req.method !== 'GET') {
      const text = await req.text();
      // a build can bring a photo (builds.ts cleanPhoto); everything else is small
      const max = req.method === 'POST' && url.pathname === '/builds' ? Math.ceil(MAX_PHOTO_BYTES / 3) * 4 + 2000
        : isAccountPath(url.pathname) ? ACCOUNTS.saveChars * 2 + 2000 : 4000;   // saved progress is JSON inside JSON, so its quotes take two characters
      if (text.length > max) return new Response(JSON.stringify({ error: url.pathname === '/builds' ? 'That photo is too big. Try a smaller one.' : 'Too big.' }), { status: 413, headers });
      try { body = text ? JSON.parse(text) : null; } catch { return new Response(JSON.stringify({ error: 'Bad JSON.' }), { status: 400, headers }); }
    }
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
    const visitor = (await sha256(`${env.VISITOR_SALT ?? 'lvts'}|${ip}`)).slice(0, 24);
    const stub = env.REGISTRY.get(env.REGISTRY.idFromName('neighbourhood'));

    // the shared world: a WebSocket, only from the site itself
    if (url.pathname === '/world') {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response(JSON.stringify({ error: 'WebSocket only.' }), { status: 426, headers });
      if (!origin || !headers['Access-Control-Allow-Origin']) return new Response(JSON.stringify({ error: 'Not from this site.' }), { status: 403, headers });
      const fwd = new Headers(req.headers);
      fwd.set('X-Visitor', visitor);
      return stub.fetch(new Request(req.url, { headers: fwd }));
    }
    if (isAccountPath(url.pathname)) {
      headers['Cache-Control'] = 'no-store';
      const r = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts')).call(req.method, url.pathname, body, visitor, req.headers.get('Authorization'));
      return new Response(r.json, { status: r.status, headers });
    }
    const res = await stub.call(req.method, url.pathname, body, visitor, req.headers.get('Authorization'));
    if (req.method === 'GET' && (url.pathname === '/characters' || url.pathname === '/builds') && res.status === 200) headers['Cache-Control'] = 'public, max-age=30';
    if (req.method === 'GET' && (url.pathname === '/tower' || url.pathname === '/vote')) headers['Cache-Control'] = 'no-store';
    // today's riddles change once a day (sooner when there are none yet)
    if (req.method === 'GET' && url.pathname === '/riddles/today' && res.status === 200) headers['Cache-Control'] = `public, max-age=${res.json.includes('"q"') ? 300 : 60}`;
    return new Response(res.json, { status: res.status, headers });
  },
} satisfies ExportedHandler<Env>;

/** A WebSocket as the world sees it (one per socket, so the world can tell them apart). */
interface SocketConn extends Conn { ws: WebSocket }

export class Registry extends DurableObject<Env> {
  private store: Store;
  private world: World;
  private conns = new WeakMap<WebSocket, SocketConn>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, reporter TEXT NOT NULL, target TEXT NOT NULL,
      label TEXT NOT NULL, family TEXT, why TEXT NOT NULL, lines TEXT NOT NULL)`);
    sql.exec('CREATE TABLE IF NOT EXISTS bans (visitor TEXT PRIMARY KEY, until TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL)');
    const toReport = (r: Record<string, SqlStorageValue>): ReportRow => ({
      id: String(r.id), createdAt: String(r.created_at), reporter: String(r.reporter), target: String(r.target), label: String(r.label),
      ...(r.family ? { family: String(r.family) } : {}), why: String(r.why), lines: JSON.parse(String(r.lines)),
    });
    const toBan = (r: Record<string, SqlStorageValue>): BanRow => ({ visitor: String(r.visitor), until: String(r.until), reason: String(r.reason), createdAt: String(r.created_at) });
    sql.exec(`CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT NOT NULL, status TEXT NOT NULL,
      created_at TEXT NOT NULL, key_hash TEXT NOT NULL)`);
    sql.exec('CREATE INDEX IF NOT EXISTS by_status ON characters (status, created_at)');
    sql.exec('CREATE TABLE IF NOT EXISTS visits (visitor TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (visitor, day))');
    sql.exec(`CREATE TABLE IF NOT EXISTS builds (
      id TEXT PRIMARY KEY, plot INTEGER NOT NULL, name TEXT NOT NULL, prompt TEXT NOT NULL, bricks TEXT NOT NULL,
      status TEXT NOT NULL, visitor TEXT NOT NULL, created_at TEXT NOT NULL)`);
    // additions (furniture inside a build…): which build they were added to, and how many bricks are new
    // the photo a build was made from: kept only while it waits for LvTS
    for (const col of ['parent TEXT', 'added INTEGER', 'photo TEXT']) { try { sql.exec(`ALTER TABLE builds ADD COLUMN ${col}`); } catch { /* already there */ } }
    const toBuild = (r: Record<string, SqlStorageValue>): BuildRow => ({
      id: String(r.id), plot: Number(r.plot), name: String(r.name), prompt: String(r.prompt), bricks: JSON.parse(String(r.bricks)),
      status: String(r.status) as Status, visitor: String(r.visitor), createdAt: String(r.created_at),
      ...(r.parent ? { parent: String(r.parent), added: Number(r.added ?? 0) } : {}),
      ...(r.has_photo || r.photo ? { hasPhoto: true } : {}),
    });
    // the Riddle Hunt: one set of riddles per Fiji day, and how many times each day was asked for
    sql.exec('CREATE TABLE IF NOT EXISTS riddle_days (day TEXT PRIMARY KEY, riddles TEXT NOT NULL, made_at TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS riddle_tries (day TEXT PRIMARY KEY, n INTEGER NOT NULL)');
    // Noqu Tower: one row, how far everyone has got
    sql.exec('CREATE TABLE IF NOT EXISTS tower (id INTEGER PRIMARY KEY, floors INTEGER NOT NULL, loads INTEGER NOT NULL, pallets INTEGER NOT NULL)');
    // the Noqublox Vote: the roll (who has voted, as hashes) and the counts, never joined up
    sql.exec('CREATE TABLE IF NOT EXISTS vote_roll (voter TEXT PRIMARY KEY, visitor TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS vote_counts (ballot INTEGER NOT NULL, choice INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ballot, choice))');
    const toRiddleDay = (r: Record<string, SqlStorageValue>): RiddleDayRow => ({ day: String(r.day), riddles: JSON.parse(String(r.riddles)), madeAt: String(r.made_at) });
    const toRow = (r: Record<string, SqlStorageValue>): Row => ({
      id: String(r.id), name: String(r.name), look: JSON.parse(String(r.look)), status: String(r.status) as Status, createdAt: String(r.created_at), keyHash: String(r.key_hash),
    });
    this.store = {
      insert: (r) => { sql.exec('INSERT INTO characters (id, name, look, status, created_at, key_hash) VALUES (?, ?, ?, ?, ?, ?)', r.id, r.name, JSON.stringify(r.look), r.status, r.createdAt, r.keyHash); },
      get: (id) => { const rows = sql.exec('SELECT * FROM characters WHERE id = ?', id).toArray(); return rows.length ? toRow(rows[0]) : undefined; },
      list: (s, n) => sql.exec('SELECT * FROM characters WHERE status = ? ORDER BY created_at DESC LIMIT ?', s, n).toArray().map(toRow),
      count: (s) => Number(sql.exec('SELECT COUNT(*) AS n FROM characters WHERE status = ?', s).one().n),
      setStatus: (id, s) => sql.exec('UPDATE characters SET status = ? WHERE id = ?', s, id).rowsWritten > 0,
      remove: (id) => sql.exec('DELETE FROM characters WHERE id = ?', id).rowsWritten > 0,
      update: (id, name, look, s) => sql.exec('UPDATE characters SET name = ?, look = ?, status = ? WHERE id = ?', name, JSON.stringify(look), s, id).rowsWritten > 0,
      bump: (v, day) => {
        sql.exec('DELETE FROM visits WHERE day < ?', day);
        sql.exec('INSERT INTO visits (visitor, day, n) VALUES (?, ?, 1) ON CONFLICT (visitor, day) DO UPDATE SET n = n + 1', v, day);
        return Number(sql.exec('SELECT n FROM visits WHERE visitor = ? AND day = ?', v, day).one().n);
      },
      addReport: (r) => { sql.exec('INSERT INTO reports (id, created_at, reporter, target, label, family, why, lines) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', r.id, r.createdAt, r.reporter, r.target, r.label, r.family ?? null, r.why, JSON.stringify(r.lines)); },
      listReports: (n) => sql.exec('SELECT * FROM reports ORDER BY created_at DESC LIMIT ?', n).toArray().map(toReport),
      countReports: () => Number(sql.exec('SELECT COUNT(*) AS n FROM reports').one().n),
      removeReport: (id) => sql.exec('DELETE FROM reports WHERE id = ?', id).rowsWritten > 0,
      ban: (b) => { sql.exec('INSERT INTO bans (visitor, until, reason, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (visitor) DO UPDATE SET until = excluded.until, reason = excluded.reason, created_at = excluded.created_at', b.visitor, b.until, b.reason, b.createdAt); },
      unban: (v) => sql.exec('DELETE FROM bans WHERE visitor = ?', v).rowsWritten > 0,
      listBans: (now) => { sql.exec('DELETE FROM bans WHERE until <= ?', now); return sql.exec('SELECT * FROM bans ORDER BY created_at DESC').toArray().map(toBan); },
      addBuild: (b) => { sql.exec('INSERT INTO builds (id, plot, name, prompt, bricks, status, visitor, created_at, parent, added, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', b.id, b.plot, b.name, b.prompt, JSON.stringify(b.bricks), b.status, b.visitor, b.createdAt, b.parent ?? null, b.added ?? null, b.photo ?? null); },
      buildPhoto: (id) => { const rows = sql.exec('SELECT photo FROM builds WHERE id = ?', id).toArray(); return rows.length && rows[0].photo ? String(rows[0].photo) : undefined; },
      getBuild: (id) => { const rows = sql.exec('SELECT * FROM builds WHERE id = ?', id).toArray(); return rows.length ? toBuild(rows[0]) : undefined; },
      // (not the photos themselves: they can be big, and are fetched one at a time with buildPhoto)
      listBuilds: (s, n) => sql.exec('SELECT id, plot, name, prompt, bricks, status, visitor, created_at, parent, added, photo IS NOT NULL AS has_photo FROM builds WHERE status = ? ORDER BY created_at DESC LIMIT ?', s, n).toArray().map(toBuild),
      countBuilds: (s) => Number(sql.exec('SELECT COUNT(*) AS n FROM builds WHERE status = ?', s).one().n),
      approveBuild: (id) => {
        const rows = sql.exec('SELECT plot FROM builds WHERE id = ?', id).toArray();
        if (!rows.length) return false;
        sql.exec("DELETE FROM builds WHERE plot = ? AND status = 'approved'", Number(rows[0].plot));
        sql.exec("UPDATE builds SET status = 'approved', photo = NULL WHERE id = ?", id);
        return true;
      },
      removeBuild: (id) => sql.exec('DELETE FROM builds WHERE id = ?', id).rowsWritten > 0,
      getRiddleDay: (day) => { const rows = sql.exec('SELECT * FROM riddle_days WHERE day = ?', day).toArray(); return rows.length ? toRiddleDay(rows[0]) : undefined; },
      putRiddleDay: (r) => { sql.exec('INSERT INTO riddle_days (day, riddles, made_at) VALUES (?, ?, ?) ON CONFLICT (day) DO UPDATE SET riddles = excluded.riddles, made_at = excluded.made_at', r.day, JSON.stringify(r.riddles), r.madeAt); },
      listRiddleDays: (n) => sql.exec('SELECT * FROM riddle_days ORDER BY day DESC LIMIT ?', n).toArray().map(toRiddleDay),
      removeRiddleDay: (day) => sql.exec('DELETE FROM riddle_days WHERE day = ?', day).rowsWritten > 0,
      dropRiddleDays: (before) => { sql.exec('DELETE FROM riddle_days WHERE day < ?', before); sql.exec('DELETE FROM riddle_tries WHERE day < ?', before); },
      getTower: () => { const rows = sql.exec('SELECT floors, loads, pallets FROM tower WHERE id = 1').toArray(); return rows.length ? { floors: Number(rows[0].floors), loads: Number(rows[0].loads), pallets: Number(rows[0].pallets) } : undefined; },
      putTower: (t) => { sql.exec('INSERT INTO tower (id, floors, loads, pallets) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET floors = excluded.floors, loads = excluded.loads, pallets = excluded.pallets', t.floors, t.loads, t.pallets); },
      hasVoted: (v) => sql.exec('SELECT 1 FROM vote_roll WHERE voter = ?', v).toArray().length > 0,
      countVoters: (visitor) => Number((visitor === undefined ? sql.exec('SELECT COUNT(*) AS n FROM vote_roll') : sql.exec('SELECT COUNT(*) AS n FROM vote_roll WHERE visitor = ?', visitor)).one().n),
      castVote: (v, visitor, picks) => {
        sql.exec('INSERT INTO vote_roll (voter, visitor) VALUES (?, ?)', v, visitor);
        picks.forEach((p, i) => sql.exec('INSERT INTO vote_counts (ballot, choice, n) VALUES (?, ?, 1) ON CONFLICT (ballot, choice) DO UPDATE SET n = n + 1', i, p));
      },
      voteCounts: () => {
        const out = noVotes();
        for (const r of sql.exec('SELECT ballot, choice, n FROM vote_counts').toArray()) { const row = out[Number(r.ballot)]; if (row && Number(r.choice) < row.length) row[Number(r.choice)] = Number(r.n); }
        return out;
      },
      riddleTry: (day) => {
        sql.exec('INSERT INTO riddle_tries (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1', day);
        return Number(sql.exec('SELECT n FROM riddle_tries WHERE day = ?', day).one().n);
      },
    };

    // the riddle brain's daily alarm (see alarm()): set the first one when this server first wakes up with the brain switched on
    if (env.RIDDLES) {
      void ctx.blockConcurrencyWhile(async () => {
        try { if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + 60_000); } catch (e) { console.error('riddle alarm:', (e as Error).message); }
      });
    }

    // the shared world; "ping" gets "pong" from the platform, without waking it up
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.world = new World({
      now: () => Date.now(),
      random,
      approvedName: (id, key) => approvedName(this.store, sha256, id, key),
      isBanned: (v) => isBanned(this.store, v, new Date()),
      report: (r) => {
        if (this.store.countReports() >= LIMITS.maxReports) return false;
        this.store.addReport({ id: random(9), createdAt: new Date().toISOString(), ...r });
        return true;
      },
      later: (fn, ms) => { setTimeout(fn, ms); },
      lastPing: (c) => this.ctx.getWebSocketAutoResponseTimestamp((c as SocketConn).ws)?.getTime() ?? null,
    });
    // after a sleep, everyone still connected is put back where they were
    for (const ws of ctx.getWebSockets()) this.world.restore(this.conn(ws), ws.deserializeAttachment() as Saved);
  }

  private conn(ws: WebSocket): SocketConn {
    let c = this.conns.get(ws);
    if (!c) {
      c = {
        ws,
        send: (s) => ws.send(s),
        close: (code, reason) => { try { ws.close(code, reason); } catch { /* already closed */ } },
        save: (s) => ws.serializeAttachment(s),
      };
      this.conns.set(ws, c);
    }
    return c;
  }

  private riddleBusy = new Map<string, Promise<boolean>>();
  private riddleLast = new Map<string, number>();

  /**
   * Write a day's riddles with Loma's brain, one try at a time. 'game' (a player came and there were none): not more
   * often than RIDDLE_DAY.retryMs; 'alarm': straight away; both stop after RIDDLE_DAY.maxTries a day. 'admin': LvTS asked.
   */
  private riddlesFor(day: string, why: 'game' | 'alarm' | 'admin'): Promise<boolean> {
    const brain = this.env.RIDDLES;
    if (!brain) return Promise.resolve(false);
    const busy = this.riddleBusy.get(day);
    if (busy) return busy;
    if (why === 'game' && Date.now() - (this.riddleLast.get(day) ?? 0) < RIDDLE_DAY.retryMs) return Promise.resolve(false);
    this.riddleLast.set(day, Date.now());
    const p = makeRiddleDay(this.store, (d, n, a) => brain.make(d, n, a), day, new Date(), why === 'admin')
      .catch((e) => { console.error('riddles:', (e as Error).message); return false; })
      .finally(() => this.riddleBusy.delete(day));
    this.riddleBusy.set(day, p);
    return p;
  }

  /** Every day at 6 pm in Fiji: write tomorrow's riddles (and today's, if they're missing). Not made: try again in an hour. */
  async alarm() {
    const now = Date.now(), today = fijiDay(new Date(now));
    await this.riddlesFor(today, 'alarm');
    const ok = await this.riddlesFor(addDays(today), 'alarm');
    await this.ctx.storage.setAlarm(ok ? nextMakeTime(now) : Math.min(now + 3600_000, nextMakeTime(now)));
  }

  /** A player arriving (the Worker has checked it's a WebSocket from the site, and added the hashed visitor id). */
  async fetch(req: Request): Promise<Response> {
    const visitor = req.headers.get('X-Visitor') ?? '';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    this.world.connect(this.conn(server), visitor);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === 'string') await this.world.message(this.conn(ws), message);
  }

  /** The player closed the connection: answer their close (so it ends cleanly), and they're out of the world. */
  async webSocketClose(ws: WebSocket) {
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    this.world.leave(this.conn(ws));
  }

  async webSocketError(ws: WebSocket) { this.world.leave(this.conn(ws)); }

  /** Called by the Worker for every request; answers with a status and a JSON string. */
  async call(method: string, path: string, body: unknown, visitor: string, authorization: string | null): Promise<{ status: number; json: string }> {
    const res = await handle(method, path, body, {
      store: this.store, now: new Date(), random, hash: sha256, visitor, adminToken: this.env.ADMIN_TOKEN, authorization,
      online: () => this.world.online(), onBan: (v) => this.world.kick(v),
      makeBricks: this.env.BRICKS ? (prompt, add, photo, big) => this.env.BRICKS!.build(prompt, add, photo, big) : undefined,
      announce: (msg) => this.world.announce(msg),
      wantRiddles: (day) => { void this.riddlesFor(day, 'game'); },
      remakeRiddles: this.env.RIDDLES ? (day) => this.riddlesFor(day, 'admin') : undefined,
    });
    return { status: res.status, json: JSON.stringify(res.body) };
  }
}

/** Players' accounts, their stars by day and their saved progress (accounts.ts), in a database of their own. */
export class Accounts extends DurableObject<Env> {
  private store: AccountStore;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, code_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, seen_at TEXT NOT NULL,
      carried INTEGER NOT NULL, save TEXT NOT NULL, ver INTEGER NOT NULL)`);
    sql.exec('CREATE INDEX IF NOT EXISTS accounts_new ON accounts (created_at)');
    sql.exec('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, account TEXT NOT NULL, at TEXT NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS sessions_of ON sessions (account, at)');
    sql.exec('CREATE TABLE IF NOT EXISTS star_days (account TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, day))');
    // what has been counted already, so nothing counts twice
    sql.exec('CREATE TABLE IF NOT EXISTS star_log (account TEXT NOT NULL, what TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (account, what))');
    // the star prize: who has reached it, in order (n). A winner's row stays even if the account goes, so the prize stays won.
    sql.exec('CREATE TABLE IF NOT EXISTS racers (n INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL UNIQUE, at TEXT NOT NULL, state TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS tries (what TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (what, day))');
    const toRow = (r: Record<string, SqlStorageValue>): AccountRow => ({
      id: String(r.id), name: String(r.name), codeHash: String(r.code_hash), createdAt: String(r.created_at), seenAt: String(r.seen_at),
      carried: Number(r.carried), save: String(r.save), ver: Number(r.ver),
    });
    const one = (q: string, ...v: SqlStorageValue[]) => { const rows = sql.exec(q, ...v).toArray(); return rows.length ? rows[0] : undefined; };
    this.store = {
      add: (a) => { sql.exec('INSERT INTO accounts (id, name, code_hash, created_at, seen_at, carried, save, ver) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', a.id, a.name, a.codeHash, a.createdAt, a.seenAt, a.carried, a.save, a.ver); },
      get: (id) => { const r = one('SELECT * FROM accounts WHERE id = ?', id); return r && toRow(r); },
      byCode: (h) => { const r = one('SELECT * FROM accounts WHERE code_hash = ?', h); return r && toRow(r); },
      list: (n) => sql.exec(`SELECT id, name, '' AS code_hash, created_at, seen_at, carried, '' AS save, ver,
        (SELECT COALESCE(SUM(n), 0) FROM star_days WHERE account = accounts.id) AS earned FROM accounts ORDER BY created_at DESC LIMIT ?`, n).toArray().map((r) => ({ ...toRow(r), earned: Number(r.earned) })),
      count: () => Number(sql.exec('SELECT COUNT(*) AS n FROM accounts').one().n),
      remove: (id) => {
        sql.exec("DELETE FROM racers WHERE account = ? AND state <> 'won'", id);
        for (const t of ['sessions', 'star_days', 'star_log']) sql.exec(`DELETE FROM ${t} WHERE account = ?`, id);
        return sql.exec('DELETE FROM accounts WHERE id = ?', id).rowsWritten > 0;
      },
      setCode: (id, h) => { sql.exec('UPDATE accounts SET code_hash = ? WHERE id = ?', h, id); },
      setSave: (id, save, ver) => { sql.exec('UPDATE accounts SET save = ?, ver = ? WHERE id = ?', save, ver, id); },
      seen: (id, at) => { sql.exec('UPDATE accounts SET seen_at = ? WHERE id = ?', at, id); },
      addSession: (t, account, at, keep) => {
        sql.exec('INSERT INTO sessions (token_hash, account, at) VALUES (?, ?, ?)', t, account, at);
        sql.exec('DELETE FROM sessions WHERE account = ? AND token_hash NOT IN (SELECT token_hash FROM sessions WHERE account = ? ORDER BY at DESC, rowid DESC LIMIT ?)', account, account, keep);
      },
      session: (t) => { const r = one('SELECT account FROM sessions WHERE token_hash = ?', t); return r && String(r.account); },
      dropSession: (t) => { sql.exec('DELETE FROM sessions WHERE token_hash = ?', t); },
      dropSessions: (id) => { sql.exec('DELETE FROM sessions WHERE account = ?', id); },
      days: (id) => sql.exec('SELECT day, n FROM star_days WHERE account = ? ORDER BY day', id).toArray().map((r) => ({ day: String(r.day), n: Number(r.n) })),
      once: (id, what, day) => {
        if (one('SELECT 1 FROM star_log WHERE account = ? AND what = ?', id, what)) return false;
        sql.exec('INSERT INTO star_log (account, what, day) VALUES (?, ?, ?)', id, what, day);
        return true;
      },
      addStars: (id, day, n) => { sql.exec('INSERT INTO star_days (account, day, n) VALUES (?, ?, ?) ON CONFLICT (account, day) DO UPDATE SET n = n + excluded.n', id, day, n); },
      forget: (id, day) => { sql.exec("DELETE FROM star_log WHERE account = ? AND day < ? AND what NOT LIKE 'pet:%'", id, day); },
      reached: (id, at) => { sql.exec("INSERT INTO racers (account, at, state) SELECT ?, ?, 'waiting' WHERE NOT EXISTS (SELECT 1 FROM racers WHERE account = ?)", id, at, id); },
      racers: () => sql.exec('SELECT account, at, state FROM racers ORDER BY n').toArray().map((r) => ({ account: String(r.account), at: String(r.at), state: String(r.state) as RacerState })),
      setRacer: (id, state) => { sql.exec('UPDATE racers SET state = ? WHERE account = ?', state, id); },
      tries: (k, day) => Number(one('SELECT n FROM tries WHERE what = ? AND day = ?', k, day)?.n ?? 0),
      bump: (k, day) => {
        sql.exec('DELETE FROM tries WHERE day < ?', day);
        sql.exec('INSERT INTO tries (what, day, n) VALUES (?, ?, 1) ON CONFLICT (what, day) DO UPDATE SET n = n + 1', k, day);
        return Number(sql.exec('SELECT n FROM tries WHERE what = ? AND day = ?', k, day).one().n);
      },
    };
  }

  async call(method: string, path: string, body: unknown, visitor: string, authorization: string | null): Promise<{ status: number; json: string }> {
    const res = await handleAccount(method, path, body, {
      store: this.store, now: new Date(), random, bytes: (n) => crypto.getRandomValues(new Uint8Array(n)), hash: sha256,
      visitor, authorization, isAdmin: isAdminKey(this.env.ADMIN_TOKEN, authorization),
    });
    return { status: res.status, json: JSON.stringify(res.body) };
  }
}
