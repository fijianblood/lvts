// Models: the twelve tech parts, the Golden Chip
// and the trees outside, plus `paint()`, the plastic everything solid uses.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CollectibleKind } from './layout.ts';
import { plasticMaterial, brickify } from './bricks.ts';

/** How a surface reflects light: matte paint and cloth scatter it, skin and hair have a soft sheen, gloss and metal shine. */
export type Finish = 'matte' | 'satin' | 'cloth' | 'skin' | 'hair' | 'gloss' | 'metal';
/** Fine surface detail asked for by older builders (wood grain, fabric, plaster). In the brick look every surface is smooth plastic, so it no longer changes anything. */
export type Detail = 'wood' | 'fabric' | 'plaster';

const mats = new Map<string, THREE.MeshStandardMaterial>();
/**
 * A shiny plastic material (it reacts to the lights and the room's reflections),
 * shared per colour, finish and glow. With `brick`, walls get brick seams and flat
 * tops get studs (bricks.ts); the geometry must then carry a `brickw` attribute.
 */
export function paint(color: string, opts: { emissive?: string; finish?: Finish; detail?: Detail; brick?: boolean; /** Each corner of the geometry carries its own colour (a `color` attribute). */ tinted?: boolean } = {}): THREE.MeshStandardMaterial {
  const finish = opts.finish ?? 'matte';
  const key = `${color}|${opts.emissive ?? ''}|${finish}|${opts.brick ? 'b' : ''}${opts.tinted ? 't' : ''}`;
  let m = mats.get(key);
  if (!m) {
    m = plasticMaterial(color, finish);
    if (opts.brick) brickify(m);
    if (opts.tinted) m.vertexColors = true;
    if (opts.emissive) m.emissive = new THREE.Color(opts.emissive);
    if (finish === 'hair') m.side = THREE.DoubleSide;     // hair is open shells, seen from inside too
    m.userData.finish = finish;
    mats.set(key, m);
  }
  return m;
}

/** Give a geometry one colour all over (a `color` attribute, for `tinted` paint). */
export function tint(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, rgba = new Uint16Array(n * 4);
  for (let k = 0; k < n; k++) { rgba[k * 4] = color.r * 65535; rgba[k * 4 + 1] = color.g * 65535; rgba[k * 4 + 2] = color.b * 65535; rgba[k * 4 + 3] = 65535; }
  return g.setAttribute('color', new THREE.BufferAttribute(rgba, 4, true));
}

/**
 * Join the plain painted meshes that sit side by side in a group into one for each finish, whatever their colours, so a
 * dog or a car costs a few things to draw and not dozens. `keep` are the ones something moves by itself.
 */
export function joinColours(group: THREE.Object3D, deep = false, keep: ReadonlySet<unknown> = new Set()) {
  if (deep) for (const c of group.children) joinColours(c, true, keep);
  const sets = new Map<string, THREE.Mesh[]>();
  for (const c of group.children) {
    const m = c as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial;
    if (!m.isMesh || m.children.length || keep.has(m) || !m.visible || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) continue;
    if (!mat.userData.finish || mat.vertexColors || mat.map || mat.transparent || m.geometry.getAttribute('brickw')) continue;
    const key = `${mat.userData.finish}|${mat.emissive.getHexString()}|${m.castShadow}|${m.receiveShadow}`;
    const to = sets.get(key);
    if (to) to.push(m); else sets.set(key, [m]);
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const pieces = list.map((m) => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      return tint(g, (m.material as THREE.MeshStandardMaterial).color);
    });
    const mat = list[0].material as THREE.MeshStandardMaterial;
    const joined = new THREE.Mesh(mergeGeometries(pieces), paint('#ffffff', { finish: mat.userData.finish as Finish, emissive: mat.emissive.getHex() ? `#${mat.emissive.getHexString(THREE.SRGBColorSpace)}` : undefined, tinted: true }));
    joined.castShadow = list[0].castShadow;
    joined.receiveShadow = list[0].receiveShadow;
    for (const m of list) group.remove(m);
    group.add(joined);
  }
}

function addBox(g: THREE.Object3D, w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, emissive?: string) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color, { emissive }));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function addCyl(g: THREE.Object3D, r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 14, axis: 'x' | 'y' | 'z' = 'y', emissive?: string) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), paint(color, { emissive }));
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

export interface PartModel { group: THREE.Group; spin?: THREE.Object3D }

/** Merge a group's direct mesh children by material, so a model costs a draw call per colour. */
function compact(g: THREE.Group) {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const child of [...g.children]) {
    const m = child as THREE.Mesh;
    if (!m.isMesh) continue;
    m.updateMatrix();
    const geo = m.geometry.clone().applyMatrix4(m.matrix);
    const mat = m.material as THREE.Material;
    const list = byMat.get(mat) ?? [];
    list.push(geo);
    byMat.set(mat, list);
    g.remove(m);
    m.geometry.dispose();
  }
  for (const [mat, list] of byMat) g.add(new THREE.Mesh(mergeGeometries(list), mat));
}

export function partModel(kind: CollectibleKind): PartModel {
  const g = new THREE.Group();
  let spin: THREE.Object3D | undefined;
  switch (kind) {
    case 'ram': {
      addBox(g, 0.34, 0.09, 0.02, '#1f7a3a');
      for (let i = 0; i < 4; i++) addBox(g, 0.06, 0.04, 0.012, '#15171a', -0.12 + i * 0.08, 0.012, 0.014);
      addBox(g, 0.34, 0.014, 0.024, '#d4a72c', 0, -0.045, 0);
      break;
    }
    case 'ssd': {
      addBox(g, 0.24, 0.16, 0.03, '#1e3a8a');
      addBox(g, 0.15, 0.06, 0.004, '#f8fafc', 0, 0.02, 0.017);
      addBox(g, 0.24, 0.02, 0.032, '#f59e0b', 0, -0.055, 0);
      break;
    }
    case 'cpu': {
      addBox(g, 0.2, 0.2, 0.02, '#2f5d3a');
      addBox(g, 0.13, 0.13, 0.012, '#cfd3d6', 0, 0, 0.016);
      addBox(g, 0.2, 0.2, 0.004, '#d4a72c', 0, 0, -0.012);
      break;
    }
    case 'usb': {
      addBox(g, 0.08, 0.18, 0.03, '#2563eb');
      addBox(g, 0.05, 0.06, 0.02, '#c9cdd1', 0, 0.12, 0);
      addBox(g, 0.05, 0.03, 0.032, '#f59e0b', 0, -0.06, 0);
      break;
    }
    case 'router': {
      addBox(g, 0.28, 0.06, 0.18, '#f4f4f2');
      addCyl(g, 0.01, 0.2, '#1d1f22', -0.11, 0.13, -0.07, 6);
      addCyl(g, 0.01, 0.2, '#1d1f22', 0.11, 0.13, -0.07, 6);
      for (let i = 0; i < 3; i++) addBox(g, 0.018, 0.01, 0.006, '#22c55e', -0.04 + i * 0.04, 0.012, 0.092, '#22c55e');
      break;
    }
    case 'mouse': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), paint('#33363b'));
      body.scale.set(0.07, 0.045, 0.11);
      g.add(body);
      addCyl(g, 0.012, 0.01, '#9ca3af', 0, 0.042, -0.04, 8, 'x');
      addBox(g, 0.004, 0.01, 0.06, '#1d1f22', 0, 0.04, -0.06);
      break;
    }
    case 'hdd': {
      addBox(g, 0.2, 0.03, 0.26, '#c3c8cd');
      addCyl(g, 0.07, 0.006, '#9aa1a8', 0, 0.018, -0.03, 18);
      addBox(g, 0.2, 0.01, 0.04, '#1f7a3a', 0, -0.018, 0.1);
      break;
    }
    case 'battery': {
      addBox(g, 0.3, 0.09, 0.04, '#1d1f22');
      addBox(g, 0.22, 0.02, 0.042, '#22c55e', 0, 0.02, 0);
      addBox(g, 0.05, 0.03, 0.03, '#d4a72c', 0.16, 0, 0);
      break;
    }
    case 'fan': {
      for (const [w, h, x, y] of [[0.22, 0.03, 0, 0.095], [0.22, 0.03, 0, -0.095], [0.03, 0.22, 0.095, 0], [0.03, 0.22, -0.095, 0]] as const) addBox(g, w, h, 0.04, '#1d1f22', x, y, 0);
      const rotor = new THREE.Group();
      addCyl(rotor, 0.035, 0.03, '#2563eb', 0, 0, 0, 12, 'z');
      for (let i = 0; i < 7; i++) {
        const blade = addBox(rotor, 0.07, 0.03, 0.006, '#3b82f6', 0, 0, 0);
        blade.position.set(Math.cos((i / 7) * Math.PI * 2) * 0.06, Math.sin((i / 7) * Math.PI * 2) * 0.06, 0);
        blade.rotation.z = (i / 7) * Math.PI * 2;
      }
      g.add(rotor);
      spin = rotor;
      break;
    }
    case 'gpu': {
      addBox(g, 0.36, 0.13, 0.03, '#15171a');
      addBox(g, 0.36, 0.015, 0.032, '#dc2626', 0, 0.06, 0);
      addCyl(g, 0.05, 0.01, '#3a3f45', -0.08, 0, 0.02, 16, 'z');
      addCyl(g, 0.05, 0.01, '#3a3f45', 0.08, 0, 0.02, 16, 'z');
      addBox(g, 0.02, 0.15, 0.05, '#c9cdd1', -0.19, 0, 0);
      break;
    }
    case 'hdmi': {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 18), paint('#1d1f22'));
      g.add(coil);
      addBox(g, 0.05, 0.03, 0.02, '#c9cdd1', 0.1, 0.06, 0);
      addBox(g, 0.05, 0.03, 0.02, '#c9cdd1', -0.1, -0.06, 0);
      break;
    }
    case 'sim': {
      addBox(g, 0.16, 0.1, 0.008, '#f8fafc');
      addBox(g, 0.05, 0.04, 0.003, '#d4a72c', -0.035, 0, 0.005);
      addBox(g, 0.16, 0.02, 0.009, '#7c3aed', 0, -0.04, 0);
      break;
    }
  }
  compact(g);
  g.scale.setScalar(1.35);
  return { group: g, spin };
}

/** The Golden Chip: a big gold processor with an engraved L for Loma. */
export function goldenChip(): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 0.3, 0.3, 0.03, '#f5c542', 0, 0, 0, '#6b4a00');
  addBox(g, 0.2, 0.2, 0.02, '#ffe28a', 0, 0, 0.022, '#7a5600');
  addBox(g, 0.04, 0.13, 0.024, '#a06a00', -0.03, 0, 0.026);
  addBox(g, 0.1, 0.04, 0.024, '#a06a00', 0.0, -0.045, 0.026);
  for (let i = 0; i < 8; i++) {
    const t = -0.13 + i * 0.037;
    addBox(g, 0.012, 0.05, 0.01, '#d4a72c', t, 0.17, 0);
    addBox(g, 0.012, 0.05, 0.01, '#d4a72c', t, -0.17, 0);
    addBox(g, 0.05, 0.012, 0.01, '#d4a72c', 0.17, t, 0);
    addBox(g, 0.05, 0.012, 0.01, '#d4a72c', -0.17, t, 0);
  }
  compact(g);
  return g;
}

export function palm(height = 5.5, lean = 0.25): THREE.Group {
  const g = new THREE.Group();
  const segs = 6;
  let x = 0, y = 0;
  for (let i = 0; i < segs; i++) {
    const h = height / segs;
    const m = addCyl(g, 0.16 - i * 0.012, h, i % 2 ? '#8b6b4a' : '#7a5c3e', x, y + h / 2, 0, 7);
    m.rotation.z = -lean * 0.5;
    x += Math.sin(lean * 0.5) * h * (i / segs) * 1.2;
    y += h;
  }
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.2, 4), paint(i % 2 ? '#3f8f3a' : '#4fa646'));
    frond.scale.set(1, 1, 0.25);
    frond.position.set(x, y, 0);
    frond.rotation.set(0, (i / 8) * Math.PI * 2, 0);
    frond.translateZ(0.9);
    frond.rotateX(Math.PI / 2 + 0.55);
    g.add(frond);
  }
  return g;
}

export function bushTree(size = 1.4): THREE.Group {
  const g = new THREE.Group();
  addCyl(g, 0.14, 1.4, '#7a5c3e', 0, 0.7, 0, 7);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 0), paint('#4f9a45'));
  crown.position.y = 1.4 + size * 0.7;
  g.add(crown);
  const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(size * 0.7, 0), paint('#5fae52'));
  crown2.position.set(size * 0.5, 1.4 + size * 1.2, size * 0.2);
  g.add(crown2);
  return g;
}

/** A banana plant: a fibrous trunk and long, arching leaves. */
export function banana(size = 1): THREE.Group {
  const g = new THREE.Group();
  const h = 2.4 * size;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * size, 0.18 * size, h, 7), paint('#8b8f5a'));
  trunk.position.y = h / 2;
  g.add(trunk);
  const dead = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * size, 0.24 * size, h * 0.45, 7), paint('#a08a5c'));
  dead.position.y = h * 0.25;
  g.add(dead);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.42 * size, 0.02, 1.7 * size), paint(i % 2 ? '#5aa33f' : '#6bb84a'));
    const pivot = new THREE.Group();
    pivot.position.y = h;
    pivot.rotation.y = (i / 7) * Math.PI * 2 + i * 0.3;
    leaf.position.set(0, 0.35 * size, 0.75 * size);
    leaf.rotation.x = -0.55 + (i % 3) * 0.18;
    pivot.add(leaf);
    g.add(pivot);
  }
  return g;
}

/** A breadfruit tree: short trunk, big glossy dark-green crown. */
export function breadfruit(size = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * size, 0.24 * size, 2.2 * size, 7), paint('#6b5038'));
  trunk.position.y = 1.1 * size;
  g.add(trunk);
  for (const [x, y, z, r, c] of [[0, 3.0, 0, 1.6, '#2f6b2b'], [0.9, 3.4, 0.4, 1.1, '#3b7d34'], [-0.8, 3.3, -0.5, 1.2, '#356f2f'], [0.2, 4.1, -0.2, 1.0, '#438a3a']] as const) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r * size, 0), paint(c));
    crown.position.set(x * size, y * size, z * size);
    g.add(crown);
  }
  return g;
}

/** A plain white delivery van, parked across the road. Built along +x. */
export function van(): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 4.4, 1.5, 1.75, '#f4f4f2', 0, 1.0, 0);
  addBox(g, 1.3, 0.9, 1.7, '#f4f4f2', -1.6, 0.55, 0);
  addBox(g, 0.05, 0.6, 1.5, '#1f2933', -2.2, 1.25, 0);
  addBox(g, 0.9, 0.55, 0.02, '#1f2933', -1.4, 1.35, 0.876);
  addBox(g, 0.9, 0.55, 0.02, '#1f2933', -1.4, 1.35, -0.876);
  for (const x of [-1.4, 1.4]) for (const z of [-0.8, 0.8]) addCyl(g, 0.33, 0.24, '#151618', x, 0.33, z, 14, 'z');
  return g;
}
