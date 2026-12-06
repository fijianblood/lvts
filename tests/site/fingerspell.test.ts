// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LETTER_RULES, Speller, fingersUp, readLetter, type Point } from '../../src/lib/fingerspell.ts';

// A made-up hand, palm facing the camera, fingers pointing up (y), in MediaPipe's
// 21-point order. Each finger is 'up' (optionally leaning by `lean`) or 'curl'.
type Pose = 'up' | 'curl';
const X = { index: 0.3, middle: 0.1, ring: -0.1, pinky: -0.3 };
const THUMB_TIPS = {
  out: [1.0, 0.6, 0], tucked: [0.0, 0.7, 0.15], A: [0.45, 1.15, 0.05], S: [0.1, 1.2, 0.25],
  O: [0.2, 1.0, 0.3], F: [0.32, 0.97, 0.23], D: [0.12, 0.97, 0.28],
} as const;

function hand(f: Partial<Record<keyof typeof X, Pose>>, thumb: keyof typeof THUMB_TIPS, lean: Partial<Record<keyof typeof X, number>> = {}): Point[] {
  const P = (x: number, y: number, z = 0): Point => ({ x, y, z });
  const pts: Point[] = [P(0, 0), P(0.25, 0.2), P(0.45, 0.4), P(0.6, 0.6), P(...(THUMB_TIPS[thumb] as [number, number, number]))];
  for (const k of ['index', 'middle', 'ring', 'pinky'] as const) {
    const x = X[k];
    const d = lean[k] ?? 0;
    pts.push(P(x, 1));
    if ((f[k] ?? 'curl') === 'up') pts.push(P(x + 0.4 * d, 1.4), P(x + 0.7 * d, 1.65), P(x + d, 1.85));
    else pts.push(P(x, 1.3, 0.1), P(x, 1.15, 0.3), P(x, 0.95, 0.25));
  }
  return pts;
}
const all: Partial<Record<keyof typeof X, Pose>> = { index: 'up', middle: 'up', ring: 'up', pinky: 'up' };

test('reads each letter from its handshape', () => {
  const cases: [string, Point[]][] = [
    ['B', hand(all, 'tucked')],
    ['W', hand({ index: 'up', middle: 'up', ring: 'up' }, 'tucked', { index: 0.15, ring: -0.15 })],
    ['V', hand({ index: 'up', middle: 'up' }, 'tucked', { index: 0.15, middle: -0.15 })],
    ['U', hand({ index: 'up', middle: 'up' }, 'tucked')],
    ['L', hand({ index: 'up' }, 'out')],
    ['D', hand({ index: 'up' }, 'D')],
    ['Y', hand({ pinky: 'up' }, 'out')],
    ['I', hand({ pinky: 'up' }, 'tucked')],
    ['A', hand({}, 'A')],
    ['S', hand({}, 'S')],
    ['O', hand({}, 'O')],
    ['F', hand({ middle: 'up', ring: 'up', pinky: 'up' }, 'F')],
  ];
  for (const [letter, pts] of cases) assert.equal(readLetter(pts), letter, letter);
  assert.deepEqual(cases.map((c) => c[0]).sort(), LETTER_RULES.map((r) => r.letter).sort(), 'every rule is tested');
});

test('the same shape reads the same near or far from the camera', () => {
  const far = hand({ index: 'up' }, 'out').map((p) => ({ x: p.x * 0.3, y: p.y * 0.3, z: p.z * 0.3 }));
  assert.equal(readLetter(far), 'L');
});

test('shapes that are no letter, and missing hands, read as nothing', () => {
  assert.equal(readLetter(hand({ index: 'up', pinky: 'up' }, 'tucked')), null);
  assert.equal(readLetter([]), null);
});

test('fingers up are listed in words', () => {
  assert.equal(fingersUp(hand({ index: 'up' }, 'out')), 'thumb, index');
  assert.equal(fingersUp(hand({}, 'S')), 'none (closed hand)');
});

test('a letter is typed once after being held, and again only after the hand changes', () => {
  const s = new Speller(900);
  assert.equal(s.feed('A', 0), null);
  assert.equal(s.feed('A', 500), null);
  assert.ok(s.progress(450) > 0.4 && s.progress(450) < 0.6);
  assert.equal(s.feed('A', 950), 'A');
  assert.equal(s.feed('A', 3000), null, 'holding does not repeat');
  s.feed(null, 3100);
  s.feed('A', 3200);
  assert.equal(s.feed('A', 4200), 'A');
  s.feed('B', 4300); s.feed('B', 5300);
  s.space(); s.space();
  assert.equal(s.text, 'AAB ');
  s.back(); s.back();
  assert.equal(s.text, 'AA');
  s.clear();
  assert.equal(s.text, '');
});

test('a real photographed V sign reads as V', () => {
  // MediaPipe's 3D hand points for the photo "A Peace sign photo.jpg" on Wikimedia
  // Commons (https://commons.wikimedia.org/wiki/File:A_Peace_sign_photo.jpg),
  // measured with the same model the page uses. Only the numbers are kept.
  const points = JSON.parse(readFileSync('tests/site/fixtures/real-v-hand.json', 'utf8')) as Point[];
  assert.equal(points.length, 21);
  assert.equal(fingersUp(points), 'index, middle');
  assert.equal(readLetter(points), 'V');
});
