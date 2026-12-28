// The pets on their feet (and wings): Loma on her perch, the dogs in the back yard, the cat on the walkway, and following
// you once you've told them to. Their rules, words and friendship are in pets.ts.
import * as THREE from 'three';
import { animal, walk, wander, walkerIn, type Walker } from './animals.ts';
import { blocked, moveAndSlide, type OBB, type StaticWorld } from './collision.ts';
import { cat } from './figures.ts';
import { CAT_SPOT, floorAt, heightAt, type XYZ } from './layout.ts';
import { paint, joinColours } from './models.ts';
import { PALS, PALS_SECONDS, PERCH, mustCatchUp, pairKey, slotFor, type PetId, type PetInfo, type PetMode } from './pets.ts';
import { canvasTexture } from './textures.ts';
import { PETS } from './zoo.ts';

const box = (g: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color, { finish: 'satin' }));
  m.position.set(x, y, z);
  g.add(m);
  return m;
};

/** Loma: a brick myna bird, as in Loma Chat (dark, a crest, yellow eyes, an orange beak, white wing patches). Front is -z. */
export function mynaBird(): THREE.Group {
  const g = new THREE.Group(), body = new THREE.Group();
  const dark = '#2a2629', brown = '#5b4f4b', belly = '#8a7064', orange = '#ff9a1f', white = '#f5f1e8';
  g.add(body);
  box(body, 0.2, 0.22, 0.3, brown, 0, 0.23, 0.02);
  box(body, 0.16, 0.16, 0.06, belly, 0, 0.22, -0.15);
  const head = new THREE.Group();
  head.position.set(0, 0.36, -0.12);
  body.add(head);
  box(head, 0.15, 0.14, 0.16, dark, 0, 0.06, 0);
  for (const [x, h, z] of [[-0.03, 0.05, -0.07], [0.012, 0.075, -0.06], [-0.012, 0.06, -0.03], [0.034, 0.045, -0.04]]) box(head, 0.02, h, 0.02, dark, x, 0.125 + h / 2, z).rotation.x = -0.45;
  box(head, 0.05, 0.034, 0.07, orange, 0, 0.055, -0.11);
  box(head, 0.03, 0.022, 0.06, orange, 0, 0.05, -0.165);
  const jaw = box(head, 0.036, 0.016, 0.08, '#e67c10', 0, 0.028, -0.115);
  for (const s of [-1, 1]) { box(head, 0.012, 0.055, 0.062, '#ffd21f', s * 0.073, 0.082, -0.052); box(head, 0.014, 0.028, 0.028, '#0c0a0d', s * 0.076, 0.082, -0.06); }
  for (const s of [-1, 1]) { box(head, 0.036, 0.05, 0.012, '#ffd21f', s * 0.055, 0.084, -0.079); box(head, 0.018, 0.026, 0.012, '#0c0a0d', s * 0.058, 0.084, -0.083); }
  const wings: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.1, 0.32, -0.02);
    box(w, 0.3, 0.03, 0.22, dark, s * 0.15, 0, 0.04);
    box(w, 0.1, 0.034, 0.1, white, s * 0.17, 0, 0.05);
    box(w, 0.14, 0.026, 0.15, dark, s * 0.35, 0, 0.07);
    body.add(w);
    wings.push(w);
  }
  box(body, 0.12, 0.04, 0.2, dark, 0, 0.17, 0.24).rotation.x = 0.35;
  box(body, 0.12, 0.042, 0.03, white, 0, 0.13, 0.34).rotation.x = 0.35;
  const legs = new THREE.Group();
  legs.position.set(0, 0.13, 0.03);   // at the hip, so they tuck in under her when she flies
  for (const s of [-1, 1]) { box(legs, 0.022, 0.12, 0.022, orange, s * 0.05, -0.07, -0.01); box(legs, 0.05, 0.016, 0.08, orange, s * 0.05, -0.122, -0.03); }
  g.add(legs);
  g.userData = { body, head, jaw, wings, legs };
  return g;
}

/** Wings: folded at its sides (0) to out and beating (1). */
function flap(g: THREE.Group, t: number, out: number, talking: boolean) {
  const { body, wings, legs, jaw, head } = g.userData as { body: THREE.Group; wings: THREE.Object3D[]; legs: THREE.Group; jaw: THREE.Object3D; head: THREE.Group };
  const beat = Math.sin(t * 17) * 0.75;
  wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (-1.45 * (1 - out) + beat * out); w.scale.x = 0.62 + 0.38 * out; });
  body.rotation.x = -0.25 * out;
  body.position.y = out * 0.02;
  legs.rotation.x = -out * 1.35;
  jaw.position.y = 0.028 - (talking ? Math.abs(Math.sin(t * 11)) * 0.03 : 0);
  head.rotation.y = out > 0.5 ? 0 : Math.sin(t * 0.9) * 0.45;
}

/** The orange cat on its feet (figures.ts has it sitting). Front is -z. */
function walkingCat(): THREE.Group {
  const g = new THREE.Group(), fur = '#d9822b', light = '#f0b46a', legs: THREE.Object3D[] = [];
  box(g, 0.14, 0.14, 0.32, fur, 0, 0.21, 0);
  for (const z of [-0.08, 0.02, 0.12]) box(g, 0.145, 0.1, 0.03, '#b8651a', 0, 0.235, z);
  box(g, 0.15, 0.13, 0.13, fur, 0, 0.32, -0.19);
  box(g, 0.08, 0.05, 0.04, light, 0, 0.295, -0.265);
  box(g, 0.022, 0.016, 0.012, '#7a3b3b', 0, 0.31, -0.288);
  for (const s of [-1, 1]) { box(g, 0.04, 0.05, 0.025, fur, s * 0.05, 0.41, -0.18); box(g, 0.026, 0.028, 0.01, '#9bbf3a', s * 0.04, 0.34, -0.257); box(g, 0.01, 0.024, 0.01, '#0b0807', s * 0.04, 0.34, -0.26); }
  const tail = box(g, 0.035, 0.24, 0.035, fur, 0, 0.36, 0.17);
  tail.rotation.x = 0.35;
  for (const [x, z] of [[-0.045, -0.11], [0.045, -0.11], [-0.045, 0.12], [0.045, 0.12]]) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.15, z);
    box(hip, 0.04, 0.15, 0.04, fur, 0, -0.075, 0);
    box(hip, 0.045, 0.03, 0.05, light, 0, -0.135, -0.005);
    g.add(hip);
    legs.push(hip);
  }
  g.userData.legs = legs;
  joinColours(g, true, new Set(legs));
  return g;
}

let heartTex: THREE.CanvasTexture | null = null;
const heart = () => heartTex ??= canvasTexture(64, 64, (g) => {
  g.clearRect(0, 0, 64, 64);
  g.fillStyle = '#ff4d6d';
  g.beginPath();
  g.moveTo(32, 56);
  g.bezierCurveTo(-6, 30, 8, 4, 32, 20);
  g.bezierCurveTo(56, 4, 70, 30, 32, 56);
  g.fill();
});

export interface Pal {
  info: PetInfo; g: THREE.Group; at: XYZ; yaw: number; mode: PetMode;
  /** Its legs' swing, how fast it's going, and its place beside you (its number among those following). */
  phase: number; going: number; slot: number;
  /** Which way round you it's going (WAYS), and when to look again. */
  way: number; look: number;
  stuck: number; trick: number; leaving: number; talkUntil: number;
  bubble?: THREE.Sprite;
  walker?: Walker; pen?: (typeof PETS)[number]['pen']; sitting?: THREE.Group; feet: THREE.Group;
  /** 0 on the ground, 1 in the air (the bird). */
  air: number;
}
/** You, as the pets need to know you. `away`: in a vehicle or on the crane: the bird flies along over it, the others ride inside, out of sight. */
export interface Boss { pos: readonly [number, number]; floor: number; yaw: number; speed: number; away: boolean; swimming: boolean; world: StaticWorld; bodies: () => OBB[] }

/** The bird comes down once you've stood still this long. */
const LAND_S = 5;
const TRICK_S = 1.3, GROUND_R = 0.17;
/** Further off than this they aren't drawn, to keep phones quick. */
const SEEN = 70;
/** Places to try round you, in order: turned from its own place, how far out, and how wide. After the last: right beside you. */
const WAYS: readonly [number, number, number?][] = [[0, 1], [0, 1, 0.55], [0, 0.8, 0.3], [0, 0.6], [Math.PI, 0.7], [Math.PI / 2, 0.6], [-Math.PI / 2, 0.6], [0, 0.35], [Math.PI, 0.35]];
const turnTo = (a: number, b: number, by: number) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + Math.max(-by, Math.min(by, d)); };

export class PetPals {
  readonly group = new THREE.Group();
  readonly pals: Pal[];
  /** Two of them have been out together long enough to be friends. */
  onPals: ((a: PetId, b: PetId) => void) | null = null;
  /** The one you're talking to: it stops and looks at you. */
  talking = -1;
  private together = new Map<string, number>();
  private hearts: { s: THREE.Sprite; t: number; at: XYZ; dx: number }[] = [];
  private still = 0;
  private t = 0;
  private bubbleOf: (text: string) => THREE.Sprite;

  constructor(bubbleOf: (text: string) => THREE.Sprite) {
    this.bubbleOf = bubbleOf;
    const wood = '#8b5a2b', y = heightAt(PERCH.x, PERCH.z);
    box(this.group, 0.42, 0.08, 0.42, '#4b5563', PERCH.x, y + 0.04, PERCH.z);
    box(this.group, 0.08, PERCH.h, 0.08, wood, PERCH.x, y + PERCH.h / 2, PERCH.z);
    box(this.group, 0.6, 0.07, 0.07, wood, PERCH.x, y + PERCH.h - 0.035, PERCH.z);
    this.pals = PALS.map((info) => {
      const g = new THREE.Group();
      const dog = PETS.find((p) => p.name === info.name);
      const feet = info.kind === 'bird' ? mynaBird() : info.kind === 'cat' ? walkingCat() : animal('dog', dog?.color);
      g.add(feet);
      const pal: Pal = { info, g, feet, at: [0, 0, 0], yaw: 0, mode: 'home', phase: 0, going: 0, slot: 0, way: 0, look: 0, stuck: 0, trick: 0, leaving: 0, talkUntil: 0, air: 0 };
      if (info.kind === 'cat') { pal.sitting = cat(); g.add(pal.sitting); }
      if (dog) { pal.pen = dog.pen; pal.walker = walkerIn(dog.pen, Math.random, 1.1); }
      this.group.add(g);
      return pal;
    });
    this.allHome();
  }

  /** Everyone back where they live. */
  allHome() { this.talking = -1; this.together.clear(); this.pals.forEach((p) => this.goHome(p)); }
  private goHome(p: Pal) {
    p.mode = 'home';
    p.stuck = p.trick = p.leaving = p.going = p.air = 0;
    if (p.info.kind === 'bird') { p.at = [PERCH.x, heightAt(PERCH.x, PERCH.z) + PERCH.h, PERCH.z]; p.yaw = Math.PI; }
    else if (p.info.kind === 'cat') { p.at = [...CAT_SPOT.pos] as XYZ; p.yaw = CAT_SPOT.yaw; }
    else if (p.walker) { p.at = [p.walker.x, heightAt(p.walker.x, p.walker.z), p.walker.z]; p.yaw = p.walker.yaw; }
    this.place(p);
  }

  setMode(i: number, mode: PetMode) {
    const p = this.pals[i];
    if (!p || (mode === 'leaving' && p.mode === 'home')) return;
    p.mode = mode;
    p.stuck = 0;
    p.leaving = mode === 'leaving' ? 2 : 0;
    this.pals.filter((q) => q.mode === 'follow').forEach((q, n) => { q.slot = n; });
  }
  trick(i: number) { const p = this.pals[i]; if (p && p.trick <= 0) p.trick = TRICK_S; }

  /** Something in a bubble over its head for a few seconds. */
  say(i: number, text: string) {
    const p = this.pals[i];
    if (!p) return;
    this.hush(p);
    p.bubble = this.bubbleOf(text);
    p.bubble.scale.multiplyScalar(0.95);
    p.bubble.position.set(0, p.info.kind === 'bird' ? 0.82 : 0.95, 0);
    p.g.add(p.bubble);
    p.talkUntil = this.t + 4.5;
  }
  private hush(p: Pal) {
    if (!p.bubble) return;
    p.g.remove(p.bubble);
    p.bubble.material.map?.dispose();
    p.bubble.material.dispose();
    p.bubble = undefined;
  }

  /** Hearts float up from it. */
  love(i: number, n = 4) {
    const p = this.pals[i];
    if (!p) return;
    for (let k = 0; k < n; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heart(), transparent: true, depthWrite: false }));
      s.scale.setScalar(0.16);
      s.visible = false;
      this.group.add(s);
      this.hearts.push({ s, t: -k * 0.14, at: [...p.at] as XYZ, dx: (Math.random() - 0.5) * 0.5 });
    }
  }

  step(dt: number, boss: Boss) {
    this.t += dt;
    this.still = boss.speed < 0.25 ? this.still + dt : 0;
    let bodies: OBB[] | null = null;
    const near = () => (bodies ??= boss.bodies());
    this.pals.forEach((p, i) => {
      p.trick = Math.max(0, p.trick - dt);
      if (p.bubble && this.t > p.talkUntil) this.hush(p);
      const far = Math.hypot(p.at[0] - boss.pos[0], p.at[2] - boss.pos[1]) > SEEN, riding = boss.away && p.mode === 'follow' && p.info.kind !== 'bird';
      p.g.visible = !riding && !far;
      if (riding) return;
      if (i === this.talking) { p.going = 0; p.yaw = turnTo(p.yaw, Math.atan2(p.at[0] - boss.pos[0], p.at[2] - boss.pos[1]), dt * 6); }
      else if (p.mode === 'home') this.stepHome(p, dt);
      else if (p.mode === 'stay') p.going = 0;
      else if (p.mode === 'leaving') this.stepLeaving(p, dt, boss, near);
      else this.stepFollow(p, dt, boss, near);
      if (p.info.kind === 'bird') {
        const flying = p.going > 0.4 || p.trick > 0 || (p.mode === 'follow' && !this.landed(p, boss));
        p.air += ((flying ? 1 : 0) - p.air) * (1 - Math.exp(-dt * 9));
      }
      p.phase += dt * p.going * 7;
      this.place(p);
    });
    this.stepFriends(dt);
    this.hearts = this.hearts.filter((h) => {
      h.t += dt;
      if (h.t > 1.3) { this.group.remove(h.s); h.s.material.dispose(); return false; }
      h.s.visible = h.t > 0;
      h.s.position.set(h.at[0] + h.dx * Math.max(0, h.t), h.at[1] + 0.6 + Math.max(0, h.t) * 0.7, h.at[2]);
      h.s.material.opacity = 1 - Math.max(0, h.t) / 1.3;
      return true;
    });
  }

  private stepHome(p: Pal, dt: number) {
    p.going = 0;
    if (!p.walker || !p.pen) return;
    if (wander(p.walker, p.pen, dt)) p.going = p.walker.speed;
    p.at = [p.walker.x, heightAt(p.walker.x, p.walker.z), p.walker.z];
    p.yaw = p.walker.yaw;
  }

  /** Off it goes, away from you, and then it's home. */
  private stepLeaving(p: Pal, dt: number, boss: Boss, near: () => OBB[]) {
    p.leaving -= dt;
    if (p.leaving <= 0) { this.goHome(p); return; }
    const dx = p.at[0] - boss.pos[0], dz = p.at[2] - boss.pos[1], d = Math.hypot(dx, dz) || 1, v = 3.4;
    if (p.info.kind === 'bird') p.at = [p.at[0] + (dx / d) * v * dt, p.at[1] + dt * 2.4, p.at[2] + (dz / d) * v * dt];
    else {
      const [x, z] = moveAndSlide([p.at[0], p.at[2]], (dx / d) * v * dt, (dz / d) * v * dt, GROUND_R, boss.world, near(), p.at[1]);
      p.at = [x, floorAt(x, z, p.at[1]), z];
    }
    p.yaw = turnTo(p.yaw, Math.atan2(-dx, -dz), dt * 8);
    p.going = v;
  }

  /** The bird sits on the ground beside you once you've stood about a while. */
  private landed(p: Pal, boss: Boss) { return !boss.away && !boss.swimming && this.still > LAND_S && p.at[1] < boss.floor + 0.12; }

  /** Nothing in the way, and no drop, between you and there. */
  private open([x, z]: [number, number], boss: Boss, bodies: OBB[]) {
    for (let k = 1; k <= 6; k++) {
      const a = boss.pos[0] + (x - boss.pos[0]) * k / 6, b = boss.pos[1] + (z - boss.pos[1]) * k / 6;
      if (blocked([a, b], GROUND_R + 0.05, boss.world, bodies, boss.floor) || Math.abs(floorAt(a, b, boss.floor) - boss.floor) > 0.9) return false;
    }
    return true;
  }

  /** Its place beside you: pulled in closer (or round behind you) when something's in the way, like a wall between you. */
  spotFor(p: Pal, boss: Boss, bodies: OBB[]): [number, number] {
    const spot = (k: number): [number, number] => (WAYS[k] ? slotFor(boss.pos, boss.yaw + WAYS[k][0], p.slot, WAYS[k][1], WAYS[k][2]) : [boss.pos[0], boss.pos[1]]);
    if (this.t < p.look) return spot(p.way);
    p.look = this.t + 0.2;
    p.way = WAYS.findIndex((_, k) => this.open(spot(k), boss, bodies));
    if (p.way < 0) p.way = WAYS.length;
    return spot(p.way);
  }

  private stepFollow(p: Pal, dt: number, boss: Boss, near: () => OBB[]) {
    const bird = p.info.kind === 'bird', bodies = near();
    if (!bird && boss.swimming) { p.going = 0; return; }   // the others wait on the sand while you swim
    const [tx, tz] = boss.away ? slotFor(boss.pos, boss.yaw, p.slot, 1.5) : this.spotFor(p, boss, bodies);
    const wrongFloor = !bird && Math.abs(p.at[1] - boss.floor) > 1.3 && Math.hypot(p.at[0] - boss.pos[0], p.at[2] - boss.pos[1]) < 3;
    if (mustCatchUp(p.at, boss.pos, p.stuck)) {
      // it caught up while you weren't looking: just behind you, or at its place if there's no room there
      const back = slotFor(boss.pos, boss.yaw + Math.PI, p.slot, 0.5);
      const [x, z] = this.open(back, boss, bodies) ? back : [tx, tz];
      p.at = [x, bird ? boss.floor + 1.5 : floorAt(x, z, boss.floor), z];
      p.stuck = 0;
      return;
    }
    const dx = tx - p.at[0], dz = tz - p.at[2], d = Math.hypot(dx, dz);
    // a trot when it's close, a run to catch up; it only sets off again once you've properly moved on
    const start = p.going > 0 ? 0.18 : 0.7;
    const v = d < start ? 0 : Math.min(d / Math.max(dt, 0.001), Math.max(1.3, Math.min(bird ? 50 : 8.5, d * 1.9 + boss.speed * (boss.away ? 0.9 : 0.55))));
    if (bird) {
      const up = this.still > LAND_S && d < 0.5 && !boss.away && !boss.swimming ? 0 : (boss.away ? 3.2 : 1.45) + Math.sin(this.t * 2.6) * 0.08;
      const ty = boss.floor + up;
      const mx = d ? (dx / d) * v * dt : 0, mz = d ? (dz / d) * v * dt : 0;
      // over low things, round walls (out over a car there's only sky)
      const [x, z] = v <= 0 || boss.away ? [p.at[0] + mx, p.at[2] + mz] : moveAndSlide([p.at[0], p.at[2]], mx, mz, GROUND_R, boss.world, bodies, p.at[1]);
      const gone = Math.hypot(x - p.at[0], z - p.at[2]) / Math.max(dt, 0.001);
      p.at = [x, p.at[1] + Math.max(-dt * 2.6, Math.min(dt * 3.2, ty - p.at[1])), z];
      p.stuck = v > 0 && gone < v * 0.35 && d > 0.6 ? p.stuck + dt : Math.max(0, p.stuck - dt * 2);
      p.going = v;
    } else {
      let gone = 0;
      if (v > 0) {
        const [x, z] = moveAndSlide([p.at[0], p.at[2]], (dx / d) * v * dt, (dz / d) * v * dt, GROUND_R, boss.world, bodies, p.at[1]);
        gone = Math.hypot(x - p.at[0], z - p.at[2]) / Math.max(dt, 0.001);
        p.at = [x, floorAt(x, z, p.at[1]), z];
      }
      p.stuck = (v > 0 && gone < v * 0.35 && d > 0.6) || wrongFloor ? p.stuck + dt : Math.max(0, p.stuck - dt * 2);
      p.going = gone;
    }
    p.yaw = v > 0.3 ? turnTo(p.yaw, Math.atan2(-dx, -dz), dt * 9) : this.still > 1 ? turnTo(p.yaw, Math.atan2(p.at[0] - boss.pos[0], p.at[2] - boss.pos[1]) + (p.slot % 2 ? 0.5 : -0.5), dt * 3) : p.yaw;
  }

  /** Out with you and close together for a while: they become friends. */
  private stepFriends(dt: number) {
    const out = this.pals.filter((p) => (p.mode === 'follow' || p.mode === 'stay') && p.g.visible);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) > 5) continue;
      const key = pairKey(a.info.id, b.info.id), was = this.together.get(key) ?? 0, now = was + dt;
      this.together.set(key, now);
      if (was < PALS_SECONDS && now >= PALS_SECONDS) this.onPals?.(a.info.id, b.info.id);
    }
  }

  private place(p: Pal) {
    const k = p.trick > 0 ? 1 - p.trick / TRICK_S : 0, kind = p.info.kind;
    p.g.position.set(p.at[0], p.at[1], p.at[2]);
    p.feet.rotation.set(0, p.yaw, 0);
    p.feet.position.set(0, 0, 0);
    if (kind === 'bird') {
      flap(p.feet, this.t, p.air, !!p.bubble);
      if (k > 0) { const a = k * Math.PI * 2; p.feet.position.set(-Math.sin(p.yaw) * Math.sin(a) * 0.55, (1 - Math.cos(a)) * 0.5, -Math.cos(p.yaw) * Math.sin(a) * 0.55); p.feet.rotation.set(a, p.yaw, 0, 'YXZ'); }
      else p.feet.rotation.order = 'XYZ';
      return;
    }
    walk(p.feet, p.phase, Math.min(1, p.going));
    if (k > 0 && kind === 'dog') { p.feet.rotation.y = p.yaw + k * Math.PI * 4; p.feet.position.y = Math.abs(Math.sin(k * Math.PI * 3)) * 0.12; }
    if (k > 0 && kind === 'cat') p.feet.position.y = Math.sin(k * Math.PI) * 1.1;
    if (p.sitting) {
      // at home, or waiting: sitting up; on the move: on its feet
      const sit = k <= 0 && p.going < 0.1 && (p.mode !== 'follow' || this.still > 1.5);
      p.sitting.visible = sit;
      p.feet.visible = !sit;
      p.sitting.rotation.y = p.yaw;
    }
  }
}
