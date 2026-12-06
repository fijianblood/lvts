import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { Box, Square } from 'lucide-react';
import ChessBoard from './ChessBoard';
import { canDraw3D } from './board3d';
import type { BoardProps } from './picking';
import { CONTACT } from '../../data/contact';

// The chess "stage": a night sky with the LvTS badge, whose move it is, a clock
// for the current move and the move count above the board, and how to reach
// LvTS below it. The board is 3D unless the visitor turns 3D off (remembered)
// or the browser can't draw it.

const ChessBoard3D = lazy(() => import('./ChessBoard3D'));
const KEY = 'lvts-chess-3d';

// Stars, placed the same way every time.
function stars(count: number, seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const a = 0.35 + rnd() * 0.65;
    out.push(`${(rnd() * 100).toFixed(2)}% ${(rnd() * 100).toFixed(2)}%, rgba(255,255,255,${a.toFixed(2)}) 0 ${rnd() < 0.15 ? 1.6 : 0.9}px, transparent ${rnd() < 0.15 ? 2.4 : 1.6}px`);
  }
  return out.map((p) => `radial-gradient(circle at ${p})`).join(',');
}
const SKY = `${stars(70, 7)}, radial-gradient(ellipse at 50% 20%, #1d2552 0%, #0d1230 55%, #070a1c 100%)`;

const mono = "'JetBrains Mono',ui-monospace,monospace";

function Clock({ running }: { running: boolean }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return <span title="Time on this move">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>;
}

export default function ChessStage({ board, status, moves, running }: {
  board: BoardProps;
  status: ReactNode;
  /** Moves played so far (both sides). */
  moves: number;
  /** The clock runs while the game is on. */
  running: boolean;
}) {
  const [want3d, setWant3d] = useState(() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } });
  const [can3d, setCan3d] = useState(canDraw3D);
  const on3d = want3d && can3d;
  const fail = useCallback(() => setCan3d(false), []);
  const toggle = () => {
    const next = !want3d;
    setWant3d(next);
    try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* private browsing: just this visit */ }
  };

  return (
    <div style={{ position: 'relative', borderRadius: 18, overflow: 'hidden', background: SKY, color: '#e8ecf8', boxShadow: '0 18px 44px rgba(7,10,28,0.45)', padding: '0.8rem clamp(0.6rem,2.5vw,1.4rem) 0.7rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 8, fontFamily: mono, fontSize: 'clamp(0.8rem,2.4vw,1.15rem)' }}>
        <div role="status" aria-live="polite" style={{ fontWeight: 600, minWidth: 0 }}>{status}</div>
        <div style={{ fontSize: '1.15em', fontWeight: 700, color: '#fff' }}><Clock key={moves} running={running} /></div>
        <div style={{ textAlign: 'right', color: '#8fb1ff' }}>Move {Math.ceil(moves / 2)}</div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', margin: '0.6rem 0 0.2rem' }}>
        <img src={`${import.meta.env.BASE_URL}logo.jpg`} alt="LomaVata Tech Services" width={1024} height={303}
          style={{ width: 'clamp(120px,26%,210px)', height: 'auto', background: '#fff', borderRadius: 12, padding: '6px 12px', boxShadow: '0 4px 18px rgba(0,0,0,0.35)' }} />
      </div>

      <div style={{ position: 'relative', margin: '0 auto', maxWidth: on3d ? undefined : 560, padding: on3d ? 0 : '0.8rem 0' }}>
        {on3d
          ? <Suspense fallback={<div style={{ aspectRatio: '1.15 / 1' }} />}><ChessBoard3D {...board} onFail={fail} /></Suspense>
          : <ChessBoard {...board} />}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: '0.25rem 0.9rem', fontFamily: mono, fontSize: 'clamp(0.68rem,1.8vw,0.85rem)', color: '#cfd6ea', marginTop: '0.3rem' }}>
        <span>LomaVata Tech Services</span>
        <a href={CONTACT.phoneHref} style={{ color: 'inherit' }}>Call {CONTACT.phone}</a>
        <span>fijianblood.github.io/lvts</span>
        <span>TikTok @fijianblood8</span>
        <span>FB @lvtsfiji</span>
      </div>

      {can3d && (
        <button type="button" onClick={toggle} aria-pressed={on3d} title={on3d ? 'Show the flat board' : 'Show the 3D board'}
          style={{ position: 'absolute', top: '3.1rem', right: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0.35rem 0.7rem', borderRadius: 999, border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.08)', color: '#fff', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
          {on3d ? <><Square size={14} /> Flat</> : <><Box size={14} /> 3D</>}
        </button>
      )}
    </div>
  );
}
