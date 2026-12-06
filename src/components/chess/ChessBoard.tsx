import { useState } from 'react';
import {
  GLYPH, PROMOS, colorOf, findKing, inCheck, legalMoves, typeOf,
  type ChessState, type Move, type Promo, type Side,
} from '../../lib/chess';
import { C } from './colors';

// The chess board: tap a piece, then tap where it goes. Used by the Chess page
// for both online games and same-screen games. Colours are the LvTS ones from
// the original LvTS Chess board.


// "︎" asks for the plain text chess symbol, not an emoji picture (some phones draw ♟ as an emoji).
const glyph = (t: keyof typeof GLYPH) => `${GLYPH[t]}︎`;

interface Props {
  state: ChessState;
  /** Black at the bottom. */
  flipped: boolean;
  /** Which side the person here may move: one side online, both on one screen, none while waiting or watching. */
  canMove: Side | 'both' | null;
  lastMove: Move | null;
  onMove: (m: Move, promo: Promo) => void;
}

export default function ChessBoard({ state, flipped, canMove, lastMove, onMove }: Props) {
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [promo, setPromo] = useState<Move | null>(null);

  // A selection from an older position (the other player moved) no longer counts.
  const mayMove = (side: Side) => canMove === 'both' || canMove === side;
  const sel = selected && state.b[selected[0]][selected[1]] && colorOf(state.b[selected[0]][selected[1]]) === state.turn && mayMove(state.turn) ? selected : null;
  const targets = sel ? legalMoves(state, sel[0], sel[1]) : [];
  const checkKing = inCheck(state.b, state.turn) ? findKing(state.b, state.turn) : null;

  function tap(r: number, c: number) {
    if (promo) return;
    const m = targets.find((t) => t.to[0] === r && t.to[1] === c);
    if (m) {
      setSelected(null);
      if (m.promo) setPromo(m); else onMove(m, 'Q');
      return;
    }
    const p = state.b[r][c];
    setSelected(p && colorOf(p) === state.turn && mayMove(state.turn) ? [r, c] : null);
  }

  const order = [0, 1, 2, 3, 4, 5, 6, 7];
  const rows = flipped ? [...order].reverse() : order;
  const cols = flipped ? [...order].reverse() : order;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div role="grid" aria-label="Chess board"
        style={{ width: '100%', aspectRatio: '1 / 1', display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gridTemplateRows: 'repeat(8, 1fr)', border: `3px solid ${C.gold}`, borderRadius: 8, overflow: 'hidden', boxShadow: '0 12px 32px rgba(11,23,54,0.35)', touchAction: 'manipulation', containerType: 'inline-size' }}>
        {rows.map((r) => cols.map((c) => {
          const p = state.b[r][c];
          const light = (r + c) % 2 === 0;
          const isSel = sel && sel[0] === r && sel[1] === c;
          const target = targets.some((t) => t.to[0] === r && t.to[1] === c);
          const isLast = lastMove && ((lastMove.from[0] === r && lastMove.from[1] === c) || (lastMove.to[0] === r && lastMove.to[1] === c));
          const isCheck = checkKing && checkKing[0] === r && checkKing[1] === c;
          const name = `${'abcdefgh'[c]}${8 - r}`;
          return (
            <button key={name} type="button" role="gridcell" onClick={() => tap(r, c)}
              aria-label={`${name}${p ? `, ${p[0] === 'w' ? 'white' : 'black'} ${PIECE_NAMES[typeOf(p)!]}` : ''}${target ? ', can move here' : ''}`}
              style={{
                position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', padding: 0, margin: 0,
                background: isSel ? C.pick : isLast ? `linear-gradient(${C.last}, ${C.last}), ${light ? C.light : C.dark}` : light ? C.light : C.dark,
                cursor: 'pointer', fontSize: 'min(10cqi, 46px)', lineHeight: 1, userSelect: 'none', fontFamily: '"Segoe UI Symbol","Noto Sans Symbols 2","DejaVu Sans",system-ui,sans-serif',
              }}>
              {isCheck && <span style={{ position: 'absolute', inset: 0, background: C.check, opacity: 0.55 }} />}
              {target && !p && <span style={{ position: 'absolute', width: '30%', height: '30%', borderRadius: '50%', background: C.move }} />}
              {target && p && <span style={{ position: 'absolute', inset: '6%', borderRadius: '50%', border: `4px solid ${C.take}` }} />}
              {p && (
                <span aria-hidden="true" style={{
                  position: 'relative', pointerEvents: 'none',
                  color: p[0] === 'w' ? '#fff' : '#111',
                  textShadow: p[0] === 'w' ? '0 1px 1px #0006, 0 0 2px #000, 0 0 1px #000' : '0 1px 1px #fff4',
                }}>{glyph(typeOf(p)!)}</span>
              )}
              {c === (flipped ? 7 : 0) && <i style={{ position: 'absolute', left: 3, top: 1, fontSize: 10, fontWeight: 700, fontStyle: 'normal', opacity: 0.55, color: light ? C.navy : '#fff' }}>{8 - r}</i>}
              {r === (flipped ? 0 : 7) && <i style={{ position: 'absolute', right: 3, bottom: 1, fontSize: 10, fontWeight: 700, fontStyle: 'normal', opacity: 0.55, color: light ? C.navy : '#fff' }}>{'abcdefgh'[c]}</i>}
            </button>
          );
        }))}
      </div>

      {promo && (
        <div role="dialog" aria-label="Promote to"
          style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(11,23,54,0.6)', borderRadius: 8 }}>
          <div style={{ background: C.navy, border: `2px solid ${C.gold}`, borderRadius: 12, padding: 16, textAlign: 'center', color: '#fff' }}>
            <div style={{ fontWeight: 700 }}>Promote to:</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
              {PROMOS.map((t) => (
                <button key={t} type="button" aria-label={PIECE_NAMES[t]} onClick={() => { const m = promo; setPromo(null); onMove(m, t); }}
                  style={{ width: 56, height: 56, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 10, cursor: 'pointer', fontSize: 38, color: state.turn === 'w' ? '#fff' : '#111', textShadow: state.turn === 'w' ? '0 0 2px #000' : '0 0 2px #fff8' }}>
                  {glyph(t)}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPromo(null)} style={{ marginTop: 10, background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

const PIECE_NAMES: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };
