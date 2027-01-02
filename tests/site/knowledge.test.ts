// Run with: npm run test:site
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LVTS_KNOWLEDGE } from '../../src/data/lvtsKnowledge.ts';
import { COVERED_BY_FILE, KNOWLEDGE_LIMIT, buildKnowledge } from '../../src/data/lomaBrain.ts';
import { LIMITS } from '../../workers/loma/src/validate.ts';
import { ROUTES } from '../../src/data/routes.ts';

const FILE = readFileSync('src/data/loma-knowledge.md', 'utf8');

test('Loma knows the same starting repair price as the Services page', () => {
  const price = readFileSync('src/pages/ServicesPage.tsx', 'utf8').match(/Repairs from (FJD \$\d+)/)?.[1];
  assert.ok(price, 'the Services page shows a starting price');
  const repair = LVTS_KNOWLEDGE.find((e) => e.keywords.includes('laptop repair'));
  assert.ok(repair?.answer.includes(`Repairs start from ${price}.`));
});

test('everything Loma should know reaches her: nothing is cut off by the chat server', () => {
  const sent = buildKnowledge(FILE, LVTS_KNOWLEDGE);
  assert.equal(KNOWLEDGE_LIMIT, LIMITS.maxKnowledgeChars);
  assert.ok(sent.length <= KNOWLEDGE_LIMIT, `${sent.length} characters is over the limit of ${KNOWLEDGE_LIMIT}`);
  assert.ok(sent.startsWith(FILE.trim()));
  for (const e of LVTS_KNOWLEDGE) if (!COVERED_BY_FILE.includes(e.id)) assert.ok(sent.includes(e.answer), `${e.id} is missing`);
  for (const id of COVERED_BY_FILE) assert.ok(LVTS_KNOWLEDGE.some((e) => e.id === id), `${id} is no longer an answer`);
});

test('the knowledge file matches the site: repair price, and every page it links to exists', () => {
  const price = readFileSync('src/pages/ServicesPage.tsx', 'utf8').match(/Repairs from FJD (\$\d+)/)?.[1];
  assert.ok(price && FILE.includes(`**From ${price}**`));
  const slugs = new Set(ROUTES.map((r) => r.slug));
  for (const [, path] of FILE.matchAll(/https:\/\/lomavata\.com\.fj\/([^)\s]*)/g)) assert.ok(slugs.has(path.replace(/\/$/, '')), `no page at /${path}`);
});
