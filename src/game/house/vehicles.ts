// Drivable brick vehicles for the shared world: two brick cars and the green Nasese bus on
// McFarlane Road, the LvTS pickup in the carport (where the Ranger used to stand), and the
// machines at the Noqu Tower site (towerSite.ts): an excavator, a backhoe loader and a dump
// truck, whose arms, buckets and tipper move (rigPose).
// A vehicle faces -z at yaw 0, like everyone in the game, and its driver sits
// on the right-hand side, because Fiji drives on the left.
// The models are LvTS's own brick style (not LEGO); the physics is a simple
// bicycle model: speed along the nose, turning by speed / wheelbase × tan(steer).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, joinColours, type Finish } from './models.ts';
import { canvasTexture } from './textures.ts';
import { MCFARLANE } from './layout.ts';
import { wheel } from './wheel.ts';
import { busModel } from '../suva/busModel.ts';
import { BUS_DIMS, paintFor, decoratedBus } from '../suva/buses.ts';
import { MACHINE_SPOTS } from './towerSite.ts';

export type VehicleKind = 'car' | 'pickup' | 'bus' | 'super' | 'excavator' | 'backhoe' | 'dumper';
/** The machines at the Noqu Tower site. */
export const MACHINE_KINDS: readonly VehicleKind[] = ['excavator', 'backhoe', 'dumper'];

export interface VehicleSpec {
  id: string;
  kind: VehicleKind;
  name: string;
  color: string;
  /** A paint job on top of the body colour: stripes along the sides (bottom up) and the word on the doors (LvTS if left out). */
  livery?: { stripes?: string[]; decal?: string };
  /** A second colour (the supercars' stripes and wing) and the number plate. */
  accent?: string;
  plate?: string;
  /** Where it's parked at the start (and after every reset). */
  x: number;
  z: number;
  yaw: number;
}

/** Size and handling, per kind. `seat`: where the driver's hips sit (x right, y up from the ground, z toward the back). */
export interface VehicleDims {
  halfL: number;
  halfW: number;
  base: number;
  wheelR: number;
  maxSpeed: number;
  accel: number;
  seat: [number, number, number];
  /** The driver's hip height above the floor of the cab, for the sitting pose. */
  sit: number;
  /** How far behind the camera follows. */
  cam: number;
  /** How many circles along the middle bump into things (3 if left out): a long vehicle needs more, so a pole can't slip between them. */
  bumps?: number;
}

export const DIMS: Record<VehicleKind, VehicleDims> = {
  car: { halfL: 2.35, halfW: 1.05, base: 2.9, wheelR: 0.36, maxSpeed: 13, accel: 6, seat: [0.42, 0.58, 0.32], sit: 0.3, cam: 7.5 },
  // Zane's supercars: low two-seaters, quicker than the brick cars
  super: { halfL: 2.45, halfW: 1.08, base: 2.85, wheelR: 0.36, maxSpeed: 19, accel: 9, seat: [0.42, 0.46, 0.15], sit: 0.3, cam: 7.5 },
  pickup: { halfL: 2.75, halfW: 1.05, base: 3.5, wheelR: 0.44, maxSpeed: 12, accel: 5, seat: [0.42, 0.76, -0.38], sit: 0.28, cam: 8.5 },
  // the Nasese bus is the same one you drive in Drive Suva (the local body of suva/buses.ts), a little slower on this short street
  bus: { halfL: BUS_DIMS.local.halfL, halfW: BUS_DIMS.local.halfW, base: BUS_DIMS.local.base, wheelR: BUS_DIMS.local.wheelR, maxSpeed: 10, accel: 3.4, seat: [0.6, 1.0, -3.6], sit: 0.3, cam: 13, bumps: 5 },
  // the site machines: slow and heavy; the excavator crawls on its tracks
  excavator: { halfL: 2.3, halfW: 1.45, base: 1.6, wheelR: 0.42, maxSpeed: 3.5, accel: 2, seat: [0.75, 1.62, -0.55], sit: 0.3, cam: 12 },
  backhoe: { halfL: 3.0, halfW: 1.2, base: 2.3, wheelR: 0.72, maxSpeed: 7, accel: 3, seat: [0, 1.5, 0.15], sit: 0.3, cam: 11 },
  dumper: { halfL: 3.45, halfW: 1.3, base: 3.9, wheelR: 0.7, maxSpeed: 9, accel: 3, seat: [0.45, 1.75, -2.5], sit: 0.3, cam: 13, bumps: 4 },
};

/** Road level by McFarlane Road (its crown); the lanes: Fiji drives on the left, so eastbound (+x) keeps to the north side. */
// the blue car waits at the north kerb with the other parked cars (layout.ts PARKED), so a bus can drive the whole road in the lane beside it
const KERB_N = 23.2, LANE_S = MCFARLANE.z1 - 2.3;

export const VEHICLES: VehicleSpec[] = [
  { id: 'blue-car', kind: 'car', name: 'blue brick car', color: '#2f5fd0', x: -9, z: KERB_N, yaw: -Math.PI / 2 },
  { id: 'red-car', kind: 'car', name: 'red brick car', color: '#d83a2f', x: 26, z: LANE_S, yaw: Math.PI / 2 },
  // nose in under the carport, where the Ranger stood
  { id: 'pickup', kind: 'pickup', name: 'LvTS pickup', color: '#24282f', x: 13.5, z: -2.6, yaw: 0 },
  // the green Nasese bus at the stop by the pool, nose to the west, on the south side (it keeps left)
  { id: 'nasese-bus', kind: 'bus', name: 'Nasese bus', color: '#2ba84a', x: 92, z: 27.8, yaw: Math.PI / 2 },
  // the kids' trucks (Dec 2026), in Damodar City's car park: a white one, and a Fiji one in the flag's light blue with its red, white and navy
  { id: 'white-pickup', kind: 'pickup', name: 'white pickup', color: '#f2f2ef', x: 4.5, z: 53.2, yaw: 0 },
  { id: 'fiji-pickup', kind: 'pickup', name: 'Fiji truck', color: '#68bfe5', livery: { stripes: ['#00247d', '#ffffff', '#c8102e'], decal: 'FIJI' }, x: 10.5, z: 53.2, yaw: 0 },
  // Zane's supercars (our own design, no real make), parked beside the trucks at Damodar City
  { id: 'super-z1', kind: 'super', name: 'Zane Z1 supercar', color: '#f97316', accent: '#111827', plate: 'ZANE 1', x: 15.5, z: 53.2, yaw: 0 },
  { id: 'super-storm', kind: 'super', name: 'Storm supercar', color: '#6d28d9', accent: '#22d3ee', plate: 'STORM', x: 20.5, z: 53.2, yaw: 0 },
  // the Noqu Tower site, just past Raiwai (towerSite.ts): our own brick machines, no real makes or badges
  { id: 'excavator', kind: 'excavator', name: 'excavator', color: '#f2b705', ...MACHINE_SPOTS.excavator },
  { id: 'backhoe', kind: 'backhoe', name: 'backhoe loader', color: '#e9b630', ...MACHINE_SPOTS.backhoe },
  { id: 'dumper', kind: 'dumper', name: 'dump truck', color: '#f5c02e', ...MACHINE_SPOTS.dumper },
];

/** The pose number other players see while you drive vehicle `i` (after stand, seat, floor and swing). */
export const DRIVE_POSE = 4;
export const poseForVehicle = (i: number) => DRIVE_POSE + i;
export const vehicleForPose = (pose: number) => (pose >= DRIVE_POSE && pose < DRIVE_POSE + VEHICLES.length ? pose - DRIVE_POSE : -1);

// ── handling ───────────────────────────────────────────────────────────────
/** New speed after a step: throttle (-1..1) speeds up, the other way brakes hard, nothing rolls to a stop. */
export function nextSpeed(speed: number, throttle: number, d: VehicleDims, dt: number): number {
  let v = speed;
  if (throttle !== 0 && Math.sign(throttle) !== Math.sign(v) && Math.abs(v) > 0.2) v += throttle * d.accel * 2.6 * dt;
  else if (throttle !== 0) v += throttle * d.accel * dt;
  else v -= Math.sign(v) * Math.min(Math.abs(v), 3.5 * dt);
  return Math.max(-d.maxSpeed * 0.4, Math.min(d.maxSpeed, v));
}

/** The front wheels' angle for a steering input (-1 left .. 1 right): less lock at speed. Negative turns right. */
export function steerFor(input: number, speed: number, d: VehicleDims): number {
  return -input * 0.55 * (1 - Math.min(Math.abs(speed) / d.maxSpeed, 1) * 0.55);
}

/**
 * A vehicle that would touch something on its next step (from x, z to nx, nz): the step it can take instead, brushing past.
 * First straight on without the turn (its tail was swinging into the car beside it), then along the wall if it's only a
 * glancing touch. Null when it's really in the way.
 */
export function glance(x: number, z: number, yaw: number, nx: number, nz: number, hits: (x: number, z: number, yaw: number) => boolean): [number, number] | null {
  const dx = nx - x, dz = nz - z, go = Math.hypot(dx, dz);
  if (go < 1e-6) return null;
  for (const [ax, az] of [[dx, dz], [dx, 0], [0, dz]]) if (Math.hypot(ax, az) > go * 0.6 && !hits(x + ax, z + az, yaw)) return [x + ax, z + az];
  return null;
}

/** One step of the bicycle model: the new position and heading. Forward is (-sin yaw, -cos yaw). */
export function drive(x: number, z: number, yaw: number, speed: number, steer: number, d: VehicleDims, dt: number): [number, number, number] {
  const ny = yaw + (speed / d.base) * Math.tan(steer) * dt;
  return [x - Math.sin(ny) * speed * dt, z - Math.cos(ny) * speed * dt, ny];
}

/** Points along the vehicle's middle, each the centre of a circle of radius halfW: what bumps into things. */
export function bumpers(x: number, z: number, yaw: number, d: VehicleDims): [number, number][] {
  const o = d.halfL - d.halfW, fx = -Math.sin(yaw), fz = -Math.cos(yaw), n = Math.max(3, d.bumps ?? 3);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = o - (2 * o * i) / (n - 1);     // from the nose to the tail
    out.push([x + fx * t, z + fz * t]);
  }
  return out;
}

/** The vehicle's outline in plan, for collision.ts (its angle turns local x/z into world x/z). */
export function outline(x: number, z: number, yaw: number, d: VehicleDims) {
  return { cx: x, cz: z, hx: d.halfW, hz: d.halfL, angle: -yaw };
}

// ── models ─────────────────────────────────────────────────────────────────
// Built facing +z (it's easier to read), then turned round to face -z.
const P = 0.4, PL = 0.16, BRICK = 0.48;

function block(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, finish: Finish = 'gloss', r = 0.03) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), paint(color, { finish }));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function glowBlock(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.02, w / 3, h / 3, d / 3)), paint(color, { emissive: color, finish: 'gloss' }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

const studGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.07, 14);
/** Studs on top of a w × d (studs) part centred at (cx, cz), sitting on height y (drawn later, all at once: see finishModel). */
function studs(parent: THREE.Object3D, w: number, d: number, cx: number, y: number, cz: number, color: string) {
  const list: THREE.Matrix4[] = (parent.userData.studs ??= {})[color] ??= [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) list.push(new THREE.Matrix4().makeTranslation(cx + (i + 0.5) * P - (w * P) / 2, y + 0.035, cz + (j + 0.5) * P - (d * P) / 2));
}

/** Merge a group's meshes by material and its studs into one instanced mesh per colour: a handful of draw calls per vehicle. */
function compact(g: THREE.Group) {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const child of [...g.children]) {
    const m = child as THREE.Mesh;
    if (!m.isMesh || (m as THREE.Mesh & { isInstancedMesh?: boolean }).isInstancedMesh) continue;
    m.updateMatrix();
    let geo = m.geometry.clone().applyMatrix4(m.matrix);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    const mat = m.material as THREE.Material;
    (byMat.get(mat) ?? byMat.set(mat, []).get(mat)!).push(geo);
    g.remove(m);
  }
  for (const [mat, list] of byMat) {
    const merged = new THREE.Mesh(mergeGeometries(list), mat);
    merged.castShadow = !(mat as THREE.MeshStandardMaterial).transparent;
    merged.receiveShadow = true;
    g.add(merged);
  }
  joinColours(g);
  const studs = Object.entries((g.userData.studs ?? {}) as Record<string, THREE.Matrix4[]>), n = studs.reduce((k, [, list]) => k + list.length, 0);
  if (n) {
    const im = new THREE.InstancedMesh(studGeo, paint('#ffffff', { finish: 'gloss' }), n);
    let i = 0;
    for (const [color, list] of studs) { const c = new THREE.Color(color); for (const mx of list) { im.setMatrixAt(i, mx); im.setColorAt(i++, c); } }
    im.castShadow = true;
    g.add(im);
  }
  delete g.userData.studs;
}

function glassPane(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat());
  m.position.set(x, y, z);
  m.rotation.x = tilt;
  parent.add(m);
}
let glassM: THREE.MeshStandardMaterial | null = null;
const glassMat = () => (glassM ??= new THREE.MeshStandardMaterial({ color: '#bfe4ff', transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false }));

/** The moving parts of a site machine (all optional): the excavator's upper body, arm and bucket; the backhoe's loader arms and bucket; the dump truck's tipper and its load. */
export interface Rig { house?: THREE.Object3D; boom?: THREE.Object3D; stick?: THREE.Object3D; bucket?: THREE.Object3D; bed?: THREE.Object3D; load?: THREE.Object3D; scoop?: THREE.Object3D }

export interface VehicleModel {
  /** Placed at the vehicle's position and heading (pitch for slopes). */
  group: THREE.Group;
  rig?: Rig;
  /** Rolls a little in corners. */
  body: THREE.Group;
  wheels: THREE.Object3D[];
  steer: THREE.Object3D[];
  /** Gives back what the model made for itself (the bus's paint textures), when there is something to give back. */
  dispose?: () => void;
}

/** The small things that make a car look real: number plates front and back, wing mirrors, an exhaust. Body frame: +z is the front. */
function details(body: THREE.Object3D, o: { W: number; front: number; rear: number; frontY: number; rearY: number; mirrorY: number; mirrorZ: number; plate: string; exhaustY: number; dark?: string }) {
  const plate = new THREE.MeshStandardMaterial({
    map: canvasTexture(256, 64, (g, w, h) => { g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111827'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = '#111827'; g.font = 'bold 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.plate, w / 2, h / 2 + 2); }),
    roughness: 0.5,
  });
  for (const [z, y, turn] of [[o.front + 0.012, o.frontY, 0], [o.rear - 0.012, o.rearY, Math.PI]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), plate);
    m.position.set(0, y, z);
    m.rotation.y = turn;
    body.add(m);
  }
  const dark = o.dark ?? '#1e2126';
  for (const sx of [-1, 1]) {
    block(body, 0.16, 0.04, 0.05, dark, sx * (o.W / 2 + 0.07), o.mirrorY, o.mirrorZ, 'satin', 0.01);
    block(body, 0.07, 0.13, 0.17, dark, sx * (o.W / 2 + 0.16), o.mirrorY + 0.02, o.mirrorZ - 0.02, 'gloss', 0.02);
    block(body, 0.012, 0.1, 0.13, '#c9d6e3', sx * (o.W / 2 + 0.16), o.mirrorY + 0.02, o.mirrorZ - 0.115, 'gloss', 0.004).rotation.y = Math.PI / 2;
  }
  const pipe = new THREE.CylinderGeometry(0.045, 0.045, 0.22, 12);
  pipe.rotateX(Math.PI / 2);
  const ex = new THREE.Mesh(pipe, paint('#9aa1aa', { finish: 'metal' }));
  ex.position.set(0.55, o.exhaustY, o.rear - 0.06);
  body.add(ex);
}

/** Zane's supercars: our own low, wide roadster (no real make), engine behind the seats, a big wing. */
export function superModel(color: string, accent: string, plate: string): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const W = 5 * P, L = 12 * P, y0 = 0.28, yb = y0 + PL;
  const dark = '#17191e';
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  block(body, W, PL, L, dark, 0, y0 + PL / 2, 0, 'satin', 0.02);
  // the nose: low, sloping down to slim lights
  block(body, W, 0.24, 1.5, color, 0, yb + 0.12, L / 2 - 0.75);
  block(body, W - 0.08, 0.08, 1.45, color, 0, yb + 0.3, L / 2 - 0.85).rotation.x = 0.2;
  block(body, 0.3, 0.02, 1.2, accent, 0, yb + 0.35, L / 2 - 0.9, 'gloss', 0.005).rotation.x = 0.2;
  for (const sx of [-0.68, 0.68]) glowBlock(body, 0.4, 0.06, 0.04, '#fff6d6', sx, yb + 0.18, L / 2 + 0.01);
  block(body, 1.0, 0.1, 0.05, dark, 0, yb + 0.06, L / 2 + 0.01, 'satin', 0.01);
  block(body, W + 0.1, 0.05, 0.3, dark, 0, y0 + 0.03, L / 2 - 0.05, 'satin', 0.01);
  // side pods with air intakes
  for (const sx of [-1, 1]) {
    block(body, 0.42, 0.44, 2.6, color, sx * (W / 2 - 0.21), yb + 0.22, -0.3);
    studs(body, 1, 6, sx * (W / 2 - 0.21), yb + 0.44, -0.3, color);
    block(body, 0.04, 0.22, 0.62, dark, sx * (W / 2 + 0.005), yb + 0.2, -0.55, 'satin', 0.01);
    block(body, 0.02, 0.05, 2.4, accent, sx * (W / 2 + 0.012), yb + 0.36, -0.2, 'gloss', 0.004);
  }
  // seats, wheel and a swept windscreen
  for (const sx of [-0.4, 0.4]) {
    block(body, 0.5, 0.2, 0.5, dark, sx, yb + 0.1, -0.15, 'satin');
    block(body, 0.5, 0.55, 0.12, dark, sx, yb + 0.33, -0.45, 'satin').rotation.x = 0.15;
  }
  glassPane(body, W - 0.55, 0.36, 0.04, 0, yb + 0.46, 0.62, -0.75);
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 20), paint(dark, { finish: 'satin' }));
  sw.position.set(-0.4, yb + 0.34, 0.25);
  sw.rotation.x = -1.1;
  body.add(sw);
  // the engine behind the seats, with vents, and the wing
  block(body, W - 0.84, 0.34, 1.35, color, 0, yb + 0.33, -1.35);
  for (const z of [-0.95, -1.25, -1.55, -1.85]) block(body, W - 1.1, 0.03, 0.08, dark, 0, yb + 0.51, z, 'satin', 0.005);
  block(body, W, 0.32, 0.36, color, 0, yb + 0.16, -L / 2 + 0.18);
  for (const sx of [-0.55, 0.55]) block(body, 0.06, 0.34, 0.14, dark, sx, yb + 0.66, -L / 2 + 0.32, 'satin', 0.01);
  block(body, W - 0.1, 0.06, 0.42, accent, 0, yb + 0.85, -L / 2 + 0.3, 'gloss', 0.01);
  for (const sx of [-1, 1]) block(body, 0.04, 0.22, 0.46, accent, sx * (W / 2 - 0.07), yb + 0.78, -L / 2 + 0.3, 'gloss', 0.01);
  for (const sx of [-0.78, -0.42, 0.42, 0.78]) glowBlock(body, 0.24, 0.07, 0.04, '#e3262b', sx, yb + 0.25, -L / 2 - 0.01);
  for (const sx of [-0.6, -0.2, 0.2, 0.6]) block(body, 0.04, 0.14, 0.3, dark, sx, y0 + 0.05, -L / 2 + 0.1, 'satin', 0.01);
  details(body, { W, front: L / 2 + 0.03, rear: -L / 2, frontY: yb + 0.06, rearY: yb + 0.1, mirrorY: yb + 0.42, mirrorZ: 0.55, plate, exhaustY: y0 + 0.12 });
  addWheels(inner, wheels, steer, 0.36, 0.36, W / 2 - 0.02, 1.5, -1.45, '#2b2e35');
  return finishModel(inner, body, wheels, steer);
}

function finishModel(inner: THREE.Group, body: THREE.Group, wheels: THREE.Object3D[], steer: THREE.Object3D[]): VehicleModel {
  compact(body);
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  inner.rotation.y = Math.PI;   // built facing +z; the game's forward is -z
  group.add(inner);
  return { group, body, wheels, steer };
}

function addWheels(inner: THREE.Group, wheels: THREE.Object3D[], steer: THREE.Object3D[], r: number, w: number, x: number, zf: number, zr: number, rim: string) {
  for (const [sx, sz, front] of [[-x, zf, true], [x, zf, true], [-x, zr, false], [x, zr, false]] as const) {
    const wh = wheel(r, w, rim);
    wh.steer.position.set(sx, r, sz);
    inner.add(wh.steer);
    wheels.push(wh.spin);
    if (front) steer.push(wh.steer);
  }
}

/** The blue brick car from the LvTS videos: studded bonnet, round headlights, slatted grille, open top. */
export function carModel(color: string, plate = 'NQ 101'): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const W = 5 * P, L = 11 * P, y0 = 0.42, yb = y0 + PL;
  const grey = '#cfd3d8', dark = '#2b2e35';
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  block(body, W, PL, L, grey, 0, y0 + PL / 2, 0, 'gloss', 0.02);
  block(body, W, BRICK, 3.5 * P, color, 0, yb + BRICK / 2, L / 2 - 1.75 * P);
  studs(body, 5, 3, 0, yb + BRICK, L / 2 - 1.75 * P, color);
  block(body, 0.9, 0.28, 0.06, dark, 0, yb + 0.22, L / 2 + 0.01, 'satin', 0.02);
  for (let i = -3; i <= 3; i++) block(body, 0.04, 0.22, 0.03, '#565b64', i * 0.11, yb + 0.22, L / 2 + 0.05, 'satin', 0.01);
  for (const sx of [-0.7, 0.7]) {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20);
    g.rotateX(Math.PI / 2);
    const h = new THREE.Mesh(g, paint('#fff2b0', { emissive: '#fff2b0', finish: 'gloss' }));
    h.position.set(sx, yb + 0.24, L / 2 + 0.02);
    body.add(h);
  }
  block(body, W + 0.24, PL, 0.36, grey, 0, y0 + PL / 2, L / 2 + 0.1);
  for (const sx of [-1, 1]) {
    block(body, P, BRICK, 5.5 * P, color, sx * (W / 2 - P / 2), yb + BRICK / 2, -0.25 * P);
    studs(body, 1, 5, sx * (W / 2 - P / 2), yb + BRICK, -0.25 * P, color);
  }
  block(body, W, BRICK, 2 * P, color, 0, yb + BRICK / 2, -L / 2 + P);
  studs(body, 5, 2, 0, yb + BRICK, -L / 2 + P, color);
  for (const sx of [-0.75, 0.75]) glowBlock(body, 0.3, 0.14, 0.04, '#e3262b', sx, yb + 0.3, -L / 2 - 0.01);
  for (const sx of [-0.42, 0.42]) {
    block(body, 0.62, 0.3, 0.6, dark, sx, yb + 0.15, -0.35, 'satin');
    block(body, 0.62, 0.62, 0.14, dark, sx, yb + 0.35, -0.72, 'satin');
  }
  glassPane(body, W - 0.3, 0.46, 0.04, 0, yb + BRICK + 0.31, 0.6, -0.22);
  block(body, W - 0.1, 0.06, 0.08, grey, 0, yb + BRICK + 0.6, 0.5, 'gloss', 0.02);
  for (const s of [-1, 1]) block(body, 0.07, 0.6, 0.07, grey, s * (W / 2 - 0.08), yb + BRICK + 0.3, 0.57, 'gloss', 0.02).rotation.x = -0.22;
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 20), paint(dark, { finish: 'satin' }));
  sw.position.set(-0.42, yb + BRICK + 0.05, 0.28);
  sw.rotation.x = -1.0;
  body.add(sw);
  details(body, { W, front: L / 2 + 0.28, rear: -L / 2, frontY: y0 + PL / 2, rearY: yb + 0.12, mirrorY: yb + BRICK + 0.08, mirrorZ: 0.5, plate, exhaustY: y0 + 0.08 });
  addWheels(inner, wheels, steer, 0.36, 0.3, W / 2 - 0.05, 1.45, -1.45, '#d9dde2');
  return finishModel(inner, body, wheels, steer);
}

/** The LvTS twin-cab pickup: bull bar, sports bar, tray, chunky tyres, LvTS on the doors. */
export function pickupModel(color: string, livery: VehicleSpec['livery'] = {}, plate = 'NQ 202'): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const W = 5 * P, L = 13 * P, y0 = 0.6, yb = y0 + PL;
  const grey = '#8d939b', dark = '#1e2126';
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  const zCabF = 1.1, zCabR = -0.95, zFront = L / 2;
  block(body, W, PL, L, dark, 0, y0 + PL / 2, 0, 'satin', 0.02);
  block(body, W, BRICK, zFront - zCabF, color, 0, yb + BRICK / 2, (zFront + zCabF) / 2);
  studs(body, 5, 3, 0, yb + BRICK, (zFront + zCabF) / 2, color);
  block(body, 1.3, 0.34, 0.06, dark, 0, yb + 0.26, zFront + 0.01, 'satin', 0.02);
  for (const y of [0.18, 0.32]) block(body, 1.34, 0.05, 0.05, grey, 0, yb + y, zFront + 0.05, 'metal', 0.02);
  for (const sx of [-0.82, 0.82]) glowBlock(body, 0.3, 0.14, 0.05, '#fff6d6', sx, yb + 0.34, zFront + 0.01);
  for (const sx of [-0.35, 0.35]) block(body, 0.08, 0.62, 0.08, grey, sx, yb + 0.1, zFront + 0.32, 'metal');
  for (const y of [-0.1, 0.38]) block(body, W + 0.1, 0.08, 0.08, grey, 0, yb + y, zFront + 0.32, 'metal');
  const cabL = zCabF - zCabR, cabZ = (zCabF + zCabR) / 2;
  const decal = new THREE.MeshStandardMaterial({
    // the word on the doors, dark on a light truck so it shows
    map: canvasTexture(256, 72, (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); g.fillStyle = light(color) ? '#13254a' : '#fff'; g.font = 'bold 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(livery.decal ?? 'LvTS', w / 2, h / 2 + 2); }),
    roughness: 0.3,
  });
  for (const sx of [-1, 1]) {
    block(body, P, BRICK, cabL, color, sx * (W / 2 - P / 2), yb + BRICK / 2, cabZ);
    glassPane(body, 0.05, BRICK * 1.3, cabL - 0.3, sx * (W / 2 - 0.05), yb + BRICK * 1.65, cabZ);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.28), decal);
    d.position.set(sx * (W / 2 + 0.005), yb + BRICK / 2, cabZ + 0.2);
    d.rotation.y = sx * Math.PI / 2;
    body.add(d);
    block(body, 0.08, 0.18, 0.22, dark, sx * (W / 2 + 0.08), yb + BRICK + 0.12, zCabF - 0.1, 'satin', 0.02);
    block(body, 0.22, 0.06, 1.7, grey, sx * (W / 2 + 0.06), y0 - 0.05, cabZ, 'metal', 0.02);
  }
  glassPane(body, W - 0.2, BRICK * 1.3, 0.05, 0, yb + BRICK * 1.65, zCabF - 0.02, -0.18);
  glassPane(body, W - 0.2, BRICK * 1.3, 0.05, 0, yb + BRICK * 1.65, zCabR + 0.02);
  block(body, W, BRICK, P, color, 0, yb + BRICK / 2, zCabR + P / 2);
  for (const sx of [-1, 1]) for (const z of [zCabF - 0.08, zCabR + 0.08, cabZ]) block(body, 0.1, BRICK * 1.3, 0.1, color, sx * (W / 2 - 0.06), yb + BRICK * 1.65, z, 'gloss', 0.02);
  block(body, W, PL, cabL + 0.1, color, 0, yb + BRICK * 2.3 + PL / 2, cabZ - 0.05);
  studs(body, 5, 5, 0, yb + BRICK * 2.3 + PL, cabZ - 0.05, color);
  for (const z of [0.35, -0.5]) for (const sx of [-0.42, 0.42]) {
    block(body, 0.62, 0.28, 0.55, dark, sx, yb + 0.14, z, 'satin');
    block(body, 0.62, 0.6, 0.12, dark, sx, yb + 0.35, z - 0.33, 'satin');
  }
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 20), paint(dark, { finish: 'satin' }));
  sw.position.set(-0.42, yb + BRICK + 0.12, 0.85);
  sw.rotation.x = -1.0;
  body.add(sw);
  const trayL = zCabR + L / 2, trayZ = (zCabR - L / 2) / 2;
  block(body, W, PL, trayL, dark, 0, yb + PL / 2, trayZ, 'satin', 0.02);
  for (const sx of [-1, 1]) {
    block(body, P, BRICK, trayL, color, sx * (W / 2 - P / 2), yb + BRICK / 2, trayZ);
    studs(body, 1, Math.round(trayL / P), sx * (W / 2 - P / 2), yb + BRICK, trayZ, color);
  }
  block(body, W, BRICK, P, color, 0, yb + BRICK / 2, -L / 2 + P / 2);
  for (const sx of [-0.8, 0.8]) glowBlock(body, 0.22, 0.3, 0.04, '#e3262b', sx, yb + 0.25, -L / 2 - 0.01);
  for (const sx of [-0.85, 0.85]) block(body, 0.08, 0.7, 0.08, grey, sx, yb + BRICK + 0.35, zCabR - 0.3, 'metal');
  block(body, 1.78, 0.08, 0.08, grey, 0, yb + BRICK + 0.7, zCabR - 0.3, 'metal');
  block(body, W + 0.1, 0.16, 0.25, grey, 0, y0 - 0.02, -L / 2 - 0.08, 'metal');
  // stripes along both sides, nose to tail, below the windows
  (livery.stripes ?? []).forEach((c, i) => { for (const sx of [-1, 1]) block(body, 0.02, 0.07, L - 0.5, c, sx * (W / 2 + 0.013), yb + 0.07 + i * 0.075, -0.05, 'gloss', 0.004); });
  // door handles, plates, mirrors and an exhaust
  for (const sx of [-1, 1]) for (const z of [0.55, -0.4]) block(body, 0.03, 0.05, 0.18, grey, sx * (W / 2 + 0.015), yb + BRICK + 0.12, z, 'metal', 0.01);
  details(body, { W, front: zFront, rear: -L / 2, frontY: y0 + 0.02, rearY: yb + 0.12, mirrorY: yb + BRICK + 0.22, mirrorZ: zCabF - 0.15, plate, exhaustY: y0 - 0.05, dark });
  addWheels(inner, wheels, steer, 0.44, 0.38, W / 2 - 0.02, 1.75, -1.75, '#a7adb5');
  return finishModel(inner, body, wheels, steer);
}

/** A light colour (dark writing shows on it). */
function light(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
}

/** The Nasese bus: the very same model (and paint) as the one in Drive Suva. */
// the bus you decorated last at Monsta Autocare in Drive Suva, or the Nasese bus's own paint
export const nasesePaint = () => decoratedBus() ?? paintFor('nasese');
export function vehicleModel(s: VehicleSpec): VehicleModel {
  if (s.kind === 'excavator') return excavatorModel(s.color);
  if (s.kind === 'backhoe') return backhoeModel(s.color);
  if (s.kind === 'dumper') return dumperModel(s.color);
  if (s.kind === 'bus') return busModel('local', nasesePaint(), { wide: 1024 });
  if (s.kind === 'super') return superModel(s.color, s.accent ?? '#111827', s.plate ?? 'NQ 777');
  return s.kind === 'pickup' ? pickupModel(s.color, s.livery, s.plate) : carModel(s.color, s.plate);
}

// ── the site machines ─────────────────────────────────────────────────────
// Built facing +z like the rest, our own designs in the brick look (yellow, as site machines are).

/** A group at a pivot, for a moving part. */
function pivot(parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** One track: the dark belt with its tread blocks, wheels inside. */
function track(parent: THREE.Object3D, x: number, len: number) {
  const dark = '#24262b';
  block(parent, 0.7, 0.78, len, dark, x, 0.42, 0, 'satin', 0.18);
  for (let k = 0; k < Math.floor(len / 0.32); k++) block(parent, 0.74, 0.06, 0.16, '#3a3d44', x, 0.83, -len / 2 + 0.16 + k * 0.32, 'satin', 0.01);
  for (const z of [-len / 2 + 0.4, -len / 4, 0, len / 4, len / 2 - 0.4]) {
    const g = new THREE.CylinderGeometry(0.24, 0.24, 0.74, 16);
    g.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, paint('#6b7078', { finish: 'metal' }));
    m.position.set(x, 0.36, z);
    parent.add(m);
  }
}

/** The excavator: tracks, a turning upper body with the cab on the left, the boom, the stick and the bucket. */
export function excavatorModel(color: string): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const dark = '#2b2e35';
  for (const sx of [-1.1, 1.1]) track(body, sx, 4.4);
  block(body, 1.6, 0.4, 3.0, dark, 0, 0.75, 0, 'satin', 0.05);
  // the upper body turns on the tracks (rig.house)
  const house = pivot(body, 0, 0.95, 0);
  block(house, 2.7, 0.28, 3.2, dark, 0, 0.14, -0.1, 'satin', 0.05);
  block(house, 2.6, 1.15, 2.2, color, 0.15, 0.85, -0.6);
  studs(house, 6, 5, 0.15, 1.42, -0.6, color);
  block(house, 2.6, 0.9, 0.55, '#3a3d44', 0, 0.72, -1.85, 'satin');   // counterweight
  block(house, 0.12, 0.7, 0.12, '#8b9098', 0.8, 1.75, -1.0, 'metal', 0.02);   // exhaust
  // the cab, on the left (seen from the seat)
  block(house, 1.05, 1.55, 1.35, dark, -0.78, 1.05, 0.7, 'satin', 0.05);
  glassPane(house, 0.9, 0.9, 0.04, -0.78, 1.35, 1.39);
  for (const sx of [-1.31, -0.25]) glassPane(house, 0.04, 0.8, 1.0, sx, 1.35, 0.72);
  block(house, 1.1, 0.08, 1.4, color, -0.78, 1.86, 0.7);
  // boom, stick and bucket (rig.boom, rig.stick, rig.bucket): each turns about x at its own pivot
  const boom = pivot(house, 0.35, 1.25, 0.95);
  block(boom, 0.46, 0.5, 3.4, color, 0, 0, 1.7);
  block(boom, 0.12, 0.12, 2.0, '#c7ccd3', -0.3, 0.2, 1.2, 'metal', 0.03);   // the boom's ram
  const stick = pivot(boom, 0, 0, 3.4);
  block(stick, 0.38, 0.42, 2.5, color, 0, 0, 1.25);
  block(stick, 0.1, 0.1, 1.6, '#c7ccd3', 0, 0.28, 0.9, 'metal', 0.03);
  const bucket = pivot(stick, 0, 0, 2.5);
  block(bucket, 0.95, 0.12, 0.75, '#3a3d44', 0, -0.35, 0.3, 'satin', 0.03);
  block(bucket, 0.95, 0.75, 0.12, '#3a3d44', 0, -0.05, -0.05, 'satin', 0.03);
  for (const sx of [-0.45, 0.45]) block(bucket, 0.06, 0.6, 0.7, '#3a3d44', sx, -0.08, 0.3, 'satin', 0.02);
  for (let k = -2; k <= 2; k++) block(bucket, 0.1, 0.08, 0.16, '#8b9098', k * 0.19, -0.38, 0.72, 'metal', 0.02);
  const scoop = block(bucket, 0.8, 0.3, 0.55, '#6b4a2b', 0, -0.18, 0.32, 'matte', 0.1);   // a bucketful of soil (rig.scoop)
  scoop.visible = false;
  // a warning light
  glowBlock(house, 0.16, 0.16, 0.16, '#f97316', -0.78, 1.97, 0.5);
  const m = finishModel(inner, body, [], []);
  m.rig = { house, boom, stick, bucket, scoop };
  return m;
}

/** The backhoe loader: big back wheels, small front ones, the cab in the middle, a loader bucket in front and a folded digging arm behind. */
export function backhoeModel(color: string): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  const dark = '#2b2e35';
  block(body, 1.7, 0.5, 5.0, dark, 0, 0.95, 0, 'satin', 0.05);
  block(body, 1.5, 1.0, 1.9, color, 0, 1.55, 1.35);            // the bonnet
  studs(body, 3, 4, 0, 2.05, 1.35, color);
  block(body, 1.3, 0.5, 0.08, dark, 0, 1.5, 2.31, 'satin', 0.02);  // grille
  for (const sx of [-0.45, 0.45]) glowBlock(body, 0.22, 0.14, 0.04, '#fff2b0', sx, 1.85, 2.32);
  block(body, 0.14, 0.9, 0.14, '#8b9098', 0.5, 2.35, 1.7, 'metal', 0.03);   // exhaust
  // the cab: a roof on posts, glass all round
  block(body, 2.0, 0.3, 2.0, color, 0, 1.35, -0.3);
  block(body, 2.1, 0.12, 2.1, color, 0, 3.15, -0.3);
  for (const [sx, sz] of [[-0.95, 0.62], [0.95, 0.62], [-0.95, -1.22], [0.95, -1.22]]) block(body, 0.1, 1.65, 0.1, dark, sx, 2.32, sz, 'satin', 0.02);
  glassPane(body, 1.8, 1.4, 0.04, 0, 2.3, 0.64);
  for (const sx of [-0.97, 0.97]) glassPane(body, 0.04, 1.4, 1.75, sx, 2.3, -0.3);
  glowBlock(body, 0.16, 0.16, 0.16, '#f97316', 0.6, 3.29, -0.3);
  // the folded digging arm at the back (it doesn't dig: the loader does the work)
  block(body, 1.8, 0.4, 0.4, color, 0, 1.2, -2.55);
  const arm = new THREE.Group();
  arm.position.set(0, 1.4, -2.7);
  arm.rotation.x = -1.2;
  body.add(arm);
  block(arm, 0.36, 0.42, 2.6, color, 0, 0, -1.3);
  block(arm, 0.3, 0.36, 1.6, color, 0, -0.45, -2.3);
  block(arm, 0.7, 0.5, 0.45, '#3a3d44', 0, -0.95, -2.9, 'satin');
  // the loader (rig.boom: both arms; rig.bucket: the bucket), turning about x at the cab's front
  const boom = pivot(body, 0, 1.55, 0.6);
  const armIn = new THREE.Group();
  armIn.rotation.x = 0.38;
  boom.add(armIn);
  for (const sx of [-1.0, 1.0]) block(armIn, 0.18, 0.3, 3.3, color, sx, 0, 1.65);
  block(armIn, 2.15, 0.16, 0.16, color, 0, 0, 2.6);
  const bucket = pivot(armIn, 0, 0, 3.3);
  bucket.rotation.x = -0.38;
  block(bucket, 2.4, 0.12, 0.85, color, 0, -0.35, 0.3, 'gloss', 0.03);
  block(bucket, 2.4, 0.8, 0.12, color, 0, 0.0, -0.08, 'gloss', 0.03);
  for (const sx of [-1.16, 1.16]) block(bucket, 0.08, 0.62, 0.8, color, sx, -0.08, 0.3, 'gloss', 0.02);
  block(bucket, 2.4, 0.06, 0.12, '#8b9098', 0, -0.4, 0.74, 'metal', 0.02);
  const scoop = block(bucket, 2.1, 0.32, 0.6, '#9aa0a6', 0, -0.17, 0.32, 'matte', 0.1);   // a bucketful of gravel
  scoop.visible = false;
  addWheels(inner, wheels, steer, 0.5, 0.42, 0.95, 1.55, -1.25, color);
  // the big back wheels replace the small ones at the back
  for (let k = 2; k < 4; k++) { const w = wheels[k].parent!; w.scale.setScalar(0.72 / 0.5); w.position.y = 0.72; }
  const m = finishModel(inner, body, wheels, steer);
  m.rig = { boom, bucket, scoop };
  return m;
}

/** The dump truck: a yellow cab, a black chassis, and a tipper that lifts at the front to tip its load out the back. */
export function dumperModel(color: string): VehicleModel {
  const inner = new THREE.Group(), body = new THREE.Group();
  inner.add(body);
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  const dark = '#1f2228', orange = '#f08c1a';
  block(body, 1.8, 0.55, 6.6, dark, 0, 1.05, -0.1, 'satin', 0.05);
  // the cab and its bonnet
  block(body, 2.4, 1.45, 1.6, color, 0, 2.05, 2.35);
  block(body, 2.3, 0.9, 1.0, color, 0, 1.75, 3.35);
  studs(body, 5, 2, 0, 2.2, 3.35, color);
  block(body, 2.6, 0.45, 0.45, orange, 0, 0.95, 3.85);   // bumper
  block(body, 1.4, 0.5, 0.06, dark, 0, 1.75, 3.86, 'satin', 0.02);
  for (const sx of [-0.85, 0.85]) glowBlock(body, 0.26, 0.16, 0.04, '#fff2b0', sx, 1.85, 3.86);
  glassPane(body, 2.2, 0.75, 0.04, 0, 2.4, 3.16);
  for (const sx of [-1.21, 1.21]) glassPane(body, 0.04, 0.7, 1.1, sx, 2.4, 2.45);
  block(body, 2.5, 0.12, 1.7, color, 0, 2.83, 2.35);
  glowBlock(body, 0.18, 0.18, 0.18, '#f97316', 0, 2.98, 2.6);
  block(body, 0.8, 0.6, 1.2, '#8b9098', 1.15, 1.2, 0.6, 'metal', 0.05);   // fuel tank
  for (const sx of [-0.9, 0.9]) glowBlock(body, 0.18, 0.12, 0.04, '#e3262b', sx, 1.0, -3.42);
  // the tipper (rig.bed) turns about its back edge; the load (rig.load) shows when it's full
  const bed = pivot(body, 0, 1.4, -3.2);
  block(bed, 2.6, 0.16, 4.9, color, 0, 0.08, 2.45, 'gloss', 0.03);
  for (const sx of [-1.25, 1.25]) {
    block(bed, 0.12, 1.3, 4.9, color, sx, 0.8, 2.45, 'gloss', 0.03);
    for (const z of [0.9, 1.9, 2.9, 3.9]) block(bed, 0.06, 1.2, 0.14, orange, sx * 1.04, 0.8, z, 'gloss', 0.01);
  }
  block(bed, 2.6, 1.7, 0.14, color, 0, 1.0, 4.85, 'gloss', 0.03);
  block(bed, 2.6, 0.12, 0.9, color, 0, 1.85, 5.2, 'gloss', 0.03);   // the canopy over the cab
  const load = new THREE.Group();
  bed.add(load);
  block(load, 2.3, 0.7, 4.4, '#6b4a2b', 0, 1.0, 2.45, 'matte', 0.3);
  block(load, 1.6, 0.45, 3.0, '#7a5632', 0, 1.5, 2.6, 'matte', 0.2);
  load.visible = false;
  addWheels(inner, wheels, steer, 0.7, 0.55, 1.0, 2.3, -1.6, '#8b9098');
  const m = finishModel(inner, body, wheels, steer);
  m.rig = { bed, load };
  return m;
}

// ── moving the machines' parts ─────────────────────────────────────────────
/** The parts' angles (rad, about x unless said) at one moment of a job: digging, scooping or tipping. */
export interface RigPose { boom: number; stick: number; bucket: number; swing: number; bed: number; full: boolean }
const REST: Record<'excavator' | 'backhoe' | 'dumper', RigPose> = {
  excavator: { boom: -0.45, stick: 1.25, bucket: 0.5, swing: 0, bed: 0, full: false },
  backhoe: { boom: 0, stick: 0, bucket: 0, swing: 0, bed: 0, full: false },
  dumper: { boom: 0, stick: 0, bucket: 0, swing: 0, bed: 0, full: false },
};
// keyframes: [time 0..1, pose]; `swing` is 0 (facing the heap) to 1 (facing the truck)
const KEYS: Record<'excavator' | 'backhoe' | 'dumper', [number, Partial<RigPose>][]> = {
  excavator: [[0, REST.excavator], [0.25, { boom: 0.08, stick: 0.55, bucket: -0.35 }], [0.45, { boom: 0.12, stick: 1.3, bucket: 1.25, full: true }],
    [0.65, { boom: -0.6, stick: 1.15, bucket: 1.25, swing: 1, full: true }], [0.8, { boom: -0.55, stick: 0.85, bucket: -0.7, swing: 1 }], [1, REST.excavator]],
  backhoe: [[0, REST.backhoe], [0.3, { boom: 0.3, bucket: -0.45 }], [0.5, { boom: 0.3, bucket: 0.65, full: true }], [0.75, { boom: -0.75, bucket: 0.65, full: true }], [0.88, { boom: -0.75, bucket: -0.9 }], [1, REST.backhoe]],
  dumper: [[0, REST.dumper], [0.35, { bed: -0.9, full: true }], [0.5, { bed: -0.9 }], [0.7, { bed: -0.9 }], [1, REST.dumper]],
};

/** Where a machine's parts are `t` (0 to 1) into its job, or at rest (t < 0). Smooth between the keyframes. */
export function rigPose(kind: 'excavator' | 'backhoe' | 'dumper', t: number): RigPose {
  const rest = REST[kind];
  if (t < 0 || t >= 1) return { ...rest };
  const keys = KEYS[kind].map(([k, p]) => [k, { ...rest, swing: 0, full: false, ...p }] as const);
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [ta, a] = keys[i], [tb, b] = keys[i + 1];
  const u = Math.min(1, Math.max(0, (t - ta) / (tb - ta))), e = u * u * (3 - 2 * u);
  const mix = (x: number, y: number) => x + (y - x) * e;
  return { boom: mix(a.boom, b.boom), stick: mix(a.stick, b.stick), bucket: mix(a.bucket, b.bucket), swing: mix(a.swing, b.swing), bed: mix(a.bed, b.bed), full: e < 0.5 ? a.full : b.full };
}

/** Put a machine's parts in a pose. `swingTo`: how far the excavator's upper body turns at swing 1 (toward the truck); `loaded`: the dump truck's load (0 to 1). */
export function applyRig(m: VehicleModel, kind: VehicleKind, pose: RigPose, swingTo = 0, loaded = 0) {
  const r = m.rig;
  if (!r) return;
  if (r.house) r.house.rotation.y = pose.swing * swingTo;
  if (r.boom) r.boom.rotation.x = pose.boom;
  if (r.stick) r.stick.rotation.x = pose.stick;
  if (r.bucket) r.bucket.rotation.x = kind === 'backhoe' ? -0.38 + pose.bucket : pose.bucket;
  if (r.scoop) r.scoop.visible = pose.full;
  if (r.bed) r.bed.rotation.x = pose.bed;
  if (r.load) { r.load.visible = loaded > 0 && pose.bed > -0.55; r.load.scale.set(1, Math.max(0.35, loaded), 1); }
}
