// Solid walls and furniture for a first-person player, as circles against
// boxes in plan. Pure functions, no three.js, so they can be unit-tested.
//
// Jumping: furniture and other loose things know how tall they are (`top`), so
// once you're off the ground you can pass over anything lower than your feet
// and land on top of it. In the hunt, walls, fences, railings, doors, the chore
// locks and people have no top: they always stop you, so a jump can never take
// you anywhere you couldn't walk. Exploring is free roam: the whole of Raiwai is
// open, you jump higher, and fences, garden walls, railings and low walls get a
// top too, so you can jump them. Buildings, walls, doors, the places you unlock
// with chores, the places of worship's walls and the edge of the map still stop you.
//
// Upper floors (Garden City's first floor): walls and furniture know where they
// start (`bottom`) as well as how high they go, so on the floor below you walk
// under the things upstairs, and upstairs you walk over the walls below.

import { PERCH } from './pets.ts';
import { WALLS, PROPS, DOORS, TREES, wallSolidRects, barrierRect, barrierBlocksSight, barriersFor, heightAt, floorAt, jumpTop, type Rect, type Door, type XZ, type GameMode } from './layout.ts';
import { PLAN, RAIWAI_TREES, POLE_RUNS, footprint } from './raiwaiPlan.ts';
import { USP } from './uspCampus.ts';
import { gameSolids } from './hopClimb.ts';
import { sunsetSolids } from './sunsetDrive.ts';
import { christmasSolids } from './christmas.ts';
import { zooSolids } from './zoo.ts';
import { poolSolids } from './swim.ts';
import { ARENA_DOORS, ARENA_DOOR, ARENA_AISLE, ARENA_STANDS } from './raiwaiPlan.ts';

export interface Circle {
  x: number; z: number; r: number; /** Its top (world y), if you can jump onto it. */ top?: number; /** Where it starts (world y), if it's up on an upper floor. */ bottom?: number;
  /** A round wall instead of a solid disc (the arena's): `t` either side of radius r, open in its gaps (each the angle of its middle, atan2(dz, dx), and half its width). */
  ring?: { t: number; gaps: readonly (readonly [number, number])[] };
}
/**
 * A solid box in plan; `top` (world y) if it's something you can jump onto or
 * over (furniture), none if it always blocks (walls, fences); `bottom` if it
 * stands on an upper floor (you walk under it on the floor below).
 */
export interface Solid extends Rect { top?: number; bottom?: number }

/** How high a jump goes (the apex above where you took off, m), and how hard you come back down (m/s²). */
export const JUMP = { up: 1.0, kid: 0.85, gravity: 20 };
/** Exploring: a big jump (about 2.7 m; 2.4 m for the kids), enough to clear the compound's fences and walls at a run. */
export const JUMP_ROAM = { up: 2.7, kid: 2.4 };
/**
 * The bouncy castle (a room marked `bouncy`): landing faster than `min` m/s
 * throws you back up at `keep` of the speed you came down at; walking bounces
 * you `hop` m up; a jump goes `jump` times as high (under the castle's roof).
 */
export const BOUNCE = { keep: 0.72, min: 3, hop: 0.45, jump: 1.6 };
/** Coming down on the bouncy castle at `falling` m/s (negative): how fast it throws you back up, or 0 if you've stopped bouncing. */
export const rebound = (falling: number) => (falling < -BOUNCE.min ? -falling * BOUNCE.keep : 0);
/** Going down a slide: at least this fast (m/s), and only a little steering across it. */
export const SLIDE_SPEED = 6.5;
/** Take-off speed for a jump that peaks `apex` m up. */
export const jumpSpeed = (apex: number) => Math.sqrt(2 * JUMP.gravity * apex);
/** You stand on anything whose top is within this of your feet. */
const ON_TOP = 0.02;
/** How much of you has to be over something to stand on it (a fraction of your radius). */
const FOOTING = 0.6;

/** An oriented box in plan: centre, half extents along its own axes, and the angle of its local x axis (x = cos, z = sin). */
export interface OBB { cx: number; cz: number; hx: number; hz: number; angle: number }

export const PLAYER_R = 0.28;

/** Anything that starts this far above the floor under it is overhead (upper cabinets, roofs) and never blocks you. */
const OVERHEAD = 1.2;
/** Anything that starts this far above your feet is over your head: you walk under it (the floor upstairs and all on it). */
const HEADROOM = 1.7;
/** A crawling baby fits under anything that starts this far above the floor. */
const CRAWL_CLEAR = 0.5;

/** Pushes overshoot by a micrometre so a resolved circle tests clear on the next check. */
const EPS = 1e-6;

/** Trees inside the boundary get a trunk you bump into; the rest are scenery. */
const INSIDE = { x0: -2.7, x1: 15.65, z0: -14, z1: 21.9 };
const TRUNK: Record<string, number> = { palm: 0.18, banana: 0.2, bush: 0.15, breadfruit: 0.25 };

export interface StaticWorld { rects: Solid[]; circles: Circle[] }

/** The house's compound, which free roam leaves exactly as it is. */
const COMPOUND = { x0: -2.7, x1: 15.65, z0: -14, z1: 21.9 };
const TREE_TRUNK: Record<string, number> = { mango: 0.3, palm: 0.2, breadfruit: 0.28, bougainvillea: 0.2 };

/**
 * What free roam adds when exploring: Raiwai's buildings out across the map
 * (houses, flats, the church, the pool, the teal building, sheds, the arena,
 * the apartment block, the floodlights) as solid boxes you can't jump, and the
 * trunks of its trees and its power poles. The training ground is open grass;
 * the masjid, the temple and the USP campus's blocks have their own walls.
 */
export function roamSolids(): StaticWorld {
  const rects: Solid[] = [];
  const arenas: Circle[] = [];
  for (const it of PLAN) {
    if (it.kind === 'field' || it.kind === 'masjid' || it.kind === 'temple') continue;
    const f = footprint(it);
    if (it.kind === 'campus' && f.x0 >= USP.x0 && f.x1 <= USP.x1 && f.z0 >= USP.z0 && f.z1 <= USP.z1) continue;
    // the arena is round (raiwai.ts arena(): a drum 34 m across the middle): its square footprint left an invisible wall round it
    if (it.kind === 'arena') {
      // open since Dec 2026: its round wall with a doorway at each side, the stands' front wall with an aisle from each
      // doorway, and the aisles' walls (raiwai.ts arena() draws it)
      const gaps = ARENA_DOORS.map((a) => [a, ARENA_DOOR / 2 / 34] as const), aisleGaps = ARENA_DOORS.map((a) => [a, ARENA_AISLE / 2 / ARENA_STANDS] as const);
      arenas.push({ x: it.x, z: it.z, r: 34, ring: { t: 0.35, gaps } }, { x: it.x, z: it.z, r: ARENA_STANDS, ring: { t: 0.3, gaps: aisleGaps } });
      const h = ARENA_AISLE / 2, w = 0.15, a0 = ARENA_STANDS, a1 = 34;
      rects.push(
        { x0: it.x + a0, x1: it.x + a1, z0: it.z - h - w, z1: it.z - h + w }, { x0: it.x + a0, x1: it.x + a1, z0: it.z + h - w, z1: it.z + h + w },
        { x0: it.x - a1, x1: it.x - a0, z0: it.z - h - w, z1: it.z - h + w }, { x0: it.x - a1, x1: it.x - a0, z0: it.z + h - w, z1: it.z + h + w },
        { x0: it.x - h - w, x1: it.x - h + w, z0: it.z + a0, z1: it.z + a1 }, { x0: it.x + h - w, x1: it.x + h + w, z0: it.z + a0, z1: it.z + a1 },
        { x0: it.x - h - w, x1: it.x - h + w, z0: it.z - a1, z1: it.z - a0 }, { x0: it.x + h - w, x1: it.x + h + w, z0: it.z - a1, z1: it.z - a0 },
      );
      continue;
    }
    // the pool's lot is open now (you can swim): just its stand and its front fence (swim.ts)
    if (it.kind === 'pool') { rects.push(...poolSolids()); continue; }
    // the church is open inside: its walls (with doorways) and its pews, not its whole lot
    if (it.kind === 'church') { rects.push(...churchSolids(it)); continue; }
    rects.push({ x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 });
  }
  // Hop & Climb and the riddle posts (hopClimb.ts)
  rects.push(...gameSolids(), ...sunsetSolids(), ...christmasSolids(), ...zooSolids());
  const circles: Circle[] = [...arenas];
  for (const t of RAIWAI_TREES) circles.push({ x: t.x, z: t.z, r: (TREE_TRUNK[t.kind] ?? 0.2) * (t.kind === 'palm' ? 1 : t.s) });
  for (const run of POLE_RUNS) for (const [x, z] of run) {
    if (x > COMPOUND.x0 && x < COMPOUND.x1 && z > COMPOUND.z0 && z < COMPOUND.z1) continue;
    circles.push({ x, z, r: 0.16 });
  }
  return { rects, circles };
}

/**
 * Everything solid that never moves. With `crawl`, the world as a crawling
 * baby sees it: table skirts and anything raised off the floor don't block.
 */
export function buildStaticWorld(opts: { crawl?: boolean; mode?: GameMode } = {}): StaticWorld {
  const rects: Solid[] = [];
  for (const wall of WALLS) rects.push(...wallSolidRects(wall));
  const roam = opts.mode === 'explore';
  for (const b of barriersFor(opts.mode ?? 'hunt')) {
    const top = b.top ?? (roam ? jumpTop(b) : undefined);
    const r: Solid = barrierRect(b);
    if (top !== undefined) r.top = top;
    if (b.bottom !== undefined) r.bottom = b.bottom;
    rects.push(r);
  }
  const circles: Circle[] = [];
  if (roam) { const r = roamSolids(); rects.push(...r.rects); circles.push(...r.circles); }
  for (const prim of PROPS) {
    if (prim.kind === 'box') {
      if (!prim.solid) continue;
      // (on an upper floor, it's how far it is off that floor)
      const lift = prim.min[1] - floorAt((prim.min[0] + prim.max[0]) / 2, (prim.min[2] + prim.max[2]) / 2, prim.min[1]);
      if (lift >= OVERHEAD) continue;
      if (opts.crawl && (prim.crawl || lift >= CRAWL_CLEAR)) continue;
      const r: Solid = { x0: prim.min[0], x1: prim.max[0], z0: prim.min[2], z1: prim.max[2], top: prim.max[1] };
      if (prim.min[1] - heightAt((prim.min[0] + prim.max[0]) / 2, (prim.min[2] + prim.max[2]) / 2) >= HEADROOM) r.bottom = prim.min[1];
      rects.push(r);
    } else if (prim.kind === 'cyl' && prim.solid) {
      const [x, y, z] = prim.base;
      if (prim.axis === 'x' || prim.axis === 'z') {
        // a lying cylinder blocks as its box in plan
        const hx = prim.axis === 'x' ? prim.h / 2 : prim.r;
        const hz = prim.axis === 'z' ? prim.h / 2 : prim.r;
        rects.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, top: y + prim.r });
        continue;
      }
      const lift = y - floorAt(x, z, y);
      if (lift >= OVERHEAD) continue;
      if (opts.crawl && lift >= CRAWL_CLEAR) continue;
      const c: Circle = { x, z, r: prim.r, top: y + prim.h };
      if (y - heightAt(x, z) >= HEADROOM) c.bottom = y;
      circles.push(c);
    }
  }
  for (const t of TREES) {
    if (t.x < INSIDE.x0 || t.x > INSIDE.x1 || t.z < INSIDE.z0 || t.z > INSIDE.z1) continue;
    circles.push({ x: t.x, z: t.z, r: TRUNK[t.kind] * (t.kind === 'palm' ? 1 : t.s) });
  }
  // the fixed half of the sliding door
  const slider = DOORS.find((d) => d.kind === 'slide');
  if (slider && slider.kind === 'slide') {
    const mid = (slider.from + slider.to) / 2;
    rects.push({ x0: slider.from, x1: mid, z0: slider.line - 0.04, z1: slider.line + 0.04 });
  }
  circles.push({ x: PERCH.x, z: PERCH.z, r: PERCH.r });   // Loma the bird's stand
  return { rects, circles };
}

/**
 * What a third-person camera, floating above head height, has to stay clear of:
 * walls and anything taller than a person. Railings, fences and furniture pass under it.
 */
export function buildCameraWorld(mode: GameMode = 'hunt'): StaticWorld {
  const rects: Solid[] = [];
  for (const wall of WALLS) rects.push(...wallSolidRects(wall));
  for (const b of barriersFor(mode)) {
    if (!barrierBlocksSight(b)) continue;
    // an upper floor's walls, and the walls under it, only on their own floor (pass your feet to blocked())
    const r: Solid = barrierRect(b);
    if (b.top !== undefined) r.top = b.top;
    if (b.bottom !== undefined) r.bottom = b.bottom;
    rects.push(r);
  }
  for (const prim of PROPS) {
    if (prim.kind !== 'box' || !prim.solid) continue;
    const floor = heightAt((prim.min[0] + prim.max[0]) / 2, (prim.min[2] + prim.max[2]) / 2);
    if (prim.max[1] - floor >= 1.9 && prim.min[1] - floor < OVERHEAD) rects.push({ x0: prim.min[0], x1: prim.max[0], z0: prim.min[2], z1: prim.max[2] });
  }
  const slider = DOORS.find((d) => d.kind === 'slide');
  if (slider && slider.kind === 'slide') {
    const mid = (slider.from + slider.to) / 2;
    rects.push({ x0: slider.from, x1: mid, z0: slider.line - 0.04, z1: slider.line + 0.04 });
  }
  return { rects, circles: [] };
}

/** A small square body for a standing person, as an OBB so it can sit with the door panels. */
export function bodyOBB(x: number, z: number, r = 0.22): OBB {
  return { cx: x, cz: z, hx: r, hz: r, angle: 0 };
}

const SLIDE_INSET = 0.05;

/** The panel of a door at `openness` (0 shut, 1 fully open), in plan. */
export function doorOBB(door: Door, openness: number): OBB {
  if (door.kind === 'slide') {
    const half = (door.to - door.from) / 4;
    const shut = door.from + 3 * half;   // centre of the moving half when shut
    const open = door.from + half;       // slid behind the fixed half
    return { cx: shut + (open - shut) * openness, cz: door.line - SLIDE_INSET, hx: half, hz: 0.035, angle: 0 };
  }
  const theta = door.closed + door.swing * openness;
  const ux = Math.cos(theta), uz = Math.sin(theta);
  const half = door.width / 2;
  // pull the panel 2 cm off the hinge and the frame so a shut door never jams in its own wall
  return { cx: door.hinge[0] + ux * half, cz: door.hinge[1] + uz * half, hx: half - 0.02, hz: 0.03, angle: theta };
}

function pushFromRect(p: XZ, r: number, x0: number, z0: number, x1: number, z1: number): XZ | null {
  const [px, pz] = p;
  const cx = Math.max(x0, Math.min(px, x1));
  const cz = Math.max(z0, Math.min(pz, z1));
  const dx = px - cx, dz = pz - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const k = (r - d + EPS) / d;
    return [dx * k, dz * k];
  }
  // centre inside the box: leave by the nearest face
  const left = px - x0 + r + EPS, right = x1 - px + r + EPS, near = pz - z0 + r + EPS, far = z1 - pz + r + EPS;
  const m = Math.min(left, right, near, far);
  if (m === left) return [-left, 0];
  if (m === right) return [right, 0];
  if (m === near) return [0, -near];
  return [0, far];
}

function pushFromOBB(p: XZ, r: number, b: OBB): XZ | null {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const rx = p[0] - b.cx, rz = p[1] - b.cz;
  // into the box's frame
  const lx = rx * c + rz * s;
  const lz = -rx * s + rz * c;
  const push = pushFromRect([lx, lz], r, -b.hx, -b.hz, b.hx, b.hz);
  if (!push) return null;
  // back out
  return [push[0] * c - push[1] * s, push[0] * s + push[1] * c];
}

function pushFromCircle(p: XZ, r: number, c: Circle): XZ | null {
  const dx = p[0] - c.x, dz = p[1] - c.z;
  if (c.ring) {
    // a round wall: clear away from it and in its gaps; otherwise out to whichever side of it you're on
    const d = Math.hypot(dx, dz), t = c.ring.t;
    if (Math.abs(d - c.r) >= r + t || d < 1e-9) return null;
    const a = Math.atan2(dz, dx);
    for (const [g, half] of c.ring.gaps) { let da = Math.abs(a - g) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da; if (da * d < half * d - r) return null; }
    const to = d > c.r ? c.r + t + r + EPS : c.r - t - r - EPS, k = (to - d) / d;
    return [dx * k, dz * k];
  }
  const rr = r + c.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= rr * rr) return null;
  const d = Math.sqrt(d2);
  if (d < 1e-9) return [rr + EPS, 0];
  const k = (rr - d + EPS) / d;
  return [dx * k, dz * k];
}

export function circleHitsOBB(p: XZ, r: number, b: OBB): boolean {
  return pushFromOBB(p, r, b) !== null;
}

/** How far a circle at `p` is into an OBB: the length of the shortest push out of it, 0 if it isn't in it. */
export function depthInto(p: XZ, r: number, b: OBB): number {
  const v = pushFromOBB(p, r, b);
  return v ? Math.hypot(v[0], v[1]) : 0;
}

/**
 * Would a vehicle, whose round bumpers are at `now` and would be at `to`, run into any of `bodies` (other players: walking, or driving)?
 * Yes if it would go deeper into one than it already is: so it is stopped by anything it isn't touching, and can always back out of
 * (or slide along) anything it already is (another player's vehicle can end up a little in yours on a slow connection; neither of you
 * is then locked in place, and neither can drive on through).
 */
export function runsInto(now: XZ[], to: XZ[], r: number, bodies: OBB[]): boolean {
  for (const b of bodies) {
    let before = 0, after = 0;
    for (const p of now) before = Math.max(before, depthInto(p, r, b));
    for (const p of to) after = Math.max(after, depthInto(p, r, b));
    if (after > before + 1e-4) return true;
  }
  return false;
}

/**
 * Is this solid under your feet or over your head, so you pass it? `feet` is
 * where your feet are; -Infinity means on the floor at `p`, and then only
 * what's up on an upper floor (`bottom`) is passed: everything else blocks.
 */
function passes(s: { top?: number; bottom?: number }, feet: number, x: number, z: number): boolean {
  if (s.top !== undefined && s.top <= feet + ON_TOP) return true;
  return s.bottom !== undefined && s.bottom >= (feet === -Infinity ? heightAt(x, z) : feet) + HEADROOM;
}

/** True when a circle at `p` overlaps any solid (static or the given door panels). `feet`: where your feet are (see passes()). */
export function blocked(p: XZ, r: number, world: StaticWorld, doors: OBB[], feet = -Infinity): boolean {
  for (const q of world.rects) if (pushFromRect(p, r, q.x0, q.z0, q.x1, q.z1) && !passes(q, feet, p[0], p[1])) return true;
  for (const c of world.circles) if (pushFromCircle(p, r, c) && !passes(c, feet, p[0], p[1])) return true;
  for (const b of doors) if (pushFromOBB(p, r, b)) return true;
  return false;
}

/** Push `p` out of everything it overlaps. A few passes settle corners where two solids meet. */
export function resolve(p: XZ, r: number, world: StaticWorld, doors: OBB[], rounds = 4, feet = -Infinity): XZ {
  let x = p[0], z = p[1];
  for (let pass = 0; pass < rounds; pass++) {
    let moved = false;
    for (const q of world.rects) {
      // cheap reject before the exact test
      if (x < q.x0 - r || x > q.x1 + r || z < q.z0 - r || z > q.z1 + r) continue;
      const push = pushFromRect([x, z], r, q.x0, q.z0, q.x1, q.z1);
      if (push && !passes(q, feet, x, z)) { x += push[0]; z += push[1]; moved = true; }
    }
    for (const c of world.circles) {
      const push = pushFromCircle([x, z], r, c);
      if (push && !passes(c, feet, x, z)) { x += push[0]; z += push[1]; moved = true; }
    }
    for (const b of doors) {
      const push = pushFromOBB([x, z], r, b);
      if (push) { x += push[0]; z += push[1]; moved = true; }
    }
    if (!moved) break;
  }
  return [x, z];
}

/**
 * Move a circle by (dx, dz) and slide along whatever it meets. The move is cut
 * into steps no longer than a third of the radius, so a fast step can never
 * tunnel through a 15 cm wall.
 */
export function moveAndSlide(p: XZ, dx: number, dz: number, r: number, world: StaticWorld, doors: OBB[], feet = -Infinity): XZ {
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / (r / 3)));
  let cur: XZ = p;
  for (let i = 0; i < steps; i++) cur = resolve([cur[0] + dx / steps, cur[1] + dz / steps], r, world, doors, 4, feet);
  return cur;
}

/** The top of the highest thing you'd be standing on at `p` with your feet at `feet` (-Infinity if nothing: you're over the floor). */
export function supportAt(p: XZ, r: number, world: StaticWorld, feet: number): number {
  let best = -Infinity;
  const fr = r * FOOTING;
  for (const q of world.rects) if (q.top !== undefined && q.top > best && q.top <= feet + ON_TOP && pushFromRect(p, fr, q.x0, q.z0, q.x1, q.z1)) best = q.top;
  for (const c of world.circles) if (c.top !== undefined && c.top > best && c.top <= feet + ON_TOP && pushFromCircle(p, fr, c)) best = c.top;
  return best;
}

/** Your height while jumping or falling. */
export interface Air { feet: number; vy: number; air: boolean }
/**
 * One step of a jump or a fall: gravity while you're in the air, a bump on
 * `cap` (the highest your feet can go under a ceiling), and landing on `floor`
 * (the ground, or whatever you come down on).
 */
export function airStep(s: Air, floor: number, cap: number, dt: number): Air {
  if (!s.air) return s;
  let vy = s.vy - JUMP.gravity * dt;
  let feet = s.feet + vy * dt;
  if (feet > cap) { feet = Math.max(cap, s.feet); vy = Math.min(vy, 0); }
  if (feet <= floor) return { feet: floor, vy: 0, air: false };
  return { feet, vy, air: true };
}

/**
 * The A-frame church (raiwai.ts aFrameChurch), open since Dec 2026: the low walls along both sides, the back wall, the
 * front gable with its doorway through to the entrance, the entrance's sides and its front door, and the pews. The church
 * faces the road (its model turned half round), so x and z here are its centre minus the model's.
 */
export function churchSolids(it: { x: number; z: number }): Solid[] {
  const W = 18, L = 26, el = 6.4, ew = 7, ez0 = L / 2, ez1 = L / 2 + el;    // the entrance runs from the hall's front out to ez1
  const at = (x0: number, x1: number, z0: number, z1: number, top?: number): Solid => ({ x0: it.x - x1, x1: it.x - x0, z0: it.z - z1, z1: it.z - z0, ...(top !== undefined ? { top } : {}) });
  const t = 0.16, sw = W / 2 - 0.6, hw = ew / 2 - 0.3;
  const out: Solid[] = [
    at(-sw - t, -sw + t, -L / 2, L / 2), at(sw - t, sw + t, -L / 2, L / 2),           // the side walls
    at(-sw, sw, L / 2 - t, L / 2 + t),                                                 // the back wall (the model's +z end)
    at(-sw, -1.2, -L / 2 - t, -L / 2 + t), at(1.2, sw, -L / 2 - t, -L / 2 + t),         // the front gable, either side of its doorway
    at(-hw - t, -hw + t, -ez1, -ez0), at(hw - t, hw + t, -ez1, -ez0),                   // the entrance's sides
    at(-hw, -0.95, -ez1 - t, -ez1 + t), at(0.95, hw, -ez1 - t, -ez1 + t),               // its front, either side of the door
  ];
  for (let z = -10.4; z <= 7.8; z += 1.8) for (const sx of [-1, 1]) out.push(at(sx * 3.9 - 2.6, sx * 3.9 + 2.6, z - 0.35, z + 0.3));   // the pews (their backs on the side away from the altar)
  out.push(at(-4.5, 4.5, L / 2 - 3.6, L / 2 - 0.4));                                  // the altar step and table
  return out;
}
