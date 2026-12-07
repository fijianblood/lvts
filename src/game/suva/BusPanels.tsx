// The bus parts of the Drive Suva screen: the vehicle picker, and the bus bay's paint panel
// (hint while you line up, the paint menu with a live preview, the job's progress).
import { useEffect, useMemo, useRef, useState } from 'react';
import { BUS_DIMS, CUSTOM_ARTS, CUSTOM_DEFAULT, LIVERIES, RIDES, cleanPaint, paintFor, type Art, type BodyKind, type BusPaint } from './buses.ts';
import { drawSide, sideSize } from './busLivery.ts';
import type { PaintUi } from './engine.ts';

/** Pick what to drive. */
export function VehiclePicker({ current, onPick, onClose }: { current: string; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <div className="sv-sheet" role="dialog" aria-label="Choose a vehicle">
      <div className="sv-sheet-top">
        <h3>What do you want to drive?</h3>
        <button type="button" className="sv-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="sv-muted sv-ridenote">Buses are slower to get going and wide on the corners. Drive one to the <b>BUS BAY</b> at Monsta Autocare and give it a new paint job. You can also press <kbd>B</kbd> to change vehicle while you drive.</p>
      <div className="sv-rides">
        {RIDES.map((r) => (
          <button key={r.id} type="button" className={`sv-ride ${r.id === current ? 'on' : ''}`} onClick={() => onPick(r.id)}>
            <span className="sv-ride-e">{r.emoji}</span>
            <b>{r.name}</b>
            <small>{r.blurb}</small>
            {r.id === current && <i>driving</i>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A picture of the bus's left side in the paint being chosen, drawn the same way the 3D bus is. */
function Preview({ paint, kind }: { paint: BusPaint; kind: BodyKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const len = BUS_DIMS[kind].length;
  const size = useMemo(() => sideSize(len, 720), [len]);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    g.clearRect(0, 0, c.width, c.height);
    drawSide(g, c.width, c.height, paint, len, 'left', kind === 'coach');
  }, [paint, len, kind]);
  return <canvas ref={ref} width={size.w} height={size.h} className="sv-prev" aria-label={`Preview of the bus: ${paint.name || 'no name'}`} role="img" />;
}

const COLOURS: { key: 'body' | 'accent' | 'trim' | 'roof'; label: string }[] = [
  { key: 'body', label: 'Body' },
  { key: 'accent', label: 'Stripe' },
  { key: 'trim', label: 'Trim' },
  { key: 'roof', label: 'Roof' },
];
const ART_NAMES: Partial<Record<Art, string>> = Object.fromEntries(CUSTOM_ARTS.map((a) => [a.id, a.name]));

function PaintMenu({ kind, start, onStart, onClose }: { kind: BodyKind; start: BusPaint; onStart: (p: BusPaint) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<BusPaint>(start);
  const set = (patch: Partial<BusPaint>) => setDraft((d) => ({ ...d, ...patch }));
  const own = draft.livery === 'custom';
  const clean = cleanPaint(draft, CUSTOM_DEFAULT);
  return (
    <div className="sv-paint" role="dialog" aria-label="Paint your bus">
      <div className="sv-paint-top">
        <b>🎨 Bus bay</b>
        <button type="button" className="sv-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <Preview paint={clean} kind={kind} />
      <div className="sv-liveries" role="group" aria-label="Colour schemes">
        {LIVERIES.map((l) => (
          <button key={l.id} type="button" className={draft.livery === l.id ? 'on' : ''} onClick={() => setDraft(paintFor(l.id))} title={l.blurb}>
            <i style={{ background: `linear-gradient(135deg, ${l.paint.body} 50%, ${l.paint.accent} 50%)` }} />
            {l.name}
          </button>
        ))}
        <button type="button" className={own ? 'on' : ''} onClick={() => setDraft({ ...cleanPaint({ ...CUSTOM_DEFAULT, name: draft.name, dest: draft.dest, plate: draft.plate }, CUSTOM_DEFAULT) })}>
          <i style={{ background: `linear-gradient(135deg, ${CUSTOM_DEFAULT.body} 50%, ${CUSTOM_DEFAULT.accent} 50%)` }} />
          Make my own
        </button>
      </div>
      {own && (
        <div className="sv-own">
          <div className="sv-arts" role="group" aria-label="Pattern">
            {CUSTOM_ARTS.map((a) => <button key={a.id} type="button" className={draft.art === a.id ? 'on' : ''} onClick={() => set({ art: a.id })}>{ART_NAMES[a.id] ?? a.id}</button>)}
          </div>
          <div className="sv-cols">
            {COLOURS.map((c) => (
              <label key={c.key}><span>{c.label}</span><input type="color" value={clean[c.key]} onChange={(e) => set({ [c.key]: e.target.value })} /></label>
            ))}
          </div>
        </div>
      )}
      <div className="sv-words">
        <label><span>Name on the sides</span><input type="text" value={draft.name} maxLength={24} onChange={(e) => set({ name: e.target.value })} autoComplete="off" spellCheck={false} /></label>
        <label><span>Front board</span><input type="text" value={draft.dest} maxLength={14} onChange={(e) => set({ dest: e.target.value })} autoComplete="off" spellCheck={false} /></label>
        <label><span>Plate</span><input type="text" value={draft.plate} maxLength={8} onChange={(e) => set({ plate: e.target.value })} autoComplete="off" spellCheck={false} /></label>
      </div>
      <p className="sv-muted sv-paint-note">Capital letters, numbers and a few marks only. The schemes are drawn from the real buses; the plates are made up.</p>
      <div className="sv-paint-go">
        <button type="button" className="go" onClick={() => onStart(clean)}>🎨 Start the paint job</button>
        <button type="button" className="sv-ghost" onClick={onClose}>Not now</button>
      </div>
    </div>
  );
}

/** What the bus bay shows: a hint while you line up, the menu, the job and the finished banner. */
export function PaintPanel({ paint, touch, kind, current, onStart, onClose, onOpen }: {
  paint: PaintUi;
  touch: boolean;
  kind: BodyKind | null;
  current: () => BusPaint | null;
  onStart: (p: BusPaint) => void;
  onClose: () => void;
  onOpen: () => void;
}) {
  if (paint.mode === 'near') return <div className="sv-wash sv-hint" role="status"><span>🚌 {paint.hint}</span></div>;
  if (paint.mode === 'ready') {
    return (
      <div className="sv-wash">
        <b>🚌 In the bus bay</b>
        <span>Stopped on the mark. Give this bus a new paint job.</span>
        <button type="button" className="go" onClick={onOpen}>{touch ? 'Paint this bus' : 'Press E to paint this bus'}</button>
      </div>
    );
  }
  if (paint.mode === 'menu' && kind) {
    const start = current();
    if (start) return <PaintMenu kind={kind} start={start} onStart={onStart} onClose={onClose} />;
  }
  if (paint.mode === 'run') {
    return (
      <div className="sv-wash" role="status">
        <b>🎨 Paint job</b>
        <span>{paint.label}…</span>
        <div className="sv-bar" role="progressbar" aria-valuenow={Math.round(paint.progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.round(paint.progress * 100)}%` }} /></div>
        <small>{touch ? 'Tap 🎨 to stop' : 'Press E or Esc to stop'}</small>
      </div>
    );
  }
  if (paint.mode === 'done') return <div className="sv-wash sv-wash-done" role="status"><b>🎨 New paint: done!</b><span>Drive out whenever you’re ready.</span></div>;
  return null;
}

export const BUS_CSS = `
.sv-ridenote { margin: 0 14px 6px; font-size: 0.84rem; } .sv-ridenote kbd { background: #e2e8f0; border-radius: 4px; padding: 0 5px; }
.sv-rides { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; padding: 6px 14px 14px; }
.sv-ride { position: relative; text-align: left; background: #f1f5f9; border: 2px solid transparent; border-radius: 14px; padding: 10px 12px; font: inherit; cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
.sv-ride:hover { background: #e0e7ff; } .sv-ride.on { border-color: #2563eb; background: #dbeafe; }
.sv-ride-e { font-size: 1.6rem; } .sv-ride small { color: #475569; } .sv-ride i { position: absolute; top: 8px; right: 10px; font-style: normal; font-size: 0.7rem; font-weight: 700; color: #1d4ed8; text-transform: uppercase; }
.sv-hint { background: rgba(15,23,42,0.8); padding: 8px 16px; min-width: 0; }
.sv-root { container-type: size; container-name: sv; }
.sv-paint { position: absolute; left: 50%; bottom: 62px; transform: translateX(-50%); width: min(94%, 660px); max-height: calc(100% - 90px); overflow: auto; background: rgba(15,23,42,0.94); color: #fff; padding: 12px 16px 14px; border-radius: 18px; box-shadow: 0 14px 40px rgba(15,23,42,0.5); display: flex; flex-direction: column; gap: 9px; z-index: 12; touch-action: pan-y; }
.sv-paint-top { display: flex; justify-content: space-between; align-items: center; font-size: 1.05rem; }
.sv-paint .sv-x { background: rgba(255,255,255,0.14); color: #fff; width: 32px; height: 32px; border-radius: 10px; }
.sv-prev { width: 100%; height: auto; border-radius: 10px; background: #5a6068; display: block; }
.sv-liveries, .sv-arts { display: flex; flex-wrap: wrap; gap: 6px; }
.sv-liveries button, .sv-arts button { font: inherit; font-size: 0.8rem; font-weight: 700; border: 2px solid transparent; background: rgba(255,255,255,0.12); color: #fff; border-radius: 999px; padding: 5px 12px 5px 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.sv-arts button { padding: 5px 12px; }
.sv-liveries button.on, .sv-arts button.on { border-color: #fbbf24; background: rgba(251,191,36,0.2); }
.sv-liveries i { width: 18px; height: 18px; border-radius: 50%; display: inline-block; border: 2px solid #fff; }
.sv-own { display: flex; flex-direction: column; gap: 8px; }
.sv-cols { display: flex; flex-wrap: wrap; gap: 8px 14px; }
.sv-cols label, .sv-words label { display: flex; flex-direction: column; gap: 2px; font-size: 0.74rem; opacity: 0.95; }
.sv-cols input[type=color] { width: 54px; height: 34px; border: 2px solid #fff; border-radius: 8px; background: none; padding: 0; cursor: pointer; }
.sv-words { display: grid; grid-template-columns: 2fr 1.2fr 1fr; gap: 8px; }
.sv-words input { font: inherit; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; background: #fff; color: #0f172a; border: 0; border-radius: 8px; padding: 7px 9px; min-width: 0; width: 100%; box-sizing: border-box; }
.sv-paint-note { margin: 0; font-size: 0.72rem; color: #cbd5e1; }
.sv-paint-go { display: flex; gap: 8px; flex-wrap: wrap; position: sticky; bottom: -14px; margin: 0 -16px -14px; padding: 8px 16px 14px; background: linear-gradient(to bottom, rgba(15,23,42,0), rgba(15,23,42,0.97) 28%); }
.sv-paint-go .go { background: linear-gradient(135deg,#db2777,#f59e0b); color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; font: inherit; font-weight: 800; cursor: pointer; }
.sv-ghost { background: rgba(255,255,255,0.14); color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font: inherit; font-weight: 700; cursor: pointer; }
@container sv (max-width: 760px) { .sv-paint { bottom: 8px; max-height: 66%; } .sv-words { grid-template-columns: 1fr 1fr; } .sv-words label:first-child { grid-column: 1 / -1; } }
/* wide screens: the panel stands at the side, so the bus stays in view while you choose */
@container sv (min-width: 820px) and (min-aspect-ratio: 5/4) { .sv-paint { left: auto; right: 12px; top: 12px; bottom: 12px; transform: none; width: 400px; max-height: none; } .sv-words { grid-template-columns: 1fr 1fr; } .sv-words label:first-child { grid-column: 1 / -1; } }
`;
