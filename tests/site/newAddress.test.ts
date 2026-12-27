// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newAddressFor } from '../../src/lib/newAddress.ts';

test('an old address maps to the same page on lomavata.com.fj', () => {
  assert.equal(newAddressFor('https://fijianblood.github.io/lvts/'), 'https://lomavata.com.fj/');
  assert.equal(newAddressFor('https://fijianblood.github.io/lvts'), 'https://lomavata.com.fj/');
  assert.equal(newAddressFor('https://fijianblood.github.io/lvts/chess/?game=ab#x'), 'https://lomavata.com.fj/chess/?game=ab#x');
});

test('other addresses are left alone', () => {
  for (const u of ['https://lomavata.com.fj/services/', 'https://lvts.lomavatatechfiji.workers.dev/', 'https://fijianblood.github.io/office365/', 'http://localhost:5173/lvts/']) {
    assert.equal(newAddressFor(u), null, u);
  }
});
