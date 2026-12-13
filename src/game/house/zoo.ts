// Noqu Zoo, on the open ground south-west of the shops (the kids, Dec 2026): four pens behind tall fences (lions,
// giraffes, elephants, zebras), paths between them, a fish tank at the far end. And the pets at home: two dogs in
// the back yard. The animals wander their pens (animals.ts); the fences are solid and too tall to jump.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './layout.ts';
import { paint } from './models.ts';
import { canvasTexture } from './textures.ts';
import { animal, fish, walk, wander, walkerIn, type AnimalKind, type Pen, type Walker } from './animals.ts';
import type { Solid } from './collision.ts';

export const ZOO = { x0: -52, x1: -18, z0: 108, z1: 138 };
/** The path down the middle (and the entrance arch at its north end). */
export const ZOO_PATH = { x0: -39, x1: -35 };
export const ZOO_PENS: { kind: AnimalKind; name: string; pen: Pen; count: number }[] = [
  { kind: 'lion', name: 'Lions', pen: { x0: -52, x1: -39, z0: 110, z1: 121 }, count: 2 },
  { kind: 'giraffe', name: 'Giraffes', pen: { x0: -35, x1: -18, z0: 110, z1: 121 }, count: 2 },
  { kind: 'elephant', name: 'Elephants', pen: { x0: -52, x1: -39, z0: 125, z1: 136 }, count: 1 },
  { kind: 'zebra', name: 'Zebras', pen: { x0: -35, x1: -18, z0: 125, z1: 136 }, count: 3 },
];
/** The fish tank at the south end of the path. */
export const TANK = { x0: -38.6, x1: -35.4, z0: 136.6, z1: 138.2, h: 1.6 };
const FENCE_H = 3.2, FENCE_T = 0.2;

/** The pets at home: their names and the patch of back yard they roam (clear of the washing line and the garden). */
export const PETS: { name: string; color: string; pen: Pen; says: string }[] = [
  { name: 'Bingo', color: '#b7793f', pen: { x0: 3.2, x1: 9.6, z0: -12.2, z1: -9.4 }, says: 'Woof woof! (Bingo wags his tail and rolls over for a belly rub)' },
  { name: 'Snowy', color: '#f1ede4', pen: { x0: 3.2, x1: 9.6, z0: -12.2, z1: -9.4 }, says: 'Arf! (Snowy licks your hand and runs in a circle)' },
];

/** The fences, solid all the way up (no `top`), with the tank. */
export function zooSolids(): Solid[] {
  const out: Solid[] = [];
  for (const { pen } of ZOO_PENS) {
    out.push({ x0: pen.x0, x1: pen.x1, z0: pen.z0 - FENCE_T / 2, z1: pen.z0 + FENCE_T / 2 });
    out.push({ x0: pen.x0, x1: pen.x1, z0: pen.z1 - FENCE_T / 2, z1: pen.z1 + FENCE_T / 2 });
    out.push({ x0: pen.x0 - FENCE_T / 2, x1: pen.x0 + FENCE_T / 2, z0: pen.z0, z1: pen.z1 });
    out.push({ x0: pen.x1 - FENCE_T / 2, x1: pen.x1 + FENCE_T / 2, z0: pen.z0, z1: pen.z1 });
  }
  out.push({ x0: TANK.x0, x1: TANK.x1, z0: TANK.z0, z1: TANK.z1 });
  return out;
}

const boxGeo = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};

interface Beast { g: THREE.Group; w: Walker; pen: Pen; phase: number }

/** The zoo and the pets: build once, then update() every frame. */
export class Animals {
  readonly group = new THREE.Group();
  private beasts: Beast[] = [];
  /** The pets, in PETS order. */
  readonly pets: Beast[] = [];
  private fishes: { g: THREE.Group; r: number; speed: number; y: number; off: number }[] = [];

  constructor() {
    const parts = new Map<string, THREE.BufferGeometry[]>();
    const put = (color: string, g: THREE.BufferGeometry) => { const l = parts.get(color) ?? []; l.push(g); parts.set(color, l); };
    // the fences: a low stone wall, tall bars, a rail on top
    for (const { pen } of ZOO_PENS) {
      const y = heightAt((pen.x0 + pen.x1) / 2, (pen.z0 + pen.z1) / 2);
      const sides: [number, number, number, number][] = [[pen.x0, pen.z0, pen.x1, pen.z0], [pen.x0, pen.z1, pen.x1, pen.z1], [pen.x0, pen.z0, pen.x0, pen.z1], [pen.x1, pen.z0, pen.x1, pen.z1]];
      for (const [ax, az, bx, bz] of sides) {
        const len = Math.hypot(bx - ax, bz - az), along = ax === bx ? 'z' : 'x';
        const t = FENCE_T / 2;
        put('#a8a29e', along === 'x' ? boxGeo(ax, y, az - t, bx, y + 0.7, az + t) : boxGeo(ax - t, y, az, ax + t, y + 0.7, bz));
        put('#374151', along === 'x' ? boxGeo(ax, y + FENCE_H - 0.08, az - 0.05, bx, y + FENCE_H, az + 0.05) : boxGeo(ax - 0.05, y + FENCE_H - 0.08, az, ax + 0.05, y + FENCE_H, bz));
        for (let d = 0.25; d < len; d += 0.45) {
          const x = along === 'x' ? ax + d : ax, z = along === 'z' ? az + d : az;
          put('#374151', boxGeo(x - 0.025, y + 0.7, z - 0.025, x + 0.025, y + FENCE_H, z + 0.025));
        }
      }
      // inside: sandy ground, a water trough, a shady tree
      put('#d6c08b', boxGeo(pen.x0 + 0.1, y + 0.01, pen.z0 + 0.1, pen.x1 - 0.1, y + 0.03, pen.z1 - 0.1));
      put('#64748b', boxGeo(pen.x1 - 2.6, y, pen.z1 - 1.2, pen.x1 - 0.6, y + 0.45, pen.z1 - 0.5));
      put('#38bdf8', boxGeo(pen.x1 - 2.5, y + 0.3, pen.z1 - 1.1, pen.x1 - 0.7, y + 0.42, pen.z1 - 0.6));
      put('#7c4a24', boxGeo(pen.x0 + 1.2, y, pen.z1 - 2.2, pen.x0 + 1.6, y + 3.4, pen.z1 - 1.8));
      put('#3f7d3a', boxGeo(pen.x0 + 0.2, y + 3.0, pen.z1 - 3.2, pen.x0 + 2.6, y + 4.2, pen.z1 - 0.8));
    }
    // the path, the tank's stand, and the arch's pillars
    const py = heightAt(-37, ZOO.z0);
    put('#c8b28a', boxGeo(ZOO_PATH.x0, heightAt(-37, 123) + 0.01, ZOO.z0 - 2, ZOO_PATH.x1, heightAt(-37, 123) + 0.04, ZOO.z1));
    put('#c8b28a', boxGeo(ZOO.x0, heightAt(-37, 123) + 0.01, 121.1, ZOO.x1, heightAt(-37, 123) + 0.04, 124.9));
    const ty = heightAt(-37, TANK.z0);
    put('#1f2937', boxGeo(TANK.x0, ty, TANK.z0, TANK.x1, ty + 0.6, TANK.z1));
    put('#e7d7a9', boxGeo(TANK.x0 + 0.05, ty + 0.6, TANK.z0 + 0.05, TANK.x1 - 0.05, ty + 0.7, TANK.z1 - 0.05));
    for (const x of [ZOO_PATH.x0 - 0.3, ZOO_PATH.x1 + 0.3]) put('#7c4a24', boxGeo(x - 0.25, py, ZOO.z0 - 2.25, x + 0.25, py + 4.2, ZOO.z0 - 1.75));
    for (const [color, list] of parts) {
      const m = new THREE.Mesh(mergeGeometries(list), paint(color, { finish: 'satin' }));
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
    // the sign over the way in
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.0, 0.15), new THREE.MeshStandardMaterial({
      map: canvasTexture(520, 100, (c, w, h) => {
        c.fillStyle = '#14532d'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#fde68a'; c.font = 'bold 60px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('🦒 NOQU ZOO 🦁', w / 2, h / 2 + 3);
      }),
      roughness: 0.6,
    }));
    sign.position.set(-37, py + 3.7, ZOO.z0 - 2);
    sign.rotation.y = Math.PI;   // read from the town side (north, -z)
    this.group.add(sign);
    // a signpost by McFarlane Road, at the west end of the shops, where the way to the zoo starts
    const sy = heightAt(-63.2, 29.2);
    const post = new THREE.Mesh(boxGeo(-63.28, sy, 29.12, -63.12, sy + 2.4, 29.28), paint('#7c4a24', { finish: 'satin' }));
    const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.08), new THREE.MeshStandardMaterial({
      map: canvasTexture(320, 100, (c, w, h) => {
        c.fillStyle = '#14532d'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#fde68a'; c.font = 'bold 50px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('🦒 Zoo ↓', w / 2, h / 2 + 3);
      }),
      roughness: 0.6,
    }));
    arrow.position.set(-63.2, sy + 2.1, 29.2);
    arrow.rotation.y = Math.PI;
    this.group.add(post, arrow);
    // the glass and the water, and fish swimming round in it
    const glass = new THREE.Mesh(boxGeo(TANK.x0, ty + 0.7, TANK.z0, TANK.x1, ty + TANK.h + 0.6, TANK.z1), new THREE.MeshStandardMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.32, roughness: 0.1, depthWrite: false }));
    this.group.add(glass);
    ['#f97316', '#facc15', '#ef4444', '#3b82f6', '#a855f7', '#22c55e'].forEach((c, i) => {
      const f = fish(c);
      this.group.add(f);
      this.fishes.push({ g: f, r: 0.5 + (i % 3) * 0.3, speed: 0.6 + i * 0.12, y: ty + 0.95 + (i % 3) * 0.35, off: i * 1.1 });
    });
    // the animals, and the dogs at home
    let seed = 7;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const p of ZOO_PENS) for (let i = 0; i < p.count; i++) this.addBeast(animal(p.kind), p.pen, rand, p.kind === 'elephant' ? 0.5 : 0.8);
    for (const p of PETS) this.pets.push(this.addBeast(animal('dog', p.color), p.pen, rand, 1.1));
    this.beasts.forEach((b) => this.place(b));
  }

  /** Fish in the sea (swim.ts SEA), in a shoal off the middle of the beach. */
  addSeaFish(sea: { x0: number; x1: number; z0: number; z1: number; y: number }, at: number) {
    ['#f97316', '#facc15', '#38bdf8', '#f472b6', '#a3e635', '#fb7185', '#fde047', '#60a5fa'].forEach((c, i) => {
      const f = fish(c);
      f.scale.setScalar(1.6);
      this.group.add(f);
      this.seaFish.push({ g: f, cx: at + (i % 4) * 6, cz: sea.z0 + 5 + (i % 3) * 3, r: 1.5 + (i % 3), speed: 0.35 + i * 0.05, y: sea.y - 0.45, off: i });
    });
  }
  private seaFish: { g: THREE.Group; cx: number; cz: number; r: number; speed: number; y: number; off: number }[] = [];

  private addBeast(g: THREE.Group, pen: Pen, rand: () => number, speed: number): Beast {
    const b: Beast = { g, w: walkerIn(pen, rand, speed), pen, phase: rand() * 6 };
    this.group.add(g);
    this.beasts.push(b);
    return b;
  }
  private place(b: Beast) {
    b.g.position.set(b.w.x, heightAt(b.w.x, b.w.z), b.w.z);
    b.g.rotation.y = b.w.yaw;
  }

  /** Move everything on. `still`: a pet you're petting stays put. */
  update(dt: number, t: number, still = -1) {
    this.beasts.forEach((b) => {
      const moving = this.pets.indexOf(b) === still && still >= 0 ? false : wander(b.w, b.pen, dt);
      if (moving) b.phase += dt * b.w.speed * 7;
      walk(b.g, b.phase, moving ? 1 : 0);
      this.place(b);
    });
    for (const f of this.seaFish) {
      const a = t * f.speed + f.off;
      f.g.position.set(f.cx + Math.cos(a) * f.r, f.y + Math.sin(a * 1.7) * 0.06, f.cz + Math.sin(a) * f.r * 0.6);
      f.g.rotation.y = -a;
    }
    const cx = (TANK.x0 + TANK.x1) / 2, cz = (TANK.z0 + TANK.z1) / 2;
    for (const f of this.fishes) {
      const a = t * f.speed + f.off;
      f.g.position.set(cx + Math.cos(a) * f.r * 1.9, f.y + Math.sin(a * 2.3) * 0.08, cz + Math.sin(a) * f.r * 0.45);
      f.g.rotation.y = -a;   // nose along the way it swims
    }
  }
}
