// The LvTS Chess hub: open challenges (the lobby), games between two players,
// and every move checked with the site's own chess rules (src/lib/chess.ts).
// Plain TypeScript with no Cloudflare parts, so it can be tested
// (test/hub.test.ts); index.ts connects it to a Durable Object and WebSockets.
//
// Messages are JSON over one WebSocket per browser tab.
//   from the player                        what happens
//   { t:'lobby' }                          get the open challenges (and updates)
//   { t:'peek', code }                     who made a game, before accepting its link
//   { t:'create', name, public, color }    make a game: public = shown in the lobby,
//                                          otherwise only reachable by its link
//   { t:'join', code, name }               take the empty seat of a game
//   { t:'rejoin', code, token }            come back to your seat (after a reload)
//   { t:'move', move:'e2e4' }              a move in your game (e7e8q promotes)
//   { t:'resign' } { t:'draw' }            resign; offer a draw, or accept one offered
//   { t:'rematch' }                        after a game: when both ask, colours swap
//   { t:'cancel' }                         take back your open challenge
//   { t:'leave' }                          stop watching your game (you can rejoin)
//   from the hub
//   { t:'lobby', open:[{code,name,color}], online }
//   { t:'joined', code, color, token? }    your seat (keep the token to rejoin)
//   { t:'game', code, white, black, moves, result, drawOffer, rematch, next, public }
//   { t:'peek', code, name, color, open }  (color = the seat you'd get)
//   { t:'error', message }

import {
  outcome, other, parseMove, newGame, replay, findMove, validName,
  type Side,
} from '../../../src/lib/chess.ts';

export interface Seat { name: string; tokenHash: string; visitor: string }

export interface Game {
  code: string;
  public: boolean;
  createdAt: number;
  updatedAt: number;
  white: Seat | null;
  black: Seat | null;
  /** The colour of whoever made the game (their seat is filled from the start). */
  creator: Side;
  /** Moves as "e2e4", "e7e8q". */
  moves: string[];
  result: { winner: Side | null; reason: string } | null;
  drawOffer: Side | null;
  rematch: { w: boolean; b: boolean };
  /** The rematch's code, once both asked for one. */
  next: string | null;
}

export interface Store {
  list(): Promise<Game[]>;
  put(g: Game): Promise<void>;
  delete(code: string): Promise<void>;
}

/** One browser tab's connection. */
export interface Conn {
  send(s: string): void;
  close(code: number, reason: string): void;
  /** Keeps what the hub knows about this connection, so it survives the server sleeping. */
  save(s: Saved): void;
}

export interface Saved { visitor: string; code: string | null; color: Side | null; lobby: boolean }

export interface Deps {
  now(): number;
  /** Random URL-safe text of about `bytes` bytes. */
  random(bytes: number): string;
  hash(s: string): Promise<string>;
  store: Store;
}

export const LIMITS = {
  maxConnections: 300,
  maxGames: 2000,
  /** Open challenges one visitor can have at once. */
  openPerVisitor: 3,
  /** New games one visitor can make per hour. */
  createsPerHour: 30,
  maxMessage: 600,
  /** Messages per connection per 10 seconds. */
  burst: 40,
  maxMoves: 600,
  openTtl: 24 * 3600_000,
  finishedTtl: 3 * 24 * 3600_000,
  idleTtl: 14 * 24 * 3600_000,
};

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // no l/1/i/o/0, easy to read out

interface State extends Saved { conn: Conn; recent: number[] }

export class Hub {
  private deps: Deps;
  private games = new Map<string, Game>();
  private loaded: Promise<void> | null = null;
  private conns = new Map<Conn, State>();
  private creates = new Map<string, number[]>();

  constructor(deps: Deps) { this.deps = deps; }

  private load(): Promise<void> {
    this.loaded ??= (async () => {
      for (const g of await this.deps.store.list()) this.games.set(g.code, g);
      await this.cleanup();
    })();
    return this.loaded;
  }

  /** Forgets old games: open challenges after a day, finished games after 3 days, idle games after 2 weeks. */
  private async cleanup() {
    const now = this.deps.now();
    for (const g of [...this.games.values()]) {
      const age = now - g.updatedAt;
      const stale = (isOpen(g) && age > LIMITS.openTtl) || (g.result && age > LIMITS.finishedTtl) || age > LIMITS.idleTtl;
      if (stale) { this.games.delete(g.code); await this.deps.store.delete(g.code); }
    }
  }

  online() { return this.conns.size; }

  connect(conn: Conn, visitor: string) {
    if (this.conns.size >= LIMITS.maxConnections) {
      conn.send(JSON.stringify({ t: 'error', message: 'Chess is very busy right now. Please try again in a minute.' }));
      conn.close(1013, 'busy');
      return;
    }
    const s: State = { conn, visitor, code: null, color: null, lobby: false, recent: [] };
    this.conns.set(conn, s);
    this.persist(s);
  }

  /** After the server slept: put a connection back as it was. */
  restore(conn: Conn, saved: Saved | null) {
    this.conns.set(conn, { conn, recent: [], visitor: saved?.visitor ?? '', code: saved?.code ?? null, color: saved?.color ?? null, lobby: !!saved?.lobby });
  }

  async leave(conn: Conn) {
    const s = this.conns.get(conn);
    if (!s) return;
    this.conns.delete(conn);
    await this.load();
    // An open public challenge disappears from the lobby while its maker is away.
    const g = s.code ? this.games.get(s.code) : null;
    if (g && isOpen(g) && g.public) this.sendLobbyToAll();
    else if (g) this.broadcastGame(g); // the other player sees them go offline
  }

  async message(conn: Conn, text: string) {
    const s = this.conns.get(conn);
    if (!s) return;
    const now = this.deps.now();
    s.recent = s.recent.filter((t) => now - t < 10_000);
    s.recent.push(now);
    if (s.recent.length > LIMITS.burst) return this.err(s, 'Slow down a little.');
    if (text.length > LIMITS.maxMessage) return this.err(s, 'Message too big.');
    let m: Record<string, unknown>;
    try { m = JSON.parse(text); } catch { return this.err(s, 'Bad message.'); }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return this.err(s, 'Bad message.');
    await this.load();

    switch (m.t) {
      case 'lobby': s.lobby = true; this.persist(s); return this.sendLobby(s);
      case 'peek': return this.peek(s, m);
      case 'create': return this.create(s, m);
      case 'join': return this.join(s, m);
      case 'rejoin': return this.rejoin(s, m);
      case 'move': return this.move(s, m);
      case 'resign': return this.resign(s);
      case 'draw': return this.draw(s);
      case 'rematch': return this.rematch(s);
      case 'cancel': return this.cancel(s);
      case 'leave': return this.detach(s);
      default: return this.err(s, 'Unknown message.');
    }
  }

  /* ---------- the lobby ---------- */

  /** Public challenges whose maker is here now, newest first. */
  private openList() {
    const out: { code: string; name: string; color: Side; age: number }[] = [];
    const now = this.deps.now();
    for (const g of this.games.values()) {
      if (!isOpen(g) || !g.public || !this.seatOnline(g, g.creator)) continue;
      out.push({ code: g.code, name: seat(g, g.creator)!.name, color: g.creator, age: Math.round((now - g.createdAt) / 1000) });
    }
    return out.sort((a, b) => a.age - b.age).slice(0, 50);
  }

  private sendLobby(s: State) { this.send(s, { t: 'lobby', open: this.openList(), online: this.conns.size }); }

  private sendLobbyToAll() {
    const msg = JSON.stringify({ t: 'lobby', open: this.openList(), online: this.conns.size });
    for (const s of this.conns.values()) if (s.lobby) s.conn.send(msg);
  }

  /* ---------- making and joining games ---------- */

  private async create(s: State, m: Record<string, unknown>) {
    if (!validName(m.name)) return this.err(s, 'Pick a name with the dice button.');
    const now = this.deps.now();
    const recent = (this.creates.get(s.visitor) ?? []).filter((t) => now - t < 3600_000);
    if (recent.length >= LIMITS.createsPerHour) return this.err(s, 'That’s a lot of new games. Please wait a while.');
    const mine = [...this.games.values()].filter((g) => isOpen(g) && seat(g, g.creator)?.visitor === s.visitor);
    if (mine.length >= LIMITS.openPerVisitor) return this.err(s, 'You already have open challenges. Cancel one first.');
    await this.cleanup();
    if (this.games.size >= LIMITS.maxGames) return this.err(s, 'Too many games right now. Please try again later.');

    const color: Side = m.color === 'w' || m.color === 'b' ? m.color : (this.deps.random(1).charCodeAt(0) % 2 ? 'w' : 'b');
    let code = '';
    do code = this.newCode(); while (this.games.has(code));
    const token = this.deps.random(18);
    const me: Seat = { name: m.name, tokenHash: await this.deps.hash(token), visitor: s.visitor };
    const g: Game = {
      code, public: m.public === true, createdAt: now, updatedAt: now,
      white: color === 'w' ? me : null, black: color === 'b' ? me : null, creator: color,
      moves: [], result: null, drawOffer: null, rematch: { w: false, b: false }, next: null,
    };
    recent.push(now);
    this.creates.set(s.visitor, recent);
    await this.save(g);
    this.attach(s, g, color);
    this.send(s, { t: 'joined', code, color, token });
    this.broadcastGame(g);
    if (g.public) this.sendLobbyToAll();
  }

  private async join(s: State, m: Record<string, unknown>) {
    const g = typeof m.code === 'string' ? this.games.get(m.code) : undefined;
    if (!g) return this.err(s, 'That game wasn’t found. It may have been cancelled or finished long ago.');
    if (!isOpen(g)) return this.err(s, 'Someone already took that seat.');
    if (!validName(m.name)) return this.err(s, 'Pick a name with the dice button.');
    const color = other(g.creator);
    const token = this.deps.random(18);
    const me: Seat = { name: m.name, tokenHash: await this.deps.hash(token), visitor: s.visitor };
    if (color === 'w') g.white = me; else g.black = me;
    g.updatedAt = this.deps.now();
    await this.save(g);
    this.attach(s, g, color);
    this.send(s, { t: 'joined', code: g.code, color, token });
    this.broadcastGame(g);
    if (g.public) this.sendLobbyToAll();
  }

  private peek(s: State, m: Record<string, unknown>) {
    const g = typeof m.code === 'string' ? this.games.get(m.code) : undefined;
    if (!g) return this.err(s, 'That game wasn’t found. It may have been cancelled or finished long ago.', 'gone');
    this.send(s, { t: 'peek', code: g.code, name: seat(g, g.creator)!.name, color: other(g.creator), open: isOpen(g) });
  }

  private async rejoin(s: State, m: Record<string, unknown>) {
    const g = typeof m.code === 'string' ? this.games.get(m.code) : undefined;
    if (!g || typeof m.token !== 'string') return this.err(s, 'That game wasn’t found.', 'gone');
    const h = await this.deps.hash(m.token);
    const color: Side | null = g.white?.tokenHash === h ? 'w' : g.black?.tokenHash === h ? 'b' : null;
    if (!color) return this.err(s, 'That isn’t your seat.', 'gone');
    this.attach(s, g, color);
    this.send(s, { t: 'joined', code: g.code, color });
    this.broadcastGame(g);
    if (isOpen(g) && g.public) this.sendLobbyToAll();
  }

  private async cancel(s: State) {
    const g = this.mine(s);
    if (!g || !isOpen(g) || s.color !== g.creator) return this.err(s, 'There’s no open challenge to cancel.');
    this.games.delete(g.code);
    await this.deps.store.delete(g.code);
    for (const o of this.conns.values()) if (o.code === g.code) { o.code = null; o.color = null; this.persist(o); }
    this.send(s, { t: 'cancelled', code: g.code });
    if (g.public) this.sendLobbyToAll();
  }

  private detach(s: State) {
    const g = this.mine(s);
    s.code = null; s.color = null;
    this.persist(s);
    if (g) { if (isOpen(g) && g.public) this.sendLobbyToAll(); else this.broadcastGame(g); }
  }

  /* ---------- playing ---------- */

  private async move(s: State, m: Record<string, unknown>) {
    const g = this.mine(s);
    if (!g || !s.color) return this.err(s, 'You’re not in a game.');
    if (isOpen(g)) return this.err(s, 'Wait for someone to join.');
    if (g.result) return this.err(s, 'This game is over.');
    if (g.moves.length >= LIMITS.maxMoves) return this.err(s, 'This game is too long.');
    const played = replay({ start: newGame(), moves: g.moves });
    if (!played) return this.err(s, 'This game is broken.');
    if (played.state.turn !== s.color) return this.err(s, 'It’s not your turn.');
    const parsed = typeof m.move === 'string' ? parseMove(m.move) : null;
    const legal = parsed && findMove(played.state, parsed.from, parsed.to);
    if (!parsed || !legal) return this.err(s, 'That move isn’t allowed.', 'resync');
    const text = `${m.move}`.slice(0, 4) + (legal.promo ? parsed.promo.toLowerCase() : '');
    const after = replay({ start: newGame(), moves: [...g.moves, text] })!;
    g.moves.push(text);
    g.drawOffer = null;
    const o = outcome(after.state, after.seen);
    if (o.over) g.result = { winner: o.winner, reason: o.reason };
    g.updatedAt = this.deps.now();
    await this.save(g);
    this.broadcastGame(g);
  }

  private async resign(s: State) {
    const g = this.mine(s);
    if (!g || !s.color || isOpen(g) || g.result) return this.err(s, 'There’s no game to resign.');
    g.result = { winner: other(s.color), reason: 'resign' };
    g.updatedAt = this.deps.now();
    await this.save(g);
    this.broadcastGame(g);
  }

  private async draw(s: State) {
    const g = this.mine(s);
    if (!g || !s.color || isOpen(g) || g.result) return this.err(s, 'There’s no game to draw.');
    if (g.drawOffer === other(s.color)) { g.result = { winner: null, reason: 'agreed' }; g.drawOffer = null; }
    else g.drawOffer = s.color;
    g.updatedAt = this.deps.now();
    await this.save(g);
    this.broadcastGame(g);
  }

  private async rematch(s: State) {
    const g = this.mine(s);
    if (!g || !s.color || !g.result || !g.white || !g.black) return this.err(s, 'A rematch comes after a game.');
    if (g.next) return;
    g.rematch[s.color] = true;
    g.updatedAt = this.deps.now();
    if (g.rematch.w && g.rematch.b) {
      let code = '';
      do code = this.newCode(); while (this.games.has(code));
      const now = this.deps.now();
      // Colours swap; each player keeps their seat's secret.
      const n: Game = {
        code, public: false, createdAt: now, updatedAt: now, white: g.black, black: g.white, creator: 'w',
        moves: [], result: null, drawOffer: null, rematch: { w: false, b: false }, next: null,
      };
      g.next = code;
      await this.save(n);
      await this.save(g);
      for (const o of this.conns.values()) {
        if (o.code !== g.code || !o.color) continue;
        const color = other(o.color);
        this.attach(o, n, color);
        this.send(o, { t: 'joined', code, color, rematchOf: g.code });
      }
      this.broadcastGame(n);
      return;
    }
    await this.save(g);
    this.broadcastGame(g);
  }

  /* ---------- helpers ---------- */

  private mine(s: State): Game | null { return s.code ? this.games.get(s.code) ?? null : null; }

  private attach(s: State, g: Game, color: Side) {
    s.code = g.code; s.color = color;
    this.persist(s);
  }

  private seatOnline(g: Game, color: Side) {
    for (const s of this.conns.values()) if (s.code === g.code && s.color === color) return true;
    return false;
  }

  private view(g: Game) {
    const who = (c: Side) => { const st = seat(g, c); return st ? { name: st.name, online: this.seatOnline(g, c) } : null; };
    return {
      t: 'game', code: g.code, public: g.public, white: who('w'), black: who('b'), moves: g.moves,
      result: g.result, drawOffer: g.drawOffer, rematch: g.rematch, next: g.next,
    };
  }

  private broadcastGame(g: Game) {
    const msg = JSON.stringify(this.view(g));
    for (const s of this.conns.values()) if (s.code === g.code) s.conn.send(msg);
  }

  private async save(g: Game) { this.games.set(g.code, g); await this.deps.store.put(g); }

  private persist(s: State) { s.conn.save({ visitor: s.visitor, code: s.code, color: s.color, lobby: s.lobby }); }

  private newCode() {
    const raw = this.deps.random(12);
    let code = '';
    for (let i = 0; code.length < 6 && i < raw.length; i++) code += CODE_CHARS[raw.charCodeAt(i) % CODE_CHARS.length];
    return code.padEnd(6, 'x');
  }

  private send(s: State, msg: object) { s.conn.send(JSON.stringify(msg)); }
  private err(s: State, message: string, code?: string) { this.send(s, { t: 'error', message, ...(code ? { code } : {}) }); }
}

const seat = (g: Game, c: Side) => (c === 'w' ? g.white : g.black);
/** Waiting for a second player. */
export const isOpen = (g: Game) => !g.white || !g.black;
