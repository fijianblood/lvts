// Turning as you walk (Josese, 28 Dec 2026: "not a smooth gradual turn"). The left thumb pushed sideways, or the
// ← and → keys, turns you steadily, so you can walk round a bend without stopping to drag the view. Pure, so it can be tested.

/** The fastest you turn (radians a second: about 115°). */
export const TURN_RATE = 2;
/** The thumb can wander this far off straight ahead without turning you. */
export const TURN_DEAD = 0.15;
/** How quickly the turn builds up and dies away (s). */
export const TURN_EASE = 0.12;

/** How fast to turn for the thumb's sideways push (-1 to 1): gentle for a small push, full at the edge. */
export function turnWanted(side: number): number {
  const s = Math.min(1, Math.abs(side));
  return s <= TURN_DEAD ? 0 : Math.sign(side) * TURN_RATE * ((s - TURN_DEAD) / (1 - TURN_DEAD)) ** 1.4;
}

/** The turn speed after dt seconds of easing toward the wanted one, the same at any frame rate. */
export function easeTurn(now: number, wanted: number, dt: number): number {
  const v = wanted + (now - wanted) * Math.exp(-dt / TURN_EASE);
  return wanted === 0 && Math.abs(v) < 1e-3 ? 0 : v;
}
