// A box with softly rounded edges, for the thousands of bricks, bits of furniture and body parts. three.js's own
// RoundedBoxGeometry makes each one from 300 triangles; this one has 44: flat sides joined by thin sloping strips, whose light
// runs smoothly from one side to the next, so at these sizes it looks just as round. Faster to build and to draw.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Corner = [sx: number, sy: number, sz: number, axis: 0 | 1 | 2];
/** Every triangle's corners: which corner of the box, and which side's edge of the rounding it sits on. */
const PLAN: Corner[] = (() => {
  const out: Corner[] = [];
  const at = (c: Corner) => { const s = [c[0], c[1], c[2]]; return s.map((v, k) => v * (k === c[3] ? 1 : 0.8)); };
  const tri = (a: Corner, b: Corner, c: Corner) => {
    const [p, q, r] = [at(a), at(b), at(c)], u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    // facing out
    if (n[0] * (p[0] + q[0] + r[0]) + n[1] * (p[1] + q[1] + r[1]) + n[2] * (p[2] + q[2] + r[2]) > 0) out.push(a, b, c); else out.push(a, c, b);
  };
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner) => { tri(a, b, c); tri(a, c, d); };
  const mk = (s: number[], axis: 0 | 1 | 2): Corner => [s[0], s[1], s[2], axis];
  for (const a of [0, 1, 2] as const) {
    const b = ((a + 1) % 3) as 0 | 1 | 2, c = ((a + 2) % 3) as 0 | 1 | 2;
    const pt = (sa: number, sb: number, sc: number) => { const s = [0, 0, 0]; s[a] = sa; s[b] = sb; s[c] = sc; return s; };
    for (const s of [-1, 1]) quad(mk(pt(s, -1, -1), a), mk(pt(s, 1, -1), a), mk(pt(s, 1, 1), a), mk(pt(s, -1, 1), a));          // a side
    for (const sb of [-1, 1]) for (const sc of [-1, 1]) quad(mk(pt(-1, sb, sc), b), mk(pt(1, sb, sc), b), mk(pt(1, sb, sc), c), mk(pt(-1, sb, sc), c));   // an edge along a
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri([x, y, z, 0], [x, y, z, 1], [x, y, z, 2]);      // a corner
  return out;
})();

/** The biggest rounding (m) that still looks round this way; past it, three.js's own is used. */
const SOFT_MAX = 0.05;

/** A rounded box: the light one, or three.js's own where the rounding is big enough to see its steps. */
export function roundBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  return r <= SOFT_MAX ? softBox(w, h, d, r) : new RoundedBoxGeometry(w, h, d, 2, r);
}

export function softBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const n = PLAN.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const half = [w / 2, h / 2, d / 2], e = Math.min(r, half[0], half[1], half[2]);
  for (let i = 0; i < n; i++) {
    const c = PLAN[i], axis = c[3];
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = (c[k] as number) * (k === axis ? half[k] : half[k] - e);
    nor[i * 3 + axis] = c[axis] as number;
    uv[i * 2] = ((c[axis === 0 ? 2 : 0] as number) + 1) / 2;
    uv[i * 2 + 1] = ((c[axis === 1 ? 2 : 1] as number) + 1) / 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
