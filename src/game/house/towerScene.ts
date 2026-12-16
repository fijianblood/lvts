// What you see at the Noqu Tower site (towerSite.ts): the fence and its sign, the
// soil and gravel heaps, the tipping bay, the pallets waiting for the crane, the
// tower (one floor more each time the crane puts a pallet on top) and the tower
// crane, which turns, runs its trolley in and out, and lowers its hook. The engine
// does the playing; this only draws, and says what's solid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, type Finish } from './models.ts';
import { canvasTexture } from './textures.ts';
import type { OBB } from './collision.ts';
import { SITE, SITE_Y, TOWER_RECT, FLOOR_H, CRANE, CRANE_BOX, PALLETS, TIP_BAY, SOIL, GRAVEL, GATES, fenceLines, jibHeight, towerTop, hookSpot, FLOORS_MAX, TOWER, type TowerState } from './towerSite.ts';

/** Boxes merged into one mesh per colour (a handful of draw calls for a whole tower). */
class Boxes {
  private by = new Map<string, THREE.BufferGeometry[]>();
  box(color: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, finish: Finish = 'satin') {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const k = `${color}|${finish}`;
    (this.by.get(k) ?? this.by.set(k, []).get(k)!).push(g);
  }
  /** A thin bar from a to b. */
  bar(color: string, a: [number, number, number], b: [number, number, number], t: number, finish: Finish = 'gloss') {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    const g = new THREE.BoxGeometry(t, t, len);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize()));
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const k = `${color}|${finish}`;
    (this.by.get(k) ?? this.by.set(k, []).get(k)!).push(g);
  }
  into(parent: THREE.Object3D, emissive?: Record<string, string>) {
    for (const [k, list] of this.by) {
      const [color, finish] = k.split('|');
      const m = new THREE.Mesh(mergeGeometries(list), paint(color, { finish: finish as Finish, brick: true, emissive: emissive?.[color] }));
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
    }
    this.by.clear();
  }
}

const CRANE_C = '#f5c518', CONCRETE = '#d9d6cf', GLASS = '#7fb6d9', STEEL = '#59606b';
const disposeAll = (g: THREE.Object3D) => g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });

export class TowerScene {
  readonly root = new THREE.Group();
  private tower = new THREE.Group();
  private mast = new THREE.Group();
  /** The turning top of the crane (jib, counter-jib, cab); its trolley, cable and hook. */
  private top = new THREE.Group();
  private trolley = new THREE.Group();
  private cable: THREE.Mesh;
  private hook = new THREE.Group();
  private carried: THREE.Group;
  private pallets: THREE.Group[] = [];
  private sign: THREE.Mesh;
  private shown = -1;
  /** Everything here you bump into (the fence, the tower, the crane's mast, the control box). */
  readonly solids: OBB[] = [];

  constructor() {
    this.root.add(this.tower, this.mast, this.top);
    const b = new Boxes();
    // the lot: packed dirt, a little above the road
    b.box('#b59a74', SITE.x0, SITE_Y - 0.02, SITE.z0, SITE.x1, SITE_Y + 0.03, SITE.z1, 'matte');
    // the fence: white and orange site panels on posts, open at the gates
    for (const [x0, z0, x1, z1] of fenceLines()) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n; b.box('#8b9098', x - 0.08, SITE_Y, z - 0.08, x + 0.08, SITE_Y + 2, z + 0.08, 'metal'); }
      const tx = x0 === x1 ? 0.04 : 0, tz = z0 === z1 ? 0.04 : 0;
      b.box('#f1f5f9', Math.min(x0, x1) - tx, SITE_Y + 0.35, Math.min(z0, z1) - tz, Math.max(x0, x1) + tx, SITE_Y + 1.85, Math.max(z0, z1) + tz);
      b.box('#f97316', Math.min(x0, x1) - tx * 1.5, SITE_Y + 0.9, Math.min(z0, z1) - tz * 1.5, Math.max(x0, x1) + tx * 1.5, SITE_Y + 1.25, Math.max(z0, z1) + tz * 1.5, 'gloss');
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      this.solids.push({ cx, cz, hx: x0 === x1 ? 0.12 : len / 2, hz: z0 === z1 ? 0.12 : len / 2, angle: 0 });
    }
    // the heaps: soil for the excavator, gravel for the loader (stepped like bricks)
    for (const [h, colors] of [[SOIL, ['#6b4a2b', '#7a5632', '#5c3f24']], [GRAVEL, ['#9aa0a6', '#b3b8bd', '#868c93']]] as const) {
      for (let k = 0; k < 4; k++) {
        const r = h.r * (1 - k * 0.22), y = SITE_Y + k * 0.55;
        b.box(colors[k % 3], h.x - r, y, h.z - r * 0.85, h.x + r, y + 0.6, h.z + r * 0.85, 'matte');
      }
    }
    // the tipping bay: yellow lines on the ground, and a sign
    const T = TIP_BAY, ly = SITE_Y + 0.05;
    for (const [x0, z0, x1, z1] of [[T.x0, T.z0, T.x1, T.z0 + 0.25], [T.x0, T.z1 - 0.25, T.x1, T.z1], [T.x0, T.z0, T.x0 + 0.25, T.z1], [T.x1 - 0.25, T.z0, T.x1, T.z1]]) b.box('#facc15', x0, ly, z0, x1, ly + 0.03, z1, 'gloss');
    // the pallets' pads by the crane
    for (const p of PALLETS) b.box('#6b7280', p.x - 1.4, ly, p.z - 1.4, p.x + 1.4, ly + 0.03, p.z + 1.4);
    // the crane's control box
    b.box('#4b5563', CRANE_BOX.x - 0.4, SITE_Y, CRANE_BOX.z - 0.3, CRANE_BOX.x + 0.4, SITE_Y + 1.3, CRANE_BOX.z + 0.3, 'gloss');
    b.box('#facc15', CRANE_BOX.x - 0.42, SITE_Y + 1.0, CRANE_BOX.z - 0.32, CRANE_BOX.x + 0.42, SITE_Y + 1.15, CRANE_BOX.z + 0.32, 'gloss');
    this.solids.push({ cx: CRANE_BOX.x, cz: CRANE_BOX.z, hx: 0.42, hz: 0.32, angle: 0 });
    b.into(this.root);
    // a sign by the south gate: how far the tower has got
    const g = GATES.find((x) => x.side === 'south')!;
    this.sign = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 0.12), new THREE.MeshStandardMaterial({ color: '#13254a' }));
    this.sign.position.set(g.from - 2.6, SITE_Y + 3.2, SITE.z1 + 0.3);
    const legs = new Boxes();
    for (const dx of [-1.6, 1.6]) legs.box('#13254a', g.from - 2.6 + dx - 0.07, SITE_Y, SITE.z1 + 0.23, g.from - 2.6 + dx + 0.07, SITE_Y + 2.2, SITE.z1 + 0.37, 'gloss');
    legs.into(this.root);
    this.root.add(this.sign);
    // the pallets: a wooden pallet with a stack of blocks
    for (const p of PALLETS) { const pg = this.palletModel(); pg.position.set(p.x, SITE_Y, p.z); pg.visible = false; this.pallets.push(pg); this.root.add(pg); }
    // the crane's trolley, cable and hook (the hook can carry a pallet)
    const tb = new Boxes();
    tb.box(STEEL, -0.9, -0.5, -0.7, 0.9, 0, 0.7, 'metal');
    tb.into(this.trolley);
    this.top.add(this.trolley);
    this.cable = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1, 0.06), paint('#1f2937', { finish: 'satin' }));
    this.root.add(this.cable);
    const hb = new Boxes();
    hb.box('#facc15', -0.35, 0, -0.25, 0.35, 0.7, 0.25, 'gloss');
    hb.box('#1f2937', -0.08, -0.45, -0.08, 0.08, 0, 0.08, 'metal');
    hb.into(this.hook);
    this.carried = this.palletModel();
    this.carried.position.y = -2.3;
    this.carried.visible = false;
    this.hook.add(this.carried);
    this.root.add(this.hook);
    this.solids.push({ cx: CRANE.x, cz: CRANE.z, hx: 1.0, hz: 1.0, angle: 0 });
    this.solids.push({ cx: (TOWER_RECT.x0 + TOWER_RECT.x1) / 2, cz: (TOWER_RECT.z0 + TOWER_RECT.z1) / 2, hx: (TOWER_RECT.x1 - TOWER_RECT.x0) / 2, hz: (TOWER_RECT.z1 - TOWER_RECT.z0) / 2, angle: 0 });
    this.setTower({ floors: 0, loads: 0, pallets: 0 }, false);
  }

  private palletModel(): THREE.Group {
    const g = new THREE.Group(), b = new Boxes();
    b.box('#a16207', -1.1, 0, -1.0, 1.1, 0.18, 1.0, 'matte');
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) b.box(k ? '#d9d6cf' : '#b45309', -1.0 + i * 1.02, 0.18 + k * 0.48, -0.9 + j * 0.92, -0.04 + i * 1.02, 0.64 + k * 0.48, -0.02 + j * 0.92, 'satin');
    b.into(g);
    return g;
  }

  /** Draw the tower as far as it has got, the crane tall enough for it, the waiting pallets, and the sign. */
  setTower(s: TowerState, carrying: boolean) {
    this.pallets.forEach((p, i) => { p.visible = i < s.pallets - (carrying ? 1 : 0); });
    this.carried.visible = carrying;
    if (s.floors === this.shown) return;
    this.shown = s.floors;
    this.buildTower(s.floors);
    this.buildCrane(s.floors);
    // the sign
    (this.sign.material as THREE.MeshStandardMaterial).map?.dispose();
    const done = s.floors >= FLOORS_MAX;
    (this.sign.material as THREE.MeshStandardMaterial).map = canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#13254a'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#facc15'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
      c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = 'bold 60px system-ui, sans-serif'; c.fillText('NOQU TOWER', w / 2, 70);
      c.font = 'bold 44px system-ui, sans-serif'; c.fillStyle = '#facc15';
      c.fillText(done ? 'Finished! 50 floors' : `Floor ${s.floors} of ${FLOORS_MAX}`, w / 2, 140);
      c.font = '600 28px system-ui, sans-serif'; c.fillStyle = '#ffffff';
      c.fillText('Built by Noqublox players', w / 2, 200);
    });
    (this.sign.material as THREE.MeshStandardMaterial).color.set('#ffffff');
    (this.sign.material as THREE.MeshStandardMaterial).needsUpdate = true;
  }

  private buildTower(floors: number) {
    disposeAll(this.tower);
    this.tower.clear();
    const b = new Boxes(), R = TOWER_RECT;
    // the foundation slab, with starter bars sticking up while nothing stands on it
    b.box(CONCRETE, R.x0 - 0.6, SITE_Y, R.z0 - 0.6, R.x1 + 0.6, SITE_Y + 0.35, R.z1 + 0.6);
    const cols = [R.x0, R.x0 + 6, R.x0 + 12, R.x1].flatMap((x) => [R.z0, R.z0 + 6, R.z0 + 12, R.z1].filter((z) => x === R.x0 || x === R.x1 || z === R.z0 || z === R.z1).map((z) => [x, z] as const));
    for (let k = 0; k < floors; k++) {
      const y0 = SITE_Y + 0.35 + k * FLOOR_H, y1 = y0 + FLOOR_H;
      // columns at the corners and along the sides, a glass band between them, a slab on top
      for (const [x, z] of cols) b.box(CONCRETE, x - 0.35, y0, z - 0.35, x + 0.35, y1, z + 0.35);
      const gy0 = y0 + 0.15, gy1 = y1 - 0.4;
      if (k === 0) {
        // the ground floor: glass with a wide entrance on the south side
        b.box(GLASS, R.x0 + 0.1, gy0, R.z0 + 0.1, R.x1 - 0.1, gy1, R.z0 + 0.25, 'gloss');
        b.box(GLASS, R.x0 + 0.1, gy0, R.z0 + 0.1, R.x0 + 0.25, gy1, R.z1 - 0.1, 'gloss');
        b.box(GLASS, R.x1 - 0.25, gy0, R.z0 + 0.1, R.x1 - 0.1, gy1, R.z1 - 0.1, 'gloss');
        b.box(GLASS, R.x0 + 0.1, gy0, R.z1 - 0.25, R.x0 + 6.5, gy1, R.z1 - 0.1, 'gloss');
        b.box(GLASS, R.x1 - 6.5, gy0, R.z1 - 0.25, R.x1 - 0.1, gy1, R.z1 - 0.1, 'gloss');
      } else {
        b.box(GLASS, R.x0 + 0.1, gy0, R.z0 + 0.1, R.x1 - 0.1, gy1, R.z1 - 0.1, 'gloss');
      }
      b.box(CONCRETE, R.x0 - 0.15, y1 - 0.4, R.z0 - 0.15, R.x1 + 0.15, y1, R.z1 + 0.15);
      // every fifth floor a band of brand colour, so you can count them from far away
      if ((k + 1) % 5 === 0) b.box('#2563eb', R.x0 - 0.2, y1 - 0.4, R.z0 - 0.2, R.x1 + 0.2, y1 - 0.15, R.z1 + 0.2, 'gloss');
    }
    const topY = SITE_Y + 0.35 + floors * FLOOR_H;
    if (floors < FLOORS_MAX) {
      // the floor being built: bare columns, starter bars and yellow scaffolding round the edge
      for (const [x, z] of cols) { b.box(CONCRETE, x - 0.35, topY, z - 0.35, x + 0.35, topY + 1.4, z + 0.35); b.box('#7c2d12', x - 0.05, topY + 1.4, z - 0.05, x + 0.05, topY + 2.2, z + 0.05, 'metal'); }
      for (const y of [topY + 1.0, topY + 2.0]) {
        b.box('#facc15', R.x0 - 1.0, y, R.z0 - 1.0, R.x1 + 1.0, y + 0.08, R.z0 - 0.9, 'gloss');
        b.box('#facc15', R.x0 - 1.0, y, R.z1 + 0.9, R.x1 + 1.0, y + 0.08, R.z1 + 1.0, 'gloss');
        b.box('#facc15', R.x0 - 1.0, y, R.z0 - 1.0, R.x0 - 0.9, y + 0.08, R.z1 + 1.0, 'gloss');
        b.box('#facc15', R.x1 + 0.9, y, R.z0 - 1.0, R.x1 + 1.0, y + 0.08, R.z1 + 1.0, 'gloss');
      }
    } else {
      // finished: a crown on the roof and a light at the very top
      b.box('#1e3a8a', R.x0 + 2, topY, R.z0 + 2, R.x1 - 2, topY + 4, R.z1 - 2, 'gloss');
      b.box('#e5e7eb', (R.x0 + R.x1) / 2 - 0.2, topY + 4, (R.z0 + R.z1) / 2 - 0.2, (R.x0 + R.x1) / 2 + 0.2, topY + 16, (R.z0 + R.z1) / 2 + 0.2, 'metal');
      b.box('#ef4444', (R.x0 + R.x1) / 2 - 0.4, topY + 16, (R.z0 + R.z1) / 2 - 0.4, (R.x0 + R.x1) / 2 + 0.4, topY + 16.8, (R.z0 + R.z1) / 2 + 0.4, 'gloss');
    }
    b.into(this.tower, { [GLASS]: '#1d4f73', '#ef4444': '#ef4444' });
  }

  private buildCrane(floors: number) {
    for (const g of [this.mast]) { disposeAll(g); g.clear(); }
    for (const c of [...this.top.children]) if (c !== this.trolley) { disposeAll(c); this.top.remove(c); }
    const jy = jibHeight(floors), b = new Boxes(), h = 0.9;
    // the mast: four corner posts with cross braces every 3 m, on a concrete base
    b.box(CONCRETE, CRANE.x - 2, SITE_Y, CRANE.z - 2, CRANE.x + 2, SITE_Y + 0.6, CRANE.z + 2);
    for (const [dx, dz] of [[-h, -h], [h, -h], [h, h], [-h, h]]) b.box(CRANE_C, CRANE.x + dx - 0.1, SITE_Y + 0.6, CRANE.z + dz - 0.1, CRANE.x + dx + 0.1, jy, CRANE.z + dz + 0.1, 'gloss');
    for (let y = SITE_Y + 0.6; y < jy - 1; y += 3) {
      for (const [a, c] of [[[-h, -h], [h, -h]], [[h, -h], [h, h]], [[h, h], [-h, h]], [[-h, h], [-h, -h]]] as const) {
        b.bar(CRANE_C, [CRANE.x + a[0], y, CRANE.z + a[1]], [CRANE.x + c[0], y + 3, CRANE.z + c[1]], 0.08);
        b.box(CRANE_C, Math.min(CRANE.x + a[0], CRANE.x + c[0]) - 0.05, y - 0.05, Math.min(CRANE.z + a[1], CRANE.z + c[1]) - 0.05, Math.max(CRANE.x + a[0], CRANE.x + c[0]) + 0.05, y + 0.05, Math.max(CRANE.z + a[1], CRANE.z + c[1]) + 0.05, 'gloss');
      }
    }
    b.into(this.mast);
    // the turning top, in its own frame: the jib along +x, the counter-jib along -x, the cab and the apex
    this.top.position.set(CRANE.x, jy, CRANE.z);
    const t = new Boxes(), J = CRANE.reachMax + 2;
    t.box(CRANE_C, -1.2, 0, -1.2, 1.2, 0.5, 1.2, 'gloss');
    for (const dz of [-0.7, 0.7]) t.box(CRANE_C, 0, 0.5, dz - 0.08, J, 0.66, dz + 0.08, 'gloss');
    t.box(CRANE_C, 0, 1.6, -0.08, J * 0.6, 1.76, 0.08, 'gloss');
    for (let x = 0; x < J; x += 2.5) { t.bar(CRANE_C, [x, 0.58, -0.7], [x + 1.25, 1.68, 0], 0.07); t.bar(CRANE_C, [x + 1.25, 1.68, 0], [x + 2.5, 0.58, 0.7], 0.07); }
    for (const dz of [-0.7, 0.7]) t.box(CRANE_C, -11, 0.5, dz - 0.08, 0, 0.66, dz + 0.08, 'gloss');
    t.box('#4b5563', -11, 0, -1.3, -7.5, 2.4, 1.3, 'satin');                 // counterweights
    t.box(CRANE_C, -0.5, 0.5, -0.5, 0.5, 6.5, 0.5, 'gloss');                  // the apex
    t.bar('#1f2937', [0, 6.5, 0], [J * 0.75, 1.7, 0], 0.05, 'metal');
    t.bar('#1f2937', [0, 6.5, 0], [-10, 0.7, 0], 0.05, 'metal');
    t.box('#e5e7eb', 0.4, -2.2, 1.0, 2.4, 0, 2.6, 'gloss');                    // the operator's cab
    t.box(GLASS, 2.4, -1.9, 1.1, 2.45, -0.4, 2.5, 'gloss');
    t.box('#ef4444', -0.25, 6.5, -0.25, 0.25, 7.0, 0.25, 'gloss');            // a warning light on top
    t.into(this.top, { '#ef4444': '#ef4444' });
  }

  /** Put the crane where it is: `slew` turns the jib (0 east, toward +z as it grows), `reach` the trolley's distance, `hookY` the hook's height. */
  setCrane(slew: number, reach: number, hookY: number, floors: number) {
    const jy = jibHeight(floors);
    this.top.rotation.y = -slew;
    this.trolley.position.set(Math.max(CRANE.reachMin, Math.min(CRANE.reachMax, reach)), 0.5, 0);
    const h = hookSpot(slew, reach);
    this.hook.position.set(h.x, hookY, h.z);
    const len = Math.max(0.2, jy - hookY - 0.4);
    this.cable.scale.y = len;
    this.cable.position.set(h.x, hookY + 0.7 + len / 2, h.z);
  }

  dispose() { disposeAll(this.root); }
}

/** How high the hook hangs when it isn't lowered. */
export const hookRest = (floors: number) => jibHeight(floors) - 7;
export const LOADS_PER_FLOOR = TOWER.loadsPerFloor;
export { towerTop };
