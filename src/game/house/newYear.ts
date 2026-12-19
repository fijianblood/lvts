// The New Year countdown (the owner, Dec 2026): the days left to 1 January, one less each new day in Fiji,
// shown in the top bar and on a sign over the family's front gate. Through December it counts down; from
// New Year's Day to 6 January (when the Christmas lights come down too) it says Happy New Year. Christmas
// stays as it is (christmas.ts). Pure, so it can be tested.
import { fijiDay } from '../../../workers/neighbourhood/src/riddles.ts';

export interface Countdown { year: number; days: number }

/** The countdown on a date (Fiji's date), or null outside December and the first week of January. */
export function countdown(now: Date): Countdown | null {
  const [y, m, d] = fijiDay(now).split('-').map(Number);
  if (m === 12) return { year: y + 1, days: Math.round((Date.UTC(y + 1, 0, 1) - Date.UTC(y, 11, d)) / 86_400_000) };
  if (m === 1 && d <= 6) return { year: y, days: 0 };
  return null;
}

/** "13 days to New Year 2027", "1 day to New Year 2027", "Happy New Year 2027!". */
export function countdownText(c: Countdown): string {
  return c.days === 0 ? `Happy New Year ${c.year}!` : `${c.days} day${c.days === 1 ? '' : 's'} to New Year ${c.year}`;
}
