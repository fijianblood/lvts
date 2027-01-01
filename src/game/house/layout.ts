// The house and its compound, as data. Everything the renderer draws and
// everything the collision and minimap code tests comes from this one file, so
// the walls you see are the walls you bump into.
//
// Units are metres. x runs east (right when you stand on the road looking at
// the house), z runs south toward the road, y is up. The house floor is y = 0.
// The plan is an estimate worked out from the owner's photos: a long veranda
// across the front with tiled stairs down to the driveway, lounge and
// dining/office behind it, the kitchen with a back door onto a small balcony
// and concrete side stairs, a hallway past the kids' room, bathroom and
// bedroom 3 to the main bedroom, and a back room with steps down to the back
// walkway. The site slopes: the back yard and carport sit 0.6 m below the
// floor and the driveway falls about 3 m to the road, where the front gate is
// the way out.

import { AVENUE, LANES, levelled } from './avenue.ts';
import { droneField } from './droneField.ts';
import { GENERATOR } from './fixit.ts';
import { SHOP_ROW } from './shops.ts';
import { GARDEN_CITY, gardenCity } from './gardenCity.ts';
import { uspCampus } from './uspCampus.ts';
import { DAMODAR_CITY, damodarCity } from './damodarCity.ts';
import { LOMA, lomaCastle } from './playground.ts';
import { treehouse } from './treehouse.ts';
import { pollingPlace } from './pollingPlace.ts';
import { electionHouse, ELECTION_HOUSE } from './electionHouse.ts';
import { shopInsides, SHOP_DOOR_GAPS } from './shopInsides.ts';
import { LOOKOUT, LOOKOUT_PATH, climb } from './towers.ts';
import { mihrabIn, minbarAt, prayerMats, sides, type Mat } from './qibla.ts';

export type XZ = [number, number];
export type XYZ = [number, number, number];

export const WALL_H = 2.6;
export const CEIL_H = 2.55;
export const DOOR_TOP = 2.05;
export const EXT_T = 0.2;
export const INT_T = 0.15;

export type FloorKind = 'tile' | 'bath' | 'veranda' | 'concrete' | 'grass' | 'deck' | 'stairs' | 'road';

export interface Room {
  id: string;
  name: string;
  x0: number; x1: number; z0: number; z1: number;
  floor: FloorKind;
  /** Floor height for a raised room that isn't at the house's level (the treehouse). */
  y?: number;
  /** Only reachable when exploring the neighbourhood (the street). */
  explore?: boolean;
  /** Rooms with a roof over them get a ceiling. */
  ceiling: boolean;
  /** Tile skin on the inside faces (the bathroom's white tiles and mosaic band). */
  tiled?: boolean;
  /** Outside spaces: windows can't be opened from here. */
  outside?: boolean;
  /** At ground level, so its floor follows the slope of the site. */
  ground?: boolean;
  /** Counts toward "areas explored". */
  area?: boolean;
  /** The ceiling (world y) of a room that isn't under the house's ceilings (a shop, a centre's units, under a slab): a jump keeps your head below it. */
  cap?: number;
  /** A bouncy floor (Loma Castle): landing throws you back up, walking bounces you, and a jump goes higher. */
  bouncy?: boolean;
}

export type OpeningKind = 'door' | 'window' | 'gap';

export interface Opening {
  kind: OpeningKind;
  /** Along the wall's own axis (z for a wall at constant x, x for a wall at constant z). */
  from: number;
  to: number;
  id?: string;
  sill?: number;
  top?: number;
}

export interface WallRun {
  /** 'x' means the wall sits at constant x and runs along z. */
  at: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  t: number;
  exterior?: boolean;
  /** Which way is outside, for exterior walls: +1 or -1 along the wall's normal axis. */
  outward?: 1 | -1;
  openings: Opening[];
}

export interface HingedDoor {
  kind: 'hinged';
  id: string;
  label: string;
  hinge: XZ;
  width: number;
  /** Direction of the panel from the hinge when shut, as an angle in the x–z plane (x = cos, z = sin). */
  closed: number;
  /** Signed swing from shut to fully open. */
  swing: number;
  color: string;
  exterior?: boolean;
  /** Floor height under the hinge (defaults to the house floor, 0). */
  base?: number;
  /** 'wood' is a solid door; 'grille' the white scroll ironwork; 'bars' a plain steel gate; 'glass' a shop's glass door in a dark frame. */
  style?: 'wood' | 'grille' | 'bars' | 'glass';
  /** Panel height (defaults to a door height). */
  height?: number;
  /** Another door that opens and shuts with this one (the two leaves of the front gate). */
  pair?: string;
  /** Swings the other way when you're standing where it would open (the gates, which have room on both sides). */
  bothWays?: boolean;
  /** Starts open, and is open again after every reset (Garden City's gate, now that visitors can walk in). */
  startOpen?: boolean;
}

export interface SlidingDoor {
  kind: 'slide';
  id: string;
  label: string;
  /** The wall line (constant z) and the opening span along x. */
  line: number;
  from: number;
  to: number;
}

export type Door = HingedDoor | SlidingDoor;

export interface WindowSpec {
  id: string;
  at: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  sill: number;
  top: number;
  outward: 1 | -1;
  curtain?: 'floral' | 'gold' | 'yellow' | 'polka' | 'sheer' | 'towel';
  grille: boolean;
}

export type Prim =
  /** `tex` is 'name:face' — a texture drawn on one face of the box ('+x', '-x', '+y', '+z', '-z'). */
  /** `crawl`: a crawling baby fits under it (table skirts and desk blocks). `plain`: sharp edges, not the furniture's rounded ones (buildings: cheaper to draw). */
  | { kind: 'box'; min: XYZ; max: XYZ; color: string; solid?: boolean; emissive?: boolean; tex?: string; crawl?: boolean; plain?: boolean }
  /** `axis`: 'y' (default) stands up from `base`; 'x' or 'z' lies along that axis, centred on `base` (wheels, a satellite dish). */
  | { kind: 'cyl'; base: XYZ; r: number; h: number; color: string; solid?: boolean; seg?: number; top?: number; axis?: 'x' | 'y' | 'z' }
  | { kind: 'cone'; base: XYZ; r: number; h: number; color: string; seg?: number; opacity?: number; flip?: boolean }
  /** A sloping slab (a slide, the top of a wall beside it): its top runs from y0 at z0 to y1 at z1 (along x with axis 'x'), `thick` deep. Never solid. */
  | { kind: 'slope'; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; thick: number; color: string; axis?: 'x' };

export interface Collectible {
  id: string;
  kind: CollectibleKind;
  name: string;
  pos: XYZ;
  room: string;
}

export type CollectibleKind =
  | 'ram' | 'ssd' | 'cpu' | 'usb' | 'router' | 'mouse'
  | 'hdd' | 'battery' | 'fan' | 'gpu' | 'hdmi' | 'sim';

// ── Palette, sampled from the photos ────────────────────────────────────────
export const C = {
  wall: '#ece8df',
  wallOut: '#e9e4d8',
  skirt: '#cfc8b8',
  trim: '#f6f4ee',
  ceiling: '#f3f1ea',
  tile: '#c9844a',
  doorWood: '#b4612c',
  frameWood: '#6e3a20',
  darkWood: '#6b2f1b',
  counter: '#4e2416',
  oak: '#b08a5a',
  sofa: '#5b4636',
  sofa2: '#6e6259',
  rug: '#8e3b33',
  fridge: '#ecebe6',
  steel: '#a7adb2',
  black: '#1d1f22',
  greyChair: '#8c8a88',
  sheetBeige: '#b9a58c',
  sheetWhite: '#eeeae2',
  quilt: '#f1efe9',
  pink: '#e8458b',
  basinLime: '#a6e22e',
  bathTile: '#f3f1ea',
  mosaic: '#7d8288',
  glass: '#bfe3f2',
  grille: '#f4f1e8',
  ranger: '#141619',
  concrete: '#b9b7b1',
  grass: '#7fb069',
  roof: '#757b80',
  lvtsBlue: '#2563eb',
  lvtsViolet: '#7c3aed',
  lvtsOrange: '#f59e0b',
  rail: '#8e979c',
  stepTile: '#c0602e',
  plaster: '#e6e3db',
  pebble: '#d6d1c4',
} as const;

// ── The slope of the site ───────────────────────────────────────────────────
/** Back yard, walkway, carport and storeroom: 0.6 m below the house floor. */
export const BACK_Y = -0.6;
/** The road out front. */
export const ROAD_Y = -3.6;
const SLOPE_FROM = 2.4;   // the ground starts falling at the front of the carport…
const SLOPE_TO = 22.5;    // …and reaches the road here
/** z values where the ground changes slope (meshes put a vertex row on each). */
export const GROUND_BREAKS = [SLOPE_FROM, SLOPE_TO];

/**
 * The edge of the hand-built map when exploring. Outside it is the real Suva (OpenStreetMap, suva/raiwaiPlace.ts), and
 * since Dec 2026 there's no wall on it: you walk, drive or swim out of Raiwai into the city on any side, and back in.
 */
export const WORLD_EDGE = { x0: -150, x1: 300, z0: -130, z1: 264 };
/** Raiwai is on a hill and the real map is flat, so over this many metres inside the north, west and east edges the ground eases down to the road's level: no step anywhere on the edge, and gentle enough for the bus. */
export const EDGE_SLOPE = 26;
/** Is this spot beyond the edge of the hand-built map (in the real Suva)? */
export const beyondEdge = (x: number, z: number): boolean => x < WORLD_EDGE.x0 || x > WORLD_EDGE.x1 || z < WORLD_EDGE.z0 || z > WORLD_EDGE.z1;

/** Ground height outdoors. It depends only on z: the site falls toward the road. */
export function groundY(z: number): number {
  if (z <= SLOPE_FROM) return BACK_Y;
  if (z >= SLOPE_TO) return ROAD_Y;
  return BACK_Y + (ROAD_Y - BACK_Y) * (z - SLOPE_FROM) / (SLOPE_TO - SLOPE_FROM);
}

/** The ground at a spot of the hand-built map: groundY, easing down to the road's level toward the edge (EDGE_SLOPE). */
export function groundAt(x: number, z: number): number {
  const hill = groundY(z), y = hill + (ROAD_Y - hill) * levelled(x, z), e = WORLD_EDGE;   // (flat where the giant plots are, avenue.ts)
  const k = Math.min(x - e.x0, e.x1 - x, z - e.z0) / EDGE_SLOPE;
  return k >= 1 ? y : ROAD_Y + (y - ROAD_Y) * Math.max(0, k);
}

export interface Platform { x0: number; x1: number; z0: number; z1: number; y: number }
/** The treehouse deck: a little over 2 m above the sloping front garden. */
export const TREEHOUSE_Y = groundY(19.1) + 2.2;
/** Raised floors. Every edge is walled or railed except where stairs meet them. */
export const PLATFORMS: Platform[] = [
  { x0: -0.1, x1: 11.1, z0: -7.7, z1: 13.1, y: 0 },      // the house
  { x0: 0, x1: 12.3, z0: 13, z1: 15.4, y: 0 },           // front veranda
  { x0: -1.52, x1: 0, z0: 2.3, z1: 6.3, y: 0 },          // kitchen balcony
  { x0: -2.65, x1: -1.52, z0: 2.35, z1: 3.25, y: 0 },    // top of the side stairs
  { x0: 0.65, x1: 2.25, z0: -8.6, z1: -7.6, y: 0 },      // back landing
];

/** Stairs, walked as ramps: height runs linearly from y0 at z0 to y1 at z1. */
/** `style` 'drawn' when something else draws the steps (the masjid's, by its builder). */
/** A sloping floor: y0 at its low edge (z0, or x0 with axis 'x') rising or falling to y1 at the other. */
export interface Ramp {
  x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; style: 'tile' | 'concrete' | 'wood' | 'drawn'; axis?: 'x';
  /** A slide: on it you sit and slide down, and can't walk back up (Loma Castle's). */
  slide?: boolean;
}
export const RAMPS: Ramp[] = [
  { x0: 11.1, x1: 12.28, z0: 9.6, z1: 13.0, y0: groundY(9.6), y1: 0, style: 'tile' },        // veranda stairs
  { x0: -2.65, x1: -1.52, z0: 3.25, z1: 5.25, y0: 0, y1: groundY(5.25), style: 'concrete' }, // side stairs
  { x0: 0.65, x1: 2.25, z0: -10.0, z1: -8.6, y0: BACK_Y, y1: 0, style: 'concrete' },         // back steps
  { x0: 2.6, x1: 3.4, z0: 19.4, z1: 20.8, y0: TREEHOUSE_Y, y1: groundY(20.8), style: 'wood' },  // treehouse ladder, from the garden side
];

/** Floor height anywhere: stairs, then raised floors, then the ground. */
export function heightAt(x: number, z: number): number {
  if (beyondEdge(x, z)) return ROAD_Y;   // the real Suva is flat (OpenStreetMap has no heights), at the road's level
  for (const r of RAMPS) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.axis === 'x' ? r.y0 + (r.y1 - r.y0) * (x - r.x0) / (r.x1 - r.x0) : r.y0 + (r.y1 - r.y0) * (z - r.z0) / (r.z1 - r.z0);
  for (const p of PLATFORMS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return p.y;
  return groundAt(x, z);
}

/**
 * Upper floors: a storey over another floor (Garden City's first floor, over
 * its shops), so one spot has two floors. heightAt() is always the floor
 * below; you're on an upper floor once your feet are up at its level (you
 * walk onto it from the top of its stairs), and floorAt() says which.
 */
export const UPPER_FLOORS: Platform[] = [];
/** How far below an upper floor your feet can be and still count as on it (stepping up off the stairs' last tread). */
export const UPPER_REACH = 0.6;
/** The floor under you, with your feet at `feet`: an upper floor if you're up at its level, otherwise heightAt(). */
export function floorAt(x: number, z: number, feet: number): number {
  for (const p of UPPER_FLOORS) if (feet >= p.y - UPPER_REACH && x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return p.y;
  return heightAt(x, z);
}

// ── Raiwai, around the house (exploring) ────────────────────────────────────
/** McFarlane Road runs past the front gate (along x); you can walk it between these ends (east: past the training ground to the masjid). */
export const MCFARLANE = { x0: -62, x1: 216, z0: 22.3, z1: 31.6 };
/** The side road off McFarlane Road, past the neighbours to the east of the house. It climbs with the ground. */
export const SIDE_ROAD = { x0: 34, x1: 40, z0: -40 };
/** The Howell Road Hindu Temple, to the right out of the gate (west), on the house's side of the road: its plot, its gate on the road's edge. */
export const TEMPLE = { x: -21.5, z: 14.9, w: 13, d: 13.8 };
/** The Raiwai Jame Masjid, across the road after the Lomaiviti Training Ground: its plot (the front wall is on z - d/2; its steps come down to the footpath). */
export const MASJID = { x: 204, z: 39.6, w: 16, d: 14 };
/** The masjid's raised yard, its walls and the steps up from the footpath, in the masjid's own frame (front toward -z); raiwai.ts draws them from this. */
export const MASJID_YARD = { lift: 1.2, wallZ: -6.9, sideX: 7.85, backZ: 6.95, steps: { x0: -4.1, x1: -2.5, z0: -8.0, z1: -6.75 } };
/** The temple's gate: its line (the arch and pillars, just inside the plot's front) and half its width between the pillars. */
export const TEMPLE_GATE = { z: TEMPLE.z + TEMPLE.d / 2 - 0.3, half: 1.75 };
/** Inside the masjid's prayer hall (raiwai.ts jameMasjid draws its walls round this). */
export const MASJID_HALL = { x0: MASJID.x - 1.4, x1: MASJID.x + 6.4, z0: MASJID.z - 2.4, z1: MASJID.z + 5.2 };
/** The mihrab, across the hall's corner toward the real Qibla (qibla.ts: the hall's walls don't face it square-on). */
export const MIHRAB = mihrabIn(MASJID_HALL);
/** The minbar, to the mihrab's right. */
export const MINBAR = minbarAt(MASJID_HALL, MIHRAB);
/** The shelf of Qurans just inside the door, on the right. */
export const QURAN_SHELF = { x0: MASJID.x + 5.0, x1: MASJID.x + 6.3, z0: MASJID.z - 2.38, z1: MASJID.z - 1.98 };
/** Kept clear inside the door (x -1.5 to -0.3 on the front wall), so nobody prays in the doorway. */
const HALL_DOORWAY = { x0: MASJID.x - 1.6, x1: MASJID.x + 0.6, z0: MASJID.z - 2.5, z1: MASJID.z - 0.9 };
/** The prayer mats in rows behind the mihrab, square to the Qibla: the imam's in front, then the rows. E on one to pray (worship.ts). */
export const PRAYER_MATS: Mat[] = prayerMats(MASJID_HALL, MIHRAB, [HALL_DOORWAY, QURAN_SHELF], [MINBAR]);
// the masjid's steps (walked as stairs; its builder draws them) and its raised yard
{
  const M = MASJID_YARD, st = M.steps;
  RAMPS.push({ x0: MASJID.x + st.x0, x1: MASJID.x + st.x1, z0: MASJID.z + st.z0, z1: MASJID.z + st.z1, y0: ROAD_Y, y1: ROAD_Y + M.lift, style: 'drawn' });
  PLATFORMS.push({ x0: MASJID.x - M.sideX + 0.15, x1: MASJID.x + M.sideX - 0.15, z0: MASJID.z + st.z1, z1: MASJID.z + M.backZ - 0.15, y: ROAD_Y + M.lift });
}
/** The Raiwai Lookout (towers.ts): walked up by stairs round its outside, to look down from its roof. */
const LOOK = climb(LOOKOUT, groundY(LOOKOUT.cz - LOOKOUT.hz));
RAMPS.push(...LOOK.ramps);
PLATFORMS.push(...LOOK.platforms);
export const LOOKOUT_TOP = LOOK.top;
export const LOOKOUT_START = LOOK.start;

/** Loma Castle Playground (playground.ts): the bouncy castle's floor and step, the slide, its platform and steps. */
const PLAY = lomaCastle(groundY(LOMA.z0));
/** The treehouse in the breadfruit tree: two floors, with a kitchen, a bed, a TV and bean bags (treehouse.ts). */
export const TREEHUT = treehouse(TREEHOUSE_Y, groundY);
RAMPS.push(...TREEHUT.ramps);
PLATFORMS.push(...TREEHUT.platforms);
UPPER_FLOORS.push(...TREEHUT.upper);
RAMPS.push(...PLAY.ramps);
PLATFORMS.push(...PLAY.platforms);
/** The Noqublox polling place, by the road just east of the gate (pollingPlace.ts). */
const POLL = pollingPlace();
PLATFORMS.push(POLL.platform);
/** The Election House, just past the playground: every registered party, shown the same way (electionHouse.ts). */
export const EHOUSE = electionHouse(groundY(ELECTION_HOUSE.z1));
PLATFORMS.push(EHOUSE.platform);
/** The playground's benches and swings and the treehouse's bean bags, which you sit on with E. */
export const SEATS = [...PLAY.seats, ...TREEHUT.seats];
/** The playground's swings (the engine draws them: they move). */
export const SWINGS = PLAY.swings;

/** Barrier kinds a jump can clear when exploring (fences, garden walls, railings, low walls); never walls, buildings or the map's edge. */
const JUMPABLE = new Set<BarrierKind>(['fence', 'block', 'woven', 'picket', 'grille', 'rail', 'low']);
/**
 * The top of a barrier you can jump over when exploring (its height above the
 * higher ground either side, on its curb), or undefined if it always stops you.
 */
export function jumpTop(b: Barrier): number | undefined {
  if (b.noJump || !(b.jump || JUMPABLE.has(b.kind))) return undefined;
  const [ax, az] = b.a, [bx, bz] = b.b;
  const len = Math.hypot(bx - ax, bz - az) || 1;
  const nx = -(bz - az) / len, nz = (bx - ax) / len, off = (b.t ?? 0.1) / 2 + 0.35;
  let ground = -Infinity;
  for (const f of [0, 0.5, 1]) for (const s of [-1, 1]) ground = Math.max(ground, heightAt(ax + (bx - ax) * f + nx * off * s, az + (bz - az) * f + nz * off * s));
  return ground + (b.curb ?? 0) + b.h;
}

/**
 * The temple's raised base, steps and hall, worked out like raiwai.ts hinduTemple draws them: the temple faces the road
 * (south), so its model's z runs the other way (z here = TEMPLE.z − the model's z) and it stands on the plot's low corner.
 */
const T = (() => {
  const lo = groundY(TEMPLE.z + TEMPLE.d / 2), lift = groundY(TEMPLE.z - TEMPLE.d / 2) - lo, d = TEMPLE.d;
  const ground = (zl: number) => lo + (lift * (zl + d / 2)) / d;
  return { top: ground(d / 2 - 0.3) + 0.45, stepsLow: ground(0.35 - 6 * 0.28), baseFront: TEMPLE.z - 0.35, baseBack: TEMPLE.z - 6.75, stepsFoot: TEMPLE.z + 1.33, hallFront: TEMPLE.z - 1.7, hallBack: TEMPLE.z - 6.4, porch: TEMPLE.z - 0.6 };
})();
PLATFORMS.push({ x0: TEMPLE.x - 4.6, x1: TEMPLE.x + 4.6, z0: T.baseBack, z1: T.baseFront, y: T.top });
RAMPS.push({ x0: TEMPLE.x - 1.2, x1: TEMPLE.x + 1.2, z0: T.baseFront, z1: T.stepsFoot, y0: T.top, y1: T.stepsLow, style: 'drawn' });

/** A wall at a slant, as short pieces (each one's box is small): collision boxes are square to x and z. */
function slant(a: XZ, b: XZ, h: number): Barrier[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12));
  const at = (k: number): XZ => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
  return Array.from({ length: n }, (_, k): Barrier => ({ a: at(k), b: at(k + 1), kind: 'facade', h, t: 0.1, mode: 'explore' }));
}

/** The temple's grounds, base, steps and hall, and the masjid's steps, yard and prayer hall: rooms, walls, gates. */
const WORSHIP = (() => {
  const tx0 = TEMPLE.x - TEMPLE.w / 2, tx1 = TEMPLE.x + TEMPLE.w / 2, tz0 = TEMPLE.z - TEMPLE.d / 2, gz = TEMPLE_GATE.z, gh = TEMPLE_GATE.half;
  const M = MASJID_YARD, st = M.steps, sx0 = MASJID.x + st.x0, sx1 = MASJID.x + st.x1, wz = MASJID.z + M.wallZ, bz = MASJID.z + M.backZ;
  const mx0 = MASJID.x - M.sideX, mx1 = MASJID.x + M.sideX;
  const f = (a: XZ, b: XZ): Barrier => ({ a, b, kind: 'facade', h: 2, t: 0.15, mode: 'explore' });
  const rect = (x0: number, z0: number, x1: number, z1: number) => [f([x0, z0], [x1, z0]), f([x0, z1], [x1, z1]), f([x0, z0], [x0, z1]), f([x1, z0], [x1, z1])];
  const barriers: Barrier[] = [
    // the temple: its sides and back, its front either side of the gate; the raised base's edges (but its steps), and the
    // hall's walls with its door open (Dec 2026: you can go in; raiwai.ts hinduTemple draws it)
    f([tx0, 22.3], [tx0, tz0]), f([tx1, 22.3], [tx1, tz0]), f([tx0, tz0], [tx1, tz0]),
    f([tx0, gz], [TEMPLE.x - gh, gz]), f([TEMPLE.x + gh, gz], [tx1, gz]),
    f([TEMPLE.x - 4.6, T.baseFront], [TEMPLE.x - 1.25, T.baseFront]), f([TEMPLE.x + 1.25, T.baseFront], [TEMPLE.x + 4.6, T.baseFront]),
    f([TEMPLE.x - 4.6, T.baseFront], [TEMPLE.x - 4.6, T.baseBack]), f([TEMPLE.x + 4.6, T.baseFront], [TEMPLE.x + 4.6, T.baseBack]), f([TEMPLE.x - 4.6, T.baseBack], [TEMPLE.x + 4.6, T.baseBack]),
    f([TEMPLE.x - 1.25, T.baseFront], [TEMPLE.x - 1.25, T.stepsFoot]), f([TEMPLE.x + 1.25, T.baseFront], [TEMPLE.x + 1.25, T.stepsFoot]),
    f([TEMPLE.x - 4, T.hallFront], [TEMPLE.x - 0.75, T.hallFront]), f([TEMPLE.x + 0.75, T.hallFront], [TEMPLE.x + 4, T.hallFront]),
    f([TEMPLE.x - 4, T.hallFront], [TEMPLE.x - 4, T.hallBack]), f([TEMPLE.x + 4, T.hallFront], [TEMPLE.x + 4, T.hallBack]), f([TEMPLE.x - 4, T.hallBack], [TEMPLE.x + 4, T.hallBack]),
    // the masjid: the footpath's edge either side of the steps, rails up the steps, the yard's walls, the buildings
    { a: [MASJID.x - MASJID.w / 2, 31.6], b: [sx0, 31.6], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    { a: [sx1, 31.6], b: [MASJID.x + MASJID.w / 2, 31.6], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    { a: [sx0, 31.6], b: [sx0, wz - 0.15], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    { a: [sx1, 31.6], b: [sx1, wz - 0.15], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    { a: [MASJID.x - MASJID.w / 2, 31.6], b: [MASJID.x - MASJID.w / 2, wz], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    { a: [MASJID.x + MASJID.w / 2, 31.6], b: [MASJID.x + MASJID.w / 2, wz], kind: 'invisible', h: 1, t: 0.1, mode: 'explore' },
    f([mx0, wz], [sx0, wz]), f([sx1, wz], [mx1, wz]), f([mx0, wz], [mx0, bz]), f([mx1, wz], [mx1, bz]), f([mx0, bz], [mx1, bz]),
    // the masjid's prayer hall: open, with its door (WORSHIP.doors) at x -1.5 to -0.3 on the front (raiwai.ts jameMasjid draws it)
    f([MASJID.x - 1.6, MASJID.z - 2.6], [MASJID.x - 1.5, MASJID.z - 2.6]), f([MASJID.x - 0.3, MASJID.z - 2.6], [MASJID.x + 6.6, MASJID.z - 2.6]),
    f([MASJID.x - 1.6, MASJID.z + 5.4], [MASJID.x + 6.6, MASJID.z + 5.4]), f([MASJID.x - 1.6, MASJID.z - 2.6], [MASJID.x - 1.6, MASJID.z + 5.4]), f([MASJID.x + 6.6, MASJID.z - 2.6], [MASJID.x + 6.6, MASJID.z + 5.4]),
    ...rect(MASJID.x - 7.0, MASJID.z - 0.6, MASJID.x - 1.6, MASJID.z + 5.4),
    // inside the hall: the mihrab's panel across the Qibla corner (the corner behind it is built in), the minbar, the Qurans' shelf.
    // They're turned to the Qibla, and a wall here is a box square to x and z, so a slanting one is a row of small steps
    ...slant(MIHRAB.a, MIHRAB.b, 2.4),
    ...sides(MINBAR).flatMap(([a, b]) => slant(a, b, 1.4)),
    ...rect(QURAN_SHELF.x0, QURAN_SHELF.z0, QURAN_SHELF.x1, QURAN_SHELF.z1),
  ];
  const props: Prim[] = [
    ...[-5.6, 5.6].map((sx): Prim => ({ kind: 'box', min: [TEMPLE.x + sx - 0.08, ROAD_Y - 2, gz - 0.88], max: [TEMPLE.x + sx + 0.08, ROAD_Y + 6, gz - 0.72], color: 'transparent', solid: true })),
    // the porch's four columns, on the base in front of the hall
    ...[-3.8, -1.3, 1.3, 3.8].map((sx): Prim => ({ kind: 'box', min: [TEMPLE.x + sx - 0.2, T.top, T.porch - 0.2], max: [TEMPLE.x + sx + 0.2, T.top + 3, T.porch + 0.2], color: 'transparent', solid: true })),
    ...[-6.9, -1.7].map((lx): Prim => ({ kind: 'box', min: [MASJID.x + lx - 0.12, ROAD_Y, MASJID.z - 2.47], max: [MASJID.x + lx + 0.12, ROAD_Y + 3, MASJID.z - 2.23], color: 'transparent', solid: true })),
    // the shrine at the back of the temple hall: its two steps with Brahma, the diyas and the brass lamp stands (raiwai.ts)
    { kind: 'box', min: [TEMPLE.x - 2.1, T.top, TEMPLE.z - 6.25], max: [TEMPLE.x + 2.1, T.top + 2.3, TEMPLE.z - 4.68], color: 'transparent', solid: true },
  ];
  const rooms: Room[] = [
    { id: 'templehall', name: 'Howell Road Hindu Temple hall', x0: TEMPLE.x - 3.8, x1: TEMPLE.x + 3.8, z0: T.hallBack + 0.2, z1: T.hallFront - 0.2, y: T.top, floor: 'deck', ceiling: false, explore: true },
    { id: 'temple', name: 'Howell Road Hindu Temple', x0: tx0, x1: tx1, z0: tz0, z1: gz, floor: 'grass', ceiling: false, outside: true, ground: true, area: true, explore: true },
    { id: 'masjidsteps', name: 'Raiwai Jame Masjid', x0: sx0, x1: sx1, z0: MASJID.z + st.z0, z1: MASJID.z + st.z1, floor: 'stairs', ceiling: false, outside: true, explore: true },
    { id: 'masjidhall', name: 'Raiwai Jame Masjid prayer hall', x0: MASJID.x - 1.4, x1: MASJID.x + 6.4, z0: MASJID.z - 2.4, z1: MASJID.z + 5.2, y: ROAD_Y + M.lift, floor: 'deck', ceiling: false, cap: ROAD_Y + M.lift + 2.84, explore: true },
    { id: 'masjid', name: 'Raiwai Jame Masjid', x0: mx0 + 0.15, x1: mx1 - 0.15, z0: MASJID.z + st.z1, z1: bz - 0.15, y: ROAD_Y + M.lift, floor: 'grass', ceiling: false, outside: true, area: true, explore: true },
  ];
  const doors: Door[] = [
    { kind: 'hinged', id: 'temple-gate-l', label: 'temple gate', hinge: [TEMPLE.x - gh, gz], width: gh, closed: 0, swing: -Math.PI / 2, color: '#b8bcc0', exterior: true, style: 'bars', height: 1.8, base: groundY(gz), pair: 'temple-gate-r' },
    { kind: 'hinged', id: 'temple-gate-r', label: 'temple gate', hinge: [TEMPLE.x + gh, gz], width: gh, closed: Math.PI, swing: Math.PI / 2, color: '#b8bcc0', exterior: true, style: 'bars', height: 1.8, base: groundY(gz), pair: 'temple-gate-l' },
    // the prayer hall's wooden door: E pushes it open away from you, from the veranda or from inside
    { kind: 'hinged', id: 'masjid-door', label: 'masjid door', hinge: [MASJID.x - 0.34, MASJID.z - 2.5], width: 1.12, closed: Math.PI, swing: -Math.PI / 2, color: '#7a4a2a', exterior: true, base: ROAD_Y + M.lift + 0.02, height: 2.16, bothWays: true },
    { kind: 'hinged', id: 'masjid-gate', label: 'masjid gate', hinge: [sx0, wz], width: sx1 - sx0, closed: 0, swing: Math.PI / 2, color: '#1f8f8c', exterior: true, style: 'bars', height: 1.0, base: ROAD_Y + M.lift },
  ];
  return { barriers, props, rooms, doors };
})();
/** Garden City, the shopping complex after Sardaar Complex (gardenCity.ts): its stairs, their landing, and its first floor. */
const GC = gardenCity(ROAD_Y);
RAMPS.push(...GC.ramps);
PLATFORMS.push(...GC.platforms);
UPPER_FLOORS.push(...GC.upper);
/** The drone airfield behind the giant plots (droneField.ts). */
const DRONES = droneField(ROAD_Y);
/** The USP campus, open to visitors beside the avenue (uspCampus.ts). */
const CAMPUS = uspCampus(ROAD_Y, heightAt);
/** Damodar City, the shopping centre across the road from the gate (damodarCity.ts). */
const DC = damodarCity(ROAD_Y);
/** Screen 1 at Damodar Cinemas: where the engine plays the film. */
export const CINEMA_SCREEN = DC.screen;
/** The hidden reward cards in Damodar City's Digicel and Vodafone shops (what they are: promos.ts). */
export const PROMO_SPOTS = DC.promos;
/** The shops along McFarlane Road, open to walk into (shopInsides.ts). */
const SHOPS_IN = shopInsides(ROAD_Y);

/** A wall line along x at height-less z from x0 to x1, left open at the gaps (doorways, ways in). */
function lineWithGaps(x0: number, x1: number, z: number, gaps: { x0: number; x1: number }[]): Barrier[] {
  const out: Barrier[] = [];
  let at = x0;
  for (const g of gaps.filter((q) => q.x1 > x0 && q.x0 < x1).sort((p, q) => p.x0 - q.x0)) {
    if (g.x0 > at) out.push({ a: [at, z], b: [g.x0, z], kind: 'facade', h: 3, t: 0.12, mode: 'explore' });
    at = Math.max(at, g.x1);
  }
  if (x1 > at) out.push({ a: [at, z], b: [x1, z], kind: 'facade', h: 3, t: 0.12, mode: 'explore' });
  return out;
}

// ── Rooms and outdoor areas ─────────────────────────────────────────────────
// Order matters: roomAt() returns the first match, so stairs and raised floors
// come before the yards they sit over.
export const ROOMS: Room[] = [
  { id: 'lounge', name: 'Lounge', x0: 6.2, x1: 11, z0: 2.5, z1: 13, floor: 'tile', ceiling: true, area: true },
  { id: 'kitchen', name: 'Kitchen', x0: 0, x1: 6.2, z0: 2.5, z1: 8.5, floor: 'tile', ceiling: true, area: true },
  { id: 'dining', name: 'Dining & office', x0: 0, x1: 6.2, z0: 8.5, z1: 13, floor: 'tile', ceiling: true, area: true },
  { id: 'hall', name: 'Hallway', x0: 5.0, x1: 6.2, z0: -4.0, z1: 2.5, floor: 'tile', ceiling: true, area: true },
  { id: 'kids', name: "Kids' room", x0: 6.2, x1: 11, z0: -0.9, z1: 2.5, floor: 'tile', ceiling: true, area: true },
  { id: 'bed3', name: 'Bedroom 3', x0: 6.2, x1: 11, z0: -4.0, z1: -0.9, floor: 'tile', ceiling: true, area: true },
  { id: 'master', name: 'Main bedroom', x0: 5.0, x1: 11, z0: -7.6, z1: -4.0, floor: 'tile', ceiling: true, area: true },
  { id: 'bath', name: 'Bathroom', x0: 0, x1: 5.0, z0: -1.4, z1: 2.5, floor: 'bath', ceiling: true, tiled: true, area: true },
  { id: 'back', name: 'Back room', x0: 0, x1: 5.0, z0: -7.6, z1: -1.4, floor: 'tile', ceiling: true, area: true },
  { id: 'veranda', name: 'Front veranda', x0: 0, x1: 12.3, z0: 13, z1: 15.4, floor: 'veranda', ceiling: true, area: true },
  { id: 'balcony', name: 'Kitchen balcony', x0: -1.52, x1: 0, z0: 2.3, z1: 6.3, floor: 'veranda', ceiling: true, outside: true, area: true },
  { id: 'sidetop', name: 'Side stairs', x0: -2.65, x1: -1.52, z0: 2.35, z1: 3.25, floor: 'concrete', ceiling: false, outside: true },
  { id: 'sidestairs', name: 'Side stairs', x0: -2.65, x1: -1.52, z0: 3.25, z1: 5.25, floor: 'stairs', ceiling: false, outside: true },
  { id: 'vstairs', name: 'Veranda stairs', x0: 11.1, x1: 12.28, z0: 9.6, z1: 13.0, floor: 'stairs', ceiling: false, outside: true },
  { id: 'landing', name: 'Back steps', x0: 0.65, x1: 2.25, z0: -8.6, z1: -7.6, floor: 'deck', ceiling: false, outside: true },
  { id: 'backsteps', name: 'Back steps', x0: 0.65, x1: 2.25, z0: -10.0, z1: -8.6, floor: 'stairs', ceiling: false, outside: true },
  ...TREEHUT.rooms.slice().reverse(),   // downstairs first: roomAt() is the floor below
  { id: 'treeladder', name: 'Treehouse', x0: 2.6, x1: 3.4, z0: 19.4, z1: 20.8, floor: 'stairs', ceiling: false, outside: true },
  { id: 'garden', name: 'Vegetable garden', x0: 11.8, x1: 15.6, z0: -14, z1: -11.0, floor: 'grass', ceiling: false, outside: true, ground: true, area: true },
  { id: 'bure', name: 'Family bure', x0: -2.2, x1: 1.2, z0: -13.7, z1: -11.2, floor: 'deck', ceiling: false, outside: true, ground: true, area: true },
  { id: 'storage', name: 'Storeroom', x0: 11.2, x1: 15.6, z0: -10.6, z1: -7.4, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true },
  { id: 'carport', name: 'Carport', x0: 11.1, x1: 15.6, z0: -7.4, z1: 2.4, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true },
  { id: 'walkway', name: 'Back walkway', x0: 2.25, x1: 11.2, z0: -9.75, z1: -7.7, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true },
  { id: 'driveway', name: 'Driveway', x0: 11.1, x1: 15.65, z0: 2.4, z1: 22.5, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true },
  { id: 'sidepath', name: 'Side path', x0: -2.7, x1: -0.1, z0: -7.7, z1: 15.4, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true },
  { id: 'frontyard', name: 'Front garden', x0: -2.7, x1: 12.3, z0: 15.4, z1: 21.9, floor: 'grass', ceiling: false, outside: true, ground: true, area: true },
  { id: 'backyard', name: 'Back yard', x0: -2.7, x1: 15.65, z0: -14, z1: -7.7, floor: 'grass', ceiling: false, outside: true, ground: true, area: true },
  // Raiwai (exploring): McFarlane Road past the front gate, its footpath and the shops, and the side road beside the neighbours
  { id: 'road', name: 'McFarlane Road', x0: -70, x1: MCFARLANE.x1, z0: 22.5, z1: 29, floor: 'road', ceiling: false, outside: true, ground: true, area: true, explore: true },
  { id: 'footpath', name: 'The shops', x0: SHOP_ROW.x0 - 0.4, x1: SHOP_ROW.x1 + 0.4, z0: 29, z1: 31.6, floor: 'concrete', ceiling: false, outside: true, ground: true, area: true, explore: true },
  { id: 'footwest', name: 'McFarlane Road', x0: -70, x1: SHOP_ROW.x0 - 0.4, z0: 29, z1: 31.6, floor: 'concrete', ceiling: false, outside: true, ground: true, explore: true },
  { id: 'footeast', name: 'McFarlane Road', x0: SHOP_ROW.x1 + 0.4, x1: MCFARLANE.x1, z0: 29, z1: 31.6, floor: 'concrete', ceiling: false, outside: true, ground: true, explore: true },
  // the avenue: the road and its footpath on to the edge of Raiwai, and the lanes between the giant plots
  { id: 'avenue', name: 'McFarlane Road', x0: AVENUE.x0, x1: AVENUE.x1, z0: 22.5, z1: 29, floor: 'road', ceiling: false, outside: true, ground: true, area: true, explore: true },
  { id: 'footavenue', name: 'McFarlane Road', x0: AVENUE.x0, x1: AVENUE.x1, z0: 29, z1: 31.6, floor: 'concrete', ceiling: false, outside: true, ground: true, explore: true },
  ...LANES.map((l): Room => ({ ...l, name: 'The giant plots', floor: 'road', ceiling: false, outside: true, ground: true, explore: true })),
  { id: 'sideroad', name: 'Side road', x0: SIDE_ROAD.x0, x1: SIDE_ROAD.x1, z0: SIDE_ROAD.z0, z1: 22.5, floor: 'road', ceiling: false, outside: true, ground: true, area: true, explore: true },
  // Garden City: its car park, the covered walkway and the units being built
  ...GC.rooms,
  // the USP campus: its gate, plaza, paths and lawns
  ...CAMPUS.rooms,
  // the drone airfield: the runway, the factory and the tarmac round them
  ...DRONES.rooms,
  // Damodar City: the way in, the car park, the walkway, inside BSP
  ...DC.rooms,
  // inside the shops along McFarlane Road
  ...SHOPS_IN.rooms,
  // the temple's grounds, the masjid's steps and yard
  ...WORSHIP.rooms,
  ...LOOK.rooms,
  // Loma Castle Playground: the bouncy castle, the slide, the playground round them
  ...PLAY.rooms,
  POLL.room,
  EHOUSE.room,
];

// The house footprint (interior faces of the exterior walls sit 0.1 inside these).
export const HOUSE = { x0: 0, x1: 11, z0: -7.6, z1: 13 };

// ── Walls ───────────────────────────────────────────────────────────────────
export const WALLS: WallRun[] = [
  // Exterior
  { at: 'x', line: 0, from: -7.6, to: 13, t: EXT_T, exterior: true, outward: -1, openings: [
    { kind: 'window', id: 'w-back', from: -5.6, to: -4.4, sill: 1.0, top: DOOR_TOP },
    { kind: 'window', id: 'w-bath', from: 0.4, to: 1.0, sill: 1.45, top: 1.95 },
    { kind: 'door', id: 'kback', from: 3.3, to: 4.15 },
    { kind: 'window', id: 'w-dine-w', from: 9.6, to: 11.0, sill: 0.9, top: DOOR_TOP },
  ] },
  { at: 'z', line: 13, from: 0, to: 11, t: EXT_T, exterior: true, outward: 1, openings: [
    { kind: 'window', id: 'w-dine-s', from: 2.2, to: 3.8, sill: 0.9, top: DOOR_TOP },
    { kind: 'door', id: 'slider', from: 7.2, to: 10.2, top: 2.1 },
  ] },
  { at: 'x', line: 11, from: -7.6, to: 13, t: EXT_T, exterior: true, outward: 1, openings: [
    { kind: 'window', id: 'w-master-e', from: -6.4, to: -5.2, sill: 0.95, top: DOOR_TOP },
    { kind: 'window', id: 'w-bed3', from: -2.9, to: -1.9, sill: 1.0, top: DOOR_TOP },
    { kind: 'window', id: 'w-kids', from: 0.4, to: 1.6, sill: 0.95, top: DOOR_TOP },
    { kind: 'window', id: 'w-lounge', from: 4.0, to: 5.4, sill: 0.9, top: DOOR_TOP },
  ] },
  { at: 'z', line: -7.6, from: 0, to: 11, t: EXT_T, exterior: true, outward: -1, openings: [
    { kind: 'door', id: 'back', from: 1.0, to: 1.9 },
    { kind: 'window', id: 'w-master-n', from: 7.4, to: 8.6, sill: 1.1, top: DOOR_TOP },
  ] },
  // Interior
  { at: 'z', line: 2.5, from: 0.1, to: 5.0, t: INT_T, openings: [] },            // kitchen | bathroom
  { at: 'z', line: 2.5, from: 6.2, to: 10.9, t: INT_T, openings: [] },           // lounge | kids
  { at: 'x', line: 5.0, from: -4.0, to: 2.575, t: INT_T, openings: [             // hallway, west side
    { kind: 'door', id: 'bath', from: 0.2, to: 1.0 },
    { kind: 'door', id: 'backroom', from: -3.2, to: -2.4 },
  ] },
  { at: 'x', line: 6.2, from: -4.0, to: 2.575, t: INT_T, openings: [             // hallway, east side
    { kind: 'door', id: 'kids', from: 1.5, to: 2.3 },
    { kind: 'door', id: 'bed3', from: -3.4, to: -2.6 },
  ] },
  { at: 'z', line: -1.4, from: 0.1, to: 5.0, t: INT_T, openings: [] },           // bathroom | back room
  { at: 'z', line: -0.9, from: 6.2, to: 10.9, t: INT_T, openings: [] },          // kids | bedroom 3
  { at: 'z', line: -4.0, from: 5.0, to: 10.9, t: INT_T, openings: [              // hallway end | main bedroom
    { kind: 'door', id: 'master', from: 5.15, to: 6.05 },
  ] },
  { at: 'x', line: 5.0, from: -7.5, to: -4.0, t: INT_T, openings: [] },          // back room | main bedroom
  { at: 'x', line: 6.2, from: 8.6, to: 12.95, t: INT_T, openings: [] },          // dining | lounge
  { at: 'x', line: 2.2, from: -1.4, to: 2.5, t: INT_T, openings: [               // bathroom stall fronts
    { kind: 'door', id: 'shower', from: -0.9, to: -0.2 },
    { kind: 'gap', from: 1.2, to: 1.9, top: DOOR_TOP },
  ] },
  { at: 'z', line: 0.55, from: 0.1, to: 2.2, t: INT_T, openings: [] },           // shower | toilet partition
];

// ── Doors ───────────────────────────────────────────────────────────────────
const HALF_PI = Math.PI / 2;
export const DOORS: Door[] = [
  { kind: 'slide', id: 'slider', label: 'sliding door', line: 13, from: 7.2, to: 10.2 },
  { kind: 'hinged', id: 'bath', label: 'bathroom door', hinge: [5.0, 0.2], width: 0.8, closed: HALF_PI, swing: HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'backroom', label: 'back room door', hinge: [5.0, -3.2], width: 0.8, closed: HALF_PI, swing: HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'kids', label: "kids' room door", hinge: [6.2, 2.3], width: 0.8, closed: -HALF_PI, swing: HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'bed3', label: 'bedroom door', hinge: [6.2, -3.4], width: 0.8, closed: HALF_PI, swing: -HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'master', label: 'bedroom door', hinge: [6.05, -4.0], width: 0.9, closed: Math.PI, swing: HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'shower', label: 'shower door', hinge: [2.2, -0.9], width: 0.7, closed: HALF_PI, swing: -HALF_PI, color: C.doorWood },
  { kind: 'hinged', id: 'back', label: 'back door', hinge: [1.0, -7.6], width: 0.9, closed: 0, swing: -HALF_PI, color: '#8a4a26', exterior: true },
  { kind: 'hinged', id: 'kback', label: 'kitchen door', hinge: [0, 3.3], width: 0.85, closed: HALF_PI, swing: -HALF_PI, color: '#8a4a26', exterior: true },
  { kind: 'hinged', id: 'vgate', label: 'veranda gate', hinge: [11.13, 13.0], width: 1.12, closed: 0, swing: HALF_PI, color: '#b9bec2', exterior: true, style: 'grille', height: 2.0 , bothWays: true },
  { kind: 'hinged', id: 'sgate', label: 'side gate', hinge: [-2.63, 5.25], width: 1.08, closed: 0, swing: HALF_PI, color: C.rail, exterior: true, style: 'bars', height: 1.5, base: groundY(5.25) },
  { kind: 'hinged', id: 'cdoor', label: 'storeroom door', hinge: [14.2, -7.4], width: 0.8, closed: 0, swing: HALF_PI, color: '#e9e6de', exterior: true, base: BACK_Y },
  { kind: 'hinged', id: 'gateL', label: 'front gate', hinge: [12.47, 21.95], width: 1.5, closed: 0, swing: -HALF_PI, color: C.grille, exterior: true, style: 'grille', height: 1.5, base: groundY(21.95), pair: 'gateR' , bothWays: true },
  { kind: 'hinged', id: 'gateR', label: 'front gate', hinge: [15.48, 21.95], width: 1.5, closed: Math.PI, swing: HALF_PI, color: C.grille, exterior: true, style: 'grille', height: 1.5, base: groundY(21.95), pair: 'gateL' , bothWays: true },
  // Raiwai (exploring): the shops' doors along McFarlane Road, Damodar City's and Garden City's doors and gate
  ...SHOPS_IN.doors,
  ...DC.doors,
  ...GC.doors,
  // the temple's gate, and the gate at the top of the masjid's steps
  ...WORSHIP.doors,
];

// ── Windows (every window opening on an exterior wall) ─────────────────────
const CURTAINS: Record<string, WindowSpec['curtain']> = {
  'w-back': 'sheer', 'w-bath': undefined, 'w-dine-w': 'sheer', 'w-dine-s': 'polka',
  'w-master-e': 'gold', 'w-bed3': 'towel', 'w-kids': 'floral', 'w-lounge': 'sheer', 'w-master-n': 'gold',
};

export const WINDOWS: WindowSpec[] = WALLS.flatMap((wall) =>
  wall.openings
    .filter((o) => o.kind === 'window' && o.id)
    .map((o) => ({
      id: o.id as string,
      at: wall.at,
      line: wall.line,
      from: o.from,
      to: o.to,
      sill: o.sill ?? 0.9,
      top: o.top ?? DOOR_TOP,
      outward: wall.outward ?? 1,
      curtain: CURTAINS[o.id as string],
      grille: true,
    })),
);

// ── Furniture helpers (pure data) ───────────────────────────────────────────
type P = Prim[];
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, solid = false, extra: Partial<Extract<Prim, { kind: 'box' }>> = {}): Prim =>
  ({ kind: 'box', min: [x0, y0, z0], max: [x1, y1, z1], color, solid, ...extra });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: string, solid = false, seg = 12, top?: number): Prim =>
  ({ kind: 'cyl', base: [x, y, z], r, h, color, solid, seg, top });
/** A cylinder lying along x or z, centred on (x, y, z). */
const lying = (axis: 'x' | 'z', x: number, y: number, z: number, r: number, len: number, color: string, solid = false, seg = 16): Prim =>
  ({ kind: 'cyl', base: [x, y, z], r, h: len, color, solid, seg, axis });

/** A chair seen as seat, back and four legs. `face` is the direction the sitter looks. */
function chair(x: number, z: number, face: 'n' | 's' | 'e' | 'w', color: string = C.greyChair, solid = true): P {
  const s = 0.23;
  const out: P = [box(x - s, 0.42, z - s, x + s, 0.5, z + s, color, solid)];
  const legs: XZ[] = [[x - s + 0.03, z - s + 0.03], [x + s - 0.03, z - s + 0.03], [x - s + 0.03, z + s - 0.03], [x + s - 0.03, z + s - 0.03]];
  for (const [lx, lz] of legs) out.push(box(lx - 0.02, 0, lz - 0.02, lx + 0.02, 0.42, lz + 0.02, C.black));
  const back = 1.0;
  if (face === 'e') out.push(box(x - s, 0.5, z - s, x - s + 0.06, back, z + s, color));
  if (face === 'w') out.push(box(x + s - 0.06, 0.5, z - s, x + s, back, z + s, color));
  if (face === 's') out.push(box(x - s, 0.5, z - s, x + s, back, z - s + 0.06, color));
  if (face === 'n') out.push(box(x - s, 0.5, z + s - 0.06, x + s, back, z + s, color));
  return out;
}

/** A bed: frame, mattress, sheet, pillows and a headboard against `head`. */
function bed(x0: number, z0: number, x1: number, z1: number, head: 'n' | 'e' | 's' | 'w', sheet: string, frame: string, metal = false): P {
  const out: P = [
    box(x0, 0, z0, x1, 0.36, z1, frame, true),
    box(x0 + 0.03, 0.36, z0 + 0.03, x1 - 0.03, 0.52, z1 - 0.03, sheet),
  ];
  const hb = metal ? C.black : frame;
  const pillow = (px0: number, pz0: number, px1: number, pz1: number) => out.push(box(px0, 0.52, pz0, px1, 0.64, pz1, '#f4f1ea'));
  const w = x1 - x0, d = z1 - z0;
  if (head === 'n') { out.push(box(x0, 0, z0 - 0.06, x1, 1.05, z0, hb)); pillow(x0 + 0.1, z0 + 0.08, x0 + w / 2 - 0.05, z0 + 0.45); if (w > 1.2) pillow(x0 + w / 2 + 0.05, z0 + 0.08, x1 - 0.1, z0 + 0.45); }
  if (head === 'e') { out.push(box(x1, 0, z0, x1 + 0.06, 1.05, z1, hb)); pillow(x1 - 0.45, z0 + 0.1, x1 - 0.08, z0 + d / 2 - 0.05); if (d > 1.2) pillow(x1 - 0.45, z0 + d / 2 + 0.05, x1 - 0.08, z1 - 0.1); }
  if (head === 's') { out.push(box(x0, 0, z1, x1, 1.05, z1 + 0.06, hb)); pillow(x0 + 0.1, z1 - 0.45, x1 - 0.1, z1 - 0.08); }
  if (head === 'w') { out.push(box(x0 - 0.06, 0, z0, x0, 1.05, z1, hb)); pillow(x0 + 0.08, z0 + 0.1, x0 + 0.45, z1 - 0.1); }
  if (metal) {
    // the kids' beds have turned wooden posts on black metal frames
    for (const [px, pz] of head === 'n' ? [[x0, z0], [x1, z0]] as XZ[] : [[x0, z1], [x1, z1]] as XZ[]) out.push(cyl(px, 0, pz, 0.04, 1.15, C.oak));
  }
  return out;
}

/** A sofa facing `face`. */
function sofa(x0: number, z0: number, x1: number, z1: number, face: 'n' | 's' | 'e' | 'w', color: string): P {
  const out: P = [box(x0, 0, z0, x1, 0.42, z1, color, true)];
  const t = 0.22;
  if (face === 'e') out.push(box(x0, 0.42, z0, x0 + t, 0.85, z1, color), box(x0, 0.42, z0, x1, 0.62, z0 + 0.18, color), box(x0, 0.42, z1 - 0.18, x1, 0.62, z1, color));
  if (face === 'w') out.push(box(x1 - t, 0.42, z0, x1, 0.85, z1, color), box(x0, 0.42, z0, x1, 0.62, z0 + 0.18, color), box(x0, 0.42, z1 - 0.18, x1, 0.62, z1, color));
  if (face === 'n') out.push(box(x0, 0.42, z1 - t, x1, 0.85, z1, color), box(x0, 0.42, z0, x0 + 0.18, 0.62, z1, color), box(x1 - 0.18, 0.42, z0, x1, 0.62, z1, color));
  if (face === 's') out.push(box(x0, 0.42, z0, x1, 0.85, z0 + t, color), box(x0, 0.42, z0, x0 + 0.18, 0.62, z1, color), box(x1 - 0.18, 0.42, z0, x1, 0.62, z1, color));
  return out;
}

/** Dark-wood base cabinets with a counter top and door seams. */
function cabinets(x0: number, z0: number, x1: number, z1: number, h = 0.9): P {
  return [
    box(x0, 0, z0, x1, h - 0.04, z1, C.darkWood, true),
    box(x0 - 0.02, h - 0.04, z0 - 0.02, x1 + 0.02, h, z1 + 0.02, C.counter),
    box(x0, 0, z0, x1, 0.08, z1, C.counter),
  ];
}

function ceilingLight(x: number, z: number, along: 'x' | 'z' = 'x'): P {
  const l = 0.6, w = 0.07;
  return along === 'x'
    ? [box(x - l, CEIL_H - 0.06, z - w, x + l, CEIL_H - 0.005, z + w, '#ffffff', false, { emissive: true })]
    : [box(x - w, CEIL_H - 0.06, z - l, x + w, CEIL_H - 0.005, z + l, '#ffffff', false, { emissive: true })];
}

function pottedPlant(x: number, z: number, s = 1, y = 0): P {
  return [
    cyl(x, y, z, 0.2 * s, 0.35 * s, '#a0522d', true, 10, 0.24 * s),
    { kind: 'cone', base: [x, y + 0.35 * s, z], r: 0.32 * s, h: 0.9 * s, color: '#3f8f3a', seg: 6 },
    { kind: 'cone', base: [x, y + 0.7 * s, z], r: 0.24 * s, h: 0.7 * s, color: '#4fa646', seg: 6 },
  ];
}

// ── Furniture, room by room ─────────────────────────────────────────────────
export const PROPS: Prim[] = [
  // Lounge — TV wall to the east, sofas, rug, round coffee table
  box(10.5, 0, 7.1, 10.92, 0.5, 9.3, C.oak, true),
  box(10.52, 0.05, 7.2, 10.54, 0.45, 8.1, '#8f6d43'),
  box(10.7, 0.5, 7.9, 10.78, 0.56, 8.5, C.black),
  box(10.74, 0.56, 7.45, 10.8, 1.35, 8.95, C.black, false, { tex: 'tv:-x' }),
  box(7.5, 0, 6.6, 10.3, 0.006, 10.2, C.rug, false, { tex: 'rug:+y' }),
  ...sofa(7.3, 6.7, 8.2, 9.5, 'e', C.sofa),
  ...sofa(8.0, 10.6, 10.0, 11.5, 'n', C.sofa2),
  cyl(9.3, 0, 8.2, 0.42, 0.45, '#5f4a35', true, 16),
  cyl(9.3, 0.45, 8.2, 0.44, 0.03, '#3e3024', false, 16),
  ...pottedPlant(10.55, 12.5),
  ...ceilingLight(8.6, 6.5), ...ceilingLight(8.6, 10.6),
  box(10.4, 0, 3.0, 10.9, 0.75, 3.6, C.oak, true),           // side table under the lounge window
  ...sofa(10.05, 9.6, 10.85, 10.4, 'w', '#d9875a'),           // the orange armchair beside the TV
  box(7.45, 0, 5.75, 8.15, 0.32, 6.45, '#c9b48a', true),      // baby's bassinet: stand…
  box(7.47, 0.32, 5.77, 8.13, 0.54, 6.43, '#e8d9b5'),         // …woven basket
  box(7.53, 0.4, 5.83, 8.07, 0.44, 6.37, '#f4f0ea'),          // …and mattress

  // Pillar between counter and lounge, with the "Welcome Home" key holder
  box(5.95, 0, 8.1, 6.45, WALL_H, 8.6, C.wall, true),
  box(6.45, 1.5, 8.18, 6.47, 1.68, 8.52, C.frameWood, false, { tex: 'welcome:+x' }),

  // Kitchen — cabinets along the back wall, stove, fridge by the hallway, island, peninsula
  ...cabinets(0.1, 2.6, 1.5, 3.2),
  box(1.5, 0, 2.6, 2.25, 0.9, 3.2, C.steel, true),
  box(1.52, 0.12, 3.2, 2.23, 0.62, 3.21, '#2a2c2f'),
  cyl(1.68, 0.9, 2.78, 0.07, 0.02, C.black), cyl(2.07, 0.9, 2.78, 0.07, 0.02, C.black),
  cyl(1.68, 0.9, 3.02, 0.07, 0.02, C.black), cyl(2.07, 0.9, 3.02, 0.07, 0.02, C.black),
  cyl(2.07, 0.92, 2.95, 0.16, 0.18, '#c9cdd1'),               // pot on the stove
  ...cabinets(2.25, 2.6, 3.9, 3.2),
  box(0.4, 1.45, 2.6, 1.45, 2.2, 2.95, C.darkWood),           // upper cabinets
  box(2.4, 1.45, 2.6, 3.9, 2.2, 2.95, C.darkWood),
  box(1.55, 1.75, 2.6, 2.2, 1.95, 2.95, '#8b9196'),           // range hood
  box(0.15, 0.9, 2.58, 3.9, 1.45, 2.6, '#f2f0ea'),            // splashback tiles
  box(3.95, 0, 2.62, 4.75, 1.75, 3.32, C.fridge, true),       // fridge, right next to the hallway
  box(4.0, 1.05, 3.32, 4.7, 1.06, 3.33, '#c8c7c2'),
  box(0.1, 0, 4.25, 0.7, 2.2, 5.45, C.darkWood, true),        // tall pantry cupboard, beside the back door
  box(0.7, 1.0, 4.8, 0.71, 1.4, 4.83, '#d9d9d9'),
  box(0.12, 2.2, 4.4, 0.24, 2.42, 4.52, '#c0392b'), box(0.3, 2.2, 4.4, 0.42, 2.42, 4.52, '#c0392b'),   // spray cans on top
  ...cabinets(0.1, 5.6, 0.7, 7.4),                             // sink run on the west wall
  box(0.18, 0.86, 6.1, 0.62, 0.91, 6.8, '#c7ccd0'),
  box(2.3, 0, 5.0, 3.3, 0.86, 6.2, C.darkWood, true),         // island
  box(2.25, 0.86, 4.95, 3.35, 0.9, 6.25, '#7a5a2e'),
  cyl(2.8, 0.9, 5.45, 0.22, 0.14, C.basinLime, false, 14, 0.27),
  ...cabinets(5.65, 4.9, 6.3, 8.1, 0.95),                      // peninsula counter
  box(6.2, 0.95, 4.9, 6.3, 1.12, 8.1, C.darkWood),            // its raised back lip
  cyl(5.95, 0.95, 7.2, 0.09, 0.26, '#d8d2c6'),                // kettle
  cyl(5.9, 0.95, 6.3, 0.15, 0.1, '#c9cdd1'),                  // bowl
  ...ceilingLight(2.6, 4.2), ...ceilingLight(2.6, 7.0),
  box(0, CEIL_H - 0.18, 8.45, 5.95, CEIL_H, 8.6, C.trim),     // ceiling beam over kitchen | dining

  // Dining & office — long table, grey chairs, desk under the west window
  box(2.4, 0.72, 9.4, 3.5, 0.78, 12.0, '#5a3220', true),
  box(2.45, 0, 9.45, 2.55, 0.72, 9.55, '#4a2818', true), box(3.35, 0, 9.45, 3.45, 0.72, 9.55, '#4a2818', true),
  box(2.45, 0, 11.85, 2.55, 0.72, 11.95, '#4a2818', true), box(3.35, 0, 11.85, 3.45, 0.72, 11.95, '#4a2818', true),
  box(2.42, 0, 9.42, 3.48, 0.72, 11.98, 'transparent', true, { crawl: true }),  // collision skirt for the table
  ...chair(2.05, 9.9, 'e'), ...chair(2.05, 10.8, 'e'), ...chair(2.05, 11.6, 'e'),
  ...chair(3.85, 9.9, 'w'), ...chair(3.85, 10.8, 'w'), ...chair(3.85, 11.6, 'w'),
  box(2.95, 0.78, 10.3, 3.25, 0.98, 10.9, '#c79a3b'),         // pineapples / fruit bowl
  box(0.15, 0.72, 9.0, 0.9, 0.76, 10.7, '#6a3c22', true),
  box(0.17, 0, 9.02, 0.88, 0.72, 10.68, '#5a321c', true, { crawl: true }),
  box(0.35, 0.76, 9.5, 0.4, 1.15, 10.1, C.black),             // monitor
  box(0.38, 0.76, 9.7, 0.6, 0.8, 9.9, C.black),
  box(0.5, 0.76, 10.15, 0.78, 0.78, 10.55, '#3b3d41'),        // laptop
  box(0.15, 0, 11.2, 0.75, 0.62, 11.85, C.black, true),        // printer cabinet
  box(0.2, 0.62, 11.25, 0.7, 0.86, 11.8, '#2b2d31'),          // printer
  ...chair(1.25, 9.8, 'w', '#222326'),
  box(4.6, 0, 12.25, 5.25, 1.7, 12.9, '#b8bcc0', true),       // stainless fridge
  box(5.5, 0, 12.4, 5.95, 1.1, 12.85, '#c9ccce', true),       // water dispenser
  box(5.6, 1.1, 12.5, 5.85, 1.45, 12.75, '#dfe6ea'),
  box(6.115, 1.85, 10.0, 6.125, 2.25, 10.4, '#2b2f33', false, { tex: 'clock:-x' }),
  ...ceilingLight(3.0, 10.7, 'z'),

  // Hallway — ceiling hatch and a tube light
  box(5.25, CEIL_H - 0.01, -1.6, 5.95, CEIL_H, -0.9, '#3a3631'),
  ...ceilingLight(5.6, 0.8, 'z'),

  // Kids' room — two single beds, mosquito net, laundry basket, mat
  ...bed(6.45, -0.8, 7.45, 1.15, 'n', C.sheetBeige, C.oak, true),
  ...bed(8.35, -0.8, 9.35, 1.15, 'n', C.sheetWhite, C.oak, true),
  { kind: 'cone', base: [8.85, 1.35, 0.15], r: 0.62, h: 1.18, color: '#ffffff', seg: 14, opacity: 0.42 },
  cyl(8.85, 1.25, 0.15, 0.11, 0.18, '#ffffff'),
  cyl(7.95, 0, 2.05, 0.24, 0.42, C.pink, true, 14, 0.27),
  box(9.6, 0, 1.4, 10.4, 0.01, 1.9, '#b9b2a4'),
  ...ceilingLight(8.6, 0.8),

  // Bedroom 3 — double bed under the window, fan, ironing board, chair
  ...bed(8.9, -3.2, 10.9, -1.7, 'e', '#c9ccd2', '#d8d4cc'),
  box(7.2, 0.82, -3.88, 8.5, 0.86, -3.52, '#d39aa8', true),   // ironing board
  box(7.4, 0, -3.75, 7.44, 0.82, -3.65, '#555'), box(8.26, 0, -3.75, 8.3, 0.82, -3.65, '#555'),
  cyl(8.1, 0.86, -3.7, 0.08, 0.12, '#3b3b40'),                // iron
  cyl(7.9, 0, -2.45, 0.22, 0.04, C.black, true, 12),          // fan base
  cyl(7.9, 0.04, -2.45, 0.025, 1.1, C.black, false, 8),       // fan pole (head is animated)
  ...chair(6.95, -1.35, 'e', '#5b4a40'),
  ...ceilingLight(8.6, -2.45),

  // Main bedroom — double bed against the north wall, wardrobe, blue mat
  ...bed(7.2, -7.5, 8.8, -5.4, 'n', C.quilt, '#5e2f1b'),
  box(10.3, 0, -7.45, 10.9, 2.1, -5.6, C.darkWood, true),     // wardrobe
  box(10.29, 0.1, -6.53, 10.3, 2.0, -6.52, '#3e1c10'),
  box(9.3, 0, -7.4, 9.8, 0.55, -6.9, C.darkWood, true),       // bedside drawers
  box(5.3, 0, -5.2, 6.0, 0.01, -4.5, '#3b82c4'),              // blue mat
  cyl(9.6, 0, -4.6, 0.25, 0.7, '#e8e6e0', true, 10),          // stack of toilet rolls (bought in bulk)
  ...ceilingLight(8.0, -5.8),

  // Bathroom — two stalls on the west, vanity by the door, mosaic band on the tiles
  box(4.3, 0, -1.25, 4.9, 0.85, -0.45, '#e9e7e1', true),      // vanity
  box(4.35, 0.85, -1.15, 4.85, 0.9, -0.55, '#d9d9d6'),
  box(4.86, 1.1, -1.1, 4.9, 1.8, -0.6, '#cfe6ee'),            // mirror
  box(0.15, 0, 1.6, 0.6, 0.4, 2.1, '#f2f2f0', true),          // toilet
  box(0.12, 0.4, 1.6, 0.3, 0.85, 2.1, '#f2f2f0', true),
  cyl(0.95, 0.001, -0.45, 0.06, 0.004, '#8a8f94'),            // shower drain
  cyl(0.25, 1.9, -0.45, 0.08, 0.06, '#c0c4c8'),               // shower head
  ...ceilingLight(3.6, 0.6, 'z'),

  // Back room — laundry and storage by the back door
  box(0.15, 0, -6.4, 0.8, 0.85, -5.75, '#f0f0ec', true),      // washing machine
  cyl(0.8, 0.45, -6.08, 0.18, 0.005, '#3a4148'),
  box(3.6, 0, -7.45, 4.85, 1.8, -7.0, '#7b5a3c', true),       // shelves
  box(3.7, 0.9, -7.4, 4.1, 1.2, -7.05, '#c79a5b'), box(4.2, 0.9, -7.4, 4.75, 1.25, -7.05, '#b98a4b'),
  box(3.7, 1.35, -7.4, 4.3, 1.62, -7.05, '#d6a868'),
  box(0.15, 0, -3.0, 1.0, 0.6, -2.0, '#c79a5b', true),        // boxes
  box(0.2, 0.6, -2.9, 0.85, 1.0, -2.3, '#b98a4b', true),
  ...ceilingLight(2.5, -4.5),

  // Veranda — storage at the west end, Grandpa's sofa, bench seats, posts, plant
  box(0.3, 0, 14.85, 2.0, 1.3, 15.2, '#c75b7a', true),        // mattress stood on end…
  box(0.25, 1.0, 14.8, 1.4, 1.36, 15.25, '#2563eb'),          // …under a blue tarp
  box(0.15, 0, 13.25, 0.55, 1.1, 14.3, '#9aa0a6', true),      // shoe rack
  box(0.2, 0.3, 13.35, 0.5, 0.38, 13.65, '#5eead4'), box(0.2, 0.62, 13.7, 0.5, 0.7, 14.0, '#f8fafc'), box(0.2, 0.92, 13.4, 0.5, 1.0, 13.7, '#a16207'),
  ...chair(1.25, 14.05, 's', '#6b7a8c'),
  cyl(2.25, 0, 14.55, 0.18, 0.62, '#a07a52', true, 10),        // wooden stool
  box(4.2, 0, 14.5, 6.2, 0.38, 15.25, '#7a5233', true),       // wooden-frame sofa
  box(4.25, 0.38, 14.55, 6.15, 0.5, 15.2, '#4a4444'),
  box(4.2, 0.5, 15.03, 6.2, 1.0, 15.25, '#4a4444'),
  box(4.2, 0.38, 14.5, 4.3, 0.7, 15.25, '#7a5233'), box(6.1, 0.38, 14.5, 6.2, 0.7, 15.25, '#7a5233'),
  box(7.0, 0, 14.8, 9.0, 0.4, 15.25, '#8a6038', true),        // bench seats with blue cushions
  box(7.05, 0.4, 14.82, 7.95, 0.5, 15.23, '#3d4f66'), box(8.05, 0.4, 14.82, 8.95, 0.5, 15.23, '#3d4f66'),
  ...pottedPlant(6.6, 14.8, 1.1),
  ...[0.4, 4.05, 8.05, 12.1].map((x) => cyl(x, 0, 15.2, 0.08, CEIL_H, C.grille, true, 10)),
  ...ceilingLight(6.2, 14.2),
];

// ── The compound ────────────────────────────────────────────────────────────
// Walls, railings and fences outside, all axis-aligned. Each one is solid to
// walk into; 'wall' and 'block' also block sight on the minimap.
export type BarrierKind = 'wall' | 'block' | 'fence' | 'rail' | 'grille' | 'low' | 'invisible' | 'picket' | 'woven' | 'facade';
export interface Barrier {
  a: XZ; b: XZ; kind: BarrierKind; h: number; t?: number; curb?: number;
  /** Only in this mode (the finish line in the hunt; the edge of the map when exploring). */ mode?: GameMode;
  /** Can be jumped when exploring even though it's 'invisible' (a fence drawn as props, like Garden City's palisade). */ jump?: boolean;
  /** Never jumped, even when exploring (the places you unlock with chores keep their fences). */ noJump?: boolean;
  /** A wall with an upper floor over it (world y of its top): anyone up on that floor walks over it. */ top?: number;
  /** A wall of an upper floor (world y of its foot): anyone on the floor below walks under it. */ bottom?: number;
}
export type GameMode = 'hunt' | 'explore';
/** Barriers that apply in a mode. */
export const barriersFor = (mode: GameMode) => BARRIERS.filter((b) => !b.mode || b.mode === mode);

export const BARRIERS: Barrier[] = [
  // front veranda: end wall, scroll-iron railing on the open sides
  { a: [0, 13.0], b: [0, 15.45], kind: 'wall', h: 2.6, t: 0.2 },
  { a: [0.1, 15.35], b: [12.28, 15.35], kind: 'grille', h: 1.0 },
  { a: [12.28, 13.0], b: [12.28, 15.35], kind: 'grille', h: 1.0 },
  // veranda stairs: steel rail on the driveway side, open at the bottom
  { a: [12.3, 9.85], b: [12.3, 13.0], kind: 'rail', h: 0.95, t: 0.06 },
  // kitchen balcony, and the block wall at the top of the side stairs
  { a: [-1.52, 2.3], b: [-0.1, 2.3], kind: 'rail', h: 1.0, t: 0.06 },
  { a: [-1.52, 3.2], b: [-1.52, 6.3], kind: 'rail', h: 1.0, t: 0.06 },
  { a: [-1.52, 6.3], b: [-0.1, 6.3], kind: 'rail', h: 1.0, t: 0.06 },
  { a: [-2.7, 2.35], b: [-1.52, 2.35], kind: 'block', h: 1.4, t: 0.15 },
  // back steps
  { a: [0.65, -9.75], b: [0.65, -7.7], kind: 'rail', h: 0.95, t: 0.06 },
  { a: [2.25, -9.75], b: [2.25, -7.7], kind: 'rail', h: 0.95, t: 0.06 },
  // carport and storeroom walls (the storeroom door sits in the gap at x 14.15–15.05)
  { a: [11.1, -7.4], b: [14.15, -7.4], kind: 'wall', h: 2.5, t: 0.15 },
  { a: [15.05, -7.4], b: [15.6, -7.4], kind: 'wall', h: 2.5, t: 0.15 },
  { a: [15.6, -10.6], b: [15.6, 2.4], kind: 'wall', h: 2.5, t: 0.15 },
  { a: [11.2, -10.6], b: [15.6, -10.6], kind: 'wall', h: 2.5, t: 0.15 },
  { a: [11.2, -10.6], b: [11.2, -9.6], kind: 'wall', h: 2.5, t: 0.15 },
  { a: [11.2, -8.6], b: [11.2, -7.4], kind: 'wall', h: 2.5, t: 0.15 },
  // boundary: chain-link on block posts; a white wall along the driveway and the road
  { a: [-2.7, -14], b: [-2.7, 21.9], kind: 'fence', h: 1.8 },
  // (where the boundary is also the vegetable garden's fence, it can't be jumped: the garden is a place you unlock)
  { a: [-2.7, -14], b: [11.8, -14], kind: 'fence', h: 1.8 },
  { a: [11.8, -14], b: [15.65, -14], kind: 'fence', h: 1.8, noJump: true },
  { a: [15.65, -14], b: [15.65, -11.0], kind: 'fence', h: 1.8, curb: 0.6, noJump: true },
  { a: [15.65, -11.0], b: [15.65, 21.9], kind: 'fence', h: 1.8, curb: 0.6 },
  { a: [-2.7, 21.9], b: [12.25, 21.9], kind: 'fence', h: 1.7, curb: 0.9 },
  { a: [12.25, 21.9], b: [12.45, 21.9], kind: 'block', h: 1.75, t: 0.3 },   // gate pillars
  { a: [15.5, 21.9], b: [15.7, 21.9], kind: 'block', h: 1.75, t: 0.3 },
  // low wall between the front garden and the driveway, open near the bottom
  { a: [12.3, 15.45], b: [12.3, 19.5], kind: 'low', h: 0.6, t: 0.2 },
  // past the gate is the finish: keep runners in front of it (the hunt)
  { a: [12.25, 21.9], b: [12.25, 23.8], kind: 'invisible', h: 1, t: 0.1, mode: 'hunt' },
  { a: [15.7, 21.9], b: [15.7, 23.8], kind: 'invisible', h: 1, t: 0.1, mode: 'hunt' },
  { a: [12.25, 23.8], b: [15.7, 23.8], kind: 'invisible', h: 1, t: 0.1, mode: 'hunt' },
  // exploring: the whole of Raiwai is open, and on into the real Suva on every side (the buildings are solid: collision.ts)
  // the shopfronts, open at each shop's door, where Damodar City's drive comes in, and at Garden City's gate
  ...lineWithGaps(SHOP_ROW.x0 - 0.4, GARDEN_CITY ? GARDEN_CITY.x0 : SHOP_ROW.x1 + 0.4, 31.6, [...SHOP_DOOR_GAPS, ...(DAMODAR_CITY ? [{ x0: DAMODAR_CITY.in0, x1: DAMODAR_CITY.in1 }] : [])]),
  ...SHOPS_IN.barriers,
  ...DC.barriers,
  ...GC.barriers,                                                                                              // Garden City: in through its gate
  { a: [MCFARLANE.x0, 31.6], b: [SHOP_ROW.x0 - 0.4, 31.6], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },   // front walls across the road
  // (with a way through between the teal building and the training ground, to the lookout tower)
  { a: [SHOP_ROW.x1 + 0.4, 31.6], b: [LOOKOUT_PATH.x0, 31.6], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },
  { a: [LOOKOUT_PATH.x1, 31.6], b: [MASJID.x - MASJID.w / 2, 31.6], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },
  ...LOOK.barriers,                                                                                            // the lookout tower: its walls, and the rails up its stairs
  ...EHOUSE.barriers,
  ...POLL.barriers,
  ...PLAY.barriers,                                                                                            // Loma Castle Playground: its fence, the castle's walls, the slide's
  ...WORSHIP.barriers,                                                                                         // the temple's and the masjid's walls (gates open with E)
  { a: [MASJID.x + MASJID.w / 2, 31.6], b: [MCFARLANE.x1, 31.6], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },
  ...CAMPUS.barriers,                                                                                          // the USP campus, beside the avenue
  { a: [SIDE_ROAD.x0, SIDE_ROAD.z0], b: [SIDE_ROAD.x0, 22.3], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },   // walls along the side road
  // (open opposite Loma Castle Playground's gate)
  // (open in front of the Election House, and at the playground's gate)
  { a: [SIDE_ROAD.x1, SIDE_ROAD.z0], b: [SIDE_ROAD.x1, (ELECTION_HOUSE.z0 + ELECTION_HOUSE.z1) / 2 - 1.9], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },
  { a: [SIDE_ROAD.x1, (ELECTION_HOUSE.z0 + ELECTION_HOUSE.z1) / 2 + 1.9], b: [SIDE_ROAD.x1, LOMA.gate[0]], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },
  { a: [SIDE_ROAD.x1, LOMA.gate[1]], b: [SIDE_ROAD.x1, 22.3], kind: 'low', h: 0.9, t: 0.2, mode: 'explore' },

  // ── places you unlock with stars from chores (each has one way in, shut by a lock until then) ──
  // vegetable garden behind the storeroom: a picket fence, the gate on the west side (z -12.9..-12.1)
  { a: [11.8, -11.0], b: [15.65, -11.0], kind: 'picket', h: 0.9, t: 0.08, noJump: true },
  { a: [11.8, -14.0], b: [11.8, -12.9], kind: 'picket', h: 0.9, t: 0.08, noJump: true },
  { a: [11.8, -12.1], b: [11.8, -11.0], kind: 'picket', h: 0.9, t: 0.08, noJump: true },
  // family bure: woven walls, the doorway facing the house (x -0.8..0.2)
  { a: [-2.2, -11.2], b: [-0.8, -11.2], kind: 'woven', h: 1.55, t: 0.12, noJump: true },
  { a: [0.2, -11.2], b: [1.2, -11.2], kind: 'woven', h: 1.55, t: 0.12, noJump: true },
  { a: [-2.2, -13.7], b: [1.2, -13.7], kind: 'woven', h: 1.55, t: 0.12, noJump: true },
  { a: [-2.2, -13.7], b: [-2.2, -11.2], kind: 'woven', h: 1.55, t: 0.12, noJump: true },
  { a: [1.2, -13.7], b: [1.2, -11.2], kind: 'woven', h: 1.55, t: 0.12, noJump: true },
  // treehouse: its walls and rails, and rails up both sides of the ladder
  ...TREEHUT.barriers,
  { a: [2.6, 19.4], b: [2.6, 20.8], kind: 'rail', h: 0.9, t: 0.08, noJump: true },
  { a: [3.4, 19.4], b: [3.4, 20.8], kind: 'rail', h: 0.9, t: 0.08, noJump: true },
];

export const barrierBlocksSight = (b: Barrier) => b.kind === 'wall' || b.kind === 'block' || b.kind === 'woven' || b.kind === 'facade';

/** The barrier's footprint in plan. */
export function barrierRect(b: Barrier): Rect {
  const h = (b.t ?? 0.1) / 2;
  return {
    x0: Math.min(b.a[0], b.b[0]) - (b.a[0] === b.b[0] ? h : 0),
    x1: Math.max(b.a[0], b.b[0]) + (b.a[0] === b.b[0] ? h : 0),
    z0: Math.min(b.a[1], b.b[1]) - (b.a[1] === b.b[1] ? h : 0),
    z1: Math.max(b.a[1], b.b[1]) + (b.a[1] === b.b[1] ? h : 0),
  };
}

export interface Tree { kind: 'palm' | 'banana' | 'bush' | 'breadfruit'; x: number; z: number; s: number }
/** `s` is a size factor (for palms, the height in metres). */
export const TREES: Tree[] = [
  // back yard: banana trees along the fence, one tall palm
  { kind: 'banana', x: -1.9, z: -10.5, s: 1 }, { kind: 'banana', x: 2.4, z: -13.4, s: 1.1 }, { kind: 'banana', x: 6.0, z: -12.6, s: 1 },
  { kind: 'banana', x: 9.4, z: -12.9, s: 1.05 }, { kind: 'banana', x: 10.7, z: -13.4, s: 1 }, { kind: 'palm', x: 4.2, z: -13.3, s: 6 },
  // front garden
  { kind: 'breadfruit', x: 6.9, z: 17.3, s: 1.25 }, { kind: 'bush', x: 0.6, z: 19.6, s: 1.0 }, { kind: 'bush', x: 6.8, z: 20.4, s: 0.9 },
  { kind: 'bush', x: 9.8, z: 19.0, s: 0.9 }, { kind: 'palm', x: -1.6, z: 17.2, s: 5.2 },
  // beyond the fences
  { kind: 'palm', x: -4.2, z: 6, s: 6 }, { kind: 'palm', x: -4.0, z: -3, s: 5.4 }, { kind: 'palm', x: 18.0, z: 9, s: 6.2 },
  { kind: 'palm', x: 18.4, z: -1, s: 5.6 }, { kind: 'palm', x: 16.9, z: -12, s: 6.4 }, { kind: 'breadfruit', x: 17.6, z: 15.5, s: 1.3 },
  { kind: 'breadfruit', x: 18.2, z: 3.5, s: 1.2 }, { kind: 'bush', x: -4.4, z: 12.5, s: 1.5 }, { kind: 'bush', x: -4.5, z: 0.5, s: 1.2 },
  { kind: 'bush', x: 18.5, z: -9, s: 1.4 }, { kind: 'bush', x: -4.0, z: -9.5, s: 1.5 }, { kind: 'banana', x: -4.2, z: -12.5, s: 1 },
];

/** Cars parked along McFarlane Road, all along the north kerb (and the van across from the gate on the south one), so a bus can drive past (z 25.5 to 26 is clear the whole way), clear of the gate and the side road, and in Garden City's car park. Built along x (`across`: nosed into a bay along z instead). (The Nasese bus at the stop by the pool is a drivable vehicle now: vehicles.ts.) */
export interface Parked { x: number; z: number; kind: 'suv' | 'ute'; color: string; facing: 1 | -1; across?: boolean }
export const PARKED: Parked[] = [
  { x: -46, z: 23.2, kind: 'suv', color: '#f2f2f0', facing: 1 },
  { x: -30, z: 23.2, kind: 'ute', color: '#1d1f22', facing: 1 },
  { x: -38, z: 23.2, kind: 'suv', color: '#c9ccce', facing: 1 },     // along from the temple's gate
  { x: 47, z: 23.2, kind: 'suv', color: '#f2f2f0', facing: 1 },
  { x: 66, z: 23.2, kind: 'ute', color: '#f2f2f0', facing: 1 },
  { x: 128, z: 23.2, kind: 'suv', color: '#f2f2f0', facing: 1 },
  { x: 146, z: 23.2, kind: 'ute', color: '#8a8f94', facing: 1 },
  { x: 176, z: 23.2, kind: 'suv', color: '#4b5157', facing: 1 },     // by the training ground
  ...GC.parked,
  ...DC.parked,
];

/** Neighbouring houses, kept plain so they don't copy anyone's real home. */
export interface Neighbour { x0: number; x1: number; z0: number; z1: number; h: number; wall: string; roof: string }
export const NEIGHBOURS: Neighbour[] = [
  { x0: -13, x1: -5.5, z0: -4, z1: 9, h: 5.2, wall: '#e8e4da', roof: '#7a2f2f' },
  { x0: -12, x1: -5.5, z0: 12, z1: 20, h: 4.6, wall: '#dfe7ec', roof: '#3f8f5f' },
  { x0: -1, x1: 9, z0: -25, z1: -17, h: 4.8, wall: '#efe9dc', roof: '#9aa7b3' },
  { x0: 12, x1: 20, z0: -24, z1: -16.5, h: 4.4, wall: '#e8ecef', roof: '#5b8fbf' },
  { x0: 21, x1: 29, z0: -6, z1: 6, h: 5, wall: '#f1efe8', roof: '#c9cdd1' },
];

// Outdoor furniture and clutter, from the photos.
const B = BACK_Y;
const picket = (x0: number, z: number, n: number, y: number): P => [
  ...Array.from({ length: n }, (_, i) => box(x0 + 0.05 + i * 0.2, y, z - 0.03, x0 + 0.13 + i * 0.2, y + 1.25, z + 0.03, '#f4f4f2')),
  box(x0, y + 0.3, z + 0.03, x0 + n * 0.2, y + 0.38, z + 0.07, '#f4f4f2'),
  box(x0, y + 0.9, z + 0.03, x0 + n * 0.2, y + 0.98, z + 0.07, '#f4f4f2'),
  box(x0, y, z - 0.07, x0 + n * 0.2, y + 1.25, z + 0.07, 'transparent', true),
];
PROPS.push(
  // kitchen balcony: blue bucket, a pot plant, washing over the rail
  cyl(-1.2, 0, 5.85, 0.15, 0.28, '#2563eb', true, 12, 0.18),
  ...pottedPlant(-1.15, 4.7, 0.55),
  box(-1.57, 0.35, 3.6, -1.47, 1.0, 4.2, '#b05d7a'), box(-1.57, 0.45, 4.3, -1.47, 1.0, 4.8, '#f1f1ef'), box(-1.57, 0.3, 4.9, -1.47, 1.0, 5.5, '#556b2f'),

  // side path: pot plants, a black corrugated sheet against the fence
  ...pottedPlant(-2.3, 7.0, 0.8, groundY(7.0)), ...pottedPlant(-2.3, 8.3, 0.7, groundY(8.3)),
  box(-2.64, groundY(12.6) - 0.05, 11.4, -2.58, groundY(11.4) + 1.8, 12.6, '#2b2d31', true),

  // back walkway: laundry tubs, gas bottles, wheelie bin, basin, posts and a slatted roof
  box(4.2, B, -8.32, 5.4, B + 0.88, -7.72, C.steel, true),
  box(4.28, B + 0.62, -8.24, 4.76, B + 0.89, -7.8, '#7d858c'), box(4.84, B + 0.62, -8.24, 5.32, B + 0.89, -7.8, '#7d858c'),
  box(4.95, B + 0.95, -7.78, 5.0, B + 1.15, -7.72, '#c0c4c8'),
  cyl(5.75, B, -7.95, 0.17, 0.62, '#c3c8cd', true, 12), cyl(3.85, B, -7.95, 0.17, 0.62, '#c3c8cd', true, 12),
  cyl(5.75, B + 0.62, -7.95, 0.05, 0.08, '#16a34a'), cyl(3.85, B + 0.62, -7.95, 0.05, 0.08, '#2563eb'),
  box(6.3, B, -8.35, 6.85, B + 0.95, -7.75, '#2f7d5b', true), box(6.27, B + 0.95, -8.38, 6.88, B + 1.02, -7.72, '#2a6e50'),
  cyl(5.95, B, -9.25, 0.15, 0.12, '#dc2626', false, 4),
  ...[3.2, 6.6, 10.0].map((x) => cyl(x, B, -9.62, 0.05, 2.5, '#9aa0a6', true, 8)),
  box(2.25, B + 2.5, -9.8, 11.2, B + 2.58, -7.6, '#a2a6a3'),
  box(2.25, B, -9.78, 11.2, B + 0.1, -9.7, C.pebble),
  box(2.5, B, -11.6, 4.0, B + 0.02, -10.9, '#2563eb'),                       // blue tarp on the lawn

  // carport: bench and crate on the side wall, bins, fence panels (the LvTS pickup parked here is a vehicle: vehicles.ts)
  box(15.05, B, -1.4, 15.5, B + 0.45, 0.4, '#8a6a4a', true),
  box(15.0, B, 0.6, 15.52, B + 0.55, 1.2, '#7a4a2e', true),
  box(14.95, B, -6.5, 15.5, B + 1.0, -5.95, '#f2f2f0', true), box(14.6, B, -6.4, 14.92, B + 0.4, -6.0, '#1b1b1d'),
  ...picket(11.4, -7.26, 10, B),
  box(11.1, B + 2.3, 2.3, 15.6, B + 2.5, 2.45, '#6e5a44'),
  box(12.8, B + 2.36, -2.7, 13.8, B + 2.4, -2.6, '#ffffff', false, { emissive: true }),

  // storeroom: satellite dish, fence panels, crates, an old chair, spare wheels, a bulb
  lying('z', 14.4, B + 0.62, -10.4, 0.6, 0.06, '#e5e5e2', true, 24),
  box(14.38, B, -10.36, 14.42, B + 0.62, -10.3, '#9aa0a6'),
  ...picket(11.35, -10.42, 9, B),
  box(11.35, B, -8.4, 12.2, B + 0.7, -7.55, '#8a5a32', true), box(11.4, B + 0.7, -8.3, 12.0, B + 1.05, -7.65, '#a8743f'),
  box(13.0, B + 0.42, -9.3, 13.45, B + 0.47, -8.85, '#d97706', true),
  ...[[13.03, -9.27], [13.42, -9.27], [13.03, -8.88], [13.42, -8.88]].map(([x, z]) => box(x - 0.015, B, z - 0.015, x + 0.015, B + 0.42, z + 0.015, '#3b3b3e')),
  box(13.0, B + 0.47, -8.9, 13.45, B + 0.9, -8.85, '#d97706'),
  lying('x', 15.3, B + 0.33, -9.0, 0.33, 0.22, '#1d1f22', true), lying('x', 15.3, B + 0.33, -9.0, 0.2, 0.23, '#b8bcc0'),
  lying('x', 15.3, B + 0.33, -8.3, 0.33, 0.22, '#1d1f22', true), lying('x', 15.3, B + 0.33, -8.3, 0.2, 0.23, '#b8bcc0'),
  box(13.38, B + 2.2, -9.02, 13.42, B + 2.3, -8.98, '#fff7cc', false, { emissive: true }),
  box(11.2, B + 2.5, -10.6, 15.6, B + 2.6, -7.4, '#5f6468'),

  // the van parked across the road, and the cars parked along McFarlane Road (you bump into them)
  box(3.3, ROAD_Y, 27.2, 7.7, ROAD_Y + 2.2, 28.95, 'transparent', true),
  ...PARKED.map((c) => {
    const [l, w] = c.kind === 'ute' ? [5.2, 1.85] : [4.6, 1.85];
    const [hx, hz] = c.across ? [w / 2, l / 2] : [l / 2, w / 2];
    return box(c.x - hx, ROAD_Y, c.z - hz, c.x + hx, ROAD_Y + 2, c.z + hz, 'transparent', true);
  }),
  // Garden City: the fence, the sign, the building and the building site
  ...GC.props,
  // the USP campus: the plaza's planter, shelter, benches and lamps, the covered walkway, solid tree trunks
  ...CAMPUS.props,
  ...DRONES.props,
  // Damodar City: its sign, car park, shops, BSP and the cinema
  ...DC.props,
  // the shops along McFarlane Road: their walls, windows, insides and LvTS plaques
  ...SHOPS_IN.props,
  // the temple's flag poles and the masjid's veranda posts (you bump into them)
  ...WORSHIP.props,
  ...LOOK.props,
  ...PLAY.props,
  ...EHOUSE.props,
  ...POLL.props,

  // the way out: a green sign on the gate pillar
  box(15.2, groundY(21.9) + 1.55, 21.72, 15.7, groundY(21.9) + 1.75, 21.74, '#16a34a', false, { emissive: true, tex: 'exit:-z' }),
);

// ── Chores and the places they unlock ──────────────────────────────────────
// (the messes, the tools and the locks change during a game, so the engine
// builds those; these are the fixed parts)
{
  const beds = [-13.4, -12.5, -11.6];
  PROPS.push(
    // kitchen bin by the end of the sink run, and the tool rack on the back-room wall
    cyl(0.42, 0, 7.95, 0.17, 0.5, '#4b5563', true, 12), cyl(0.42, 0.5, 7.95, 0.18, 0.03, '#374151'),
    box(1.95, 1.22, -1.5, 3.75, 1.3, -1.44, '#7b5a3c'),
    ...[2.2, 2.85, 3.5].map((x) => box(x - 0.015, 1.12, -1.48, x + 0.015, 1.22, -1.45, '#9aa0a6')),
    // the generator by the back fence: pull its cord when the power goes off (fixit.ts)
    box(GENERATOR.x - GENERATOR.w / 2, B, GENERATOR.z - GENERATOR.d / 2, GENERATOR.x + GENERATOR.w / 2, B + 0.1, GENERATOR.z + GENERATOR.d / 2, '#374151', true),
    box(GENERATOR.x - GENERATOR.w / 2 + 0.06, B + 0.1, GENERATOR.z - GENERATOR.d / 2 + 0.05, GENERATOR.x + GENERATOR.w / 2 - 0.06, B + GENERATOR.h - 0.12, GENERATOR.z + GENERATOR.d / 2 - 0.05, '#f2b705', true),
    box(GENERATOR.x - 0.3, B + 0.3, GENERATOR.z + GENERATOR.d / 2 - 0.05, GENERATOR.x + 0.3, B + 0.55, GENERATOR.z + GENERATOR.d / 2 - 0.03, '#1f2937'),
    box(GENERATOR.x - GENERATOR.w / 2 + 0.02, B + GENERATOR.h - 0.12, GENERATOR.z - GENERATOR.d / 2 + 0.02, GENERATOR.x + GENERATOR.w / 2 - 0.02, B + GENERATOR.h, GENERATOR.z + GENERATOR.d / 2 - 0.02, '#1f2937', true),
    cyl(GENERATOR.x + 0.32, B + GENERATOR.h, GENERATOR.z, 0.06, 0.14, '#9ca3af', false, 10),
    // washing line in the back yard
    cyl(6.7, B, -13.55, 0.04, 2.0, '#9aa0a6', true, 8), cyl(9.1, B, -13.55, 0.04, 2.0, '#9aa0a6', true, 8),
    box(6.7, B + 1.84, -13.56, 9.1, B + 1.85, -13.54, '#e5e7eb'),

    // vegetable garden: three beds of dalo, cassava and bele
    ...beds.map((z) => box(12.2, B, z - 0.26, 15.3, B + 0.14, z + 0.26, '#6b4423')),
    ...[12.5, 13.1, 13.7, 14.3, 14.9].flatMap((x) => [
      { kind: 'cone' as const, base: [x, B + 0.14, -13.4] as XYZ, r: 0.24, h: 0.5, color: '#3f7d3a', seg: 5 },
      cyl(x, B + 0.14, -12.5, 0.025, 0.75, '#8b6a4a', false, 5),
      { kind: 'cone' as const, base: [x, B + 0.7, -12.5] as XYZ, r: 0.22, h: 0.3, color: '#5a9e3f', seg: 5 },
      { kind: 'cone' as const, base: [x, B + 0.14, -11.6] as XYZ, r: 0.2, h: 0.32, color: '#2f6b2f', seg: 6 },
    ]),
    box(15.0, B, -11.35, 15.3, B + 0.35, -11.15, '#a16207'),                     // a crate for the harvest

    // family bure: a thatched roof over woven walls, mats and cushions inside
    { kind: 'cone', base: [-0.5, B + 1.5, -12.45], r: 2.55, h: 2.1, color: '#a9844f', seg: 8 },
    box(-2.05, B + 0.005, -13.55, 1.05, B + 0.02, -11.35, '#c9a46a'),             // big woven mat
    box(-1.9, B + 0.02, -13.4, -0.4, B + 0.04, -12.4, '#7c2d12'), box(-0.2, B + 0.02, -13.4, 0.9, B + 0.04, -12.4, '#1e3a8a'),
    ...[[-1.8, -13.45], [-1.2, -13.45], [-0.6, -13.45], [0.0, -13.45], [0.6, -13.45]].map(([x, z]) => box(x - 0.24, B + 0.04, z - 0.12, x + 0.24, B + 0.32, z + 0.12, ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#a855f7'][Math.round((x + 1.8) / 0.6)])),
    box(-0.9, B, -12.2, -0.1, B + 0.3, -11.7, '#5b3a22', true),                   // low table
    box(-2.13, B + 0.6, -13.0, -2.12, B + 1.3, -11.9, '#3f2a1d'), box(-2.125, B + 0.68, -12.9, -2.115, B + 1.22, -12.0, '#e7d7b8'),   // masi cloth

    ...TREEHUT.props,   // the treehouse (treehouse.ts)
  );
}

// ── The family: where each one is when you play as someone else ─────────────
export type NpcPose = 'stand' | 'sit' | 'lie' | 'ipad' | 'floor';
export interface NpcSpot { pos: XYZ; yaw: number; pose: NpcPose; seat?: number; collide?: boolean }
/**
 * Keyed by character id (see characters.ts). Yaw 0 faces north (-z).
 * Everyone is at home, inside the house (Josese, Dec 2026): in the lounge watching the TV (the LvTS logo is on), round
 * the dining table, and a few standing in the kitchen and dining room. Only visitors arrive in the compound.
 */
/** Facing the lounge TV (on the east wall) from (x, z). */
const toTv = (x: number, z: number) => Math.atan2(-(10.77 - x), -(8.2 - z));
export const NPC_SPOTS: Record<string, NpcSpot> = {
  // the lounge: the long sofa faces the TV, the grey sofa and the orange armchair beside it, the little ones on the rug
  ronlyn: { pos: [7.6, 0, 7.3], yaw: -HALF_PI, pose: 'sit', seat: 0.42 },     // on the sofa, next to the baby
  aisha: { pos: [7.8, 0.45, 6.1], yaw: HALF_PI, pose: 'lie' },                // in the bassinet by the sofa
  hussein: { pos: [7.6, 0, 8.15], yaw: -HALF_PI, pose: 'sit', seat: 0.42 },   // Grandpa, in the middle of the sofa
  zoya: { pos: [7.6, 0, 9.0], yaw: -HALF_PI, pose: 'sit', seat: 0.42 },
  mira: { pos: [8.6, 0, 11.15], yaw: -0.3, pose: 'sit', seat: 0.42 },         // on the grey sofa
  yash: { pos: [9.45, 0, 11.15], yaw: -0.3, pose: 'sit', seat: 0.42 },
  zane: { pos: [10.55, 0, 10.0], yaw: HALF_PI, pose: 'sit', seat: 0.42 },     // in the orange armchair
  nabeeha: { pos: [8.75, 0.01, 7.0], yaw: toTv(8.75, 7.0), pose: 'floor', collide: true },   // on the rug in front of the TV
  emaana: { pos: [8.75, 0.01, 9.45], yaw: toTv(8.75, 9.45), pose: 'floor', collide: true },
  kahaani: { pos: [9.95, 0.01, 6.95], yaw: toTv(9.95, 6.95), pose: 'floor', collide: true },
  maanvi: { pos: [9.75, 0.01, 9.35], yaw: toTv(9.75, 9.35), pose: 'floor', collide: true },
  mahala: { pos: [7.0, 0, 11.0], yaw: toTv(7.0, 11.0), pose: 'ipad', collide: true },        // behind the sofa with her iPad, one eye on the TV
  mikhyle: { pos: [8.0, 0, 4.9], yaw: toTv(8.0, 4.9), pose: 'stand', collide: true },        // standing at the back, watching
  rohan: { pos: [8.9, 0, 4.9], yaw: toTv(8.9, 4.9), pose: 'stand', collide: true },
  sarah: { pos: [9.8, 0, 5.0], yaw: toTv(9.8, 5.0), pose: 'stand', collide: true },
  // the dining room: everyone round the long table, and Dad at the office desk
  nancy: { pos: [1.98, 0, 9.9], yaw: -HALF_PI, pose: 'sit', seat: 0.5 },
  louzanne: { pos: [1.98, 0, 10.8], yaw: -HALF_PI, pose: 'sit', seat: 0.5 },
  alicia: { pos: [1.98, 0, 11.6], yaw: -HALF_PI, pose: 'sit', seat: 0.5 },
  malvin: { pos: [3.92, 0, 9.9], yaw: HALF_PI, pose: 'sit', seat: 0.5 },
  ravi: { pos: [3.92, 0, 10.8], yaw: HALF_PI, pose: 'sit', seat: 0.5 },
  hakeem: { pos: [3.92, 0, 11.6], yaw: HALF_PI, pose: 'sit', seat: 0.5 },
  josese: { pos: [1.36, 0, 9.8], yaw: HALF_PI, pose: 'sit', seat: 0.5 },      // at the office desk
  // standing: in the kitchen by the kettle and the counter, and in the dining room
  maria: { pos: [4.6, 0, 7.3], yaw: -HALF_PI, pose: 'stand', collide: true },
  altaaf: { pos: [3.2, 0, 7.7], yaw: Math.PI, pose: 'stand', collide: true },
  fawzia: { pos: [5.2, 0, 9.0], yaw: HALF_PI, pose: 'stand', collide: true },
};
export const CAT_SPOT = { pos: [5.95, BACK_Y, -8.5] as XYZ, yaw: 0.6 };

// ── Collectibles: twelve tech parts for an IT shop ─────────────────────────
export const COLLECTIBLES: Collectible[] = [
  { id: 'c1', kind: 'ram', name: 'RAM stick', pos: [7.2, 0.7, 14.2], room: 'veranda' },
  { id: 'c2', kind: 'mouse', name: 'Wireless mouse', pos: [6.75, 0.55, 8.0], room: 'lounge' },
  { id: 'c3', kind: 'hdmi', name: 'HDMI cable', pos: [11.65, BACK_Y + 0.55, -1.2], room: 'carport' },
  { id: 'c4', kind: 'cpu', name: 'CPU chip', pos: [2.8, 1.3, 5.75], room: 'kitchen' },
  { id: 'c5', kind: 'usb', name: 'USB drive', pos: [0.62, 1.05, 9.35], room: 'dining' },
  { id: 'c6', kind: 'ssd', name: 'SSD', pos: [5.6, 0.6, 0.0], room: 'hall' },
  { id: 'c7', kind: 'battery', name: 'Laptop battery', pos: [8.7, BACK_Y + 0.55, -8.85], room: 'walkway' },
  { id: 'c8', kind: 'sim', name: 'Phone SIM card', pos: [7.9, 0.55, 0.3], room: 'kids' },
  { id: 'c9', kind: 'fan', name: 'Cooling fan', pos: [7.3, 0.6, -1.9], room: 'bed3' },
  { id: 'c10', kind: 'router', name: 'Wi-Fi router', pos: [6.3, 0.55, -6.8], room: 'master' },
  { id: 'c11', kind: 'hdd', name: 'Hard drive', pos: [1.1, 0.55, -0.5], room: 'bath' },
  { id: 'c12', kind: 'gpu', name: 'Graphics card', pos: [3.6, 0.6, -5.0], room: 'back' },
];

/** Where the Golden Chip can hide. One is picked at random for each run. */
export const GOLDEN_SPOTS: { pos: XYZ; room: string }[] = [
  { pos: [0.45, 0.35, 2.15], room: 'bath' },       // in the toilet stall, by the wall
  { pos: [4.35, 1.98, 3.0], room: 'kitchen' },     // on top of the fridge
  { pos: [0.5, 0.35, -6.75], room: 'back' },       // behind the washing machine
  { pos: [10.6, 0.35, -4.4], room: 'master' },     // the corner past the wardrobe
  { pos: [10.65, 0.35, -1.15], room: 'bed3' },     // the corner by the window
  { pos: [10.6, 0.35, 11.8], room: 'lounge' },     // behind the pot plant by the slider
  { pos: [7.2, BACK_Y + 0.3, -7.95], room: 'walkway' },        // beside the green bin
  { pos: [15.25, BACK_Y + 0.3, -10.25], room: 'storage' },     // behind the satellite dish
  { pos: [13.3, BACK_Y + 1.15, -0.35], room: 'carport' },      // on the Ranger's tub cover
  { pos: [1.0, groundY(19.5) + 0.3, 19.5], room: 'frontyard' },   // under the hibiscus
  { pos: [-1.2, 0.3, 5.75], room: 'balcony' },                 // by the blue bucket
  { pos: [-2.35, groundY(12) + 0.3, 12.0], room: 'sidepath' },    // by the corrugated sheet
];

export const SPAWN = { pos: [9.45, 0, 14.3] as XYZ, yaw: 0 };   // on the veranda, in front of the sliding half of the door (yaw 0 looks north, -z)
/** Exploring, you arrive like a visitor: just inside the front gate, on the driveway, looking up at the house. */
export const EXPLORE_SPAWN = { pos: [13.9, 0, 20.6] as XYZ, yaw: 0 };

/** Step out of the front gate onto the road and the run is won. */
export const EXIT_ZONE = { x0: 12.5, x1: 15.45, z0: 22.4, z1: 23.7 };

/** The study poster: the isometric database-index figure, on the dining wall facing the lounge. */
export const POSTER = { x: 6.29, y: 1.55, z: 10.9, w: 1.25, h: 0.93, facing: 'east' as const };

// ── Small geometry helpers shared by the renderer, collision and minimap ────
export function roomAt(x: number, z: number): Room | undefined {
  return ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
}

/**
 * The room you're in with your feet at `feet`. Where an upper floor is over
 * another, it's the highest one whose floor is no higher than your feet (so a
 * jump downstairs is still downstairs); otherwise, as roomAt, the first.
 */
export function roomAtLevel(x: number, z: number, feet: number): Room | undefined {
  let best: Room | undefined, level = -Infinity;
  for (const r of ROOMS) {
    if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
    const y = r.y ?? heightAt(x, z);
    if (y <= feet + UPPER_REACH && y > level) { best = r; level = y; }
  }
  return best ?? roomAt(x, z);
}

export interface Rect { x0: number; z0: number; x1: number; z1: number }

/** The solid pieces of one wall run, in plan: every span that is not a door or gap, and window spans too (sills block). */
export function wallSolidRects(wall: WallRun): Rect[] {
  const passable = wall.openings.filter((o) => o.kind !== 'window').sort((a, b) => a.from - b.from);
  const spans: [number, number][] = [];
  let cursor = wall.from;
  for (const o of passable) {
    if (o.from > cursor) spans.push([cursor, o.from]);
    cursor = Math.max(cursor, o.to);
  }
  if (cursor < wall.to) spans.push([cursor, wall.to]);
  const h = wall.t / 2;
  return spans.map(([a, b]) =>
    wall.at === 'x' ? { x0: wall.line - h, x1: wall.line + h, z0: a, z1: b } : { x0: a, x1: b, z0: wall.line - h, z1: wall.line + h },
  );
}
