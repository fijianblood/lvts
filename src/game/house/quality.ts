// How much the game draws, so it stays smooth on any phone (Josese, 28 Dec 2026). On Auto it starts at the best and steps
// down when frames stay slow; the player can also pick a level on the pause card. Pure, so it can be tested.

export type Level = 'high' | 'medium' | 'low';
export type Quality = 'auto' | Level;
/** sharp: how many screen pixels are really drawn, as a share of the best. far: how far you see while exploring (m). shade: soft shading in corners (computers only). people: how many other players are drawn at once. */
export const LEVELS: Record<Level, { sharp: number; far: number; shade: boolean; people: number; label: string }> = {
  high: { sharp: 1, far: 1600, shade: true, people: 16, label: 'High' },
  medium: { sharp: 0.82, far: 700, shade: false, people: 12, label: 'Medium' },
  low: { sharp: 0.62, far: 380, shade: false, people: 8, label: 'Low' },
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
/** The level Auto settled on last time on this device, so a slow phone starts smooth instead of working it out again. */
const AUTO_KEY = 'noqublox-auto-level';
export function savedAuto(): Level { try { const l = localStorage.getItem(AUTO_KEY); return l === 'medium' || l === 'low' ? l : 'high'; } catch { return 'high'; } }
export function saveAuto(l: Level) { try { localStorage.setItem(AUTO_KEY, l); } catch { /* worked out again next time */ } }

/** A battery saver holds a game at 30 frames a second; slower than this (seconds a frame, 27 a second) is a phone that can't keep up. */
const STRUGGLING = 1 / 27;
/** A frame longer than this was the game being away (another app, a loading pause), not slow drawing. */
const AWAY = 0.5;
/** After a step down: how long before judging it, and how much faster it must be to be worth it. */
const JUDGE = 3, WORTH = 0.92;

/**
 * Auto's judge. Feed it every frame's length; it answers with a level when it's time to change. If a step down didn't make
 * the game faster and it runs at about 30 (a phone saving its battery holds every game there), it goes back and leaves it
 * there, until it gets a good deal slower (a busy place, more players). A phone that is struggling never goes back up.
 */
export class AutoQuality {
  level: Level;
  constructor(start: Level = 'high') { this.level = start; }
  private avg = 1 / 60;
  private slow = 0;
  private trial: { from: Level; was: number; t: number } | null = null;
  private settled = 0;

  frame(dt: number): Level | null {
    if (dt > AWAY) return null;
    this.avg += (dt - this.avg) * 0.05;
    if (this.trial) {
      this.trial.t += dt;
      if (this.trial.t < JUDGE) return null;
      const { from, was } = this.trial;
      this.trial = null;
      this.slow = 0;
      if (this.avg > was * WORTH && this.avg < STRUGGLING) { this.settled = this.avg; this.level = from; return from; }
      return null;
    }
    if (this.settled && this.avg < this.settled * 1.25) { this.slow = 0; return null; }
    this.slow = this.avg > SLOW ? this.slow + dt : 0;
    const next = DOWN[this.level];
    if (this.slow < SLOW_FOR || !next) return null;
    this.trial = { from: this.level, was: this.avg, t: 0 };
    this.level = next;
    return next;
  }
}
