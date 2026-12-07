// Monsta Autocare, the car wash behind Sardar Complex: its lot, its three bays and
// how a wash runs. Pure maths, no three.js, so the tests can drive a whole wash.
//
// Sizes are ESTIMATES read off the six drone photos (a Honda Fit is about 4 m
// long, which scales everything else). The lot is described in its own frame:
// u to the east, v to the south, the front edge of the shed at v = 0 and the
// middle of the lot at u = 0; the shed is at the back (north), the yard in front.
// `lotToWorld` puts that frame on the Suva map, turned by a heading.

export interface Rect { u0: number; u1: number; v0: number; v1: number }

/** The fence line round the lot. The south side is open: that's the way in, from the street. */
export const LOT: Rect = { u0: -14, u1: 13, v0: -8, v1: 17.5 };
/** The long steel-framed shed along the back: pale roof to the west, bright blue edge to the east. */
export const SHED: Rect = { u0: -11.5, u1: 6.5, v0: -6.8, v1: 0 };
/** The blue tarpaulin cabin at the east end of the shed. */
export const CABIN: Rect = { u0: 6.5, u1: 12.5, v0: -6.8, v1: 0.6 };
/** The red CARWASH tent at the front corner. */
export const TENT: Rect = { u0: 9, u1: 13, v0: 11.5, v1: 16 };

export interface Bay { id: 'A' | 'B' | 'C'; u: number; /** a car already in it (the staff are washing it), or null if it's free */ npc: { color: string; name: string } | null }
/** Three bays, 5 m apart. A and C have cars in them, like the photos; B is yours. */
export const BAYS: Bay[] = [
  { id: 'A', u: -8.5, npc: { color: '#1f2227', name: 'black Prius' } },
  { id: 'B', u: -3.5, npc: null },
  { id: 'C', u: 1.5, npc: { color: '#f2f3f5', name: 'white Fit' } },
];
/** Where a car rests in a bay (the middle of it, nose to the back wall). */
export const BAY_V = -3.4;

/**
 * The bus bay: a lane in line with the way in, nose to the shed, under a steel canopy. A bus rolls in from the yard's
 * open front and stops with its middle at `BUS_BAY.v`, so a short bus and a long coach both fit.
 *
 * Built wide on purpose, for the biggest bus the game has plus room to spare (`BAY_MAX` in buses.ts: 15 m long, 2.6 m
 * wide): 7 m between the canopy's posts (6.7 m clear, so the widest bus has about 2 m to spare either side, mirrors
 * and all), 15.5 m of roof, and a roof 4.8 m up. The way in is the open front of the yard (see the apron test).
 */
export const BUS_BAY = {
  u: 4.4, v: 9.9,
  /** the canopy's four posts: either side of the lane, at the nose end and at the tail end */
  postU: [0.9, 7.9], postV: [2.6, 17],
  /** the steel roof over the lane, h metres up */
  roof: { u0: 0.4, u1: 8.4, v0: 2, v1: 17.5, h: 4.8 },
} as const;

/** Boxes you can't drive through (lot frame). Posts, the back wall, the fence, the cabin, the tent, the cars being washed. */
export const SOLIDS: Rect[] = (() => {
  const s: Rect[] = [
    { u0: LOT.u0, u1: LOT.u1, v0: LOT.v0, v1: -6.8 },       // the back wall
    { u0: LOT.u0 - 0.4, u1: LOT.u0, v0: LOT.v0, v1: LOT.v1 }, // the west fence
    { u0: LOT.u1, u1: LOT.u1 + 0.4, v0: LOT.v0, v1: 10 },     // the wire fence on the side street (open again by the tent)
    CABIN,
    TENT,
  ];
  for (const u of [-11, -6, -1, 4, 6.5]) s.push({ u0: u - 0.12, u1: u + 0.12, v0: -0.22, v1: 0.02 });   // the front posts
  for (const b of BAYS) if (b.npc) s.push({ u0: b.u - 0.95, u1: b.u + 0.95, v0: BAY_V - 2.3, v1: BAY_V + 2.3 });
  for (const u of BUS_BAY.postU) for (const v of BUS_BAY.postV) s.push({ u0: u - 0.13, u1: u + 0.13, v0: v - 0.13, v1: v + 0.13 });   // the bus bay canopy's posts
  return s;
})();

export interface Lot { x: number; z: number; /** turns the lot clockwise on the map (radians); 0 = shed to the north */ heading: number }

export function lotToWorld(lot: Lot, u: number, v: number): [number, number] {
  const c = Math.cos(lot.heading), s = Math.sin(lot.heading);
  return [lot.x + u * c - v * s, lot.z + u * s + v * c];
}
export function worldToLot(lot: Lot, x: number, z: number): [number, number] {
  const c = Math.cos(lot.heading), s = Math.sin(lot.heading), dx = x - lot.x, dz = z - lot.z;
  return [dx * c + dz * s, -dx * s + dz * c];
}
/** A car's heading in the lot's frame (0 = nose to the back wall, as when driving in): the lot turns the map one way, so the car's yaw turns the other. */
export const yawInLot = (lot: Lot, yaw: number) => wrap(yaw + lot.heading);
/** The world yaw for a car that has heading `yawLot` in the lot's frame. */
export const yawFromLot = (lot: Lot, yawLot: number) => wrap(yawLot - lot.heading);
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** The lot as a world-space area, so the map can clear the real buildings out of it (and the minimap can draw it). */
export function lotCorners(lot: Lot, pad = 1.5): [number, number][] {
  return ([[LOT.u0 - pad, LOT.v0 - pad], [LOT.u1 + pad, LOT.v0 - pad], [LOT.u1 + pad, LOT.v1], [LOT.u0 - pad, LOT.v1]] as const).map(([u, v]) => lotToWorld(lot, u, v));
}

/**
 * The way in: a strip 12 m wide and 30 m long straight out from the lot's open front, in line with the bus lane. Nothing
 * from the map is built on it in the game, and the tests drive the biggest bus (BAY_MAX) in along it, on the real streets.
 */
export const APPROACH: Rect = { u0: BUS_BAY.u - 6, u1: BUS_BAY.u + 6, v0: LOT.v1, v1: LOT.v1 + 30 };
export function approachCorners(lot: Lot): [number, number][] {
  return ([[APPROACH.u0, APPROACH.v0], [APPROACH.u1, APPROACH.v0], [APPROACH.u1, APPROACH.v1], [APPROACH.u0, APPROACH.v1]] as const).map(([u, v]) => lotToWorld(lot, u, v));
}

/** Is a world point inside the lot (with a margin)? */
export function inLot(lot: Lot, x: number, z: number, pad = 0): boolean {
  const [u, v] = worldToLot(lot, x, z);
  return u >= LOT.u0 - pad && u <= LOT.u1 + pad && v >= LOT.v0 - pad && v <= LOT.v1 + pad;
}

/** How far to move a circle (lot frame) to be clear of a box, or null. Same idea as collider.ts. */
export function pushFromRect(r: Rect, u: number, v: number, rad: number): [number, number] | null {
  const cu = Math.max(r.u0, Math.min(u, r.u1)), cv = Math.max(r.v0, Math.min(v, r.v1));
  const du = u - cu, dv = v - cv, d = Math.hypot(du, dv);
  if (d > 0 && d < rad) return [(du / d) * (rad - d), (dv / d) * (rad - d)];
  if (d === 0) {
    // the centre is inside the box: out through the nearest side
    const opts: [number, number, number][] = [[u - r.u0 + rad, -1, 0], [r.u1 - u + rad, 1, 0], [v - r.v0 + rad, 0, -1], [r.v1 - v + rad, 0, 1]];
    opts.sort((a, b) => a[0] - b[0]);
    return [opts[0][1] * opts[0][0], opts[0][2] * opts[0][0]];
  }
  return null;
}

/** Push for all of the lot's solid boxes, in world metres (so the engine can add it to the building push). */
export function lotPush(lot: Lot, x: number, z: number, rad: number): [number, number] | null {
  const [u, v] = worldToLot(lot, x, z);
  if (u < LOT.u0 - 3 || u > LOT.u1 + 3 || v < LOT.v0 - 3 || v > LOT.v1 + 3) return null;
  let pu = 0, pv = 0, hit = false;
  for (const r of SOLIDS) {
    const p = pushFromRect(r, u, v, rad);
    if (p) { pu += p[0]; pv += p[1]; hit = true; }
  }
  if (!hit) return null;
  const c = Math.cos(lot.heading), s = Math.sin(lot.heading);
  return [pu * c - pv * s, pu * s + pv * c];
}

// ── the bay ────────────────────────────────────────────────────────────────
export interface BayState { bay: Bay; /** metres off the middle of the bay, side to side */ off: number; ready: boolean }

/** Is the car (world pose) stopped in a free bay, nose to the back wall? `ready` when it is straight enough and nearly stopped to start. */
export function bayFor(lot: Lot, x: number, z: number, yaw: number, speed: number): BayState | null {
  const [u, v] = worldToLot(lot, x, z);
  if (v > -1.6 || v < -5.4) return null;
  for (const bay of BAYS) {
    if (bay.npc) continue;
    const off = u - bay.u;
    if (Math.abs(off) > 2.4) continue;
    const a = Math.abs(yawInLot(lot, yaw));
    return { bay, off, ready: Math.abs(off) <= 1.1 && a < 0.4 && Math.abs(speed) < 1.2 };
  }
  return null;
}

// ── washes ─────────────────────────────────────────────────────────────────
/** What's showing on the car right now. Each 0 to 1 (`spray` is on or off). */
export interface Fx { dirt: number; foam: number; spray: number; shine: number; steam: number; vac: number }
export const FX_CLEAN: Fx = { dirt: 0, foam: 0, spray: 0, shine: 0, steam: 0, vac: 0 };

export interface Phase { id: string; label: string; secs: number; /** where each channel ends up by the end of the phase (the others stay as they were) */ to: Partial<Fx> }
export type ServiceId = 'wash' | 'polish' | 'interior' | 'engine';
export interface Service { id: ServiceId; name: string; emoji: string; blurb: string; phases: Phase[] }

/** The four jobs on the shop's own sign: General Washing, Body Polishing, Interior Cleaning, Engine Cleaning. */
export const SERVICES: Service[] = [
  {
    id: 'wash', name: 'General washing', emoji: '🧼', blurb: 'Rinse, soap, scrub, rinse and dry.',
    phases: [
      { id: 'rinse1', label: 'Rinsing off the dust', secs: 2.4, to: { spray: 1, dirt: 0.8 } },
      { id: 'soap', label: 'Foaming up', secs: 2.8, to: { spray: 0, foam: 1 } },
      { id: 'scrub', label: 'Scrubbing', secs: 4, to: { foam: 1, dirt: 0.15 } },
      { id: 'rinse2', label: 'Rinsing the foam off', secs: 3, to: { spray: 1, foam: 0, dirt: 0 } },
      { id: 'dry', label: 'Drying', secs: 2.4, to: { spray: 0, shine: 0.55 } },
    ],
  },
  {
    id: 'polish', name: 'Body polishing', emoji: '✨', blurb: 'Clean it, then polish till it gleams.',
    phases: [
      { id: 'prep', label: 'Washing first', secs: 3, to: { spray: 1, foam: 0.6, dirt: 0.05 } },
      { id: 'rinse', label: 'Rinsing', secs: 2.2, to: { spray: 1, foam: 0, dirt: 0 } },
      { id: 'polish', label: 'Polishing', secs: 4.5, to: { spray: 0, shine: 1 } },
      { id: 'buff', label: 'Buffing the shine', secs: 2.4, to: { shine: 1 } },
    ],
  },
  {
    id: 'interior', name: 'Interior cleaning', emoji: '🪑', blurb: 'Vacuum the seats and floor, wipe it down.',
    phases: [
      { id: 'vac', label: 'Vacuuming', secs: 4, to: { vac: 1 } },
      { id: 'wipe', label: 'Wiping the dashboard and seats', secs: 3.2, to: { vac: 0.35 } },
      { id: 'fresh', label: 'Freshening up', secs: 2, to: { vac: 0, shine: 0.3 } },
    ],
  },
  {
    id: 'engine', name: 'Engine cleaning', emoji: '🔧', blurb: 'Degrease the engine bay and rinse it.',
    phases: [
      { id: 'degrease', label: 'Degreasing the engine', secs: 3, to: { foam: 0.8, steam: 0.4 } },
      { id: 'rinse', label: 'Rinsing it down', secs: 3, to: { spray: 1, foam: 0, steam: 1 } },
      { id: 'dry', label: 'Letting it steam off', secs: 2.6, to: { spray: 0, steam: 0 } },
    ],
  },
];
export const serviceById = (id: ServiceId): Service => SERVICES.find((s) => s.id === id) ?? SERVICES[0];
export const serviceSecs = (s: Service) => s.phases.reduce((t, p) => t + p.secs, 0);

export interface WashStep { fx: Fx; phase: Phase; phaseIndex: number; /** 0 to 1 over the whole job */ progress: number; done: boolean }

/** One job on one car: step it with the frame time and it says what to show. */
export class WashRun {
  readonly service: Service;
  private t = 0;
  private start: Fx;
  private from: Fx;
  private index = 0;
  private spent = 0;
  private total: number;
  private last: WashStep;

  constructor(service: Service, dirt: number, shine = 0) {
    this.service = service;
    this.start = { ...FX_CLEAN, dirt, shine };
    this.from = { ...this.start };
    this.total = serviceSecs(service);
    this.last = { fx: { ...this.start }, phase: service.phases[0], phaseIndex: 0, progress: 0, done: false };
  }

  get fx(): Fx { return this.last.fx; }
  get state(): WashStep { return this.last; }

  step(dt: number): WashStep {
    if (this.last.done) return this.last;
    this.t += dt;
    // move on through the phases the time has covered
    for (;;) {
      const p = this.service.phases[this.index];
      if (this.t - this.spent < p.secs || this.index === this.service.phases.length - 1) break;
      this.spent += p.secs;
      this.from = this.targetOf(this.from, p);
      this.index++;
    }
    const p = this.service.phases[this.index];
    const k = Math.min(1, (this.t - this.spent) / p.secs);
    const to = this.targetOf(this.from, p);
    const fx = { ...this.from };
    for (const key of Object.keys(fx) as (keyof Fx)[]) fx[key] = this.from[key] + (to[key] - this.from[key]) * smooth(k);
    // spray is on or off, not a fade
    fx.spray = to.spray;
    const done = this.t >= this.total;
    this.last = { fx: done ? to : fx, phase: p, phaseIndex: this.index, progress: Math.min(1, this.t / this.total), done };
    return this.last;
  }

  private targetOf(from: Fx, p: Phase): Fx { return { ...from, ...p.to }; }
}
const smooth = (k: number) => k * k * (3 - 2 * k);

/** How dirty a car gets as it drives: a little on the road, a lot off it (metres driven; 0..1 added). */
export function dirtier(dirt: number, metres: number, surface: 'road' | 'track' | 'off'): number {
  const per = surface === 'road' ? 0.00012 : surface === 'track' ? 0.0007 : 0.0016;
  return Math.min(1, dirt + metres * per);
}
