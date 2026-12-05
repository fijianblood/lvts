// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HAND_SIGNS, growReach, newGame, parseReach, signFor, stepGame, type Box } from '../../src/lib/handGame.ts';

test('a new game drops the ball from the middle of the top', () => {
  const g = newGame(800);
  assert.equal(g.ball.x, 400);
  assert.equal(g.score, 0);
  assert.equal(g.over, false);
});

test('a falling ball that lands on a hand bounces up and scores', () => {
  const g = { ...newGame(800), ball: { x: 400, y: 280, vx: 0, vy: 5, r: 20 } };
  const hand: Box = [350, 300, 100, 100];
  const next = stepGame(g, [hand], 800, 600);
  assert.equal(next.score, 1);
  assert.ok(next.ball.vy < 0, 'moving up');
  assert.equal(next.ball.y, 300 - 20, 'sits on top of the hand');
});

test('hitting the left side of a hand sends the ball left', () => {
  const g = { ...newGame(800), ball: { x: 360, y: 280, vx: 0, vy: 5, r: 20 } };
  assert.ok(stepGame(g, [[350, 300, 100, 100]], 800, 600).ball.vx < 0);
});

test('a rising ball passes through a hand', () => {
  const g = { ...newGame(800), ball: { x: 400, y: 320, vx: 0, vy: -8, r: 20 } };
  assert.equal(stepGame(g, [[350, 300, 100, 100]], 800, 600).score, 0);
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
