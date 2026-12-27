// Swimming (Yash's idea, Dec 2026): in the public pool across McFarlane Road, and in the sea at Raiwai Beach, the
// lagoon at the south end of the map. Suva carries on across it: swim over, or cross where the real roads do (SEA_CROSSINGS).
// In the water you sink to your shoulders (only your head shows above it), go slower, and can't jump.
import type { Solid } from './collision.ts';
import { PLAN, footprint } from './raiwaiPlan.ts';
import { ROAD_Y } from './layout.ts';

const POOL_PLAN = PLAN.find((p) => p.kind === 'pool')!;
/** The pool's water (raiwai.ts publicPool(): 25 m × 12.2 m, a metre toward the front of its lot), and its surface. */
export const POOL_WATER = { x0: POOL_PLAN.x - 12.5, x1: POOL_PLAN.x + 12.5, z0: POOL_PLAN.z - 1 - 6.1, z1: POOL_PLAN.z - 1 + 6.1, y: ROAD_Y + 0.16 };
/** The gap in the pool's front fence, the way in (x either side of the lot's middle). */
export const POOL_GATE = { x0: POOL_PLAN.x - 1.6, x1: POOL_PLAN.x + 1.6 };
/** How far below the surface your feet go (your shoulders at the surface), and how fast you swim compared with walking. */
export const SINK = 1.2;
export const SWIM_SPEED = 0.55;

/** The sea at Raiwai Beach: from the sand out to the reef at the map's edge, west of the arena. */
export const SEA = { x0: -146, x1: 222, z0: 249, z1: 264, y: ROAD_Y + 0.1 };
/** The sand above the water line. */
export const BEACH = { z0: 240, z1: 249 };
/** Dry land across the lagoon where the real Nailuva Road and Rakua Street come in from the south (x from, x to; tests check the roads are on them). */
export const SEA_CROSSINGS = [{ x0: -46, x1: -6 }, { x0: 66, x1: 84 }] as const;
/** The stretches of water between the crossings. */
export const LAGOONS = [...SEA_CROSSINGS, { x0: SEA.x1, x1: SEA.x1 }].map((c, i) => ({ x0: i ? SEA_CROSSINGS[i - 1].x1 : SEA.x0, x1: c.x0 }));
export const inSea = (x: number, z: number) => z > SEA.z0 && z < SEA.z1 && LAGOONS.some((l) => x > l.x0 && x < l.x1);

/** The water surface you're in at (x, z), or null on dry land. */
export function waterAt(x: number, z: number): number | null {
  const p = POOL_WATER;
  if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.y;
  if (inSea(x, z)) return SEA.y;
  return null;
}
/** How far below the surface your feet are: the pool is deep all over; the sea shelves gently off the beach. */
export function sinkAt(x: number, z: number): number {
  return inSea(x, z) ? Math.min(SINK, 0.15 + (z - SEA.z0) * 0.3) : SINK;
}

/** The pool's solid parts instead of its whole lot: the covered stand's three tiers (you can climb them) and the front fence either side of the gate. */
export function poolSolids(): Solid[] {
  const f = footprint(POOL_PLAN), x = POOL_PLAN.x, z = POOL_PLAN.z, D = 22;
  const sd = 5.5, sz = D / 2 - sd / 2 - 0.3;
  const out: Solid[] = [];
  for (let t = 0; t < 3; t++) out.push({ x0: x - 13, x1: x + 13, z0: z + sz - 1.6 + t * 1.4 - 0.7, z1: z + sz - 1.6 + t * 1.4 + 0.7, top: ROAD_Y + 0.35 + t * 0.45 + 0.225 });
  out.push({ x0: f.x0, x1: POOL_GATE.x0, z0: f.z0 - 0.1, z1: f.z0 + 0.1 }, { x0: POOL_GATE.x1, x1: f.x1, z0: f.z0 - 0.1, z1: f.z0 + 0.1 });
  return out;
}
