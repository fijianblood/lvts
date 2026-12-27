// The Noqublox Vote's card, opened in the polling place: how it works, a ballot at a time, check it, into the box.
// It says it's just for fun and points to the Fijian Elections Office for the real election, with no party or side anywhere.
import { useEffect, useState } from 'react';
import { BALLOTS, REAL_ELECTION, electionDays, electionText, pollsOpen, type VoteNews } from './election.ts';
import { castVote, fetchVote, hasVoted } from './voteBox.ts';

type Step = 'start' | 'check' | 'done' | number;

export function VoteCard({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('start');
  const [picks, setPicks] = useState<number[]>([]);
  const [voted, setVoted] = useState(hasVoted);
  const [news, setNews] = useState<VoteNews | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { let on = true; void fetchVote().then((n) => { if (on && n) setNews(n); }); return () => { on = false; }; }, []);

  const [now] = useState(() => Date.now());
  const open = news ? news.open : pollsOpen(now), days = electionDays(new Date(now));
  const cast = async () => {
    setBusy(true);
    const r = await castVote(picks);
    setBusy(false);
    if (r.ok || r.waiting) {
      if (r.ok && r.news) setNews(r.news);
      setVoted(true);
      setMsg(r.ok ? '' : "We can't reach the count right now. Your ballot is safe on this device and goes in next time you play.");
      setPicks([]);
      setStep('done');
    } else { setMsg(r.error ?? 'That did not work. Please try again.'); }
  };
  const ballot = typeof step === 'number' ? BALLOTS[step] : null;
  const many = news ? `${news.voters} player${news.voters === 1 ? ' has' : 's have'} voted so far.` : '';

  return (
    <div className="hh-shop hh-riddle hh-vote" role="dialog" aria-label="The Noqublox Vote">
      <div className="hh-chores-head">
        <b>🗳️ {ballot ? ballot.title : 'The Noqublox Vote'}</b>
        <button type="button" className="hh-talk-x" onClick={onClose} aria-label="Close">✕</button>
      </div>

      {ballot && typeof step === 'number' && <>
        <p className="hh-riddle-q">{ballot.question}</p>
        {ballot.options.map((o, i) => (
          <button key={o.label} type="button" className={`hh-riddle-a${picks[step] === i ? ' hh-vote-on' : ''}`} aria-pressed={picks[step] === i}
            onClick={() => setPicks((p) => { const n = [...p]; n[step] = i; return n; })}>{o.emoji} {o.label}{picks[step] === i && <span className="hh-vote-tick">✓</span>}</button>
        ))}
        <button type="button" className="hh-vote-go" disabled={picks[step] === undefined} onClick={() => setStep(step + 1 < BALLOTS.length ? step + 1 : 'check')}>{step + 1 < BALLOTS.length ? 'Next ballot' : 'Check my ballots'}</button>
      </>}

      {step === 'check' && <>
        <p className="hh-riddle-q">Check your ballots before they go in the box.</p>
        {BALLOTS.map((b, i) => <p key={b.id} className="hh-kiosk-note">{b.question}<br /><b>{b.options[picks[i]]?.emoji} {b.options[picks[i]]?.label}</b></p>)}
        <button type="button" className="hh-vote-go" disabled={busy} onClick={() => void cast()}>{busy ? 'Folding your ballots…' : 'Put them in the ballot box'}</button>
        <button type="button" className="hh-riddle-a" disabled={busy} onClick={() => setStep(0)}>Change my mind</button>
        {msg && <p className="hh-kiosk-note" role="status">{msg}</p>}
      </>}

      {(step === 'start' || step === 'done') && <>
        <p className="hh-riddle-q" role="status">
          {!open ? 'The polls are closed. Vinaka to everyone who voted!' : voted ? (step === 'done' ? '✅ You voted! Vinaka vakalevu.' : '✅ You have voted. Vinaka!') : 'One player, two ballots: help choose what happens in Noqublox.'}
        </p>
        {msg && step === 'done' && <p className="hh-kiosk-note">{msg}</p>}
        {open && <p className="hh-kiosk-note">{many} Your vote is secret. The results come out here when the polls close: 6 pm on Election Day.</p>}
        {!open && news?.counts && BALLOTS.map((b, i) => {
          const total = news.counts![i].reduce((a, n) => a + n, 0);
          return (
            <div key={b.id} className="hh-vote-res">
              <b>{b.question}</b>
              {b.options.map((o, j) => { const n = news.counts![i][j]; return <div key={o.label}><span>{o.emoji} {o.label}</span><span>{n}</span><i style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></div>; })}
            </div>
          );
        })}
        {!open && !news && <p className="hh-kiosk-note">We can't reach the count right now. Come back soon for the results.</p>}
        {open && !voted && <button type="button" className="hh-vote-go" onClick={() => setStep(0)}>Get my ballots</button>}
        <div className="hh-vote-real">
          <b>{days === null ? "Fiji's General Election and National Referendum" : electionText(days)}</b>
          <p>This vote is a game. The real General Election and National Referendum is on Wednesday 3 February 2027, and only the {REAL_ELECTION.office} runs it.</p>
          {now < REAL_ELECTION.postalCloses && <p>Can't get to your polling station that day? <a href={REAL_ELECTION.postal} target="_blank" rel="noopener noreferrer">Postal vote applications</a> close 13 January 2027 at 5 pm.</p>}
          <a href={REAL_ELECTION.site} target="_blank" rel="noopener noreferrer">Official information: feo.org.fj ↗</a>
        </div>
      </>}
    </div>
  );
}
