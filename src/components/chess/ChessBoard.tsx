import { typeOf } from '../../lib/chess';
import { C } from './colors';
import { PIECE_NAMES, glyph, usePicking, type BoardProps } from './picking';
import PromoDialog from './PromoDialog';

// The flat chess board: tap a piece, then tap where it goes. The Chess page
// shows the 3D board by default and this one when 3D is off or can't run.
// Colours are the LvTS ones from the original LvTS Chess board.

export default function ChessBoard(props: BoardProps) {
  const { state, flipped, lastMove } = props;
  const { sel, targets, checkKing, tap, promo, choose, cancelPromo } = usePicking(props);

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

      {promo && <PromoDialog side={state.turn} choose={choose} cancel={cancelPromo} />}
    </div>
  );
}

