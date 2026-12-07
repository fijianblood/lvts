// The 3D bus for Drive Suva, in LvTS's own brick style (rounded blocks, studs on the roof).
// Built facing +z like the brick cars, then turned round to face -z, so it drops into the same
// handling: `steer` pivots turn the front wheels, `wheels` roll, `body` leans in corners.
//
// The sides, front and back are flat panels with the paint drawn on them (busLivery.ts), so a new
// scheme is only a redraw. A paint job at the bus bay sweeps from the nose to the tail:
// startRepaint(next) then repaintTo(flat, art) every frame, then finishRepaint().
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleModel } from '../house/vehicles.ts';
import { wheel } from '../house/wheel.ts';
import { BUS_DIMS, type BodyKind, type BusPaint } from './buses.ts';
import { AXLES, END_W, PANEL_H, drawBack, drawFlat, drawFront, drawSide, sideSize } from './busLivery.ts';

export interface BusModel extends VehicleModel {
  kind: BodyKind;
  /** The paint on the bus now (while a paint job runs, the one it started with). */
  readonly paint: BusPaint;
  /** Brake lights on or off. */
  setBrake(on: boolean): void;
  /** Dust on the paint (0 clean .. 1 filthy) and a little shine after a wash or polish. */
  setDirt(dirt: number, shine: number): void;
  /** Put a paint on at once. */
  setPaint(next: BusPaint): void;
  /** Start a paint job: the old paint stays until the sweep reaches it. */
  startRepaint(next: BusPaint): void;
  /** How far down the bus (0 nose .. 1 tail) the new base colour (`flat`) and the finished paint (`art`) have got. */
  repaintTo(flat: number, art: number): void;
  /** End the paint job: the new paint is on everywhere. */
  finishRepaint(): void;
  /** True between startRepaint and finishRepaint. */
  readonly repainting: boolean;
  dispose(): void;
}

type Ctx = CanvasRenderingContext2D;
/** The same picture for each side. */
interface Pair { left: HTMLCanvasElement; right: HTMLCanvasElement }
const C = (hex: string) => new THREE.Color(hex);

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; g: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, g: canvas.getContext('2d')! };
}

/** A canvas that is also a texture. */
interface Face {
  canvas: HTMLCanvasElement;
  g: Ctx;
  tex: THREE.CanvasTexture;
}
function makeFace(w: number, h: number): Face {
  const { canvas, g } = makeCanvas(w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, g, tex };
}

/** Up to this many pixels wide for a side: sharp enough to read the lettering up close. */
const SIDE_WIDE = 2048;

export function busModel(kind: BodyKind, startPaint: BusPaint, opts: { wide?: number } = {}): BusModel {
  const dims = BUS_DIMS[kind];
  const coach = kind === 'coach';
  const L = dims.length, W = END_W, H = dims.height;
  const top = H - 0.2, bottom = top - PANEL_H;   // the painted panels run from `bottom` up to `top`
  const wide = opts.wide ?? SIDE_WIDE;
  const sz = sideSize(L, wide);

  // ── the paint canvases ────────────────────────────────────────────────────
  const left = makeFace(sz.w, sz.h), right = makeFace(sz.w, sz.h);
  const front = makeFace(512, 512), back = makeFace(512, 512);
  let current: BusPaint = { ...startPaint };
  interface Job { old: Pair; flat: Pair; fin: Pair; next: BusPaint; frontDone: boolean; backDone: boolean; roofDone: boolean }
  let temp: Job | null = null;

  const drawSides = (g: Ctx, p: BusPaint, side: 'left' | 'right', flat: boolean) => (flat ? drawFlat : drawSide)(g, sz.w, sz.h, p, L, side, coach);
  const paintEnds = (p: BusPaint, ends: { front: boolean; back: boolean }) => {
    if (ends.front) { drawFront(front.g, 512, 512, p); front.tex.needsUpdate = true; }
    if (ends.back) { drawBack(back.g, 512, 512, p); back.tex.needsUpdate = true; }
  };
  function paintAll(p: BusPaint) {
    drawSides(left.g, p, 'left', false); drawSides(right.g, p, 'right', false);
    left.tex.needsUpdate = true; right.tex.needsUpdate = true;
    paintEnds(p, { front: true, back: true });
  }
  paintAll(current);

  // ── materials ─────────────────────────────────────────────────────────────
  const own: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const std = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.08, ...o }); own.push(m); return m; };
  const panel = (face: Face) => std({ map: face.tex, roughness: 0.5 });
  const mSideL = panel(left), mSideR = panel(right), mFront = panel(front), mBack = panel(back);
  const mCore = std({ color: '#2a2e33' });
  const mRoof = std({ color: current.roof, roughness: 0.6 });
  const mChassis = std({ color: '#202327', roughness: 0.8 });
  const mBumper = std({ color: '#d9d9d3', roughness: 0.45 });
  const mTrim = std({ color: '#17191c', roughness: 0.7 });
  const mHead = std({ color: '#f6f1d8', emissive: C('#fff1b0'), emissiveIntensity: 0.35 });
  const mTail = std({ color: '#b01818', emissive: C('#ff2a1a'), emissiveIntensity: 0.25 });
  // what dirt does to each: its clean colour (the paint panels are white, the picture carries the colour)
  const tinted: { m: THREE.MeshStandardMaterial; base: THREE.Color; rough: number }[] = [mSideL, mSideR, mFront, mBack, mRoof, mBumper, mChassis].map((m) => ({ m, base: m.color.clone(), rough: m.roughness }));
  const mud = C('#5f4d38');

  const inner = new THREE.Group();
  const body = new THREE.Group();
  inner.add(body);

  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const block = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.04) =>
    add(body, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), m, x, y, z);

  // ── the body ──────────────────────────────────────────────────────────────
  const midY = (top + bottom) / 2;
  // inside the panels, so the corners and the gaps never show the sky
  add(body, new THREE.BoxGeometry(W - 0.04, PANEL_H, L - 0.04), mCore, 0, midY, 0);
  block(W - 0.3, 0.28, L - 0.7, mChassis, 0, bottom - 0.06, 0);
  // the painted panels: a plane each, a hair outside the body
  const plane = (m: THREE.Material, w: number, h: number, x: number, z: number, ry: number) => {
    const mesh = add(body, new THREE.PlaneGeometry(w, h), m, x, midY, z, false);
    mesh.rotation.y = ry;
    return mesh;
  };
  plane(mSideL, L, PANEL_H, W / 2, 0, Math.PI / 2);          // builder +x is the bus's left; the texture's left edge is the nose
  plane(mSideR, L, PANEL_H, -W / 2, 0, -Math.PI / 2);        // the right side: the texture's right edge is the nose
  plane(mFront, W, PANEL_H, 0, L / 2, 0);
  plane(mBack, W, PANEL_H, 0, -L / 2, Math.PI);
  // the roof, with studs on it
  block(W - 0.16, 0.2, L - 0.16, mRoof, 0, top + 0.1, 0, 0.06);
  const stud = new THREE.CylinderGeometry(0.12, 0.12, 0.07, 12);
  geos.push(stud);
  const cols = Math.floor((W - 0.5) / 0.4), rows = Math.floor((L - 0.7) / 0.4);
  const studs = new THREE.InstancedMesh(stud, mRoof, cols * rows);
  const mx = new THREE.Matrix4();
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    mx.makeTranslation((i - (cols - 1) / 2) * 0.4, H + 0.035, (j - (rows - 1) / 2) * 0.4);
    studs.setMatrixAt(i * rows + j, mx);
  }
  studs.castShadow = true;
  body.add(studs);
  // a roof hatch, and the air-conditioning pod on a coach
  block(0.9, 0.12, 1.1, mBumper, 0, H + 0.13, L * 0.12, 0.03);
  if (coach) block(1.5, 0.28, 2.6, mBumper, 0, H + 0.2, -L * 0.22, 0.05);
  // bumpers, mirrors, lamps
  block(W + 0.02, 0.24, 0.22, mBumper, 0, bottom + 0.14, L / 2 + 0.08, 0.05);
  block(W + 0.02, 0.24, 0.22, mBumper, 0, bottom + 0.14, -L / 2 - 0.08, 0.05);
  for (const s of [-1, 1]) {
    block(0.34, 0.04, 0.05, mTrim, s * (W / 2 + 0.15), top - 0.95, L / 2 - 0.45, 0.01);   // the arm
    block(0.1, 0.46, 0.14, mTrim, s * (W / 2 + 0.3), top - 1.1, L / 2 - 0.45, 0.03);
    add(body, new THREE.BoxGeometry(0.4, 0.22, 0.04), mHead, s * (W / 2 - 0.38), top - 2.09, L / 2 + 0.01, false);
    add(body, new THREE.BoxGeometry(0.36, 0.34, 0.04), mTail, s * (W / 2 - 0.28), top - 2.03, -L / 2 - 0.01, false);
  }

  // ── wheels ────────────────────────────────────────────────────────────────
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  const ax = AXLES(L, coach), r = dims.wheelR;
  for (const [axle, front, w, x] of [[ax.front, true, 0.32, W / 2 - 0.1], [ax.rear, false, 0.54, W / 2 - 0.2]] as const) {
    for (const s of [-1, 1]) {
      const wh = wheel(r, w, '#c9ced4');
      wh.steer.position.set(s * x, r, L / 2 - axle);
      inner.add(wh.steer);
      wheels.push(wh.spin);
      if (front) steer.push(wh.steer);
    }
  }

  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  inner.rotation.y = Math.PI;   // built facing +z; the game's forward is -z
  group.add(inner);

  // ── paint jobs ────────────────────────────────────────────────────────────
  const render = (face: Face, side: 'left' | 'right', old: HTMLCanvasElement, flat: HTMLCanvasElement, fin: HTMLCanvasElement, fk: number, ak: number) => {
    const g = face.g, w = sz.w, h = sz.h;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(old, 0, 0);
    const strip = (img: HTMLCanvasElement, k: number) => {
      if (k <= 0) return;
      const px = Math.min(w, Math.ceil(k * w));
      const x0 = side === 'left' ? 0 : w - px;   // the nose is at the left on the left side, at the right on the right side
      g.drawImage(img, x0, 0, px, h, x0, 0, px, h);
    };
    strip(flat, fk);
    strip(fin, ak);
    face.tex.needsUpdate = true;
  };
  let lastF = -1, lastA = -1;

  const model: BusModel = {
    group, body, wheels, steer, kind,
    get paint() { return current; },
    get repainting() { return temp !== null; },
    setBrake(on) { mTail.emissiveIntensity = on ? 1.4 : 0.25; },
    setDirt(dirt, shine) {
      const d = Math.min(1, Math.max(0, dirt));
      for (const t of tinted) {
        t.m.color.copy(t.base).lerp(mud, d * 0.62);
        t.m.roughness = Math.min(1, t.rough + d * 0.45 - shine * 0.2);
      }
      mSideL.emissive.setScalar(shine * 0.07); mSideR.emissive.copy(mSideL.emissive); mFront.emissive.copy(mSideL.emissive); mBack.emissive.copy(mSideL.emissive);
    },
    setPaint(next) {
      temp = null;
      current = { ...next };
      mRoof.color.set(current.roof);
      tinted.find((t) => t.m === mRoof)!.base.set(current.roof);
      paintAll(current);
    },
    startRepaint(next) {
      const n = { ...next };
      const pair = (draw: (g: Ctx, side: 'left' | 'right') => void): Pair => {
        const l = makeCanvas(sz.w, sz.h), r = makeCanvas(sz.w, sz.h);
        draw(l.g, 'left'); draw(r.g, 'right');
        return { left: l.canvas, right: r.canvas };
      };
      temp = {
        // what is on the bus now, copied, so the sweep can lay the new paint over it
        old: pair((g, side) => g.drawImage(side === 'left' ? left.canvas : right.canvas, 0, 0)),
        flat: pair((g, side) => drawSides(g, n, side, true)),
        fin: pair((g, side) => drawSides(g, n, side, false)),
        next: n, frontDone: false, backDone: false, roofDone: false,
      };
      lastF = lastA = -1;
    },
    repaintTo(fk, ak) {
      if (!temp) return;
      const t = temp;
      // the roof, the front and the back change colour when the sweep reaches them
      if (!t.roofDone && fk >= 0.5) { t.roofDone = true; mRoof.color.set(t.next.roof); tinted.find((x) => x.m === mRoof)!.base.set(t.next.roof); }
      if (!t.frontDone && fk >= 0.1) { t.frontDone = true; paintEnds(t.next, { front: true, back: false }); }
      if (!t.backDone && fk >= 0.95) { t.backDone = true; paintEnds(t.next, { front: false, back: true }); }
      if (Math.abs(fk - lastF) < 0.004 && Math.abs(ak - lastA) < 0.004 && fk < 1 && ak < 1) return;
      lastF = fk; lastA = ak;
      render(left, 'left', t.old.left, t.flat.left, t.fin.left, fk, ak);
      render(right, 'right', t.old.right, t.flat.right, t.fin.right, fk, ak);
    },
    finishRepaint() {
      if (!temp) return;
      model.setPaint(temp.next);
    },
    dispose() {
      temp = null;
      for (const f of [left, right, front, back]) f.tex.dispose();
      for (const g of geos) g.dispose();
      for (const m of own) m.dispose();
      for (const w of wheels) w.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });   // each wheel has its own shapes; its paints are shared
    },
  };
  return model;
}
