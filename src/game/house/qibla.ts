// The Qibla: the way Muslims face to pray, toward the Kaaba in Makkah. And how the Raiwai Jame Masjid's prayer hall is set
// out to face it: the mihrab, the minbar beside it, and the prayer mats in rows. Pure maths, no three.js, so the tests
// run all of it.
//
// What is true, and what is chosen:
//  - The Kaaba is at 21.4225° N, 39.8262° E (the owner's figure, and the usual published one).
//  - The Qibla is the first heading of the shortest way over the Earth (a great circle) from where you are to the Kaaba,
//    in degrees clockwise from true north. From Suva that is about 281.9°, west-north-west; published Qibla finders
//    give the same for Suva, and a test checks it.
//  - The hand-built Raiwai was not built facing north: its road (+x) points ANGLE_DEG clockwise from east on the real
//    map (raiwaiTurn.ts). So the game's "west" (-x) is really north-north-west (337°), and the Qibla is turned about 55°
//    from the game's west wall. The mihrab, the minbar and the rows follow the real bearing, not the hall's walls, as in a
//    real masjid whose building doesn't face the Qibla square-on.
//  - Raiwai is small (under 300 m) next to the 15,600 km to Makkah: one bearing serves all of it (it changes by much
//    less than a hundredth of a degree across the map; a test checks the masjid's own spot).
import { ANCHOR, ANGLE_DEG } from '../suva/raiwaiTurn.ts';

type XZ = [number, number];
/** A rectangle on the ground, in game metres. */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** The Kaaba in Makkah. */
export const KAABA = { lat: 21.4225, lon: 39.8262 } as const;

const RAD = Math.PI / 180;
const wrap360 = (d: number) => ((d % 360) + 360) % 360;
const wrap180 = (d: number) => { const w = wrap360(d); return w > 180 ? w - 360 : w; };

/** The first heading of the great circle from one place to another: degrees clockwise from true north, 0 to 360. */
export function initialBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * RAD, p2 = lat2 * RAD, dl = (lon2 - lon1) * RAD;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return wrap360(Math.atan2(y, x) / RAD);
}

/** The Qibla from a place: degrees clockwise from true north. */
export const qiblaFrom = (lat: number, lon: number) => initialBearing(lat, lon, KAABA.lat, KAABA.lon);

/** The Qibla from Raiwai (about 281.9°, west-north-west). */
export const QIBLA_BEARING = qiblaFrom(ANCHOR.lat, ANCHOR.lon);

/** The real compass heading (degrees from true north) of someone in the hand-built world facing `yaw` (yaw 0 faces -z). */
export const bearingOfYaw = (yaw: number) => wrap360(ANGLE_DEG - yaw / RAD);
/** The yaw that faces a real compass heading. */
export function yawOfBearing(bearing: number): number {
  const y = (ANGLE_DEG - bearing) * RAD;
  return Math.atan2(Math.sin(y), Math.cos(y));
}
/** The yaw that faces the Qibla. */
export const QIBLA_YAW = yawOfBearing(QIBLA_BEARING);
/** How far to turn to face the Qibla from `yaw`, in degrees: plus is to the right (clockwise), minus to the left. */
export const turnToQibla = (yaw: number) => wrap180(QIBLA_BEARING - bearingOfYaw(yaw));

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** The compass point for a heading (16 points: N, NNE, NE…). */
export const compassPoint = (bearing: number) => POINTS[Math.round(wrap360(bearing) / 22.5) % 16];

/** The way someone faces at `yaw`, as a unit step in x and z. */
export const facing = (yaw: number): XZ => [-Math.sin(yaw), -Math.cos(yaw)];
/** Their right hand's side. */
export const rightOf = (yaw: number): XZ => [Math.cos(yaw), -Math.sin(yaw)];

const Q = facing(QIBLA_YAW), R = rightOf(QIBLA_YAW);
const at = (p: XZ, q: number, r: number): XZ => [p[0] + Q[0] * q + R[0] * r, p[1] + Q[1] * q + R[1] * r];
const inside = (h: Rect, p: XZ, m: number) => p[0] >= h.x0 + m && p[0] <= h.x1 - m && p[1] >= h.z0 + m && p[1] <= h.z1 - m;

/** The four corners of a rectangle turned to face the Qibla: `w` across (left to right), `l` along the Qibla, centred on `c`. */
export function qiblaCorners(c: XZ, w: number, l: number): XZ[] {
  return [at(c, l / 2, -w / 2), at(c, l / 2, w / 2), at(c, -l / 2, w / 2), at(c, -l / 2, -w / 2)];
}

/** The corner of the hall furthest toward the Qibla: where the mihrab goes. */
export function qiblaCorner(h: Rect): XZ {
  const cs: XZ[] = [[h.x0, h.z0], [h.x1, h.z0], [h.x0, h.z1], [h.x1, h.z1]];
  return cs.reduce((best, c) => (c[0] * Q[0] + c[1] * Q[1] > best[0] * Q[0] + best[1] * Q[1] ? c : best));
}

/** The mihrab: a niche in a panel square to the Qibla, built across the hall's Qibla corner (the corner behind it filled in). */
export interface Mihrab {
  /** The panel's left and right ends (as you face the Qibla) and its middle. */
  a: XZ; b: XZ; mid: XZ;
  /** The yaw of someone facing it (the Qibla). */
  yaw: number;
  /** The filled-in corner behind the panel, as a ring on the ground. */
  fill: XZ[];
  /** How wide the panel is. */
  width: number;
}

/** The mihrab across the hall's Qibla corner: as close into the corner as a panel `width` wide will go. */
export function mihrabIn(h: Rect, width = 1.6, margin = 0.06): Mihrab {
  const corner = qiblaCorner(h);
  let c = 0;
  while (c < 6 && !(inside(h, at(corner, -c, -width / 2), margin) && inside(h, at(corner, -c, width / 2), margin))) c += 0.01;
  const mid = at(corner, -c, 0), a = at(mid, 0, -width / 2), b = at(mid, 0, width / 2);
  // the corner behind the panel: from each end straight back to the wall it is nearer
  const nearZ = (p: XZ) => Math.abs(p[1] - corner[1]) < Math.abs(p[0] - corner[0]);
  const wallOf = (p: XZ): XZ => (nearZ(p) ? [p[0], corner[1]] : [corner[0], p[1]]);
  return { a, b, mid, yaw: QIBLA_YAW, fill: [corner, wallOf(b), b, a, wallOf(a)], width };
}

/** Something turned to face the Qibla (the minbar): its middle, how wide (across) and long (along the Qibla). */
export interface Turned { c: XZ; w: number; l: number; yaw: number }

/** Shift a turned rectangle the least that keeps it inside the hall. */
function fitInside(h: Rect, c: XZ, w: number, l: number, margin: number): XZ {
  const cs = qiblaCorners(c, w, l);
  const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
  const dx = Math.max(0, h.x0 + margin - Math.min(...xs)) - Math.max(0, Math.max(...xs) - (h.x1 - margin));
  const dz = Math.max(0, h.z0 + margin - Math.min(...zs)) - Math.max(0, Math.max(...zs) - (h.z1 - margin));
  return [c[0] + dx, c[1] + dz];
}

/**
 * The minbar (the steps the imam gives the Friday talk from): on the mihrab's right, as is usual, turned to the Qibla. Here the
 * hall's wall is close on that side, so it stands just behind the panel, beside the imam's place rather than against the panel.
 */
export function minbarAt(h: Rect, m: Mihrab, w = 0.7, l = 1.4): Turned {
  return { c: fitInside(h, at(m.mid, -(0.5 + l / 2), MATS.w / 2 + 0.15 + w / 2), w, l, 0.06), w, l, yaw: QIBLA_YAW };
}

/** A turned rectangle's sides, as wall segments (for collision). */
export function sides(t: Turned): [XZ, XZ][] {
  const cs = qiblaCorners(t.c, t.w, t.l);
  return cs.map((p, i) => [p, cs[(i + 1) % 4]]);
}

/** The box round a turned rectangle. */
export function boxAround(t: Turned): Rect {
  const cs = qiblaCorners(t.c, t.w, t.l);
  const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** A prayer mat: where you stand on it, its middle, its row (-1 for the imam's, in front), and its size. */
export interface Mat { x: number; z: number; cx: number; cz: number; yaw: number; row: number; w: number; l: number }

/** How the mats are laid out. */
export const MATS = { w: 0.7, l: 1.2, across: 0.12, between: 0.12, imamGap: 0.25, frontRow: 0.55, feet: 0.32, margin: 0.12 } as const;

/**
 * The prayer mats, in rows square to the Qibla behind the mihrab: the imam's alone in front, then rows of mats side by side,
 * as many as fit inside the hall and clear of `avoid` (the doorway, the shelf) and `turned` (the minbar). Row by row, front first.
 */
export function prayerMats(h: Rect, m: Mihrab, avoid: Rect[], turned: Turned[] = []): Mat[] {
  const { w, l, across, between, imamGap, frontRow, feet, margin } = MATS;
  const out: Mat[] = [];
  const hits = (a: Rect, cs: XZ[]) => {
    const xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]);
    return Math.min(...xs) < a.x1 && Math.max(...xs) > a.x0 && Math.min(...zs) < a.z1 && Math.max(...zs) > a.z0;
  };
  const fits = (c: XZ) => {
    const cs = qiblaCorners(c, w, l);
    // both turned to the Qibla: square to each other, so compare them along it and across it
    const clear = (t: Turned) => {
      const dx = c[0] - t.c[0], dz = c[1] - t.c[1];
      return Math.abs(dx * Q[0] + dz * Q[1]) >= (l + t.l) / 2 + 0.05 || Math.abs(dx * R[0] + dz * R[1]) >= (w + t.w) / 2 + 0.05;
    };
    return cs.every((p) => inside(h, p, margin) && (p[0] - m.mid[0]) * Q[0] + (p[1] - m.mid[1]) * Q[1] < -0.05) && !avoid.some((a) => hits(a, cs)) && turned.every(clear);
  };
  const add = (c: XZ, row: number) => { const s = at(c, -(l / 2 - feet), 0); out.push({ x: s[0], z: s[1], cx: c[0], cz: c[1], yaw: QIBLA_YAW, row, w, l }); };
  const imam = at(m.mid, -(imamGap + l / 2), 0);
  if (fits(imam)) add(imam, -1);
  for (let row = 0; row < 8; row++) {
    const depth = imamGap + l + frontRow + l / 2 + row * (l + between);
    for (let j = -8; j <= 8; j++) {
      const c = at(m.mid, -depth, j * (w + across));
      if (fits(c)) add(c, row);
    }
  }
  return out;
}

/** Where a line square to the Qibla, `depth` behind the mihrab's panel, crosses the hall (for the gold row lines on the carpet). */
export function rowLine(h: Rect, m: Mihrab, depth: number, margin = 0.05): [XZ, XZ] | null {
  const p = at(m.mid, -depth, 0);
  let t0 = -Infinity, t1 = Infinity;
  for (const [pi, di, lo, hi] of [[p[0], R[0], h.x0 + margin, h.x1 - margin], [p[1], R[1], h.z0 + margin, h.z1 - margin]] as const) {
    if (Math.abs(di) < 1e-9) { if (pi < lo || pi > hi) return null; continue; }
    const a = (lo - pi) / di, b = (hi - pi) / di;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  return t1 > t0 ? [[p[0] + R[0] * t0, p[1] + R[1] * t0], [p[0] + R[0] * t1, p[1] + R[1] * t1]] : null;
}
