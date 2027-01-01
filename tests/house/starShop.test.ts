import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAR_ITEMS, shopItems, wallet, buy, toggleWear, type Wardrobe } from '../../src/game/house/starShop.ts';
import { SHOPS } from '../../src/game/house/shops.ts';

const empty: Wardrobe = { spent: 0, owned: [], worn: [] };

test('star shops: Jack\'s sells things to wear, R.C. Manubhai sells car parts, both real shops on the street', () => {
  assert.ok(shopItems('jacks').length >= 4 && shopItems('jacks').every((i) => i.for === 'me'));
  assert.ok(shopItems('manubhai').length >= 4 && shopItems('manubhai').every((i) => i.for === 'car'));
  for (const i of STAR_ITEMS) assert.ok(i.shop === 'drones' || SHOPS.some((s) => s.id === i.shop), i.shop);
  assert.equal(new Set(STAR_ITEMS.map((i) => i.id)).size, STAR_ITEMS.length);
});

test('star shops: buying spends unspent stars only, once, and puts it on; wearing toggles', () => {
  assert.equal(buy(empty, 'sunhat', 4), null, 'short of stars');
  const w = buy(empty, 'sunhat', 7)!;
  assert.deepEqual(w, { spent: 5, owned: ['sunhat'], worn: ['sunhat'] });
  assert.equal(wallet(7, w), 2);
  assert.equal(buy(w, 'sunhat', 100), null, 'already yours');
  assert.equal(buy(w, 'shades', 7), null, 'only 2 left to spend');
  assert.equal(buy(w, 'nope', 100), null);
  const off = toggleWear(w, 'sunhat');
  assert.deepEqual(off.worn, []);
  assert.deepEqual(toggleWear(off, 'sunhat').worn, ['sunhat']);
  assert.equal(toggleWear(w, 'shades'), w, 'not yours to wear');
});
