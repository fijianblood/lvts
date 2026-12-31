// A small network of neurons in layers, for the Neuron Lab's 2, 3 and 4 layer modes.
//
// Plain TypeScript with no React, so the page and the tests (tests/site/network.test.ts)
// share exactly the same maths. The one-neuron mode stays in perceptron.ts.
//
// How it differs from the single neuron:
//   - Each neuron is a dimmer, not a light switch. It gives a number between 0 and 1
//     (the "sigmoid" curve) instead of jumping from 0 to 1. Layers can only learn
//     together if every neuron changes smoothly.
//   - The network's answer is 1 (yes) when the last neuron's number is above 0.5.
//   - Learning is backpropagation: after each example, the error at the output is sent
//     backwards through the layers, and every weight and bias gets a small nudge in the
//     direction that makes the error smaller (gradient descent, step size 2).
//   - One round = one pass through the four examples, like the single neuron.
//   - It has learned a lesson when all four answers are right and sure: at least 0.6
//     for yes and at most 0.4 for no.
//
// The sizes were picked by testing 300 random starts each (see the tests):
//   2 layers: 4 neurons, then the output     -> learned XOR every time
//   3 layers: 4, 4, then the output          -> stuck about 1 time in 300
//   4 layers: 4, 4, 4, then the output       -> stuck about 3 times in 100, and slower

import { EXAMPLES, type Bit, type Lesson } from './perceptron.ts';

export type LayerCount = 2 | 3 | 4;

export const LAYER_COUNTS: readonly LayerCount[] = [2, 3, 4];

interface Shape {
  /** Neurons in each column: the 2 inputs first, the 1 output last. */
  sizes: number[];
  /** Random starting weights and biases are picked between −spread and +spread. */
  spread: number;
}

export const SHAPES: Record<LayerCount, Shape> = {
  2: { sizes: [2, 4, 1], spread: 1 },
  3: { sizes: [2, 4, 4, 1], spread: 2 },
  4: { sizes: [2, 4, 4, 4, 1], spread: 2 },
};

/** The step size for backpropagation. */
export const NET_RATE = 2;
/** Teaching stops after this many rounds if it hasn't learned. */
export const NET_MAX_ROUNDS = 3000;
/** How far from 0.5 an answer must be to count as sure. */
export const SURE = 0.1;

export interface Net {
  sizes: number[];
  /** w[l][j][i]: the weight from neuron i in column l to neuron j in column l + 1. */
  w: number[][][];
  /** b[l][j]: the bias of neuron j in column l + 1. */
  b: number[][];
}

export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/** A network with random weights and biases. */
export function randomNet(layers: LayerCount, rand: () => number = Math.random): Net {
  const { sizes, spread } = SHAPES[layers];
  const pick = () => (rand() * 2 - 1) * spread;
  const w: number[][][] = [];
  const b: number[][] = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    w.push(Array.from({ length: sizes[l + 1] }, () => Array.from({ length: sizes[l] }, pick)));
    b.push(Array.from({ length: sizes[l + 1] }, pick));
  }
  return { sizes: [...sizes], w, b };
}

/** How many numbers training has to set. */
export function countNumbers(sizes: number[]): { weights: number; biases: number; total: number } {
  let weights = 0;
  let biases = 0;
  for (let l = 0; l < sizes.length - 1; l++) {
    weights += sizes[l] * sizes[l + 1];
    biases += sizes[l + 1];
  }
  return { weights, biases, total: weights + biases };
}

/** Every neuron's number for one example: column 0 is the inputs, the last column is the output. */
export function forward(net: Net, x1: Bit, x2: Bit): number[][] {
  const a: number[][] = [[x1, x2]];
  for (let l = 0; l < net.w.length; l++) {
    const prev = a[l];
    a.push(net.w[l].map((row, j) => sigmoid(row.reduce((s, wi, i) => s + wi * prev[i], net.b[l][j]))));
  }
  return a;
}

/** The output neuron's number (between 0 and 1). */
export function output(net: Net, x1: Bit, x2: Bit): number {
  const a = forward(net, x1, x2);
  return a[a.length - 1][0];
}

export function netGuess(net: Net, x1: Bit, x2: Bit): Bit {
  return output(net, x1, x2) > 0.5 ? 1 : 0;
}

/** Right and sure: at least 0.6 when the answer is yes, at most 0.4 when it is no. */
export function isSure(out: number, answer: Bit): boolean {
  return answer ? out >= 0.5 + SURE : out <= 0.5 - SURE;
}

export function netKnows(net: Net, lesson: Lesson): boolean {
  return EXAMPLES.every(([a, b]) => isSure(output(net, a, b), lesson.answer(a, b)));
}

/** How wrong it is overall: the average of (answer − output)² over the four examples. 0 is perfect. */
export function netError(net: Net, lesson: Lesson): number {
  return EXAMPLES.reduce((s, [a, b]) => s + (lesson.answer(a, b) - output(net, a, b)) ** 2, 0) / EXAMPLES.length;
}

const copy = (net: Net): Net => ({ sizes: net.sizes, w: net.w.map((m) => m.map((r) => [...r])), b: net.b.map((r) => [...r]) });

/**
 * Backpropagation for one example: work out how much each weight and bias added to the
 * error, from the output backwards, then nudge each one against it. Returns a new network.
 */
export function trainOne(net: Net, x1: Bit, x2: Bit, answer: Bit, rate = NET_RATE): Net {
  const a = forward(net, x1, x2);
  const next = copy(net);
  const last = net.w.length;
  const out = a[last][0];
  // delta[j]: how much the error changes when neuron j's total changes.
  let delta = [(out - answer) * out * (1 - out)];
  for (let l = last - 1; l >= 0; l--) {
    const prev = a[l];
    // Pass the blame back to the column before, using the weights from before this step.
    const before = l > 0 ? prev.map((p, i) => net.w[l].reduce((s, row, j) => s + row[i] * delta[j], 0) * p * (1 - p)) : [];
    for (let j = 0; j < net.w[l].length; j++) {
      for (let i = 0; i < prev.length; i++) next.w[l][j][i] -= rate * delta[j] * prev[i];
      next.b[l][j] -= rate * delta[j];
    }
    delta = before;
  }
  return next;
}

/** One round: train on the four examples in order. */
export function trainRound(net: Net, lesson: Lesson): Net {
  let n = net;
  for (const [a, b] of EXAMPLES) n = trainOne(n, a, b, lesson.answer(a, b));
  return n;
}

export type NetStatus = 'ready' | 'teaching' | 'learned' | 'stuck';

export interface NetTeachState {
  /** Rounds done so far. */
  round: number;
  status: NetStatus;
  /** The error after each round, for the "error falling" chart. */
  errors: number[];
}

export const NET_START: NetTeachState = { round: 0, status: 'ready', errors: [] };

/**
 * Teaches up to `rounds` rounds, stopping as soon as it knows the lesson or reaches
 * NET_MAX_ROUNDS. A network that already knows the lesson before the first round is
 * marked learned in 0 rounds.
 */
export function netSteps(net: Net, lesson: Lesson, s: NetTeachState, rounds = 1): { net: Net; state: NetTeachState } {
  if (s.status === 'learned' || s.status === 'stuck') return { net, state: s };
  if (s.round === 0 && netKnows(net, lesson)) return { net, state: { ...s, status: 'learned' } };
  let n = net;
  let round = s.round;
  const errors = [...s.errors];
  for (let k = 0; k < rounds; k++) {
    n = trainRound(n, lesson);
    round += 1;
    errors.push(netError(n, lesson));
    if (netKnows(n, lesson)) return { net: n, state: { round, status: 'learned', errors } };
    if (round >= NET_MAX_ROUNDS) return { net: n, state: { round, status: 'stuck', errors } };
  }
  return { net: n, state: { round, status: 'teaching', errors } };
}

/** Teaches until it learns or gives up. Used by the tests. */
export function netTeach(net: Net, lesson: Lesson): { net: Net; state: NetTeachState } {
  return netSteps(net, lesson, NET_START, NET_MAX_ROUNDS);
}

/** A random network that doesn't already know the lesson (so there is something to watch). */
export function freshNet(layers: LayerCount, lesson: Lesson, rand: () => number = Math.random): Net {
  let n = randomNet(layers, rand);
  for (let i = 0; i < 30 && netKnows(n, lesson); i++) n = randomNet(layers, rand);
  return n;
}
