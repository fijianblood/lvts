// Fingerspelling: reads some one-hand alphabet letters (American Sign Language
// style) from the 21 hand points that Google's MediaPipe Hand Landmarker finds.
// Plain rules, no training: each letter is a pattern of which fingers are up,
// where the thumb is and which fingertips touch. Tested in
// tests/site/fingerspell.test.ts.
//
// This is NOT Fiji Sign Language. To add Fiji Sign Language handshapes, add rules
// to LETTER_RULES below (or a second table) using the same hand facts.
//
// The 21 points (MediaPipe's numbering):
//   0 wrist; thumb 1-4; index 5-8; middle 9-12; ring 13-16; pinky 17-20
//   (for each finger: knuckle (MCP), middle joint (PIP), top joint (DIP), tip).

export interface Point { x: number; y: number; z: number }

export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
export type Finger = typeof FINGERS[number];
const BASE: Record<Finger, number> = { index: 5, middle: 9, ring: 13, pinky: 17 };
const THUMB_TIP = 4;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The angle at b, in degrees, between b→a and b→c. */
function angle(a: Point, b: Point, c: Point): number {
  const u = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const d = Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z);
  if (!d) return 0;
  const cos = (u.x * v.x + u.y * v.y + u.z * v.z) / d;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** What a hand is doing, in sizes relative to the palm so it works near or far from the camera. */
export interface HandFacts {
  /** Straight, pointing away from the palm. */
  up: Record<Finger, boolean>;
  /** The thumb sticks out to the side, away from the index knuckle. */
  thumbOut: boolean;
  /** Thumb tip to each fingertip, in palm lengths. */
  thumbTo: Record<Finger, number>;
  /** Index tip to middle tip, in palm lengths (V is spread, U is together). */
  indexMiddleGap: number;
  /** The thumb tip is nearer the middle finger's middle joint than the index finger's (S, not A). */
  thumbOverMiddle: boolean;
  /** Index tip to wrist, in palm lengths (an O sits forward, a fist sits in the palm). */
  indexReach: number;
}

export function handFacts(p: Point[]): HandFacts | null {
  if (p.length < 21) return null;
  const palm = dist(p[0], p[9]); // wrist to middle knuckle
  if (!palm) return null;
  const up = {} as Record<Finger, boolean>;
  const thumbTo = {} as Record<Finger, number>;
  for (const f of FINGERS) {
    const [mcp, pip, dip, tip] = [p[BASE[f]], p[BASE[f] + 1], p[BASE[f] + 2], p[BASE[f] + 3]];
    // Up = the tip reaches well past the knuckle. Measured on a real photo, raised
    // fingers reached 1.7 to 2.0 times the wrist-to-knuckle distance and curled ones
    // 1.2 to 1.3. Joint angles alone were too noisy from one camera, so they only
    // rule out a finger bent hard at its middle joint.
    up[f] = dist(p[0], tip) > 1.5 * dist(p[0], mcp) && angle(mcp, pip, dip) > 110;
    thumbTo[f] = dist(p[THUMB_TIP], tip) / palm;
  }
  return {
    up,
    thumbOut: dist(p[THUMB_TIP], p[5]) / palm > 0.75,
    thumbTo,
    indexMiddleGap: dist(p[8], p[12]) / palm,
    thumbOverMiddle: dist(p[THUMB_TIP], p[10]) < dist(p[THUMB_TIP], p[6]),
    indexReach: dist(p[0], p[8]) / palm,
  };
}

export interface LetterRule {
  letter: string;
  /** How to make it, for the guide on the page. */
  how: string;
  test: (h: HandFacts) => boolean;
}

/** Which fingers are up, as a short string like 'IM' (index, middle). */
const ups = (h: HandFacts) => FINGERS.filter((f) => h.up[f]).map((f) => f[0].toUpperCase()).join('');

// Checked in order: the first rule that fits wins.
export const LETTER_RULES: LetterRule[] = [
  { letter: 'O', how: 'All fingertips curve round to touch the thumb tip, making an O.',
    test: (h) => !h.up.index && !h.up.middle && h.thumbTo.index < 0.25 && h.thumbTo.middle < 0.3 && h.indexReach > 0.95 },
  { letter: 'F', how: 'Index tip touches the thumb tip; the other three fingers stand up.',
    test: (h) => h.thumbTo.index < 0.35 && h.up.middle && h.up.ring && h.up.pinky },
  { letter: 'B', how: 'Four fingers straight up and together, thumb folded across the palm.',
    test: (h) => ups(h) === 'IMRP' && !h.thumbOut },
  { letter: 'W', how: 'Index, middle and ring fingers up and spread; thumb holds the pinky.',
    test: (h) => ups(h) === 'IMR' },
  { letter: 'V', how: 'Index and middle fingers up and spread apart (peace sign).',
    test: (h) => ups(h) === 'IM' && h.indexMiddleGap > 0.35 },
  { letter: 'U', how: 'Index and middle fingers up and pressed together.',
    test: (h) => ups(h) === 'IM' && h.indexMiddleGap <= 0.35 },
  { letter: 'L', how: 'Index finger up and thumb out to the side, making an L.',
    test: (h) => ups(h) === 'I' && h.thumbOut },
  { letter: 'D', how: 'Index finger up; the other fingertips touch the thumb.',
    test: (h) => ups(h) === 'I' && !h.thumbOut },
  { letter: 'Y', how: 'Thumb and pinky out, the other fingers folded (shaka).',
    test: (h) => ups(h) === 'P' && h.thumbOut },
  { letter: 'I', how: 'Pinky up, the other fingers folded, thumb across them.',
    test: (h) => ups(h) === 'P' && !h.thumbOut },
  { letter: 'S', how: 'A fist with the thumb across the front of the fingers.',
    test: (h) => ups(h) === '' && h.thumbOverMiddle },
  { letter: 'A', how: 'A fist with the thumb straight up beside the index finger.',
    test: (h) => ups(h) === '' && !h.thumbOverMiddle },
];

/** The letter a hand is making, or null when it fits none of the rules. */
export function readLetter(points: Point[]): string | null {
  const h = handFacts(points);
  if (!h) return null;
  return LETTER_RULES.find((r) => r.test(h))?.letter ?? null;
}

/** Fingers that are up, in words, e.g. 'thumb, index'. */
export function fingersUp(points: Point[]): string {
  const h = handFacts(points);
  if (!h) return '';
  const list = [...(h.thumbOut ? ['thumb'] : []), ...FINGERS.filter((f) => h.up[f])];
  return list.length ? list.join(', ') : 'none (closed hand)';
}

/**
 * Turns a stream of readings into typed letters: a letter is typed once it has
 * been held steady for `holdMs`; the same letter is typed again only after the
 * hand changes (or leaves) first.
 */
export class Speller {
  text = '';
  private current: string | null = null;
  private since = 0;
  private typed = false;
  private holdMs: number;
  constructor(holdMs = 900) { this.holdMs = holdMs; }

  /** Feeds one reading; returns the letter if it was just typed. */
  feed(letter: string | null, now: number): string | null {
    if (letter !== this.current) {
      this.current = letter;
      this.since = now;
      this.typed = false;
      return null;
    }
    if (letter && !this.typed && now - this.since >= this.holdMs) {
      this.typed = true;
      this.text += letter;
      return letter;
    }
    return null;
  }

  /** How far through the hold the current letter is, 0 to 1. */
  progress(now: number): number {
    if (!this.current || this.typed) return 0;
    return Math.min(1, (now - this.since) / this.holdMs);
  }

  space() { if (this.text && !this.text.endsWith(' ')) this.text += ' '; }
  back() { this.text = this.text.slice(0, -1); }
  clear() { this.text = ''; }
}
