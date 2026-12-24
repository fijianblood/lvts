// Keeps Loma's daily counts (limits.ts) in one Durable Object with its own SQLite database.
// Internet addresses are never stored: each is hashed with a random salt that is replaced
// every Fiji day, so yesterday's visitors can't be matched to today's.

import { DurableObject } from 'cloudflare:workers';
import { type UsageKind, type UsageStore, addSearches, addressKey, fijiDay, take } from './limits.ts';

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

  /** Counts one message, upload or web question; false when that address is over today's limit. */
  async take(ip: string, kind: UsageKind): Promise<boolean> {
    const now = new Date();
    const text = new TextEncoder().encode(`${this.salt(fijiDay(now))}|${addressKey(ip)}`);
    const visitor = hex(await crypto.subtle.digest('SHA-256', text)).slice(0, 24);
    return take(this.store, now, visitor, kind);
  }

  /** Counts web searches for the whole site; false once today's limit is reached. */
  async addSearches(n: number): Promise<boolean> {
    return addSearches(this.store, new Date(), n);
  }
}
