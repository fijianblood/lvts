// Buses for Drive Suva: how a bus handles, the bus colour schemes (liveries) from around Fiji,
// what a visitor can change at Monsta Autocare's bus bay, and the paint job itself.
// Pure data and rules: no three.js, so the tests can run all of it. The 3D bus is busModel.ts
// and the drawing of the paint is busLivery.ts.
//
// Looking at rogelgarcia/bus_simulator (MIT licence, © 2026 Rogel Garcia) gave the idea of a city bus and a
// coach whose body is a recolourable paint part with its own lights. None of its code, models or numbers is
// used: the buses are LvTS's own brick style, the handling is the brick car's own bicycle model with bus
// numbers chosen here, and the colour schemes were redrawn by hand from the owner's photos.
import type { VehicleDims } from '../house/vehicles.ts';
import { BUS_BAY, worldToLot, yawInLot, type Lot } from './carWash.ts';

// ── bodies ──────────────────────────────────────────────────────────────────
export type BodyKind = 'local' | 'coach';

/** Size and handling: the brick car's bicycle model with bus numbers. Longer, slower to get going and a lower top speed than the car in Drive Suva (22 m/s; Shift speeds a bus up too). */
export const BUS_DIMS: Record<BodyKind, VehicleDims & { /** body height (m) */ height: number; length: number }> = {
  // a local Suva bus (Hino or Isuzu type): about 10.6 m
  local: { halfL: 5.3, halfW: 1.25, base: 6.1, wheelR: 0.5, maxSpeed: 17, accel: 3.8, seat: [0.6, 1.3, 3.4], sit: 0.3, cam: 13, height: 3.1, length: 10.6 },
  // an express coach: about 12.2 m
  coach: { halfL: 6.1, halfW: 1.3, base: 7.3, wheelR: 0.52, maxSpeed: 19, accel: 4, seat: [0.6, 1.4, 4], sit: 0.3, cam: 15, height: 3.35, length: 12.2 },
};

/**
 * The biggest bus the bus bay and its way in are built for: a generous 15 m long and 2.6 m wide, 3.8 m tall, with the long
 * wheelbase that goes with it (a size chosen here, not a rule: the buses in the game are the two bodies above). The tests
 * drive it in and out of the bay, so any bus up to this size fits.
 */
export const BAY_MAX: VehicleDims & { height: number; length: number } = { halfL: 7.5, halfW: 1.3, base: 9, wheelR: 0.55, maxSpeed: 19, accel: 4, seat: [0.6, 1.4, 4], sit: 0.3, cam: 17, height: 3.8, length: 15 };

/** Circles along the bus's middle, one every couple of metres, each as wide as the bus: what bumps into things. */
export function busBumpers(x: number, z: number, yaw: number, d: VehicleDims): [number, number][] {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), span = d.halfL - d.halfW;
  const n = Math.max(2, Math.ceil((span * 2) / 2.2) + 1);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = -span + (2 * span * i) / (n - 1);
    out.push([x + fx * t, z + fz * t]);
  }
  return out;
}

// ── paint ───────────────────────────────────────────────────────────────────
/** How the colours are laid out on the sides. The first five are the Fiji schemes; the last four are for a bus of your own. */
export const ARTS = ['nasese', 'vatuwaqa', 'sunbeam', 'shore', 'wainibokasi', 'stripe', 'swoosh', 'panel', 'plain'] as const;
export type Art = (typeof ARTS)[number];
/** The ones a visitor can pick for their own bus. */
export const CUSTOM_ARTS: { id: Art; name: string }[] = [
  { id: 'stripe', name: 'Stripe' },
  { id: 'swoosh', name: 'Swoosh' },
  { id: 'panel', name: 'Name panel' },
  { id: 'plain', name: 'Plain' },
];

export interface BusPaint {
  /** A livery's id, or 'custom'. */
  livery: string;
  art: Art;
  /** Main body colour (#rrggbb). */
  body: string;
  /** The stripe, swoosh or panel. */
  accent: string;
  /** A second colour for the lower front, trim and lettering. */
  trim: string;
  roof: string;
  /** The name along the sides. */
  name: string;
  /** The destination board on the front. */
  dest: string;
  /** The number plate. */
  plate: string;
}

export interface Livery {
  id: string;
  /** What the visitor sees in the picker. */
  name: string;
  blurb: string;
  paint: BusPaint;
}

const P = (livery: string, art: Art, body: string, accent: string, trim: string, roof: string, name: string, dest: string, plate: string): BusPaint =>
  ({ livery, art, body, accent, trim, roof, name, dest, plate });

/**
 * The schemes of the buses the owner showed: the green Nasese bus, the yellow and red Vatuwaqa bus (Central Transport),
 * the blue Sunbeam coach, the blue and red Shore Buses and the yellow and black Wainibokasi bus. Colours and lettering are
 * redrawn by hand from the photos. The company names are the real ones, and the owner says the companies agreed to their
 * names, logos and colours being shown. The plates are INVENTED, in the Fiji format the owner gave (two letters, a space, three
 * digits: PC 236, HA 986, JK 888): MV 248 on the Nasese bus is the owner's choice ("any"), and the owner told me to pick the rest
 * (FG 417, KR 530, BW 762, RD 195, and LV 001 for a visitor's own bus). None is read off a photo, so one could match a real
 * vehicle by chance. To use a real plate, change the last argument of that bus's P(...) line below (letters and digits, up to 8).
 */
export const LIVERIES: Livery[] = [
  { id: 'nasese', name: 'Nasese Buses', blurb: 'Green, with the pale diamond panels.', paint: P('nasese', 'nasese', '#2ba84a', '#e6f4ee', '#0f6b2a', '#eef0ec', 'NASESE BUSES', 'RAIWAI', 'MV 248') },
  { id: 'vatuwaqa', name: 'Vatuwaqa bus', blurb: 'Yellow with the red stripe, Central Transport.', paint: P('vatuwaqa', 'vatuwaqa', '#f6b50e', '#d3262b', '#d3262b', '#f4f4f1', 'CENTRAL TRANSPORT CO LTD', 'VATUWAQA', 'FG 417') },
  { id: 'sunbeam', name: 'Sunbeam', blurb: 'The blue express coach with the sunburst.', paint: P('sunbeam', 'sunbeam', '#1b4aa8', '#f2b705', '#e0245e', '#f4f6f8', 'SUNBEAM', 'EXPRESS', 'KR 530') },
  { id: 'shore', name: 'Shore Buses', blurb: 'Blue with the red-orange swoosh.', paint: P('shore', 'shore', '#1f5fbf', '#e8412c', '#f58a1f', '#f1f2f2', 'SHORE BUSES', 'SUVA', 'BW 762') },
  { id: 'wainibokasi', name: 'Wainibokasi Bus', blurb: 'Yellow with the black window band.', paint: P('wainibokasi', 'wainibokasi', '#f5e01a', '#d61f26', '#17191c', '#f4f4f1', 'WAINIBOKASI BUS', 'SUVA', 'RD 195') },
];
export const liveryById = (id: string): Livery | undefined => LIVERIES.find((l) => l.id === id);

export const CUSTOM_DEFAULT: BusPaint = P('custom', 'stripe', '#c026d3', '#fde047', '#1e293b', '#f1f5f9', 'MY BUS', 'LVTS', 'LV 001');

/** A paint with every colour and word checked: colours are #rrggbb, words are capitals, digits and a few marks, short. Anything else is replaced or dropped. */
export function cleanPaint(input: Partial<BusPaint>, fallback: BusPaint = CUSTOM_DEFAULT): BusPaint {
  const colour = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);
  const words = (v: unknown, d: string, max: number) => {
    if (typeof v !== 'string') return d;
    const t = v.toUpperCase().replace(/[^A-Z0-9 .&'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
    return t;
  };
  const art = (ARTS as readonly string[]).includes(input.art ?? '') ? (input.art as Art) : fallback.art;
  return {
    livery: typeof input.livery === 'string' && /^[a-z0-9-]{1,24}$/.test(input.livery) ? input.livery : fallback.livery,
    art,
    body: colour(input.body, fallback.body),
    accent: colour(input.accent, fallback.accent),
    trim: colour(input.trim, fallback.trim),
    roof: colour(input.roof, fallback.roof),
    name: words(input.name, fallback.name, 24),
    dest: words(input.dest, fallback.dest, 14),
    plate: words(input.plate, fallback.plate, 8),
  };
}

/** The paint a known scheme comes with (a copy), or the custom default. */
export const paintFor = (id: string): BusPaint => ({ ...(liveryById(id)?.paint ?? CUSTOM_DEFAULT) });

/** The last bus you painted at Monsta Autocare, kept on this device: Noqublox's Nasese bus wears it (house/vehicles.ts). */
const DECORATED = 'noqublox-bus-paint';
export function saveDecoratedBus(p: BusPaint) { try { localStorage.setItem(DECORATED, JSON.stringify(p)); } catch { /* private mode */ } }
export function decoratedBus(): BusPaint | null {
  try { const raw = localStorage.getItem(DECORATED); return raw ? cleanPaint(JSON.parse(raw) as Partial<BusPaint>, paintFor('nasese')) : null; } catch { return null; }
}

// ── what you can drive ──────────────────────────────────────────────────────
export interface Ride {
  id: string;
  name: string;
  emoji: string;
  /** 'car' is the brick car; the rest are buses. */
  kind: 'car' | BodyKind;
  /** For a bus: the scheme it starts with. */
  livery?: string;
  blurb: string;
}

export const RIDES: Ride[] = [
  { id: 'car', name: 'Brick car', emoji: '🚗', kind: 'car', blurb: 'The blue brick car.' },
  { id: 'nasese', name: 'Nasese bus', emoji: '🚌', kind: 'local', livery: 'nasese', blurb: 'The green Nasese bus.' },
  { id: 'vatuwaqa', name: 'Vatuwaqa bus', emoji: '🚌', kind: 'local', livery: 'vatuwaqa', blurb: 'Yellow and red, Central Transport.' },
  { id: 'shore', name: 'Shore Buses', emoji: '🚌', kind: 'local', livery: 'shore', blurb: 'Blue with the red-orange swoosh.' },
  { id: 'wainibokasi', name: 'Wainibokasi bus', emoji: '🚌', kind: 'local', livery: 'wainibokasi', blurb: 'Yellow with the black window band.' },
  { id: 'sunbeam', name: 'Sunbeam coach', emoji: '🚍', kind: 'coach', livery: 'sunbeam', blurb: 'The blue express coach.' },
];
export const rideById = (id: string): Ride | undefined => RIDES.find((r) => r.id === id);

// ── the bus bay ─────────────────────────────────────────────────────────────
export interface BusBayState {
  /** Metres off the middle of the lane, side to side. */
  off: number;
  /** Metres along the lane from where the bus's middle should stop (+ is too far back from the shed). */
  along: number;
  /** Straight, in the right place and almost stopped: ready to paint. */
  ready: boolean;
  /** What's missing, in words, when it isn't ready. */
  hint: string | null;
}

/**
 * Is the bus (world pose) in the bus bay? The bay is a lane in line with the way in: the bus rolls in nose to the shed and
 * stops with its middle (not its nose) at the mark, so a coach and a local bus both fit.
 */
export function busBayFor(lot: Lot, x: number, z: number, yaw: number, speed: number, d: VehicleDims): BusBayState | null {
  const [u, v] = worldToLot(lot, x, z);
  const off = u - BUS_BAY.u, along = v - BUS_BAY.v;
  if (Math.abs(off) > 3.4 || v < BUS_BAY.roof.v0 - 1 || v > BUS_BAY.roof.v1 + d.halfL) return null;
  const a = yawInLot(lot, yaw);
  const straight = Math.abs(a) < 0.2;
  const inPlace = Math.abs(off) <= 0.8 && Math.abs(along) <= 1.8;
  const still = Math.abs(speed) < 1.2;
  let hint: string | null = null;
  if (!straight) hint = 'Straighten up: nose toward the shed, in line with the lane.';
  else if (!inPlace) hint = along < -1.8 ? 'Back up a little: the middle of the bus goes over the mark.' : along > 1.8 ? 'Roll forward a little: the middle of the bus goes over the mark.' : 'Keep to the middle of the lane.';
  else if (!still) hint = 'Stop the bus.';
  return { off, along, ready: straight && inPlace && still, hint };
}

// ── the paint job ───────────────────────────────────────────────────────────
export interface PaintPhase { id: 'mask' | 'prep' | 'base' | 'art' | 'clear'; label: string; secs: number }
export const PAINT_PHASES: PaintPhase[] = [
  { id: 'mask', label: 'Masking up the windows and lights', secs: 2.2 },
  { id: 'prep', label: 'Sanding and priming', secs: 2.6 },
  { id: 'base', label: 'Spraying the base coat', secs: 4 },
  { id: 'art', label: 'Painting the stripes and lettering', secs: 4 },
  { id: 'clear', label: 'Clear coat and polish', secs: 2.4 },
];
export const paintSecs = () => PAINT_PHASES.reduce((t, p) => t + p.secs, 0);

export interface PaintStep {
  phase: PaintPhase;
  phaseIndex: number;
  /** 0 to 1 over the whole job. */
  progress: number;
  /** How far along the bus (from the nose) the new base colour has reached, 0 to 1. */
  flat: number;
  /** How far the finished paint (stripes, lettering) has reached, 0 to 1. */
  art: number;
  /** Where the spray gun is along the bus (0 = nose, 1 = tail), or null when it isn't spraying. */
  gun: number | null;
  /** The gun is putting paint on (base coat, art), as opposed to sanding dust. */
  paint: boolean;
  /** Shine on the finished paint, 0 to 1. */
  shine: number;
  done: boolean;
}

const smooth = (k: number) => k * k * (3 - 2 * k);

/** One paint job: step it with the frame time. The first half shows the old paint, then the new base colour sweeps along the bus, then the stripes and lettering, then the shine. */
export class PaintRun {
  private t = 0;
  private total = paintSecs();
  private last: PaintStep;
  constructor() { this.last = this.at(0); }
  get state(): PaintStep { return this.last; }
  step(dt: number): PaintStep {
    if (this.last.done) return this.last;
    this.t += dt;
    this.last = this.at(this.t);
    return this.last;
  }
  private at(t: number): PaintStep {
    let acc = 0, i = 0;
    while (i < PAINT_PHASES.length - 1 && t >= acc + PAINT_PHASES[i].secs) { acc += PAINT_PHASES[i].secs; i++; }
    const phase = PAINT_PHASES[i];
    const k = Math.min(1, Math.max(0, (t - acc) / phase.secs));
    const done = t >= this.total;
    const flat = phase.id === 'mask' || phase.id === 'prep' ? 0 : phase.id === 'base' ? smooth(k) : 1;
    const art = phase.id === 'art' ? smooth(k) : phase.id === 'clear' ? 1 : 0;
    const gun = phase.id === 'prep' ? smooth(k) : phase.id === 'base' ? flat : phase.id === 'art' ? art : null;
    return {
      phase, phaseIndex: i, progress: Math.min(1, t / this.total), flat: done ? 1 : flat, art: done ? 1 : art,
      gun: done ? null : gun, paint: !done && (phase.id === 'base' || phase.id === 'art'),
      shine: phase.id === 'clear' ? smooth(k) : done ? 1 : 0, done,
    };
  }
}
