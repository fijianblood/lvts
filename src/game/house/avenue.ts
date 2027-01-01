// The avenue (Josese, 1 Jan 2027): McFarlane Road runs straight on east to the edge of Raiwai, open and lined with trees.
// It took the place of the Sunset Drive ring run. USP stands to the side of it now (uspCampus.ts), and the north side is a
// block of six giant plots, in two rows with lanes between, for massive buildings (buildZone.ts BIG_PLOTS).
// Pure data, no three.js: layout.ts adds the rooms and levels the ground, raiwaiPlan.ts plants the trees.
import { BIG_SIZE, BIG_PLOT_COUNT } from '../../../workers/neighbourhood/src/builds.ts';

/** The new stretch of road, and where the trees along it start (on the old stretch). */
export const AVENUE = { x0: 216, x1: 300, treesFrom: 158 };
/** The block of giant plots, and the drone airfield behind it (droneField.ts): levelled to the road, easing back up to the hill over LEVEL_EASE metres round it. */
export const BLOCK = { x0: 180, x1: 300, z0: -110, z1: 22.5 };
export const LEVEL_EASE = 20;
/** 1 in the block, easing to 0 round it: how much the hill is levelled there. */
export function levelled(x: number, z: number): number {
  const d = Math.hypot(Math.max(BLOCK.x0 - x, 0, x - BLOCK.x1), Math.max(BLOCK.z0 - z, 0, z - BLOCK.z1));
  return Math.max(0, 1 - d / LEVEL_EASE);
}

/** The giant plots' back-left corners: the front row faces the avenue, the back row faces the back lane. */
const COLUMNS = [182, 225, 268], ROWS = [18 - BIG_SIZE, -27 - BIG_SIZE];
export const BIG_CORNERS = ROWS.flatMap((z0) => COLUMNS.map((x0) => ({ x0, z0 })));
if (BIG_CORNERS.length !== BIG_PLOT_COUNT) throw new Error('BIG_CORNERS and BIG_PLOT_COUNT disagree');

/** The lanes between the plots: two off the avenue, and one across behind the front row. */
export const LANES = [
  { id: 'lane1', x0: 215.5, x1: 221.5, z0: -18.5, z1: 22.5 }, { id: 'lane2', x0: 258.5, x1: 264.5, z0: -18.5, z1: 22.5 },
  { id: 'backlane', x0: 182, x1: 299, z0: -25, z1: -18.5 },
  // and on past the back row to the drone airfield
  { id: 'lane3', x0: 215.5, x1: 221.5, z0: -63, z1: -25 }, { id: 'lane4', x0: 258.5, x1: 264.5, z0: -63, z1: -25 },
];

/** The USP Room Finder kiosk, by the campus's gate (it opens Samuel Ganey Tubuna's 3D campus map, on his own site). */
export const KIOSK = { x: 237, z: 35.4 };
export const ROOM_FINDER_URL = 'https://room-finder-usp.vituganey.workers.dev/';

/** The avenue's trees: mango and palm in turn on both sides, and along the lanes; clear of the plots, signs, gate and lanes. */
export const AVENUE_TREES: { kind: 'mango' | 'palm'; x: number; z: number; s: number }[] = [];
{
  const plant = (x: number, z: number, i: number, tight = false) => { const palm = tight || i % 2 === 1; AVENUE_TREES.push({ kind: palm ? 'palm' : 'mango', x, z, s: palm ? 6.4 + (i % 3) * 0.5 : 0.85 + (i % 3) * 0.08 }); };
  for (let x = AVENUE.treesFrom, i = 0; x < AVENUE.x1 - 1; x += 8, i++) {
    // north side: not in a lane's mouth, nor in front of a plot's sign; palms only beside the houses
    if (!LANES.slice(0, 2).some((l) => x > l.x0 - 1.5 && x < l.x1 + 1.5) && !COLUMNS.some((c) => Math.abs(x - c - BIG_SIZE / 2) < 3)) plant(x, 20.6, i, x < BLOCK.x0);
    // south side: between the footpath and USP, not across its gate
    if (x >= AVENUE.x0 + 4 && !(x > 234 && x < 255)) plant(x, 32.9, i + 1);
  }
  for (const l of LANES.slice(0, 2)) for (let z = -10, i = 0; z <= 14; z += 8, i++) { plant(l.x0 - 1.7, z, i, true); plant(l.x1 + 1.7, z, i + 1, true); }
  for (let x = 186, i = 0; x < 298; x += 11, i++) if (!LANES.slice(0, 2).some((l) => x > l.x0 - 2.5 && x < l.x1 + 2.5)) plant(x, -15.2, i);
}

export const avenueSolids = () => [{ x0: KIOSK.x - 0.45, x1: KIOSK.x + 0.45, z0: KIOSK.z - 0.3, z1: KIOSK.z + 0.3, top: 4 }];
