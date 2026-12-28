// The Election House: the house just past Loma Castle Playground, up the side road on the right. Its front is open to
// the road; round its three walls hangs one panel for each registered party (parties.ts), all the same size and design.
// It's LvTS's own, takes no side, and says so.
import type { Barrier, Platform, Prim, Room } from './layout.ts';
import { PARTIES } from './parties.ts';

export const ELECTION_HOUSE = { x0: 43, x1: 57, z0: -37.2, z1: -25 };
export const EH_H = 3.4;
/** The panels' size, and how far apart their middles are along a wall. */
export const PANEL = { w: 2.5, h: 2.0, pitch: 3.1 };

/** Where each party's panel hangs, going round from the left as you come in: its middle and which way it faces. */
export interface Spot { x: number; z: number; yaw: number }
export const PANEL_SPOTS: Spot[] = (() => {
  const H = ELECTION_HOUSE, mx = (H.x0 + H.x1) / 2 + 0.3, mz = (H.z0 + H.z1) / 2, off = 0.16, p = PANEL.pitch;
  const along = [-1.5, -0.5, 0.5, 1.5];
  return [
    ...along.map((k) => ({ x: mx + k * p, z: H.z0 + off, yaw: 0 })),
    ...[-1, 0, 1].map((k) => ({ x: H.x1 - off, z: mz + k * p, yaw: -Math.PI / 2 })),
    ...along.map((k) => ({ x: mx - k * p, z: H.z1 - off, yaw: Math.PI })),
  ].slice(0, PARTIES.length);
})();

const WALL = '#e9e3d3', TRIM = '#3f4a5a', ROOF = '#8f979f', FLOOR = '#c9b28a', WOOD = '#8a5a34';

/** The house on flat ground at height `g`. */
export function electionHouse(g: number): { y: number; props: Prim[]; barriers: Barrier[]; platform: Platform; room: Room } {
  const H = ELECTION_HOUSE, y = g + 0.06, top = y + EH_H, mz = (H.z0 + H.z1) / 2;
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, solid = false, emissive = false): Prim => ({ kind: 'box', min: [x0, y0, z0], max: [x1, y1, z1], color, solid, plain: true, ...(emissive ? { emissive } : {}) });
  const props: Prim[] = [
    box(H.x0, g - 0.4, H.z0, H.x1, y, H.z1, FLOOR), box(H.x0 - 3.1, g - 0.2, mz - 1.6, H.x0, g + 0.03, mz + 1.6, '#b9b6ae'),
    box(H.x0, y, H.z0 - 0.1, H.x1, top, H.z0 + 0.1, WALL), box(H.x0, y, H.z1 - 0.1, H.x1, top, H.z1 + 0.1, WALL), box(H.x1 - 0.1, y, H.z0, H.x1 + 0.1, top, H.z1, WALL),
    // a veranda post at each side of the open front and two between, a beam over them
    ...[H.z0 + 0.1, H.z0 + 4, H.z1 - 4, H.z1 - 0.1].map((z) => box(H.x0 - 0.1, y, z - 0.1, H.x0 + 0.1, top, z + 0.1, TRIM, true)),
    box(H.x0 - 0.15, top - 0.35, H.z0 - 0.1, H.x0 + 0.15, top, H.z1 + 0.1, TRIM),
    box(H.x0 - 0.5, top, H.z0 - 0.5, H.x1 + 0.5, top + 0.1, H.z1 + 0.5, '#f4f1e8'),
    { kind: 'slope', x0: H.x0 - 0.6, x1: H.x1 + 0.6, z0: H.z0 - 0.7, z1: mz, y0: top + 0.12, y1: top + 1.9, thick: 0.14, color: ROOF },
    { kind: 'slope', x0: H.x0 - 0.6, x1: H.x1 + 0.6, z0: mz, z1: H.z1 + 0.7, y0: top + 1.9, y1: top + 0.12, thick: 0.14, color: ROOF },
    // a dark band behind the panels' feet, two benches in the middle and a strip of light down the ceiling
    box(H.x0 + 0.1, y, H.z0 + 0.1, H.x1 - 0.1, y + 0.18, H.z0 + 0.13, TRIM), box(H.x0 + 0.1, y, H.z1 - 0.13, H.x1 - 0.1, y + 0.18, H.z1 - 0.1, TRIM), box(H.x1 - 0.13, y, H.z0 + 0.1, H.x1 - 0.1, y + 0.18, H.z1 - 0.1, TRIM),
    ...[47.6, 51.4].map((x) => box(x - 0.9, y, mz - 0.25, x + 0.9, y + 0.45, mz + 0.25, WOOD, true)),
    box(H.x0 + 1, top - 0.05, mz - 0.12, H.x1 - 1, top - 0.02, mz + 0.12, '#fffbe8', false, true),
  ];
  const wall = (a: [number, number], b: [number, number]): Barrier => ({ a, b, kind: 'facade', h: EH_H, t: 0.2 });
  return {
    y, props,
    barriers: [wall([H.x0, H.z0], [H.x1, H.z0]), wall([H.x0, H.z1], [H.x1, H.z1]), wall([H.x1, H.z0], [H.x1, H.z1])],
    platform: { ...H, y },
    room: { id: 'electionhouse', name: 'Election House', ...H, y, floor: 'tile', ceiling: false, outside: true, explore: true, area: true, cap: top - 0.05 },
  };
}
