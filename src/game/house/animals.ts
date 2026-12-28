// Animals: the dogs at home, the fish, and the zoo's giraffes, lions, zebras and elephants. Toy-like shapes (no
// real brand's figures), each with legs that swing as it walks, wandering about its own pen or yard.
import * as THREE from 'three';
import { paint, joinColours } from './models.ts';

export type AnimalKind = 'dog' | 'giraffe' | 'lion' | 'zebra' | 'elephant';
export interface Pen { x0: number; x1: number; z0: number; z1: number }
/** An animal out walking: where it is, where it's heading, and how long it stands about first. */
export interface Walker { x: number; z: number; yaw: number; tx: number; tz: number; wait: number; speed: number }

/** One step of wandering: stand a while, pick a spot in the pen, walk there (facing the way it goes: -z at yaw 0). */
export function wander(a: Walker, pen: Pen, dt: number, rand: () => number = Math.random): boolean {
  if (a.wait > 0) { a.wait -= dt; return false; }
  const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
  if (d < 0.15) {
    a.wait = 1.5 + rand() * 4;
    a.tx = pen.x0 + 0.6 + rand() * (pen.x1 - pen.x0 - 1.2);
    a.tz = pen.z0 + 0.6 + rand() * (pen.z1 - pen.z0 - 1.2);
    return false;
  }
  const step = Math.min(d, a.speed * dt);
  a.x += (dx / d) * step;
  a.z += (dz / d) * step;
  a.x = Math.min(pen.x1 - 0.3, Math.max(pen.x0 + 0.3, a.x));
  a.z = Math.min(pen.z1 - 0.3, Math.max(pen.z0 + 0.3, a.z));
  const want = Math.atan2(-dx, -dz);
  let turn = want - a.yaw;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  a.yaw += Math.max(-dt * 3, Math.min(dt * 3, turn));
  return true;
}

export const walkerIn = (pen: Pen, rand: () => number = Math.random, speed = 0.8): Walker => {
  const x = pen.x0 + 1 + rand() * (pen.x1 - pen.x0 - 2), z = pen.z0 + 1 + rand() * (pen.z1 - pen.z0 - 2);
  return { x, z, yaw: rand() * Math.PI * 2, tx: x, tz: z, wait: rand() * 3, speed };
};

const box = (g: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color, { finish: 'satin' }));
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
};
/** A leg that swings from the hip: a pivot at the top, the leg hanging below it. */
function leg(g: THREE.Object3D, w: number, h: number, color: string, x: number, y: number, z: number, foot?: string) {
  const hip = new THREE.Group();
  hip.position.set(x, y, z);
  box(hip, w, h, w, color, 0, -h / 2, 0);
  if (foot) box(hip, w * 1.05, h * 0.12, w * 1.05, foot, 0, -h + h * 0.06, 0);
  g.add(hip);
  return hip;
}

/** Build an animal; its legs are in `userData.legs` (for walk()), its front is -z. */
export function animal(kind: AnimalKind, color?: string): THREE.Group {
  const g = new THREE.Group(), legs: THREE.Object3D[] = [];
  if (kind === 'dog') {
    const c = color ?? '#b7793f', dark = '#3b2416';
    box(g, 0.26, 0.24, 0.55, c, 0, 0.36, 0);
    box(g, 0.24, 0.22, 0.24, c, 0, 0.56, -0.32);
    box(g, 0.14, 0.1, 0.16, c, 0, 0.5, -0.5);
    box(g, 0.05, 0.04, 0.03, '#111', 0, 0.54, -0.585);
    for (const s of [-1, 1]) { box(g, 0.06, 0.14, 0.08, dark, s * 0.13, 0.6, -0.3); box(g, 0.035, 0.035, 0.02, '#111', s * 0.06, 0.6, -0.445); }
    box(g, 0.05, 0.05, 0.22, c, 0, 0.5, 0.33).rotation.x = -0.6;
    for (const [x, z] of [[-0.09, -0.18], [0.09, -0.18], [-0.09, 0.2], [0.09, 0.2]]) legs.push(leg(g, 0.08, 0.26, c, x, 0.26, z, dark));
  } else if (kind === 'lion') {
    const c = color ?? '#d9a443', mane = '#8a4b1c';
    box(g, 0.6, 0.55, 1.5, c, 0, 0.95, 0);
    box(g, 0.85, 0.85, 0.4, mane, 0, 1.25, -0.8);
    box(g, 0.5, 0.48, 0.45, c, 0, 1.2, -1.05);
    box(g, 0.26, 0.2, 0.15, '#e8c27a', 0, 1.08, -1.32);
    box(g, 0.08, 0.06, 0.04, '#2b1b12', 0, 1.15, -1.4);
    for (const s of [-1, 1]) box(g, 0.07, 0.07, 0.03, '#2b1b12', s * 0.13, 1.32, -1.29);
    box(g, 0.06, 0.06, 0.75, c, 0, 1.0, 1.05).rotation.x = 0.7;
    box(g, 0.12, 0.14, 0.14, mane, 0, 0.76, 1.33);
    for (const [x, z] of [[-0.2, -0.5], [0.2, -0.5], [-0.2, 0.55], [0.2, 0.55]]) legs.push(leg(g, 0.2, 0.7, c, x, 0.72, z, '#c48d35'));
  } else if (kind === 'giraffe') {
    const c = color ?? '#e9b44c', spot = '#8a4b1c';
    box(g, 0.75, 0.75, 1.5, c, 0, 2.15, 0);
    const neck = new THREE.Group();
    neck.position.set(0, 2.4, -0.6);
    neck.rotation.x = 0.35;
    box(neck, 0.32, 2.0, 0.34, c, 0, 1.0, 0);
    for (const y of [0.4, 1.0, 1.6]) box(neck, 0.34, 0.16, 0.2, spot, 0, y, -0.04);
    box(neck, 0.4, 0.38, 0.75, c, 0, 2.05, -0.2);
    box(neck, 0.06, 0.06, 0.03, '#111', 0, 2.0, -0.59);
    for (const s of [-1, 1]) { box(neck, 0.06, 0.24, 0.06, spot, s * 0.12, 2.35, 0.05); box(neck, 0.05, 0.05, 0.02, '#111', s * 0.16, 2.12, -0.4); }
    g.add(neck);
    for (const [x, z] of [[0.38, -0.4], [-0.38, 0.1], [0.38, 0.5], [-0.38, -0.5], [0, 0.65]]) box(g, 0.02, 0.28, 0.32, spot, x, 2.2, z);
    box(g, 0.06, 0.6, 0.06, c, 0, 2.15, 0.78).rotation.x = 0.4;
    for (const [x, z] of [[-0.24, -0.55], [0.24, -0.55], [-0.24, 0.55], [0.24, 0.55]]) legs.push(leg(g, 0.16, 1.8, c, x, 1.8, z, '#3b2416'));
  } else if (kind === 'zebra') {
    const c = color ?? '#f5f5f4', stripe = '#111827';
    box(g, 0.55, 0.6, 1.3, c, 0, 1.05, 0);
    for (const z of [-0.45, -0.15, 0.15, 0.45]) box(g, 0.57, 0.62, 0.1, stripe, 0, 1.05, z);
    const head = new THREE.Group();
    head.position.set(0, 1.35, -0.7);
    head.rotation.x = -0.5;
    box(head, 0.3, 0.75, 0.3, c, 0, 0.3, 0);
    for (const y of [0.15, 0.4]) box(head, 0.32, 0.08, 0.32, stripe, 0, y, 0);
    box(head, 0.06, 0.7, 0.1, stripe, 0, 0.35, 0.16);
    g.add(head);
    box(g, 0.06, 0.5, 0.06, stripe, 0, 1.0, 0.7).rotation.x = 0.4;
    for (const [x, z] of [[-0.17, -0.45], [0.17, -0.45], [-0.17, 0.45], [0.17, 0.45]]) legs.push(leg(g, 0.14, 0.78, c, x, 0.78, z, stripe));
  } else {
    const c = color ?? '#8b9096';
    box(g, 1.3, 1.3, 2.1, c, 0, 2.0, 0);
    box(g, 0.95, 0.95, 0.8, c, 0, 2.35, -1.25);
    for (const s of [-1, 1]) { box(g, 0.08, 0.9, 0.7, '#7c8187', s * 0.55, 2.3, -1.05); box(g, 0.08, 0.06, 0.4, '#f5f0e1', s * 0.25, 1.9, -1.75); box(g, 0.07, 0.07, 0.03, '#111', s * 0.3, 2.55, -1.66); }
    const trunk = new THREE.Group();
    trunk.position.set(0, 2.05, -1.65);
    box(trunk, 0.24, 1.1, 0.24, c, 0, -0.5, 0);
    trunk.rotation.x = 0.2;
    g.add(trunk);
    g.userData.trunk = trunk;
    box(g, 0.08, 0.7, 0.08, c, 0, 1.9, 1.1).rotation.x = 0.3;
    for (const [x, z] of [[-0.4, -0.7], [0.4, -0.7], [-0.4, 0.7], [0.4, 0.7]]) legs.push(leg(g, 0.42, 1.4, c, x, 1.4, z, '#6b7075'));
  }
  g.userData.legs = legs;
  joinColours(g, true, new Set(Object.values(g.userData).flat()));
  return g;
}

/** Swing the legs: `phase` runs on while it walks; `amount` 0 (standing) to 1. */
export function walk(g: THREE.Group, phase: number, amount: number) {
  const legs = g.userData.legs as THREE.Object3D[] | undefined;
  // front-left with back-right, then front-right with back-left
  legs?.forEach((l, i) => { l.rotation.x = Math.sin(phase + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45 * amount; });
  const trunk = g.userData.trunk as THREE.Object3D | undefined;
  if (trunk) trunk.rotation.x = 0.2 + Math.sin(phase * 0.5) * 0.15;
}

/** A little fish (its front is -z) for the tanks. */
export function fish(color: string): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), paint(color, { finish: 'gloss' }));
  body.scale.set(0.6, 0.9, 1.4);
  g.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.12, 4), paint(color, { finish: 'gloss' }));
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = 0.17;
  g.add(tail);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), paint('#111', { finish: 'gloss' })); e.position.set(s * 0.05, 0.03, -0.09); g.add(e); }
  joinColours(g);
  return g;
}
