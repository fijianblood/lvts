// Monsta Autocare in 3D, built from the six drone photos: the gravel yard, the long
// steel-framed shed with its pale roof and bright blue edge, the big dark sign board,
// the blue tarpaulin cabin at the end, the red CARWASH tent at the corner, and the
// three bays. The foam, spray, steam and sparkles for a wash live here too.
// Built in the lot's own frame (x = u east, z = v south, y up); the caller places it
// on the map with the Lot (carWash.ts). Sizes are estimates read off the photos.
import * as THREE from 'three';
import { canvasTexture } from '../house/textures.ts';
import { carModel, type VehicleModel } from '../house/vehicles.ts';
import { BAYS, BAY_V, CABIN, LOT, SHED, TENT, type Fx } from './carWash.ts';

const C = (hex: string) => new THREE.Color(hex);

export function box(parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const lambert = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ── textures ───────────────────────────────────────────────────────────────
export function noise(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Dark grey gravel. */
function gravelTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g, w, h) => {
    const r = noise(7);
    g.fillStyle = '#6d6a64'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 70 + Math.floor(r() * 90);
      g.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2.5);
    }
  }, true);
}

/** Pale concrete with dark wet patches, where the cars are washed. */
function apronTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g, w, h) => {
    const r = noise(11);
    g.fillStyle = '#b9b7b0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 150 + Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v},${v - 6},0.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(60,64,70,${0.14 + r() * 0.16})`;
      g.beginPath(); g.ellipse(r() * w, r() * h, 16 + r() * 40, 9 + r() * 22, r() * 3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(70,70,70,0.45)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  }, true);
}

/** Corrugated sheet metal: ridges across, tinted. */
export function corrugatedTexture(base: string, ridge: string): THREE.CanvasTexture {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = ridge; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 3, 0, 1, h); }
    const r = noise(3);
    for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(40,50,60,0.07)'; g.fillRect(r() * w, r() * h, 3, 9); }
  }, true);
}

/** The shop's own sign board: red car and MONSTA AUTOCARE on the left, the four jobs in green and white on the right. No phone number. */
function signTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 322, (g, w, h) => {
    g.fillStyle = '#3d3f44'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2d31'; g.fillRect(w * 0.5 - 3, 14, 6, h - 28);
    // a red car swoosh
    g.fillStyle = '#d4202c';
    g.beginPath(); g.moveTo(50, 118); g.bezierCurveTo(110, 52, 220, 24, 330, 38); g.bezierCurveTo(400, 48, 440, 86, 470, 118);
    g.bezierCurveTo(420, 100, 350, 84, 260, 88); g.bezierCurveTo(180, 92, 110, 100, 50, 118); g.fill();
    g.fillStyle = '#3d3f44'; g.beginPath(); g.moveTo(160, 82); g.bezierCurveTo(210, 54, 280, 52, 330, 66); g.lineTo(320, 76); g.bezierCurveTo(270, 64, 210, 68, 168, 90); g.fill();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.font = '800 92px system-ui, sans-serif';
    g.fillStyle = '#d4202c'; g.fillText('MONSTA', 36, 232);
    g.fillStyle = '#ffffff'; g.fillText('AUTOCARE', 36 + g.measureText('MONSTA ').width, 232);
    // the jobs
    g.fillStyle = '#34d36a'; g.font = '800 54px system-ui, sans-serif'; g.fillText('CAR WASH & DETAILING', w * 0.5 + 34, 100);
    g.fillStyle = '#ffffff'; g.font = '700 38px system-ui, sans-serif';
    g.fillText('General Washing | Body Polishing', w * 0.5 + 34, 168);
    g.fillText('Interior Cleaning | Engine Cleaning', w * 0.5 + 34, 224);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '600 26px system-ui, sans-serif'; g.fillText('Visit us on:', w - 250, 290);
    g.fillStyle = '#1877f2'; g.beginPath(); g.roundRect(w - 110, 262, 36, 36, 7); g.fill();
    g.fillStyle = '#fff'; g.font = '800 30px system-ui, sans-serif'; g.fillText('f', w - 98, 291);
  });
}

function tentSignTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#f7f7f7'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3263d'; g.font = '800 78px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CARWASH', w / 2, h / 2 + 4);
  });
}

function bayTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 512, (g, w, h) => {
    g.strokeStyle = '#f5d53a'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f5d53a';
    for (const y of [140, 260, 380]) { g.beginPath(); g.moveTo(w / 2, y - 40); g.lineTo(w / 2 + 52, y + 12); g.lineTo(w / 2 - 52, y + 12); g.closePath(); g.fill(); }
  });
}

function hangSignTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = '#1877f2'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
    g.fillStyle = '#fff'; g.font = '800 56px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▲ WASH BAY ▲', w / 2, h / 2 + 3);
  });
}

function dotTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

export function plane(w: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

export function repeating(tex: THREE.CanvasTexture, w: number, d: number, tile: number): THREE.CanvasTexture {
  tex.repeat.set(w / tile, d / tile);
  return tex;
}

// ── the lot ────────────────────────────────────────────────────────────────
export interface CarWashModel {
  /** In the lot's frame: put it on the map with carWash.ts's Lot (position and rotation.y = -heading). */
  group: THREE.Group;
  fx: WashEffects;
  /** The painted bay B glows while a car is stopped properly in it. */
  setBayReady(ready: boolean, time: number): void;
  dispose(): void;
}

export function buildCarWash(): CarWashModel {
  const group = new THREE.Group();
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { own.push(x); return x; };

  // ground: gravel over the yard, concrete under and in front of the shed
  const gravel = keep(repeating(gravelTexture(), LOT.u1 - LOT.u0, LOT.v1 - 0.3, 3));
  group.add(plane(LOT.u1 - LOT.u0, LOT.v1 - 0.3, keep(new THREE.MeshLambertMaterial({ map: gravel })), (LOT.u0 + LOT.u1) / 2, 0.03, (0.3 + LOT.v1) / 2));
  const apronW = 19.5, apronD = 6.8 + 3.2;
  const apron = keep(repeating(apronTexture(), apronW, apronD, 4));
  group.add(plane(apronW, apronD, keep(new THREE.MeshLambertMaterial({ map: apron })), -2.4, 0.045, -6.8 + apronD / 2));
  group.add(plane(LOT.u1 - LOT.u0, 6.8 + 0.3 + 1.2, keep(new THREE.MeshLambertMaterial({ map: apron.clone() })), (LOT.u0 + LOT.u1) / 2, 0.035, -6.4));
  // the painted bay B (drive in nose first)
  const bay = BAYS[1];
  const bayMat = keep(new THREE.MeshBasicMaterial({ map: keep(bayTexture()), transparent: true, depthWrite: false }));
  const bayMesh = plane(4.6, 6, bayMat, bay.u, 0.06, -3.3);
  group.add(bayMesh);
  const glowMat = keep(new THREE.MeshBasicMaterial({ color: '#34d36a', transparent: true, opacity: 0, depthWrite: false }));
  group.add(plane(4.6, 6, glowMat, bay.u, 0.07, -3.3));
  const hang = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), keep(new THREE.MeshBasicMaterial({ map: keep(hangSignTexture()), side: THREE.DoubleSide })));
  hang.position.set(bay.u, 2.55, 0.15);
  group.add(hang);

  // posts and the back wall
  const steel = lambert('#9aa1a8'), steelDark = lambert('#5d636b');
  keep(steel); keep(steelDark);
  for (const u of [-11, -6, -1, 4, 6.5]) {
    box(group, 0.13, 3.2, 0.13, steel, u, 1.6, -0.1);
    box(group, 0.13, 2.9, 0.13, steel, u, 1.45, -6.4);
  }
  const wallTex = keep(repeating(corrugatedTexture('#e7e6df', '#cfcdc4'), 28, 2.6, 2));
  box(group, LOT.u1 - LOT.u0, 2.6, 0.12, keep(new THREE.MeshLambertMaterial({ map: wallTex })), (LOT.u0 + LOT.u1) / 2, 1.3, -6.9);
  // the west fence: white corrugated panels
  const fenceTex = keep(repeating(corrugatedTexture('#e2e3de', '#c9cbc4'), LOT.v1 - LOT.v0, 2.2, 2));
  const fence = box(group, 0.1, 2.1, LOT.v1 - LOT.v0, keep(new THREE.MeshLambertMaterial({ map: fenceTex })), LOT.u0 - 0.15, 1.05, (LOT.v0 + LOT.v1) / 2);
  fence.receiveShadow = true;
  // the wire fence on the side street
  const wire = keep(new THREE.MeshBasicMaterial({ color: '#8d949b', transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  const wireMesh = new THREE.Mesh(new THREE.PlaneGeometry(10 - LOT.v0, 1.8), wire);
  wireMesh.rotation.y = Math.PI / 2;
  wireMesh.position.set(LOT.u1 + 0.2, 0.9, (LOT.v0 + 10) / 2);
  group.add(wireMesh);
  for (let v = LOT.v0; v <= 10; v += 3) box(group, 0.07, 1.9, 0.07, steelDark, LOT.u1 + 0.2, 0.95, v);

  // roofs: a pale one to the west, the one with the bright blue edge to the east
  const roofW = keep(repeating(corrugatedTexture('#b3c1d1', '#9aabbd'), 7.7, 7.4, 2));
  const roofE = keep(repeating(corrugatedTexture('#c0ccd8', '#a6b6c6'), 11.5, 7.4, 2));
  const slopeRoof = (u0: number, u1: number, mat: THREE.Material, high: number, low: number) => {
    const m = box(group, u1 - u0, 0.1, 7.5, mat, (u0 + u1) / 2, (high + low) / 2, -3.25);
    m.rotation.x = Math.atan2(high - low, 7.5);
    return m;
  };
  slopeRoof(SHED.u0 - 0.9, -4.5, keep(new THREE.MeshLambertMaterial({ map: roofW })), 3.05, 2.75);
  slopeRoof(-4.5, SHED.u1 + 0.5, keep(new THREE.MeshLambertMaterial({ map: roofE })), 3.35, 3.05);
  box(group, SHED.u1 + 0.5 + 4.5, 0.42, 0.14, lambert('#1b86e0'), (-4.5 + SHED.u1 + 0.5) / 2, 3.2, 0.52);   // the bright blue edge
  box(group, 0.14, 0.42, 7.4, lambert('#1b86e0'), -4.5, 3.2, -3.25);
  // the sign board, up on the roof edge
  const sign = box(group, 6.9, 2.1, 0.16, keep(new THREE.MeshBasicMaterial({ map: keep(signTexture()) })), -0.9, 4.45, 0.35);
  sign.castShadow = false;
  box(group, 7.1, 2.3, 0.1, lambert('#26282c'), -0.9, 4.45, 0.26);
  for (const u of [-3.8, 2.0]) box(group, 0.1, 1.3, 0.1, steelDark, u, 3.7, 0.3);

  // the blue tarpaulin cabin at the east end
  const tarp = lambert('#1d6fd2');
  keep(tarp);
  box(group, CABIN.u1 - CABIN.u0, 2.5, CABIN.v1 - CABIN.v0, tarp, (CABIN.u0 + CABIN.u1) / 2, 1.25, (CABIN.v0 + CABIN.v1) / 2);
  const awning = box(group, CABIN.u1 - CABIN.u0 + 0.5, 0.12, 1.5, lambert('#1a63bd'), (CABIN.u0 + CABIN.u1) / 2, 2.55, CABIN.v1 + 0.45);
  awning.rotation.x = -0.18;
  box(group, 3.2, 1.45, 0.05, lambert('#1c1e23'), 10.3, 1.3, CABIN.v1 + 0.04);   // the dark panel in the front
  box(group, 1.0, 0.8, 0.06, lambert('#8cc7ee'), 7.6, 1.5, CABIN.v1 + 0.03);       // a small window

  // the red CARWASH tent, at the front corner by the street
  const red = lambert('#e3263d'), redSide = new THREE.MeshLambertMaterial({ color: '#c91f33', transparent: true, opacity: 0.88 });
  keep(red); keep(redSide);
  const tw = TENT.u1 - TENT.u0, td = TENT.v1 - TENT.v0, tcx = (TENT.u0 + TENT.u1) / 2, tcz = (TENT.v0 + TENT.v1) / 2;
  for (const [u, v] of [[TENT.u0, TENT.v0], [TENT.u1, TENT.v0], [TENT.u0, TENT.v1], [TENT.u1, TENT.v1]]) box(group, 0.08, 2.5, 0.08, steel, u, 1.25, v);
  // a flat pyramid: radius 1, four sides, turned a quarter so its square lines up with the tent, then stretched to size
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1, 0.7, 4), red);
  canopy.rotation.y = Math.PI / 4;
  canopy.scale.set((tw + 0.6) / Math.SQRT2, 1, (td + 0.6) / Math.SQRT2);
  canopy.position.set(tcx, 2.85, tcz);
  canopy.castShadow = true;
  group.add(canopy);
  box(group, tw, 1.3, 0.05, redSide, tcx, 0.75, TENT.v1);          // the front, towards the yard
  box(group, 0.05, 1.3, td, redSide, TENT.u1, 0.75, tcz);          // the side by the street
  const tentSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), keep(new THREE.MeshBasicMaterial({ map: keep(tentSignTexture()), side: THREE.DoubleSide })));
  tentSign.position.set(tcx, 0.62, TENT.v1 + 0.08);
  group.add(tentSign);

  // bits and pieces: the pink wheelie bin, buckets, a red stool, a tyre, hose coils
  box(group, 0.55, 0.95, 0.6, lambert('#ee6fa6'), 5.2, 0.5, 1.25);
  box(group, 0.6, 0.1, 0.65, lambert('#e4558f'), 5.2, 1.0, 1.25);
  for (const [u, v, c] of [[-6.6, -0.9, '#e8e8e8'], [-0.4, -1.6, '#2a2d33'], [3.2, -5.9, '#e8e8e8'], [-2.2, -1.1, '#4f8fe0'], [0.7, -5.6, '#4f8fe0']] as const) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.34, 14), lambert(c));
    b.position.set(u, 0.19, v);
    group.add(b);
  }
  box(group, 0.34, 0.34, 0.34, lambert('#d23c3c'), -5.2, 0.2, -3.1);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 18), lambert('#1b1d21'));
  tyre.rotation.x = Math.PI / 2; tyre.position.set(-10.6, 0.14, -2.4);
  group.add(tyre);
  for (const u of [-6.6, -1.6, 3.4]) {
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), lambert('#2e9e5b'));
    hose.position.set(u, 0.95, -6.78);
    group.add(hose);
  }

  // the two cars already being washed (A and C), like the photos
  const cars: THREE.Object3D[] = [];
  for (const b of BAYS) {
    if (!b.npc) continue;
    const m = carModel(b.npc.color);
    m.group.position.set(b.u, 0, BAY_V);
    group.add(m.group);
    cars.push(m.group);
  }

  const fx = new WashEffects();
  group.add(fx.group);

  return {
    group,
    fx,
    setBayReady(ready, time) {
      glowMat.opacity = ready ? 0.22 + 0.12 * Math.sin(time * 5) : 0;
    },
    dispose() {
      for (const o of own) o.dispose();
      fx.dispose();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry) m.geometry.dispose();
      });
    },
  };
}

// ── the car's dirt ─────────────────────────────────────────────────────────
interface Tintable { mat: THREE.MeshStandardMaterial; base: THREE.Color; rough: number; emissive: THREE.Color }

/** Make the car's own copy of its paints, so dirt and shine can be changed without touching the shared ones. */
export function tintable(model: VehicleModel): { apply(dirt: number, shine: number): void; dispose(): void } {
  const list: Tintable[] = [];
  const mud = C('#5f4d38');
  model.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh) return;
    const src = m.material as THREE.MeshStandardMaterial;
    if (Array.isArray(src) || !src.isMeshStandardMaterial || src.transparent) return;
    const mat = src.clone();
    m.material = mat;
    const glow = mat.emissive && mat.emissive.getHex() !== 0;
    list.push({ mat, base: mat.color.clone(), rough: mat.roughness, emissive: glow ? mat.emissive.clone() : new THREE.Color(0) });
  });
  return {
    apply(dirt, shine) {
      for (const t of list) {
        t.mat.color.copy(t.base).lerp(mud, Math.min(1, dirt) * 0.62);
        t.mat.roughness = Math.min(1, t.rough + dirt * 0.45 - shine * 0.2);
        if (t.emissive.getHex() === 0) t.mat.emissive.setRGB(shine * 0.1, shine * 0.1, shine * 0.09);
      }
    },
    dispose() { for (const t of list) t.mat.dispose(); },
  };
}

// ── foam, spray, steam, dust and sparkles ──────────────────────────────────
export interface CarPose { u: number; v: number; yaw: number }

const POOL = 240;
const Kind = { Dead: 0, Spray: 1, Steam: 2, Dust: 3, Spark: 4 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];

/** Everything that moves round a car while it's washed. In the lot's frame; the car's pose is given each frame. */
export class WashEffects {
  readonly group = new THREE.Group();
  private foam: THREE.InstancedMesh;
  private foamAnchor = new THREE.Group();
  private foamBase: { x: number; y: number; z: number; s: number }[] = [];
  private pts: THREE.Points;
  private pos = new Float32Array(POOL * 3);
  private col = new Float32Array(POOL * 3);
  private vel = new Float32Array(POOL * 3);
  private life = new Float32Array(POOL);
  private maxLife = new Float32Array(POOL);
  private kind = new Uint8Array(POOL);
  private carry = { spray: 0, steam: 0, dust: 0, spark: 0 };
  private dot = dotTexture();
  private dummy = new THREE.Object3D();
  private lastFoam = -1;

  constructor() {
    const rnd = noise(99);
    const geo = new THREE.SphereGeometry(0.13, 8, 6);
    this.foam = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#6b7a86' }), 110);
    this.foam.frustumCulled = false;
    for (let i = 0; i < 110; i++) {
      const r = rnd();
      // bonnet, then the sides, then the back: where the foam sits on a brick car (car-local; nose to -z)
      if (r < 0.34) this.foamBase.push({ x: (rnd() - 0.5) * 1.7, y: 1.1 + rnd() * 0.08, z: -2.0 + rnd() * 1.1, s: 0.6 + rnd() * 0.9 });
      else if (r < 0.74) this.foamBase.push({ x: (rnd() < 0.5 ? -1 : 1) * (0.92 + rnd() * 0.1), y: 0.62 + rnd() * 0.45, z: -1.2 + rnd() * 3.2, s: 0.6 + rnd() * 0.9 });
      else this.foamBase.push({ x: (rnd() - 0.5) * 1.8, y: 0.75 + rnd() * 0.4, z: 1.4 + rnd() * 0.8, s: 0.6 + rnd() * 0.9 });
    }
    this.foamAnchor.add(this.foam);
    this.group.add(this.foamAnchor);
    this.foamAnchor.visible = false;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    for (let i = 0; i < POOL; i++) this.pos[i * 3 + 1] = -100;
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.3, map: this.dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.pts.frustumCulled = false;
    this.group.add(this.pts);
  }

  /** A point on the car (car-local x, y, z) in the lot's frame. */
  private onCar(car: CarPose, lx: number, ly: number, lz: number): [number, number, number] {
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
    return [car.u + lx * c + lz * s, ly, car.v - lx * s + lz * c];
  }

  private spawn(kind: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number) {
    for (let k = 0; k < POOL; k++) {
      if (this.kind[k] !== Kind.Dead) continue;
      this.kind[k] = kind;
      this.life[k] = this.maxLife[k] = life;
      this.pos.set([x, y, z], k * 3);
      this.vel.set([vx, vy, vz], k * 3);
      this.col.set([r, g, b], k * 3);
      return;
    }
  }

  /** One frame. `fx` is what the wash says to show; `car` the car's pose in the lot (null: nothing is being washed). */
  update(dt: number, fx: Fx, car: CarPose | null, sparkle: number): void {
    const on = !!car;
    // foam
    this.foamAnchor.visible = on && fx.foam > 0.01;
    if (car && this.foamAnchor.visible) {
      this.foamAnchor.position.set(car.u, 0, car.v);
      this.foamAnchor.rotation.y = car.yaw;
      if (Math.abs(fx.foam - this.lastFoam) > 0.004) {
        this.lastFoam = fx.foam;
        const f = Math.min(1, fx.foam);
        this.foamBase.forEach((b, i) => {
          // each blob swells in at its own moment
          const k = Math.max(0, Math.min(1, f * 1.6 - (i % 7) * 0.09));
          this.dummy.position.set(b.x, b.y, b.z);
          this.dummy.scale.setScalar(Math.max(0.001, k * b.s * 1.5));
          this.dummy.updateMatrix();
          this.foam.setMatrixAt(i, this.dummy.matrix);
        });
        this.foam.instanceMatrix.needsUpdate = true;
      }
    }
    // emit
    if (car) {
      const rate = (n: number, key: keyof WashEffects['carry'], per: number) => { this.carry[key] += per * n * dt; const c = Math.floor(this.carry[key]); this.carry[key] -= c; return c; };
      if (fx.spray > 0.5) {
        for (let n = rate(1, 'spray', 130); n > 0; n--) {
          const side = Math.random() < 0.5 ? -1 : 1, T = 0.5;
          const sx = car.u + side * 2.35, sy = 1.35, sz = car.v + 2.6;
          const [tx, ty, tz] = this.onCar(car, (Math.random() - 0.5) * 1.8, 0.65 + Math.random() * 0.55, (Math.random() - 0.5) * 4);
          this.spawn(Kind.Spray, sx, sy, sz, (tx - sx) / T, (ty - sy) / T + 0.5 * 9.8 * T, (tz - sz) / T, T, 0.62, 0.82, 1);
        }
      }
      if (fx.steam > 0.02) {
        for (let n = rate(fx.steam, 'steam', 42); n > 0; n--) {
          const [x, y, z] = this.onCar(car, (Math.random() - 0.5) * 1.1, 1.15, -1.45 + (Math.random() - 0.5) * 0.7);
          this.spawn(Kind.Steam, x, y, z, (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 1.3, 0.5, 0.52, 0.55);
        }
      }
      if (fx.vac > 0.02) {
        for (let n = rate(fx.vac, 'dust', 55); n > 0; n--) {
          const a = Math.random() * Math.PI * 2;
          const [x, y, z] = this.onCar(car, Math.cos(a) * 0.95, 0.9 + Math.random() * 0.2, 0.5 + Math.sin(a) * 1.1);
          const [tx, ty, tz] = this.onCar(car, -0.42, 0.85, 0.35);
          this.spawn(Kind.Dust, x, y, z, (tx - x) / 0.7, (ty - y) / 0.7, (tz - z) / 0.7, 0.7, 0.5, 0.42, 0.28);
        }
      }
      if (sparkle > 0.02) {
        for (let n = rate(sparkle, 'spark', 34); n > 0; n--) {
          const [x, y, z] = this.onCar(car, (Math.random() - 0.5) * 2, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 4.2);
          this.spawn(Kind.Spark, x, y, z, 0, 0.2, 0, 0.45, 1, 0.96, 0.7);
        }
      }
    }
    // move and fade
    for (let k = 0; k < POOL; k++) {
      const kind = this.kind[k];
      if (kind === Kind.Dead) continue;
      this.life[k] -= dt;
      if (this.life[k] <= 0) { this.kind[k] = Kind.Dead; this.pos[k * 3 + 1] = -100; this.col.fill(0, k * 3, k * 3 + 3); continue; }
      const i = k * 3;
      if (kind === Kind.Spray) this.vel[i + 1] -= 9.8 * dt;
      this.pos[i] += this.vel[i] * dt; this.pos[i + 1] += this.vel[i + 1] * dt; this.pos[i + 2] += this.vel[i + 2] * dt;
      // fade to black (additive blending: black is nothing)
      const a = Math.min(1, (this.life[k] / this.maxLife[k]) * 1.6);
      const base = kind === Kind.Spray ? [0.62, 0.82, 1] : kind === Kind.Steam ? [0.5, 0.52, 0.55] : kind === Kind.Dust ? [0.5, 0.42, 0.28] : [1, 0.96, 0.7];
      const f = kind === Kind.Spark ? a * (0.6 + 0.4 * Math.sin(this.life[k] * 60)) : a;
      this.col[i] = base[0] * f; this.col[i + 1] = base[1] * f; this.col[i + 2] = base[2] * f;
    }
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  /** Clear everything (the wash is over or was cancelled). */
  reset() {
    this.kind.fill(Kind.Dead);
    for (let k = 0; k < POOL; k++) this.pos[k * 3 + 1] = -100;
    this.col.fill(0);
    this.lastFoam = -1;
    this.foamAnchor.visible = false;
  }

  dispose() {
    this.foam.geometry.dispose();
    (this.foam.material as THREE.Material).dispose();
    this.pts.geometry.dispose();
    (this.pts.material as THREE.Material).dispose();
    this.dot.dispose();
  }
}
