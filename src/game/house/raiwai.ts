// Raiwai: the pieces the neighbourhood is built from, modelled on drone photos
// of the area: houses with corrugated-iron roofs (single and two storey, raised
// on concrete bases, with verandas, carports, water tanks and satellite
// dishes), blocks of flats, the big A-frame church, the public pool, the teal
// two-storey building, the sports ground with rugby posts, the commercial
// sheds, the green bus, cars, power poles and the big mango trees.
//
// Every builder returns a group with its origin on the ground at the middle of
// its footprint, facing -z (the front faces the street at -z). Colours are
// plain so the engine can fold them into its colour buckets.
import * as THREE from 'three';
import { paint as basePaint } from './models.ts';
import { canvasTexture } from './textures.ts';
import { rng, type HouseSpec } from './raiwaiPlan.ts';
import { MASJID_YARD } from './layout.ts';
import { masjidHall } from './masjidHall.ts';
import * as D from './diwali.ts';
import { ARENA_DOORS, ARENA_DOOR, ARENA_AISLE, ARENA_STANDS } from './raiwaiPlan.ts';
export type { HouseSpec } from './raiwaiPlan.ts';

type G = THREE.Object3D;

const GLASS = '#2b3a44';
/** Physically based paint; window glass is glossy. */
const paint = (color: string) => basePaint(color, { finish: color === GLASS || color === '#1e2a30' ? 'gloss' : 'matte' });

function box(g: G, w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.005, w), Math.max(0.005, h), Math.max(0.005, d)), paint(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function cyl(g: G, rTop: number, rBot: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), paint(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function sub(parent: G, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

/** A triangle (a gable end) in the z-y plane, `t` thick along x: base from -half to +half at y = 0, apex at `rise`. */
function gable(g: G, half: number, rise: number, t: number, color: string, x: number, y: number, z = 0) {
  const s = new THREE.Shape();
  s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(0, rise); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  geo.translate(0, 0, -t / 2);
  geo.rotateY(Math.PI / 2);                 // shape's x becomes z
  const m = new THREE.Mesh(geo, paint(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** A gable (as gable()) with a doorway `dw` wide and `dh` high through its middle, from its foot (y is the gable's foot). */
function gableWithDoor(g: G, half: number, rise: number, t: number, color: string, x: number, y: number, z: number, dw: number, dh: number) {
  const s = new THREE.Shape();
  s.moveTo(-half, -y); s.lineTo(-dw / 2, -y); s.lineTo(-dw / 2, dh - y); s.lineTo(dw / 2, dh - y); s.lineTo(dw / 2, -y); s.lineTo(half, -y);
  s.lineTo(half, 0); s.lineTo(0, rise); s.lineTo(-half, 0); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  geo.translate(0, 0, -t / 2);
  const m = new THREE.Mesh(geo, paint(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** A hipped roof: eaves rectangle `w` by `d` at y = 0, ridge along the longer side. */
function hipGeometry(w: number, d: number, rise: number): THREE.BufferGeometry {
  const a = w / 2, b = d / 2;
  const along = w >= d;
  const r = along ? Math.max(0, a - b) : Math.max(0, b - a);
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const e = [P(-a, 0, -b), P(a, 0, -b), P(a, 0, b), P(-a, 0, b)];
  const r0 = along ? P(-r, rise, 0) : P(0, rise, -r), r1 = along ? P(r, rise, 0) : P(0, rise, r);
  const tris: THREE.Vector3[] = [];
  const quad = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3, t: THREE.Vector3) => tris.push(p, q, s, p, s, t);
  if (along) {
    quad(e[0], r0, r1, e[1]);           // front
    quad(e[2], r1, r0, e[3]);           // back
    tris.push(e[1], r1, e[2]);          // right end
    tris.push(e[3], r0, e[0]);          // left end
  } else {
    quad(e[1], r0, r1, e[2]);
    quad(e[3], r1, r0, e[0]);
    tris.push(e[0], r0, e[1]);
    tris.push(e[2], r1, e[3]);
  }
  const g = new THREE.BufferGeometry().setFromPoints(tris);
  g.computeVertexNormals();
  return g;
}

// ── colours from the photos ───────────────────────────────────────────────
export const RAIWAI = {
  trim: '#f6f5f0',
  glass: '#2b3a44',
  louvre: '#7f939d',
  concrete: '#9d998f',
  step: '#b1aca2',
  roadside: '#c9c4b6',
};

// ── a window: white frame, dark glass, louvre slats (facing -z at its origin) ─
function windowAt(g: G, x: number, y: number, z: number, ry: number, w = 1.0, h = 1.15, simple = false) {
  const o = sub(g, x, y, z, ry);
  if (simple) { box(o, w, h, 0.08, RAIWAI.glass, 0, 0, -0.04); return; }
  box(o, w + 0.12, h + 0.12, 0.06, RAIWAI.trim, 0, 0, -0.03);
  box(o, w, h, 0.07, RAIWAI.glass, 0, 0, -0.045);
  for (let i = 1; i <= 4; i++) box(o, w * 0.96, 0.02, 0.02, RAIWAI.louvre, 0, -h / 2 + (h * i) / 5, -0.085);
}

const STOREY = 2.7;

/** A Raiwai house. */
export function house(spec: HouseSpec): THREE.Group {
  const g = new THREE.Group();
  const r = rng(spec.seed ?? 1);
  const { w, d } = spec;
  const base = spec.base ?? 0.3;
  const H = spec.storeys * STOREY;
  const trim = spec.trim ?? RAIWAI.trim;
  if (base > 0) box(g, w + 0.1, base, d + 0.1, RAIWAI.concrete, 0, base / 2, 0);
  box(g, w, H, d, spec.wall, 0, base + H / 2, 0);
  if (spec.storeys === 2) box(g, w + 0.06, 0.14, d + 0.06, trim, 0, base + STOREY, 0);

  // windows all round; the front door in the middle of the ground floor
  const doorX = (r() - 0.5) * w * 0.3;
  for (let s = 0; s < spec.storeys; s++) {
    const y = base + s * STOREY + 1.45;
    const nf = Math.max(1, Math.floor(w / 2.3));
    for (let i = 0; i < nf; i++) {
      const x = -w / 2 + (w / nf) * (i + 0.5);
      if (s === 0 && Math.abs(x - doorX) < 0.9) continue;
      windowAt(g, x, y, -d / 2, 0, 1.0, 1.15, spec.simple);
      if (!spec.simple && r() > 0.25) windowAt(g, x, y, d / 2, Math.PI);
    }
    if (spec.simple) continue;
    const ns = Math.max(1, Math.floor(d / 2.6));
    for (let i = 0; i < ns; i++) {
      const z = -d / 2 + (d / ns) * (i + 0.5);
      windowAt(g, -w / 2, y, z, -Math.PI / 2, 0.9);
      windowAt(g, w / 2, y, z, Math.PI / 2, 0.9);
    }
  }
  box(g, 0.95, 2.1, 0.08, r() > 0.5 ? '#7a4a2a' : '#f1efe8', doorX, base + 1.05, -d / 2 - 0.04);
  if (base > 0.15) box(g, 1.4, base, 0.9, RAIWAI.step, doorX, base / 2, -d / 2 - 0.45);

  // roof: corrugated iron with an overhang
  const top = base + H;
  const o = 0.45;
  if (spec.roofStyle === 'gable') {
    const p = 0.27, half = d / 2 + o, rise = (d / 2) * Math.tan(p);
    const len = half / Math.cos(p);
    for (const s of [-1, 1]) {
      const plane = box(g, w + o * 2, 0.07, len, spec.roof, 0, top + (half / 2) * Math.tan(p) - o * Math.tan(p) * 0.5, s * half / 2);
      plane.rotation.x = s * p;
    }
    for (const s of [-1, 1]) gable(g, d / 2, rise, 0.1, spec.wall, s * (w / 2 - 0.05), top);
    box(g, w + o * 2 + 0.05, 0.08, 0.16, spec.roof, 0, top + rise + 0.05, 0);    // ridge cap
  } else if (spec.roofStyle === 'hip') {
    const m = new THREE.Mesh(hipGeometry(w + o * 2, d + o * 2, Math.min(w, d) * 0.22), paint(spec.roof));
    m.position.y = top;
    g.add(m);
  } else if (spec.roofStyle === 'skillion') {
    const p = 0.1;
    const plane = box(g, w + o * 2, 0.07, (d + o * 2) / Math.cos(p), spec.roof, 0, top + ((d + o * 2) / 2) * Math.tan(p) * 0.5, 0);
    plane.rotation.x = p;           // high at the front, falling to the back
  } else {
    box(g, w - 0.2, 0.06, d - 0.2, spec.roof, 0, top + 0.05, 0);
    for (const [pw, pd, px, pz] of [[w, 0.15, 0, -d / 2], [w, 0.15, 0, d / 2], [0.15, d, -w / 2, 0], [0.15, d, w / 2, 0]] as const) box(g, pw, 0.4, pd, spec.wall, px, top + 0.2, pz);
  }

  if (spec.veranda) {
    const vw = Math.min(w * 0.7, 6), vd = 2.0;
    box(g, vw, 0.12, vd, RAIWAI.step, doorX, base, -d / 2 - vd / 2);
    for (const sx of [-1, 1]) cyl(g, 0.07, 0.07, 2.4, trim, doorX + sx * (vw / 2 - 0.15), base + 1.2, -d / 2 - vd + 0.15, 8);
    const vr = box(g, vw + 0.3, 0.06, vd + 0.3, spec.roof, doorX, base + 2.45, -d / 2 - vd / 2);
    vr.rotation.x = -0.08;
    box(g, vw, 0.9, 0.05, trim, doorX, base + 0.55, -d / 2 - vd + 0.05);      // rail
  }
  if (spec.carport) {
    const cw = 3.2, cx = w / 2 + cw / 2;
    for (const [px, pz] of [[cx + cw / 2 - 0.15, -d / 2 + 0.3], [cx + cw / 2 - 0.15, d / 2 - 0.3]] as const) cyl(g, 0.06, 0.06, 2.5, trim, px, 1.25, pz, 8);
    const cr = box(g, cw + 0.3, 0.06, d, spec.roof, cx, 2.55, 0);
    cr.rotation.z = -0.05;
    box(g, cw, 0.04, d - 0.2, '#8f8b82', cx, 0.02, 0);
  }
  if (spec.tank) cyl(g, 0.65, 0.65, 1.7, r() > 0.5 ? '#1d1f22' : '#2f6b4a', w / 2 - 0.7, 0.85, d / 2 + 0.8, 14);
  if (spec.dish) {
    const dish = cyl(g, 0.32, 0.05, 0.12, '#f1f1ee', -w / 2 + 0.6, top + 0.5, -d / 2 + 0.6, 12);
    dish.rotation.x = 0.9;
  }
  return g;
}

/** A block of flats (three or four floors), balconies along the front and a stair tower at one end. */
export function flats(opts: { floors?: number; w?: number; d?: number; wall?: string; trim?: string; roof?: string; seed?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const floors = opts.floors ?? 3, w = opts.w ?? 18, d = opts.d ?? 9;
  const wall = opts.wall ?? '#efe6cf', trim = opts.trim ?? '#3f6fb3', roof = opts.roof ?? '#b4babd';
  const H = floors * 2.9;
  box(g, w, H, d, wall, 0, H / 2, 0);
  const bays = Math.floor(w / 3.6);
  for (let f = 0; f < floors; f++) {
    const y = f * 2.9;
    box(g, w + 0.1, 0.18, d + 0.1, trim, 0, y + 0.09, 0);
    for (let i = 0; i < bays; i++) {
      const x = -w / 2 + (w / bays) * (i + 0.5);
      windowAt(g, x - 0.7, y + 1.5, -d / 2, 0, 0.9, 1.1);
      box(g, 0.85, 2.0, 0.06, '#6b4a36', x + 0.75, y + 1.0, -d / 2 - 0.03);
      windowAt(g, x, y + 1.5, d / 2, Math.PI, 1.2, 1.0);
      if (f > 0) {
        box(g, w / bays - 0.3, 0.12, 1.1, '#d8d3c4', x, y + 0.06, -d / 2 - 0.55);
        box(g, w / bays - 0.3, 0.95, 0.05, trim, x, y + 0.55, -d / 2 - 1.08);
      }
    }
  }
  box(g, w + 0.1, 0.25, d + 0.1, trim, 0, H + 0.12, 0);
  const m = new THREE.Mesh(hipGeometry(w + 0.6, d + 0.6, 1.2), paint(roof));
  m.position.y = H + 0.24;
  g.add(m);
  box(g, 3, H + 0.9, 3.2, wall, w / 2 + 1.5, (H + 0.9) / 2, 0);      // stair tower
  for (let f = 0; f < floors; f++) box(g, 0.05, 1.6, 2.2, RAIWAI.glass, w / 2 + 3.03, f * 2.9 + 1.6, 0);
  return g;
}

/** The big church with the steep A-frame roof, and its smaller A-frame entrance. */
export function aFrameChurch(): THREE.Group {
  const g = new THREE.Group();
  const W = 18, L = 26, ridge = 13.5, eave = 1.3;
  const roof = '#a9aca8', white = '#f4f3ef', glass = RAIWAI.glass;
  // the long roof comes almost to the ground on both sides
  const run = W / 2, rise = ridge - eave, len = Math.hypot(run, rise), a = Math.atan2(rise, run);
  for (const s of [-1, 1]) {
    const plane = box(g, 0.14, len + 0.6, L + 1.2, roof, s * run / 2, eave + rise / 2, 0);
    plane.rotation.z = s * (Math.PI / 2 - a);
  }
  // inside it's open (the kids, Dec 2026): low walls under the eaves, a wooden floor, pews either side of the aisle,
  // the altar at the far end with a wooden cross, a lectern, and lights (layout: collision.ts churchSolids)
  for (const sx of [-1, 1]) box(g, 0.25, eave, L, white, sx * (W / 2 - 0.6), eave / 2, 0);
  box(g, W - 1.4, 0.06, L - 0.3, '#b8865b', 0, 0.03, 0);
  box(g, 1.6, 0.065, L - 3.5, '#9b2c2c', 0, 0.035, -1.2);                           // the aisle's red carpet
  for (let z = -10.4; z <= 7.8; z += 1.8) for (const sx of [-1, 1]) {
    box(g, 5.2, 0.12, 0.5, '#7a4b2a', sx * 3.9, 0.48, z);                            // the seat
    box(g, 5.2, 0.55, 0.08, '#6b4226', sx * 3.9, 0.82, z - 0.27);                    // its back, behind you as you face the altar (+z)
    for (const ex of [-2.55, 2.55]) box(g, 0.08, 0.5, 0.5, '#6b4226', sx * 3.9 + ex, 0.25, z);
  }
  box(g, 9, 0.4, 3.2, '#d9cfb8', 0, 0.2, L / 2 - 2.0);                               // the altar step
  box(g, 2.6, 0.95, 1.0, '#7a4b2a', 0, 0.4 + 0.475, L / 2 - 2.2);                   // the altar table
  box(g, 2.7, 0.04, 1.1, '#f8f6ef', 0, 0.4 + 0.97, L / 2 - 2.2);                    // its white cloth
  box(g, 0.22, 3.4, 0.18, '#6b4226', 0, 1.9 + 1.7, L / 2 - 0.35);                   // the cross on the back wall
  box(g, 1.7, 0.22, 0.18, '#6b4226', 0, 4.4, L / 2 - 0.35);
  box(g, 0.7, 1.1, 0.6, '#7a4b2a', 3.0, 0.4 + 0.55, L / 2 - 3.0);                   // the lectern
  for (const z of [-8, -2, 4]) box(g, 1.2, 0.06, 1.2, '#fff6d6', 0, ridge - 3.2, z); // lights hanging under the ridge
  for (const z of [-L / 2, L / 2]) {
    // the gable across each end; the front one has a doorway through to the entrance
    if (z < 0) gableWithDoor(g, run - 0.2, rise, 0.25, white, 0, eave, z, 2.4, 3.0);
    else gable(g, run - 0.2, rise, 0.25, white, 0, eave, z).rotation.y = Math.PI / 2;   // across the front, not along the side
    // tall triangular windows in the gable
    const s = new THREE.Shape();
    s.moveTo(-2.4, 0); s.lineTo(2.4, 0); s.lineTo(0, 7.5); s.closePath();
    const win = new THREE.Mesh(new THREE.ShapeGeometry(s), paint(glass));
    win.position.set(0, eave + 1.2, z + (z < 0 ? -0.14 : 0.14));
    if (z < 0) win.rotation.y = Math.PI;     // face outwards (front faces -z)
    g.add(win);
  }
  // the entrance: a smaller A-frame with a white front and a door
  const e = sub(g, 0, 0, -L / 2 - 3.2);
  const ew = 7, el = 6.4, er = 6.8;
  const erun = ew / 2, erise = er - 0.6, elen = Math.hypot(erun, erise), ea = Math.atan2(erise, erun);
  for (const s of [-1, 1]) {
    const plane = box(e, 0.12, elen + 0.4, el, roof, s * erun / 2, 0.6 + erise / 2, 0);
    plane.rotation.z = s * (Math.PI / 2 - ea);
  }
  gableWithDoor(e, erun - 0.1, erise, 0.2, white, 0, 0.6, -el / 2, 1.8, 2.6);
  for (const sx of [-1, 1]) box(e, 0.2, 0.6, el, white, sx * (ew / 2 - 0.3), 0.3, 0);
  box(e, ew - 0.6, 0.05, el, '#b8865b', 0, 0.025, 0);
  // the doorway's frame and its two doors standing open
  for (const sx of [-0.95, 0.95]) box(e, 0.12, 2.6, 0.24, '#6b3d24', sx, 1.3, -el / 2);
  box(e, 2.0, 0.14, 0.24, '#6b3d24', 0, 2.62, -el / 2);
  for (const sx of [-1, 1]) box(e, 0.06, 2.4, 0.85, '#6b3d24', sx * 1.0, 1.2, -el / 2 + 0.5);
  for (const sx of [-1.5, 1.5]) windowAt(e, sx, 3.4, -el / 2 - 0.1, 0, 0.7, 1.4);
  return g;
}

/** The public pool: the pool in its concrete deck, a covered stand along the back, a white fence along the front. */
export function publicPool(): THREE.Group {
  const g = new THREE.Group();
  const W = 34, D = 22;
  box(g, W, 0.12, D, '#d9d5cb', 0, 0.06, 0);
  box(g, 25.4, 0.05, 12.6, '#f4f2ec', 0, 0.12, -1);          // coping
  box(g, 25, 0.06, 12.2, '#7fcfe3', 0, 0.13, -1);            // water
  for (let i = 1; i < 6; i++) box(g, 0.08, 0.065, 12.0, '#e9f6fa', -12.5 + i * (25 / 6), 0.135, -1);   // lane lines
  for (let i = 0; i < 6; i++) box(g, 0.6, 0.5, 0.6, '#f4f2ec', -12.5 + (i + 0.5) * (25 / 6), 0.37, -7.6);
  // covered stand: three tiers under a long roof
  const sd = 5.5, sz = D / 2 - sd / 2 - 0.3;
  for (let t = 0; t < 3; t++) box(g, 26, 0.45, 1.4, '#a9a59c', 0, 0.35 + t * 0.45, sz - 1.6 + t * 1.4);
  for (let i = 0; i <= 6; i++) cyl(g, 0.1, 0.1, 3.6, '#f4f2ec', -13 + i * (26 / 6), 1.8, sz + sd / 2 - 0.2, 8);
  const roof = box(g, 27, 0.08, sd + 1, '#7d3a2c', 0, 3.75, sz);
  roof.rotation.x = 0.12;
  // the white fence along the front
  // (with a gate in the middle: you can go in and swim, swim.ts)
  for (let i = 0; i <= 16; i++) if (i !== 8) box(g, 0.14, 1.6, 0.14, '#f4f2ec', -W / 2 + i * (W / 16), 0.8, -D / 2);
  for (const sx of [-1, 1]) box(g, W / 2 - 1.6, 0.08, 0.06, '#f4f2ec', sx * (W / 4 + 0.8), 1.5, -D / 2);
  for (const sx of [-1.6, 1.6]) box(g, 0.18, 1.9, 0.18, '#1f8fbf', sx, 0.95, -D / 2);
  // steps down into the water at each end of the pool, and a ladder
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) box(g, 0.5, 0.04, 1.6, '#f4f2ec', sx * (12.2 - k * 0.5), 0.1 - k * 0.03, -1);
  return g;
}

/** The teal two-storey building with the orange door and a deck upstairs. */
export function tealBuilding(): THREE.Group {
  const g = house({ w: 9, d: 7, storeys: 2, wall: '#2fbf9f', roof: '#b4babd', roofStyle: 'gable', base: 0.3, seed: 77 });
  box(g, 1.6, 2.3, 0.1, '#e8873a', 2.2, 1.45, -3.55);        // orange panel and door
  // a deck upstairs on the right, with a rail and its own roof
  box(g, 2.6, 0.14, 6.6, '#9a6b45', 5.8, 3.0, 0);
  for (const z of [-3.1, 0, 3.1]) cyl(g, 0.07, 0.07, 3.0, '#f6f5f0', 7.0, 1.5, z, 8);
  box(g, 0.05, 0.9, 6.4, '#f6f5f0', 7.05, 3.55, 0);
  const r = box(g, 2.9, 0.06, 7.2, '#b4babd', 5.8, 5.75, 0);
  r.rotation.z = -0.12;
  return g;
}

let masjidSign: THREE.CanvasTexture | undefined;

/**
 * The Raiwai Jame Masjid, from a photo: white, two storeys, teal hipped roofs
 * and trim, its name across the front under the eaves. It stands on a raised
 * yard behind a teal wall and railings, with white pillars topped by little
 * minarets, and steps come up from the footpath through a gap in the wall.
 * The plot is 16 m by 14 m; the steps stand out 1 m in front of it.
 */
export function jameMasjid(): THREE.Group {
  const g = new THREE.Group();
  const TEAL = '#1f8f8c', TEAL_DARK = '#17706d', WHITE = '#f4f5f2';
  const LIFT = MASJID_YARD.lift, FZ = MASJID_YARD.wallZ;          // the yard's height behind the front wall, and the wall's line
  const SX0 = MASJID_YARD.steps.x0, SX1 = MASJID_YARD.steps.x1;    // the steps, in a gap in the wall (the gate at the top is a door: layout.ts)
  const wallH = LIFT + 0.15;

  // the raised yard, and the teal walls round it
  box(g, 15.6, LIFT, 13.7, '#7aa35a', 0, LIFT / 2, 0.1);
  box(g, SX0 + 8, wallH, 0.3, TEAL, (SX0 - 8) / 2, wallH / 2, FZ);
  box(g, 8 - SX1, wallH, 0.3, TEAL, (SX1 + 8) / 2, wallH / 2, FZ);
  for (const s of [-1, 1]) box(g, 0.3, wallH, 14, TEAL, s * 7.85, wallH / 2, 0);
  box(g, 16, wallH, 0.3, TEAL, 0, wallH / 2, 6.95);
  // teal railings on top of the walls (along x or z), from `y` up
  const railing = (ax: number, az: number, bx: number, bz: number, y: number) => {
    const alongX = az === bz, len = alongX ? bx - ax : bz - az;
    for (const h of [0.08, 0.9]) box(g, alongX ? len : 0.05, 0.05, alongX ? 0.05 : len, TEAL, (ax + bx) / 2, y + h, (az + bz) / 2);
    const n = Math.max(1, Math.round(len / 0.14));
    for (let i = 1; i < n; i++) box(g, 0.03, 0.82, 0.03, TEAL, alongX ? ax + (len * i) / n : ax, y + 0.49, alongX ? az : az + (len * i) / n);
  };
  railing(-8, FZ, SX0, FZ, wallH); railing(SX1, FZ, 8, FZ, wallH);
  railing(-7.85, FZ, -7.85, 6.9, wallH); railing(7.85, FZ, 7.85, 6.9, wallH);
  // white pillars along the front, each topped with a little minaret
  for (const x of [-7.85, -6.1, SX0 - 0.2, SX1 + 0.2, 0.6, 3.4, 6.0, 7.85]) {
    box(g, 0.42, 2.5, 0.42, WHITE, x, 1.25, FZ);
    box(g, 0.56, 0.12, 0.56, WHITE, x, 2.56, FZ);
    cyl(g, 0.12, 0.14, 0.42, WHITE, x, 2.83, FZ, 10);
    cyl(g, 0.17, 0.17, 0.06, WHITE, x, 3.07, FZ, 10);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), paint(WHITE));
    dome.scale.y = 1.2;
    dome.position.set(x, 3.24, FZ);
    g.add(dome);
    cyl(g, 0, 0.05, 0.2, WHITE, x, 3.5, FZ, 8);
  }
  // the steps up from the footpath, with teal handrails, and a path to the door
  const STEPS = 6, s0 = MASJID_YARD.steps.z0, s1 = MASJID_YARD.steps.z1;
  for (let i = 0; i < STEPS; i++) {
    const zf = s0 + (i * (s1 - s0)) / STEPS, h = (LIFT * (i + 1)) / STEPS;
    box(g, SX1 - SX0, h, s1 - zf, '#b9b6ae', (SX0 + SX1) / 2, h / 2, (zf + s1) / 2);
  }
  const run = s1 - s0, len = Math.hypot(run, LIFT);
  for (const x of [SX0 + 0.1, SX1 - 0.1]) {
    const r = box(g, 0.05, 0.05, len, TEAL, x, 0.9 + LIFT / 2, s0 + run / 2);
    r.rotation.x = -Math.atan2(LIFT, run);
    cyl(g, 0.025, 0.025, 0.9, TEAL, x, 0.45, s0 + 0.05, 6);
  }
  box(g, SX1 - SX0, 0.02, 4.1, '#c9c6bf', (SX0 + SX1) / 2, LIFT + 0.01, -4.7);

  // the main building: two storeys, a teal hipped roof
  const B0 = LIFT, H = 5.6, HALL = 2.9;
  // the prayer hall downstairs is open (the kids, Dec 2026): walls round it, the storey above on top; its door is one you push open (layout.ts)
  // (the hall's inside is x -1.4 to 6.4, z -2.4 to 5.2 here; layout.ts walls it to match)
  const DOOR = { x0: -1.5, x1: -0.3, h: 2.2 };
  box(g, DOOR.x0 + 1.6, HALL, 0.2, WHITE, (DOOR.x0 - 1.6) / 2, B0 + HALL / 2, -2.5);
  box(g, 6.6 - DOOR.x1, HALL, 0.2, WHITE, (DOOR.x1 + 6.6) / 2, B0 + HALL / 2, -2.5);
  box(g, DOOR.x1 - DOOR.x0, HALL - DOOR.h, 0.2, WHITE, (DOOR.x0 + DOOR.x1) / 2, B0 + DOOR.h + (HALL - DOOR.h) / 2, -2.5);
  box(g, 8.2, HALL, 0.2, WHITE, 2.5, B0 + HALL / 2, 5.3);
  for (const x of [-1.5, 6.5]) box(g, 0.2, HALL, 8, WHITE, x, B0 + HALL / 2, 1.4);
  box(g, 8.2, H - HALL, 8, WHITE, 2.5, B0 + HALL + (H - HALL) / 2, 1.4);
  box(g, 7.8, 0.06, 7.6, '#f1efe8', 2.5, B0 + HALL - 0.03, 1.4);                     // the hall's ceiling
  // the door frame, and the shoe rack outside the door (shoes off before going in)
  for (const x of [DOOR.x0, DOOR.x1]) box(g, 0.08, DOOR.h, 0.26, '#6b4a2b', x, B0 + DOOR.h / 2, -2.5);
  box(g, DOOR.x1 - DOOR.x0 + 0.08, 0.1, 0.26, '#6b4a2b', (DOOR.x0 + DOOR.x1) / 2, B0 + DOOR.h, -2.5);
  box(g, 1.3, 0.55, 0.32, '#8a5a35', 1.0, B0 + 0.28, -2.85);
  for (const [sx, c] of [[0.55, '#1d1f22'], [0.85, '#c0392b'], [1.2, '#2c5f8a'], [1.45, '#f2f2f0']] as const) box(g, 0.12, 0.06, 0.26, c, sx, B0 + 0.42, -2.85);
  // inside, after the owner's photos: the red carpet with its rows to the real Qibla, the mihrab, the minbar, the boards (masjidHall.ts)
  masjidHall(g, B0, HALL);
  box(g, 9.0, 0.3, 8.8, TEAL_DARK, 2.5, B0 + H - 0.15, 1.4);
  const roof = new THREE.Mesh(hipGeometry(9.0, 8.8, 1.5), paint(TEAL));
  roof.position.set(2.5, B0 + H, 1.4);
  g.add(roof);
  for (const x of [2.0, 4.6]) windowAt(g, x, B0 + 3.85, -2.6, 0, 1.8, 1.3);       // the big windows upstairs
  for (const x of [0.2, 2.6, 5.0]) windowAt(g, x, B0 + 1.4, -2.6, 0, 1.2, 1.1);    // downstairs, behind the railings
  for (const y of [1.4, 3.85]) windowAt(g, 6.6, B0 + y, 1.4, -Math.PI / 2, 1.4, 1.2);
  box(g, 0.85, 0.55, 0.32, '#e9eaea', -0.2, B0 + 3.9, -2.78);                       // an air conditioner
  box(g, 0.6, 0.35, 0.02, '#b8bcbf', -0.2, B0 + 3.9, -2.95);
  masjidSign ??= canvasTexture(512, 64, (c, w, h) => {
    c.fillStyle = '#f6f6f2'; c.fillRect(0, 0, w, h);
    c.strokeStyle = TEAL_DARK; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = '#1b5f5d'; c.font = '700 34px "Space Grotesk", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('RAIWAI-JAME-MASJID', w / 2, h / 2 + 2, w - 24);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.58), new THREE.MeshStandardMaterial({ map: masjidSign, roughness: 0.6 }));
  sign.rotation.y = Math.PI;
  sign.position.set(2.5, B0 + 4.95, -2.62);
  g.add(sign);

  // the wing on the left: a veranda upstairs behind a teal railing, under its own lower roof
  box(g, 5.4, 5.0, 6, WHITE, -4.3, B0 + 2.5, 2.4);
  box(g, 5.4, 0.15, 1.8, WHITE, -4.3, B0 + 2.7, -1.5);
  railing(-7.0, -2.35, -1.6, -2.35, B0 + 2.78);
  for (const x of [-6.9, -1.7]) cyl(g, 0.1, 0.1, 5.0, WHITE, x, B0 + 2.5, -2.35, 10);
  box(g, 6.0, 0.25, 8.2, TEAL_DARK, -4.3, B0 + 4.88, 1.5);
  const wingRoof = new THREE.Mesh(hipGeometry(6.0, 8.2, 0.9), paint(TEAL));
  wingRoof.position.set(-4.3, B0 + 5.0, 1.5);
  g.add(wingRoof);
  windowAt(g, -4.3, B0 + 4.0, -0.6, 0, 1.4, 1.2);
  windowAt(g, -5.6, B0 + 1.3, -0.6, 0, 1.0, 1.1);
  box(g, 1.0, 2.1, 0.08, '#6b4a2b', -3.4, B0 + 1.05, -0.65);
  return g;
}

/** The sports ground: dry grass with greener patches, and rugby posts at each end (along x). */
export function sportsField(w = 72, d = 50): THREE.Group {
  const g = new THREE.Group();
  box(g, w, 0.04, d, '#a29c6c', 0, 0.02, 0);
  const r = rng(5);
  for (let i = 0; i < 14; i++) box(g, 6 + r() * 12, 0.045, 5 + r() * 10, r() > 0.5 ? '#8f9a5c' : '#b3a77a', (r() - 0.5) * (w - 14), 0.025, (r() - 0.5) * (d - 12));
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 4);
    for (const z of [-2.8, 2.8]) cyl(g, 0.09, 0.09, 10, '#f6f5f0', x, 5, z, 8);
    const bar = box(g, 0.14, 0.14, 5.6, '#f6f5f0', x, 3, 0);
    bar.castShadow = true;
  }
  return g;
}

/** A low commercial shed with a blue (or grey) roof and roller doors along the front. */
export function shed(w = 30, d = 16, roof = '#3d6fc4'): THREE.Group {
  const g = new THREE.Group();
  box(g, w, 5, d, '#ebe9e3', 0, 2.5, 0);
  const half = d / 2 + 0.5, p = 0.08;
  for (const s of [-1, 1]) {
    const plane = box(g, w + 1, 0.08, half / Math.cos(p), roof, 0, 5 + (half / 2) * Math.tan(p), s * half / 2);
    plane.rotation.x = s * p;
  }
  for (const s of [-1, 1]) gable(g, d / 2, (d / 2) * Math.tan(p), 0.1, '#ebe9e3', s * (w / 2 - 0.05), 5);
  const n = Math.floor(w / 6);
  for (let i = 0; i < n; i++) box(g, 3.6, 3.4, 0.08, '#b9bec2', -w / 2 + (w / n) * (i + 0.5), 1.7, -d / 2 - 0.04);
  box(g, w, 0.9, 0.1, '#1f3b73', 0, 4.3, -d / 2 - 0.06);       // fascia sign band
  return g;
}

/** A parked car: an SUV or a double-cab ute. Built along +x (front at +x). */
export function car(kind: 'suv' | 'ute' = 'suv', color = '#f2f2f0'): THREE.Group {
  const g = new THREE.Group();
  const W = 1.85;
  if (kind === 'suv') {
    box(g, 4.6, 0.85, W, color, 0, 0.75, 0);
    box(g, 3.0, 0.7, W - 0.12, color, -0.3, 1.5, 0);
    box(g, 2.9, 0.5, W - 0.08, RAIWAI.glass, -0.3, 1.5, 0);
  } else {
    box(g, 5.2, 0.85, W, color, 0, 0.78, 0);
    box(g, 2.6, 0.7, W - 0.1, color, 0.7, 1.55, 0);
    box(g, 2.5, 0.5, W - 0.06, RAIWAI.glass, 0.7, 1.55, 0);
    box(g, 1.9, 0.5, W - 0.1, '#2a2c2f', -1.5, 1.42, 0);           // the tray
  }
  for (const x of [-1.4, 1.45]) for (const s of [-1, 1]) {
    const wh = cyl(g, 0.36, 0.36, 0.26, '#151618', x, 0.36, s * (W / 2 - 0.08), 12);
    wh.rotation.x = Math.PI / 2;
  }
  return g;
}

/** A wooden power pole: a crossarm across z for the wires, and a street light reaching out to -z. `tops` are where the wires attach. */
export function powerPole(): { group: THREE.Group; tops: THREE.Vector3[] } {
  const g = new THREE.Group();
  cyl(g, 0.11, 0.15, 9, '#6b5a45', 0, 4.5, 0, 8);
  box(g, 0.12, 0.12, 2.2, '#6b5a45', 0, 8.6, 0);
  const tops = [-0.95, 0, 0.95].map((z) => new THREE.Vector3(0, 8.75, z));
  for (const t of tops) cyl(g, 0.04, 0.04, 0.16, '#d9d6cf', t.x, t.y, t.z, 6);
  // the street light reaches out toward -z (turn the pole so that's over the road)
  const arm = box(g, 0.07, 0.07, 1.8, '#9ba3a9', 0, 7.4, -0.9);
  arm.rotation.x = -0.08;
  box(g, 0.28, 0.12, 0.5, '#e8e6df', 0, 7.3, -1.75);
  return { group: g, tops };
}

/** The big round, dark mango trees that shade the yards. */
export function mangoTree(size = 1, seed = 3): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  cyl(g, 0.22 * size, 0.38 * size, 2.6 * size, '#5a4635', 0, 1.3 * size, 0, 8);
  const greens = ['#2c5a27', '#356b2e', '#2f622a', '#3d7333'];
  for (let i = 0; i < 6; i++) {
    const rad = (1.7 + r() * 1.3) * size;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), paint(greens[i % greens.length]));
    const a = (i / 6) * Math.PI * 2;
    m.position.set(Math.cos(a) * 1.6 * size, (3.8 + r() * 1.6) * size, Math.sin(a) * 1.6 * size);
    g.add(m);
  }
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 * size, 1), paint('#336628'));
  crown.position.y = 5.6 * size;
  g.add(crown);
  return g;
}

/** A bougainvillea bush in flower. */
export function bougainvillea(size = 1, seed = 4): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry((0.5 + r() * 0.5) * size, 0), paint(i % 3 === 0 ? '#4d8a3c' : r() > 0.5 ? '#e0408f' : '#f06aa8'));
    m.position.set((r() - 0.5) * 1.6 * size, (0.6 + r() * 1.2) * size, (r() - 0.5) * 1.2 * size);
    g.add(m);
  }
  return g;
}

/** Sagging wires between poles (cheap lines). */
export function wires(points: THREE.Vector3[][], color = '#2a2c2f'): THREE.LineSegments {
  const pos: number[] = [];
  for (const run of points) {
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i], b = run[i + 1];
      const n = 8;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const sag = (t: number) => -Math.sin(Math.PI * t) * 0.45;
        pos.push(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 + sag(t0), a.z + (b.z - a.z) * t0);
        pos.push(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 + sag(t1), a.z + (b.z - a.z) * t1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color }));
}

/** A big covered arena with a teal curved roof (seen across the sheds by the sea). */
let templeArch: THREE.CanvasTexture | undefined;

/**
 * The Howell Road Hindu Temple, from a photo of its entrance: a yellow arch
 * with red "OM SHAKTHI · PARA SHAKTHI" lettering between two red-and-yellow
 * tiered pillars, a metal gate, strings of coloured flags up to tall bamboo
 * poles. Up the slope behind, the temple: cream walls with red and saffron
 * bands, a pillared porch, and a tiered tower over the shrine with a gold
 * kalash on top, on a raised base with steps. `lift` is how much the ground
 * rises from the gate to the back of the plot (`d` deep); the group's origin
 * is on the ground at the gate's end.
 */
let brahmaPlaque: THREE.CanvasTexture | undefined;
/**
 * Brahma, the creator, as a brick murti seated in the temple's shrine (Dec 2026, the owner's idea): our own brick figure,
 * cross-legged on a pink lotus, with his four faces (one each way: front, left, right and back), white beards and gold crowns,
 * a gold halo behind, and his four arms: the front right hand raised in blessing, the front left holding the kamandalu (the
 * water pot), the back hands raised holding the mala (the rosary) and the Vedas (the book), as he is usually shown. It faces
 * -z, out of the shrine toward the door. (`y` is the shrine's top step.)
 */
function brahmaStatue(g: G, x: number, y: number, z: number) {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  g.add(s);
  const SKIN = '#d9a066', RED = '#c1272d', SAFFRON = '#e8742b', GOLD = '#d4a537', WHITE = '#f4f4f0', PINK = '#f29ab8', PINK_TIP = '#fbd0df', GEM = '#c8102e';
  // the lotus: a green stem base, two rings of pink petals opening outward, a yellow middle to sit on
  cyl(s, 0.3, 0.26, 0.08, '#5c9e46', 0, 0.04, 0, 16);
  const petals = (n: number, r: number, py: number, tilt: number, w: number, l: number, turn = 0) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      const p = box(s, w, 0.04, l, i % 2 ? PINK : PINK_TIP, Math.sin(a) * r, py, Math.cos(a) * r);
      p.rotation.order = 'YXZ';
      p.rotation.y = a;
      p.rotation.x = -tilt;                 // the outer end up
    }
  };
  petals(12, 0.31, 0.12, 0.55, 0.15, 0.18);
  petals(10, 0.2, 0.17, 0.95, 0.11, 0.14, 0.3);
  cyl(s, 0.24, 0.24, 0.04, '#f6c445', 0, 0.2, 0, 16);
  const y0 = 0.22;
  // crossed legs in a red dhoti with a gold border, the feet on top
  box(s, 0.6, 0.14, 0.3, RED, 0, y0 + 0.07, 0.02);
  box(s, 0.6, 0.025, 0.02, GOLD, 0, y0 + 0.03, -0.135);
  for (const sx of [-1, 1]) {
    const shin = box(s, 0.46, 0.09, 0.12, RED, 0, y0 + 0.17, -0.06);
    shin.rotation.y = sx * 0.28;
    box(s, 0.08, 0.06, 0.11, SKIN, sx * 0.2, y0 + 0.2, -0.1);
  }
  // the body: saffron, a red sash from the left shoulder, a gold belt and necklaces, the sacred thread
  box(s, 0.36, 0.06, 0.22, GOLD, 0, y0 + 0.17, 0.03);
  box(s, 0.34, 0.34, 0.2, SAFFRON, 0, y0 + 0.37, 0.03);
  const sash = box(s, 0.08, 0.42, 0.21, RED, 0.02, y0 + 0.36, 0.03);
  sash.rotation.z = 0.55;
  for (const [w, dy] of [[0.24, 0.5], [0.18, 0.44], [0.12, 0.39]] as const) box(s, w, 0.025, 0.02, GOLD, 0, y0 + dy, -0.075);
  // a marigold garland over his shoulders, hanging down in front
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    box(s, 0.042, 0.042, 0.042, i % 2 ? '#f2b632' : '#e8742b', (t - 0.5) * 0.3, y0 + 0.52 - Math.sin(t * Math.PI) * 0.27, -0.09);
  }
  box(s, 0.09, 0.05, 0.09, SKIN, 0, y0 + 0.56, 0.03);
  // a gold halo behind the heads
  const halo = cyl(s, 0.24, 0.24, 0.02, '#f2c14e', 0, y0 + 0.72, 0.17, 24);
  halo.rotation.x = Math.PI / 2;
  // the four heads, one facing each way, each with its white beard, its eyes and tilak, and its gold crown
  const hy = y0 + 0.66;
  for (const [dx, dz, turn] of [[0, -1, 0], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, Math.PI]] as const) {
    const h = new THREE.Group();
    h.position.set(dx * 0.085, hy, 0.03 + dz * 0.085);
    h.rotation.y = turn;
    s.add(h);
    box(h, 0.16, 0.17, 0.16, SKIN, 0, 0, 0);
    for (const ex of [-0.04, 0.04]) box(h, 0.026, 0.016, 0.01, '#2b1a10', ex, 0.025, -0.082);
    box(h, 0.012, 0.03, 0.01, GEM, 0, 0.062, -0.082);
    box(h, 0.1, 0.02, 0.014, WHITE, 0, -0.02, -0.083);             // the moustache
    box(h, 0.15, 0.09, 0.05, WHITE, 0, -0.075, -0.062);            // the beard
    box(h, 0.08, 0.05, 0.04, WHITE, 0, -0.135, -0.062);
    box(h, 0.17, 0.035, 0.17, GOLD, 0, 0.095, 0);                  // the crown's band, its tiers and a red jewel
    cyl(h, 0.03, 0.075, 0.16, GOLD, 0, 0.19, 0, 8);
    box(h, 0.03, 0.03, 0.012, GEM, 0, 0.13, -0.07);
  }
  // the arms: from each shoulder, an upper arm, then the forearm from the elbow, a gold bangle and the hand
  const arm = (side: number, rx: number, rz: number, ex: number, ez: number) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.2, y0 + 0.49, 0.03);
    sh.rotation.set(rx, 0, rz);
    s.add(sh);
    box(sh, 0.07, 0.2, 0.07, SKIN, 0, -0.1, 0);
    box(sh, 0.08, 0.03, 0.08, GOLD, 0, -0.05, 0);
    const el = new THREE.Group();
    el.position.y = -0.2;
    el.rotation.set(ex, 0, ez);
    sh.add(el);
    box(el, 0.065, 0.18, 0.065, SKIN, 0, -0.09, 0);
    box(el, 0.075, 0.025, 0.075, GOLD, 0, -0.16, 0);
    box(el, 0.08, 0.09, 0.035, SKIN, 0, -0.22, 0);
    return el;
  };
  // the front right hand raised, palm out (blessing); the front left holding the water pot at the lap
  arm(1, 0.25, 0.35, 2.75, 0);
  const pot = arm(-1, 0.5, -0.3, 1.15, 0);
  cyl(pot, 0.045, 0.055, 0.08, GOLD, 0, -0.27, -0.03, 10);
  cyl(pot, 0.012, 0.012, 0.06, GOLD, 0, -0.2, -0.06, 6);
  // the back hands, raised and out: the rosary on the right, the Vedas on the left
  const mala = arm(1, -0.15, 1.05, 0, 1.35);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; box(mala, 0.022, 0.022, 0.022, '#7a3b1e', Math.sin(a) * 0.055, -0.3 + Math.cos(a) * 0.055, 0); }
  const book = arm(-1, -0.15, -1.05, 0, -1.35);
  box(book, 0.13, 0.1, 0.045, '#7a4a28', 0, -0.28, 0);
  box(book, 0.12, 0.09, 0.05, '#f3e6c4', 0, -0.28, 0);
  // the plaque on the shrine's front step: who it is
  brahmaPlaque ??= canvasTexture(512, 136, (c, w, h) => {
    c.fillStyle = '#f6efdc'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c0302a'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#7a1f1a'; c.font = '800 40px "Space Grotesk", Arial, sans-serif'; c.fillText('BRAHMA · the Creator', w / 2, 46, w - 30);
    c.fillStyle = '#3b2412'; c.font = '600 20px "Space Grotesk", Arial, sans-serif'; c.fillText('Trimurti: Brahma creates · Vishnu preserves · Shiva transforms', w / 2, 98, w - 30);
  });
}

/**
 * Lit every day round Brahma's shrine: a row of diyas along its first step with marigolds between them, diyas either side of
 * him, two tall brass lamp stands, a brass plate of offerings (a coconut, bananas, marigolds and a little diya), incense
 * burning, and a rangoli on the floor in front. The shrine's middle is x 0; `hz1` is the hall's back wall, `top` its floor.
 */
function shrineOfferings(g: G, top: number, hz1: number) {
  const GOLD = '#d4a537', BRASS = '#c9a03a', FLAME = '#ffd23a';
  const flame = (p: THREE.Object3D, x: number, y: number, z: number, r = 0.035) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), basePaint(FLAME, { emissive: '#ff9b16' }));
    f.scale.set(0.7, 1.5, 0.7);
    f.position.set(x, y, z);
    p.add(f);
  };
  // diyas along the first step, marigolds between them; and two on the top step either side of Brahma, front and back
  g.add(D.diyaRow(-1.36, hz1 - 1.45, 1.36, hz1 - 1.45, top + 0.22, 9, 0.85));
  for (let i = 0; i < 8; i++) box(g, 0.07, 0.06, 0.07, i % 2 ? '#f2b632' : '#e8742b', -1.19 + i * 0.34, top + 0.25, hz1 - 1.6);
  for (const sx of [-1, 1]) for (const z of [hz1 - 1.08, hz1 - 0.55]) { const dd = D.diya(0.8); dd.position.set(sx * 0.7, top + 0.44, z); g.add(dd); }
  // the tall brass lamp stands (kuthu vilakku) either side, five flames round each one's top
  for (const sx of [-1.9, 1.9]) {
    const z = hz1 - 1.5;
    cyl(g, 0.16, 0.18, 0.04, BRASS, sx, top + 0.02, z, 16);
    cyl(g, 0.08, 0.11, 0.07, BRASS, sx, top + 0.075, z, 14);
    cyl(g, 0.022, 0.028, 0.78, GOLD, sx, top + 0.5, z, 10);
    cyl(g, 0.05, 0.05, 0.05, BRASS, sx, top + 0.5, z, 10);
    cyl(g, 0.13, 0.06, 0.06, BRASS, sx, top + 0.92, z, 16);
    cyl(g, 0, 0.04, 0.12, GOLD, sx, top + 1.01, z, 8);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; flame(g, sx + Math.sin(a) * 0.11, top + 0.99, z + Math.cos(a) * 0.11); }
  }
  // the brass plate of offerings on the floor in front, on the runner
  const pz = hz1 - 2.05, py = top + 0.05;
  cyl(g, 0.24, 0.22, 0.02, BRASS, 0, py + 0.01, pz, 20);
  const coconut = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), basePaint('#6b4423'));
  coconut.scale.set(1, 0.9, 1); coconut.position.set(-0.09, py + 0.08, pz + 0.02); g.add(coconut);
  for (const [i, a] of [-0.3, 0, 0.3].entries()) { const b = box(g, 0.15, 0.03, 0.035, '#f1d04b', 0.09, py + 0.04 + i * 0.012, pz - 0.03 + i * 0.03); b.rotation.y = a; }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; box(g, 0.05, 0.05, 0.05, k % 2 ? '#f2b632' : '#e8742b', Math.sin(a) * 0.18, py + 0.045, pz + Math.cos(a) * 0.18); }
  const little = D.diya(0.55); little.position.set(0.02, py + 0.02, pz + 0.12); g.add(little);
  // incense burning in a little brass holder beside it: three sticks, their tips glowing
  cyl(g, 0.04, 0.05, 0.06, BRASS, -0.42, top + 0.06, pz + 0.05, 10);
  for (const a of [-0.25, 0, 0.25]) {
    const stick = box(g, 0.006, 0.28, 0.006, '#4a2e1c', -0.42 + Math.sin(a) * 0.035, top + 0.22, pz + 0.05);
    stick.rotation.z = a;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.012), basePaint('#ff5a1f', { emissive: '#ff3b0a' }));
    tip.position.set(-0.42 - Math.sin(a) * 0.105, top + 0.355, pz + 0.05);
    g.add(tip);
  }
  // a rangoli on the floor before the shrine
  const r = D.rangoli(0.55);
  r.position.set(0, top + 0.056, hz1 - 2.75);
  g.add(r);
}

export function hinduTemple(lift: number, d = 13.8, diwali = false): THREE.Group {
  const g = new THREE.Group();
  const CREAM = '#f3e6c4', RED = '#c8322a', YELLOW = '#f2b632', ORANGE = '#e8742b', GOLD = '#d4a537';
  const ground = (z: number) => lift * (z + d / 2) / d;      // the slope, rising away from the gate
  const GZ = -d / 2 + 0.3;                                    // the gate's line

  // the low front wall either side of the gate, cream with a red top
  for (const [a, b] of [[-6.5, -2.75], [2.75, 6.5]]) {
    box(g, b - a, 0.95, 0.25, CREAM, (a + b) / 2, 0.47, GZ);
    box(g, b - a, 0.1, 0.32, RED, (a + b) / 2, 1.0, GZ);
  }
  // the two gate pillars: red base, yellow shaft, tiers of red and yellow, a little dome
  for (const sx of [-2.25, 2.25]) {
    box(g, 0.95, 1.0, 0.95, RED, sx, 0.5, GZ);
    box(g, 0.72, 1.7, 0.72, YELLOW, sx, 1.85, GZ);
    box(g, 0.5, 1.1, 0.02, RED, sx, 1.9, GZ - 0.37);
    box(g, 1.0, 0.16, 1.0, RED, sx, 2.78, GZ);
    box(g, 0.8, 0.55, 0.8, YELLOW, sx, 3.13, GZ);
    box(g, 0.92, 0.14, 0.92, RED, sx, 3.47, GZ);
    box(g, 0.6, 0.45, 0.6, YELLOW, sx, 3.76, GZ);
    box(g, 0.72, 0.12, 0.72, RED, sx, 4.04, GZ);
    cyl(g, 0, 0.3, 0.55, YELLOW, sx, 4.38, GZ, 12);
  }
  // the arch over the gate: a yellow board with a curved crest, red edges, the lettering
  const archShape = new THREE.Shape();
  archShape.moveTo(-2.3, 0); archShape.lineTo(2.3, 0); archShape.lineTo(2.3, 0.85);
  archShape.quadraticCurveTo(0, 1.55, -2.3, 0.85); archShape.closePath();
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.22, bevelEnabled: false });
  archGeo.translate(0, 0, -0.11);
  const arch = new THREE.Mesh(archGeo, paint('#f5b335'));
  arch.position.set(0, 3.0, GZ);
  g.add(arch);
  box(g, 4.7, 0.1, 0.26, RED, 0, 2.98, GZ);
  templeArch ??= canvasTexture(512, 96, (c, w, h) => {
    c.fillStyle = '#f5b335'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c0302a'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#c0302a'; c.font = '800 32px "Space Grotesk", Arial, sans-serif'; c.textBaseline = 'middle';
    c.textAlign = 'right'; c.fillText('OM SHAKTHI', w / 2 - 38, h / 2 + 2, w / 2 - 50);
    c.textAlign = 'left'; c.fillText('PARA SHAKTHI', w / 2 + 38, h / 2 + 2, w / 2 - 50);
    c.fillStyle = '#2f6db5'; c.beginPath(); c.arc(w / 2, h / 2, 30, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f6f1e3'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h / 2, 22, 0, Math.PI * 2); c.stroke();
  });
  // fitted between the pillars, so neither end of the lettering is hidden
  const words = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.68), new THREE.MeshStandardMaterial({ map: templeArch, roughness: 0.6 }));
  words.rotation.y = Math.PI;
  words.position.set(0, 3.45, GZ - 0.12);
  g.add(words);
  // (the gate's two leaves are doors: layout.ts, opened with E)

  // tall bamboo poles with a red flag on top, and strings of little flags from the arch
  const flagColours = ['#e8742b', '#c8322a', '#f2b632', '#2f9e44', '#f6f1e3', '#2f6db5'];
  for (const sx of [-5.6, 5.6]) {
    cyl(g, 0.05, 0.07, 8.0, '#c9b07a', sx, 4.0, GZ + 0.8, 8);
    box(g, 0.9, 0.6, 0.02, RED, sx + Math.sign(sx) * 0.48, 7.6, GZ + 0.8);
    const a = new THREE.Vector3(0, 4.45, GZ), b = new THREE.Vector3(sx, 7.4, GZ + 0.8);
    for (let i = 1; i < 12; i++) {
      const p = a.clone().lerp(b, i / 12);
      p.y -= Math.sin((i / 12) * Math.PI) * 0.5;            // the string sags
      box(g, 0.22, 0.28, 0.01, flagColours[i % flagColours.length], p.x, p.y - 0.16, p.z);
    }
  }

  // the path up from the gate to the foot of the temple's steps
  const BZ = 0.35, STEPS = 6, TREAD = 0.28;                 // the raised base's front, its steps
  const pz0 = GZ + 0.4, pz1 = BZ - STEPS * TREAD, rise = ground(pz1) - ground(pz0);
  const path = box(g, 2.4, 0.08, Math.hypot(pz1 - pz0, rise), '#c9c6bf', 0, (ground(pz0) + ground(pz1)) / 2 + 0.03, (pz0 + pz1) / 2);
  path.rotation.x = -Math.atan2(rise, pz1 - pz0);

  // the raised base, its steps, and the temple on it
  const top = ground(d / 2 - 0.3) + 0.45, foot = ground(pz1) - 0.3;
  box(g, 9.2, top - foot, 6.4, '#d9cfb8', 0, (top + foot) / 2, BZ + 3.2);
  box(g, 9.3, 0.12, 6.5, RED, 0, top - 0.06, BZ + 3.2);
  for (let i = 0; i < STEPS; i++) {
    const h = ground(pz1) + ((top - ground(pz1)) * (i + 1)) / STEPS;
    box(g, 2.4, h - foot, TREAD, '#e0d8c6', 0, (h + foot) / 2, BZ - (STEPS - i - 0.5) * TREAD);
  }
  // the hall: cream walls, red and saffron bands, carved doors, a porch on red-and-yellow columns
  const H = 3.2, hz0 = 1.7, hz1 = 6.4;
  // the hall is open now (the kids, Dec 2026): walls round it, its carved doors standing open, a shrine inside
  // (layout.ts walls the hall, puts its floor at the base's top and the steps up to it)
  const hw = 0.2, hd = hz1 - hz0, DOOR = 0.75;
  box(g, 4 - DOOR, H, hw, CREAM, -(4 + DOOR) / 2, top + H / 2, hz0 + hw / 2);
  box(g, 4 - DOOR, H, hw, CREAM, (4 + DOOR) / 2, top + H / 2, hz0 + hw / 2);
  box(g, DOOR * 2, H - 2.3, hw, CREAM, 0, top + 2.3 + (H - 2.3) / 2, hz0 + hw / 2);
  box(g, 8, H, hw, CREAM, 0, top + H / 2, hz1 - hw / 2);
  for (const sx of [-4 + hw / 2, 4 - hw / 2]) box(g, hw, H, hd, CREAM, sx, top + H / 2, (hz0 + hz1) / 2);
  box(g, 7.6, 0.08, hd - 0.4, '#f6efdc', 0, top + H - 0.04, (hz0 + hz1) / 2);         // the ceiling
  // the saffron band round the foot of the walls, outside (a solid block here filled the hall's floor and hid it)
  for (const [a, b] of [[-4.05, -DOOR], [DOOR, 4.05]] as const) box(g, b - a, 0.25, 0.05, ORANGE, (a + b) / 2, top + 0.125, hz0 - 0.025);
  box(g, 8.1, 0.25, 0.05, ORANGE, 0, top + 0.125, hz1 + 0.025);
  for (const sx of [-1, 1]) box(g, 0.05, 0.25, hd + 0.1, ORANGE, sx * 4.025, top + 0.125, (hz0 + hz1) / 2);
  box(g, 8.3, 0.3, hd + 0.3, RED, 0, top + H - 0.15, (hz0 + hz1) / 2);
  box(g, 8.5, 0.35, hd + 0.5, YELLOW, 0, top + H + 0.17, (hz0 + hz1) / 2);
  // the door frame, and the two carved doors swung open against the wall inside
  for (const sx of [-DOOR, DOOR]) box(g, 0.12, 2.3, 0.26, '#7a4a28', sx, top + 1.15, hz0 + 0.1);
  box(g, DOOR * 2 + 0.12, 0.14, 0.26, '#7a4a28', 0, top + 2.32, hz0 + 0.1);
  for (const sx of [-1, 1]) box(g, 0.06, 1.9, 0.7, '#a0662f', sx * (DOOR + 0.05), top + 1.05, hz0 + 0.6);
  // inside: a cream floor with a red border, a red runner to the shrine, the shrine at the back on a stepped platform
  // under a little gold-roofed canopy, oil lamps (diyas) and marigold garlands, a bell by the door
  box(g, 7.5, 0.03, hd - 0.4, '#efe6cf', 0, top + 0.015, (hz0 + hz1) / 2);
  box(g, 1.2, 0.035, hd - 1.6, RED, 0, top + 0.03, (hz0 + hz1) / 2 - 0.4);
  box(g, 3.2, 0.22, 1.5, '#d9cfb8', 0, top + 0.11, hz1 - 0.95);                        // the first step, deep enough for the lamps
  box(g, 2.4, 0.22, 0.8, RED, 0, top + 0.33, hz1 - 0.85);
  for (const sx of [-1.0, 1.0]) box(g, 0.14, 1.7, 0.14, GOLD, sx, top + 0.44 + 0.85, hz1 - 0.75);
  box(g, 2.3, 0.14, 0.8, GOLD, 0, top + 2.2, hz1 - 0.75);
  cyl(g, 0, 0.75, 0.6, ORANGE, 0, top + 2.57, hz1 - 0.75, 4);
  box(g, 1.6, 1.2, 0.06, '#7a1f1a', 0, top + 1.1, hz1 - 0.25);                          // the shrine's red curtain behind
  // Brahma, the creator, seated on his lotus in the shrine; the plaque on the front step; the diyas lit on the floor before him
  brahmaStatue(g, 0, top + 0.44, hz1 - 0.8);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.2), new THREE.MeshStandardMaterial({ map: brahmaPlaque, roughness: 0.6 }));
  plaque.position.set(0, top + 0.11, hz1 - 1.706);
  plaque.rotation.y = Math.PI;
  g.add(plaque);
  shrineOfferings(g, top, hz1);
  for (const sx of [-1.0, 1.0]) for (let k = 0; k < 6; k++) box(g, 0.1, 0.1, 0.1, k % 2 ? YELLOW : ORANGE, sx, top + 0.6 + k * 0.22, hz1 - 0.62);
  for (let k = 0; k < 9; k++) box(g, 0.1, 0.1, 0.1, k % 2 ? YELLOW : ORANGE, -1.0 + k * 0.25, top + 2.08 - Math.sin((k / 8) * Math.PI) * 0.25, hz1 - 0.62);
  cyl(g, 0.01, 0.01, 0.5, '#555', 1.4, top + 2.9, hz0 + 0.9, 6);
  cyl(g, 0.05, 0.12, 0.18, GOLD, 1.4, top + 2.6, hz0 + 0.9, 10);                       // the bell
  for (const sx of [-2.6, 2.6]) windowAt(g, sx, top + 1.6, hz0, 0, 0.9, 1.0);
  box(g, 8.3, 0.22, 1.3, CREAM, 0, top + H - 0.1, hz0 - 0.65);                           // the porch roof
  box(g, 8.4, 0.12, 1.35, RED, 0, top + H + 0.05, hz0 - 0.65);
  for (const sx of [-3.8, -1.3, 1.3, 3.8]) {
    cyl(g, 0.16, 0.16, H - 0.2, YELLOW, sx, top + (H - 0.2) / 2, hz0 - 1.1, 12);
    box(g, 0.42, 0.22, 0.42, RED, sx, top + 0.11, hz0 - 1.1);
    box(g, 0.42, 0.2, 0.42, RED, sx, top + H - 0.3, hz0 - 1.1);
  }
  // the tower over the shrine: tiers of saffron, yellow and red, a dome and the gold kalash
  let y = top + H + 0.35;
  const tiers: [number, number, string][] = [[3.4, 2.8, ORANGE], [2.8, 2.3, YELLOW], [2.2, 1.8, RED], [1.6, 1.3, ORANGE], [1.1, 0.9, YELLOW]];
  for (const [w, dd, c] of tiers) {
    box(g, w, 0.65, dd, c, 0, y + 0.32, 4.6);
    box(g, w + 0.12, 0.08, dd + 0.12, RED, 0, y + 0.66, 4.6);
    y += 0.7;
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), paint(YELLOW));
  dome.scale.y = 1.15;
  dome.position.set(0, y + 0.45, 4.6);
  g.add(dome);
  cyl(g, 0.12, 0.2, 0.3, GOLD, 0, y + 1.15, 4.6, 12);
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), paint(GOLD));
  pot.position.set(0, y + 1.42, 4.6);
  g.add(pot);
  cyl(g, 0, 0.08, 0.35, GOLD, 0, y + 1.72, 4.6, 10);

  if (diwali) {
    // a marigold toran across the gate, under the arch
    const t = D.toran(4.4); t.position.set(0, 2.72, GZ - 0.18); g.add(t);
    // fairy lights along the two front walls, and arching over the gate between the pillars
    g.add(D.lightString(new THREE.Vector3(-6.4, 1.08, GZ - 0.15), new THREE.Vector3(-2.7, 1.08, GZ - 0.15), 6, 0.1));
    g.add(D.lightString(new THREE.Vector3(2.7, 1.08, GZ - 0.15), new THREE.Vector3(6.4, 1.08, GZ - 0.15), 6, 0.1));
    g.add(D.lightString(new THREE.Vector3(-2.25, 3.0, GZ - 0.2), new THREE.Vector3(2.25, 3.0, GZ - 0.2), 10, -0.3));
    // diyas along the front of the raised base, and down both sides of the steps
    g.add(D.diyaRow(-4.2, 0.42, 4.2, 0.42, top + 0.07, 11, 1.1));
    for (let i = 0; i < STEPS; i++) {
      const h = ground(pz1) + ((top - ground(pz1)) * (i + 1)) / STEPS;
      const sz = BZ - (STEPS - i - 0.5) * TREAD;
      for (const sx of [-1.15, 1.15]) { const dd = D.diya(); dd.position.set(sx, h + 0.01, sz); g.add(dd); }
    }
    // lights along the hall's front eave, and a rangoli on the path just inside the gate
    g.add(D.lightString(new THREE.Vector3(-4, top + H + 0.1, hz0 - 0.68), new THREE.Vector3(4, top + H + 0.1, hz0 - 0.68), 12, 0.12));
    const r = D.rangoli(0.95); r.position.set(0, ground(GZ + 1.0) + 0.03, GZ + 1.0); g.add(r);
  }
  return g;
}


export function arena(): THREE.Group {
  const g = new THREE.Group();
  const R = 34, H = 10, DOOR_H = 4.5, gap = ARENA_DOOR / 2 / R;
  const white = paint('#e9e7e1').clone();
  white.side = THREE.DoubleSide;
  // the round wall in four pieces between the doorways, and the wall over each doorway (open since Dec 2026)
  // (a cylinder's angle θ puts a point at x = sin θ, z = cos θ: a doorway at angle a (atan2(dz, dx)) is at θ = π/2 − a)
  for (const a of ARENA_DOORS) {
    const th = Math.PI / 2 - a;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 16, 1, true, th + gap, Math.PI / 2 - gap * 2), white);
    seg.position.y = H / 2;
    g.add(seg);
    const over = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H - DOOR_H, 4, 1, true, th - gap, gap * 2), white);
    over.position.y = DOOR_H + (H - DOOR_H) / 2;
    g.add(over);
  }
  // inside: a concrete floor, the court with its lines, the stands rising in eight tiers with an aisle to each doorway
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R - 0.2, 48), paint('#b9b4aa'));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.02;
  g.add(floor);
  box(g, 28, 0.04, 15, '#c98a4b', 0, 0.04, 0);
  for (const [w, d, x, z] of [[28, 0.08, 0, -7.5], [28, 0.08, 0, 7.5], [0.08, 15, -14, 0], [0.08, 15, 14, 0], [0.08, 15, 0, 0]] as const) box(g, w, 0.05, d, '#f4f2ec', x, 0.065, z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.8, 32), paint('#f4f2ec'));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  g.add(ring);
  const profile: THREE.Vector2[] = [new THREE.Vector2(ARENA_STANDS - 0.3, 0)];
  for (let k = 0; k < 8; k++) { const r = ARENA_STANDS - 0.3 + k * 1.6, y = 0.6 + k * 0.55; profile.push(new THREE.Vector2(r, y), new THREE.Vector2(r + 1.6, y)); }
  profile.push(new THREE.Vector2(R - 0.4, 0.6 + 7 * 0.55), new THREE.Vector2(R - 0.4, 0));
  const aisle = ARENA_AISLE / 2 / (ARENA_STANDS + 6);
  const seats = paint('#13938a').clone();
  seats.side = THREE.DoubleSide;
  for (const a of ARENA_DOORS) {
    const th = Math.PI / 2 - a;
    // LatheGeometry's angle φ puts a point at x = sin φ, z = cos φ too
    const stand = new THREE.Mesh(new THREE.LatheGeometry(profile, 24, th + aisle, Math.PI / 2 - aisle * 2), seats);
    g.add(stand);
  }
  // lights round the top of the wall, inside
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; box(g, 1.4, 0.3, 0.6, '#fff6d6', Math.sin(a) * (R - 1), H - 0.6, Math.cos(a) * (R - 1)); }
  const domeMat = paint('#2fb3a6').clone();
  domeMat.side = THREE.DoubleSide;     // seen from inside too
  const dome = new THREE.Mesh(new THREE.SphereGeometry(36, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.28), domeMat);
  dome.scale.set(1, 0.55, 1);
  dome.position.y = 10 - 36 * 0.55 * Math.cos(Math.PI * 0.28);
  g.add(dome);
  return g;
}

/** A stadium floodlight tower. */
export function floodlight(): THREE.Group {
  const g = new THREE.Group();
  cyl(g, 0.5, 0.9, 38, '#9ba3a9', 0, 19, 0, 8);
  box(g, 7, 3.5, 0.6, '#5a6066', 0, 38.5, 0);
  box(g, 6.4, 2.9, 0.1, '#fdf8e1', 0, 38.5, -0.35);
  return g;
}

/** A tall apartment block: white, brown balcony bands. */
export function tower(floors = 6): THREE.Group {
  return flats({ floors, w: 16, d: 12, wall: '#f4f3ef', trim: '#5b3a2a', roof: '#c9cdd0' });
}
