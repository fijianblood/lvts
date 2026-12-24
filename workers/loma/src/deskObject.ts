// The desk's home on Cloudflare: one Durable Object with its own small database and everyone's
// WebSockets. It sleeps when nobody is writing, and connections stay open while it does.

import { DurableObject } from 'cloudflare:workers';
import { Desk, type Conn, type Who } from './desk.ts';
import { b64url, makeVapid, pushEndpoint, sendPush, type VapidKeys } from './push.ts';

interface DeskEnv { ADMIN_TOKEN?: string }
const CONTACT = 'https://fijianblood.github.io/lvts/';
const DAY = 86_400_000;

export class LomaDesk extends DurableObject<DeskEnv> {
  private desk: Desk;
  private made = new WeakMap<WebSocket, Conn>();
  private keys?: Promise<VapidKeys>;

  constructor(ctx: DurableObjectState, env: DeskEnv) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY)');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.desk = new Desk({
      sql,
      now: () => Date.now(),
      random: (n) => b64url(crypto.getRandomValues(new Uint8Array(n))),
      hash: async (s) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
      adminKey: () => this.env.ADMIN_TOKEN,
      conns: () => ctx.getWebSockets().filter((w) => w.readyState === WebSocket.OPEN).map((w) => this.conn(w)),
      alert: () => ctx.waitUntil(this.alert()),
      vapid: async () => (await this.vapid()).publicKey,
      savePush: (sub) => { const e = pushEndpoint(sub); if (e) sql.exec('INSERT OR IGNORE INTO push (endpoint) VALUES (?)', e); return !!e; },
      dropPush: (e) => { sql.exec('DELETE FROM push WHERE endpoint = ?', e); },
    });
  }

  private setting(k: string, make: () => string): string {
    const had = this.ctx.storage.sql.exec('SELECT v FROM settings WHERE k = ?', k).toArray()[0];
    if (had) return String(had.v);
    const v = make();
    this.ctx.storage.sql.exec('INSERT INTO settings (k, v) VALUES (?, ?)', k, v);
    return v;
  }

  private vapid(): Promise<VapidKeys> {
    this.keys ??= (async () => {
      const had = this.ctx.storage.sql.exec("SELECT v FROM settings WHERE k = 'vapid'").toArray()[0];
      if (had) return JSON.parse(String(had.v)) as VapidKeys;
      const made = JSON.stringify(await makeVapid());
      return JSON.parse(this.setting('vapid', () => made)) as VapidKeys;
    })();
    return this.keys;
  }

  private async alert() {
    const keys = await this.vapid();
    await Promise.all(this.ctx.storage.sql.exec('SELECT endpoint FROM push').toArray().map(async (r) => {
      const e = String(r.endpoint);
      try { if (!(await sendPush(e, keys, CONTACT, Date.now()))) this.ctx.storage.sql.exec('DELETE FROM push WHERE endpoint = ?', e); } catch (x) { console.warn('desk alert:', (x as Error).message); }
    }));
  }

  private conn(ws: WebSocket): Conn {
    let c = this.made.get(ws);
    if (!c) {
      const saved = () => ws.deserializeAttachment() as { who: Who; at: number };
      c = {
        send: (s) => ws.send(s),
        close: (code, reason) => ws.close(code, reason),
        who: () => saved().who,
        set: (who) => ws.serializeAttachment({ who, at: Date.now() }),
        seenAt: () => Math.max(saved().at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0),
      };
      this.made.set(ws, c);
    }
    return c;
  }

  /** Someone connecting (index.ts has checked it is a WebSocket from the site). */
  async fetch(req: Request): Promise<Response> {
    // The address is only kept scrambled, with a salt that never leaves this server.
    const salt = this.setting('salt', () => b64url(crypto.getRandomValues(new Uint8Array(16))));
    const ip = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${req.headers.get('CF-Connecting-IP') ?? ''}`))).slice(0, 24);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const c = this.conn(server);
    c.set({ role: 'new', ip });
    this.desk.hello(c);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + DAY);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === 'string') await this.desk.message(this.conn(ws), message);
  }
  async webSocketClose(ws: WebSocket) {
    this.desk.left(this.conn(ws));
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
  }
  async webSocketError(ws: WebSocket) { this.desk.left(this.conn(ws)); }

  /** Once a day: old conversations are deleted. Stops when there is nothing left to look after. */
  async alarm() {
    if (this.desk.tidy() > 0) await this.ctx.storage.setAlarm(Date.now() + DAY);
  }
}
