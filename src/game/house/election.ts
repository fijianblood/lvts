// Election season in Noqublox (the owner, Dec 2026): the countdown to Fiji's General Election and National Referendum on
// Wednesday 3 February 2027, on the top bar, the polling place, the houses along McFarlane Road and (once New Year is
// over) the family's front gate. One less each new day in Fiji. Neutral on purpose: a date, never a party or a side.
import { fijiDay } from '../../../workers/neighbourhood/src/riddles.ts';
import { ELECTION_DAY, VOTE_OVER } from '../../../workers/neighbourhood/src/vote.ts';
export * from '../../../workers/neighbourhood/src/vote.ts';

const DAY = 86_400_000;
/** Days to Election Day on a date (Fiji's date): 0 on the day, null once it's over. */
export function electionDays(now: Date): number | null {
  const d = Math.round((Date.parse(`${ELECTION_DAY}T00:00:00Z`) - Date.parse(`${fijiDay(now)}T00:00:00Z`)) / DAY);
  return d >= 0 ? d : null;
}
/** "38 days to Election Day", "1 day to Election Day", "Election Day is today!". */
export const electionText = (days: number) => (days === 0 ? 'Election Day is today!' : `${days} day${days === 1 ? '' : 's'} to Election Day`);
/** Can you use the polling place? (To vote, then to see the results, until a week after the election.) */
export const votingSeason = (now: Date) => now.getTime() < VOTE_OVER;

/** The real one: only the Fijian Elections Office runs it. The dates are from its postal voting leaflet and website. */
export const REAL_ELECTION = {
  office: 'Fijian Elections Office', site: 'https://www.feo.org.fj', postal: 'https://services.feo.org.fj/postal',
  /** Postal vote applications close at 5:00 pm in Fiji on 13 January 2027. */
  postalCloses: Date.UTC(2027, 0, 13, 5),
} as const;
