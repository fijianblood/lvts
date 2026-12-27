// LvTS Chess server: online games between visitors of the LvTS website.
// One Durable Object runs the lobby and all the games (hub.ts) and keeps them in
// its own storage, so a game survives a page reload or the server sleeping.
// It holds the players' WebSockets with Cloudflare's hibernation API, so it
// sleeps (and costs nothing) when nobody is playing.
//
// GET /        a health check
// GET /play    the WebSocket (only from the LvTS site): see hub.ts for the messages

import { DurableObject } from 'cloudflare:workers';
import { Hub, type Conn, type Game, type Saved } from './hub.ts';

export interface Env {
  CHESS: DurableObjectNamespace<ChessHub>;
  /** Comma-separated sites allowed to connect, if not the defaults below. */
  ALLOWED_ORIGINS?: string;
}

// The site's two homes (GitHub Pages and the "lvts" Worker on Cloudflare), its
// Cloudflare preview links, and local testing.
const DEFAULT_ORIGINS = ['https://fijianblood.github.io', 'https://lomavata.com.fj', 'https://www.lomavata.com.fj', 'https://lvts.lomavatatechfiji.workers.dev', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];
const PREVIEW = /^https:\/\/[a-z0-9-]+-lvts\.lomavatatechfiji\.workers\.dev$/;

export function allowedOrigin(origin: string | null, env: Pick<Env, 'ALLOWED_ORIGINS'>): boolean {
  if (!origin) return false;
  if (env.ALLOWED_ORIGINS) return env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(origin);
  return DEFAULT_ORIGINS.includes(origin) || PREVIEW.test(origin);
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = (bytes: number) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    if (url.pathname === '/' && req.method === 'GET') return json({ ok: true, service: 'lvts-chess' });
    if (url.pathname !== '/play') return json({ error: 'Not found.' }, 404);
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'WebSocket only.' }, 426);
    if (!allowedOrigin(req.headers.get('Origin'), env)) return json({ error: 'Not from this site.' }, 403);
    // Visitors are told apart (for the limits) by a hash of their address; the address isn't kept.
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
    const fwd = new Headers(req.headers);
    fwd.set('X-Visitor', (await sha256(`lvts-chess|${ip}`)).slice(0, 24));
    const stub = env.CHESS.get(env.CHESS.idFromName('chess'));
    return stub.fetch(new Request(req.url, { headers: fwd }));
  },
} satisfies ExportedHandler<Env>;

interface SocketConn extends Conn { ws: WebSocket }

export class ChessHub extends DurableObject<Env> {
  private hub: Hub;
  private conns = new WeakMap<WebSocket, SocketConn>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const storage = ctx.storage;
    this.hub = new Hub({
      now: () => Date.now(),
      random,
      hash: sha256,
      store: {
        list: async () => [...(await storage.list<Game>({ prefix: 'g:' })).values()],
        put: async (g) => { await storage.put(`g:${g.code}`, g); },
        delete: async (code) => { await storage.delete(`g:${code}`); },
      },
    });
    // "ping" gets "pong" from the platform without waking the server.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const ws of ctx.getWebSockets()) this.hub.restore(this.conn(ws), ws.deserializeAttachment() as Saved | null);
  }

  private conn(ws: WebSocket): SocketConn {
    let c = this.conns.get(ws);
    if (!c) {
      c = {
        ws,
        send: (s) => { try { ws.send(s); } catch { /* closing */ } },
        close: (code, reason) => { try { ws.close(code, reason); } catch { /* already closed */ } },
        save: (s) => { try { ws.serializeAttachment(s); } catch { /* closing */ } },
      };
      this.conns.set(ws, c);
    }
    return c;
  }

  async fetch(req: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    this.hub.connect(this.conn(server), req.headers.get('X-Visitor') ?? '');
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === 'string') await this.hub.message(this.conn(ws), message);
  }

  async webSocketClose(ws: WebSocket) {
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    await this.hub.leave(this.conn(ws));
  }

  async webSocketError(ws: WebSocket) { await this.hub.leave(this.conn(ws)); }
}
