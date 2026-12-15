// Games in the shared world (explore mode), as plain data for the engine and
// collision.ts:
// - Hop & Climb: an obstacle course over a pool on the open lot behind the
//   Methodist Church. Hop the stepping stones, climb the brick steps, jump the
//   spinning bar, cross the beam and stand on the gold star's tower. Fall in the
//   water and you're back at the last checkpoint.
// - The Riddle Hunt: six "?" posts along McFarlane Road with children's riddles,
//   new ones every day.
// Every gap can be jumped at a walk, and every step up is at most three bricks,
// so the youngest players can finish it too.
import type { Solid } from './collision.ts';
import { heightAt } from './layout.ts';
import type { DayRiddle } from '../../../workers/neighbourhood/src/riddles.ts';

const STUD = 0.4, BRICK = 0.48;

/** The pool the course stands in. */
export const POOL = { x0: 128, x1: 154, z0: -44, z1: -10 };
/** The ground there (it's flat), and the brick row everything is built up from. */
export const GROUND = heightAt((POOL.x0 + POOL.x1) / 2, (POOL.z0 + POOL.z1) / 2);
const BASE = Math.ceil(GROUND / BRICK) * BRICK;

export type ColumnKind = 'start' | 'check' | 'finish' | 'gold';
export interface Column { x: number; z: number; w: number; d: number; bricks: number; color: string; kind?: ColumnKind }

/** Snap a part w studs wide so its edges fall on the stud grid (the studs then line up with its sides). */
const snap = (v: number, studs: number) => Math.round((v - (studs * STUD) / 2) / STUD) * STUD + (studs * STUD) / 2;
const col = (x: number, z: number, w: number, d: number, bricks: number, color: string, kind?: ColumnKind): Column => ({ x: snap(x, w), z: snap(z, d), w, d, bricks, color, kind });

export const COLUMNS: Column[] = [
  col(141, -8, 6, 6, 1, '#f2f2f2', 'start'),
  col(141, -11.4, 3, 3, 2, '#e8322b'),
  col(141, -14.2, 3, 3, 2, '#f5b400'),
  col(143.4, -16.4, 3, 3, 3, '#2f6fd8'),
  col(146.2, -19, 6, 6, 3, '#2fae4a', 'check'),
  col(146.2, -22.6, 4, 4, 5, '#e8322b'),
  col(143, -24.6, 4, 4, 7, '#f5b400'),
  col(143, -27.6, 4, 4, 9, '#2f6fd8'),
  col(138.4, -29.6, 12, 12, 10, '#f5b400'),
  col(133.2, -29.6, 6, 6, 10, '#2fae4a', 'check'),
  col(133.2, -34, 2, 10, 10, '#8e44ad'),
  col(133.2, -38.4, 6, 6, 11, '#ffffff', 'finish'),
  // the HARD course on from the finish (the kids, Dec 2026): blocks two studs wide, always up, no checkpoint, a gold trophy at the top
  col(136.4, -38.4, 2, 2, 12, '#111827'),
  col(138.8, -38.4, 2, 2, 13, '#dc2626'),
  col(141.2, -38.4, 2, 2, 14, '#111827'),
  col(143.6, -38.4, 2, 2, 15, '#dc2626'),
  col(146.0, -38.4, 2, 2, 16, '#111827'),
  col(148.4, -38.4, 2, 2, 17, '#dc2626'),
  col(150.8, -38.4, 2, 2, 18, '#111827'),
  col(150.8, -36.0, 2, 2, 19, '#dc2626'),
  col(150.8, -33.6, 2, 2, 20, '#111827'),
  col(150.8, -30.8, 4, 4, 21, '#d4a72c', 'gold'),
];
/** Stars for reaching the gold trophy, once a visit. */
export const HARD_STARS = 3;

export const columnTop = (c: Column) => BASE + c.bricks * BRICK;
export const columnRect = (c: Column) => ({ x0: c.x - (c.w * STUD) / 2, x1: c.x + (c.w * STUD) / 2, z0: c.z - (c.d * STUD) / 2, z1: c.z + (c.d * STUD) / 2 });
export const START = COLUMNS[0];

/** The spinning bar on the big yellow platform: jump it or it knocks you back. */
const SPIN = COLUMNS[8];
export const SPINNER = { x: SPIN.x, z: SPIN.z, top: columnTop(SPIN), half: 2.2, speed: 1.4 };

/** Where the bar is at time t (seconds): its angle about the hub. */
export const spinnerAngle = (t: number) => t * SPINNER.speed;

/** Does the bar at angle a hit someone of radius r standing at (x, z) on the platform? */
export function spinnerHits(x: number, z: number, r: number, a: number): boolean {
  const ex = Math.cos(a) * SPINNER.half, ez = -Math.sin(a) * SPINNER.half;
  const px = x - SPINNER.x, pz = z - SPINNER.z;
  const t = Math.max(-1, Math.min(1, (px * ex + pz * ez) / (SPINNER.half * SPINNER.half)));
  return Math.hypot(px - ex * t, pz - ez * t) < r + 0.15;
}

/** The arch over the way in, south of the start. */
export const ARCH = { z: snap(-5.4, 1), x: [snap(138.6, 1), snap(143.4, 1)], bricks: 7 };

export const inPool = (x: number, z: number) => x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1;

// ── the Riddle Hunt ────────────────────────────────────────────────────────
// A new set of riddles every day in Fiji: Loma's riddle brain writes them on the
// Neighbourhood server (workers/neighbourhood/src/riddles.ts), and the built-in
// ones (riddleBank.ts) fill the day when there are none. Every child gets the same
// riddle at the same post on the same day; a wrong answer shows the answer and the
// post moves on to its next riddle, and each post gives one star a day.
export { fijiDay, riddlesForDay, postRiddle, cleanRiddles, type DayRiddle } from '../../../workers/neighbourhood/src/riddles.ts';
export { RIDDLE_BANK as RIDDLES } from '../../../workers/neighbourhood/src/riddleBank.ts';
export type Riddle = DayRiddle;

/** A riddle's answers in a new order, and where the right one ended up. */
export function shuffleAnswers(r: Riddle, rand: () => number = Math.random): { options: string[]; answer: number } {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { options: order.map((k) => r.options[k]), answer: order.indexOf(r.answer) };
}

/** What you've done at the posts today, kept on this device: which posts are solved and how many riddles each has asked. */
export interface RiddleProgress { day: string; done: number[]; tries: number[] }
/** Today's progress from what was saved (a new day starts fresh). */
export function readProgress(raw: string | null, day: string, posts: number): RiddleProgress {
  const fresh: RiddleProgress = { day, done: [], tries: Array.from({ length: posts }, () => 0) };
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<RiddleProgress> | null;
    if (!v || v.day !== day || !Array.isArray(v.done) || !Array.isArray(v.tries)) return fresh;
    const ok = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
    return { day, done: [...new Set(v.done.filter((n) => ok(n, posts)))] as number[], tries: fresh.tries.map((_, i) => (ok(v.tries![i], 1000) ? (v.tries![i] as number) : 0)) };
  } catch { return fresh; }
}

/** How long (seconds) a post waits after a wrong answer before it asks its next riddle. */
export const RIDDLE_WAIT = 15;

/** The posts, on the verges of McFarlane Road: by the LvTS gate, toward the temple, the side road, the church, and past the lookout. */
export const RIDDLE_POSTS: { x: number; z: number }[] = [
  { x: 18, z: 20.6 }, { x: -6, z: 20.6 }, { x: 48, z: 20.6 }, { x: 96, z: 20.6 }, { x: 138, z: 33.8 }, { x: 180, z: 33.8 },
];
export const POST_BRICKS = 4;

/** Everything here you bump into or stand on, for collision.ts (explore mode only). */
export function gameSolids(): Solid[] {
  const out: Solid[] = COLUMNS.map((c) => ({ ...columnRect(c), top: columnTop(c) }));
  for (const x of ARCH.x) out.push({ x0: x - STUD / 2, x1: x + STUD / 2, z0: ARCH.z - STUD / 2, z1: ARCH.z + STUD / 2, top: BASE + ARCH.bricks * BRICK + 0.6 });
  out.push({ x0: SPINNER.x - 0.25, x1: SPINNER.x + 0.25, z0: SPINNER.z - 0.25, z1: SPINNER.z + 0.25, top: SPINNER.top + 0.62 });
  for (const p of RIDDLE_POSTS) {
    const base = Math.ceil(heightAt(p.x, p.z) / BRICK) * BRICK;
    out.push({ x0: p.x - STUD, x1: p.x + STUD, z0: p.z - STUD, z1: p.z + STUD, top: base + POST_BRICKS * BRICK + 1.0 });
  }
  return out;
}
