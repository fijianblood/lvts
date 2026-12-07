// Maps and shapes: latitude/longitude to metres, and the small bits of geometry
// the Suva view needs (areas, distances, point-in-shape, simplifying a line).
// Pure maths, no three.js and no DOM, so the build tool and the tests use it too.
import type { Ring } from './format.ts';

const RAD = Math.PI / 180;

/** Metres in a degree of latitude and of longitude at a latitude (WGS84, the usual series). */
export function metresPerDegree(latDeg: number): { lat: number; lon: number } {
  const p = latDeg * RAD;
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p),
  };
}

export interface Origin { lat: number; lon: number }

/** Where latitude/longitude falls, in metres from the origin: x to the east, z to the south. Good to well under a metre across a city. */
export function toXZ(o: Origin, lat: number, lon: number): [number, number] {
  const m = metresPerDegree(o.lat);
  return [(lon - o.lon) * m.lon, -(lat - o.lat) * m.lat];
}

/** The other way: metres from the origin to latitude and longitude. */
export function toLatLon(o: Origin, x: number, z: number): [number, number] {
  const m = metresPerDegree(o.lat);
  return [o.lat - z / m.lat, o.lon + x / m.lon];
}

/** The page on openstreetmap.org for a spot, so a visitor can see (and fix) the real map. */
export const osmLink = (lat: number, lon: number, zoom = 18) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=${zoom}/${lat.toFixed(5)}/${lon.toFixed(5)}`;

// ── shapes (flat lists: x0, z0, x1, z1, ...) ────────────────────────────────
/** Twice the signed area of a ring (positive when the points run clockwise on a map with z to the south). */
export function ringArea2(r: Ring): number {
  let a = 0;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
  return a;
}
export const ringArea = (r: Ring) => Math.abs(ringArea2(r)) / 2;

export function ringCentroid(r: Ring): [number, number] {
  const n = r.length / 2;
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) { x += r[i * 2]; z += r[i * 2 + 1]; }
  return n ? [x / n, z / n] : [0, 0];
}

export function ringBounds(r: Ring): { x0: number; x1: number; z0: number; z1: number } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i];
    if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1];
  }
  return { x0, x1, z0, z1 };
}

/** Is the point inside the ring (crossing-number test)? */
export function pointInRing(x: number, z: number, r: Ring): boolean {
  let inside = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Squared distance from a point to a segment, and where along the segment (0..1) the nearest point is. */
export function segDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { d2: number; t: number } {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0;
  const qx = ax + dx * t - px, qz = az + dz * t - pz;
  return { d2: qx * qx + qz * qz, t };
}

/** Length of a line (m). */
export function lineLength(p: Ring): number {
  let s = 0;
  for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return s;
}

/** Fewer points for the same line (Douglas–Peucker): nothing moves further than `tol` metres. Keeps both ends. */
export function simplify(p: Ring, tol: number): Ring {
  const n = p.length / 2;
  if (n <= 2 || tol <= 0) return p.slice();
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = -1, wd = t2;
    for (let i = a + 1; i < b; i++) {
      const { d2 } = segDist2(p[i * 2], p[i * 2 + 1], p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]);
      if (d2 > wd) { wd = d2; worst = i; }
    }
    if (worst > 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

/** The pieces of a line that lie inside a rectangle, cut exactly on its edges (Liang–Barsky, segment by segment). */
export function clipLine(p: Ring, x0: number, x1: number, z0: number, z1: number): Ring[] {
  const runs: Ring[] = [];
  let cur: number[] | null = null;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
    const dx = bx - ax, dz = bz - az;
    let t0 = 0, t1 = 1;
    const tests: [number, number][] = [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]];
    let hit = true;
    for (const [pp, qq] of tests) {
      if (pp === 0) { if (qq < 0) { hit = false; break; } continue; }
      const r = qq / pp;
      if (pp < 0) { if (r > t1) { hit = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { hit = false; break; } if (r < t1) t1 = r; }
    }
    if (!hit) { if (cur && cur.length >= 4) runs.push(cur); cur = null; continue; }
    const sx = ax + dx * t0, sz = az + dz * t0, ex = ax + dx * t1, ez = az + dz * t1;
    if (!cur || t0 > 0) { if (cur && cur.length >= 4) runs.push(cur); cur = [sx, sz]; }
    cur.push(ex, ez);
    if (t1 < 1) { if (cur.length >= 4) runs.push(cur); cur = null; }
  }
  if (cur && cur.length >= 4) runs.push(cur);
  return runs;
}

/** Does the line's box touch the rectangle? */
export const boxesTouch = (a: { x0: number; x1: number; z0: number; z1: number }, b: { x0: number; x1: number; z0: number; z1: number }) =>
  a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;

/** Do two outlines overlap? (A corner or the middle of one inside the other, which is enough for houses and a car wash lot.) */
export function ringsOverlap(a: Ring, b: Ring): boolean {
  const ba = ringBounds(a), bb = ringBounds(b);
  if (!boxesTouch(ba, bb)) return false;
  for (let i = 0; i < a.length; i += 2) if (pointInRing(a[i], a[i + 1], b)) return true;
  for (let i = 0; i < b.length; i += 2) if (pointInRing(b[i], b[i + 1], a)) return true;
  const [cx, cz] = ringCentroid(a);
  return pointInRing(cx, cz, b);
}
