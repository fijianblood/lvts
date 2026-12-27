// This device's part of the Noqublox Vote (workers/neighbourhood/src/vote.ts): a random id made here, whether it has voted,
// and a ballot that couldn't be sent yet. How you voted is forgotten as soon as the ballot is in the box.
import { call } from './neighbourhood.ts';
import { cleanCounts, cleanPicks, cleanVoter, type VoteNews } from './election.ts';

const KEY = 'noqublox-vote';
interface Mine { voter: string; voted?: boolean; waiting?: number[] }

function read(): Mine {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Mine | null;
    if (m && cleanVoter(m.voter)) return { voter: m.voter, voted: m.voted === true, waiting: cleanPicks(m.waiting) ?? undefined };
  } catch { /* storage unavailable */ }
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return { voter: [...a].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
function save(m: Mine) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage unavailable */ } }

export const hasVoted = () => { const m = read(); return !!m.voted || !!m.waiting; };

function news(raw: unknown): VoteNews | null {
  const r = raw as Partial<VoteNews> | null;
  if (!r || typeof r.open !== 'boolean' || typeof r.voters !== 'number') return null;
  return { open: r.open, voters: r.voters, ...(r.open ? {} : { counts: cleanCounts(r.counts) }) };
}
/** How the vote is going (null if the server can't be reached). */
export async function fetchVote(): Promise<VoteNews | null> {
  const r = await call<unknown>('GET', '/vote');
  return r.ok ? news(r.data) : null;
}

export type Cast = { ok: true; news: VoteNews | null } | { ok: false; waiting: boolean; error?: string };
/** Put your ballot in the box. If the server can't be reached it waits on this device and goes in next time (sendWaiting). */
export async function castVote(picks: number[]): Promise<Cast> {
  const m = read();
  const r = await call<unknown>('POST', '/vote', { voter: m.voter, picks });
  if (r.ok) { save({ voter: m.voter, voted: true }); return { ok: true, news: news(r.data) }; }
  if (r.status === 409) { save({ voter: m.voter, voted: true }); return { ok: true, news: null }; }   // it's in already
  if (r.status === 0 || r.status === 404 || r.status >= 500) { save({ voter: m.voter, waiting: picks }); return { ok: false, waiting: true }; }
  save({ voter: m.voter });
  return { ok: false, waiting: false, error: (r.data as { error?: string } | null)?.error };
}
/** A ballot that couldn't be sent before: try again. */
export async function sendWaiting(): Promise<void> {
  const m = read();
  if (m.waiting) await castVote(m.waiting);
}
