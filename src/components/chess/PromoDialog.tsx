import { PROMOS, type Promo, type Side } from '../../lib/chess';
import { C } from './colors';
import { PIECE_NAMES, glyph } from './picking';

// Which piece a pawn becomes when it reaches the far side.
export default function PromoDialog({ side, choose, cancel }: { side: Side; choose: (t: Promo) => void; cancel: () => void }) {
  return (
    <div role="dialog" aria-label="Promote to"
      style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(11,23,54,0.6)', borderRadius: 8, zIndex: 2 }}>
      <div style={{ background: C.navy, border: `2px solid ${C.gold}`, borderRadius: 12, padding: 16, textAlign: 'center', color: '#fff' }}>
        <div style={{ fontWeight: 700 }}>Promote to:</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          {PROMOS.map((t) => (
            <button key={t} type="button" aria-label={PIECE_NAMES[t]} onClick={() => choose(t)}
              style={{ width: 56, height: 56, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: 10, cursor: 'pointer', fontSize: 38, color: side === 'w' ? '#fff' : '#111', textShadow: side === 'w' ? '0 0 2px #000' : '0 0 2px #fff8' }}>
              {glyph(t)}
            </button>
          ))}
        </div>
        <button type="button" onClick={cancel} style={{ marginTop: 10, background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
      </div>
    </div>
  );
}
