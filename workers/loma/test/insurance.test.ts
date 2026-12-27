// Run with: npm test (in workers/loma)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figures, INSURANCE_PROMPT, splitSources, unknownFigures } from '../src/insurance.ts';
import { BROCHURES } from '../src/brochures.ts';
import { INSURANCE_FACTS } from '../src/insuranceFacts.ts';

const facts = (id: string) => INSURANCE_FACTS.split('<product id="').find((p) => p.startsWith(`${id}"`)) ?? '';

test('every brochure has facts, says what it leaves out, and links to BSP Life', () => {
  assert.equal(BROCHURES.length, 10);
  for (const b of BROCHURES) {
    assert.ok(facts(b.id).length > 800, b.id);
    assert.ok(!facts(b.id).includes('undefined'), b.id);
    assert.match(facts(b.id), /NOT STATED: .*premium/, b.id);
    assert.ok(b.url.startsWith('https://www.bsplife.com.fj/wp-content/uploads/2026/'), b.id);
  }
  assert.ok(INSURANCE_PROMPT.includes(INSURANCE_FACTS));
});

test('figures that are easy to mix up stay with the right product', () => {
  assert.match(facts('premier-care'), /cash allowance of \$50 a day up to \$1,000/); // the web page still says $20
  assert.match(facts('premier-care'), /Private Medical Facility: \$120,000/);
  assert.match(facts('premier-care'), /Local Public Hospital: \$10,000/);
  assert.match(facts('value-health-care'), /Private Medical Facility: \$20,000/);
  assert.match(facts('value-health-care'), /\$1,500 per death/);
  assert.match(facts('value-health-care'), /one-off 90 days/);
  assert.match(facts('bula-saver-flexi'), /3 consecutive years/);
  assert.match(facts('bula-prime'), /two consecutive years/);
  // Hidden in the PDFs but not on the printed page, or out of date on the web page.
  assert.doesNotMatch(INSURANCE_FACTS, /1,083\.48|2,388\.35|584\.29|610\.85/);
  assert.match(facts('value-health-care'), /29-33: \$397\.46 single, \$1,601\.60 family/);
  for (const b of BROCHURES.filter((x) => x.kind === 'Health')) assert.match(facts(b.id), /weekly, fortnightly, monthly/, b.id);
});

test('a made-up figure is caught, however it is written', () => {
  assert.deepEqual(unknownFigures('It costs $45 a month.', 'How much is it?'), ['$45']);
  assert.deepEqual(unknownFigures('You get 35% back.', ''), ['35%']);
  assert.deepEqual(unknownFigures('Up to $1000 per stay, $3m cap, 20 per cent a year, $573.30.', ''), []);
  assert.deepEqual(unknownFigures('For $75,000 you would get $7,500.', 'If I am covered for $75,000?'), ['$7500']);
  assert.deepEqual([...figures('$2 million and $2,000,000')], ['$2000000']);
});

test('only real brochures count as sources, and the line is taken off', () => {
  const r = splitSources('Hello.\n\n[[SOURCES: bula-prime, made-up, premier-care]]');
  assert.equal(r.text, 'Hello.');
  assert.deepEqual(r.sources.map((s) => s.id), ['bula-prime', 'premier-care']);
  assert.deepEqual(splitSources('Bula!').sources, []);
});
