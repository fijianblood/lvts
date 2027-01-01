// The 3D Suva: made from the OpenStreetMap tiles around the car, a kilometre
// square at a time. Roads are ribbons with markings, buildings are extruded from
// their outlines (solid, so you can't drive through a shop), the sea is the real
// coastline, and every named road has a green street sign beside it, so the
// names you see are the ones on openstreetmap.org.
//
// OpenStreetMap has no heights for the ground, so the land is flat.
import * as THREE from 'three';
import type { SuvaData, LoadedTile } from './data.ts';
import { Collider } from './collider.ts';
import type { Building, Ring, Road } from './format.ts';
import { BUILDING_KINDS, TRACK, SERVICE, TUNNEL, POI_EMOJI, POI_LABEL, AREA_KINDS } from './format.ts';
import { ringArea, ringArea2, lineLength, ringsOverlap } from './geo.ts';
import { stayLabel } from './search.ts';
import { brickify } from '../house/bricks.ts';
import { WALLS, ROOFS, SEA, LAND, AREA_COLOR, WATERWAY, hash, roadTexture, streetSign, nameTag, LABEL_STYLE, type RoadStyle } from './look.ts';

/** Tiles this close to the car are loaded, and ones this far are let go (m). */
const LOAD_R = 1150, DROP_R = 1900;
/** Street signs show this close; a stay's beacon, much further. */
const SIGN_R = 230, BEACON_R = 1500, LABEL_R = 120;

const color = (hex: string) => new THREE.Color(hex);
const WALL_C = WALLS.map(color), ROOF_C = ROOFS.map(color);
const pick = <T,>(list: T[], r: number) => list[Math.floor(r * list.length) % list.length];

// ── flat shapes ────────────────────────────────────────────────────────────
function triangulate(ring: Ring): number[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < ring.length; i += 2) pts.push(new THREE.Vector2(ring[i], ring[i + 1]));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  return tris.flat();
}

/** A flat polygon at height y, as triangles facing up, appended to the arrays. */
function flatPolygon(ring: Ring, y: number, c: THREE.Color, pos: number[], col: number[]) {
  const tris = triangulate(ring);
  for (let k = 0; k < tris.length; k += 3) {
    for (const v of [tris[k], tris[k + 1], tris[k + 2]]) pos.push(ring[v * 2], y, ring[v * 2 + 1]);
    for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
  }
}

function geometry(pos: number[], extra: { col?: number[]; nor?: number[]; uv?: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (extra.nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(extra.nor, 3));
  if (extra.col) g.setAttribute('color', new THREE.Float32BufferAttribute(extra.col, 3));
  if (extra.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(extra.uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** A road as a ribbon of width `w` along the line, mitred at the bends; u across (0..1), v along (one unit is 8 m). */
function ribbon(p: Ring, w: number, pos: number[], uv: number[]) {
  const n = p.length / 2;
  if (n < 2) return;
  const half = w / 2;
  // unit direction of each segment
  const dx: number[] = [], dz: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const x = p[i * 2 + 2] - p[i * 2], z = p[i * 2 + 3] - p[i * 2 + 1], l = Math.hypot(x, z) || 1;
    dx.push(x / l); dz.push(z / l);
  }
  const L: number[] = [], R: number[] = [], V: number[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 2, i);
    // normals of the segment before and after this point
    let nx = -(dz[a] + dz[b]), nz = dx[a] + dx[b];
    const nl = Math.hypot(nx, nz);
    if (nl < 1e-6) { nx = -dz[b]; nz = dx[b]; } else { nx /= nl; nz /= nl; }
    const cos = Math.max(0.5, nx * -dz[b] + nz * dx[b]);
    const m = half / cos;
    L.push(p[i * 2] + nx * m, p[i * 2 + 1] + nz * m);
    R.push(p[i * 2] - nx * m, p[i * 2 + 1] - nz * m);
    if (i > 0) s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    V.push(s / 8);
  }
  for (let i = 0; i < n - 1; i++) {
    const q: [number, number, number][] = [[L[i * 2], L[i * 2 + 1], V[i]], [R[i * 2], R[i * 2 + 1], V[i]], [L[i * 2 + 2], L[i * 2 + 3], V[i + 1]], [R[i * 2 + 2], R[i * 2 + 3], V[i + 1]]];
    const u = [0, 1, 0, 1];
    for (const k of [0, 1, 2, 1, 3, 2]) { pos.push(q[k][0], 0, q[k][1]); uv.push(u[k], q[k][2]); }
  }
}

/**
 * Flat things as geometry that takes the sun: every triangle turned to face up (they come wound either way), normals straight
 * up, and the ground's texture laid by position (4 m a tile, as in Raiwai) unless it has its own.
 */
function litFlat(pos: number[], extra: { col?: number[]; uv?: number[] }): THREE.BufferGeometry {
  const uv = extra.uv ?? pos.flatMap((_, i) => (i % 3 === 0 ? [pos[i] / 4, -pos[i + 2] / 4] : []));
  const swap = (a: number[], i: number, j: number, n: number) => { for (let k = 0; k < n; k++) { const t = a[i * n + k]; a[i * n + k] = a[j * n + k]; a[j * n + k] = t; } };
  const nor: number[] = [];
  for (let v = 0; v < pos.length / 3; v += 3) {
    const [ax, az, bx, bz, cx, cz] = [pos[v * 3], pos[v * 3 + 2], pos[v * 3 + 3], pos[v * 3 + 5], pos[v * 3 + 6], pos[v * 3 + 8]];
    if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) { swap(pos, v + 1, v + 2, 3); swap(uv, v + 1, v + 2, 2); if (extra.col) swap(extra.col, v + 1, v + 2, 3); }
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return geometry(pos, { col: extra.col, uv, nor });
}

// ── buildings ──────────────────────────────────────────────────────────────
const K = (name: (typeof BUILDING_KINDS)[number]) => BUILDING_KINDS.indexOf(name);

/** How tall a building is when OpenStreetMap doesn't say (m): by what it is, and a steady random so it looks the same every visit. */
export function defaultHeight(b: Pick<Building, 'id' | 'k' | 'h'>, area: number): number {
  if (b.h > 0) return Math.min(b.h, 150);
  const r = hash(b.id);
  switch (b.k) {
    case K('house'): return (r < 0.62 ? 3.2 : 6.0) + (r % 0.1) * 6;
    case K('apartments'): return 9 + r * 10;
    case K('commercial'): return 4.5 + r * 4;
    case K('industrial'): return 6 + r * 3;
    case K('civic'): return 5 + r * 4;
    case K('worship'): return 6 + r * 3;
    case K('shed'): return 2.4 + r * 0.6;
    default: return area < 90 ? 3.2 + r * 0.8 : 5 + r * 3;
  }
}

const WIN_HOME = color('#2b3a48'), WIN_SHOP = color('#7fa6bf'), DOOR_C = color('#6b4226');

function buildingColors(b: Building): { wall: THREE.Color; roof: THREE.Color } {
  const r1 = hash(b.id * 7 + 1), r2 = hash(b.id * 13 + 5);
  if (b.k === K('worship')) return { wall: color('#f7f4ee'), roof: color('#d9d4c8') };
  if (b.k === K('industrial')) return { wall: pick([color('#d6d4ce'), color('#c3c8cb'), color('#b4babd')], r1), roof: pick([color('#3f73bf'), color('#aab0b4'), color('#3c7f5d')], r2) };
  if (b.k === K('apartments') || b.k === K('commercial') || b.k === K('civic')) return { wall: pick([color('#f4f2ec'), color('#e9e9e4'), color('#efe7d3'), color('#cfe3f3')], r1), roof: pick(ROOF_C, r2) };
  return { wall: pick(WALL_C, r1), roof: pick(ROOF_C, r2) };
}

/** All of a tile's buildings as one mesh: walls and flat roofs, coloured per building. Fills the collider as it goes. */
function buildingsMesh(tile: LoadedTile, key: string, collider: Collider, exclude: Ring[], keep?: (b: Building) => boolean, bricks = false): THREE.Mesh | null {
  const pos: number[] = [], nor: number[] = [], col: number[] = [];
  /** Vertices that are windows and doors (not built from bricks): [from, to). */
  const smooth: [number, number][] = [];
  for (const b of tile.buildings) {
    const ring = b.p, n = ring.length / 2;
    if (n < 3 || (keep && !keep(b))) continue;
    if (exclude.some((e) => ringsOverlap(ring, e))) continue;
    const a2 = ringArea2(ring), area = Math.abs(a2) / 2;
    const h = defaultHeight(b, area);
    const { wall, roof } = buildingColors(b);
    const sign = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = ring[i * 2], z1 = ring[i * 2 + 1], x2 = ring[j * 2], z2 = ring[j * 2 + 1];
      const ex = x2 - x1, ez = z2 - z1, len = Math.hypot(ex, ez);
      if (len < 0.05) continue;
      const nx = (sign * ez) / len, nz = (-sign * ex) / len;   // outward
      // a (bottom, here) b (bottom, next) c (top, next) d (top, here); wind them so the front faces out
      const A = [x1, 0, z1], B = [x2, 0, z2], C = [x2, h, z2], D = [x1, h, z1];
      const order = sign > 0 ? [A, C, B, A, D, C] : [A, B, C, A, C, D];
      for (const v of order) { pos.push(v[0], v[1], v[2]); nor.push(nx, 0, nz); col.push(wall.r, wall.g, wall.b); }
    }
    // houses (the kids, Dec 2026: "more looking like houses"): a hipped iron roof up to a peak, windows, a door
    const homely = area < 400 && h < 6.5 && b.k !== K('industrial') && b.k !== K('apartments') && b.k !== K('commercial') && b.k !== K('civic') && b.k !== K('worship') && b.k !== K('shed');
    const glass = b.k === K('commercial') || b.k === K('apartments') || b.k === K('civic') ? WIN_SHOP : WIN_HOME;
    let longest = -1, longLen = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, len = Math.hypot(ring[j * 2] - ring[i * 2], ring[j * 2 + 1] - ring[i * 2 + 1]);
      if (len > longLen) { longLen = len; longest = i; }
    }
    const glassFrom = pos.length / 3;
    if (b.k !== K('shed') && b.k !== K('industrial')) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = ring[i * 2], z1 = ring[i * 2 + 1], ex = ring[j * 2] - x1, ez = ring[j * 2 + 1] - z1, len = Math.hypot(ex, ez);
      if (len < 2.4) continue;
      const ux = ex / len, uz = ez / len, nx = sign * uz, nz = -sign * ux, off = 0.04;
      const quad = (t0: number, t1: number, y0: number, y1: number, c: THREE.Color) => {
        const A = [x1 + ux * t0 + nx * off, y0, z1 + uz * t0 + nz * off], B = [x1 + ux * t1 + nx * off, y0, z1 + uz * t1 + nz * off];
        const C = [B[0], y1, B[2]], D = [A[0], y1, A[2]];
        for (const v of sign > 0 ? [A, C, B, A, D, C] : [A, B, C, A, C, D]) { pos.push(v[0], v[1], v[2]); nor.push(nx, 0, nz); col.push(c.r, c.g, c.b); }
      };
      const door = homely && i === longest ? len / 2 : -9;
      if (door > 0) quad(door - 0.45, door + 0.45, 0.02, 2.05, DOOR_C);
      const count = Math.floor((len - 0.8) / 2.6), floors = Math.max(1, Math.floor(h / 3));
      for (let f = 0; f < floors; f++) for (let w = 0; w < count; w++) {
        const t = 0.4 + (len - 0.8) * ((w + 0.5) / count);
        if (Math.abs(t - door) < 1.1) continue;
        const y0 = f * 3 + 0.95, y1 = Math.min(f * 3 + 2.0, h - 0.35);
        if (y1 - y0 > 0.4) quad(t - 0.5, t + 0.5, y0, y1, glass);
      }
    }
    smooth.push([glassFrom, pos.length / 3]);
    if (homely && n <= 12) {
      let cx = 0, cz = 0;
      for (let i = 0; i < n; i++) { cx += ring[i * 2]; cz += ring[i * 2 + 1]; }
      cx /= n; cz /= n;
      const top = h + Math.min(2.4, Math.max(1.0, Math.sqrt(area) * 0.22));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const P = [ring[i * 2], h, ring[i * 2 + 1]], Q = [ring[j * 2], h, ring[j * 2 + 1]], R = [cx, top, cz];
        const tri = sign > 0 ? [P, R, Q] : [P, Q, R];
        const e1 = [tri[1][0] - tri[0][0], tri[1][1] - tri[0][1], tri[1][2] - tri[0][2]], e2 = [tri[2][0] - tri[0][0], tri[2][1] - tri[0][1], tri[2][2] - tri[0][2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; tri.reverse(); }
        const l = Math.hypot(nx, ny, nz) || 1;
        for (const v of tri) { pos.push(v[0], v[1], v[2]); nor.push(nx / l, ny / l, nz / l); col.push(roof.r, roof.g, roof.b); }
      }
      collider.add(key, ring);
      continue;
    }
    const tris = triangulate(ring);
    for (let k = 0; k < tris.length; k += 3) {
      let [a, b2, c] = [tris[k], tris[k + 1], tris[k + 2]];
      const cy = (ring[b2 * 2 + 1] - ring[a * 2 + 1]) * (ring[c * 2] - ring[a * 2]) - (ring[b2 * 2] - ring[a * 2]) * (ring[c * 2 + 1] - ring[a * 2 + 1]);
      if (cy < 0) [b2, c] = [c, b2];
      for (const v of [a, b2, c]) { pos.push(ring[v * 2], h, ring[v * 2 + 1]); nor.push(0, 1, 0); col.push(roof.r, roof.g, roof.b); }
    }
    collider.add(key, ring);
  }
  if (!pos.length) return null;
  const g = geometry(pos, { nor, col });
  let mat: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (bricks) {
    // the same brick look as Raiwai's houses (bricks.ts)
    const w = new Float32Array(pos.length / 3).fill(1);
    for (const [a, b] of smooth) w.fill(0, a, b);
    g.setAttribute('brickw', new THREE.BufferAttribute(w, 1));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
    brickify(m);
    mat = m;
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = true;
  return mesh;
}

// ── a tile ─────────────────────────────────────────────────────────────────
const ROAD_STYLE = (c: number): RoadStyle => (c <= 4 ? 'main' : c <= SERVICE ? 'minor' : c === TRACK ? 'track' : 'path');
const flat = (m: THREE.Material, order: number) => { m.depthTest = false; m.depthWrite = false; m.side = THREE.DoubleSide; return order; };

export interface Sign { x: number; z: number; name: string; sprite: THREE.Sprite }
export interface Beacon { x: number; z: number; group: THREE.Group; /** the tall beam of light (so it can be hidden when you're close) */ beam: THREE.Object3D }

interface TileObj { group: THREE.Group; key: string; signs: Sign[]; beacons: Beacon[]; geos: THREE.BufferGeometry[] }

/** Makes water ripple and mirror the sky, and roads shine after rain (house/sky.ts). */
export interface Shine { water: (m: THREE.Material) => void; road: (m: THREE.Material) => void }

export class SuvaWorld {
  readonly root = new THREE.Group();
  readonly collider = new Collider();
  private built = new Map<string, TileObj>();
  private loading = new Set<string>();
  private signMats = new Map<string, THREE.SpriteMaterial>();
  private roadMats = new Map<RoadStyle, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial>();
  private poleGeo = new THREE.BoxGeometry(0.14, 3.6, 0.14);
  private poleMat = new THREE.MeshLambertMaterial({ color: '#6b7078' });
  private beamGeo = new THREE.CylinderGeometry(0.7, 0.7, 90, 12, 1, true);
  private sea!: THREE.Mesh;
  private labelPool: THREE.Sprite[] = [];
  private lastLabels = -1;
  private disposed = false;
  /** Areas where the real buildings are left out (the car wash lot stands where they'd be). Set before the tiles load. */
  readonly exclude: Ring[] = [];
  /** Which of the map's buildings are drawn (and solid); all of them if not set. Set before the tiles load. */
  keep?: (b: Building) => boolean;
  /** Spots where nothing standing is put: no street sign, post, beacon or name tag (the hand-built Raiwai is there instead). Map metres. Set before the tiles load. */
  mask?: (x: number, z: number) => boolean;
  /** Called when a tile is built or let go (the map and the HUD redraw). */
  onTiles?: () => void;

  readonly data: SuvaData;
  /** Tiles this close to you are loaded, and ones this far are let go (m). */
  private loadR: number;
  private dropR: number;
  /** Raiwai's lawn: the ground is this instead of a plain colour, everything flat takes the light of the time of day, and the buildings are brick. */
  private lawn?: THREE.Texture;
  private shine?: Shine;

  constructor(data: SuvaData, opts: { loadR?: number; dropR?: number; lawn?: THREE.Texture; shine?: Shine } = {}) {
    this.data = data;
    this.lawn = opts.lawn;
    this.shine = opts.shine;
    this.loadR = opts.loadR ?? LOAD_R;
    this.dropR = opts.dropR ?? DROP_R;
    this.buildStatic();
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      s.visible = false;
      s.renderOrder = 5;
      this.labelPool.push(s);
      this.root.add(s);
    }
  }

  private buildStatic() {
    const { index, base } = this.data;
    // The sea is drawn first and never tested against depth: a huge plane at a low camera angle loses depth precision
    // and would show through the land. It follows the car, so it's always under the view.
    const seaMat = new THREE.MeshBasicMaterial({ color: SEA });
    this.shine?.water(seaMat);
    seaMat.depthTest = false; seaMat.depthWrite = false;
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), seaMat);
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set((index.bounds.x0 + index.bounds.x1) / 2, -0.6, (index.bounds.z0 + index.bounds.z1) / 2);
    this.sea.renderOrder = -10;
    this.sea.frustumCulled = false;
    this.root.add(this.sea);
    const pos: number[] = [], col: number[] = [];
    const c = color(LAND);
    for (const ring of base.land) if (ring.length >= 6) flatPolygon(ring, 0, c, pos, col);
    // like the sea and the roads: drawn first and never tested against depth, so whatever stands in front (the car, the
    // buildings, and Raiwai's own ground when this world is the surroundings of the hand-built Raiwai) simply covers it
    const landMat = this.lawn ? new THREE.MeshStandardMaterial({ map: this.lawn, roughness: 0.78 }) : new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    landMat.depthTest = false; landMat.depthWrite = false;
    const land = new THREE.Mesh(this.lawn ? litFlat(pos, {}) : geometry(pos, { col }), landMat);
    land.renderOrder = -9;
    land.frustumCulled = false;
    this.root.add(land);
    // the big water and parks, so they show even where tiles aren't loaded
    const pw: number[] = [], cw: number[] = [];
    for (const r of base.water) if (r.length >= 6) flatPolygon(r, 0, color(AREA_COLOR[AREA_KINDS.indexOf('water')]), pw, cw);
    for (const r of base.parks) if (r.length >= 6) flatPolygon(r, 0, color(AREA_COLOR[AREA_KINDS.indexOf('park')]), pw, cw);
    if (pw.length) {
      const m = this.flatMat({ vertexColors: true });
      const mesh = new THREE.Mesh(this.flatGeo(pw, { col: cw }), m);
      mesh.renderOrder = flat(m, -8.5);
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  /** A material for something flat: lit by the time of day when this is Raiwai's surroundings, plain otherwise. */
  private flatMat(p: THREE.MeshBasicMaterialParameters & THREE.MeshLambertMaterialParameters) { return this.lawn ? new THREE.MeshLambertMaterial(p) : new THREE.MeshBasicMaterial(p); }
  private flatGeo(pos: number[], extra: { col?: number[]; uv?: number[] }) { return this.lawn ? litFlat(pos, extra) : geometry(pos, extra); }

  private roadMat(style: RoadStyle): THREE.MeshBasicMaterial | THREE.MeshLambertMaterial {
    let m = this.roadMats.get(style);
    if (!m) {
      m = this.flatMat({ map: roadTexture(style) });
      m.depthTest = false; m.depthWrite = false;
      if (!this.lawn) m.side = THREE.DoubleSide;
      if (style === 'main' || style === 'minor') this.shine?.road(m);
      this.roadMats.set(style, m);
    }
    return m;
  }

  private signMat(name: string): { mat: THREE.SpriteMaterial; aspect: number } {
    const { tex, aspect } = streetSign(name);
    let mat = this.signMats.get(name);
    if (!mat) { mat = new THREE.SpriteMaterial({ map: tex }); this.signMats.set(name, mat); }
    return { mat, aspect };
  }

  // ── tiles in and out ─────────────────────────────────────────────────────
  /** Load the tiles near (x, z), let go of the far ones. Call it every so often as the car moves. */
  stream(x: number, z: number) {
    const want = new Set(this.data.tilesNear(x, z, this.loadR).map(([i, j]) => `${i}_${j}`));
    for (const key of want) {
      if (this.built.has(key) || this.loading.has(key)) continue;
      const [i, j] = key.split('_').map(Number);
      this.loading.add(key);
      this.data.tile(i, j).then((t) => {
        this.loading.delete(key);
        if (!this.disposed && t && !this.built.has(key)) { this.add(t); this.onTiles?.(); }
      }).catch(() => { this.loading.delete(key); });
    }
    for (const [key, obj] of [...this.built]) {
      const [i, j] = key.split('_').map(Number);
      const [cx, cz] = this.data.tileCorner(i, j), t = this.data.index.tile;
      const dx = Math.max(cx - x, 0, x - (cx + t)), dz = Math.max(cz - z, 0, z - (cz + t));
      if (Math.hypot(dx, dz) > this.dropR) this.drop(key, obj);
    }
  }

  /** Are the tiles within `r` metres of (x, z) all built? (The car waits at the start until they are.) */
  isReady(x: number, z: number, r = 350): boolean {
    return this.data.tilesNear(x, z, r).every(([i, j]) => this.built.has(`${i}_${j}`));
  }

  private add(tile: LoadedTile) {
    const key = `${tile.i}_${tile.j}`;
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const keep = <T extends THREE.Mesh>(m: T): T => { geos.push(m.geometry); group.add(m); return m; };

    // areas: parks, water, car parks... biggest first so the small ones show on top
    if (tile.areas.length) {
      const pos: number[] = [], col: number[] = [];
      for (const a of [...tile.areas].sort((p, q) => ringArea(q.p) - ringArea(p.p))) if (a.p.length >= 6) flatPolygon(a.p, 0, color(AREA_COLOR[a.k] ?? '#dddddd'), pos, col);
      if (pos.length) { const m = this.flatMat({ vertexColors: true }); const mesh = keep(new THREE.Mesh(this.flatGeo(pos, { col }), m)); mesh.renderOrder = flat(m, -8); }
    }
    // rivers and drains
    if (tile.waterways.length) {
      const pos: number[] = [], uv: number[] = [];
      for (const w of tile.waterways) ribbon(w.p, w.w, pos, uv);
      if (pos.length) { const m = this.flatMat({ color: WATERWAY }); const mesh = keep(new THREE.Mesh(this.flatGeo(pos, {}), m)); mesh.renderOrder = flat(m, -7); }
    }
    // roads, one mesh for each look; the smallest first so the main roads lie on top
    const byStyle = new Map<RoadStyle, { pos: number[]; uv: number[] }>();
    const sortedRoads = [...tile.roads].filter((r) => !(r.f & TUNNEL)).sort((a, b) => b.c - a.c);
    for (const r of sortedRoads) {
      const s = ROAD_STYLE(r.c);
      let g = byStyle.get(s);
      if (!g) byStyle.set(s, g = { pos: [], uv: [] });
      ribbon(r.p, r.w, g.pos, g.uv);
    }
    let order = -6;
    for (const style of ['path', 'track', 'minor', 'main'] as RoadStyle[]) {
      const g = byStyle.get(style);
      if (!g || !g.pos.length) continue;
      const mesh = keep(new THREE.Mesh(this.flatGeo(g.pos, { uv: g.uv }), this.roadMat(style)));
      mesh.renderOrder = order++ * 0.1 - 5;
    }
    // buildings
    const bm = buildingsMesh(tile, key, this.collider, this.exclude, this.keep, !!this.lawn);
    if (bm) keep(bm);

    // street signs: a green sign on a post by each named road, once per road
    const signs: Sign[] = [];
    const posts: THREE.Matrix4[] = [];
    const seen = new Set<number>();
    for (const r of tile.roads) {
      if (!r.n || r.c > SERVICE || seen.has(r.id) || r.f & TUNNEL) continue;
      const len = lineLength(r.p);
      if (len < (r.c >= 5 ? 40 : 60)) continue;
      seen.add(r.id);
      const sp = signSpot(r, len);
      if (this.mask?.(sp.x, sp.z)) continue;
      const { mat, aspect } = this.signMat(r.n);
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(aspect * 1.25, 1.25, 1);
      sprite.position.set(sp.x, 4.5, sp.z);
      sprite.visible = false;
      group.add(sprite);
      posts.push(new THREE.Matrix4().makeTranslation(sp.x, 1.8, sp.z));
      signs.push({ x: sp.x, z: sp.z, name: r.n, sprite });
    }
    if (posts.length) {
      const inst = new THREE.InstancedMesh(this.poleGeo, this.poleMat, posts.length);
      posts.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.frustumCulled = false;
      group.add(inst);
    }

    // places to stay: a blue beam and a name tag you can see from far away
    const beacons: Beacon[] = [];
    for (const p of tile.pois) {
      if (p.k !== 'stay' || this.mask?.(p.x, p.z)) continue;
      beacons.push(this.beacon(group, p.x, p.z, p.n, POI_EMOJI.stay, 'stay', `${p.s ? `${'★'.repeat(p.s)} ` : ''}${stayLabel(p.t)}`, '#3b82f6'));
    }

    this.root.add(group);
    this.built.set(key, { group, key, signs, beacons, geos });
  }

  /** A tall beam of light and a name tag over a spot (a place to stay, a photo spot). */
  beacon(parent: THREE.Object3D, x: number, z: number, name: string, emoji: string, kind: 'stay' | 'spot' | 'home', sub: string, beam: string): Beacon {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: beam, transparent: true, opacity: 0.32, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    m.position.y = 45;
    g.add(m);
    const { tex, aspect } = nameTag(name, emoji, LABEL_STYLE[kind], sub);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(aspect * 4.2, 4.2, 1);
    s.position.y = 16;
    s.renderOrder = 6;
    g.add(s);
    parent.add(g);
    return { x, z, group: g, beam: m };
  }

  private drop(key: string, obj: TileObj) {
    this.root.remove(obj.group);
    for (const g of obj.geos) g.dispose();
    obj.group.traverse((o) => { if (o instanceof THREE.Sprite && !this.signMats.has((o.material as THREE.SpriteMaterial).userData.sign)) (o.material as THREE.SpriteMaterial).dispose(); });
    this.collider.removeTile(key);
    this.built.delete(key);
    this.onTiles?.();
  }

  /** Per frame (or so): street signs show near the car, the nearest named places get a small name tag. */
  tick(x: number, z: number, time: number) {
    this.sea.position.x = x; this.sea.position.z = z;
    for (const obj of this.built.values()) {
      for (const s of obj.signs) s.sprite.visible = Math.hypot(s.x - x, s.z - z) < SIGN_R;
      for (const b of obj.beacons) b.group.visible = Math.hypot(b.x - x, b.z - z) < BEACON_R;
    }
    if (time - this.lastLabels < 0.5) return;
    this.lastLabels = time;
    const near = this.data.poisNear(x, z, LABEL_R, undefined, this.labelPool.length + 6).filter((p) => p.k !== 'stay' && !this.mask?.(p.x, p.z)).slice(0, this.labelPool.length);
    this.labelPool.forEach((s, i) => {
      const p = near[i];
      if (!p) { s.visible = false; return; }
      const { tex, aspect } = nameTag(p.n, POI_EMOJI[p.k], LABEL_STYLE.poi, POI_LABEL[p.k]);
      const mat = s.material as THREE.SpriteMaterial;
      if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
      s.scale.set(aspect * 1.7, 1.7, 1);
      s.position.set(p.x, 7, p.z);
      s.visible = true;
    });
  }

  get tilesBuilt(): number { return this.built.size; }

  dispose() {
    this.disposed = true;
    for (const [key, obj] of [...this.built]) this.drop(key, obj);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
    for (const m of this.signMats.values()) m.dispose();
    for (const m of this.roadMats.values()) m.dispose();
    this.poleGeo.dispose(); this.poleMat.dispose(); this.beamGeo.dispose();
  }
}

/** Where to put a street's sign: beside the road, halfway along it, on alternate sides. */
export function signSpot(r: Road, len = lineLength(r.p)): { x: number; z: number } {
  let walk = len / 2;
  const p = r.p;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const sl = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
    if (walk <= sl || i + 4 >= p.length) {
      const t = sl > 0 ? Math.min(1, walk / sl) : 0;
      const x = p[i] + (p[i + 2] - p[i]) * t, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t;
      const nx = -(p[i + 3] - p[i + 1]) / (sl || 1), nz = (p[i + 2] - p[i]) / (sl || 1);
      const side = (r.id & 1 ? 1 : -1) * (r.w / 2 + 1.6);
      return { x: x + nx * side, z: z + nz * side };
    }
    walk -= sl;
  }
  return { x: p[0], z: p[1] };
}
