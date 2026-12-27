// Where the hand-built Raiwai (the Noqublox neighbourhood) sits inside the real map of Suva, so the two are one
// world: you walk or drive out of Raiwai's west end along McFarlane Road and carry on down the real one, with no
// loading screen and no change of controls. Pure maths, no three.js, so the tests run all of it.
//
// What is true, and what is chosen:
//  - Raiwai is a suburb of Suva, and McFarlane Road is in it (OpenStreetMap's own place and street names agree).
//  - The hand-built Raiwai was modelled from drone photos, not surveyed: it has no latitude and longitude. Its
//    McFarlane Road runs straight for 278 m (x -62 to 216), the real one bends and is about 730 m long.
//  - So the hand-built Raiwai is "put onto" the real road: a rigid placement (a turn and a shift, no stretching)
//    that puts both of the hand-built road's ends on the real road, 278 m apart along it. Of all the places along
//    the real road that works for, `ANCHOR` and `ANGLE_DEG` are the one where the real road beyond the west end
//    keeps closest to the hand-built road's line (within 3.3 m for 90 m), so the way out is straight on.
//  - Inside the hand-built map's edge (`WORLD_EDGE`) nothing from OpenStreetMap is drawn or solid: Raiwai is there
//    instead. Outside it, the real map is. There's no wall between them (Dec 2026): the ground eases down to the real
//    map's level at the edge, the real roads run on a little way into Raiwai (`roadsIn`), and the real houses stand
//    all round it (`NEAR_HOUSES`), so you come and go on any side.
import { toXZ, toLatLon, type Origin } from './geo.ts';
import type { Ring } from './format.ts';
import { WORLD_EDGE, MCFARLANE } from '../house/layout.ts';
import { ANCHOR, ANGLE_DEG } from './raiwaiTurn.ts';

/** The middle of the hand-built McFarlane Road, and its two ends (x). */
export const HAND_ROAD = { x0: MCFARLANE.x0, x1: MCFARLANE.x1, z: 25.75 };

/** Where the hand-built road's west end is on the real road, and which way it points (raiwaiTurn.ts keeps them, import-free). */
export { ANCHOR, ANGLE_DEG };

/** The real McFarlane Road past the hand-built road's west end, as it lies in the hand-built world's metres (from OpenStreetMap, checked by the tests): drawn over the grass up to the edge of the hand-built map, where the real map's own road carries on. */
export const ROAD_OUT: readonly (readonly [number, number])[] = [[-62, 25.75], [-78.8, 25.0], [-112.1, 22.5], [-138.4, 23.5], [-152.6, 29.7]];
/** How wide the real road is drawn (OpenStreetMap's width for a residential road). */
export const ROAD_OUT_WIDTH = 6.5;

export interface Frame {
  origin: Origin;
  /** The anchor, in map metres (x east, z south from the region's origin). */
  ax: number; az: number;
  /** The hand-built world's +x as a unit vector in map metres: the turn is cos, sin of the angle. */
  c: number; s: number;
}

/** The placement for a map region: built once from the region's origin. */
export function frame(origin: Origin): Frame {
  const [ax, az] = toXZ(origin, ANCHOR.lat, ANCHOR.lon);
  const a = (ANGLE_DEG * Math.PI) / 180;
  return { origin, ax, az, c: Math.cos(a), s: Math.sin(a) };
}

/** A point of the hand-built world (x, z) as map metres. */
export function toMap(f: Frame, x: number, z: number): [number, number] {
  const dx = x - HAND_ROAD.x0, dz = z - HAND_ROAD.z;
  return [f.ax + dx * f.c - dz * f.s, f.az + dx * f.s + dz * f.c];
}

/** A point of the map (map metres) in the hand-built world. */
export function toRaiwai(f: Frame, X: number, Z: number): [number, number] {
  const dx = X - f.ax, dz = Z - f.az;
  return [HAND_ROAD.x0 + dx * f.c + dz * f.s, HAND_ROAD.z - dx * f.s + dz * f.c];
}

/** A push (a small move) out of the map's buildings, in map metres, as the hand-built world's. */
export function vecToRaiwai(f: Frame, X: number, Z: number): [number, number] {
  return [X * f.c + Z * f.s, -X * f.s + Z * f.c];
}

/**
 * What to do to a three.js group of map metres (x east, z south, y up) so it sits right in the hand-built world:
 * turn it about y, then put its origin at (x, z). `y` is for the caller (the road's level).
 */
export function groupPlacement(f: Frame): { rotY: number; x: number; z: number } {
  // a group turned about y by a maps (x, z) to (x cos a + z sin a, -x sin a + z cos a): that is toRaiwai without the shift
  const [x0, z0] = toRaiwai(f, 0, 0);
  return { rotY: Math.atan2(f.s, f.c), x: x0, z: z0 };
}

/** The edge of the hand-built map, as a ring in map metres (for leaving OpenStreetMap's buildings out inside it). */
export function worldRing(f: Frame, margin = 0): Ring {
  const { x0, x1, z0, z1 } = WORLD_EDGE;
  const out: number[] = [];
  for (const [x, z] of [[x0 - margin, z0 - margin], [x1 + margin, z0 - margin], [x1 + margin, z1 + margin], [x0 - margin, z1 + margin]]) out.push(...toMap(f, x, z));
  return out;
}

/** Is this spot of the hand-built world's coordinates inside the edge of the hand-built map (with a margin: negative to be well inside)? */
export function insideEdge(x: number, z: number, margin = 0): boolean {
  return x >= WORLD_EDGE.x0 - margin && x <= WORLD_EDGE.x1 + margin && z >= WORLD_EDGE.z0 - margin && z <= WORLD_EDGE.z1 + margin;
}

/** Latitude and longitude of a spot of the hand-built world: only for the tests and the debug read-out. */
export const latLonOf = (f: Frame, x: number, z: number): [number, number] => toLatLon(f.origin, ...toMap(f, x, z));

/** How far out from the edge every real building stands (m), not only the named ones: Raiwai's neighbours, so the town doesn't stop at the edge. */
export const NEAR_HOUSES = 170;
/** How far a real road runs on inside the edge (m). */
export const ROAD_REACH = 48;

export interface RoadIn { name?: string; w: number; p: [number, number][] }
/**
 * The real roads that cross the edge of the hand-built map, carried on inside it (hand-built metres) until something is in the
 * way or ROAD_REACH runs out. `clear` says whether a road's width fits at a spot. McFarlane Road's west end is left out: it has
 * its own (ROAD_OUT).
 */
export function roadsIn(roads: readonly { p: Ring; w: number; n?: string }[], f: Frame, clear: (x: number, z: number, r: number) => boolean): RoadIn[] {
  const out: RoadIn[] = [];
  for (const road of roads) {
    // the road as a point every 1.5 m or so
    const line: [number, number][] = [];
    for (let k = 0; k + 3 < road.p.length; k += 2) {
      const a = toRaiwai(f, road.p[k], road.p[k + 1]), b = toRaiwai(f, road.p[k + 2], road.p[k + 3]);
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
      for (let i = k ? 1 : 0; i <= n; i++) line.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    }
    for (const step of [1, -1]) for (let i = step > 0 ? 0 : line.length - 1; i + step >= 0 && i + step < line.length; i += step) {
      if (insideEdge(...line[i]) || !insideEdge(...line[i + step])) continue;
      if (road.n === 'McFarlane Road' && line[i][0] < WORLD_EDGE.x0) continue;
      const p: [number, number][] = [line[i]];
      let len = 0;
      for (let j = i + step; j >= 0 && j < line.length && len < ROAD_REACH; j += step) {
        const q = line[j], last = p[p.length - 1];
        if (!insideEdge(...q) || !clear(q[0], q[1], road.w / 2 + 0.4)) break;
        len += Math.hypot(q[0] - last[0], q[1] - last[1]);
        p.push(q);
      }
      if (len >= 6) out.push({ name: road.n, w: road.w, p });
    }
  }
  return out;
}
