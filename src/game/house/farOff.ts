// Not drawing what can't be seen (stage 3 of the speed plan, Josese, 28 Dec 2026): things too small to make out from here, the
// inside of the house from down the road, and the street from a room when no window or outside door is in view.
import * as THREE from 'three';

/** Something this share of the height of the picture (half its size) or less isn't drawn: about 2 pixels on a phone. */
export const TINY = 0.0028;
/** The furniture is drawn when you're this near the house (m); from further you can't make it out through the windows. */
export const FURNITURE_FAR = 24;
/** How much of a sweep is done each frame. */
const SWEEP = 12;

/** Is a ball of radius `r`, `d` away, too small to make out? `lens` is tan(half the up-and-down view). A thing already hidden needs to be a bit bigger to come back, so it doesn't flicker. */
export function tooSmall(r: number, d: number, lens: number, hidden = false) {
  return d > r * 4 && r / (d * lens) / 2 < TINY * (hidden ? 1.15 : 1);
}

/** How far (x, z) is from a rectangle on the ground; 0 inside it. */
export function awayFrom(b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) {
  return Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
}

/**
 * Hides each separate thing that's too small to see from the camera, a twelfth of them each frame. It uses the drawing layer,
 * not `visible`, because the game itself shows and hides things with `visible`.
 */
export class TinyThings {
  private list: THREE.Mesh[] = [];
  private next = 0;
  private at = new THREE.Vector3();
  private was = new THREE.Vector3(Infinity, 0, 0);

  step(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const eye = camera.position, lens = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
    // after a jump (a teleport, a new game) look at everything at once
    const jumped = eye.distanceToSquared(this.was) > 64;
    this.was.copy(eye);
    if (jumped || this.next >= this.list.length) this.collect(scene);
    const end = jumped ? this.list.length : Math.min(this.list.length, this.next + Math.ceil(this.list.length / SWEEP));
    for (; this.next < end; this.next++) {
      const m = this.list[this.next], g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = g.boundingSphere!;
      if (!(s.radius > 0)) continue;
      const hidden = m.layers.mask === 0;
      const small = tooSmall(s.radius * m.matrixWorld.getMaxScaleOnAxis(), this.at.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(eye), lens, hidden);
      if (small !== hidden) m.layers.mask = small ? 0 : 1;
    }
  }

  private collect(scene: THREE.Scene) {
    this.next = 0;
    this.list.length = 0;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      // many-in-one meshes and those that follow you (the sky) are left alone; so is anything using layers for itself
      if (m.isMesh && m.frustumCulled && !(m as THREE.InstancedMesh).isInstancedMesh && (m.layers.mask === 1 || m.layers.mask === 0)) this.list.push(m);
    });
  }
}

/** Is any of these boxes (the windows and outside doors) in the camera's view? */
export function anyInView(boxes: THREE.Box3[], camera: THREE.Camera, frustum = new THREE.Frustum(), m = new THREE.Matrix4()) {
  frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return boxes.some((b) => frustum.intersectsBox(b));
}

/** A straight piece of wall seen from above, with nothing to look through. */
export interface Span { ax: number; az: number; bx: number; bz: number }
/** Does the line from (x, z) to (tx, tz) cross this piece of wall? */
function crosses(s: Span, x: number, z: number, tx: number, tz: number) {
  const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return side(x, z, tx, tz, s.ax, s.az) * side(x, z, tx, tz, s.bx, s.bz) < 0 && side(s.ax, s.az, s.bx, s.bz, x, z) * side(s.ax, s.az, s.bx, s.bz, tx, tz) < 0;
}
/** Can any of this window or doorway be seen from (x, z), past the walls between the rooms? Looked at every few centimetres along it. */
export function seenPast(walls: Span[], w: Span, x: number, z: number) {
  const n = Math.max(2, Math.ceil(Math.hypot(w.bx - w.ax, w.bz - w.az) / 0.05));
  for (let i = 0; i <= n; i++) {
    const tx = w.ax + ((w.bx - w.ax) * i) / n, tz = w.az + ((w.bz - w.az) * i) / n;
    if (!walls.some((s) => crosses(s, x, z, tx, tz))) return true;
  }
  return false;
}

/** Work that can wait, done a little each frame, the nearest block first: the far streets are built this way, so the game opens sooner. */
export class Later {
  private blocks: { at: [number, number][]; todo: (() => void)[] }[] = [];
  get left() { return this.blocks.reduce((n, b) => n + b.todo.length, 0); }
  /** `at`: where the things in this block stand. `todo`: the steps that build it, in order. */
  add(at: [number, number][], todo: (() => void)[]) { if (todo.length) this.blocks.push({ at, todo: [...todo] }); }
  clear() { this.blocks.length = 0; }
  /** Some of the nearest block for about `ms` (at least one step); any with something within `now` metres are finished whatever it takes, so you never stand in an unbuilt street. */
  step(x: number, z: number, ms: number, now: number, clock = () => performance.now()) {
    const t0 = clock();
    const far = new Map(this.blocks.map((b) => [b, Math.min(...b.at.map((p) => Math.hypot(p[0] - x, p[1] - z)))]));
    this.blocks.sort((a, b) => far.get(a)! - far.get(b)!);
    let done = 0;
    while (this.blocks.length) {
      const b = this.blocks[0];
      if (done && far.get(b)! > now && clock() - t0 >= ms) break;
      b.todo.shift()!();
      done++;
      if (!b.todo.length) this.blocks.shift();
    }
    return done;
  }
}
