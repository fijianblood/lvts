import { test } from 'node:test';
import assert from 'node:assert/strict';
import { softBox } from '../../src/game/house/softBox.ts';

test('soft box: the right size, closed, and every triangle faces out', () => {
  const g = softBox(2, 1, 0.5, 0.05), p = g.getAttribute('position'), n = g.getAttribute('normal');
  assert.equal(p.count, 44 * 3);
  g.computeBoundingBox();
  assert.deepEqual([...g.boundingBox!.max.toArray(), ...g.boundingBox!.min.toArray()].map((v) => +v.toFixed(5)), [1, 0.5, 0.25, -1, -0.5, -0.25]);
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(4)).join();
  const edges = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((k) => [p.getX(k), p.getY(k), p.getZ(k)]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (let k = i; k < i + 3; k++) assert.ok(f[0] * n.getX(k) + f[1] * n.getY(k) + f[2] * n.getZ(k) > 0, 'lit from the outside');
    for (const [x, y] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]]) edges.set(`${key(x)}>${key(y)}`, (edges.get(`${key(x)}>${key(y)}`) ?? 0) + 1);
  }
  for (const [e, k] of edges) { assert.equal(k, 1); assert.ok(edges.has(e.split('>').reverse().join('>')), 'no holes'); }
  assert.ok(volume > 0.97 && volume < 1);
});
