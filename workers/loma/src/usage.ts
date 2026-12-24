// Keeps Loma's daily counts (limits.ts) in one Durable Object with its own SQLite database.
// Internet addresses are never stored: each is hashed with a random salt that is replaced
// every Fiji day, so yesterday's visitors can't be matched to today's.

import { DurableObject } from 'cloudflare:workers';
import { type UsageStore, addWeb, addressKey, fijiDay, take, webLeft } from './limits.ts';

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export class Usage extends DurableObject {
  private store: UsageStore;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as Cloudflare.Env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, key))');
    sql.exec('CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL)');
    this.store = {
      add: (day, key, n) => Number(sql.exec(
        'INSERT INTO counts (day, key, n) VALUES (?, ?, ?) ON CONFLICT (day, key) DO UPDATE SET n = n + excluded.n RETURNING n', day, key, n,
      ).one().n),
      get: (day, key) => Number(sql.exec('SELECT n FROM counts WHERE day = ? AND key = ?', day, key).toArray()[0]?.n ?? 0),
      dropBefore: (day) => {
        sql.exec('DELETE FROM counts WHERE day < ?', day);
        sql.exec('DELETE FROM salts WHERE day < ?', day);
      },
    };
  }

  private salt(day: string): string {
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)', day, crypto.randomUUID());
    return String(sql.exec('SELECT salt FROM salts WHERE day = ?', day).one().salt);
  }

  /** The scrambled address. */
  private async visitor(ip: string, now: Date): Promise<string> {
    const text = new TextEncoder().encode(`${this.salt(fijiDay(now))}|${addressKey(ip)}`);
    return hex(await crypto.subtle.digest('SHA-256', text)).slice(0, 24);
  }

  /** Counts one message or upload. `chat`: it may go ahead. `web`: it may look things up. */
  async start(ip: string): Promise<{ chat: boolean; web: boolean }> {
    const now = new Date();
    const who = await this.visitor(ip, now);
    return { chat: take(this.store, now, who), web: webLeft(this.store, now, who) };
  }

  /** Counts a question that used the web. */
  async usedWeb(ip: string, searches: number): Promise<void> {
    const now = new Date();
    addWeb(this.store, now, await this.visitor(ip, now), searches);
  }
}
