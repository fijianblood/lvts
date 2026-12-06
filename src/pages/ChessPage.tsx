import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Copy, Dices, Flag, Handshake, Link2, LogOut, MessageCircle, RefreshCw, RotateCcw, Swords, Undo2, Users, Wifi, WifiOff, Wrench, X } from 'lucide-react';
import ChessStage from '../components/chess/ChessStage';
import { C } from '../components/chess/colors';
import {
  REASON_TEXT, applyMove, moveText, newGame, outcome, positionKey, randomName, replay, san,
  type ChessState, type Move, type Promo, type Side,
} from '../lib/chess';
import { saveName, savedName, useChessOnline, type GameView } from '../lib/chessOnline';
import { hrefFor, pageLink } from '../links';
import { CONTACT } from '../data/contact';

// LvTS Chess: play someone online (post a challenge in the lobby, or send a
// friend a link), or two players on one screen. Online games run on the LvTS
// Chess server (workers/chess), which checks every move with the same rules
// (src/lib/chess.ts). Names are picked from fixed words, and there's no chat,
// so strangers can't send each other messages.

const MUTED = '#64748b';
const sideName = (s: Side) => (s === 'w' ? 'White' : 'Black');

const btn = (kind: 'primary' | 'gold' | 'ghost' | 'danger' = 'ghost'): CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0.6rem 1.05rem', borderRadius: 999, cursor: 'pointer',
  fontFamily: 'inherit', fontWeight: 600, fontSize: '0.92rem',
  border: kind === 'ghost' ? '1px solid #cbd5e1' : 'none',
  background: kind === 'primary' ? C.blue : kind === 'gold' ? C.gold : kind === 'danger' ? '#fee2e2' : '#fff',
  color: kind === 'primary' ? '#fff' : kind === 'danger' ? '#b91c1c' : C.navy,
});

const card: CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 18, padding: '1.25rem 1.4rem', boxShadow: '0 6px 20px rgba(11,23,54,0.06)' };

export default function ChessPage({ onNav }: { onNav: (p: string) => void }) {
  const [tab, setTab] = useState<'online' | 'local'>('online');
  const [name, setName] = useState(savedName);
  const online = useChessOnline(tab === 'online');
  const reroll = () => { const n = randomName(); setName(n); saveName(n); };

  return (
    <section style={{ padding: '96px 1rem 100px', background: 'linear-gradient(#f8fafc, #eef2ff)' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', textAlign: 'center', marginBottom: '1.5rem' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.orange, marginBottom: '0.75rem' }}>
          LomaVata Tech Services · LvTS Chess
        </div>
        <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(2rem,5vw,3.2rem)', color: C.navy, lineHeight: 1.1, marginBottom: '1rem' }}>
          Play chess <span className="grad-text">online, free</span>
        </h1>
        <p style={{ color: MUTED, fontSize: '1rem', lineHeight: 1.75 }}>
          Challenge anyone on the LvTS website, or send a friend a link and play from anywhere. No sign-up: just
          pick a name and play. Or play two players on one screen.
        </p>
      </div>

      <div role="tablist" aria-label="How to play" style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: '1.25rem' }}>
        <button type="button" role="tab" aria-selected={tab === 'online'} onClick={() => setTab('online')} style={btn(tab === 'online' ? 'primary' : 'ghost')}><Wifi size={16} /> Play online</button>
        <button type="button" role="tab" aria-selected={tab === 'local'} onClick={() => setTab('local')} style={btn(tab === 'local' ? 'primary' : 'ghost')}><Users size={16} /> Same screen</button>
      </div>

      {tab === 'online' ? <Online online={online} name={name} reroll={reroll} /> : <LocalGame />}

      <div style={{ maxWidth: 760, margin: '2.5rem auto 0', display: 'grid', gap: '1rem' }}>
        <div style={card}>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.1rem', color: C.navy, marginBottom: '0.6rem' }}>How online games work</h2>
          <ul style={{ color: '#334155', lineHeight: 1.8, paddingLeft: '1.2rem', margin: 0 }}>
            <li><b>Post a challenge</b> and it shows in the list for everyone on this page. Whoever presses <b>Play</b> first is your opponent.</li>
            <li><b>Challenge a friend</b> gives you a link to send by WhatsApp or Messenger. Only someone with the link can join.</li>
            <li>Tap a piece, then tap where it goes. Every move is checked, so nobody can cheat.</li>
            <li>Lost your connection or closed the page? Open it again on the same phone or computer and you're back in your game.</li>
            <li>Names are made from fixed words (press the dice for a new one), and there's no chat, so it's safe for kids.</li>
          </ul>
        </div>
        <div style={{ background: C.navy, borderRadius: 18, padding: '1.75rem 2rem', color: '#e2e8f0' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: C.gold, marginBottom: '0.5rem' }}>Made in Fiji by LvTS</div>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.35rem', color: '#fff', marginBottom: '0.75rem' }}>Built by LomaVata Tech Services</h2>
          <p style={{ lineHeight: 1.75, margin: '0 0 1.25rem' }}>
            LvTS Chess is made by LomaVata Tech Services in Raiwai, Suva. We build websites, online games and web apps,
            and repair PCs, laptops and PS5s. Want a game or a website like this for your school, club or business?
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <a {...pageLink('services', onNav)} style={{ ...btn('gold'), textDecoration: 'none' }}><Wrench size={16} /> See LvTS services</a>
            <a href={CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" style={{ ...btn(), textDecoration: 'none' }}><MessageCircle size={16} /> WhatsApp {CONTACT.whatsapp}</a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ====================== online ====================== */

type OnlineState = ReturnType<typeof useChessOnline>;

function Online({ online, name, reroll }: { online: OnlineState; name: string; reroll: () => void }) {
  const status = <LinkStatus link={online.link} available={online.available} />;
  const error = online.error && (
    <div role="alert" style={{ maxWidth: 560, margin: '0 auto 1rem', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', background: '#fff7ed', border: `1px solid ${C.orange}`, color: '#9a3412', borderRadius: 12, padding: '0.6rem 0.9rem' }}>
      <span>{online.error}</span>
      <button type="button" aria-label="Close" onClick={online.clearError} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9a3412' }}><X size={16} /></button>
    </div>
  );

  if (online.seat) {
    return <>{status}{error}{online.game?.code === online.seat.code
      ? <OnlineGame game={online.game} me={online.seat.color} online={online} />
      : <p style={{ textAlign: 'center', color: MUTED }}>Loading your game…</p>}</>;
  }

  if (online.invite) {
    const inv = online.invite;
    return (
      <>{status}{error}
        <div style={{ ...card, maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
          <Swords size={36} color={C.orange} />
          {inv.open ? (
            <>
              <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.3rem', color: C.navy, margin: '0.5rem 0' }}>{inv.name} challenged you!</h2>
              <p style={{ color: MUTED, marginBottom: '1rem' }}>You'll play <b>{sideName(inv.color)}</b>{inv.color === 'w' ? ' and move first' : ''}.</p>
              <NameChip name={name} reroll={reroll} />
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: '1rem' }}>
                <button type="button" onClick={() => online.join(inv.code, name)} style={btn('primary')} disabled={online.link !== 'open'}><Swords size={16} /> Accept and play</button>
                <button type="button" onClick={online.dismissInvite} style={btn()}>No thanks</button>
              </div>
            </>
          ) : (
            <>
              <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.3rem', color: C.navy, margin: '0.5rem 0' }}>That game already has two players</h2>
              <p style={{ color: MUTED, marginBottom: '1rem' }}>Someone got there first. Make your own challenge instead.</p>
              <button type="button" onClick={online.dismissInvite} style={btn('primary')}>See open challenges</button>
            </>
          )}
        </div>
      </>
    );
  }

  return <>{status}{error}<Lobby online={online} name={name} reroll={reroll} /></>;
}

function LinkStatus({ link, available }: { link: string; available: boolean }) {
  if (!available) return <p style={{ textAlign: 'center', color: '#b91c1c' }}>Online chess isn't set up on this copy of the site. Same screen still works.</p>;
  if (link === 'open') return null;
  return (
    <p role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', color: link === 'down' ? '#b45309' : MUTED, marginBottom: '1rem' }}>
      {link === 'down' ? <><WifiOff size={16} /> Can't reach the chess server. Trying again…</> : <><RefreshCw size={16} /> Connecting…</>}
    </p>
  );
}

function NameChip({ name, reroll }: { name: string; reroll: () => void }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0.35rem 0.4rem 0.35rem 0.9rem', borderRadius: 999, background: '#eef2ff', color: C.navy }}>
      <span style={{ fontSize: '0.85rem', color: MUTED }}>You're</span> <b>{name}</b>
      <button type="button" onClick={reroll} aria-label="Pick another name" title="Pick another name"
        style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 999, border: 'none', background: '#fff', cursor: 'pointer', color: C.blue }}>
        <Dices size={18} />
      </button>
    </div>
  );
}

function Lobby({ online, name, reroll }: { online: OnlineState; name: string; reroll: () => void }) {
  const [color, setColor] = useState<Side | 'random'>('random');
  const ready = online.link === 'open';
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', display: 'grid', gap: '1rem' }}>
      <div style={card}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.15rem', color: C.navy, margin: 0 }}>Start a game</h2>
          <NameChip name={name} reroll={reroll} />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: '1rem' }}>
          <span style={{ color: MUTED, fontSize: '0.9rem', marginRight: 4 }}>Play as</span>
          {(['w', 'b', 'random'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={color === c} onClick={() => setColor(c)} style={{ ...btn(color === c ? 'primary' : 'ghost'), padding: '0.4rem 0.9rem' }}>
              {c === 'random' ? 'Random' : sideName(c)}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" disabled={!ready} onClick={() => online.create(name, true, color)} style={{ ...btn('gold'), opacity: ready ? 1 : 0.5 }}><Swords size={16} /> Post a challenge</button>
          <button type="button" disabled={!ready} onClick={() => online.create(name, false, color)} style={{ ...btn(), opacity: ready ? 1 : 0.5 }}><Link2 size={16} /> Challenge a friend (get a link)</button>
        </div>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.75rem', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.15rem', color: C.navy, margin: 0 }}>Open challenges</h2>
          {ready && <span style={{ color: MUTED, fontSize: '0.85rem' }}>{online.online} {online.online === 1 ? 'person' : 'people'} on LvTS Chess now</span>}
        </div>
        {online.open.length === 0 ? (
          <p style={{ color: MUTED, margin: 0 }}>No open challenges right now. Post one, and it shows here for everyone who opens this page.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {online.open.map((g) => (
              <li key={g.code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '0.6rem 0.8rem', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <span style={{ color: C.navy }}>
                  <b>{g.name}</b> <span style={{ color: MUTED, fontSize: '0.88rem' }}>plays {sideName(g.color)} · you'd be {sideName(g.color === 'w' ? 'b' : 'w')}</span>
                </span>
                <button type="button" disabled={!ready} onClick={() => online.join(g.code, name)} style={btn('primary')}>Play</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function OnlineGame({ game, me, online }: { game: GameView; me: Side; online: OnlineState }) {
  const [flipped, setFlipped] = useState(me === 'b');
  const [pending, setPending] = useState<{ move: string; base: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

  // Show my move straight away, until the server's answer arrives.
  const played = useMemo(() => {
    const moves = pending && pending.base === game.moves.length ? [...game.moves, pending.move] : game.moves;
    return replay({ start: newGame(), moves }) ?? replay({ start: newGame(), moves: game.moves })!;
  }, [pending, game.moves]);
  const state = played.state;
  const waiting = !game.white || !game.black;
  const opp = me === 'w' ? game.black : game.white;
  const mine = me === 'w' ? game.white : game.black;
  const yourTurn = !waiting && !game.result && state.turn === me;
  const o = outcome(state, played.seen);
  const link = `${window.location.origin}${hrefFor('chess')}?game=${game.code}`;
  const top: Side = flipped ? 'w' : 'b';

  const send = (m: Move, promo: Promo) => {
    const text = moveText(m, promo);
    setPending({ move: text, base: game.moves.length });
    online.move(text);
  };

  let headline: ReactNode;
  if (waiting) headline = 'Waiting for your opponent to join…';
  else if (game.result) {
    const r = game.result;
    headline = r.winner === null ? `Draw: ${REASON_TEXT[r.reason] ?? r.reason}` : `${r.winner === me ? 'You won' : `${opp?.name ?? 'Your opponent'} won`} by ${REASON_TEXT[r.reason] ?? r.reason}!`;
  } else if (yourTurn) headline = !o.over && o.check ? 'Your move: you’re in check!' : 'Your move';
  else headline = `${opp?.name}'s move…`;

  const playerRow = (side: Side) => {
    const p = side === 'w' ? game.white : game.black;
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.4rem 0.2rem', color: C.navy }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 4, background: side === 'w' ? '#fff' : '#111', border: '1px solid #94a3b8' }} />
          <b>{p ? p.name : 'Waiting…'}</b>
          {side === me && <span style={{ color: MUTED, fontSize: '0.85rem' }}>(you)</span>}
        </span>
        {p && side !== me && (
          <span style={{ fontSize: '0.8rem', color: p.online ? '#16a34a' : '#b45309' }}>{p.online ? '● online' : '○ offline, waiting for them to come back'}</span>
        )}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: '1.25rem', justifyContent: 'center', alignItems: 'flex-start' }}>
      <div style={{ width: 'min(100%, 900px)' }}>
        {playerRow(top)}
        <ChessStage status={headline} moves={played.san.length} running={!waiting && !game.result}
          board={{ state, flipped, canMove: yourTurn ? me : null, lastMove: played.last, onMove: send }} />
        {playerRow(top === 'w' ? 'b' : 'w')}
      </div>

      <div style={{ flex: '1 1 260px', maxWidth: 900, display: 'grid', gap: '0.9rem' }}>
        <div style={{ ...card, background: yourTurn ? '#eff6ff' : '#fff', borderColor: yourTurn ? C.blue : '#e2e8f0' }}>
          <div style={{ fontWeight: 800, fontSize: '1.15rem', color: game.result ? C.orange : C.navy }}>{headline}</div>
          {!waiting && !game.result && game.drawOffer && (
            <p style={{ margin: '0.5rem 0 0', color: '#334155' }}>
              {game.drawOffer === me ? 'You offered a draw.' : <><b>{opp?.name}</b> offers a draw.</>}
            </p>
          )}
          {game.result && (game.rematch.w || game.rematch.b) && !game.next && (
            <p style={{ margin: '0.5rem 0 0', color: '#334155' }}>{game.rematch[me] ? 'You asked for a rematch. Waiting for them…' : <><b>{opp?.name}</b> wants a rematch!</>}</p>
          )}
        </div>

        {waiting && (
          <div style={card}>
            <p style={{ margin: '0 0 0.75rem', color: '#334155' }}>
              {game.public ? 'Your challenge is in the list for everyone on this page. You can also send this link:' : 'Send this link to your friend. When they open it, the game starts:'}
            </p>
            <div style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: '0.85rem', background: '#f1f5f9', borderRadius: 10, padding: '0.5rem 0.7rem', overflowWrap: 'anywhere', color: C.navy, marginBottom: '0.75rem' }}>{link}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" style={btn('primary')} onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {}); }}><Copy size={16} /> {copied ? 'Copied!' : 'Copy link'}</button>
              <a style={{ ...btn(), textDecoration: 'none' }} target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/?text=${encodeURIComponent(`${mine?.name ?? 'I'} challenged you to chess on the LvTS website! ${link}`)}`}>
                <MessageCircle size={16} /> Send on WhatsApp
              </a>
              <button type="button" style={btn('danger')} onClick={online.cancel}><X size={16} /> Cancel</button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {!waiting && !game.result && (confirmResign ? (
            <>
              <button type="button" style={btn('danger')} onClick={() => { setConfirmResign(false); online.resign(); }}><Flag size={16} /> Yes, resign</button>
              <button type="button" style={btn()} onClick={() => setConfirmResign(false)}>Keep playing</button>
            </>
          ) : (
            <>
              <button type="button" style={btn(game.drawOffer && game.drawOffer !== me ? 'gold' : 'ghost')} disabled={game.drawOffer === me} onClick={online.draw}>
                <Handshake size={16} /> {game.drawOffer && game.drawOffer !== me ? 'Accept draw' : 'Offer draw'}
              </button>
              <button type="button" style={btn()} onClick={() => setConfirmResign(true)}><Flag size={16} /> Resign</button>
            </>
          ))}
          {game.result && <button type="button" style={btn('gold')} disabled={game.rematch[me]} onClick={online.rematch}><RotateCcw size={16} /> {game.rematch[me] ? 'Rematch asked' : 'Rematch'}</button>}
          <button type="button" style={btn()} onClick={() => setFlipped((f) => !f)}><RefreshCw size={16} /> Flip board</button>
          {!waiting && <button type="button" style={btn()} onClick={online.leave}><LogOut size={16} /> {game.result ? 'Back to the lobby' : 'Lobby (game stays open)'}</button>}
        </div>

        <MoveList san={played.san} />
      </div>
    </div>
  );
}

function MoveList({ san: list }: { san: string[] }) {
  if (!list.length) return null;
  const pairs: [string, string | undefined][] = [];
  for (let i = 0; i < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
  return (
    <div style={{ ...card, padding: '0.9rem 1rem' }}>
      <div style={{ fontWeight: 700, color: C.navy, marginBottom: 6 }}>Moves</div>
      <ol style={{ margin: 0, paddingLeft: '2rem', maxHeight: 220, overflowY: 'auto', fontFamily: "'JetBrains Mono',monospace", fontSize: '0.88rem', color: '#334155', columns: pairs.length > 8 ? 2 : 1 }}>
        {pairs.map(([w, b], i) => <li key={i}>{w}{b ? `  ${b}` : ''}</li>)}
      </ol>
    </div>
  );
}

/* ====================== same screen ====================== */

interface LocalPos { state: ChessState; san: string; last: Move }

function LocalGame() {
  const [history, setHistory] = useState<LocalPos[]>([]);
  const [flipped, setFlipped] = useState(false);
  const state = history.length ? history[history.length - 1].state : newGame();
  const seen = useMemo(() => {
    const m = new Map<string, number>([[positionKey(newGame()), 1]]);
    for (const h of history) { const k = positionKey(h.state); m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  }, [history]);
  const o = outcome(state, seen);
  const who = sideName(state.turn);
  const status = o.over
    ? (o.winner ? `Checkmate: ${sideName(o.winner)} wins!` : `Draw: ${REASON_TEXT[o.reason]}`)
    : o.check ? `${who} to move: CHECK!` : `${who} to move`;

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', display: 'flex', flexWrap: 'wrap', gap: '1.25rem', justifyContent: 'center', alignItems: 'flex-start' }}>
      <div style={{ width: 'min(100%, 900px)' }}>
        <ChessStage status={status} moves={history.length} running={!o.over && history.length > 0}
          board={{
            state, flipped, canMove: o.over ? null : 'both', lastMove: history.at(-1)?.last ?? null,
            onMove: (m, promo) => setHistory((h) => [...h, { state: applyMove(state, m, promo), san: san(state, m, promo), last: m }]),
          }} />
      </div>
      <div style={{ flex: '1 1 260px', maxWidth: 900, display: 'grid', gap: '0.9rem' }}>
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: '1.15rem', color: o.over ? C.orange : o.check ? '#b45309' : C.navy }}>{status}</div>
          <p style={{ margin: '0.4rem 0 0', color: MUTED, fontSize: '0.9rem' }}>Two players, one screen: take turns tapping.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" style={btn('primary')} onClick={() => setHistory([])}><RotateCcw size={16} /> New game</button>
          <button type="button" style={btn()} disabled={!history.length} onClick={() => setHistory((h) => h.slice(0, -1))}><Undo2 size={16} /> Undo</button>
          <button type="button" style={btn()} onClick={() => setFlipped((f) => !f)}><RefreshCw size={16} /> Flip board</button>
        </div>
        <MoveList san={history.map((h) => h.san)} />
      </div>
    </div>
  );
}

