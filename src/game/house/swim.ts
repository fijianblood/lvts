// Swimming (Yash's idea, Dec 2026): in the public pool across McFarlane Road. (The sea comes later: past the beach the
// game is the real Suva map, whose streets and houses would stand in the water.)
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

/** The water surface you're in at (x, z), or null on dry land. */
export function waterAt(x: number, z: number): number | null {
  const p = POOL_WATER;
  if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.y;
  return null;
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
