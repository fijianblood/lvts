// Run with: npm run test:site
// The AI learning pages: worked numbers in the deep-dive posts, the glossary,
// the quizzes and the learning path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ATTN_WORDS, MNIST_LAYERS, attention, backpropExample, countParameters, transformerRate } from '../../src/lib/deepDive.ts';
import { AI_GLOSSARY } from '../../src/data/aiGlossary.ts';
import { AI_QUIZZES } from '../../src/data/aiQuizzes.ts';
import { AI_PATH } from '../../src/data/aiPath.ts';
import { routeById } from '../../src/data/routes.ts';
import { START, lessonById, step, teach } from '../../src/lib/perceptron.ts';

const round = (v: number, d: number) => Number(v.toFixed(d));

test('the backprop example matches the owner\'s notes', () => {
  const r = backpropExample();
  assert.deepEqual(r.h.map((v) => round(v, 4)), [0.6457, 0.525]);
  assert.equal(round(r.o, 4), 0.5466);
  assert.equal(round(r.error, 5), 0.06244);
  assert.equal(round(r.dOut, 5), 0.08758);
  assert.deepEqual(r.dHidden.map((v) => round(v, 5)), [0.01403, -0.0131]);
  assert.equal(round(r.oAfter, 4), 0.5659);
  assert.equal(round(r.errorAfter, 5), 0.0558);
});

test('the attention table matches the owner\'s notes, with and without the mask', () => {
  const full = attention(false);
  assert.deepEqual(full.weights.map((row) => row.map((v) => round(v, 3))), [[0.401, 0.198, 0.401], [0.198, 0.401, 0.401], [0.248, 0.248, 0.503]]);
  assert.deepEqual(full.out.map((row) => row.map((v) => round(v, 3))), [[1.203, 1], [1, 1.203], [1.255, 1.255]]);
  const masked = attention(true);
  assert.deepEqual(masked.weights.map((row) => row.map((v) => round(v, 3))), [[1, 0, 0], [0.33, 0.67, 0], [0.248, 0.248, 0.503]]);
  for (const row of [...full.weights, ...masked.weights]) assert.ok(Math.abs(row.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(ATTN_WORDS.length, 3);
});

test('other numbers in the deep dives', () => {
  assert.deepEqual(countParameters(MNIST_LAYERS), { weights: 12960, biases: 42, total: 13002 });
  assert.equal(round(transformerRate(4000), 6), 0.000699);
  assert.ok(transformerRate(4000) > transformerRate(3000) && transformerRate(4000) > transformerRate(5000), 'peak at step 4,000');
});

test('part 1\'s claim: AND from zero dials is learned in 5 rounds after 10 nudges', () => {
  const { state } = teach({ w1: 0, w2: 0, bias: 0 }, lessonById('and'));
  assert.equal(state.round, 5);
  assert.equal(state.mistakes.reduce((a, b) => a + b, 0), 10);
  assert.equal(step({ w1: 0, w2: 0, bias: 0 }, lessonById('and'), START).checked, 0);
});

test('quizzes: every question has one right answer that exists', () => {
  for (const [page, qs] of Object.entries(AI_QUIZZES)) {
    assert.ok(routeById(page), `${page} is a page`);
    assert.ok(qs.length >= 3, page);
    for (const q of qs) {
      assert.ok(q.answer >= 0 && q.answer < q.options.length, q.q);
      assert.equal(new Set(q.options).size, q.options.length, `duplicate option in: ${q.q}`);
      assert.ok(q.why.length > 20, q.q);
    }
  }
});

test('the learning path: every step is a real page with a quiz', () => {
  for (const s of AI_PATH) {
    assert.ok(routeById(s.page), s.page);
    assert.ok(AI_QUIZZES[s.page], `${s.page} has a quiz`);
  }
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
}

test('every dotted glossary word on the pages has a meaning', () => {
  const used = new Set<string>();
  for (const f of files('src')) for (const m of readFileSync(f, 'utf8').matchAll(/<Term k="([^"]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 20, `only ${used.size} glossary words used`);
  for (const k of used) assert.ok(AI_GLOSSARY[k], `<Term k="${k}"> has no entry in src/data/aiGlossary.ts`);
  for (const [k, e] of Object.entries(AI_GLOSSARY)) assert.ok(e.word && e.meaning.length > 20, k);
});
