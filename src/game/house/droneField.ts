// The drone airfield (Josese, 1 Jan 2027), north of the giant plots: the Noqu Drones factory, a runway and a landing pad.
// You buy a drone's parts with stars you've earned (starShop.ts), fit them yourself at the factory's workbench, then fly it
// from the pad, with a bird's-eye view of Raiwai and Suva. Bump something hard and a propeller works loose: fix it again.
// Pure data and sums, no three.js: layout.ts adds the rooms and props, droneModel.ts draws the drone, engine.ts flies it.
import type { Prim, Room } from './layout.ts';

/** The whole field, on ground levelled with the giant plots' block (avenue.ts). */
export const FIELD = { x0: 184, x1: 298, z0: -108, z1: -63 };
export const RUNWAY = { x0: 188, x1: 296, z0: -106, z1: -94 };
export const FACTORY = { x0: 226, x1: 262, z0: -85, z1: -68, h: 7 };
/** The way through the factory, front (south) and back (to the runway). */
export const DOORWAY = { x0: 237, x1: 251 };
export const PAD = { x: 207, z: -78, r: 5 };
/** Where you build: the workbench. And where you fly from: the controls beside the pad. */
export const BENCH = { x: 231.5, z: -76.5 };
export const CONTROLS = { x: 214.5, z: -73 };

/** The parts a drone needs, in the order they go on (they're star shop items, starShop.ts), and what each one does. */
export const DRONE_PARTS = [
  { id: 'drone-frame', name: 'Frame', does: 'The body. Everything bolts on to it, so it has to be light and stiff.' },
  { id: 'drone-motors', name: 'Four motors', does: 'They spin the propellers. Two turn one way and two the other, so the drone does not spin round.' },
  { id: 'drone-props', name: 'Propellers', does: 'They push air down, and that pushes the drone up.' },
  { id: 'drone-battery', name: 'Battery', does: 'The power. Three minutes of flying, then it has to come home.' },
  { id: 'drone-brain', name: 'Flight computer', does: 'The brain. It keeps the drone level by changing each motor\'s speed many times a second.' },
  { id: 'drone-camera', name: 'Camera', does: 'Your eyes in the sky, for the bird\'s-eye view.' },
] as const;
export type DronePart = (typeof DRONE_PARTS)[number]['id'];
/** The parts still to fit. */
export const missing = (fitted: readonly string[]) => DRONE_PARTS.filter((p) => !fitted.includes(p.id));
/** The next part that can go on: each one sits on the ones before it. */
export const canFit = (fitted: readonly string[], id: string): boolean => {
  const i = DRONE_PARTS.findIndex((p) => p.id === id);
  return i >= 0 && (i === 0 || fitted.includes('drone-frame')) && (id !== 'drone-props' || fitted.includes('drone-motors'));
};

// ── flying ──────────────────────────────────────────────────────────────────
export const FLY = { speed: 20, climb: 9, top: 130, range: 1100, battery: 180, crash: 9, low: 0.35 };
export interface Flight { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
export interface Stick { fwd: number; side: number; up: number; yaw: number; pitch: number }

/** One step of flying: forward goes where you look (up or down too), eased like a real drone. `ground` is the height under it. */
export function flyStep(f: Flight, s: Stick, ground: number, home: { x: number; z: number }, dt: number): Flight {
  const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), flat = Math.cos(s.pitch);
  let wx = (-sin * s.fwd * flat + cos * s.side), wz = (-cos * s.fwd * flat - sin * s.side);
  const len = Math.hypot(wx, wz);
  if (len > 1) { wx /= len; wz /= len; }
  const wy = Math.max(-1, Math.min(1, s.up + Math.sin(s.pitch) * s.fwd * 1.6));
  const k = 1 - Math.exp(-dt * 2.6);
  const vx = f.vx + (wx * FLY.speed - f.vx) * k, vz = f.vz + (wz * FLY.speed - f.vz) * k, vy = f.vy + (wy * FLY.climb - f.vy) * k;
  let x = f.x + vx * dt, z = f.z + vz * dt;
  const away = Math.hypot(x - home.x, z - home.z);
  if (away > FLY.range) { x = home.x + ((x - home.x) / away) * FLY.range; z = home.z + ((z - home.z) / away) * FLY.range; }
  const y = Math.max(ground + FLY.low, Math.min(ground + FLY.top, f.y + vy * dt));
  return { x, y, z, vx, vy: y <= ground + FLY.low ? Math.max(0, vy) : vy, vz, t: f.t + dt };
}
export const batteryLeft = (f: Flight) => Math.max(0, 1 - f.t / FLY.battery);
export const overPad = (x: number, z: number) => Math.hypot(x - PAD.x, z - PAD.z) < PAD.r;

// ── the place ───────────────────────────────────────────────────────────────
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, solid = false, extra: Partial<Extract<Prim, { kind: 'box' }>> = {}): Prim =>
  ({ kind: 'box', min: [x0, y0, z0], max: [x1, y1, z1], color, solid, plain: true, ...extra });

export function droneField(y: number): { rooms: Room[]; props: Prim[] } {
  const p: Prim[] = [], F = FACTORY, D = DOORWAY, WALL = '#eef1f4', NAVY = '#13254a', BLUE = '#2f6fed';
  // the factory: four walls with a wide way through, a band of windows, and a roof in steps
  for (const x of [F.x0, F.x1 - 0.4]) p.push(box(x, y, F.z0, x + 0.4, y + F.h, F.z1, WALL, true));
  for (const z of [F.z0, F.z1 - 0.4]) {
    p.push(box(F.x0, y, z, D.x0, y + F.h, z + 0.4, WALL, true), box(D.x1, y, z, F.x1, y + F.h, z + 0.4, WALL, true), box(D.x0, y + 5, z, D.x1, y + F.h, z + 0.4, BLUE));
    const out = z === F.z0 ? z - 0.04 : z + 0.4;
    for (const [a, b] of [[F.x0 + 1, D.x0 - 1], [D.x1 + 1, F.x1 - 1]]) p.push(box(a, y + 3.6, out, b, y + 5, out + 0.04, '#9fd6f6'));
    p.push(box(F.x0, y, out, D.x0, y + 0.7, out + 0.04, NAVY), box(D.x1, y, out, F.x1, y + 0.7, out + 0.04, NAVY));
  }
  p.push(box(F.x0 - 0.5, y + F.h, F.z0 - 0.5, F.x1 + 0.5, y + F.h + 0.35, F.z1 + 0.5, NAVY));
  for (let i = 0; i < 4; i++) { const x = F.x0 + 1.5 + i * 8.6; p.push(box(x, y + F.h + 0.35, F.z0 + 1, x + 6.4, y + F.h + 1.7, F.z1 - 1, '#dfe4ea'), box(x - 0.05, y + F.h + 0.6, F.z0 + 1.5, x, y + F.h + 1.5, F.z1 - 1.5, '#9fd6f6')); }
  // inside: ceiling lights, the workbench, shelves of parts, and the line where drones are made
  for (const x of [231, 244, 257]) p.push(box(x - 0.2, y + F.h - 0.25, F.z0 + 2, x + 0.2, y + F.h - 0.12, F.z1 - 2, '#fffdf5', false, { emissive: true }));
  p.push(box(BENCH.x - 2.4, y, BENCH.z - 0.9, BENCH.x + 1, y + 0.95, BENCH.z + 0.9, '#a0703f', true), box(BENCH.x - 2.5, y + 0.95, BENCH.z - 1, BENCH.x + 1.1, y + 1.05, BENCH.z + 1, '#5b6066'));
  const cols = ['#d0312d', '#f6c90e', '#1f5fbf', '#2e9a4a', '#f08a24'];
  p.push(box(F.x0 + 0.5, y, F.z0 + 1, F.x0 + 1.1, y + 3, F.z0 + 6, '#5b6066', true));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) p.push(box(F.x0 + 1.1, y + 0.35 + r * 0.95, F.z0 + 1.2 + k * 0.95, F.x0 + 1.5, y + 0.95 + r * 0.95, F.z0 + 1.95 + k * 0.95, cols[(r + k) % 5]));
  p.push(box(253, y, F.z0 + 3, 255.4, y + 0.8, F.z1 - 3, '#3b3f44', true), box(253.2, y + 0.8, F.z0 + 3, 255.2, y + 0.86, F.z1 - 3, '#1d1f22'));
  for (let k = 0; k < 4; k++) {
    const z = F.z0 + 4.4 + k * 2.7, n = k + 1;   // each one further along has more on it
    p.push(box(253.95, y + 0.86, z - 0.25, 254.45, y + 1.06, z + 0.25, '#f4f4f2'));
    if (n > 1) p.push(box(253.5, y + 0.92, z - 0.05, 254.9, y + 1.0, z + 0.05, '#5b6066'), box(254.15, y + 0.92, z - 0.7, 254.25, y + 1.0, z + 0.7, '#5b6066'));
    if (n > 2) for (const [dx, dz] of [[-0.65, 0], [0.65, 0], [0, -0.65], [0, 0.65]]) p.push({ kind: 'cyl', base: [254.2 + dx, y + 1.0, z + dz], r: 0.09, h: 0.14, color: '#d0312d', solid: false, seg: 10 });
    if (n > 3) p.push(box(254.05, y + 1.06, z - 0.12, 254.35, y + 1.2, z + 0.12, '#f6c90e'));
  }
  // the landing pad: a low disc with a ring and an H, and lights round it
  p.push({ kind: 'cyl', base: [PAD.x, y, PAD.z], r: PAD.r, h: 0.05, color: NAVY, solid: false, seg: 40 }, { kind: 'cyl', base: [PAD.x, y + 0.05, PAD.z], r: PAD.r - 0.5, h: 0.015, color: '#f6c90e', solid: false, seg: 40 }, { kind: 'cyl', base: [PAD.x, y + 0.065, PAD.z], r: PAD.r - 0.9, h: 0.015, color: NAVY, solid: false, seg: 40 });
  for (const s of [-1, 1]) p.push(box(PAD.x + s * 1.2 - 0.28, y + 0.08, PAD.z - 1.8, PAD.x + s * 1.2 + 0.28, y + 0.1, PAD.z + 1.8, '#f4f4f2'));
  p.push(box(PAD.x - 1.2, y + 0.08, PAD.z - 0.28, PAD.x + 1.2, y + 0.1, PAD.z + 0.28, '#f4f4f2'));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, lx = PAD.x + Math.cos(a) * (PAD.r + 0.3), lz = PAD.z + Math.sin(a) * (PAD.r + 0.3); p.push(box(lx - 0.1, y, lz - 0.1, lx + 0.1, y + 0.22, lz + 0.1, '#5ff0e0', false, { emissive: true })); }
  // the controls beside it
  p.push(box(CONTROLS.x - 0.6, y, CONTROLS.z - 0.35, CONTROLS.x + 0.6, y + 1.0, CONTROLS.z + 0.35, NAVY, true), box(CONTROLS.x - 0.5, y + 1.0, CONTROLS.z - 0.25, CONTROLS.x + 0.5, y + 1.06, CONTROLS.z + 0.25, '#5ff0e0', false, { emissive: true }));
  // the runway's markings and edge lights
  const mid = (RUNWAY.z0 + RUNWAY.z1) / 2;
  for (let x = RUNWAY.x0 + 12; x < RUNWAY.x1 - 12; x += 6) p.push(box(x, y + 0.006, mid - 0.15, x + 3, y + 0.014, mid + 0.15, '#f4f4f2'));
  for (const x of [RUNWAY.x0 + 1.5, RUNWAY.x1 - 6.5]) for (let k = 0; k < 6; k++) p.push(box(x, y + 0.006, RUNWAY.z0 + 1.2 + k * 1.75, x + 5, y + 0.014, RUNWAY.z0 + 2.1 + k * 1.75, '#f4f4f2'));
  for (let x = RUNWAY.x0; x <= RUNWAY.x1; x += 12) for (const z of [RUNWAY.z0 - 0.3, RUNWAY.z1 + 0.3]) p.push(box(x - 0.1, y, z - 0.1, x + 0.1, y + 0.25, z + 0.1, '#fff3c4', false, { emissive: true }));
  // the windsock
  p.push({ kind: 'cyl', base: [219, y, -90], r: 0.07, h: 5, color: '#f4f4f2', solid: true, seg: 8 });
  for (let k = 0; k < 4; k++) p.push(box(219 + k * 0.5, y + 4.6 - k * 0.04, -90.22 + k * 0.03, 219.5 + k * 0.5, y + 5.0 - k * 0.06, -89.78 - k * 0.03, k % 2 ? '#f4f4f2' : '#f08a24'));

  const area = { ceiling: false, outside: true, ground: true, explore: true } as const;
  const rooms: Room[] = [
    { id: 'runway', name: 'Noqu Drones runway', ...RUNWAY, floor: 'road', ...area },
    { id: 'dronefactory', name: 'Noqu Drones factory', x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1, floor: 'concrete', ...area, area: true },
    { id: 'dronefield', name: 'Noqu Drones airfield', x0: FIELD.x0, x1: FIELD.x1, z0: RUNWAY.z1, z1: FIELD.z1, floor: 'concrete', ...area, area: true },
  ];
  return { rooms, props: p };
}
