// Loma's desk: when a visitor asks for a person, LvTS joins the same chat from /loma-desk/.
// This file is the rules and the storage (SQL); deskObject.ts connects it to Cloudflare's
// WebSockets. No Worker imports, so test/desk.test.ts can run it on node's own SQLite.
//
// Messages are JSON over one WebSocket (GET /desk).
//   Visitor sends:  start {name, contact, transcript} | hello {id, key, since} | say {cid, text}
//                   | loma {cid, text} | photo {cid, name, data} | ask | typing | end
//   Staff send:     staff {key, name} | open {id} | join {id} | say {id, cid, text} | typing {id}
//                   | leave {id} (hand back to Loma) | end {id} | delete {id} | push {sub} | unpush {endpoint}
//   Server sends:   hi {staffOnline} | started {id, key, ...state} | state {status, agent, staffOnline, entries}
//                   | entry {entry, status, agent} | typing | gone | error {message}
//                   staff also: welcome {chats, vapid} | chat {chat} | log {id, entries} | removed {id}

export const DESK = {
  nameChars: 40, contactChars: 80, textChars: 4000, lomaChars: 12_000,
  transcript: 30, entries: 500, photos: 10,
  /** Characters of one photo as a data address (the page shrinks photos first). */
  photoChars: 700_000,
  /** Times one visitor (by scrambled internet address) can ask for a person in a day. */
  startsPerDay: 10,
  /** Messages one visitor can send in ten seconds. */
  burst: 15,
  /** Wrong admin keys from one address in ten minutes before it is refused. */
  badKeys: 8,
  /** Conversations are deleted this long after their last message. */
  keepMs: 7 * 86_400_000,
  /** A connection that hasn't pinged for this long doesn't count as someone at the desk. */
  freshMs: 80_000,
  minKey: 16,
};

export type Status = 'waiting' | 'live' | 'loma' | 'ended';
export interface Entry { seq: number; cid: string; from: 'visitor' | 'loma' | 'human' | 'note'; name?: string; text: string; photo?: string; at: number }
export interface ChatRow { id: string; name: string; contact: string; status: Status; agent: string; createdAt: number; updatedAt: number; last: string; online: boolean }

/** What a connection is, kept with the socket so it survives the server sleeping. */
export type Who = { role: 'new'; ip: string } | { role: 'visitor'; ip: string; id: string } | { role: 'staff'; ip: string; name: string };
export interface Conn { send(s: string): void; close(code: number, reason: string): void; who(): Who; set(w: Who): void; seenAt(): number }

type Val = string | number | null;
export interface Sql { exec(q: string, ...p: Val[]): { toArray(): Record<string, unknown>[] } }
export interface DeskIo {
  sql: Sql;
  now(): number;
  random(bytes: number): string;
  hash(s: string): Promise<string>;
  adminKey(): string | undefined;
  conns(): Conn[];
  /** Buzz LvTS's phones. */
  alert(): void;
  vapid(): Promise<string>;
  savePush(sub: unknown): boolean;
  dropPush(endpoint: string): void;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Text with control characters removed (line breaks kept when `multi`), trimmed and cut. */
export function clean(v: unknown, max: number, multi = false): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = v.replace(multi ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ');
  return s.trim().slice(0, max);
}
const PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export class Desk {
  private burst = new Map<string, number[]>();
  private bad = new Map<string, number[]>();
  private lastAlert = new Map<string, number>();
  private io: DeskIo;

  constructor(io: DeskIo) {
    this.io = io;
    const q = io.sql;
    q.exec(`CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL,
      status TEXT NOT NULL, agent TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
    q.exec(`CREATE TABLE IF NOT EXISTS entries (seq INTEGER PRIMARY KEY AUTOINCREMENT, chat TEXT NOT NULL, cid TEXT NOT NULL, sender TEXT NOT NULL,
      name TEXT, text TEXT NOT NULL, photo TEXT, at INTEGER NOT NULL)`);
    q.exec('CREATE UNIQUE INDEX IF NOT EXISTS entry_cid ON entries (chat, cid)');
    q.exec('CREATE TABLE IF NOT EXISTS starts (visitor TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (visitor, day))');
  }

  private rows(q: string, ...p: Val[]) { return this.io.sql.exec(q, ...p).toArray(); }

  private chat(id: string) {
    const r = this.rows('SELECT * FROM chats WHERE id = ?', id)[0];
    return r ? { id: String(r.id), keyHash: String(r.key_hash), name: String(r.name), contact: String(r.contact), status: String(r.status) as Status, agent: String(r.agent), createdAt: Number(r.created_at), updatedAt: Number(r.updated_at) } : undefined;
  }

  private entries(id: string, since = 0): Entry[] {
    return this.rows('SELECT * FROM entries WHERE chat = ? AND seq > ? ORDER BY seq', id, since).map((r) => this.toEntry(r));
  }
  private toEntry(r: Record<string, unknown>): Entry {
    return { seq: Number(r.seq), cid: String(r.cid), from: String(r.sender) as Entry['from'], ...(r.name ? { name: String(r.name) } : {}), text: String(r.text), ...(r.photo ? { photo: String(r.photo) } : {}), at: Number(r.at) };
  }

  private staff() { return this.io.conns().filter((c) => c.who().role === 'staff'); }
  private visitors(id: string) { return this.io.conns().filter((c) => { const w = c.who(); return w.role === 'visitor' && w.id === id; }); }
  staffOnline() { const t = this.io.now(); return this.staff().some((c) => t - c.seenAt() < DESK.freshMs); }

  private summary(id: string, gone?: Conn): ChatRow | undefined {
    const c = this.chat(id);
    if (!c) return undefined;
    const last = this.rows("SELECT text, photo IS NOT NULL AS pic FROM entries WHERE chat = ? AND sender != 'note' ORDER BY seq DESC LIMIT 1", id)[0];
    return { id, name: c.name, contact: c.contact, status: c.status, agent: c.agent, createdAt: c.createdAt, updatedAt: c.updatedAt, last: last ? (last.pic ? 'Sent a photo' : String(last.text).slice(0, 140)) : '', online: this.visitors(id).some((v) => v !== gone) };
  }

  private to(conns: Conn[], msg: unknown) {
    const s = JSON.stringify(msg);
    for (const c of conns) { try { c.send(s); } catch { /* it has gone */ } }
  }
  private tellStaff(id: string, gone?: Conn) { const chat = this.summary(id, gone); if (chat) this.to(this.staff(), { t: 'chat', chat }); }

  /** Adds a message and shows it to everyone in the chat. The same cid twice is one message (a resend after a dropped connection). */
  private add(id: string, e: { cid: string; from: Entry['from']; name?: string; text: string; photo?: string }): Entry {
    const now = this.io.now();
    const had = this.rows('SELECT * FROM entries WHERE chat = ? AND cid = ?', id, e.cid)[0];
    if (!had) {
      this.io.sql.exec('INSERT INTO entries (chat, cid, sender, name, text, photo, at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, e.cid, e.from, e.name ?? null, e.text, e.photo ?? null, now);
      this.io.sql.exec('UPDATE chats SET updated_at = ? WHERE id = ?', now, id);
    }
    const entry = had ? this.toEntry(had) : this.toEntry(this.rows('SELECT * FROM entries WHERE chat = ? AND cid = ?', id, e.cid)[0]);
    const c = this.chat(id)!;
    this.to(this.visitors(id), { t: 'entry', entry, status: c.status, agent: c.agent });
    if (!had) { this.to(this.staff(), { t: 'entry', id, entry }); this.tellStaff(id); }
    return entry;
  }
  private note(id: string, text: string) { this.add(id, { cid: `n${this.io.random(9)}`, from: 'note', text }); }
  private setStatus(id: string, status: Status, agent: string) { this.io.sql.exec('UPDATE chats SET status = ?, agent = ? WHERE id = ?', status, agent, id); }

  /** Phones buzz for a new request, and for a message nobody at the desk is there to see (at most once a minute per chat). */
  private buzz(id: string, always: boolean) {
    const now = this.io.now();
    if (!always && (this.staffOnline() || now - (this.lastAlert.get(id) ?? 0) < 60_000)) return;
    this.lastAlert.set(id, now);
    this.io.alert();
  }

  private limited(map: Map<string, number[]>, who: string, max: number, ms: number, count = true): boolean {
    const now = this.io.now();
    const list = (map.get(who) ?? []).filter((t) => now - t < ms);
    if (count && list.length < max) list.push(now);
    else if (list.length >= max) { map.set(who, list); return true; }
    map.set(who, list);
    return false;
  }

  hello(c: Conn) { this.to([c], { t: 'hi', staffOnline: this.staffOnline() }); }

  async message(c: Conn, raw: string): Promise<void> {
    const err = (message: string) => this.to([c], { t: 'error', message });
    let m: unknown;
    try { m = JSON.parse(raw); } catch { return err('That message could not be read.'); }
    if (!isObj(m) || typeof m.t !== 'string') return err('That message could not be read.');
    const w = c.who();
    if (w.role === 'new') return this.first(c, w, m, err);
    if (w.role === 'staff') return this.fromStaff(c, w, m, err);
    return this.fromVisitor(c, w, m, err);
  }

  private async first(c: Conn, w: Who, m: Record<string, unknown>, err: (s: string) => void) {
    if (m.t === 'start') {
      const name = clean(m.name, DESK.nameChars);
      if (!name) return err('Please type your name.');
      const day = Math.floor(this.io.now() / 86_400_000);
      this.io.sql.exec('DELETE FROM starts WHERE day < ?', day);
      this.io.sql.exec('INSERT INTO starts (visitor, day, n) VALUES (?, ?, 1) ON CONFLICT (visitor, day) DO UPDATE SET n = n + 1', w.ip, day);
      if (Number(this.rows('SELECT n FROM starts WHERE visitor = ? AND day = ?', w.ip, day)[0].n) > DESK.startsPerDay) return err('You have asked for a person many times today. Please message LvTS on WhatsApp instead.');
      const id = this.io.random(9), key = this.io.random(24), now = this.io.now();
      const keyHash = await this.io.hash(key);
      this.io.sql.exec('INSERT INTO chats (id, key_hash, name, contact, status, agent, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, keyHash, name, clean(m.contact, DESK.contactChars), 'waiting', '', now, now);
      const said = Array.isArray(m.transcript) ? m.transcript.slice(-DESK.transcript) : [];
      said.forEach((e, i) => {
        if (!isObj(e) || (e.from !== 'visitor' && e.from !== 'loma')) return;
        const text = clean(e.text, DESK.textChars, true);
        const at = typeof e.at === 'number' && e.at > 0 && e.at <= now ? Math.floor(e.at) : now;
        if (text) this.io.sql.exec('INSERT INTO entries (chat, cid, sender, name, text, photo, at) VALUES (?, ?, ?, NULL, ?, NULL, ?)', id, `t${i}`, e.from, text, at);
      });
      this.io.sql.exec('INSERT INTO entries (chat, cid, sender, name, text, photo, at) VALUES (?, ?, ?, NULL, ?, NULL, ?)', id, `n${this.io.random(9)}`, 'note', `${name} asked for a person`, now);
      c.set({ role: 'visitor', ip: w.ip, id });
      const seq = Number(this.rows('SELECT MAX(seq) AS s FROM entries WHERE chat = ?', id)[0].s);
      this.to([c], { t: 'started', id, key, status: 'waiting', agent: '', staffOnline: this.staffOnline(), seq });
      this.tellStaff(id);
      this.buzz(id, true);
      return;
    }
    if (m.t === 'hello') {
      const chat = typeof m.id === 'string' ? this.chat(m.id) : undefined;
      if (!chat || typeof m.key !== 'string' || (await this.io.hash(m.key)) !== chat.keyHash) return this.to([c], { t: 'gone' });
      c.set({ role: 'visitor', ip: w.ip, id: chat.id });
      const now = this.chat(chat.id) ?? chat;
      this.to([c], { t: 'state', status: now.status, agent: now.agent, staffOnline: this.staffOnline(), entries: this.entries(chat.id, typeof m.since === 'number' ? m.since : 0) });
      this.tellStaff(chat.id);
      return;
    }
    if (m.t === 'staff') {
      const real = this.io.adminKey();
      if (!real || real.length < DESK.minKey) return err('The desk has no admin key on the server yet.');
      if (this.limited(this.bad, w.ip, DESK.badKeys, 600_000, false)) return err('Too many wrong keys. Wait ten minutes and try again.');
      // Compared as hashes, so the time taken says nothing about the key.
      const [a, b] = await Promise.all([this.io.hash(typeof m.key === 'string' ? m.key : ''), this.io.hash(real)]);
      if (a !== b) { this.limited(this.bad, w.ip, DESK.badKeys, 600_000); return err('That admin key is not right.'); }
      c.set({ role: 'staff', ip: w.ip, name: clean(m.name, DESK.nameChars) || 'LvTS' });
      const chats = this.rows('SELECT id FROM chats ORDER BY updated_at DESC LIMIT 100').map((r) => this.summary(String(r.id))!);
      this.to([c], { t: 'welcome', chats, vapid: await this.io.vapid() });
      return;
    }
    err('Say hello first.');
  }

  private fromVisitor(c: Conn, w: Extract<Who, { role: 'visitor' }>, m: Record<string, unknown>, err: (s: string) => void) {
    const chat = this.chat(w.id);
    if (!chat) return this.to([c], { t: 'gone' });
    if (m.t === 'typing') return this.to(this.staff(), { t: 'typing', id: w.id });
    if (chat.status === 'ended') return this.to([c], { t: 'state', status: 'ended', agent: '', staffOnline: this.staffOnline(), entries: [] });
    if (m.t === 'end') { this.setStatus(w.id, 'ended', ''); return this.note(w.id, `${chat.name} ended the chat`); }
    if (m.t === 'ask') {
      if (chat.status !== 'loma') return;
      this.setStatus(w.id, 'waiting', '');
      this.note(w.id, `${chat.name} asked for a person`);
      return this.buzz(w.id, false);
    }
    if (m.t !== 'say' && m.t !== 'loma' && m.t !== 'photo') return err('That message could not be read.');
    const cid = clean(m.cid, 60);
    if (!cid) return err('That message could not be read.');
    const resend = this.rows('SELECT 1 AS x FROM entries WHERE chat = ? AND cid = ?', w.id, cid).length > 0;
    if (!resend) {
      if (this.limited(this.burst, w.id, DESK.burst, 10_000)) return this.to([c], { t: 'refused', cid, message: 'That was a lot of messages at once. Wait a moment and try again.' });
      if (Number(this.rows('SELECT COUNT(*) AS n FROM entries WHERE chat = ?', w.id)[0].n) >= DESK.entries) return this.to([c], { t: 'refused', cid, message: 'This chat is full. Please carry on with LvTS on WhatsApp.' });
    }
    if (m.t === 'photo') {
      const data = typeof m.data === 'string' ? m.data : '';
      if (data.length > DESK.photoChars || !PHOTO.test(data)) return this.to([c], { t: 'refused', cid, message: 'That photo could not be sent. Try a smaller one, or send it on WhatsApp.' });
      if (!resend && Number(this.rows('SELECT COUNT(*) AS n FROM entries WHERE chat = ? AND photo IS NOT NULL', w.id)[0].n) >= DESK.photos) return this.to([c], { t: 'refused', cid, message: `Only ${DESK.photos} photos fit in one chat. Please send more on WhatsApp.` });
      this.add(w.id, { cid, from: 'visitor', text: clean(m.name, 120) || 'Photo', photo: data });
    } else {
      const text = clean(m.text, m.t === 'loma' ? DESK.lomaChars : DESK.textChars, true);
      if (!text) return this.to([c], { t: 'refused', cid, message: 'That message was empty.' });
      this.add(w.id, { cid, from: m.t === 'loma' ? 'loma' : 'visitor', text });
    }
    if (!resend && m.t !== 'loma' && chat.status === 'live') this.buzz(w.id, false);
  }

  private fromStaff(c: Conn, w: Extract<Who, { role: 'staff' }>, m: Record<string, unknown>, err: (s: string) => void) {
    if (m.t === 'push') return this.io.savePush(m.sub) ? this.to([c], { t: 'pushed', on: true }) : err('This browser gave an alert address the desk does not know.');
    if (m.t === 'unpush') { this.io.dropPush(typeof m.endpoint === 'string' ? m.endpoint : ''); return this.to([c], { t: 'pushed', on: false }); }
    const id = typeof m.id === 'string' ? m.id : '';
    const chat = this.chat(id);
    if (!chat) return this.to([c], { t: 'removed', id });
    if (m.t === 'open') return this.to([c], { t: 'log', id, entries: this.entries(id) });
    if (m.t === 'typing') return chat.status === 'live' ? this.to(this.visitors(id), { t: 'typing' }) : undefined;
    if (m.t === 'join') {
      if (chat.status === 'ended') return err('The visitor has ended this chat.');
      if (chat.status === 'live') return;
      this.setStatus(id, 'live', w.name);
      return this.note(id, `${w.name} has joined the conversation`);
    }
    if (m.t === 'say') {
      const text = clean(m.text, DESK.textChars, true), cid = clean(m.cid, 60);
      if (!text || !cid) return err('That message was empty.');
      if (chat.status !== 'live') return this.to([c], { t: 'refused', id, cid, message: 'Join the chat first.' });
      this.add(id, { cid, from: 'human', name: w.name, text });
      return;
    }
    if (m.t === 'leave') {
      if (chat.status !== 'live') return;
      this.setStatus(id, 'loma', '');
      return this.note(id, `${chat.agent} has left. Loma is back to help`);
    }
    if (m.t === 'end') {
      if (chat.status === 'ended') return;
      this.setStatus(id, 'ended', '');
      return this.note(id, `${w.name} ended the chat`);
    }
    if (m.t === 'delete') { this.remove(id); return; }
    err('The desk does not know that action.');
  }

  private remove(id: string) {
    this.io.sql.exec('DELETE FROM entries WHERE chat = ?', id);
    this.io.sql.exec('DELETE FROM chats WHERE id = ?', id);
    this.to(this.visitors(id), { t: 'gone' });
    this.to(this.staff(), { t: 'removed', id });
  }

  /** A connection closed: LvTS sees that the visitor has gone. */
  left(c: Conn) { const w = c.who(); if (w.role === 'visitor') this.tellStaff(w.id, c); }

  /** Deletes conversations nobody has written in for a week. Returns how many are still kept. */
  tidy(): number {
    for (const r of this.rows('SELECT id FROM chats WHERE updated_at < ?', this.io.now() - DESK.keepMs)) this.remove(String(r.id));
    return Number(this.rows('SELECT COUNT(*) AS n FROM chats')[0].n);
  }
}
