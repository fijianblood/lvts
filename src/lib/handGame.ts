// The Hand Tracker page's bounce game and "reach" box, as plain functions with
// no browser parts, so they can be tested (tests/site/handGame.test.ts).
// The page (src/pages/HandTrackerPage.tsx) finds hands with handtrack.js and
// passes their boxes here, already scaled to the canvas.

/** A hand box on the canvas: [x, y, width, height] in canvas pixels. */
export type Box = [number, number, number, number];

export interface Ball { x: number; y: number; vx: number; vy: number; r: number }

export interface Game { ball: Ball; score: number; over: boolean }

/** The furthest places a hand's centre has been, as fractions of the canvas (0 to 1). */
export interface Reach { minX: number; maxX: number; minY: number; maxY: number }

export function newGame(width: number): Game {
  return { ball: { x: width / 2, y: 80, vx: 4, vy: 2, r: 20 }, score: 0, over: false };
}

/** Moves the ball one frame: gravity, walls, ceiling, bounces off hands, and game over at the bottom. */
export function stepGame(g: Game, hands: Box[], width: number, height: number): Game {
  if (g.over) return g;
  const b = { ...g.ball };
  let score = g.score;

  // Gravity gets stronger as the score grows.
  b.vy += Math.min(0.15 + score * 0.006, 0.4);
  b.x += b.vx;
  b.y += b.vy;

  // Left and right walls.
  if (b.x < b.r || b.x > width - b.r) {
    b.vx = -b.vx;
    b.x = Math.max(b.r, Math.min(width - b.r, b.x));
  }
  // Ceiling.
  if (b.y < b.r) {
    b.y = b.r;
    b.vy = Math.abs(b.vy);
  }

  // Bounce off a hand, only while the ball is falling.
  for (const [x, y, w, h] of hands) {
    const overHand = b.x > x - b.r && b.x < x + w + b.r;
    const touching = b.y + b.r >= y && b.y - b.r <= y + h;
    if (overHand && touching && b.vy > 0) {
      b.y = y - b.r; // sit on top of the hand
      score++;
      // Every bounce is a little faster than the last.
      b.vy = -Math.min(9 + score * 0.5, 22);
      // Left side of the hand sends it left, right side sends it right.
      const side = (b.x - (x + w / 2)) / (w / 2);
      b.vx = side * Math.min(5 + score * 0.3, 14);
    }
  }

  return { ball: b, score, over: b.y - b.r > height };
}

/** Widens the reach box to take in each hand's centre. Returns the same object when nothing changed. */
export function growReach(reach: Reach | null, hands: Box[], width: number, height: number): Reach | null {
  let r = reach;
  for (const [x, y, w, h] of hands) {
    const cx = (x + w / 2) / width;
    const cy = (y + h / 2) / height;
    if (!r) { r = { minX: cx, maxX: cx, minY: cy, maxY: cy }; continue; }
    if (cx < r.minX || cx > r.maxX || cy < r.minY || cy > r.maxY) {
      r = { minX: Math.min(r.minX, cx), maxX: Math.max(r.maxX, cx), minY: Math.min(r.minY, cy), maxY: Math.max(r.maxY, cy) };
    }
  }
  return r;
}

/** A saved reach box, or null if it is missing or not a reach box. */
export function parseReach(text: string | null): Reach | null {
  try {
    const r = JSON.parse(text ?? 'null');
    const ok = r && ['minX', 'maxX', 'minY', 'maxY'].every((k) => typeof r[k] === 'number' && Number.isFinite(r[k]));
    return ok ? { minX: r.minX, maxX: r.maxX, minY: r.minY, maxY: r.maxY } : null;
  } catch {
    return null;
  }
}

/** The hand signs handtrack.js knows (its labels), in plain words with an emoji. */
export const HAND_SIGNS: Record<string, { name: string; emoji: string }> = {
  open: { name: 'Open hand', emoji: '✋' },
  closed: { name: 'Fist', emoji: '✊' },
  pinch: { name: 'Pinch', emoji: '🤏' },
  point: { name: 'Pointing', emoji: '👉' },
  pointtip: { name: 'Fingertip', emoji: '☝️' },
  pinchtip: { name: 'Pinch tip', emoji: '🤏' },
};

/** A hand sign's plain name and emoji, falling back to the raw label. */
export function signFor(label: string): { name: string; emoji: string } {
  return HAND_SIGNS[label] ?? { name: label, emoji: '🖐️' };
}
