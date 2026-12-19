// The New Year countdown (newYear.ts): one less each new day in Fiji. Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, countdownText } from '../../src/game/house/newYear.ts';

// a moment in Fiji (UTC+12), as a Date
const fiji = (iso: string) => new Date(new Date(`${iso}Z`).getTime() - 12 * 3600e3);

test('new year: 13 days on 19 December 2026, one less each day, Happy New Year on 1 January', () => {
  assert.deepEqual(countdown(fiji('2026-12-19T22:46:00')), { year: 2027, days: 13 });
  assert.deepEqual(countdown(fiji('2026-12-20T00:00:30')), { year: 2027, days: 12 }, 'just after midnight in Fiji');
  assert.deepEqual(countdown(fiji('2026-12-01T09:00:00')), { year: 2027, days: 31 });
  assert.deepEqual(countdown(fiji('2026-12-31T23:59:00')), { year: 2027, days: 1 });
  assert.deepEqual(countdown(fiji('2027-01-01T00:00:10')), { year: 2027, days: 0 });
  assert.deepEqual(countdown(fiji('2027-01-06T20:00:00')), { year: 2027, days: 0 });
  assert.equal(countdown(fiji('2027-01-07T08:00:00')), null, 'put away with the Christmas lights');
  assert.equal(countdown(fiji('2027-06-15T08:00:00')), null);
  let last = 32;
  for (let d = 1; d <= 31; d++) { const c = countdown(fiji(`2026-12-${String(d).padStart(2, '0')}T12:00:00`))!; assert.equal(c.days, last - 1); last = c.days; }
});

test('new year: the words', () => {
  assert.equal(countdownText({ year: 2027, days: 13 }), '13 days to New Year 2027');
  assert.equal(countdownText({ year: 2027, days: 1 }), '1 day to New Year 2027');
  assert.equal(countdownText({ year: 2027, days: 0 }), 'Happy New Year 2027!');
});
