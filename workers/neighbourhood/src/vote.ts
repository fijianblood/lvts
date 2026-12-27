// The Noqublox Vote (the owner, Dec 2026): election season in Fiji, so every player can vote in the game too, on two
// ballots about Noqublox itself. It is a game, not the election and not an opinion poll: no parties, no candidates and
// nothing about the real referendum (Fiji's Electoral Act has rules for polls about elections). It works like the real
// thing, so children see how voting goes: one ballot box each, a secret ballot, and nothing counted out loud until the
// polls close. Shared by the server (which keeps the count) and the game.

/** Fiji's General Election and National Referendum: Wednesday 3 February 2027 (the Fijian Elections Office, feo.org.fj). */
export const ELECTION_DAY = '2027-02-03';
/** The Noqublox polls close at 6 pm in Fiji (UTC+12) on Election Day… */
export const POLLS_CLOSE = Date.UTC(2027, 1, 3, 6);
/** …the results stay up for a week after, and then the vote is over. */
export const VOTE_OVER = Date.UTC(2027, 1, 10, 12);

export interface Ballot { id: string; title: string; question: string; options: readonly { emoji: string; label: string }[] }
// Don't reorder or add choices once voting has started: the count is kept by place in these lists.
export const BALLOTS: readonly Ballot[] = [
  {
    id: 'next', title: 'Ballot 1', question: 'What should LvTS build next in Noqublox?',
    options: [
      { emoji: '🏉', label: 'Rugby and soccer you can play' },
      { emoji: '🥭', label: 'Fruit trees you can pick' },
      { emoji: '🚲', label: 'Bikes and boats' },
      { emoji: '🚁', label: 'Drones you can fly' },
    ],
  },
  {
    id: 'pool', title: 'Ballot 2', question: 'Should Raiwai get a bigger swimming pool in the game?',
    options: [{ emoji: '👍', label: 'Yes' }, { emoji: '👎', label: 'No' }],
  },
];

/** Different players (devices) that can vote from one internet connection: a big family, not a robot. */
export const VOTERS_PER_VISITOR = 15;

/** One choice for each ballot, or null if it isn't a proper ballot. */
export function cleanPicks(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== BALLOTS.length) return null;
  return raw.every((v, i) => Number.isInteger(v) && v >= 0 && v < BALLOTS[i].options.length) ? (raw as number[]) : null;
}
/** The random id a device votes with (made on the device; only its hash is kept). */
export const cleanVoter = (raw: unknown): string | null => (typeof raw === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(raw) ? raw : null);

export type Counts = number[][];
export const noVotes = (): Counts => BALLOTS.map((b) => b.options.map(() => 0));
/** Counts from storage or the network, one number for every choice. */
export function cleanCounts(raw: unknown): Counts {
  return BALLOTS.map((b, i) => b.options.map((_, j) => { const n = (raw as Counts | undefined)?.[i]?.[j]; return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }));
}

/** What everyone can see: how many have voted, and the counts only once the polls have closed. */
export interface VoteNews { open: boolean; voters: number; counts?: Counts }
export const pollsOpen = (now: number) => now < POLLS_CLOSE;
export const voteNews = (now: number, voters: number, counts: Counts): VoteNews => (pollsOpen(now) ? { open: true, voters } : { open: false, voters, counts });

export const VOTE_WHY = {
  closed: 'The polls are closed. Vinaka to everyone who voted!',
  twice: 'You have already voted. One vote each!',
  many: 'That is a lot of votes from one place. Vinaka, that is enough from here!',
  bad: 'Please choose one answer on each ballot.',
} as const;
