// What you bought in the star shops (starShop.ts), on your figure and on the cars you drive.
import * as THREE from 'three';
import { paint } from './models.ts';
import type { Rig } from './figures.ts';
import type { VehicleModel } from './vehicles.ts';

const TAG = 'star-shop';
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
};
function clear(o: THREE.Object3D) {
  for (const c of [...o.children]) if (c.userData[TAG]) { o.remove(c); c.traverse((k) => { const m = k as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
}
function tagged() { const g = new THREE.Group(); g.userData[TAG] = true; return g; }

/** Put the worn things on a figure (and take off the rest). The face is on the head's -z side. */
export function dressFigure(rig: Rig, worn: string[]) {
  clear(rig.head); clear(rig.torso);
  const d = rig.dims;
  if (!d) return;
  const { headW: W, headH: H, headD: D, torsoW, torsoL, torsoD } = d;
  if (worn.includes('shades')) {
    const g = tagged(), black = paint('#111318', { finish: 'gloss' });
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(W * 0.36, H * 0.16, 0.02), black, sx * W * 0.21, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(W * 0.98, H * 0.04, 0.02), black, 0, H * 0.05, 0));
    g.position.set(0, H * 0.6, -D / 2 - 0.012);
    rig.head.add(g);
  }
  if (worn.includes('sunhat')) {
    const g = tagged(), straw = paint('#e9cf8f', { finish: 'cloth' });
    g.add(mesh(new THREE.CylinderGeometry(W * 1.05, W * 1.05, 0.025, 24), straw, 0, 0, 0));
    g.add(mesh(new THREE.CylinderGeometry(W * 0.5, W * 0.56, H * 0.38, 20), straw, 0, H * 0.19, 0));
    g.add(mesh(new THREE.CylinderGeometry(W * 0.565, W * 0.565, H * 0.09, 20), paint('#d6336c', { finish: 'cloth' }), 0, H * 0.05, 0));
    g.position.set(0, H * 1.06, 0);
    rig.head.add(g);
  }
  if (worn.includes('hibiscus')) {
    const g = tagged(), petal = paint('#e11d48', { finish: 'satin' });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(mesh(new THREE.SphereGeometry(W * 0.1, 8, 6), petal, 0, Math.cos(a) * W * 0.09, Math.sin(a) * W * 0.09));
    }
    g.add(mesh(new THREE.SphereGeometry(W * 0.05, 8, 6), paint('#facc15'), 0.01, 0, 0));
    g.position.set(W / 2 + 0.015, H * 0.78, -D * 0.1);
    rig.head.add(g);
  }
  if (worn.includes('backpack')) {
    const g = tagged();
    g.add(mesh(new THREE.BoxGeometry(torsoW * 0.72, torsoL * 0.6, torsoD * 0.7), paint('#2563eb', { finish: 'cloth' }), 0, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(torsoW * 0.56, torsoL * 0.22, 0.04), paint('#facc15', { finish: 'cloth' }), 0, -torsoL * 0.12, torsoD * 0.37));
    g.position.set(0, torsoL * 0.58, torsoD / 2 + torsoD * 0.35);
    rig.torso.add(g);
  }
}

const GOLD = paint('#d4a72c', { finish: 'metal' });
const rimOf = (spin: THREE.Object3D) => spin.children[1] as THREE.Mesh | undefined;

/** The car parts, on one vehicle (and the ones not worn taken off). Game forward is -z. */
export function dressCar(model: VehicleModel, worn: string[]) {
  clear(model.group);
  for (const s of model.wheels) {
    const rim = rimOf(s);
    if (!rim) continue;
    rim.userData.ownMat ??= rim.material;
    rim.material = worn.includes('gold-rims') ? GOLD : rim.userData.ownMat as THREE.Material;
  }
  // measure the body as built (before it's placed): its size, its roof, and how high its back end is
  const g = model.group, keep = g.matrix.clone(), [p, q, sc] = [g.position.clone(), g.quaternion.clone(), g.scale.clone()];
  g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.set(1, 1, 1); g.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(model.body);
  let rearTop = 0, roof = { y: 0, z: 0 };
  model.body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const b = new THREE.Box3().setFromObject(m), cz = (b.min.z + b.max.z) / 2;
    if (b.max.z > all.max.z - 0.7) rearTop = Math.max(rearTop, b.max.y);
    if (b.max.y > roof.y + 0.01 && b.max.x - b.min.x > 0.8) roof = { y: b.max.y, z: cz };
  });
  g.position.copy(p); g.quaternion.copy(q); g.scale.copy(sc); g.matrix.copy(keep); g.updateMatrixWorld(true);
  const halfW = (all.max.x - all.min.x) / 2, len = all.max.z - all.min.z;
  const add = (o: THREE.Object3D) => { o.userData[TAG] = true; g.add(o); };
  if (worn.includes('spoiler')) {
    const s = tagged(), black = paint('#16181d', { finish: 'gloss' });
    s.add(mesh(new THREE.BoxGeometry(halfW * 1.8, 0.05, 0.36), black, 0, 0.26, 0));
    for (const sx of [-1, 1]) s.add(mesh(new THREE.BoxGeometry(0.06, 0.26, 0.14), black, sx * halfW * 0.6, 0.13, 0));
    s.position.set(0, rearTop, all.max.z - 0.3);
    add(s);
  }
  if (worn.includes('light-bar')) {
    const s = tagged();
    s.add(mesh(new THREE.BoxGeometry(halfW * 1.4, 0.1, 0.16), paint('#1f2937', { finish: 'satin' }), 0, 0.05, 0));
    for (let i = -3; i <= 3; i++) s.add(mesh(new THREE.BoxGeometry(0.13, 0.07, 0.02), paint('#fff7d6', { emissive: '#fff2b0' }), i * halfW * 0.19, 0.05, -0.085));
    s.position.set(0, roof.y, roof.z);
    add(s);
  }
  if (worn.includes('underglow')) {
    const geo = new THREE.PlaneGeometry(halfW * 2 - 0.1, len - 0.5);
    geo.rotateX(-Math.PI / 2);
    const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.45, depthWrite: false }));
    glow.position.set(0, 0.06, (all.min.z + all.max.z) / 2);
    add(glow);
  }
}
