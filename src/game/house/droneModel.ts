// The player's own drone (droneField.ts): toy-brick style, each part its own group, so it shows only what you've fitted.
import * as THREE from 'three';
import { paint } from './models.ts';
import { DRONE_PARTS, type DronePart } from './droneField.ts';

export interface DroneModel { root: THREE.Group; parts: Record<DronePart, THREE.Group>; spin: THREE.Object3D[] }

export function droneModel(): DroneModel {
  const root = new THREE.Group();
  const parts = Object.fromEntries(DRONE_PARTS.map((p) => [p.id, new THREE.Group()])) as DroneModel['parts'];
  for (const g of Object.values(parts)) root.add(g);
  const mat = { white: paint('#f4f4f2', { finish: 'gloss' }), grey: paint('#5b6066'), red: paint('#d0312d', { finish: 'gloss' }), yellow: paint('#f6c90e', { finish: 'gloss' }), blue: paint('#2f6fed', { finish: 'gloss' }), black: paint('#1d1f22', { finish: 'gloss' }) };
  const add = (to: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = true; to.add(o); return o; };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const ARM = 0.62;
  add(parts['drone-frame'], box(0.5, 0.16, 0.62), mat.white, 0, 0.3, 0);
  for (const s of [-1, 1]) {
    add(parts['drone-frame'], box(1.75, 0.07, 0.11), mat.grey, 0, 0.3, 0, (s * Math.PI) / 4);
    add(parts['drone-frame'], box(0.05, 0.24, 0.05), mat.grey, s * 0.2, 0.12, 0.22); add(parts['drone-frame'], box(0.05, 0.24, 0.05), mat.grey, s * 0.2, 0.12, -0.22);
    add(parts['drone-frame'], box(0.05, 0.04, 0.72), mat.grey, s * 0.2, 0.02, 0);
  }
  const spin: THREE.Object3D[] = [];
  for (const [x, z] of [[-ARM, -ARM], [ARM, -ARM], [-ARM, ARM], [ARM, ARM]]) {
    add(parts['drone-motors'], new THREE.CylinderGeometry(0.1, 0.1, 0.18, 12), mat.red, x, 0.4, z);
    const prop = new THREE.Group();
    prop.position.set(x, 0.52, z);
    add(prop, box(0.78, 0.02, 0.08), mat.black, 0, 0, 0); add(prop, box(0.08, 0.03, 0.08), mat.yellow, 0, 0.01, 0);
    parts['drone-props'].add(prop);
    spin.push(prop);
  }
  add(parts['drone-battery'], box(0.3, 0.14, 0.42), mat.yellow, 0, 0.45, 0.04);
  add(parts['drone-brain'], box(0.26, 0.08, 0.16), mat.blue, 0, 0.42, -0.24);
  add(parts['drone-camera'], box(0.16, 0.14, 0.14), mat.black, 0, 0.2, -0.36); add(parts['drone-camera'], new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12).rotateX(Math.PI / 2), mat.blue, 0, 0.2, -0.45);
  return { root, parts, spin };
}
export function showParts(m: DroneModel, fitted: readonly string[]) { for (const p of DRONE_PARTS) m.parts[p.id].visible = fitted.includes(p.id); }
