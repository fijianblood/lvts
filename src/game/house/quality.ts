// How much the game draws, so it stays smooth on any phone (Josese, 28 Dec 2026). On Auto it starts at the best and steps
// down when frames stay slow; the player can also pick a level on the pause card. Pure, so it can be tested.

export type Level = 'high' | 'medium' | 'low';
export type Quality = 'auto' | Level;
/** sharp: how many screen pixels are really drawn, as a share of the best. far: how far you see while exploring (m). shade: soft shading in corners (computers only). */
export const LEVELS: Record<Level, { sharp: number; far: number; shade: boolean; label: string }> = {
  high: { sharp: 1, far: 1600, shade: true, label: 'High' },
  medium: { sharp: 0.82, far: 700, shade: false, label: 'Medium' },
  low: { sharp: 0.62, far: 380, shade: false, label: 'Low' },
};
const DOWN: Record<Level, Level | null> = { high: 'medium', medium: 'low', low: null };

const KEY = 'noqublox-quality';
export function savedQuality(): Quality {
  try { const q = localStorage.getItem(KEY); return q === 'high' || q === 'medium' || q === 'low' ? q : 'auto'; } catch { return 'auto'; }
}
export function saveQuality(q: Quality) { try { localStorage.setItem(KEY, q); } catch { /* kept for this visit */ } }

/** Slower than this (seconds a frame, about 36 a second) for SLOW_FOR seconds, and Auto steps down. */
export const SLOW = 1 / 36;
export const SLOW_FOR = 2.5;
/** After a step down: how long before judging it, and how much faster it must be to be worth it. */
const JUDGE = 3, WORTH = 0.92;

/**
 * Auto's judge. Feed it every frame's length; it answers with a level when it's time to change. If a step down didn't make
 * the game faster (a phone saving its battery holds every game at 30 frames a second), it goes back and leaves it there.
 */
export class AutoQuality {
  level: Level = 'high';
  private avg = 1 / 60;
  private slow = 0;
  private trial: { from: Level; was: number; t: number } | null = null;
  private settled = false;

  frame(dt: number): Level | null {
    this.avg += (dt - this.avg) * 0.05;
    if (this.trial) {
      this.trial.t += dt;
      if (this.trial.t < JUDGE) return null;
      const { from, was } = this.trial;
      this.trial = null;
      this.slow = 0;
      if (this.avg > was * WORTH) { this.settled = true; this.level = from; return from; }
      return null;
    }
    if (this.settled) return null;
    this.slow = this.avg > SLOW ? this.slow + dt : 0;
    const next = DOWN[this.level];
    if (this.slow < SLOW_FOR || !next) return null;
    this.trial = { from: this.level, was: this.avg, t: 0 };
    this.level = next;
    return next;
  }
}
