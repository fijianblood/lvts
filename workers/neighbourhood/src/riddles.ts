// Today's riddles for Noqublox's Riddle Hunt: a new set every day in Fiji.
//
// Loma's riddle brain (workers/loma/src/riddles.ts) asks Claude to write them,
// then a second model answers each one without being told the answer; only the
// ones it gets right, and says suit children, are kept. The checks in this file
// are the last word (the server runs them before it stores a day's set, and the
// game runs them again), so only plain, friendly three-choice riddles with one
// right answer ever reach a child's screen.
// Shared by the server, Loma's Worker and the game.

import { looksPersonal, looksRude } from './chat.ts';

export interface DayRiddle { q: string; options: [string, string, string]; answer: 0 | 1 | 2 }

/** What Loma's riddle brain answers: riddles as written (checked here before use), or why there are none. */
export type RiddleReply = { ok: true; riddles: unknown } | { ok: false; why: 'busy' | 'failed' };

export const RIDDLE_DAY = {
  /** Riddles in a day's set: 4 for each of the 6 posts (a wrong answer moves a post on to its next one). */
  perDay: 24,
  /** How many the brain is asked to write (some are dropped by the checks). */
  ask: 36,
  /** Fewer than this get through the checks and the day isn't stored (it's tried again). */
  minKeep: 12,
  /** Earlier riddles the brain is shown so it doesn't repeat them. */
  avoid: 300,
  /** Days of riddles the server keeps. */
  keepDays: 60,
  /** When tomorrow's set is written: 06:00 UTC, 6 pm in Fiji, so LvTS can look it over on the admin page first. */
  makeHourUtc: 6,
  /** At least this long between two tries for one day (ms), and at most this many tries a day (each is a call to Claude). */
  retryMs: 20 * 60_000,
  maxTries: 6,
  qMin: 12, qMax: 180, optMax: 40,
} as const;

/** The date in Fiji ("2026-12-16"), whatever the device's own time zone. */
export function fijiDay(at: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Fiji', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    return new Date(at.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
  }
}

/** The day after (or `n` days after) a "YYYY-MM-DD" day. */
export function addDays(day: string, n = 1): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** The next time tomorrow's set is due to be written (always after `now`). */
export function nextMakeTime(now: number): number {
  const d = new Date(now);
  const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), RIDDLE_DAY.makeHourUtc);
  return at > now ? at : at + 86_400_000;
}

/** A riddle's words without case, spacing or punctuation, to spot the same riddle twice. */
export const riddleKey = (q: string) => q.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Letters, numbers, spaces and everyday punctuation only (no links, symbols or emoji). */
const PLAIN = /^[\p{L}\p{M}\p{N} .,!?'’‘"“”:;()\-–—&%/]+$/u;

function tidy(raw: unknown, min: number, max: number): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').replace(/\s+/g, ' ').trim();
  if (t.length < min || t.length > max || !PLAIN.test(t)) return null;
  if (looksRude(t) || looksPersonal(t)) return null;
  return t;
}

/** One riddle, tidied, or null if anything about it isn't right. */
export function cleanRiddle(raw: unknown): DayRiddle | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const q = tidy(r.q, RIDDLE_DAY.qMin, RIDDLE_DAY.qMax);
  if (!q || !q.includes('?')) return null;
  if (!Array.isArray(r.options) || r.options.length !== 3) return null;
  const options = r.options.map((o) => tidy(o, 1, RIDDLE_DAY.optMax));
  if (options.some((o) => !o)) return null;
  if (new Set(options.map((o) => riddleKey(o!))).size !== 3) return null;
  if (r.answer !== 0 && r.answer !== 1 && r.answer !== 2) return null;
  return { q, options: options as [string, string, string], answer: r.answer };
}

/** The good riddles from a list, without repeats or any of `avoid` (riddle keys), at most `max`. */
export function cleanRiddles(raw: unknown, avoid: Iterable<string> = [], max: number = RIDDLE_DAY.perDay): DayRiddle[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(avoid);
  const out: DayRiddle[] = [];
  for (const item of raw) {
    const r = cleanRiddle(item);
    if (!r) continue;
    const k = riddleKey(r.q);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

// ── The blind check (used by Loma's riddle brain) ─────────────────────────────
/** A riddle as the brain writes it: the right answer and two wrong ones. */
export interface Written { q: string; right: string; wrong1: string; wrong2: string }
/** What the checking model says about riddle number `n` (it was never told the answer). */
export interface Check { n: number; pick: number; oneRight: boolean; suitable: boolean }

/** Riddle number i with its answers in the order the checker sees them: the right one at place i % 3. */
export function forCheck(w: Written, i: number): DayRiddle {
  const answer = (i % 3) as 0 | 1 | 2;
  const wrong = [w.wrong1, w.wrong2];
  const options = [0, 1, 2].map((k) => (k === answer ? w.right : wrong.shift()!)) as [string, string, string];
  return { q: w.q, options, answer };
}

/** The riddles the checker got right on its own and said have one clear answer and suit children. */
export function keepChecked(written: readonly DayRiddle[], checks: unknown): DayRiddle[] {
  if (!Array.isArray(checks)) return [];
  const byN = new Map<number, Check>();
  for (const c of checks as Check[]) if (c && Number.isInteger(c.n) && !byN.has(c.n)) byN.set(c.n, c);
  return written.filter((r, n) => {
    const c = byN.get(n);
    return !!c && c.pick === r.answer && c.oneRight === true && c.suitable === true;
  });
}

// ── A day's set in the game ─────────────────────────────────────────────────────
/** A fixed shuffle of `n` places, the same on every device (so every child gets the same riddles on the same day). */
function fixedOrder(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = 20261216;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** `n` riddles from `bank` for a day: the next ones along a fixed shuffle, so days in a row don't share any until the bank runs out. */
export function bankForDay<T>(bank: readonly T[], day: string, n: number = RIDDLE_DAY.perDay): T[] {
  if (!bank.length) return [];
  const order = fixedOrder(bank.length);
  const dayNo = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const start = ((dayNo * n) % bank.length + bank.length) % bank.length;
  return Array.from({ length: Math.min(n, bank.length) }, (_, k) => bank[order[(start + k) % bank.length]]);
}

/** A day's riddles: the brain's new ones first, then the built-in ones for that day (no repeats). */
export function riddlesForDay(day: string, fresh: readonly DayRiddle[], bank: readonly DayRiddle[]): DayRiddle[] {
  const seen = new Set<string>();
  const out: DayRiddle[] = [];
  for (const r of [...fresh, ...bankForDay(bank, day)]) {
    const k = riddleKey(r.q);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

/** The riddle post `post` (of `posts`) asks on its `tries`th go today: post 1 starts with riddle 1, post 2 with riddle 2… */
export function postRiddle<T>(list: readonly T[], post: number, tries: number, posts = 6): T {
  return list[(post + posts * tries) % list.length];
}
