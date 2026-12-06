import { useState } from 'react';
import {
  GLYPH, colorOf, findKing, inCheck, legalMoves,
  type ChessState, type Move, type Promo, type Side,
} from '../../lib/chess';

// Tap a piece, then tap where it goes: shared by the flat board and the 3D board.

export interface BoardProps {
  state: ChessState;
  /** Black at the bottom. */
  flipped: boolean;
  /** Which side the person here may move: one side online, both on one screen, none while waiting or watching. */
  canMove: Side | 'both' | null;
  lastMove: Move | null;
  onMove: (m: Move, promo: Promo) => void;
}

export const PIECE_NAMES: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

// "︎" asks for the plain text chess symbol, not an emoji picture (some phones draw ♟ as an emoji).
export const glyph = (t: keyof typeof GLYPH) => `${GLYPH[t]}︎`;

export function usePicking({ state, canMove, onMove }: BoardProps) {
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [promo, setPromo] = useState<Move | null>(null);

  // A selection from an older position (the other player moved) no longer counts.
  const mayMove = (side: Side) => canMove === 'both' || canMove === side;
  const sp = selected && state.b[selected[0]][selected[1]];
  const sel = selected && sp && colorOf(sp) === state.turn && mayMove(state.turn) ? selected : null;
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

  const choose = (t: Promo) => { const m = promo; setPromo(null); if (m) onMove(m, t); };
  return { sel, targets, checkKing, tap, promo, choose, cancelPromo: () => setPromo(null) };
}
