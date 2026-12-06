// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRE_FRAMES, HAND_SIGNS, growReach, newGame, parseReach, signFor, speedLevel, stepGame, type Box, type Hand } from '../../src/lib/handGame.ts';

const open = (box: Box): Hand => ({ box, fist: false });
const fist = (box: Box): Hand => ({ box, fist: true });

test('a new game drops the ball from the middle of the top', () => {
  const g = newGame(800);
  assert.equal(g.ball.x, 400);
  assert.equal(g.score, 0);
  assert.equal(g.over, false);
});

test('a falling ball that lands on a hand bounces up and scores', () => {
  const g = { ...newGame(800), ball: { x: 400, y: 280, vx: 0, vy: 5, r: 20 } };
  const hand: Box = [350, 300, 100, 100];
  const next = stepGame(g, [open(hand)], 800, 600);
  assert.equal(next.score, 1);
  assert.ok(next.ball.vy < 0, 'moving up');
  assert.equal(next.ball.y, 300 - 20, 'sits on top of the hand');
});

test('hitting the left side of a hand sends the ball left', () => {
  const g = { ...newGame(800), ball: { x: 360, y: 280, vx: 0, vy: 5, r: 20 } };
  assert.ok(stepGame(g, [open([350, 300, 100, 100])], 800, 600).ball.vx < 0);
});

test('a rising ball passes through a hand', () => {
  const g = { ...newGame(800), ball: { x: 400, y: 320, vx: 0, vy: -8, r: 20 } };
  assert.equal(stepGame(g, [open([350, 300, 100, 100])], 800, 600).score, 0);
});

test('the ball bounces off the walls and the game ends at the bottom', () => {
  const wall = stepGame({ ...newGame(800), ball: { x: 795, y: 300, vx: 6, vy: 0, r: 20 } }, [], 800, 600);
  assert.ok(wall.ball.vx < 0 && wall.ball.x <= 780);
  const lost = stepGame({ ...newGame(800), ball: { x: 400, y: 615, vx: 0, vy: 10, r: 20 } }, [], 800, 600);
  assert.equal(lost.over, true);
  assert.equal(stepGame(lost, [], 800, 600), lost, 'nothing moves after game over');
});

test('reach grows to take in each hand centre, and keeps the same object when nothing changes', () => {
  const r1 = growReach(null, [[0, 0, 200, 200]], 800, 600);
  assert.deepEqual(r1, { minX: 0.125, maxX: 0.125, minY: 1 / 6, maxY: 1 / 6 });
  const r2 = growReach(r1, [[600, 400, 200, 200]], 800, 600);
  assert.deepEqual(r2, { minX: 0.125, maxX: 0.875, minY: 1 / 6, maxY: 5 / 6 });
  assert.equal(growReach(r2, [[300, 200, 200, 200]], 800, 600), r2);
});

test('a saved reach box is read back only if it is valid', () => {
  assert.deepEqual(parseReach('{"minX":0.1,"maxX":0.9,"minY":0.2,"maxY":0.8}'), { minX: 0.1, maxX: 0.9, minY: 0.2, maxY: 0.8 });
  for (const bad of [null, '', 'nope', '{}', '{"minX":"a","maxX":1,"minY":0,"maxY":1}', 'null']) assert.equal(parseReach(bad), null, String(bad));
});

test('hand signs have plain names, and unknown labels still show', () => {
  assert.equal(signFor('closed').name, 'Fist');
  assert.equal(signFor('open').emoji, '✋');
  assert.equal(signFor('wave').name, 'wave');
  assert.ok(!('face' in HAND_SIGNS), 'faces are not a hand sign');
});

const falling = (score: number) => ({ ...newGame(800), score, ball: { x: 400, y: 280, vx: 0, vy: 5, r: 20 } });
const HAND: Box = [350, 300, 100, 100];
/** How fast the ball goes up after the next hit, starting from `score`. */
const upAfterHit = (score: number) => -stepGame(falling(score), [open(HAND)], 800, 600).ball.vy;

test('the ball speeds up every 2 hits', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(speedLevel), [0, 0, 1, 1, 2, 2, 3]);
  assert.ok(upAfterHit(1) > upAfterHit(0), 'the 2nd hit goes up a level');
  assert.equal(upAfterHit(1), upAfterHit(2), 'the 2nd and 3rd hits share a level');
  assert.ok(upAfterHit(3) > upAfterHit(2), 'the 4th hit goes up again');
  assert.ok(upAfterHit(200) <= 22, 'speed has a limit');
});

test('a punch (fist) sends the ball faster and sets it on fire', () => {
  const normal = stepGame(falling(4), [open(HAND)], 800, 600);
  const punched = stepGame(falling(4), [fist(HAND)], 800, 600);
  assert.ok(-punched.ball.vy > -normal.ball.vy * 1.4, 'faster');
  assert.equal(normal.fire, 0);
  assert.equal(punched.fire, FIRE_FRAMES);
  assert.ok(punched.punchFlash > 0);
  assert.ok(-stepGame(falling(400), [fist(HAND)], 800, 600).ball.vy <= 30, 'punch speed has a limit');
});

test('the fire burns out, and goes out when the ball is lost', () => {
  let g = stepGame(falling(0), [fist(HAND)], 800, 600);
  g = stepGame(g, [], 800, 600);
  assert.equal(g.fire, FIRE_FRAMES - 1);
  const lost = stepGame({ ...g, ball: { x: 400, y: 615, vx: 0, vy: 10, r: 20 } }, [], 800, 600);
  assert.equal(lost.over, true);
  assert.equal(lost.fire, 0);
});
