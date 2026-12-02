// The LvTS Workshop: a small 3D diorama of the LvTS repair workshop in Raiwai
// at sunset, built in code (no model files to download). Shown at the top of
// the Home page, loaded only after the page has appeared (WorkshopHero.tsx).
//
// Things you can tap are listed in spots.ts. Each one is a group here, with an
// invisible box around it so it's easy to hit on a phone. The camera eases in,
// sways a little, follows a sideways drag and moves closer to whatever you tap.
// When the scene is off screen or the tab is hidden, nothing is drawn.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SpotId } from './spots';
import * as T from './textures';

export interface ScreenSpot { id: SpotId; x: number; y: number; visible: boolean }

export interface WorkshopEvents {
  onHover?: (id: SpotId | null) => void;
  /** Someone tapped a thing in the scene (or empty space: null). */
  onSelect?: (id: SpotId | null) => void;
  /** Where each tappable thing is on screen, every frame (CSS pixels in the canvas). */
  onFrame?: (spots: ScreenSpot[]) => void;
  onContextLost?: () => void;
}

export interface WorkshopOptions {
  /** Phones and small devices: lower resolution, 30 frames a second, cheaper shadows. */
  lowPower: boolean;
  /** Visitor asked for less motion: no fly-in, no swaying, no floating dust. */
  reducedMotion: boolean;
}

// ---------------------------------------------------------------- building kit

const geos = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geos.get(key);
  if (!g) { g = make(); geos.set(key, g); }
  return g;
}

function roundedBox(w: number, h: number, d: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2, d / 2) * 0.96;
  if (rr < 0.004) return geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
  return geo(`r${w}|${h}|${d}|${rr}`, () => new RoundedBoxGeometry(w, h, d, 2, rr));
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
type Look = string | THREE.Material;
function paint(color: string, rough = 0.72, metal = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}`;
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); mats.set(key, m); }
  return m;
}
const asMat = (look: Look) => (typeof look === 'string' ? paint(look) : look);

/** A material that glows (its own copy, so it can pulse on its own). */
const glow = (color: string, intensity = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });

/** A screen: the picture glows, nothing else shows. */
const screen = (tex: THREE.Texture, intensity = 1) =>
  new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: intensity, roughness: 0.35 });

function add<M extends THREE.Object3D>(p: THREE.Object3D, m: M, x: number, y: number, z: number): M {
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
function box(p: THREE.Object3D, w: number, h: number, d: number, look: Look, x: number, y: number, z: number, r = 0.03) {
  return add(p, new THREE.Mesh(roundedBox(w, h, d, r), asMat(look)), x, y, z);
}
function cyl(p: THREE.Object3D, rt: number, rb: number, h: number, look: Look, x: number, y: number, z: number, seg = 24) {
  return add(p, new THREE.Mesh(geo(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), asMat(look)), x, y, z);
}
function ball(p: THREE.Object3D, r: number, look: Look, x: number, y: number, z: number, seg = 16) {
  return add(p, new THREE.Mesh(geo(`s${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.75))), asMat(look)), x, y, z);
}
function plane(p: THREE.Object3D, w: number, h: number, look: Look, x: number, y: number, z: number) {
  const m = add(p, new THREE.Mesh(geo(`p${w}|${h}`, () => new THREE.PlaneGeometry(w, h)), asMat(look)), x, y, z);
  m.userData.noShadow = true;
  return m;
}
function group(p: THREE.Object3D, x: number, y: number, z: number, yaw = 0) {
  const g = add(p, new THREE.Group(), x, y, z);
  g.rotation.y = yaw;
  return g;
}

// ---------------------------------------------------------------- the scene

const WOOD = '#a8693e';
const WOOD_DARK = '#5b3b24';
const NAVY = '#1e3a8a';
const CREAM = '#fff4e2';

interface Moving {
  cctvPan: THREE.Object3D;
  cctvLed: THREE.MeshStandardMaterial;
  neuron: THREE.MeshStandardMaterial[];
  ps5Light: THREE.MeshStandardMaterial;
  fronds: THREE.Object3D;
  dust: THREE.Points | null;
}

function buildWorld(scene: THREE.Scene, withDust: boolean): { spots: Map<SpotId, THREE.Group>; moving: Moving } {
  const spots = new Map<SpotId, THREE.Group>();
  const spot = (id: SpotId, x: number, y: number, z: number, yaw = 0) => {
    const g = group(scene, x, y, z, yaw);
    g.name = id;
    spots.set(id, g);
    return g;
  };

  // Base, floor and the yard.
  const floorTex = T.floorTexture();
  box(scene, 6.2, 0.14, 5.4, new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78 }), 0, -0.07, 0, 0.02);
  box(scene, 3.9, 0.14, 5.4, '#86c46f', 5.05, -0.07, 0, 0.02);
  box(scene, 10.1, 0.5, 5.4, '#6b4a33', 1.95, -0.39, 0, 0.05);
  box(scene, 10.14, 0.12, 5.44, '#4a3222', 1.95, -0.6, 0, 0.05);

  // Walls, skirting and the wooden caps on top.
  box(scene, 6.2, 3.2, 0.2, '#eef2f8', 0, 1.6, -2.6, 0.02);
  box(scene, 0.2, 3.2, 5.4, '#dfe7f3', -3.0, 1.6, 0, 0.02);
  box(scene, 6.0, 0.16, 0.04, NAVY, 0.1, 0.08, -2.48, 0.01);
  box(scene, 0.04, 0.16, 5.2, NAVY, -2.88, 0.08, 0.1, 0.01);
  box(scene, 6.3, 0.08, 0.3, WOOD, 0, 3.24, -2.6, 0.02);
  box(scene, 0.3, 0.08, 5.5, WOOD, -3.0, 3.24, 0, 0.02);

  // The window: sunset over Suva harbour.
  const view = new THREE.MeshBasicMaterial({ map: T.windowTexture(), toneMapped: false });
  plane(scene, 1.4, 1.0, view, -1.7, 1.95, -2.495);
  for (const y of [2.49, 1.41]) box(scene, 1.56, 0.08, 0.08, CREAM, -1.7, y, -2.46, 0.02);
  for (const x of [-2.44, -0.96]) box(scene, 0.08, 1.08, 0.08, CREAM, x, 1.95, -2.46, 0.02);
  box(scene, 0.04, 1.0, 0.05, CREAM, -1.7, 1.95, -2.47, 0.01);
  box(scene, 1.4, 0.04, 0.05, CREAM, -1.7, 1.95, -2.47, 0.01);
  box(scene, 1.7, 0.06, 0.22, WOOD, -1.7, 1.37, -2.41, 0.02);
  cyl(scene, 0.07, 0.055, 0.1, '#e07a5f', -1.2, 1.45, -2.42);
  ball(scene, 0.07, '#4f9d5d', -1.2, 1.53, -2.42, 12).scale.set(1, 0.8, 1);

  // Pegboard with tools, and the LvTS sign above it.
  const peg = new THREE.MeshStandardMaterial({ map: T.pegboardTexture(), roughness: 0.85 });
  box(scene, 2.9, 1.0, 0.04, peg, 1.3, 1.72, -2.48, 0.01);
  cyl(scene, 0.032, 0.032, 0.15, '#e11d48', 0.15, 1.96, -2.44, 12);
  cyl(scene, 0.008, 0.008, 0.2, '#c0c7cf', 0.15, 1.79, -2.44, 8);
  cyl(scene, 0.032, 0.032, 0.15, '#f59e0b', 0.33, 1.96, -2.44, 12);
  cyl(scene, 0.008, 0.008, 0.16, '#c0c7cf', 0.33, 1.81, -2.44, 8);
  box(scene, 0.03, 0.32, 0.02, '#2563eb', 0.62, 1.8, -2.44, 0.01).rotation.z = 0.2;
  box(scene, 0.03, 0.32, 0.02, '#2563eb', 0.72, 1.8, -2.44, 0.01).rotation.z = -0.2;
  box(scene, 0.04, 0.36, 0.03, WOOD, 1.02, 1.76, -2.44, 0.01);
  box(scene, 0.2, 0.07, 0.05, '#64748b', 1.02, 1.96, -2.44, 0.015);
  add(scene, new THREE.Mesh(geo('coil', () => new THREE.TorusGeometry(0.1, 0.022, 8, 28)), paint('#f97316')), 1.45, 1.82, -2.44);
  box(scene, 0.17, 0.26, 0.04, '#f59e0b', 1.9, 1.76, -2.44, 0.02);
  box(scene, 0.12, 0.07, 0.01, '#1f2937', 1.9, 1.83, -2.418, 0.004);
  ball(scene, 0.03, '#334155', 1.9, 1.7, -2.42, 10);
  box(scene, 0.28, 0.18, 0.03, '#0f766e', 2.4, 1.86, -2.44, 0.01);
  box(scene, 0.22, 0.03, 0.035, '#fbbf24', 2.4, 1.86, -2.43, 0.005);
  box(scene, 1.9, 0.5, 0.06, '#0f1d4a', 1.3, 2.62, -2.47, 0.03);
  const signTex = T.signTexture();
  plane(scene, 1.84, 0.46, new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.5 }), 1.3, 2.62, -2.437);

  // Workbench with a shelf of boxes underneath.
  box(scene, 3.3, 0.08, 0.95, WOOD, 1.3, 0.94, -1.98, 0.02);
  for (const x of [-0.25, 2.85]) for (const z of [-2.38, -1.58]) box(scene, 0.08, 0.9, 0.08, WOOD_DARK, x, 0.45, z, 0.015);
  box(scene, 3.1, 0.04, 0.8, '#94603a', 1.3, 0.28, -1.98, 0.01);
  box(scene, 0.5, 0.32, 0.5, '#c9a06c', 0.3, 0.46, -2.0, 0.02);
  box(scene, 0.06, 0.322, 0.502, '#e8d4ad', 0.3, 0.46, -2.0, 0.005);
  box(scene, 0.4, 0.26, 0.45, '#bf935f', 0.9, 0.43, -1.95, 0.02);
  box(scene, 0.45, 0.2, 0.35, '#3f4a5a', 2.2, 0.4, -2.05, 0.02);
  box(scene, 1.0, 0.01, 0.6, '#2f7d5b', 0.95, 0.985, -1.95, 0.004);

  // Pendant lamp over the bench, hung from a rafter.
  box(scene, 0.14, 0.14, 1.9, '#8b5a35', 2.6, 3.13, -1.65, 0.02);
  cyl(scene, 0.008, 0.008, 0.62, '#1f2937', 2.6, 2.76, -1.3, 6);
  const shade = cyl(scene, 0.07, 0.24, 0.2, new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.5, side: THREE.DoubleSide }), 2.6, 2.36, -1.3, 28);
  shade.geometry = geo('shade', () => new THREE.CylinderGeometry(0.07, 0.24, 0.2, 28, 1, true));
  const bulb = ball(scene, 0.065, glow('#ffd59a', 3), 2.6, 2.27, -1.3, 14);
  bulb.userData.noShadow = true;

  // ---- Tappable: the toolbox (Free Tools).
  const tools = spot('tools', 0.1, 0.99, -2.05, 0.25);
  box(tools, 0.5, 0.22, 0.26, '#dc3f2e', 0, 0.11, 0, 0.03);
  box(tools, 0.52, 0.07, 0.28, '#b8321f', 0, 0.255, 0, 0.03);
  box(tools, 0.3, 0.03, 0.04, '#1f2937', 0, 0.34, 0, 0.012);
  for (const x of [-0.14, 0.14]) box(tools, 0.03, 0.06, 0.03, '#1f2937', x, 0.305, 0, 0.01);
  for (const x of [-0.15, 0.15]) box(tools, 0.05, 0.06, 0.012, '#d1d5db', x, 0.22, 0.136, 0.004);
  const sd = cyl(tools, 0.022, 0.022, 0.12, '#2563eb', 0.05, 0.02, 0.26, 10);
  sd.rotation.z = Math.PI / 2;
  const tip = cyl(tools, 0.006, 0.006, 0.14, '#c0c7cf', 0.18, 0.02, 0.26, 6);
  tip.rotation.z = Math.PI / 2;

  // ---- Tappable: the laptop (PC & laptop repair).
  const laptop = spot('laptop', 0.95, 0.99, -1.9, 0.3);
  box(laptop, 0.6, 0.03, 0.4, '#a3acb6', 0, 0.015, 0, 0.012);
  box(laptop, 0.5, 0.004, 0.2, '#1f2937', 0, 0.031, 0.03, 0);
  box(laptop, 0.16, 0.003, 0.08, '#8c96a0', 0, 0.031, 0.15, 0);
  const lid = group(laptop, 0, 0.03, -0.195);
  lid.rotation.x = -0.28;
  box(lid, 0.6, 0.4, 0.02, '#a3acb6', 0, 0.2, 0, 0.01);
  plane(lid, 0.54, 0.34, screen(T.laptopTexture(), 0.95), 0, 0.21, 0.0105);

  // ---- Tappable: Loma on a tablet.
  const loma = spot('loma', 1.72, 0.99, -2.05, 0.12);
  box(loma, 0.2, 0.02, 0.16, '#334155', 0, 0.01, 0, 0.008);
  box(loma, 0.03, 0.24, 0.02, '#334155', 0, 0.12, -0.07, 0.008).rotation.x = 0.35;
  const tablet = group(loma, 0, 0.02, 0.03);
  tablet.rotation.x = -0.22;
  box(tablet, 0.3, 0.4, 0.022, '#0f172a', 0, 0.21, 0, 0.02);
  plane(tablet, 0.27, 0.37, screen(T.lomaTexture(), 0.9), 0, 0.21, 0.0115);

  // ---- Tappable: the PS5 and its controller.
  const ps5 = spot('ps5', 2.45, 0.99, -2.02, 0.35);
  cyl(ps5, 0.1, 0.11, 0.025, '#111318', 0, 0.0125, 0, 20);
  box(ps5, 0.08, 0.5, 0.3, '#15171c', 0, 0.28, 0, 0.02);
  const white = paint('#f5f6f8', 0.4);
  box(ps5, 0.03, 0.56, 0.36, white, 0.065, 0.3, 0, 0.03).rotation.z = -0.05;
  box(ps5, 0.03, 0.56, 0.36, white, -0.065, 0.3, 0, 0.03).rotation.z = 0.05;
  const ps5Light = glow('#60a5fa', 1.8);
  for (const x of [-0.042, 0.042]) box(ps5, 0.008, 0.48, 0.008, ps5Light, x, 0.29, 0.152, 0).userData.noShadow = true;
  const pad = group(ps5, -0.32, 0.0, 0.36, 0.5);
  box(pad, 0.17, 0.05, 0.1, white, 0, 0.025, 0, 0.024);
  for (const x of [-0.07, 0.07]) ball(pad, 0.035, white, x, 0.022, 0.03, 10).scale.set(1, 0.8, 1.2);
  box(pad, 0.07, 0.008, 0.045, '#15171c', 0, 0.052, -0.01, 0.003);

  // ---- The shelf on the left wall.
  box(scene, 0.38, 0.05, 2.6, WOOD, -2.7, 1.62, -0.75, 0.015);
  for (const z of [-1.9, 0.4]) box(scene, 0.3, 0.16, 0.03, WOOD_DARK, -2.75, 1.52, z, 0.01);

  // ---- Tappable: a glowing neuron in a jar (Neuron Lab).
  const neuron = spot('neuron', -2.7, 1.645, -1.55);
  const jar = cyl(neuron, 0.13, 0.13, 0.34, new THREE.MeshStandardMaterial({ color: '#d7f3ff', transparent: true, opacity: 0.25, roughness: 0.08, depthWrite: false }), 0, 0.17, 0, 32);
  jar.userData.noShadow = true;
  cyl(neuron, 0.14, 0.14, 0.05, '#d4a017', 0, 0.365, 0, 28);
  cyl(neuron, 0.14, 0.14, 0.03, '#d4a017', 0, 0.015, 0, 28);
  const core = glow('#2dd4bf', 2.2);
  const tips = glow('#99f6e4', 1.6);
  ball(neuron, 0.05, core, 0, 0.18, 0, 16).userData.noShadow = true;
  const arms: [number, number, number][] = [[1, 0.6, 0.2], [-0.8, 0.7, 0.4], [0.3, 0.8, -0.9], [-0.5, -0.2, -0.8], [0.9, -0.3, 0.6], [0.1, -1, 0.1]];
  for (const [ax, ay, az] of arms) {
    const dir = new THREE.Vector3(ax, ay, az).normalize();
    const len = ay < -0.9 ? 0.13 : 0.085;
    const arm = cyl(neuron, 0.006, 0.01, len, core, 0, 0.18, 0, 6);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    arm.position.addScaledVector(dir, len / 2);
    arm.userData.noShadow = true;
    ball(neuron, 0.016, tips, dir.x * len, 0.18 + dir.y * len, dir.z * len, 8).userData.noShadow = true;
  }

  // ---- Tappable: the brick truck (Noqublox).
  const truck = spot('noqublox', -2.7, 1.645, -0.72);
  box(truck, 0.22, 0.04, 0.5, '#4b5563', 0, 0.075, 0, 0.008);
  box(truck, 0.22, 0.06, 0.26, '#d83a2f', 0, 0.125, -0.1, 0.01);
  for (const x of [-0.09, 0.09]) box(truck, 0.04, 0.08, 0.26, '#f2b705', x, 0.195, -0.1, 0.008);
  box(truck, 0.22, 0.08, 0.04, '#f2b705', 0, 0.195, -0.21, 0.008);
  box(truck, 0.22, 0.2, 0.16, '#2f5fd0', 0, 0.2, 0.13, 0.012);
  box(truck, 0.2, 0.07, 0.01, '#1e293b', 0, 0.24, 0.212, 0);
  for (const x of [-0.112, 0.112]) box(truck, 0.006, 0.07, 0.1, '#1e293b', x, 0.24, 0.13, 0);
  for (const x of [-0.05, 0.05]) for (const z of [0.09, 0.17]) cyl(truck, 0.022, 0.022, 0.02, '#2f5fd0', x, 0.31, z, 12);
  for (const x of [-0.09, 0.09]) for (const z of [-0.16, -0.04]) cyl(truck, 0.016, 0.016, 0.018, '#f2b705', x, 0.244, z, 10);
  for (const x of [-0.12, 0.12]) for (const z of [-0.16, 0.16]) {
    cyl(truck, 0.055, 0.055, 0.04, '#111827', x, 0.055, z, 16).rotation.z = Math.PI / 2;
    cyl(truck, 0.025, 0.025, 0.042, '#e5e7eb', x, 0.055, z, 10).rotation.z = Math.PI / 2;
  }
  for (const x of [-0.07, 0.07]) box(truck, 0.04, 0.03, 0.01, glow('#fff3c4', 1.2), x, 0.16, 0.212, 0);

  // ---- Tappable: ABC blocks and a book (Noqu Vuli for kids).
  const kids = spot('kids', -2.7, 1.645, 0.12);
  const block = (letter: string, color: string, x: number, y: number, z: number, yaw: number) => {
    const m = add(kids, new THREE.Mesh(geo('cube', () => new THREE.BoxGeometry(0.13, 0.13, 0.13)), new THREE.MeshStandardMaterial({ map: T.letterTexture(letter, color), roughness: 0.6 })), x, y, z);
    m.rotation.y = yaw;
  };
  block('A', '#f59e0b', 0, 0.065, -0.08, 0.2);
  block('B', '#22c55e', 0, 0.065, 0.08, -0.15);
  block('C', '#3b82f6', 0, 0.195, 0.0, 0.5);
  box(kids, 0.18, 0.035, 0.24, '#7c3aed', 0, 0.0175, 0.28, 0.006);
  box(kids, 0.17, 0.026, 0.23, '#fff7ea', 0.006, 0.0175, 0.28, 0.004);

  // Wall clock: half past six, sunset.
  const clock = group(scene, -2.88, 2.55, -0.25);
  const face = cyl(clock, 0.22, 0.22, 0.04, '#ffffff', 0, 0, 0, 32);
  face.rotation.z = Math.PI / 2;
  const rim = add(clock, new THREE.Mesh(geo('rim', () => new THREE.TorusGeometry(0.22, 0.02, 8, 36)), paint(NAVY)), 0, 0, 0);
  rim.rotation.y = Math.PI / 2;
  box(clock, 0.01, 0.15, 0.02, '#0f172a', 0.025, -0.07, 0, 0.004);
  box(clock, 0.01, 0.1, 0.025, '#0f172a', 0.025, -0.045, 0.02, 0.004).rotation.x = -0.4;

  // ---- Tappable: the CCTV camera high on the wall.
  const cctv = spot('cctv', -2.9, 2.72, 1.85);
  box(cctv, 0.04, 0.14, 0.14, '#e5e7eb', 0.02, 0, 0, 0.01);
  box(cctv, 0.18, 0.035, 0.035, '#e5e7eb', 0.11, 0, 0, 0.01);
  const pan = group(cctv, 0.2, 0, 0, 0.6);
  const head = group(pan, 0, 0, 0);
  head.rotation.z = -0.35;
  box(head, 0.3, 0.12, 0.13, '#f8fafc', 0.12, -0.03, 0, 0.04);
  box(head, 0.34, 0.02, 0.16, '#f8fafc', 0.12, 0.04, 0, 0.008);
  cyl(head, 0.045, 0.045, 0.03, '#0f172a', 0.28, -0.03, 0, 16).rotation.z = Math.PI / 2;
  const cctvLed = glow('#ef4444', 2.5);
  ball(head, 0.013, cctvLed, 0.265, 0.015, 0.05, 8).userData.noShadow = true;

  // ---- The web design desk, chair and the tappable monitor (Website design).
  box(scene, 0.75, 0.05, 1.4, '#f4efe6', -2.5, 0.76, 1.25, 0.015);
  for (const x of [-2.84, -2.16]) for (const z of [0.6, 1.9]) box(scene, 0.05, 0.74, 0.05, '#94a3b8', x, 0.37, z, 0.01);
  cyl(scene, 0.045, 0.04, 0.09, '#f59e0b', -2.3, 0.83, 1.78, 16);
  cyl(scene, 0.06, 0.05, 0.1, '#e07a5f', -2.7, 0.835, 0.72, 14);
  ball(scene, 0.07, '#3f8f4f', -2.7, 0.92, 0.72, 12).scale.set(1, 1.2, 1);
  const web = spot('website', -2.62, 0.785, 1.25, Math.PI / 2);
  box(web, 0.22, 0.02, 0.16, '#334155', 0, 0.01, -0.02, 0.008);
  box(web, 0.04, 0.24, 0.03, '#334155', 0, 0.13, -0.06, 0.008);
  box(web, 0.86, 0.52, 0.035, '#1f2937', 0, 0.48, -0.04, 0.015);
  plane(web, 0.82, 0.48, screen(T.websiteTexture(), 0.95), 0, 0.48, -0.021);
  box(web, 0.42, 0.02, 0.13, '#e2e8f0', 0, 0.01, 0.26, 0.008);
  ball(web, 0.03, '#e2e8f0', 0.3, 0.012, 0.27, 10).scale.set(0.8, 0.5, 1.2);
  const chair = paint(NAVY, 0.6);
  box(scene, 0.46, 0.07, 0.46, chair, -1.85, 0.5, 1.3, 0.03);
  box(scene, 0.07, 0.48, 0.44, chair, -1.6, 0.8, 1.3, 0.03);
  cyl(scene, 0.03, 0.03, 0.42, '#334155', -1.85, 0.27, 1.3, 10);
  cyl(scene, 0.22, 0.22, 0.03, '#334155', -1.85, 0.05, 1.3, 20);

  // Rug and a big plant in the corner.
  cyl(scene, 1.15, 1.15, 0.016, '#e9a77a', 0.5, 0.008, 0.45, 48).userData.noShadow = false;
  cyl(scene, 0.85, 0.85, 0.018, '#f7d6a6', 0.5, 0.009, 0.45, 48);
  cyl(scene, 0.45, 0.45, 0.02, '#e9a77a', 0.5, 0.01, 0.45, 40);
  cyl(scene, 0.2, 0.15, 0.34, '#c2643a', -2.5, 0.17, -2.1, 20);
  cyl(scene, 0.18, 0.18, 0.02, '#4a3222', -2.5, 0.335, -2.1, 20);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = ball(scene, 0.2, i % 2 ? '#4fa45c' : '#3b8a4a', -2.5 + Math.cos(a) * 0.17, 0.62 + (i % 3) * 0.13, -2.1 + Math.sin(a) * 0.17, 12);
    leaf.scale.set(0.7, 0.35, 1.3);
    leaf.rotation.set(0.5 * Math.sin(a), -a, 0.3);
  }

  // ---- Outside: driveway, fence, hibiscus, palm and signpost.
  box(scene, 2.0, 0.02, 5.4, '#d9d2c3', 5.15, 0.01, 0, 0.005);
  for (const y of [0.24, 0.48]) box(scene, 3.7, 0.05, 0.04, CREAM, 5.05, y, -2.56, 0.01);
  const pickets = new THREE.InstancedMesh(roundedBox(0.09, 0.62, 0.035, 0.02), paint(CREAM), 12);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < 12; i++) pickets.setMatrixAt(i, mtx.makeTranslation(3.3 + i * 0.32, 0.31, -2.53));
  scene.add(pickets);
  for (const [x, z, s] of [[3.55, -2.15, 1], [6.65, 2.25, 0.8], [3.35, 1.0, 0.7]] as const) {
    ball(scene, 0.32 * s, '#3f8f4f', x, 0.22 * s, z, 14).scale.set(1, 0.8, 1);
    for (let k = 0; k < 4; k++) ball(scene, 0.05 * s, '#e11d48', x + Math.cos(k * 1.7) * 0.22 * s, 0.32 * s, z + Math.sin(k * 1.7) * 0.22 * s, 8);
  }
  const palm = group(scene, 6.35, 0, -1.85);
  let px = 0;
  for (let i = 0; i < 7; i++) {
    const r = 0.12 - i * 0.007;
    cyl(palm, r * 0.92, r, 0.42, i % 2 ? '#8d6a46' : '#a07a52', px, 0.21 + i * 0.4, 0, 14);
    px -= 0.045;
  }
  const fronds = group(palm, px, 2.85, 0);
  for (let i = 0; i < 8; i++) {
    const f = group(fronds, 0, 0, 0, (i / 8) * Math.PI * 2 + 0.2);
    const inner = group(f, 0, 0, 0);
    inner.rotation.z = -0.25 - (i % 2) * 0.1;
    box(inner, 0.6, 0.025, 0.22, i % 2 ? '#4fb062' : '#3f9a52', 0.3, 0, 0, 0.012);
    const outer = group(inner, 0.58, 0, 0);
    outer.rotation.z = -0.55;
    box(outer, 0.5, 0.022, 0.18, i % 2 ? '#4fb062' : '#3f9a52', 0.25, 0, 0, 0.011);
  }
  for (const [x, z] of [[0.08, 0.05], [-0.06, 0.08], [0.0, -0.08]] as const) ball(palm, 0.075, '#6b4423', px + x, 2.76, z, 10);
  const post = group(scene, 3.55, 0, 2.25, 0.55);
  cyl(post, 0.04, 0.04, 1.1, WOOD_DARK, 0, 0.55, 0, 10);
  box(post, 0.62, 0.32, 0.04, '#7a4a2a', 0, 0.95, 0, 0.015);
  plane(post, 0.58, 0.29, new THREE.MeshStandardMaterial({ map: T.signpostTexture(), roughness: 0.8 }), 0, 0.95, 0.021);

  // ---- Tappable: the LvTS pickup (a black twin-cab) in the driveway (Book a repair).
  const ranger = spot('ranger', 5.0, 0, 0.55, -0.6);
  const body = paint('#20252c', 0.3, 0.1);
  const glass = paint('#6f8fb3', 0.12, 0.2);
  const trim = paint('#121417', 0.65);
  const silver = paint('#b8c0c9', 0.35, 0.6);
  box(ranger, 1.25, 0.42, 2.5, body, 0, 0.56, 0, 0.1);
  box(ranger, 1.17, 0.46, 1.15, body, 0, 0.98, 0.15, 0.1);
  box(ranger, 1.19, 0.26, 1.17, glass, 0, 1.02, 0.15, 0.05);
  for (const x of [-0.596, 0.596]) box(ranger, 0.01, 0.27, 0.04, body, x, 1.02, 0.16, 0.003);
  box(ranger, 1.12, 0.06, 1.07, body, 0, 1.22, 0.15, 0.03);
  for (const x of [-0.48, 0.48]) box(ranger, 0.04, 0.035, 1.0, trim, x, 1.27, 0.15, 0.01);
  for (const x of [-0.585, 0.585]) box(ranger, 0.08, 0.26, 0.82, body, x, 0.9, -0.84, 0.03);
  box(ranger, 1.25, 0.26, 0.08, body, 0, 0.9, -1.21, 0.03);
  box(ranger, 1.08, 0.02, 0.8, trim, 0, 0.775, -0.84, 0.005);
  box(ranger, 0.5, 0.24, 0.35, '#f59e0b', 0.2, 0.9, -0.85, 0.03);
  // Door gaps, handles and the LvTS sign on the front doors.
  for (const x of [-0.627, 0.627]) {
    box(ranger, 0.006, 0.4, 0.012, trim, x, 0.62, 0.15, 0);
    box(ranger, 0.006, 0.4, 0.012, trim, x, 0.62, -0.38, 0);
    for (const z of [0.0, 0.5]) box(ranger, 0.02, 0.03, 0.1, trim, x * 1.01, 0.76, z, 0.008);
  }
  box(ranger, 1.0, 0.22, 0.04, '#0b0d10', 0, 0.62, 1.25, 0.02);
  box(ranger, 0.9, 0.025, 0.045, silver, 0, 0.66, 1.255, 0.005);
  for (const x of [-0.47, 0.47]) box(ranger, 0.22, 0.08, 0.04, glow('#fff6d5', 1.5), x, 0.7, 1.252, 0.015).userData.noShadow = true;
  for (const x of [-0.6, 0.6]) box(ranger, 0.06, 0.16, 0.04, glow('#ef4444', 1.2), x, 0.86, -1.256, 0.01).userData.noShadow = true;
  for (const z of [1.26, -1.26]) box(ranger, 1.3, 0.12, 0.12, trim, 0, 0.38, z, 0.04);
  plane(ranger, 0.34, 0.1, new THREE.MeshStandardMaterial({ map: T.plateTexture(), roughness: 0.5 }), 0, 0.38, 1.322);
  for (const x of [-0.66, 0.66]) box(ranger, 0.06, 0.1, 0.14, trim, x, 1.0, 0.62, 0.02);
  for (const x of [-0.58, 0.58]) for (const z of [-0.82, 0.82]) {
    cyl(ranger, 0.3, 0.3, 0.24, '#16181b', x, 0.3, z, 24).rotation.z = Math.PI / 2;
    cyl(ranger, 0.17, 0.17, 0.25, silver, x, 0.3, z, 16).rotation.z = Math.PI / 2;
    box(ranger, 0.07, 0.07, 0.76, trim, x * 1.1, 0.64, z, 0.03);
  }
  const logo = new THREE.MeshStandardMaterial({ map: T.doorLogoTexture(), transparent: true, roughness: 0.5, depthWrite: false });
  plane(ranger, 0.4, 0.15, logo, 0.632, 0.58, 0.42).rotation.y = Math.PI / 2;
  plane(ranger, 0.4, 0.15, logo, -0.632, 0.58, 0.42).rotation.y = -Math.PI / 2;

  // A stool at the bench and a beanbag on the rug.
  cyl(scene, 0.2, 0.2, 0.06, '#0e7490', 1.4, 0.66, -1.2, 20);
  for (const a of [0.4, 2.5, 4.6]) {
    const leg = cyl(scene, 0.018, 0.018, 0.66, WOOD_DARK, 1.4 + Math.cos(a) * 0.13, 0.32, -1.2 + Math.sin(a) * 0.13, 6);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
  }
  ball(scene, 0.42, '#7c3aed', -0.55, 0.26, 1.35, 20).scale.set(1, 0.62, 1);
  ball(scene, 0.3, '#8b5cf6', -0.75, 0.48, 1.2, 16).scale.set(0.9, 0.7, 0.75);

  // Floating dust in the lamplight.
  let dust: THREE.Points | null = null;
  if (withDust) {
    const n = 46;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -2.4 + Math.random() * 4.8;
      pos[i * 3 + 1] = 0.5 + Math.random() * 2.4;
      pos[i * 3 + 2] = -2.3 + Math.random() * 3.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dust = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffe7c2', size: 0.035, transparent: true, opacity: 0.75, depthWrite: false }));
    dust.userData.noShadow = true;
    scene.add(dust);
  }

  return { spots, moving: { cctvPan: pan, cctvLed, neuron: [core, tips], ps5Light, fronds, dust } };
}

/**
 * Joins every part that never moves into one mesh per material, so a phone
 * draws a few dozen things each frame instead of a few hundred.
 */
function mergeStatic(root: THREE.Object3D, keep: Set<THREE.Object3D>) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const rel = new THREE.Matrix4();
  const buckets = new Map<string, { mat: THREE.Material; noShadow: boolean; parts: THREE.BufferGeometry[] }>();
  const done: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material)) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (keep.has(p)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    g.applyMatrix4(rel.multiplyMatrices(toRoot, o.matrixWorld));
    const noShadow = o.userData.noShadow === true;
    const key = `${o.material.uuid}|${noShadow}`;
    let b = buckets.get(key);
    if (!b) { b = { mat: o.material, noShadow, parts: [] }; buckets.set(key, b); }
    b.parts.push(g);
    done.push(o);
  });
  for (const m of done) m.removeFromParent();
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.parts, false);
    for (const g of b.parts) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.userData.noShadow = b.noShadow;
    root.add(mesh);
  }
}

// ---------------------------------------------------------------- camera fit

const BASE_YAW = 0.56;     // camera to the front right of the room
const BASE_PITCH = 0.52;   // looking down a little
const FOV = 30;

const direction = (yaw: number, pitch: number) =>
  new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/** How far back the camera must be so the whole box fits on screen, from the box's middle. */
function fitDistance(bounds: THREE.Box3, aspect: number, yaw: number, pitch: number) {
  const back = direction(yaw, pitch);
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize();
  const up = new THREE.Vector3().crossVectors(back, right).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const tanH = tanV * aspect;
  const mid = bounds.getCenter(new THREE.Vector3());
  let d = 0;
  const p = new THREE.Vector3();
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    p.set(x, y, z).sub(mid);
    const depth = p.dot(back);
    d = Math.max(d, Math.abs(p.dot(right)) / tanH + depth, Math.abs(p.dot(up)) / tanV + depth);
  }
  return d;
}

// ---------------------------------------------------------------- the controller

/** Lets the browser handle input and paint before the next step. */
const breathe = () => new Promise<void>((resolve) => {
  if (typeof MessageChannel === 'undefined') { setTimeout(resolve, 0); return; }
  const ch = new MessageChannel();
  ch.port1.onmessage = () => resolve();
  ch.port2.postMessage(null);
});

interface SpotState { id: SpotId; group: THREE.Group; baseY: number; hit: THREE.Mesh; anchor: THREE.Vector3; focus: THREE.Vector3; lift: number }

export class Workshop {
  private readonly canvas: HTMLCanvasElement;
  private readonly opts: WorkshopOptions;
  private readonly events: WorkshopEvents;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  private spots: SpotState[] = [];
  private moving: Moving | null = null;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private last = 0;
  private width = 1;
  private height = 1;
  private bounds = new THREE.Box3(new THREE.Vector3(-3.25, -0.65, -2.75), new THREE.Vector3(7.05, 3.35, 2.75));
  private baseTarget = new THREE.Vector3();
  private baseDist = 20;
  private visible = false;
  private running = false;
  private disposed = false;
  private time = 0;
  private sinceDraw = 0;
  private intro = 0;
  private introStart = -1;
  private hovered: SpotId | null = null;
  private selected: SpotId | null = null;
  private focusAmt = 0;
  private focusPoint = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private dragYaw = 0;
  private dragPitch = 0;
  private lookX = 0;
  private lookY = 0;
  private press: { id: number; x: number; y: number; t: number; lastX: number; lastY: number; moved: number; touch: boolean } | null = null;
  private screenSpots: ScreenSpot[] = [];

  constructor(canvas: HTMLCanvasElement, opts: WorkshopOptions, events: WorkshopEvents = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.events = events;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: opts.lowPower ? 'low-power' : 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = opts.lowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.intro = opts.reducedMotion ? 1 : 0;
    canvas.addEventListener('webglcontextlost', this.onLost);
  }

  /**
   * Builds the scene, prepares the shaders without freezing the page, and draws the first frame.
   * Between steps it hands control back to the browser, so taps and scrolling stay smooth.
   */
  async start(): Promise<void> {
    await T.fontsReady();
    await breathe();
    if (this.disposed) return;
    const { spots, moving } = buildWorld(this.scene, !this.opts.reducedMotion);
    mergeStatic(this.scene, new Set<THREE.Object3D>([...spots.values(), moving.fronds]));
    for (const g of spots.values()) mergeStatic(g, new Set([moving.cctvPan]));
    mergeStatic(moving.fronds, new Set());
    await breathe();
    if (this.disposed) return;
    this.moving = moving;
    this.lights();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
        const off = o.userData.noShadow === true;
        o.castShadow = !off;
        o.receiveShadow = !off;
      }
    });
    this.scene.updateMatrixWorld(true);
    const hitMat = new THREE.MeshBasicMaterial();
    for (const [id, g] of spots) {
      const b = new THREE.Box3().setFromObject(g).expandByScalar(0.07);
      const size = b.getSize(new THREE.Vector3());
      const hit = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), hitMat);
      hit.position.copy(b.getCenter(new THREE.Vector3()));
      hit.visible = false;
      hit.updateMatrixWorld(true);
      hit.userData.spot = id;
      this.spots.push({ id, group: g, baseY: g.position.y, hit, anchor: new THREE.Vector3((b.min.x + b.max.x) / 2, b.max.y + 0.06, (b.min.z + b.max.z) / 2), focus: b.getCenter(new THREE.Vector3()), lift: 0 });
    }
    this.screenSpots = this.spots.map((s) => ({ id: s.id, x: 0, y: 0, visible: false }));
    this.bindPointer();
    this.fit();
    this.place(0);
    this.renderer.shadowMap.needsUpdate = true;
    await breathe();
    if (this.disposed) return;
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch {
      // Older browsers: shaders compile on the first frame instead.
    }
    await breathe();
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
    if (import.meta.env.DEV) console.info(`[workshop] ${this.renderer.info.render.calls} draw calls, ${this.renderer.info.memory.geometries} geometries`);
    this.update();
  }

  /** Called by the page when the scene scrolls on or off screen, or the tab is hidden. */
  setVisible(on: boolean) {
    this.visible = on;
    this.update();
  }

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.fit();
    if (this.spots.length) { this.place(0); this.renderer.render(this.scene, this.camera); }
  }

  /** Moves the camera towards a thing (from a hotspot or the text links) without telling back. */
  focus(id: SpotId | null) {
    this.selected = id;
    const s = this.spots.find((x) => x.id === id);
    if (s) this.focusPoint.copy(s.focus);
    this.update();
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.unbindPointer();
    const seen = new Set<object>();
    const free = (x: { dispose: () => void } | null | undefined) => { if (x && !seen.has(x)) { seen.add(x); x.dispose(); } };
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.InstancedMesh) {
        free(o.geometry);
        for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) free(v);
          free(m);
        }
      }
    });
    for (const s of this.spots) free(s.hit.geometry);
    geos.clear();
    mats.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  // ---- internals

  private onLost = (e: Event) => {
    e.preventDefault();
    this.renderer.setAnimationLoop(null);
    this.events.onContextLost?.();
  };

  private lights() {
    this.scene.add(new THREE.HemisphereLight('#ffe9d6', '#7d6457', 1.5));
    const sun = new THREE.DirectionalLight('#ffc797', 2.7);
    sun.position.set(7.5, 9, 6.5);
    sun.target.position.set(1.6, 0, 0);
    sun.castShadow = true;
    const size = this.opts.lowPower ? 1024 : 2048;
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 6, bottom: -6, near: 2, far: 28 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun, sun.target);
    const lamp = new THREE.PointLight('#ffb766', 4.5, 5, 2);
    lamp.position.set(2.6, 2.15, -1.3);
    const windowGlow = new THREE.PointLight('#ffad84', 2.2, 3.5, 2);
    windowGlow.position.set(-1.7, 1.9, -2.05);
    this.scene.add(lamp, windowGlow);
  }

  /** Frames the diorama. On tall, narrow screens it frames mostly the room and the truck. */
  private fit() {
    const aspect = this.width / this.height;
    const b = this.bounds.clone();
    if (aspect < 1.05) b.max.x = 6.2;
    this.baseTarget.copy(b.getCenter(new THREE.Vector3()));
    this.baseTarget.y = 1.05;
    this.baseDist = fitDistance(b, aspect, BASE_YAW, BASE_PITCH) * (aspect < 1.05 ? 0.92 : 1.0);
  }

  private update() {
    const want = this.visible && !this.disposed && this.spots.length > 0;
    if (want === this.running) return;
    this.running = want;
    this.last = performance.now();
    this.renderer.setAnimationLoop(want ? (now: number) => this.frame(now) : null);
  }

  private frame(now: number) {
    const dt = Math.min(Math.max(0, now - this.last) / 1000, 0.1);
    this.last = now;
    // The fly-in runs on the real clock, so it takes 1.8 s even on a slow phone.
    if (this.introStart < 0) this.introStart = now;
    if (!this.opts.reducedMotion) this.intro = Math.min(1, (now - this.introStart) / 1800);
    this.sinceDraw += dt;
    // Phones: 30 frames a second is plenty for a scene like this.
    if (this.opts.lowPower && this.sinceDraw < 1 / 31) return;
    const step = this.sinceDraw;
    this.sinceDraw = 0;
    this.time += step;
    this.place(step);
    this.animate(step);
    this.renderer.render(this.scene, this.camera);
    this.report();
  }

  /** Puts the camera where it should be this frame. */
  private place(dt: number) {
    const k = (rate: number) => (dt <= 0 ? 1 : 1 - Math.exp(-rate * dt));
    const calm = this.opts.reducedMotion;
    const e = 1 - Math.pow(1 - this.intro, 3);
    const sway = calm ? 0 : Math.sin(this.time * 0.18) * 0.05;
    this.yaw += (this.dragYaw + this.lookX * 0.06 + sway - this.yaw) * (calm ? 1 : k(4));
    this.pitch += (this.dragPitch - this.lookY * 0.03 - this.pitch) * (calm ? 1 : k(4));
    const wantFocus = this.selected ? 1 : 0;
    this.focusAmt += (wantFocus - this.focusAmt) * (calm ? 1 : k(3));
    const target = this.baseTarget.clone().lerp(this.focusPoint, this.focusAmt * 0.55);
    const dist = this.baseDist * (1 + 0.45 * (1 - e)) * (1 - 0.3 * this.focusAmt);
    const yaw = BASE_YAW + this.yaw - (1 - e) * 0.35;
    const pitch = BASE_PITCH + this.pitch;
    this.camera.position.copy(target).addScaledVector(direction(yaw, pitch), dist);
    this.camera.lookAt(target);
  }

  private animate(dt: number) {
    const m = this.moving;
    if (!m) return;
    const t = this.time;
    const calm = this.opts.reducedMotion;
    m.cctvLed.emissiveIntensity = calm || t % 1.6 < 0.9 ? 2.5 : 0.15;
    if (!calm) {
      m.cctvPan.rotation.y = 0.6 + Math.sin(t * 0.45) * 0.4;
      const beat = 1 + Math.sin(t * 3.2) * 0.45;
      m.neuron[0].emissiveIntensity = 2.2 * beat;
      m.neuron[1].emissiveIntensity = 1.6 * (2 - beat);
      m.ps5Light.emissiveIntensity = 1.5 + Math.sin(t * 1.4) * 0.5;
      m.fronds.rotation.z = Math.sin(t * 0.7) * 0.03;
      m.fronds.rotation.x = Math.sin(t * 0.5 + 1) * 0.02;
      if (m.dust) {
        const p = m.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let y = p.getY(i) + dt * (0.05 + (i % 5) * 0.012);
          if (y > 2.9) y = 0.5;
          p.setY(i, y);
          p.setX(i, p.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.03);
        }
        p.needsUpdate = true;
      }
    }
    let moved = false;
    for (const s of this.spots) {
      const want = s.id === this.hovered || s.id === this.selected ? 1 : 0;
      const next = calm ? want : s.lift + (want - s.lift) * (1 - Math.exp(-10 * dt));
      if (Math.abs(next - s.lift) > 0.0005) moved = true;
      s.lift = next;
      s.group.position.y = s.baseY + s.lift * 0.045;
      s.group.scale.setScalar(1 + s.lift * 0.06);
    }
    if (moved && !this.opts.lowPower) this.renderer.shadowMap.needsUpdate = true;
  }

  private report() {
    if (!this.events.onFrame) return;
    const v = new THREE.Vector3();
    this.spots.forEach((s, i) => {
      v.copy(s.anchor);
      v.y += s.lift * 0.045;
      v.project(this.camera);
      const out = this.screenSpots[i];
      out.x = ((v.x + 1) / 2) * this.width;
      out.y = ((1 - v.y) / 2) * this.height;
      out.visible = v.z < 1 && out.x > 8 && out.x < this.width - 8 && out.y > 8 && out.y < this.height - 8;
    });
    this.events.onFrame(this.screenSpots);
  }

  private pick(clientX: number, clientY: number): SpotId | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hit = this.ray.intersectObjects(this.spots.map((s) => s.hit), false)[0];
    return (hit?.object.userData.spot as SpotId | undefined) ?? null;
  }

  private setHover(id: SpotId | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.canvas.style.cursor = id ? 'pointer' : 'grab';
    this.events.onHover?.(id);
  }

  // Pointer: a tap picks, a sideways drag turns the room a little. Vertical
  // swipes on phones still scroll the page (touch-action: pan-y on the canvas).
  private onDown = (e: PointerEvent) => {
    this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), lastX: e.clientX, lastY: e.clientY, moved: 0, touch: e.pointerType !== 'mouse' };
    if (e.pointerType === 'mouse') this.canvas.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    const p = this.press;
    if (p && p.id === e.pointerId) {
      const dx = e.clientX - p.lastX;
      const dy = e.clientY - p.lastY;
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x, e.clientY - p.y));
      if (p.moved > 6) {
        this.dragYaw = THREE.MathUtils.clamp(this.dragYaw - dx * 0.004, -0.55, 0.55);
        if (!p.touch) this.dragPitch = THREE.MathUtils.clamp(this.dragPitch + dy * 0.0025, -0.14, 0.2);
        if (!p.touch) this.canvas.style.cursor = 'grabbing';
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      this.lookX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.lookY = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.setHover(this.pick(e.clientX, e.clientY));
    }
  };

  private onUp = (e: PointerEvent) => {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.press = null;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (p.moved <= 8 && performance.now() - p.t < 700) {
      const id = this.pick(e.clientX, e.clientY);
      this.selected = id;
      if (id) this.focusPoint.copy(this.spots.find((s) => s.id === id)!.focus);
      this.events.onSelect?.(id);
    }
    if (e.pointerType === 'mouse') this.setHover(this.pick(e.clientX, e.clientY));
  };

  private onCancel = () => { this.press = null; };

  private onLeave = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.press) return;
    this.lookX = 0;
    this.lookY = 0;
    this.setHover(null);
  };

  private bindPointer() {
    const c = this.canvas;
    c.style.cursor = 'grab';
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onCancel);
    c.addEventListener('pointerleave', this.onLeave);
  }

  private unbindPointer() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onCancel);
    c.removeEventListener('pointerleave', this.onLeave);
  }
}
