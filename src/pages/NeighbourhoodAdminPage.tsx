// LvTS only: approve or remove the characters visitors make for Noqublox, and
// look after the shared world (who's in it now, reports, bans). Not linked from
// anywhere; the admin key is what protects it (checked by the server, kept in
// this browser tab only).
import { BALLOTS, type Counts } from '../game/house/election.ts';
import { useCallback, useEffect, useState } from 'react';
import { API, visitorLook, type VisitorCharacter } from '../game/house/neighbourhood.ts';
import { Portrait } from '../game/house/portrait.tsx';
import { BuildPreview } from '../game/house/BuildPreview.tsx';
import type { Build } from '../game/house/buildZone.ts';
import { characterById } from '../game/house/characters.ts';
import { PRIZE } from '../../workers/neighbourhood/src/accounts.ts';
import type { BanRow, ReportRow, RiddleDayRow } from '../../workers/neighbourhood/src/registry.ts';

interface AccountInfo { id: string; name: string; createdAt: string; seenAt: string; earned: number; carried: number; prize?: { stars: number; daysLeft: number }; racer?: { at: string; state: 'waiting' | 'won' | 'out' }; first?: boolean }
interface OnlineRow { label: string; family?: string; visitor: string; since: string }
const WHY: Record<string, string> = { rude: 'Rude or mean', personal: 'Personal details', spam: 'Spamming', other: 'Something else' };
const fijiTime = (iso: string) => new Date(iso).toLocaleString('en-FJ', { timeZone: 'Pacific/Fiji' });
/** Who someone was playing as, for the lists. */
const asWho = (label: string, family?: string) => (family ? `${label} (as ${characterById(family).name})` : label);

const KEY = 'neighbourhood-admin-key';

export default function NeighbourhoodAdminPage() {
  const [key, setKey] = useState(() => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } });
  const [pending, setPending] = useState<VisitorCharacter[] | null>(null);
  const [approved, setApproved] = useState<VisitorCharacter[] | null>(null);
  const [msg, setMsg] = useState('');
  const [online, setOnline] = useState<OnlineRow[] | null>(null);
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [bans, setBans] = useState<BanRow[] | null>(null);
  const [builds, setBuilds] = useState<{ pending: Build[]; approved: Build[] } | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [tower, setTower] = useState<{ floors: number; loads: number; pallets: number } | null>(null);
  const [towerSet, setTowerSet] = useState('');
  const [vote, setVote] = useState<{ voters: number; counts: Counts } | null>(null);
  const [riddleDays, setRiddleDays] = useState<{ today: string; days: RiddleDayRow[] } | null>(null);
  const [writing, setWriting] = useState('');
  const [accounts, setAccounts] = useState<{ total: number; accounts: AccountInfo[] } | null>(null);
  const [starDays, setStarDays] = useState<Record<string, { day: string; n: number }[]>>({});
  const [lostCode, setLostCode] = useState<{ name: string; code: string } | null>(null);

  const call = useCallback(async (method: string, path: string, body?: unknown) => {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
    return data;
  }, [key]);

  const load = useCallback(async (keepMessage = false) => {
    if (!API) { setMsg('The neighbourhood server is switched off in this build.'); return; }
    if (!key) return;
    try {
      const [p, a, o, r, b, bu] = await Promise.all([call('GET', '/admin/pending'), call('GET', '/admin/approved'), call('GET', '/admin/online'), call('GET', '/admin/reports'), call('GET', '/admin/bans'), call('GET', '/admin/builds').catch(() => null)]);
      setBuilds(bu ? { pending: bu.pending, approved: bu.approved } : null);
      setAccounts(await call('GET', '/admin/accounts').catch(() => null));
      setRiddleDays(await call('GET', '/admin/riddles').catch(() => null));
      setVote((await call('GET', '/admin/vote').catch(() => null)) ?? null);
      setTower((await call('GET', '/tower').catch(() => null))?.tower ?? null);
      setPending(p.characters); setApproved(a.characters); setOnline(o.players); setReports(r.reports); setBans(b.bans); if (!keepMessage) setMsg('');
      try { sessionStorage.setItem(KEY, key); } catch { /* fine */ }
    } catch (e) { setMsg((e as Error).message === 'Failed to fetch' ? "The neighbourhood server can't be reached. Is it deployed?" : (e as Error).message); setPending(null); setApproved(null); setBuilds(null); setAccounts(null); setRiddleDays(null); setOnline(null); setReports(null); setBans(null); }
  }, [call, key]);

  // with a key kept from earlier in this tab, load straight away (after the first paint)
  useEffect(() => { if (!key) return; const t = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(t); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (path: string, method: string, done: string, body?: unknown) => {
    try { await call(method, path, body); setMsg(done); await load(true); } catch (e) { setMsg((e as Error).message); }
  };
  /** Keep a visitor out of the shared world (they're removed straight away if they're in it). */
  const ban = (visitor: string, who: string, days: number, reason: string) => {
    if (window.confirm(`Keep ${who} out of the shared world for ${days} day${days === 1 ? '' : 's'}?`)) void act('/admin/bans', 'POST', `${who} is out of the shared world for ${days} day${days === 1 ? '' : 's'}.`, { visitor, days, reason });
  };
  const banButtons = (visitor: string, who: string, reason: string) => (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {btn('Ban 1 day', () => ban(visitor, who, 1, reason), '#b45309')}
      {btn('Ban 7 days', () => ban(visitor, who, 7, reason), '#c2410c')}
      {btn('Ban 30 days', () => ban(visitor, who, 30, reason), '#b91c1c')}
    </div>
  );
  const h2: React.CSSProperties = { fontWeight: 800, fontSize: '1.2rem', margin: '22px 0 10px' };
  const row: React.CSSProperties = { padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 14, background: '#fff' };

  const card = (c: VisitorCharacter, actions: React.ReactNode) => (
    <li key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 14, background: '#fff' }}>
      <Portrait look={visitorLook(c.look)} size={56} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{c.name}</div>
        <div style={{ color: '#64748b', fontSize: '0.8rem' }}>{c.look.size} · made {new Date(c.createdAt).toLocaleString('en-FJ', { timeZone: 'Pacific/Fiji' })}</div>
      </div>
      {actions}
    </li>
  );
  const btn = (label: string, onClick: () => void, color: string) => (
    <button type="button" onClick={onClick} style={{ background: color, color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>{label}</button>
  );

  return (
    <section style={{ maxWidth: 760, margin: '0 auto', padding: '120px 1.25rem 120px', fontFamily: "'Space Grotesk', sans-serif", color: '#0f172a' }}>
      <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '2rem', marginBottom: 6 }}>Noqublox admin</h1>
      <p style={{ color: '#64748b', marginBottom: 18 }}>Approve the characters visitors make before anyone else sees them (check the name is fine for a family site), and look after the shared world: reports, who's in it, and bans.</p>
      <form onSubmit={(e) => { e.preventDefault(); void load(); }} style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin key" autoComplete="current-password" style={{ flex: '1 1 240px', padding: '10px 12px', borderRadius: 10, border: '2px solid #e2e8f0', fontSize: '1rem' }} />
        <button type="submit" style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 700 }}>Load</button>
      </form>
      {msg && <p role="status" style={{ background: '#f1f5f9', padding: '10px 12px', borderRadius: 10, marginBottom: 16 }}>{msg}</p>}
      {pending && (
        <>
          <h2 style={{ fontWeight: 800, fontSize: '1.2rem', margin: '10px 0' }}>Waiting for approval ({pending.length})</h2>
          {pending.length === 0 && <p style={{ color: '#64748b' }}>Nothing waiting.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {pending.map((c) => card(c, <div style={{ display: 'flex', gap: 6 }}>{btn('Approve', () => void act(`/admin/${c.id}/approve`, 'POST', `Approved ${c.name}.`), '#16a34a')}{btn('Reject', () => void act(`/admin/${c.id}/reject`, 'POST', `Rejected ${c.name}.`), '#dc2626')}</div>))}
          </ul>
        </>
      )}
      {builds && (
        <>
          <h2 style={{ fontWeight: 800, fontSize: '1.2rem', margin: '22px 0 6px' }}>Builds waiting ({builds.pending.length})</h2>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 8 }}>What players typed or photographed (in the Build Zone and on the plots out in Suva), and what Claude built. A photo is deleted when you approve or reject its build: check it's a house or shop that's fine to show, with no people. Approving one puts it on its plot for everyone (it replaces what was there). Check there are no rude shapes, words or symbols.</p>
          {builds.pending.length === 0 && <p style={{ color: '#64748b' }}>Nothing waiting.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {[...builds.pending, ...builds.approved].map((b) => {
              const live = builds.approved.includes(b);
              return (
                <li key={b.id} style={{ display: 'flex', gap: 12, padding: '10px 12px', border: `1px solid ${live ? '#86efac' : '#e2e8f0'}`, borderRadius: 14, background: '#fff', flexWrap: 'wrap' }}>
                  <BuildPreview bricks={b.bricks} size={180} />
                  {b.parent && b.added ? <div style={{ textAlign: 'center', fontSize: '0.75rem', color: '#64748b' }}><BuildPreview bricks={b.bricks.slice(-b.added)} size={180} /><div>Just the new part</div></div> : null}
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{b.name}{live ? ' · on its plot now' : ''}</div>
                    <div style={{ color: '#334155', margin: '4px 0' }}>{b.parent ? 'Added inside: ' : 'Typed: '}“{b.prompt}”</div>
                    {(b as Build & { hasPhoto?: boolean }).hasPhoto && (photos[b.id]
                      ? <img src={photos[b.id]} alt="The photo it was built from" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 10, margin: '4px 0 8px', display: 'block' }} />
                      : <div style={{ marginBottom: 8 }}>{btn('📷 Show the photo it was built from', () => { void call('GET', `/admin/builds/${b.id}/photo`).then((r) => setPhotos((m) => ({ ...m, [b.id]: r.photo }))).catch((e) => setMsg((e as Error).message)); }, '#0f766e')}</div>)}
                    <div style={{ color: '#64748b', fontSize: '0.8rem', marginBottom: 8 }}>Plot {b.plot + 1} · {b.parent ? `${b.added} new bricks, ${b.bricks.length} in all` : `${b.bricks.length} bricks`} · {fijiTime(b.createdAt)}</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {!live && btn('Approve', () => void act(`/admin/builds/${b.id}/approve`, 'POST', `Approved ${b.name}: it's on plot ${b.plot + 1} now.`), '#16a34a')}
                      {btn(live ? 'Remove' : 'Reject', () => void act(`/admin/builds/${b.id}/reject`, 'POST', `${live ? 'Removed' : 'Rejected'} ${b.name}.`), '#dc2626')}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {accounts && (
        <>
          <h2 style={h2}>Player accounts ({accounts.total})</h2>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 8 }}>"Counted" stars were earned after signing up, and the server added them up. "Brought" stars were on their device before, and can't be checked. The game runs on the player's own device, so look at the stars for each day before paying a prize: about 230 an hour is a steady player, so 1,000 in one day (the most the server counts) needs a closer look. Two players can have the same name.</p>
          {lostCode && <p role="status" style={{ ...row, background: '#fffbeb', marginBottom: 8 }}>New secret code for <b>{lostCode.name}</b>: <b style={{ fontFamily: 'monospace' }}>{lostCode.code}</b><br />Send it to their parent now. It isn't shown again.</p>}
          {accounts.accounts.length === 0 && <p style={{ color: '#64748b' }}>Nobody has signed up yet.</p>}
          {accounts.total > accounts.accounts.length && <p style={{ color: '#64748b' }}>Showing the newest {accounts.accounts.length}.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {accounts.accounts.map((a) => (
              <li key={a.id} style={{ ...row, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontWeight: 700 }}>{a.name} · ⭐ {a.earned} counted{a.carried ? ` + ${a.carried} brought` : ''}</div>
                  {a.prize && <div style={{ fontSize: '0.85rem', color: a.prize.stars >= PRIZE.goal ? '#15803d' : '#92400e', fontWeight: 600 }}>{a.prize.stars >= PRIZE.goal ? `${a.racer?.state === 'won' ? '🏆 Won the phone' : a.racer?.state === 'out' ? '✖ Out of the star prize' : a.first ? '🎉 FIRST to the star prize: check their stars by day, then pick below' : 'Reached the star prize, but not first'}${a.racer ? ` · got there ${fijiTime(a.racer.at)}` : ''}` : `📱 Star prize: ${a.prize.stars} of ${PRIZE.goal} · ${a.prize.daysLeft} days left`}</div>}
                  <div style={{ color: '#64748b', fontSize: '0.8rem' }}>Signed up {fijiTime(a.createdAt)} · last played {fijiTime(a.seenAt)}</div>
                  {starDays[a.id] && <div style={{ fontSize: '0.8rem', marginTop: 4 }}>{starDays[a.id].map((d) => `${d.day}: ${d.n}`).join(' · ') || 'No stars counted yet.'}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {btn('Stars by day', () => { void call('GET', `/admin/accounts/${a.id}/days`).then((r) => setStarDays((s) => ({ ...s, [a.id]: r.days }))).catch((e) => setMsg((e as Error).message)); }, '#2563eb')}
                  {a.first && a.racer?.state === 'waiting' && btn('🏆 They won', () => { if (window.confirm(`Give ${a.name} the phone? Everyone will see that the prize has been won. Check their stars by day and talk to their parent first.`)) void act(`/admin/accounts/${a.id}/prize`, 'POST', `${a.name} won the phone.`, { state: 'won' }); }, '#16a34a')}
                  {a.first && a.racer?.state === 'waiting' && btn("Stars aren't real", () => { if (window.confirm(`Take ${a.name} out of the star prize? The next player to get there becomes first.`)) void act(`/admin/accounts/${a.id}/prize`, 'POST', `${a.name} is out of the star prize.`, { state: 'out' }); }, '#b91c1c')}
                  {(a.racer?.state === 'won' || a.racer?.state === 'out') && btn('Undo prize choice', () => { if (window.confirm(`Undo your choice about ${a.name}?`)) void act(`/admin/accounts/${a.id}/prize`, 'POST', `${a.name} is waiting to be checked again.`, { state: 'waiting' }); }, '#64748b')}
                  {btn('New code', () => { if (window.confirm(`Make a new secret code for ${a.name}? Their old one stops working and every device is signed out. Check you're talking to the right family first.`)) void call('POST', `/admin/accounts/${a.id}/code`).then((r) => setLostCode({ name: a.name, code: r.code })).catch((e) => setMsg((e as Error).message)); }, '#b45309')}
                  {btn('Delete', () => { if (window.confirm(`Delete ${a.name}'s account and all their stars? This can't be undone.`)) void act(`/admin/accounts/${a.id}`, 'DELETE', `Deleted ${a.name}'s account.`); }, '#dc2626')}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {vote?.counts && (
        <>
          <h2 style={h2}>The Noqublox Vote ({vote.voters} voted)</h2>
          {BALLOTS.map((b, i) => <div key={b.id} style={row}><b>{b.question}</b><br />{b.options.map((o, j) => `${o.emoji} ${o.label}: ${vote.counts[i]?.[j] ?? 0}`).join(' · ')}</div>)}
          <p>Only you see this until the polls close (6 pm, 3 February 2027). Then the game shows it to everyone.</p>
        </>
      )}
      {tower && (
        <>
          <h2 style={h2}>Noqu Tower</h2>
          <div style={{ ...row, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <b style={{ flex: 1 }}>Floor {tower.floors} of 50 · {tower.loads} of 3 loads · {tower.pallets} pallets waiting</b>
            <input value={towerSet} onChange={(e) => setTowerSet(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="floors" inputMode="numeric" style={{ width: 70, padding: '6px 8px', borderRadius: 8, border: '1px solid #cbd5e1' }} aria-label="Set the floors" />
            {btn('Set floors', () => { const n = Number(towerSet); if (towerSet && window.confirm(`Set Noqu Tower to ${n} floors for everyone?`)) void act('/admin/tower', 'POST', `Noqu Tower is at floor ${n} now.`, { floors: n, loads: 0, pallets: 0 }); }, '#b45309')}
          </div>
        </>
      )}
      {riddleDays && (() => {
        const tomorrow = new Date(Date.parse(`${riddleDays.today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
        const shown = [tomorrow, riddleDays.today].map((day) => ({ day, set: riddleDays.days.find((d) => d.day === day) }));
        const write = async (day: string) => {
          setWriting(day); setMsg('Writing new riddles… this takes about a minute.');
          await act(`/admin/riddles/${day}/make`, 'POST', `New riddles written for ${day}.`);
          setWriting('');
        };
        return (
          <>
            <h2 style={h2}>Riddle Hunt: the daily riddles</h2>
            <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 8 }}>Loma's riddle brain writes tomorrow's riddles at 6 pm Fiji time, and a second AI checks every one. Read them here and take out any you don't like before midnight. With none for a day, the game uses its built-in riddles.</p>
            {shown.map(({ day, set }) => (
              <div key={day} style={{ ...row, marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <b style={{ flex: 1 }}>{day === riddleDays.today ? 'Today' : 'Tomorrow'} ({day}): {set ? `${set.riddles.length} riddles` : 'none yet'}</b>
                  {btn(writing === day ? 'Writing…' : set ? 'Write new ones' : 'Write them now', () => { if (!writing && (!set || window.confirm(`Replace all of ${day}'s riddles with new ones?`))) void write(day); }, '#7c3aed')}
                </div>
                {set && (
                  <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 6 }}>
                    {set.riddles.map((r, n) => (
                      <li key={`${day}-${n}-${r.q}`}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                          <div style={{ flex: 1 }}>
                            <div>{r.q}</div>
                            <div style={{ color: '#64748b', fontSize: '0.85rem' }}>{r.options.map((o, i) => (i === r.answer ? <b key={o} style={{ color: '#15803d' }}>✓ {o}</b> : <span key={o}>{o}</span>)).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ' · ', x] : [x]), [])}</div>
                          </div>
                          {btn('Take out', () => { if (window.confirm(`Take out "${r.q}"?`)) void act(`/admin/riddles/${day}/${n}`, 'DELETE', 'Riddle taken out.'); }, '#dc2626')}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </>
        );
      })()}
      {approved && (
        <>
          <h2 style={{ fontWeight: 800, fontSize: '1.2rem', margin: '22px 0 10px' }}>In the neighbourhood ({approved.length})</h2>
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {approved.map((c) => card(c, btn('Remove', () => { if (window.confirm(`Remove ${c.name} from the neighbourhood?`)) void act(`/admin/${c.id}`, 'DELETE', `Removed ${c.name}.`); }, '#64748b')))}
          </ul>
        </>
      )}
      {reports && (
        <>
          <h2 style={h2}>Reports from the shared world ({reports.length})</h2>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 10 }}>Each report keeps the reported player's last lines of chat. Messages the filter blocked are shown only as "not sent", never what they said. Ban them, or dismiss the report if it's nothing.</p>
          {reports.length === 0 && <p style={{ color: '#64748b' }}>No reports.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {reports.map((r) => (
              <li key={r.id} style={row}>
                <div style={{ fontWeight: 700 }}>{asWho(r.label, r.family)} <span style={{ color: '#b91c1c', fontWeight: 600 }}>· {WHY[r.why] ?? r.why}</span></div>
                <div style={{ color: '#64748b', fontSize: '0.8rem', marginBottom: 6 }}>Reported {fijiTime(r.createdAt)}</div>
                {r.lines.length
                  ? <ol style={{ margin: '0 0 8px', paddingLeft: 18, fontSize: '0.88rem', lineHeight: 1.5 }}>{r.lines.map((l, i) => <li key={i}><span style={{ color: '#94a3b8' }}>{new Date(l.at).toLocaleTimeString('en-FJ', { timeZone: 'Pacific/Fiji', hour: 'numeric', minute: '2-digit' })}</span> {l.text}</li>)}</ol>
                  : <p style={{ color: '#64748b', fontSize: '0.85rem', margin: '0 0 8px' }}>They hadn't said anything.</p>}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {banButtons(r.target, r.label, `Reported: ${WHY[r.why] ?? r.why}`)}
                  {btn('Dismiss', () => void act(`/admin/reports/${r.id}`, 'DELETE', 'Report dismissed.'), '#64748b')}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {online && (
        <>
          <h2 style={h2}>In the shared world now ({online.length})</h2>
          {online.length === 0 && <p style={{ color: '#64748b' }}>Nobody is exploring right now.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {online.map((o) => (
              <li key={o.visitor + o.since} style={{ ...row, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div style={{ fontWeight: 700 }}>{asWho(o.label, o.family)}</div>
                  <div style={{ color: '#64748b', fontSize: '0.8rem' }}>Since {fijiTime(o.since)}</div>
                </div>
                {banButtons(o.visitor, o.label, 'Removed from the shared world by LvTS')}
              </li>
            ))}
          </ul>
        </>
      )}
      {bans && (
        <>
          <h2 style={h2}>Banned from the shared world ({bans.length})</h2>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 10 }}>Visitors are told apart by a scrambled code made from their internet address, not by name, so a ban can also keep out others on the same Wi-Fi, and someone can get round it on a different connection.</p>
          {bans.length === 0 && <p style={{ color: '#64748b' }}>Nobody is banned.</p>}
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
            {bans.map((b) => (
              <li key={b.visitor} style={{ ...row, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div style={{ fontWeight: 700 }}>Visitor {b.visitor.slice(0, 6)}</div>
                  <div style={{ color: '#64748b', fontSize: '0.8rem' }}>{b.reason || 'No reason given'} · until {fijiTime(b.until)}</div>
                </div>
                {btn('Unban', () => void act(`/admin/bans/${b.visitor}`, 'DELETE', 'Unbanned.'), '#2563eb')}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
