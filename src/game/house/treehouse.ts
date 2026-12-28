// The treehouse in the breadfruit tree, on two floors (Josese, 28 Dec 2026). Downstairs, up the ladder from the
// garden: a kitchen. Upstairs, up the inside stairs: a bed, a TV with a game console, and two bean bags to
// watch it from. Plain data, like the other places: floors, stairs, barriers, props, seats. What you use in it
// (the stove, the fridge, the TV, the console, the plate) is in homeThings.ts.

import type { Barrier, Platform, Prim, Ramp, Room } from './layout.ts';
import type { Seat } from './playground.ts';

/** Its plan, the way in at the top of the ladder, the inside stairs (up toward the west), and how high upstairs is over the deck. */
export const TREEHOUSE = { x0: -0.3, x1: 4.3, z0: 16.1, z1: 19.4, ladder: [2.6, 3.4] as const, stairs: { x0: 0.6, x1: 2.5, z0: 18.5 }, rise: 2.35 };
/** Where things stand: the kitchen's counter, the stove and fridge on it, the table; upstairs the bed, the TV and the console under it. */
export const TREE_KITCHEN = { x0: 0.45, x1: 2.9, front: 16.7, top: 0.9, stove: 2.35, fridge: [-0.22, 0.4] as const, table: [3.75, 16.75] as const };
export const TREE_BED = { x0: -0.2, x1: 1.7, z0: 16.2, z1: 17.2 };
export const TREE_TV = { x: 4.2, y: 1.2, z: 17.3, w: 1.3, h: 0.73 };
export const TREE_CONSOLE = { x: 4.0, z: 17.0 };

const WOOD = '#a9713f', DARK = '#6b4a2b', PALE = '#c89a63', THATCH = '#a9844f';

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, solid = false, emissive = false): Prim =>
  ({ kind: 'box', min: [x0, y0, z0], max: [x1, y1, z1], color, solid, ...(emissive ? { emissive } : {}) });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: string, solid = false, seg = 12, top?: number): Prim =>
  ({ kind: 'cyl', base: [x, y, z], r, h, color, solid, seg, top });

/** Everything for the treehouse with its deck at height `y`; `ground` gives the garden's height at a z, for its posts. */
export function treehouse(y: number, ground: (z: number) => number) {
  const { x0, x1, z0, z1, stairs: S, rise } = TREEHOUSE, [l0, l1] = TREEHOUSE.ladder;
  const up = y + rise, eave = up + 2.1, ridge = up + 3.0, mid = (z0 + z1) / 2;
  const props: Prim[] = [];
  const add = (...p: Prim[]) => { props.push(...p); };

  // the landing at the top of the stairs has nothing under it (the side of the stairs shuts that corner off), so it's the floor there
  const platforms: Platform[] = [{ x0, x1: S.x0, z0: S.z0, z1, y: up }, { x0, x1, z0, z1, y }];
  const ramps: Ramp[] = [{ x0: S.x0, x1: S.x1, z0: S.z0, z1, y0: up, y1: y, axis: 'x', style: 'drawn' }];
  // upstairs' floor leaves the stairs open
  const upper: Platform[] = [
    { x0, x1, z0, z1: S.z0, y: up },
    { x0: S.x1, x1, z0: S.z0, z1, y: up },
  ];
  const rooms: Room[] = [
    { id: 'treetop', name: 'Treehouse, upstairs', x0, x1, z0, z1, floor: 'deck', y: up, ceiling: false, outside: true, cap: eave },
    { id: 'treehouse', name: 'Treehouse', x0, x1, z0, z1, floor: 'deck', y, ceiling: false, outside: true, area: true, cap: up - 0.12 },
  ];

  // never jumped over: it's a long way down
  const rail = (ax: number, az: number, bx: number, bz: number): Barrier => ({ a: [ax, az], b: [bx, bz], kind: 'rail', h: 0.95, t: 0.08, noJump: true });
  const barriers: Barrier[] = [
    { a: [x0, z0], b: [x1, z0], kind: 'facade', h: rise * 2, t: 0.1, noJump: true },            // the back wall (toward the house), both floors
    { a: [x0, z0], b: [x0, z1], kind: 'facade', h: rise * 2, t: 0.1, noJump: true },            // the west wall, both floors
    rail(x1, z0, x1, z1), rail(x0, z1, l0, z1), rail(l1, z1, x1, z1),                            // downstairs' open sides (they hold you in upstairs too)
    { a: [l0, z1], b: [l1, z1], kind: 'invisible', h: 1, t: 0.08, bottom: up },                 // upstairs, over the way in
    { a: [x0, S.z0], b: [S.x1, S.z0], kind: 'invisible', h: 1, t: 0.06, top: up },              // the side of the stairs, from below
    { a: [S.x0, S.z0], b: [S.x1, S.z0], kind: 'invisible', h: 1, t: 0.06, bottom: up },         // the rail round the stairs, upstairs
    { a: [S.x1, S.z0], b: [S.x1, z1], kind: 'invisible', h: 1, t: 0.06, bottom: up },
  ];

  // ── the frame: posts from the ground to the roof, the two floors, the plank walls ──
  for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) add(cyl(x, ground(z) - 0.05, z, 0.08, eave - ground(z), DARK, false, 8));
  add(box(x0, y - 0.14, z0, x1, y - 0.002, z1, '#8b5e34'));
  for (const p of [...upper, platforms[0]]) add(box(p.x0, up - 0.12, p.z0, p.x1, up - 0.002, p.z1, WOOD));
  const planks = (n: number, piece: (a: number, b: number, color: string) => Prim[], h0: number, h1: number) => {
    for (let i = 0; i < n; i++) { const a = h0 + ((h1 - h0) * i) / n; add(...piece(a, a + (h1 - h0) / n - 0.012, i % 2 ? WOOD : '#9c6737')); }
  };
  // back wall, with a window over the sink and one upstairs; west wall; the TV's wall upstairs on the east
  const back = (w0: number, w1: number, s0: number, s1: number) => (a: number, b: number, c: string): Prim[] =>
    b > s0 && a < s1 ? [box(x0, a, z0 - 0.04, w0, b, z0 + 0.04, c), box(w1, a, z0 - 0.04, x1, b, z0 + 0.04, c)] : [box(x0, a, z0 - 0.04, x1, b, z0 + 0.04, c)];
  planks(11, back(0.7, 1.7, y + 1.2, y + 1.85), y, up - 0.12);
  planks(10, back(2.1, 3.3, up + 1.0, up + 1.65), up, eave);
  planks(11, (a, b, c) => [box(x0 - 0.04, a, z0, x0 + 0.04, b, z1, c)], y, up - 0.12);
  planks(10, (a, b, c) => [box(x0 - 0.04, a, z0, x0 + 0.04, b, z1, c)], up, eave);
  planks(10, (a, b, c) => [box(x1 - 0.04, a, z0, x1 + 0.04, b, 18.3, c)], up, eave);
  // upstairs' rails: along the front, by the TV wall, and round the stairs
  const bars = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.3));
    for (let i = 0; i <= n; i++) add(cyl(ax + ((bx - ax) * i) / n, up, az + ((bz - az) * i) / n, 0.02, 0.95, PALE, false, 6));
    add(box(Math.min(ax, bx) - 0.03, up + 0.93, Math.min(az, bz) - 0.03, Math.max(ax, bx) + 0.03, up + 0.99, Math.max(az, bz) + 0.03, DARK));
  };
  bars(x0, z1, x1, z1); bars(x1, 18.3, x1, z1); bars(S.x0, S.z0, S.x1, S.z0); bars(S.x1, S.z0, S.x1, z1);
  // the thatched roof
  for (const [za, zb, ya, yb] of [[z0 - 0.35, mid, eave - 0.1, ridge], [mid, z1 + 0.35, ridge, eave - 0.1]] as const) add({ kind: 'slope', x0: x0 - 0.35, x1: x1 + 0.35, z0: za, z1: zb, y0: ya, y1: yb, thick: 0.16, color: THATCH });
  add(box(x0 - 0.37, ridge - 0.1, mid - 0.1, x1 + 0.37, ridge + 0.06, mid + 0.1, '#8a6a3c'));
  // the inside stairs: open wooden treads between two strings
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = S.x0 + ((S.x1 - S.x0) * i) / n, h = up - (rise * (i + 0.5)) / n;
    add(box(a, h - 0.05, S.z0 + 0.03, a + (S.x1 - S.x0) / n + 0.03, h, z1 - 0.05, i % 2 ? PALE : WOOD));
  }
  add({ kind: 'slope', x0: S.x0, x1: S.x1, z0: S.z0 - 0.02, z1: S.z0 + 0.03, y0: up, y1: y + 0.1, thick: 0.2, color: DARK, axis: 'x' });

  // ── downstairs: the kitchen along the back wall ──
  const K = TREE_KITCHEN, kt = y + K.top, [f0, f1] = K.fridge, [tx, tz] = K.table;
  add(
    box(K.x0, y, z0 + 0.06, K.x1, kt - 0.05, K.front - 0.04, '#2f8f8a', true), box(K.x0 - 0.02, kt - 0.05, z0 + 0.05, K.x1 + 0.02, kt, K.front, '#f3ead8', true),
    ...[0.85, 1.65].map((x) => box(x, y + 0.08, K.front - 0.04, x + 0.012, kt - 0.1, K.front - 0.034, '#1d625e')),
    ...[0.75, 1.55].map((x) => box(x, y + 0.6, K.front - 0.04, x + 0.03, y + 0.75, K.front - 0.015, '#e5e7eb')),
    // the sink under the window, and its tap
    box(0.85, kt, 16.25, 1.5, kt + 0.012, 16.62, '#b8bfc6'), box(0.9, kt + 0.012, 16.3, 1.45, kt + 0.016, 16.57, '#7f8891'),
    cyl(1.18, kt, 16.22, 0.018, 0.22, '#d1d5db', false, 8), box(1.165, kt + 0.2, 16.22, 1.195, kt + 0.23, 16.38, '#d1d5db'),
    // the stove: two rings on top, an oven door under it, a pot
    box(K.stove - 0.32, y + 0.06, K.front - 0.05, K.stove + 0.32, kt - 0.06, K.front - 0.02, '#e5e7eb'), box(K.stove - 0.24, y + 0.2, K.front - 0.02, K.stove + 0.24, y + 0.6, K.front - 0.012, '#1f2937'),
    box(K.stove - 0.32, kt, 16.22, K.stove + 0.32, kt + 0.012, 16.66, '#1f2937'),
    cyl(K.stove - 0.15, kt + 0.012, 16.44, 0.11, 0.008, '#4b5563', false, 18), cyl(K.stove + 0.15, kt + 0.012, 16.44, 0.12, 0.13, '#9aa3ad', false, 18), cyl(K.stove + 0.15, kt + 0.142, 16.44, 0.125, 0.015, '#6b7280', false, 18),
    // the fridge
    box(f0, y, z0 + 0.06, f1, y + 1.55, K.front, '#e8ecef', true),
    // a shelf of plates and cups
    box(1.95, y + 1.5, z0 + 0.04, 2.95, y + 1.53, z0 + 0.26, PALE), ...[2.1, 2.3].map((x, i) => cyl(x, y + 1.53, z0 + 0.16, 0.08, 0.05 + i * 0.03, '#f8fafc', false, 16)),
    ...['#ef4444', '#f59e0b', '#3b82f6'].map((c, i) => cyl(2.52 + i * 0.13, y + 1.53, z0 + 0.16, 0.04, 0.09, c, false, 12)),
    // a little round table and two stools
    cyl(tx, y, tz, 0.05, 0.7, DARK, false, 8), cyl(tx, y + 0.7, tz, 0.36, 0.04, PALE, true, 20),
    cyl(tx - 0.1, y, tz + 0.68, 0.16, 0.42, '#f59e0b', false, 14), cyl(tx - 0.65, y, tz + 0.1, 0.16, 0.42, '#3b82f6', false, 14),
    // a lantern under the floor upstairs
    cyl(3.0, up - 0.34, 17.6, 0.012, 0.22, '#3f3f46', false, 5), cyl(3.0, up - 0.46, 17.6, 0.07, 0.13, '#ffe7a3', false, 10),
  );

  // ── upstairs: the bed, the TV on its wall, the console on a low cabinet, the bean bags on a rug ──
  const B = TREE_BED, V = TREE_TV;
  add(
    box(B.x0, up, B.z0, B.x1, up + 0.28, B.z1, DARK, true), box(B.x0 + 0.04, up + 0.28, B.z0 + 0.04, B.x1 - 0.04, up + 0.46, B.z1 - 0.04, '#f8fafc', true),
    box(B.x0 + 0.6, up + 0.3, B.z0 + 0.02, B.x1 - 0.02, up + 0.5, B.z1 - 0.02, '#2563eb'), box(B.x0 + 0.6, up + 0.5, B.z0 + 0.02, B.x0 + 0.78, up + 0.515, B.z1 - 0.02, '#fbbf24'),
    box(B.x0 + 0.1, up + 0.46, B.z0 + 0.22, B.x0 + 0.48, up + 0.57, B.z1 - 0.22, '#fef3c7'), box(B.x0 - 0.02, up, B.z0, B.x0 + 0.06, up + 0.85, B.z1, WOOD),
    // the TV: its frame (homeLife.ts draws the picture)
    box(V.x - 0.02, up + V.y - V.h / 2 - 0.03, V.z - V.w / 2 - 0.03, V.x + 0.05, up + V.y + V.h / 2 + 0.03, V.z + V.w / 2 + 0.03, '#111827'),
    box(3.85, up, 16.6, 4.24, up + 0.4, 18.0, PALE, true), box(3.84, up + 0.05, 17.28, 3.85, up + 0.36, 17.32, DARK),
    // the game console, our own design: a white tower with a blue light, and its two controllers
    box(3.93, up + 0.4, TREE_CONSOLE.z - 0.05, 4.17, up + 0.72, TREE_CONSOLE.z + 0.05, '#f3f4f6'), box(3.925, up + 0.43, TREE_CONSOLE.z - 0.012, 3.93, up + 0.69, TREE_CONSOLE.z + 0.012, '#38bdf8', false, true),
    ...[17.45, 17.7].flatMap((z, i) => { const c = i ? '#ef4444' : '#f3f4f6'; return [box(3.94, up + 0.4, z - 0.07, 4.02, up + 0.43, z + 0.07, c), cyl(3.93, up + 0.4, z - 0.07, 0.03, 0.035, c, false, 10), cyl(3.93, up + 0.4, z + 0.07, 0.03, 0.035, c, false, 10)]; }),
    box(1.95, up, 16.35, 3.7, up + 0.012, 18.3, '#b45309'), box(2.05, up + 0.012, 16.45, 3.6, up + 0.016, 18.2, '#fde68a'),
    // the spyglass, by the front rail
    cyl(3.95, up, 19.1, 0.03, 0.9, '#3f3f46', false, 6), { kind: 'cyl', base: [3.95, up + 0.95, 19.15], r: 0.05, h: 0.45, color: '#1f2937', axis: 'z', seg: 10 },
  );
  const bags = [{ x: 2.55, z: 16.85, c: '#7c3aed' }, { x: 2.55, z: 17.75, c: '#16a34a' }];
  for (const b of bags) add(
    cyl(b.x, up + 0.016, b.z, 0.4, 0.16, b.c, false, 20, 0.42), cyl(b.x, up + 0.176, b.z, 0.42, 0.12, b.c, false, 20, 0.33),      // squashy underneath, dipping where you sit
    cyl(b.x - 0.26, up + 0.25, b.z, 0.2, 0.3, b.c, false, 16, 0.13), cyl(b.x - 0.26, up + 0.55, b.z, 0.13, 0.08, b.c, false, 16, 0.03),   // its back
  );
  const seats: Seat[] = bags.map((b, i) => ({ id: `beanbag-${i + 1}`, label: 'the bean bag', x: b.x, z: b.z, y: up, yaw: -Math.PI / 2, seat: 0.3, stand: [b.x + 0.7, b.z] }));

  return { up, platforms, ramps, upper, rooms, barriers, props, seats };
}
