// The account button on the start card, and its card: sign up, sign in, your secret code, sign out (account.ts).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { API } from './neighbourhood.ts';
import { PRIZE } from '../../../workers/neighbourhood/src/accounts.ts';
import { deleteAccount, deviceStars, me, newCode, prizeNow, refresh, signIn, signOut, signUp, sync, waiting } from './account.ts';

type Page = 'menu' | 'up' | 'in' | 'code' | 'delete' | 'newcode';
/** The game reads its saved progress when it starts, so a different player means starting it again. */
const again = () => window.location.reload();

export function AccountButton({ onOpen }: { onOpen: () => void }) {
  const m = me();
  if (!API) return null;
  return (
    <button type="button" className="hh-acct-btn" onClick={onOpen}>
      {!m ? <>👤 <b>Sign up or sign in</b> to keep your ⭐ {deviceStars() || 'stars'} on any device</>
        : m.expired ? <>⚠️ <b>{m.name}</b>, please sign in again to save your stars</>
        : <>👤 <b>{m.name}</b> · ⭐ {deviceStars()} · <u>My account</u></>}
    </button>
  );
}

/** Signed in: your progress towards the star prize. Keeps itself up to date while it's on screen. */
export function PrizeBar() {
  const [p, setP] = useState(prizeNow);
  useEffect(() => { const t = window.setInterval(() => setP(prizeNow()), 2000); return () => window.clearInterval(t); }, []);
  if (!p) return null;
  const goal = PRIZE.goal.toLocaleString('en'), done = p.stars >= PRIZE.goal, race = p.race ?? 'open';
  return (
    <div className="hh-prize">
      <div className="hh-prize-top"><b>📱 First to {goal} ⭐ wins {PRIZE.what}</b><span>{p.stars.toLocaleString('en')} / {goal}</span></div>
      <div className="hh-prize-bar" role="progressbar" aria-label="Star prize progress" aria-valuemin={0} aria-valuemax={PRIZE.goal} aria-valuenow={p.stars}><i style={{ width: `${(p.stars / PRIZE.goal) * 100}%` }} /></div>
      <small>{race === 'won' ? '🏆 You won the phone! Vinaka for playing.'
        : race === 'over' ? 'The phone has been won. Vinaka to everyone who played! Your stars are still yours to spend.'
        : race === 'first' ? '🎉 You got there first! Ask your parent to message LvTS. LvTS checks your stars before you get the phone.'
        : race === 'checking' ? `Another player got there first. LvTS is checking their stars.${done ? ' You made it too!' : p.daysLeft ? ' Keep going in case they don\'t count!' : ''}`
        : done ? '🎉 You reached 10,000! Saving your stars…'
        : p.daysLeft === 0 ? 'Your 6 months are over. Your stars are still yours to spend!'
        : p.today >= PRIZE.perDay ? `All ${PRIZE.perDay} prize stars for today are in. Come back tomorrow! · ${p.daysLeft} days left`
        : `${p.today} of ${PRIZE.perDay} prize stars today · ${p.daysLeft} days left`}</small>
    </div>
  );
}

export function AccountCard({ onClose }: { onClose: () => void }) {
  const [m] = useState(me);
  const [page, setPage] = useState<Page>(m?.expired ? 'in' : 'menu');
  const [name, setName] = useState(m?.name ?? '');
  const [code, setCode] = useState('');
  const [grownUp, setGrownUp] = useState(false);
  const [had] = useState(deviceStars);
  const [bring, setBring] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { top.current?.focus(); }, [page]);

  const go = (p: Page) => { setMsg(''); setPage(p); };
  const run = async (f: () => Promise<{ ok: boolean; why?: string }>, then: () => void) => {
    if (busy) return;
    setBusy(true); setMsg('');
    const r = await f();
    setBusy(false);
    if (r.ok) then(); else setMsg(r.why ?? 'Something went wrong. Try again.');
  };
  const up = (e: FormEvent) => { e.preventDefault(); void run(async () => { const r = await signUp(name, grownUp, bring && had > 0); if (r.ok) setCode(r.code); return r; }, () => go('code')); };
  const inn = (e: FormEvent) => { e.preventDefault(); void run(() => signIn(name, code), again); };
  const out = () => void run(async () => { const r = await signOut(stuck); if (!r.ok) setStuck(true); return r; }, again);

  const nameBox = <label className="hh-acct-field">Player name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="off" required /></label>;
  const codeBox = (c: string) => (
    <div className="hh-acct-code"><b>{c}</b>
      <button type="button" className="hh-btn hh-btn-ghost" onClick={() => { void navigator.clipboard?.writeText(c).then(() => setCopied(true), () => setCopied(false)); }}>{copied ? 'Copied ✓' : 'Copy'}</button>
    </div>
  );
  const back = <button type="button" className="hh-btn hh-btn-ghost" onClick={() => go('menu')}>Back</button>;
  const pages: Record<Page, { title: string; body: ReactNode }> = {
    menu: m ? { title: `Bula, ${m.name}!`, body: (
      <>
        <p className="hh-lead">⭐ <b>{deviceStars()}</b> stars{waiting() ? <> ({waiting()} waiting to be saved)</> : ', all saved'}. Sign in with your name and secret code on any phone or computer to carry on.</p>
        <PrizeBar />
        <p className="hh-acct-small"><b>The rules:</b> there is one phone, for the first player to earn {PRIZE.goal.toLocaleString('en')} ⭐ within 6 months of signing up. Up to {PRIZE.perDay} a day count. Stars from before you signed up don't. LvTS checks the winner's stars and talks to their parent. If the stars aren't real, the next player to get there wins.</p>
        {m.code && (show ? codeBox(m.code) : <div className="hh-row"><button type="button" className="hh-btn hh-btn-ghost" onClick={() => setShow(true)}>🔑 Show my secret code</button></div>)}
        <div className="hh-row hh-acct-gap"><button type="button" className="hh-btn" disabled={busy} onClick={out}>{stuck ? 'Sign out anyway' : 'Sign out'}</button></div>
        <p className="hh-acct-small"><button type="button" onClick={() => go('newcode')}>Change my secret code</button> · <button type="button" onClick={() => go('delete')}>Delete my account</button></p>
      </>
    ) } : { title: 'Keep your stars', body: (
      <>
        <p className="hh-lead">With a free account, your stars, pets, clothes and best times follow you to any phone or computer.</p>
        <div className="hh-row"><button type="button" className="hh-btn" onClick={() => go('up')}>I'm new: sign up</button><button type="button" className="hh-btn hh-btn-ghost" onClick={() => go('in')}>Sign in</button></div>
      </>
    ) },
    up: { title: 'Sign up', body: (
      <form onSubmit={up}>
        {nameBox}
        <p className="hh-acct-small">Use a first name or nickname, not your full name.</p>
        <label className="hh-acct-tick"><input type="checkbox" checked={grownUp} onChange={(e) => setGrownUp(e.target.checked)} /> My parent or another grown-up says I can make an account (or I'm a grown-up)</label>
        {had > 0 && <label className="hh-acct-tick"><input type="checkbox" checked={bring} onChange={(e) => setBring(e.target.checked)} /> Put the ⭐ {had} and progress on this device in my account</label>}
        <p className="hh-acct-small"><b>What we keep:</b> your player name, your stars, your game progress, and when you signed up and last played. We don't ask for your email, age or phone number. You can delete your account any time.</p>
        <div className="hh-row"><button type="submit" className="hh-btn" disabled={busy || !grownUp || !name.trim()}>{busy ? 'One moment…' : 'Sign up'}</button>{back}</div>
      </form>
    ) },
    in: { title: 'Sign in', body: (
      <form onSubmit={inn}>
        {nameBox}
        <label className="hh-acct-field">Secret code<input value={code} onChange={(e) => setCode(e.target.value)} maxLength={80} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="four words and a number" required /></label>
        <p className="hh-acct-small">Lost your code? Ask a grown-up to message LvTS for a new one.</p>
        <div className="hh-row"><button type="submit" className="hh-btn" disabled={busy || !name.trim() || !code.trim()}>{busy ? 'One moment…' : 'Sign in'}</button>{m?.expired ? <button type="button" className="hh-btn hh-btn-ghost" disabled={busy} onClick={out}>{stuck ? 'Sign out anyway' : 'Sign out'}</button> : back}</div>
      </form>
    ) },
    code: { title: 'Your secret code', body: (
      <>
        {codeBox(code)}
        <p className="hh-lead"><b>Write it down now.</b> You need it, with your name <b>{me()?.name}</b>, to sign in on another device. Only share it with your parent.</p>
        <div className="hh-row"><button type="button" className="hh-btn" onClick={again}>I've written it down →</button></div>
      </>
    ) },
    newcode: { title: 'Change your secret code?', body: (
      <>
        <p className="hh-lead">Do this if someone else knows your code. The old one stops working, and your other devices are signed out.</p>
        <div className="hh-row"><button type="button" className="hh-btn" disabled={busy} onClick={() => void run(async () => { const r = await newCode(); if (r.ok) setCode(r.code); return r; }, () => { setCopied(false); go('code'); })}>Change it</button>{back}</div>
      </>
    ) },
    delete: { title: 'Delete your account?', body: (
      <>
        <p className="hh-lead">Your stars and progress will be gone for good. This can't be undone.</p>
        <div className="hh-row"><button type="button" className="hh-btn hh-btn-danger" disabled={busy} onClick={() => void run(deleteAccount, again)}>Delete it</button>{back}</div>
      </>
    ) },
  };
  const { title, body } = pages[page];
  return (
    <div className="hh-overlay">
      <div className="hh-card hh-card-sm hh-acct" role="dialog" aria-labelledby="hh-acct-title">
        {page !== 'code' && <button type="button" className="hh-acct-x" onClick={onClose} aria-label="Close">✕</button>}
        <h3 className="hh-title-sm" id="hh-acct-title" tabIndex={-1} ref={top}>{title}</h3>
        {body}
        {msg && <p className="hh-acct-msg" role="alert">{msg}</p>}
      </div>
    </div>
  );
}

/** Signed in: wait a moment for the account's newest progress before the game reads it (offline, start with what's here), then keep it saved. */
export function AccountGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(() => { const m = me(); return !m || !!m.expired; });
  useEffect(() => {
    if (ready) return;
    let on = true;
    const start = () => { if (on) setReady(true); };
    void refresh().finally(start);
    const t = window.setTimeout(start, 6000);   // a very slow connection: play now, the rest catches up
    return () => { on = false; window.clearTimeout(t); };
  }, [ready]);
  useEffect(() => {
    if (!ready || !me()) return;
    const t = window.setInterval(() => void sync(), 20_000);
    const hide = () => { if (document.visibilityState === 'hidden') void sync(true); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('online', hide);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', hide); window.removeEventListener('online', hide); };
  }, [ready]);
  return ready ? children : <p className="hh-acct-wait" role="status">Getting your stars…</p>;
}
