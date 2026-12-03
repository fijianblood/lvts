// The worked numbers for the two "deep dive" blog posts (Perceptron to backprop,
// How transformers work). Plain TypeScript, so the pages show numbers computed
// here and tests/site/learn.test.ts checks them against the owner's notes.

export const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

/**
 * One backpropagation update on a 2-2-1 network of sigmoid units.
 * Input (1, 0), target 0.9, learning rate 0.5. Biases learn too (they are
 * weights on an input that is always 1). Because Input 2 is 0, its weights
 * add nothing and don't change, so each hidden unit's starting total is just
 * "weight from Input 1 + bias".
 */
export const BACKPROP_START = {
  input: [1, 0] as const,
  target: 0.9,
  rate: 0.5,
  /** Weight from Input 1 plus the bias, for hidden units h1 and h2. */
  hiddenTotals: [0.6, 0.1] as const,
  /** Weights from h1 and h2 into the output, and the output's bias. */
  outWeights: [0.7, -0.6] as const,
  outBias: 0.05,
};

export function backpropExample() {
  const s = BACKPROP_START;
  const h = s.hiddenTotals.map(sigmoid);
  const o = sigmoid(s.outWeights[0] * h[0] + s.outWeights[1] * h[1] + s.outBias);
  const error = 0.5 * (s.target - o) ** 2;
  const dOut = (s.target - o) * o * (1 - o);
  const dHidden = h.map((hv, i) => hv * (1 - hv) * dOut * s.outWeights[i]);
  // Updates: change = rate × blame at the receiving end × signal from the sending end.
  // Each hidden unit gets two nudges of the same size: its weight from Input 1 (signal 1) and its bias (signal 1).
  const hiddenAfter = s.hiddenTotals.map((t, i) => t + 2 * s.rate * dHidden[i]);
  const outWeightsAfter = s.outWeights.map((w, i) => w + s.rate * dOut * h[i]);
  const outBiasAfter = s.outBias + s.rate * dOut;
  const hAfter = hiddenAfter.map(sigmoid);
  const oAfter = sigmoid(outWeightsAfter[0] * hAfter[0] + outWeightsAfter[1] * hAfter[1] + outBiasAfter);
  return { h, o, error, dOut, dHidden, oAfter, errorAfter: 0.5 * (s.target - oAfter) ** 2 };
}

/** The tiny "Joe fixes laptops" example: 2 numbers per word (d_k = 2). */
export const ATTN_WORDS = ['Joe', 'fixes', 'laptops'] as const;
/** Each word's query and key (the same here, to keep it small). */
export const ATTN_QK: number[][] = [[1, 0], [0, 1], [1, 1]];
/** What each word hands over when it is picked. */
export const ATTN_V: number[][] = [[1, 0], [0, 1], [2, 2]];

/**
 * softmax(Q·Kᵀ / √d_k) · V. With the mask on, each word only looks at itself
 * and the words before it (how GPT- and Claude-style models write).
 * Returns the attention weights (rows add to 1; 0 where masked) and the new vectors.
 */
export function attention(mask: boolean): { weights: number[][]; out: number[][] } {
  const d = ATTN_QK[0].length;
  const weights = ATTN_QK.map((q, i) => {
    const scores = ATTN_QK.map((k, j) => (mask && j > i ? -Infinity : (q[0] * k[0] + q[1] * k[1]) / Math.sqrt(d)));
    const e = scores.map((s) => (s === -Infinity ? 0 : Math.exp(s)));
    const sum = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / sum);
  });
  const out = weights.map((row) => [0, 1].map((c) => row.reduce((acc, w, j) => acc + w * ATTN_V[j][c], 0)));
  return { weights, out };
}

/** The Transformer paper's learning-rate schedule (d_model 512, 4,000 warm-up steps). */
export function transformerRate(step: number, dModel = 512, warmup = 4000): number {
  return dModel ** -0.5 * Math.min(step ** -0.5, step * warmup ** -1.5);
}

/** The small digit-reading network from 3Blue1Brown's videos: 784 → 16 → 16 → 10. */
export const MNIST_LAYERS = [784, 16, 16, 10] as const;
export function countParameters(layers: readonly number[]): { weights: number; biases: number; total: number } {
  let weights = 0;
  let biases = 0;
  for (let i = 1; i < layers.length; i++) {
    weights += layers[i - 1] * layers[i];
    biases += layers[i];
  }
  return { weights, biases, total: weights + biases };
}

/** Model sizes for the log-scale chart (number of weights and biases). */
export const MODEL_SIZES: { name: string; value: number; label: string }[] = [
  { name: 'Small digit network', value: 13002, label: '13,002' },
  { name: 'AlexNet (2012)', value: 60e6, label: '60 million' },
  { name: 'Transformer base (2017)', value: 65e6, label: '65 million' },
  { name: 'Transformer big (2017)', value: 213e6, label: '213 million' },
  { name: 'GPT-2 (2019)', value: 1.5e9, label: '1.5 billion' },
  { name: 'Llama 3.1 8B (runs on a laptop)', value: 8e9, label: '8 billion' },
  { name: 'GPT-3 (2020)', value: 175e9, label: '175 billion' },
];

/** Rounds to a fixed number of decimals and uses a real minus sign. */
export function num(v: number, digits: number): string {
  const s = Math.abs(v).toFixed(digits);
  return v < 0 && Number(s) !== 0 ? `−${s}` : s;
}
