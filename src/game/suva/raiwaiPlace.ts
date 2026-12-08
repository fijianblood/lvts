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
//    instead. Outside it, the real map is. The real road leads out of the west end (through the gap in the edge,
//    `WEST_EXIT`); the other edges are walled, as they were.
import { toXZ, toLatLon, type Origin } from './geo.ts';
import type { Ring } from './format.ts';
import { WORLD_EDGE, MCFARLANE } from '../house/layout.ts';

/** The middle of the hand-built McFarlane Road, and its two ends (x). */
export const HAND_ROAD = { x0: MCFARLANE.x0, x1: MCFARLANE.x1, z: 25.75 };

/** Where the hand-built road's west end is on the real McFarlane Road (checked against the real road by the tests). A choice, not a survey. */
export const ANCHOR = { lat: -18.1390488, lon: 178.4455831 };
/** The way the hand-built road's east (+x) points on the real map: degrees clockwise from east (so 90 is south). */
export const ANGLE_DEG = 67.019;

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
