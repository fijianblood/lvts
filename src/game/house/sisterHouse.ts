// Josese's sister's house on Ratu Sukuna Road, in the real Suva map (the way there: McFarlane Rd → Nailuva Rd →
// Rewa St → Flagstaff → left down Laucala Bay Rd → right onto Ratu Sukuna Rd). It shows the number 123, never the
// real one. Built in the map's own metres (suva/: x east-ish, z along the road here), its front to the road (+x):
// a block house with a veranda, a hip roof, a door you walk through, rooms inside, a front fence and a mango tree.
import * as THREE from 'three';
import { paint } from './models.ts';
import { canvasTexture } from './textures.ts';

/** Where it stands in the map's metres (about 170 m along Ratu Sukuna Road from the Laucala Bay Road corner, on the left going along). */
export const SISTER_HOUSE = { x: -527.5, z: 761, w: 9, d: 12 } as const;
export const HOUSE_NUMBER = '123';
const H = 2.9, T = 0.2, DOOR = 0.65;

type R = { x0: number; x1: number; z0: number; z1: number };
/** The walls (map metres) that stop you: the front has a doorway, an inside wall splits the rooms with its own doorway. */
export function sisterHouseWalls(): R[] {
  const { x, z, w, d } = SISTER_HOUSE, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  return [
    { x0, x1, z0, z1: z0 + T }, { x0, x1, z0: z1 - T, z1 },                    // the sides
    { x0, x1: x0 + T, z0, z1 },                                                // the back
    { x0: x1 - T, x1, z0, z1: z - DOOR }, { x0: x1 - T, x1, z0: z + DOOR, z1 }, // the front, open at the door
    { x0: x - 0.1, x1: x + 0.1, z0, z1: z - 1.5 }, { x0: x - 0.1, x1: x + 0.1, z0: z - 0.5, z1 },   // inside, a doorway between
    { x0: x1 + 4.6, x1: x1 + 4.75, z0: z0 - 1, z1: z - 1.2 }, { x0: x1 + 4.6, x1: x1 + 4.75, z0: z + 1.2, z1: z1 + 1 },   // the front fence, a gate gap
  ];
}

/** Push a circle (map metres) out of the walls: the push, or null when clear. */
export function sisterHousePush(px: number, pz: number, r: number): [number, number] | null {
  for (const q of sisterHouseWalls()) {
    const cx = Math.max(q.x0, Math.min(q.x1, px)), cz = Math.max(q.z0, Math.min(q.z1, pz));
    const dx = px - cx, dz = pz - cz, dd = Math.hypot(dx, dz);
    if (dd < r) {
      if (dd > 1e-6) return [(dx / dd) * (r - dd), (dz / dd) * (r - dd)];
      return [0, 0.01];
    }
  }
  return null;
}

/** The model, in map metres (add it to the Suva world's root). */
export function sisterHouseModel(): THREE.Group {
  const g = new THREE.Group();
  const { x, z, w, d } = SISTER_HOUSE, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const add = (color: string, bx0: number, by0: number, bz0: number, bx1: number, by1: number, bz1: number, finish: 'satin' | 'gloss' | 'cloth' = 'satin') => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0, by1 - by0, bz1 - bz0), paint(color, { finish }));
    m.position.set((bx0 + bx1) / 2, (by0 + by1) / 2, (bz0 + bz1) / 2);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const CREAM = '#f3e7c9', TRIM = '#ffffff', ROOF = '#2e7d4f', GLASS = '#203040';
  for (const q of sisterHouseWalls().slice(0, 6)) add(q.x0 === x - 0.1 ? '#efe6d2' : CREAM, q.x0, 0, q.z0, q.x1, H, q.z1);
  add(CREAM, x1 - T, 2.1, z - DOOR, x1, H, z + DOOR);                         // over the door
  add(CREAM, x - 0.1, 2.1, z - 1.5, x + 0.1, H, z - 0.5);
  add('#c9b48a', x0, 0.01, z0, x1, 0.03, z1);                                // the floor
  add('#f8fafc', x0, H, z0, x1, H + 0.06, z1);                               // the ceiling
  // windows: dark glass with white frames and louvre lines, on the front and both sides
  const win = (wx: number, wz: number, alongX: boolean) => {
    const a = 0.7, t = 0.03;
    if (alongX) { add(TRIM, wx - a - 0.06, 0.95, wz - t - 0.01, wx + a + 0.06, 2.05, wz + t + 0.01); add(GLASS, wx - a, 1.0, wz - t - 0.02, wx + a, 2.0, wz + t + 0.02, 'gloss'); }
    else { add(TRIM, wx - t - 0.01, 0.95, wz - a - 0.06, wx + t + 0.01, 2.05, wz + a + 0.06); add(GLASS, wx - t - 0.02, 1.0, wz - a, wx + t + 0.02, 2.0, wz + a, 'gloss'); }
  };
  win(x1 - 0.1, z - 3.6, false); win(x1 - 0.1, z + 3.6, false);
  for (const wx of [x - 2.5, x + 2.2]) { win(wx, z0 + 0.1, true); win(wx, z1 - 0.1, true); }
  // the hip roof: green iron over the walls and the veranda, a ridge on top
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4, 1), paint(ROOF, { finish: 'satin' }));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set((w + 3.4) / Math.SQRT2, 2.0, (d + 1.2) / Math.SQRT2);
  roof.position.set(x + 0.9, H + 1.06, z);
  roof.castShadow = true;
  g.add(roof);
  // the veranda: a slab, posts, steps, a bench
  add('#d6d3d1', x1, 0, z0 + 1, x1 + 2.2, 0.18, z1 - 1);
  for (const pz of [z0 + 1.2, z - 2, z + 2, z1 - 1.2]) add(TRIM, x1 + 2.0, 0.18, pz - 0.08, x1 + 2.16, H, pz + 0.08);
  add('#a8a29e', x1 + 2.2, 0, z - 0.8, x1 + 2.6, 0.09, z + 0.8);
  add('#8b5a2b', x1 + 0.3, 0.18, z + 2.6, x1 + 0.8, 0.62, z + 4.6);
  // the number by the door and on the letterbox at the gate
  const num = new THREE.MeshStandardMaterial({ map: canvasTexture(128, 96, (c, cw, ch) => { c.fillStyle = '#1e3a8a'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#fff'; c.font = 'bold 64px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(HOUSE_NUMBER, cw / 2, ch / 2 + 3); }) });
  for (const [px, py, pz] of [[x1 + 0.005, 2.3, z + 1.1], [x1 + 4.81, 1.05, z + 1.6]] as const) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), num);
    plate.rotation.y = Math.PI / 2;   // facing the road (+x)
    plate.position.set(px + 0.01, py, pz);
    g.add(plate);
  }
  add('#64748b', x1 + 4.62, 0, z + 1.5, x1 + 4.8, 1.25, z + 1.7);
  // the front fence (white posts and rails) with a gate gap, a path to the steps
  for (const [a, b] of [[z0 - 1, z - 1.2], [z + 1.2, z1 + 1]]) {
    add(TRIM, x1 + 4.6, 0.7, a, x1 + 4.75, 0.8, b); add(TRIM, x1 + 4.6, 0.3, a, x1 + 4.75, 0.4, b);
    for (let pz = a; pz <= b; pz += 1.2) add(TRIM, x1 + 4.6, 0, pz - 0.06, x1 + 4.75, 1.0, pz + 0.06);
  }
  add('#cbd5e1', x1 + 2.6, 0.01, z - 0.6, x1 + 4.8, 0.03, z + 0.6);
  // a mango tree in the front yard
  add('#6b4423', x1 + 3.3, 0, z1 - 1.6, x1 + 3.6, 2.6, z1 - 1.3);
  const leaves = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), paint('#2f6b2f', { finish: 'satin' }));
  leaves.position.set(x1 + 3.45, 3.4, z1 - 1.45);
  leaves.castShadow = true;
  g.add(leaves);
  // inside: the lounge at the front (a sofa, a mat, a TV), a bedroom at the back (a bed)
  add('#7c2d12', x + 0.6, 0, z0 + 0.5, x + 1.5, 0.75, z0 + 2.9, 'cloth');
  add('#c2410c', x + 2.2, 0.02, z0 + 1.6, x + 3.8, 0.04, z0 + 3.6, 'cloth');
  add('#111827', x + 3.2, 0.9, z1 - 0.45, x + 4.2, 1.5, z1 - 0.35, 'gloss');
  add('#78350f', x + 3.1, 0, z1 - 0.6, x + 4.3, 0.8, z1 - 0.3);
  add('#e2e8f0', x0 + 0.4, 0, z1 - 2.6, x0 + 2.4, 0.55, z1 - 0.4, 'cloth');
  add('#7c3aed', x0 + 0.4, 0.55, z1 - 0.9, x0 + 2.4, 0.7, z1 - 0.4, 'cloth');
  return g;
}
