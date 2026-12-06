// The 3D chess board, built in code with three.js (no model files to download):
// a cream and pale-blue board in a grey frame with black dots, and turned
// ivory and black pieces with gold rims. The page behind it (the stars) shows
// through. Nothing is drawn unless something changed or a piece is moving.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Board, Move } from '../../lib/chess';

export interface View {
  b: Board;
  flipped: boolean;
  sel: [number, number] | null;
  /** Squares the selected piece can go to, and whether there's a piece to take there. */
  targets: { r: number; c: number; take: boolean }[];
  last: Move | null;
  check: [number, number] | null;
}

const LIGHT = '#ead396';
const DARK = '#cfd9e6';
const FRAME = '#64676d';
const GOLD = '#d9a520';

const sq = (r: number, c: number) => new THREE.Vector3(c - 3.5, 0, r - 3.5);

// ------------------------------------------------------------------ pieces

type Pt = [number, number];
const BASE: Pt[] = [[0, 0], [0.34, 0], [0.35, 0.035], [0.33, 0.06], [0.29, 0.075], [0.27, 0.1]];

function lathe(points: Pt[]) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 40);
}
function at(g: THREE.BufferGeometry, x: number, y: number, z: number) { g.translate(x, y, z); return g; }
const sphere = (r: number, y: number, sx = 1, sy = 1) => { const g = new THREE.SphereGeometry(r, 28, 20); g.scale(sx, sy, sx); return at(g, 0, y, 0); };
const ring = (r: number, y: number, t = 0.018) => { const g = new THREE.TorusGeometry(r, t, 10, 40); g.rotateX(Math.PI / 2); return at(g, 0, y, 0); };
const block = (w: number, h: number, d: number, x: number, y: number, z: number) => at(new THREE.BoxGeometry(w, h, d), x, y, z);

/** The body of each piece (its colour) and its gold trim. */
function pieceGeometry(t: string): { body: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [ring(0.3, 0.075, 0.013)];
  switch (t) {
    case 'P':
      parts.push(lathe([...BASE, [0.21, 0.13], [0.13, 0.2], [0.1, 0.32], [0.16, 0.34], [0.16, 0.37], [0.08, 0.39], [0, 0.39]]), sphere(0.125, 0.47));
      trim.push(ring(0.16, 0.355, 0.014));
      break;
    case 'R': {
      parts.push(lathe([...BASE, [0.22, 0.14], [0.19, 0.2], [0.18, 0.44], [0.24, 0.48], [0.25, 0.58], [0, 0.58]]));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const g = new THREE.BoxGeometry(0.1, 0.09, 0.08);
        g.rotateY(-a);
        parts.push(at(g, Math.cos(a) * 0.2, 0.625, Math.sin(a) * 0.2));
      }
      trim.push(ring(0.245, 0.49, 0.016));
      break;
    }
    case 'N': {
      parts.push(lathe([...BASE, [0.24, 0.14], [0.22, 0.2], [0, 0.2]]));
      // A side view of a horse's head, made solid; it faces +x (turned to face the other side below).
      const s = new THREE.Shape();
      const head: Pt[] = [[-0.19, 0.18], [0.17, 0.18], [0.12, 0.33], [0.05, 0.43], [0.22, 0.48], [0.29, 0.57], [0.25, 0.64], [0.1, 0.71], [0.02, 0.8], [-0.04, 0.86], [-0.08, 0.77], [-0.19, 0.66], [-0.24, 0.48]];
      s.moveTo(head[0][0], head[0][1]);
      for (const [x, y] of head.slice(1)) s.lineTo(x, y);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3, curveSegments: 4 });
      parts.push(at(g, 0, 0, -0.08).toNonIndexed());
      trim.push(ring(0.225, 0.19, 0.016));
      break;
    }
    case 'B':
      parts.push(lathe([...BASE, [0.21, 0.14], [0.12, 0.24], [0.1, 0.42], [0.17, 0.44], [0.17, 0.47], [0.09, 0.49], [0, 0.49]]), sphere(0.14, 0.62, 1, 1.45), sphere(0.045, 0.85));
      trim.push(ring(0.17, 0.455, 0.014));
      break;
    case 'Q':
      parts.push(lathe([...BASE, [0.23, 0.14], [0.13, 0.26], [0.11, 0.54], [0.19, 0.57], [0.19, 0.6], [0.12, 0.62], [0.2, 0.77], [0.12, 0.8], [0, 0.82]]), sphere(0.06, 0.86));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push(at(new THREE.SphereGeometry(0.032, 12, 8), Math.cos(a) * 0.19, 0.79, Math.sin(a) * 0.19)); }
      trim.push(ring(0.19, 0.585, 0.015));
      break;
    case 'K':
      parts.push(lathe([...BASE, [0.24, 0.14], [0.14, 0.27], [0.12, 0.58], [0.2, 0.61], [0.2, 0.64], [0.13, 0.66], [0.19, 0.8], [0.14, 0.85], [0, 0.87]]),
        block(0.06, 0.2, 0.06, 0, 0.96, 0), block(0.17, 0.06, 0.06, 0, 0.98, 0));
      trim.push(ring(0.2, 0.625, 0.015));
      break;
  }
  const flat = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  return { body: flat(parts), trim: flat(trim) };
}

// ------------------------------------------------------------------ scene

export class Board3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  private pieces = new THREE.Group();
  private marks: { tint: THREE.Mesh; dot: THREE.Mesh; ring: THREE.Mesh }[] = [];
  private hit: THREE.Mesh;
  private ray = new THREE.Raycaster();
  private geos = new Map<string, { body: THREE.BufferGeometry; trim: THREE.BufferGeometry }>();
  private mats: Record<string, THREE.Material>;
  private view: View | null = null;
  private anim: { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; start: number } | null = null;
  private frame = 0;
  private flipped = false;
  private canvas: HTMLCanvasElement;
  private onTap: (r: number, c: number) => void;
  private down: { x: number; y: number } | null = null;
  private resize: ResizeObserver;
  private reducedMotion: boolean;

  constructor(canvas: HTMLCanvasElement, onTap: (r: number, c: number) => void) {
    this.canvas = canvas;
    this.onTap = onTap;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.mats = {
      w: new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.42 }),
      b: new THREE.MeshStandardMaterial({ color: '#1c1d24', roughness: 0.32, metalness: 0.15 }),
      gold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.85 }),
    };

    const s = this.scene;
    s.add(new THREE.HemisphereLight('#e4ecff', '#283048', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 2.4);
    sun.position.set(-4, 11, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
    sun.shadow.bias = -0.0005;
    s.add(sun);
    const fill = new THREE.DirectionalLight('#9fb6ff', 0.6);
    fill.position.set(5, 6, -6);
    s.add(fill);

    // Frame: a grey slab with a row of black dots all round.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.3, 9.7), new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.8 }));
    frame.position.y = -0.16;
    frame.receiveShadow = true;
    s.add(frame);
    const dotGeo = new THREE.CircleGeometry(0.11, 20);
    dotGeo.rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshStandardMaterial({ color: '#0d0e12', roughness: 0.6 });
    const dots = new THREE.InstancedMesh(dotGeo, dotMat, 4 * 18);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let i = 0; i < 18; i++) {
      const t = -4.25 + (i * 8.5) / 17;
      for (const [x, z] of [[t, -4.43], [t, 4.43], [-4.43, t], [4.43, t]]) dots.setMatrixAt(n++, m.makeTranslation(x, 0.002, z));
    }
    s.add(dots);

    // Squares, each with a tint (selected, last move, check), a dot (can move here) and a ring (can take).
    const sqGeo = new THREE.PlaneGeometry(1, 1);
    sqGeo.rotateX(-Math.PI / 2);
    const light = new THREE.MeshStandardMaterial({ color: LIGHT, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.9 });
    const discGeo = new THREE.CircleGeometry(0.15, 24);
    discGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(0.39, 0.47, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const dotMark = new THREE.MeshBasicMaterial({ color: '#1e4fd8', transparent: true, opacity: 0.55, depthWrite: false });
    const ringMark = new THREE.MeshBasicMaterial({ color: '#ff7a1a', transparent: true, opacity: 0.8, depthWrite: false });
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = sq(r, c);
        const tile = new THREE.Mesh(sqGeo, (r + c) % 2 === 0 ? light : dark);
        tile.position.copy(p);
        tile.receiveShadow = true;
        s.add(tile);
        const tint = new THREE.Mesh(sqGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
        const dot = new THREE.Mesh(discGeo, dotMark);
        const rg = new THREE.Mesh(ringGeo, ringMark);
        tint.position.set(p.x, 0.004, p.z);
        dot.position.set(p.x, 0.006, p.z);
        rg.position.set(p.x, 0.006, p.z);
        tint.visible = dot.visible = rg.visible = false;
        s.add(tint, dot, rg);
        this.marks.push({ tint, dot, ring: rg });
      }
    }
    this.hit = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
    s.add(this.hit, this.pieces);

    canvas.addEventListener('pointerdown', this.pointerDown);
    canvas.addEventListener('pointerup', this.pointerUp);
    canvas.addEventListener('webglcontextrestored', this.render);
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
    this.fit();
  }

  /** Show a position. The piece that just moved slides there. */
  set(v: View) {
    const prev = this.view;
    const moved = v.last && prev && prev.b !== v.b && (!prev.last || prev.last !== v.last) ? v.last : null;
    this.view = v;
    if (v.flipped !== this.flipped) { this.flipped = v.flipped; this.fit(); }

    this.pieces.clear();
    let slide: THREE.Object3D | null = null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = v.b[r][c];
        if (!p) continue;
        const obj = this.piece(p);
        obj.position.copy(sq(r, c));
        obj.userData = { r, c };
        // Knights turn a little toward the middle, so you see the horse's head from the side.
        if (p[1] === 'N') obj.rotation.y += (c < 4 ? -0.7 : 0.7) * (p[0] === 'w' ? 1 : -1);
        this.pieces.add(obj);
        if (moved && moved.to[0] === r && moved.to[1] === c) slide = obj;
      }
    }
    this.anim = slide && moved && !this.reducedMotion
      ? { obj: slide, from: sq(moved.from[0], moved.from[1]), to: sq(moved.to[0], moved.to[1]), start: performance.now() }
      : null;
    if (this.anim) this.anim.obj.position.copy(this.anim.from);

    this.marks.forEach((mk, i) => {
      const r = Math.floor(i / 8), c = i % 8;
      const is = (s: [number, number] | null | undefined) => !!s && s[0] === r && s[1] === c;
      const tgt = v.targets.find((t) => t.r === r && t.c === c);
      mk.dot.visible = !!tgt && !tgt.take;
      mk.ring.visible = !!tgt && tgt.take;
      const tint = is(v.check) ? ['#e23c3c', 0.6] : is(v.sel) ? ['#f5b301', 0.6] : is(v.last?.from) || is(v.last?.to) ? ['#7d7a66', 0.55] : null;
      mk.tint.visible = !!tint;
      if (tint) { const mat = mk.tint.material as THREE.MeshBasicMaterial; mat.color.set(tint[0] as string); mat.opacity = tint[1] as number; }
    });
    this.render();
  }

  private piece(p: string) {
    const t = p[1];
    let g = this.geos.get(t);
    if (!g) { g = pieceGeometry(t); this.geos.set(t, g); }
    const obj = new THREE.Group();
    const body = new THREE.Mesh(g.body, this.mats[p[0]]);
    const trim = new THREE.Mesh(g.trim, this.mats.gold);
    body.castShadow = trim.castShadow = true;
    obj.add(body, trim);
    obj.scale.setScalar(1.22);
    // Knights look at the other side of the board.
    if (t === 'N') obj.rotation.y = p[0] === 'w' ? Math.PI / 2 : -Math.PI / 2;
    return obj;
  }

  private fit = () => {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    const cam = this.camera;
    cam.aspect = aspect;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    // Look down at the board from the player's side, as close as possible with the whole frame in view.
    const side = this.flipped ? -1 : 1;
    const el = 0.98;
    const dir = new THREE.Vector3(0, Math.sin(el), Math.cos(el) * side);
    const corners = [-4.85, 4.85].flatMap((x) => [-4.85, 4.85].flatMap((z) => [0, -0.3].map((y) => new THREE.Vector3(x, y, z))));
    const span = (d: number) => {
      cam.position.copy(dir).multiplyScalar(d);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      let x = 0, lo = 1e9, hi = -1e9;
      for (const p of corners) { const v = p.clone().project(cam); x = Math.max(x, Math.abs(v.x)); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
      return { ok: x <= 0.97 && hi - lo <= 1.9, mid: (hi + lo) / 2 };
    };
    let near = 6, far = 60;
    for (let i = 0; i < 24; i++) { const d = (near + far) / 2; if (span(d).ok) far = d; else near = d; }
    const { mid } = span(far);
    // Centre the frame up and down (perspective makes the far side smaller).
    const hpx = 1000, wpx = hpx * aspect;
    cam.setViewOffset(wpx, hpx, 0, (-mid * hpx) / 2, wpx, hpx);
    this.render();
  };

  private render = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(this.draw);
  };

  private draw = (now: number) => {
    this.frame = 0;
    const a = this.anim;
    if (a) {
      const t = Math.min(1, (now - a.start) / 280);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      a.obj.position.lerpVectors(a.from, a.to, e);
      a.obj.position.y = Math.sin(Math.PI * t) * 0.35;
      if (t >= 1) this.anim = null; else this.render();
    }
    this.renderer.render(this.scene, this.camera);
  };

  private pointerDown = (e: PointerEvent) => { this.down = { x: e.clientX, y: e.clientY }; };

  private pointerUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    // A piece first (its head can stand in front of the square behind it), then the board.
    const onPiece = this.ray.intersectObjects(this.pieces.children, true)[0];
    if (onPiece) {
      let o: THREE.Object3D | null = onPiece.object;
      while (o && o.parent !== this.pieces) o = o.parent;
      if (o) { this.onTap(o.userData.r, o.userData.c); return; }
    }
    const onBoard = this.ray.intersectObject(this.hit)[0];
    if (onBoard) {
      const c = Math.floor(onBoard.point.x + 4), r = Math.floor(onBoard.point.z + 4);
      if (r >= 0 && r < 8 && c >= 0 && c < 8) this.onTap(r, c);
    }
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.canvas.removeEventListener('pointerdown', this.pointerDown);
    this.canvas.removeEventListener('pointerup', this.pointerUp);
    this.canvas.removeEventListener('webglcontextrestored', this.render);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    this.renderer.dispose();
  }
}

/** Whether this browser can draw 3D at all. */
export function canDraw3D() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
