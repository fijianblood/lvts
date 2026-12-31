// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, lessonById } from '../../src/lib/perceptron.ts';
import {
  LAYER_COUNTS, NET_MAX_ROUNDS, NET_RATE, NET_START, SHAPES, countNumbers, forward, freshNet, netError, netGuess, netKnows,
  netSteps, netTeach, output, randomNet, trainOne, type LayerCount, type Net,
} from '../../src/lib/network.ts';

const XOR = lessonById('xor');

/** The same repeatable random numbers every run. */
function seeded(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** The classic hand-made XOR network (OR and NAND, then AND), with big weights so the dimmers act like switches. */
const HAND_XOR: Net = {
  sizes: [2, 2, 1],
  w: [[[20, 20], [-20, -20]], [[20, 20]]],
  b: [[-10, 30], [-30]],
};

test('the layer modes have the planned sizes and number counts', () => {
  assert.deepEqual(SHAPES[2].sizes, [2, 4, 1]);
  assert.deepEqual(SHAPES[3].sizes, [2, 4, 4, 1]);
  assert.deepEqual(SHAPES[4].sizes, [2, 4, 4, 4, 1]);
  assert.deepEqual(countNumbers(SHAPES[2].sizes), { weights: 12, biases: 5, total: 17 });
  assert.deepEqual(countNumbers(SHAPES[3].sizes), { weights: 28, biases: 9, total: 37 });
  assert.deepEqual(countNumbers(SHAPES[4].sizes), { weights: 44, biases: 13, total: 57 });
  assert.deepEqual(countNumbers([2, 1]), { weights: 2, biases: 1, total: 3 }, 'one neuron: 2 weights and a bias');
});

test('the hand-made OR + NAND + AND network does XOR', () => {
  assert.deepEqual(EXAMPLES.map(([a, b]) => netGuess(HAND_XOR, a, b)), [0, 1, 1, 0]);
  assert.ok(netKnows(HAND_XOR, XOR));
  assert.ok(netError(HAND_XOR, XOR) < 0.001);
  const a = forward(HAND_XOR, 1, 1);
  assert.equal(a.length, 3, 'inputs, hidden layer, output');
  assert.ok(a[1][0] > 0.99 && a[1][1] < 0.01, 'for 1, 1: OR is on, NAND is off');
});

test('backpropagation matches the slope measured by hand (gradient check)', () => {
  const net = randomNet(3, seeded(7));
  const [x1, x2, answer] = [1, 0, 1] as const;
  const loss = (n: Net) => 0.5 * (answer - output(n, x1, x2)) ** 2;
  const next = trainOne(net, x1, x2, answer);
  const h = 1e-6;
  for (let l = 0; l < net.w.length; l++) {
    for (let j = 0; j < net.w[l].length; j++) {
      for (let i = 0; i < net.w[l][j].length; i++) {
        const up = structuredClone(net); up.w[l][j][i] += h;
        const down = structuredClone(net); down.w[l][j][i] -= h;
        const measured = (loss(up) - loss(down)) / (2 * h);
        const used = (net.w[l][j][i] - next.w[l][j][i]) / NET_RATE;
        assert.ok(Math.abs(measured - used) < 1e-7, `weight ${l},${j},${i}: ${measured} vs ${used}`);
      }
      const up = structuredClone(net); up.b[l][j] += h;
      const down = structuredClone(net); down.b[l][j] -= h;
      const measured = (loss(up) - loss(down)) / (2 * h);
      const used = (net.b[l][j] - next.b[l][j]) / NET_RATE;
      assert.ok(Math.abs(measured - used) < 1e-7, `bias ${l},${j}: ${measured} vs ${used}`);
    }
  }
});

test('a training step leaves the old network untouched', () => {
  const net = randomNet(2, seeded(3));
  const before = structuredClone(net);
  trainOne(net, 1, 1, 0);
  assert.deepEqual(net, before);
});

test('layers learn XOR, which one neuron never can', () => {
  // From 100 random starts per mode. A few deep ones get stuck, as real networks sometimes do.
  const minimum: Record<LayerCount, number> = { 2: 100, 3: 98, 4: 92 };
  for (const layers of LAYER_COUNTS) {
    let learned = 0;
    let slowest = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { net, state } = netTeach(randomNet(layers, seeded(seed)), XOR);
      if (state.status === 'learned') {
        learned++;
        slowest = Math.max(slowest, state.round);
        assert.ok(netKnows(net, XOR));
        assert.deepEqual(EXAMPLES.map(([a, b]) => netGuess(net, a, b)), [0, 1, 1, 0]);
      } else {
        assert.equal(state.status, 'stuck');
        assert.equal(state.round, NET_MAX_ROUNDS);
      }
    }
    assert.ok(learned >= minimum[layers], `${layers} layers learned XOR ${learned} times out of 100`);
    assert.ok(slowest < NET_MAX_ROUNDS);
  }
});

test('layers learn AND, OR and NOT every time', () => {
  for (const layers of LAYER_COUNTS) {
    for (const id of ['and', 'or', 'not'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const { state } = netTeach(randomNet(layers, seeded(seed)), lessonById(id));
        assert.equal(state.status, 'learned', `${layers} layers, ${id}, seed ${seed}`);
      }
    }
  }
});

test('the error falls while it learns', () => {
  const { state } = netTeach(randomNet(2, seeded(11)), XOR);
  assert.equal(state.status, 'learned');
  assert.equal(state.errors.length, state.round);
  assert.ok(state.errors[state.errors.length - 1] < state.errors[0] / 2, `${state.errors[0]} → ${state.errors[state.errors.length - 1]}`);
});

test('a network that already knows the lesson is learned in 0 rounds', () => {
  const r = netSteps(HAND_XOR, XOR, NET_START, 5);
  assert.equal(r.state.status, 'learned');
  assert.equal(r.state.round, 0);
  assert.equal(r.net, HAND_XOR);
});

test('a network with every number at 0 can never learn XOR, and stops at the limit', () => {
  // Every middle neuron starts the same, gets the same nudges and stays the same, so the
  // layer acts like one neuron. That's why networks always start from random numbers.
  const zero: Net = { sizes: [2, 4, 1], w: [[[0, 0], [0, 0], [0, 0], [0, 0]], [[0, 0, 0, 0]]], b: [[0, 0, 0, 0], [0]] };
  const { state } = netTeach(zero, XOR);
  assert.equal(state.status, 'stuck');
  assert.equal(state.round, NET_MAX_ROUNDS);
});

test('teaching in steps gives the same result as teaching all at once', () => {
  const start = randomNet(3, seeded(5));
  const all = netTeach(start, XOR);
  let net = start;
  let state = NET_START;
  while (state.status !== 'learned' && state.status !== 'stuck') ({ net, state } = netSteps(net, XOR, state, 7));
  assert.equal(state.round, all.state.round);
  assert.deepEqual(net, all.net);
});

test('fresh networks start without already knowing the lesson', () => {
  for (const layers of LAYER_COUNTS) {
    for (let seed = 1; seed <= 20; seed++) assert.ok(!netKnows(freshNet(layers, XOR, seeded(seed)), XOR));
  }
});
