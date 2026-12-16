// The Noqu Tower construction site: the first block of the real Suva past Raiwai's
// west end, between Nairai Road (north) and McFarlane Road (south), where most of
// the map's houses made way (Dec 2026). Players build Noqu Tower together, up to 50
// floors (workers/neighbourhood/src/tower.ts): the excavator digs soil and the
// backhoe loader scoops gravel into the dump truck; the truck tips its load in the
// tipping bay by the tower; every three loads make a pallet; the tower crane lifts
// a pallet to the top and that's a new floor for everyone.
// The hand-built world's metres (x east, z south); the ground is the road's level.
// The lot was picked clear of every road, the map's named buildings and the build
// plots (tests/house/towerSite.test.ts checks it against OpenStreetMap).
import { ROAD_Y } from './layout.ts';
import { TOWER } from '../../../workers/neighbourhood/src/tower.ts';
export { TOWER, deliver, lift, cleanTower, EMPTY_TOWER, TOWER_WHY, type TowerState } from '../../../workers/neighbourhood/src/tower.ts';

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Spot { x: number; z: number }

/** The whole lot. */
export const SITE: Rect = { x0: -232, x1: -180, z0: -8, z1: 36 };
export const SITE_Y = ROAD_Y;
/** The tower's footprint (18 m square) and a floor's height. */
export const TOWER_RECT: Rect = { x0: -229, x1: -211, z0: -5, z1: 13 };
export const FLOOR_H = 3.6;
/** The top of the tower with `floors` floors (its roof slab). */
export const towerTop = (floors: number) => SITE_Y + Math.max(0, floors) * FLOOR_H;
/** The tower crane: its mast, the jib's reach (from the mast) and how far the trolley runs. */
export const CRANE = { x: -207, z: 2, reachMin: 4, reachMax: 30 };
/** The jib's height: always well above the tower, and at least 34 m up. */
export const jibHeight = (floors: number) => Math.max(SITE_Y + 34, towerTop(floors) + 14);
/** Where you work the crane from (a control box at the mast's foot: site cranes are worked by remote). */
export const CRANE_BOX: Spot = { x: -204.2, z: 5.2 };
/** Where the pallets wait for the crane (up to three in a row), and the tipping bay where trucks tip their loads. */
export const PALLETS: Spot[] = [{ x: -199, z: 9 }, { x: -199, z: 12.5 }, { x: -199, z: 16 }];
export const TIP_BAY: Rect = { x0: -228, x1: -214, z0: 15, z1: 24 };
/** The soil the excavator digs and the gravel the backhoe loader scoops (round heaps: middle and radius). */
export const SOIL = { x: -188, z: 28, r: 4.5 };
export const GRAVEL = { x: -187, z: 4, r: 3.6 };
/** The ways in: gaps in the fence on the south side (McFarlane Road) and the east side. */
export const GATES: { side: 'south' | 'east'; from: number; to: number }[] = [{ side: 'south', from: -212, to: -196 }, { side: 'east', from: 16, to: 34 }];
/** Where the three machines are parked at the start (facing yaw: forward is -z at 0). */
export const MACHINE_SPOTS = {
  excavator: { x: -194, z: 22, yaw: Math.PI / 2 },
  backhoe: { x: -192, z: 11, yaw: Math.PI / 2 },
  dumper: { x: -205, z: 30, yaw: Math.PI / 2 },
};
/** How near a machine must be to its heap (from the heap's edge to the machine's middle), and the truck to the machine that's filling it. */
export const WORK_REACH = 5.5;
export const LOAD_REACH = 10;
/** Scoops to fill the truck (one truckload). */
export const SCOOPS = 3;

export const inRect = (r: Rect, x: number, z: number, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
export const nearHeap = (h: { x: number; z: number; r: number }, x: number, z: number) => Math.hypot(x - h.x, z - h.z) < h.r + WORK_REACH;

/** The crane hook's spot on the ground: `slew` turns the jib (0 points east, +x), `reach` is the trolley's distance from the mast. */
export function hookSpot(slew: number, reach: number): Spot {
  const r = Math.max(CRANE.reachMin, Math.min(CRANE.reachMax, reach));
  return { x: CRANE.x + Math.cos(slew) * r, z: CRANE.z + Math.sin(slew) * r };
}
/** Is the hook over a waiting pallet (which one), or over the tower? */
export const palletUnder = (h: Spot, waiting: number) => PALLETS.slice(0, waiting).findIndex((p) => Math.hypot(p.x - h.x, p.z - h.z) < 2.2);
export const overTower = (h: Spot) => inRect(TOWER_RECT, h.x, h.z, -2);

/** The fence, as walls you bump into: the lot's edge with the gates left open (each [x0, z0, x1, z1]). */
export function fenceLines(): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  const side = (fixed: number, a: number, b: number, along: 'x' | 'z', gates: { from: number; to: number }[]) => {
    let at = a;
    for (const g of [...gates].sort((p, q) => p.from - q.from)) { if (g.from > at) out.push(along === 'x' ? [at, fixed, g.from, fixed] : [fixed, at, fixed, g.from]); at = Math.max(at, g.to); }
    if (b > at) out.push(along === 'x' ? [at, fixed, b, fixed] : [fixed, at, fixed, b]);
  };
  side(SITE.z0, SITE.x0, SITE.x1, 'x', []);
  side(SITE.z1, SITE.x0, SITE.x1, 'x', GATES.filter((g) => g.side === 'south'));
  side(SITE.x0, SITE.z0, SITE.z1, 'z', []);
  side(SITE.x1, SITE.z0, SITE.z1, 'z', GATES.filter((g) => g.side === 'east'));
  return out;
}

/** The angle (rad, about y, three.js) to turn a machine's upper part so it faces (tx, tz), for a machine at (x, z) facing yaw. */
export function swingTo(x: number, z: number, yaw: number, tx: number, tz: number): number {
  const dx = tx - x, dz = tz - z, c = Math.cos(yaw), s = Math.sin(yaw);
  return Math.atan2(-dx * c + dz * s, -dx * s - dz * c);
}

export const FLOORS_MAX = TOWER.floors;
