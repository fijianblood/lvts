// Run with: npm test (in workers/loma)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type UsageStore, addWeb, addressKey, fijiDay, take, webLeft, whenCounterFails } from '../src/limits.ts';

function memStore(): UsageStore & { days: () => string[] } {
  const m = new Map<string, number>();
  return {
    add(day, key, n) { const k = `${day}|${key}`; const v = (m.get(k) ?? 0) + n; m.set(k, v); return v; },
    get: (day, key) => m.get(`${day}|${key}`) ?? 0,
    dropBefore(day) { for (const k of m.keys()) if (k.split('|')[0] < day) m.delete(k); },
    days: () => [...new Set([...m.keys()].map((k) => k.split('|')[0]))],
  };
}
const noon = new Date('2026-12-24T00:00:00Z'); // noon in Fiji

test('a shared address gets 300 chats, then stops', () => {
  const s = memStore();
  for (let i = 0; i < 300; i++) assert.equal(take(s, noon, 'a'), true);
  assert.equal(take(s, noon, 'a'), false);
  assert.equal(take(s, noon, 'b'), true);
});

test('web questions have their own limit of 30, and only questions that used the web count', () => {
  const s = memStore();
  for (let i = 0; i < 30; i++) { assert.equal(webLeft(s, noon, 'a'), true); addWeb(s, noon, 'a', 0); }
  assert.equal(webLeft(s, noon, 'a'), false);
  assert.equal(webLeft(s, noon, 'b'), true);
  assert.equal(take(s, noon, 'a'), true);
});

test('the site stops searching at 200 a day', () => {
  const s = memStore();
  addWeb(s, noon, 'a', 199);
  assert.equal(webLeft(s, noon, 'b'), true);
  addWeb(s, noon, 'b', 1);
  assert.equal(webLeft(s, noon, 'c'), false);
});

test('the day changes at midnight in Fiji, limits start again and old counts go', () => {
  assert.equal(fijiDay(new Date('2026-12-24T11:59:59Z')), '2026-12-24');
  assert.equal(fijiDay(new Date('2026-12-24T12:00:00Z')), '2026-12-25');
  const s = memStore();
  for (let i = 0; i < 301; i++) take(s, noon, 'a');
  assert.equal(take(s, new Date('2026-12-24T12:00:00Z'), 'a'), true);
  assert.deepEqual(s.days(), ['2026-12-25']);
});

test('IPv6 addresses count by network', () => {
  assert.equal(addressKey('2001:db8:1:2:aaaa::1'), addressKey('2001:db8:1:2:bbbb::9'));
  assert.notEqual(addressKey('2001:db8:1:2::1'), addressKey('2001:db8:1:3::1'));
  assert.equal(addressKey('2001:db8::1'), addressKey('2001:0DB8:0:0:ffff::2'));
  assert.equal(addressKey('203.0.113.7'), '203.0.113.7');
});

test('a broken counter keeps chat open and web closed', () => {
  assert.deepEqual(whenCounterFails, { chat: true, web: false });
});
