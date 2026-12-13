// Fix-it jobs: now and then a parked car breaks down (smoke from the bonnet) and, at night, the power at home
// goes off. Fix the car or start the generator in the back yard for stars. This file only keeps the timing;
// engine.ts draws the smoke, dims the lights and runs the fixing.

/** The generator in the back yard (layout.ts draws it): its middle, and where you stand to pull the cord. */
export const GENERATOR = { x: -0.6, z: -13.35, w: 1.0, d: 0.66, h: 0.78 } as const;
export const GEN_USE = { x: 0.5, z: -13.3 } as const;

/** Seconds between breakdowns, and between blackouts (night only), picked at random in these ranges. */
export const BREAK_EVERY: readonly [number, number] = [150, 300];
export const BLACKOUT_EVERY: readonly [number, number] = [120, 240];
/** How long a fix takes (seconds of holding still), and what it pays. */
export const FIX_SECS = 3;
export const FIX_STARS = 2;

export type FixEvent = { t: 'broke'; car: number } | { t: 'blackout' } | { t: 'fixed'; job: 'car' | 'power'; car?: number };

export class FixIt {
  /** The broken-down car (index into the vehicles), or -1. */
  broken = -1;
  blackout = false;
  private nextBreak: number;
  private nextBlackout: number;
  /** A fix in progress: what, and how many seconds of it are done. */
  job: { kind: 'car' | 'power'; done: number } | null = null;

  private rand: () => number;
  constructor(rand: () => number = Math.random) {
    this.rand = rand;
    this.nextBreak = this.pick(BREAK_EVERY) * 0.5;   // the first one comes a little sooner
    this.nextBlackout = this.pick(BLACKOUT_EVERY) * 0.5;
  }
  private pick([a, b]: readonly [number, number]) { return a + (b - a) * this.rand(); }

  /**
   * One step of time. `parked`: the vehicles nobody is in (the ones that can break down); `night`: whether it's dark;
   * `home`: whether you're at home (blackouts only happen where you can see them).
   */
  step(dt: number, o: { parked: number[]; night: boolean; home: boolean }): FixEvent[] {
    const out: FixEvent[] = [];
    if (this.broken < 0) {
      this.nextBreak -= dt;
      if (this.nextBreak <= 0 && o.parked.length) {
        this.broken = o.parked[Math.floor(this.rand() * o.parked.length)];
        out.push({ t: 'broke', car: this.broken });
      }
    }
    if (!this.blackout && o.night) {
      this.nextBlackout -= dt;
      if (this.nextBlackout <= 0 && o.home) { this.blackout = true; out.push({ t: 'blackout' }); }
    }
    if (this.blackout && !o.night) { this.blackout = false; this.nextBlackout = this.pick(BLACKOUT_EVERY); }   // morning: the mains come back
    return out;
  }

  /** Start fixing (the car must be the broken one; the generator only in a blackout). */
  start(kind: 'car' | 'power', car = -1): boolean {
    if (kind === 'car' ? car < 0 || car !== this.broken : !this.blackout) return false;
    this.job = { kind, done: 0 };
    return true;
  }
  /** Keep fixing; `still` is false when you've walked away or moved (the fix stops). */
  work(dt: number, still: boolean): Extract<FixEvent, { t: 'fixed' }> | null {
    const j = this.job;
    if (!j) return null;
    if (!still) { this.job = null; return null; }
    j.done += dt;
    if (j.done < FIX_SECS) return null;
    this.job = null;
    if (j.kind === 'car') {
      const car = this.broken;
      this.broken = -1;
      this.nextBreak = this.pick(BREAK_EVERY);
      return { t: 'fixed', job: 'car', car };
    }
    this.blackout = false;
    this.nextBlackout = this.pick(BLACKOUT_EVERY);
    return { t: 'fixed', job: 'power' };
  }
}
