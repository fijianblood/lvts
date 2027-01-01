// The Build Zone: six empty plots on open ground behind the house, where players
// build with words ("a bure with a coconut tree") or a photo of a house or shop.
// Claude answers with bricks (workers/neighbourhood/src/builds.ts and
// workers/loma/src/bricks.ts). More plots stand out in the real Suva, where most of
// the map's buildings made way for them (suvaPlots.ts, placed by suvaBuild.ts); a
// plot there is turned to face its road, so everything here works in the plot's
// own frame (toPlot, fromPlot). Builds only ever go on plots, so they never cover
// the real places on the map.
import type { OBB } from './collision.ts';
import { BRICK } from './bricks.ts';
import { BIG_CORNERS } from './avenue.ts';
import { BIG_PLOT_FROM, BIG_SCALE, isBigPlot, GRID, PLOT_COUNT, ZONE_PLOT_COUNT, PALETTE, type Brick, type Build } from '../../../workers/neighbourhood/src/builds.ts';
export { GRID, LAYERS, PLOT_COUNT, ZONE_PLOT_COUNT, SUVA_PLOT_COUNT, BIG_PLOT_COUNT, BIG_PLOT_FROM, isBigPlot, PALETTE, MAX_BRICKS, cleanBricks, cleanPrompt, type Brick, type Build } from '../../../workers/neighbourhood/src/builds.ts';

/** One stud (and one build cell) is a stud pitch; one layer is a brick's height. */
export const CELL = BRICK.pitch;
export const LAYER = BRICK.height;
/** A plot's side, in metres (8 m). */
export const PLOT_SIZE = GRID * CELL;
/** Ground level here (the back yard's level) and the top of the baseplates. */
export const ZONE_Y = -0.6;
export const PLATE = 0.06;

/**
 * A plot: its back-left corner (x0, z0), where its sign stands, and for the ones out in Suva its turn about y
 * (`rot`, three.js: the plot's +z, its front, points to (sin rot, cos rot)), its ground level and its road.
 */
export interface Plot { x0: number; z0: number; sign: { x: number; z: number }; rot?: number; y?: number; road?: string; /** Giant plots: how many times bigger every stud is. */ scale?: number }
/** Front row (nearest the house) first, left to right, then the back row. Corners sit on the stud grid. */
// 12 m plots (Dec 2026), in two rows of three west of the house; a lamp stands in the gap between the 2nd and 3rd column
export const PLOTS: Plot[] = [-14.4, -28.8].flatMap((z0) => [-56, -41.6, -26.4].map((x0) => ({ x0, z0, sign: { x: x0 + PLOT_SIZE / 2, z: z0 + PLOT_SIZE + 0.55 } })));
if (PLOTS.length !== ZONE_PLOT_COUNT || PLOT_COUNT < ZONE_PLOT_COUNT) throw new Error('PLOTS and ZONE_PLOT_COUNT disagree');
/** What a plot is called on its sign and its card. */
export const plotName = (i: number) => (isBigPlot(i) ? `Giant plot ${i - BIG_PLOT_FROM + 1}` : `Build plot ${i + 1}`);
/** A plot's side in metres. */
export const plotSize = (p: Plot) => PLOT_SIZE * (p.scale ?? 1);
/** The giant plots on the avenue, on ground at height `y`; their numbers follow the ones out in Suva. */
export const bigPlots = (y: number): Plot[] => BIG_CORNERS.map(({ x0, z0 }) => ({ x0, z0, y, scale: BIG_SCALE, sign: { x: x0 + (PLOT_SIZE * BIG_SCALE) / 2, z: z0 + PLOT_SIZE * BIG_SCALE + 0.55 } }));
/** The whole zone, for showing and culling. */
export const ZONE = { x0: -56, x1: -26.4 + PLOT_SIZE, z0: -28.8, z1: -14.4 + PLOT_SIZE };

/** A spot of the world in the plot's own frame (studs × CELL from its back-left corner). */
export function toPlot(p: Plot, x: number, z: number): [number, number] {
  const r = p.rot ?? 0, dx = x - p.x0, dz = z - p.z0, c = Math.cos(r), s = Math.sin(r);
  return [dx * c - dz * s, dx * s + dz * c];
}
/** A spot of the plot's own frame in the world. */
export function fromPlot(p: Plot, u: number, v: number): [number, number] {
  const r = p.rot ?? 0, c = Math.cos(r), s = Math.sin(r);
  return [p.x0 + u * c + v * s, p.z0 - u * s + v * c];
}
/** Is (x, z) on the plot (with `margin` metres round it)? */
export function onPlot(p: Plot, x: number, z: number, margin = 0): boolean {
  const [u, v] = toPlot(p, x, z), side = plotSize(p);
  return u > -margin && u < side + margin && v > -margin && v < side + margin;
}
/** The plot's middle, in the world. */
export const plotMiddle = (p: Plot) => fromPlot(p, plotSize(p) / 2, plotSize(p) / 2);
/** Where a brick is in the plot's own frame (y from the plot's ground). */
export function localBrickBox(b: Brick) {
  const [x, y, z, w, d] = b;
  return { x0: x * CELL, x1: (x + w) * CELL, y0: PLATE + y * LAYER, y1: PLATE + (y + 1) * LAYER, z0: z * CELL, z1: (z + d) * CELL };
}

/** A brick's box in the world (the Build Zone's plots, which aren't turned). */
export function brickBox(p: Plot, b: Brick) {
  const [x, y, z, w, d] = b;
  return { x0: p.x0 + x * CELL, x1: p.x0 + (x + w) * CELL, y0: ZONE_Y + PLATE + y * LAYER, y1: ZONE_Y + PLATE + (y + 1) * LAYER, z0: p.z0 + z * CELL, z1: p.z0 + (z + d) * CELL };
}

export const brickColor = (c: number) => PALETTE[c]?.hex ?? PALETTE[0].hex;

/** What you bump into: the studs covered by bricks in the bottom layers (a roof up high doesn't stop you), merged into strips. */
export function buildObstacles(p: Plot, bricks: Brick[]): OBB[] {
  const low = new Set<number>();
  for (const [x, y, z, w, d] of bricks) if (y <= 2) for (let i = x; i < x + w; i++) for (let j = z; j < z + d; j++) low.add(j * GRID + i);
  const out: OBB[] = [], cell = CELL * (p.scale ?? 1);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      if (!low.has(j * GRID + i)) continue;
      let k = i;
      while (k + 1 < GRID && low.has(j * GRID + k + 1)) k++;
      const [cx, cz] = fromPlot(p, ((i + k + 1) / 2) * cell, (j + 0.5) * cell);
      // the strip's long side runs along the plot's x, which points to (cos rot, −sin rot)
      out.push({ cx, cz, hx: ((k - i + 1) * cell) / 2, hz: cell / 2, angle: p.rot ? -p.rot : 0 });
      i = k;
    }
  }
  return out;
}

// The player's own builds that LvTS hasn't approved yet: kept in this browser so they see them.
const MINE = 'noqublox-my-builds';
export function loadMyBuilds(): Build[] {
  try {
    const v = JSON.parse(localStorage.getItem(MINE) ?? '[]');
    return Array.isArray(v) ? v.filter((b) => b && typeof b.id === 'string' && Number.isInteger(b.plot) && Array.isArray(b.bricks)).slice(-PLOT_COUNT) : [];
  } catch { return []; }
}
export function storeMyBuilds(list: Build[]) {
  try { localStorage.setItem(MINE, JSON.stringify(list.slice(-PLOT_COUNT))); } catch { /* storage full or blocked: they still see it until they leave */ }
}
