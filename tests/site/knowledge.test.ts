// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LVTS_KNOWLEDGE } from '../../src/data/lvtsKnowledge.ts';

test('Loma knows the same starting repair price as the Services page', () => {
  const price = readFileSync('src/pages/ServicesPage.tsx', 'utf8').match(/Repairs from (FJD \$\d+)/)?.[1];
  assert.ok(price, 'the Services page shows a starting price');
  const repair = LVTS_KNOWLEDGE.find((e) => e.keywords.includes('laptop repair'));
  assert.ok(repair?.answer.includes(`Repairs start from ${price}.`));
});
