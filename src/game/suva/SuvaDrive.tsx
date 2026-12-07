// Drive around Suva: the 3D view, the street-name sign, the minimap, the car wash and
// bus bay panels, the map with search and places to stay, and the photos and videos.
// Opened from the Noqublox start card (HouseGame.tsx), loaded only when someone asks.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SuvaData, type DecodedOverview } from './data.ts';
import { SuvaEngine, type Hud, type PaintUi, type WashUi } from './engine.ts';
import { BUS_CSS, PaintPanel, VehiclePicker } from './BusPanels.tsx';
import { rideById, type BodyKind } from './buses.ts';
import { drawMap, type MapSpot } from './mapDraw.ts';
import { km } from './search.ts';
import { SERVICES } from './carWash.ts';
import { MEDIA, SPOTS, mediaUrl, spotById } from './spots.ts';
import { ATTRIBUTION, ATTRIBUTION_URL, type Places } from './format.ts';
import type { Side } from './raiwaiLink.ts';

const SuvaMap = lazy(() => import('./SuvaMap.tsx'));
const BASE = import.meta.env.BASE_URL;

type Panel = null | 'map' | 'stay' | 'photos' | 'ride';

export interface SuvaDriveProps {
  /** Start at one of the spots (spots.ts), e.g. "monsta-autocare". */
  spot?: string;
  /** Start in this vehicle (buses.ts), e.g. "nasese" for the Nasese bus. */
  ride?: string;
  /** Start just outside Raiwai's gate, still going (you drove out of the hand-built Raiwai). */
  arrive?: { side: Side; speed: number };
  touch: boolean;
  onClose: () => void;
  /** You drove into the gate to Raiwai: swap to the hand-built Raiwai (raiwaiLink.ts). */
  onRaiwai?: (info: { side: Side; ride: string; speed: number }) => void;
}

export default function SuvaDrive({ spot, ride, arrive, touch, onClose, onRaiwai }: SuvaDriveProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SuvaEngine | null>(null);
  const dataRef = useRef<SuvaData | null>(null);
  const [data, setData] = useState<SuvaData | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [hud, setHud] = useState<Hud | null>(null);
  const [wash, setWash] = useState<WashUi | null>(null);
  const [paint, setPaint] = useState<PaintUi | null>(null);
  const [rideId, setRideId] = useState(ride && rideById(ride) ? ride : 'car');
  const [busKind, setBusKind] = useState<BodyKind | null>(null);
  const [toast, setToast] = useState('');
  const [view, setView] = useState<'chase' | 'high'>('chase');
  const [panel, setPanel] = useState<Panel>(null);
  const [overview, setOverview] = useState<DecodedOverview | null>(null);
  const [places, setPlaces] = useState<Places | null>(null);
  const [galleryFor, setGalleryFor] = useState<string | null>(spot ?? null);
  const [spotPoints, setSpotPoints] = useState<MapSpot[]>([]);
  const toastTimer = useRef(0);
  const overviewRef = useRef<DecodedOverview | null>(null);
  const hudRef = useRef<Hud | null>(null);
  // read when the engine opens (and again on a retry), not a reason to rebuild it
  const arriveRef = useRef(arrive);
  const onRaiwaiRef = useRef(onRaiwai);
  useEffect(() => { onRaiwaiRef.current = onRaiwai; }, [onRaiwai]);

  const say = useCallback((t: string) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 4200);
  }, []);

  // open the map files, then the engine
  useEffect(() => {
    let dead = false;
    let engine: SuvaEngine | null = null;
    SuvaData.open(`${BASE}osm/suva/`)
      .then((d) => {
        if (dead || !stageRef.current) return;
        dataRef.current = d;
        setData(d);
        try {
          engine = new SuvaEngine(stageRef.current, d, {
            onHud: (h) => { hudRef.current = h; setHud(h); },
            onWash: (w) => setWash(w),
            onPaint: setPaint,
            onRide: (id, kind) => { setRideId(id); setBusKind(kind); },
            onToast: say,
            onView: setView,
            onRaiwai: (info) => onRaiwaiRef.current?.(info),
          }, { touch, ...(spot ? { spot } : {}), ...(ride ? { ride } : {}), ...(arriveRef.current ? { arrive: arriveRef.current } : {}) });
        } catch {
          setError('3D isn’t available in this browser. Try an up-to-date Chrome, Safari or Firefox.');
          return;
        }
        engineRef.current = engine;
        setSpotPoints(engine.spots.map((p) => ({ id: p.spot.id, name: p.spot.name, emoji: p.spot.emoji, x: p.x, z: p.z, ...(p.spot.approx ? { approx: true } : {}) })));
        if (import.meta.env.DEV) (window as unknown as { __suva?: unknown }).__suva = engine;
        void d.overview().then((o) => { overviewRef.current = o; setOverview(o); }).catch(() => { /* the map falls back to the coast and tiles */ });
        void d.places().then(setPlaces).catch(() => { /* search just stays off */ });
      })
      .catch(() => { if (!dead) setError('Couldn’t load the map of Suva. Check your connection and try again.'); });
    return () => {
      dead = true;
      window.clearTimeout(toastTimer.current);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [attempt, spot, ride, touch, say]);

  // the minimap in the corner: roads round the car, nose up
  useEffect(() => {
    const c = miniRef.current;
    const d = dataRef.current;
    if (!c || !d || !hud) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const W = c.width;
    drawMap(ctx, W, W, { cx: hud.x, cz: hud.z, mpp: 2.6, rot: hud.yaw }, d, overviewRef.current, {
      car: { x: hud.x, z: hud.z, yaw: hud.yaw }, spots: spotPoints, stays: [], names: false, tiles: true, small: true,
    });
  }, [hud, spotPoints]);

  // panels pause the 3D view
  useEffect(() => {
    engineRef.current?.setRunning(panel === null);
    if (panel) engineRef.current?.setTouch(0, 0, false);
  }, [panel, data]);

  // M for the map, G for the photos, Esc closes a panel
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select') || e.repeat) return;
      if (e.code === 'KeyM') setPanel((p) => (p === 'map' ? null : 'map'));
      else if (e.code === 'KeyG') setPanel((p) => (p === 'photos' ? null : 'photos'));
      else if (e.code === 'Escape') setPanel((p) => (p ? null : p));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const goSpot = useCallback((id: string) => {
    engineRef.current?.goToSpot(id);
    setPanel(null);
  }, []);
  const goPoint = useCallback((x: number, z: number) => {
    engineRef.current?.goTo(x, z);
    setPanel(null);
  }, []);

  const nearSpot = useMemo(() => {
    if (!hud) return null;
    let best: { id: string; d: number } | null = null;
    for (const s of spotPoints) {
      const d = Math.hypot(s.x - hud.x, s.z - hud.z);
      if (d < 320 && (!best || d < best.d)) best = { id: s.id, d };
    }
    return best;
  }, [hud, spotPoints]);

  const media = useMemo(() => (galleryFor ? MEDIA.filter((m) => m.spot === galleryFor) : MEDIA), [galleryFor]);

  return (
    <div className="sv-root">
      <div ref={stageRef} className="sv-stage" />

      {!hud && !error && <div className="sv-loading"><div className="sv-spin" /><p>Loading Suva from OpenStreetMap…</p></div>}
      {hud?.loading && <div className="sv-loading sv-loading-soft"><div className="sv-spin" /><p>Loading the streets here…</p></div>}
      {error && (
        <div className="sv-loading">
          <p>{error}</p>
          <div className="sv-btns"><button type="button" onClick={() => { setError(''); setAttempt((n) => n + 1); }}>Try again</button><button type="button" onClick={onClose}>Back</button></div>
        </div>
      )}

      {hud && (
        <>
          {/* the street sign: the name is OpenStreetMap's */}
          <div className="sv-hud-tl">
            <div className="sv-street" aria-live="polite">
              <b>{hud.street ?? 'No named road here'}</b>
              <small>{[hud.suburb, hud.roadClass && hud.street ? hud.roadClass : null].filter(Boolean).join(' · ') || 'Suva'}</small>
            </div>
            {hud.nearby.length > 0 && (
              <ul className="sv-near" aria-label="Nearby">
                {hud.nearby.slice(0, 3).map((n) => <li key={n.name + n.d}><span>{n.emoji}</span> {n.name} <small>{km(n.d)}</small></li>)}
              </ul>
            )}
          </div>

          <div className="sv-hud-tr" style={paint?.mode === 'menu' ? { display: 'none' } : undefined}>
            <canvas ref={miniRef} width={150} height={150} className="sv-mini" aria-hidden />
            <div className="sv-icons">
              <button type="button" onClick={() => setPanel('map')} aria-label="Map and search (M)" title="Map and search (M)">🗺️</button>
              <button type="button" onClick={() => setPanel('stay')} aria-label="Places to stay" title="Places to stay">🛏️</button>
              <button type="button" onClick={() => setPanel('ride')} aria-label="Choose a vehicle (B)" title="Choose a vehicle (B)">{rideById(rideId)?.emoji ?? '🚗'}</button>
              <button type="button" onClick={() => { setGalleryFor(nearSpot?.id ?? null); setPanel('photos'); }} aria-label="Photos and videos (G)" title="Photos and videos (G)">🖼️</button>
              <button type="button" onClick={() => engineRef.current?.setView(view === 'chase' ? 'high' : 'chase')} aria-label="Change the view (V)" title="Change the view (V)">{view === 'chase' ? '🛰️' : rideById(rideId)?.emoji ?? '🚗'}</button>
              <button type="button" onClick={onClose} aria-label="Back to Noqublox" title="Back to Noqublox">✕</button>
            </div>
          </div>

          <div className="sv-hud-bl">
            {hud.stay && !wash && !paint && <div className="sv-pill sv-stay-pill">🛏️ Nearest place to stay: <b>{hud.stay.name}</b> · {km(hud.stay.d)}</div>}
            <div className="sv-pill sv-gauges">
              <span className="sv-kmh"><b>{hud.kmh}</b> km/h</span>
              <span title="How dirty your vehicle is. Monsta Autocare can fix that." className="sv-dirt"><i style={{ width: `${Math.round(hud.dirt * 100)}%` }} /></span>
              <small>{hud.washes ? `${hud.washes} wash${hud.washes === 1 ? '' : 'es'}` : 'dirt'}</small>
            </div>
          </div>

          {!touch && !wash && !paint && !panel && (
            <div className="sv-keys" aria-hidden>
              <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive</span><span><kbd>Shift</kbd> fast</span><span><kbd>Space</kbd> brake</span><span><kbd>B</kbd> car or bus</span><span><kbd>V</kbd> view</span><span><kbd>M</kbd> map</span><span><kbd>R</kbd> start over</span>
            </div>
          )}

          {nearSpot && !wash && !paint && spotById(nearSpot.id) && (
            <button type="button" className="sv-spot-chip" onClick={() => { setGalleryFor(nearSpot.id); setPanel('photos'); }}>
              {spotById(nearSpot.id)!.emoji} {spotById(nearSpot.id)!.name} · {km(nearSpot.d)} · photos
            </button>
          )}

          {paint && <PaintPanel paint={paint} touch={touch} kind={busKind} current={() => engineRef.current?.currentPaint() ?? null} onStart={(p) => engineRef.current?.startPaint(p)} onClose={() => engineRef.current?.interact()} onOpen={() => engineRef.current?.interact()} />}
          {wash && <WashPanel wash={wash} touch={touch} onPick={(id) => engineRef.current?.startWash(id)} onClose={() => engineRef.current?.interact()} />}
          {toast && <div className="sv-toast" role="status">{toast}</div>}

          {touch && <Pad engine={engineRef} action={wash?.mode === 'ready' ? '🧽' : paint?.mode === 'ready' || paint?.mode === 'run' ? '🎨' : null} />}

          <a className="sv-attrib" href={ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer">{ATTRIBUTION}</a>
        </>
      )}

      {panel === 'ride' && (
        <VehiclePicker current={rideId} onPick={(id) => { engineRef.current?.setRide(id); setPanel(null); }} onClose={() => setPanel(null)} />
      )}

      {panel === 'photos' && (
        <div className="sv-sheet" role="dialog" aria-label="Photos and videos">
          <div className="sv-sheet-top">
            <h3>Photos and videos</h3>
            <button type="button" className="sv-x" onClick={() => setPanel(null)} aria-label="Close">✕</button>
          </div>
          <div className="sv-chips">
            <button type="button" className={galleryFor === null ? 'on' : ''} onClick={() => setGalleryFor(null)}>All</button>
            {SPOTS.map((s) => <button key={s.id} type="button" className={galleryFor === s.id ? 'on' : ''} onClick={() => setGalleryFor(s.id)}>{s.emoji} {s.name}</button>)}
          </div>
          {galleryFor && spotById(galleryFor) && (
            <div className="sv-spot-card">
              <p>{spotById(galleryFor)!.blurb}</p>
              {spotById(galleryFor)!.approx && <small>The pin is placed by eye, so it may be a few metres off.</small>}
              <button type="button" className="go" onClick={() => goSpot(galleryFor)}>🚗 Drive there</button>
            </div>
          )}
          <div className="sv-media">
            {media.map((m) => (
              <figure key={m.id}>
                {m.kind === 'video'
                  ? <video src={mediaUrl(BASE, m.file)} {...(m.poster ? { poster: mediaUrl(BASE, m.poster) } : {})} controls playsInline preload="none" />
                  : <a href={mediaUrl(BASE, m.file)} target="_blank" rel="noopener noreferrer"><img src={mediaUrl(BASE, m.file)} alt={m.title} loading="lazy" decoding="async" /></a>}
                <figcaption><b>{m.title}</b>{m.caption}{m.taken && <small> · {m.taken}</small>}</figcaption>
              </figure>
            ))}
            {!media.length && <p className="sv-muted">Nothing here yet. New photos and videos are added as they come in.</p>}
          </div>
        </div>
      )}

      {(panel === 'map' || panel === 'stay') && data && hud && (
        <Suspense fallback={<div className="sv-loading"><div className="sv-spin" /><p>Opening the map…</p></div>}>
          <SuvaMap data={data} overview={overview} places={places} car={{ x: hud.x, z: hud.z, yaw: hud.yaw }} spots={spotPoints} tab={panel === 'stay' ? 'stay' : 'search'} onDrive={goPoint} onSpot={goSpot} onClose={() => setPanel(null)} />
        </Suspense>
      )}

      <style>{SV_CSS}{BUS_CSS}</style>
    </div>
  );
}

function WashPanel({ wash, touch, onPick, onClose }: { wash: WashUi; touch: boolean; onPick: (id: (typeof SERVICES)[number]['id']) => void; onClose: () => void }) {
  if (wash.mode === 'ready') {
    return (
      <div className="sv-wash">
        <b>🧽 Monsta Autocare</b>
        <span>You’re in the bay.</span>
        <button type="button" className="go" onClick={onClose}>{touch ? 'Choose a wash' : 'Press E to choose a wash'}</button>
      </div>
    );
  }
  if (wash.mode === 'menu') {
    return (
      <div className="sv-wash sv-wash-menu" role="dialog" aria-label="Choose a wash">
        <b>🧽 Monsta Autocare · what would you like?</b>
        <div className="sv-jobs">
          {SERVICES.map((s, i) => (
            <button key={s.id} type="button" onClick={() => onPick(s.id)}>
              <span>{s.emoji}</span><b>{s.name}</b><small>{s.blurb}</small>{!touch && <kbd>{i + 1}</kbd>}
            </button>
          ))}
        </div>
        <button type="button" className="sv-link" onClick={onClose}>Not now</button>
      </div>
    );
  }
  if (wash.mode === 'run') {
    return (
      <div className="sv-wash" role="status">
        <b>{wash.emoji} {wash.service}</b>
        <span>{wash.label}…</span>
        <div className="sv-bar" role="progressbar" aria-valuenow={Math.round(wash.progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.round(wash.progress * 100)}%` }} /></div>
        <button type="button" className="sv-link" onClick={onClose}>{touch ? 'Stop' : 'E to stop'}</button>
      </div>
    );
  }
  return <div className="sv-wash sv-wash-done" role="status"><b>✨ {wash.service}: done!</b><span>Drive out whenever you’re ready.</span></div>;
}

/** Touch controls: steer left and right on the left, go and reverse on the right, fast, and the wash button. */
function Pad({ engine, action }: { engine: React.RefObject<SuvaEngine | null>; action: string | null }) {
  const held = useRef({ left: false, right: false, gas: false, back: false, fast: false });
  const push = () => {
    const h = held.current;
    engine.current?.setTouch((h.gas ? 1 : 0) - (h.back ? 1 : 0), (h.right ? 1 : 0) - (h.left ? 1 : 0), h.fast);
  };
  const btn = (k: keyof typeof held.current, label: string, cls = '') => (
    <button
      type="button" className={`sv-pad-b ${cls}`} aria-label={label}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held.current[k] = true; push(); }}
      onPointerUp={() => { held.current[k] = false; push(); }}
      onPointerCancel={() => { held.current[k] = false; push(); }}
      onContextMenu={(e) => e.preventDefault()}
    >{label}</button>
  );
  return (
    <div className="sv-pad">
      <div className="sv-pad-l">{btn('left', '◀')}{btn('right', '▶')}</div>
      <div className="sv-pad-r">{btn('fast', '⚡', 'fast')}{btn('back', '▼')}{btn('gas', '▲', 'gas')}</div>
      {action && <button type="button" className="sv-pad-wash" onClick={() => engine.current?.interact()} aria-label={action === '🎨' ? 'Paint the bus' : 'Wash'}>{action}</button>}
    </div>
  );
}

const SV_CSS = `
.sv-root { position: absolute; inset: 0; z-index: 30; background: #9fd6f6; font-family: 'Space Grotesk', system-ui, sans-serif; color: #0f172a; overflow: hidden; touch-action: none; }
.sv-stage { position: absolute; inset: 0; }
.sv-loading { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; background: rgba(15,23,42,0.55); color: #fff; font-weight: 600; text-align: center; padding: 20px; }
.sv-loading-soft { background: rgba(15,23,42,0.28); pointer-events: none; }
.sv-spin { width: 34px; height: 34px; border-radius: 50%; border: 4px solid rgba(255,255,255,0.35); border-top-color: #fff; animation: sv-turn 0.9s linear infinite; }
@keyframes sv-turn { to { transform: rotate(360deg); } }
.sv-btns { display: flex; gap: 8px; }
.sv-btns button, .sv-icons button, .sv-chips button, .sv-x { font: inherit; border: 0; cursor: pointer; }
.sv-btns button { background: #fff; color: #0f172a; padding: 8px 16px; border-radius: 10px; font-weight: 700; }
.sv-hud-tl { position: absolute; top: 12px; left: 12px; max-width: min(46%, 360px); display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
.sv-street { background: #0d6b3a; color: #fff; border: 3px solid #fff; border-radius: 10px; padding: 6px 14px; box-shadow: 0 6px 18px rgba(15,23,42,0.35); display: flex; flex-direction: column; line-height: 1.15; }
.sv-street b { font-size: 1.15rem; letter-spacing: 0.01em; }
.sv-street small { opacity: 0.85; text-transform: capitalize; font-size: 0.74rem; }
.sv-near { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.sv-near li { background: rgba(15,23,42,0.74); color: #fff; padding: 4px 10px; border-radius: 999px; font-size: 0.78rem; font-weight: 600; width: fit-content; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-near small { opacity: 0.7; }
.sv-hud-tr { position: absolute; top: 12px; right: 12px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.sv-mini { width: 150px; height: 150px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 8px 22px rgba(15,23,42,0.35); background: #bfe3f5; }
.sv-icons { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; max-width: 240px; }
.sv-icons button { width: 40px; height: 40px; border-radius: 12px; background: rgba(15,23,42,0.78); color: #fff; font-size: 1.15rem; box-shadow: 0 4px 12px rgba(15,23,42,0.25); }
.sv-icons button:hover { background: #2563eb; }
.sv-hud-bl { position: absolute; left: 12px; bottom: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; pointer-events: none; max-width: calc(100% - 24px); }
.sv-pill { background: rgba(15,23,42,0.78); color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-stay-pill { background: rgba(29,78,216,0.9); }
.sv-gauges { display: flex; align-items: center; gap: 10px; }
.sv-kmh b { font-size: 1.25rem; font-family: 'JetBrains Mono', monospace; }
.sv-dirt { width: 70px; height: 8px; border-radius: 6px; background: rgba(255,255,255,0.25); overflow: hidden; }
.sv-dirt i { display: block; height: 100%; background: #b78a52; }
.sv-gauges small { opacity: 0.75; }
.sv-keys { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; background: rgba(15,23,42,0.6); color: #fff; padding: 6px 14px; border-radius: 12px; font-size: 0.75rem; pointer-events: none; max-width: 60%; }
.sv-keys kbd { background: rgba(255,255,255,0.2); border-radius: 4px; padding: 0 5px; margin-right: 2px; font-family: inherit; }
.sv-spot-chip { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); background: #db2777; color: #fff; border: 0; border-radius: 999px; padding: 8px 16px; font: inherit; font-weight: 700; font-size: 0.85rem; cursor: pointer; box-shadow: 0 6px 18px rgba(219,39,119,0.4); max-width: 44%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sv-wash { position: absolute; left: 50%; bottom: 62px; transform: translateX(-50%); background: rgba(15,23,42,0.9); color: #fff; padding: 12px 18px; border-radius: 16px; display: flex; flex-direction: column; gap: 7px; align-items: center; min-width: 260px; max-width: min(92%, 560px); box-shadow: 0 14px 40px rgba(15,23,42,0.4); text-align: center; }
.sv-wash-menu { width: min(92%, 560px); }
.sv-wash span { opacity: 0.85; font-size: 0.88rem; }
.sv-wash .go, .sv-spot-card .go, .sv-picked .go { background: linear-gradient(135deg,#2563eb,#7c3aed); color: #fff; border: 0; border-radius: 10px; padding: 8px 16px; font: inherit; font-weight: 700; cursor: pointer; }
.sv-wash-done { background: linear-gradient(135deg,#15803d,#22c55e); }
.sv-jobs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; }
.sv-jobs button { position: relative; background: rgba(255,255,255,0.1); color: #fff; border: 1px solid rgba(255,255,255,0.18); border-radius: 12px; padding: 8px 10px; font: inherit; text-align: left; cursor: pointer; display: grid; gap: 1px; }
.sv-jobs button:hover { background: rgba(255,255,255,0.2); }
.sv-jobs button span { font-size: 1.3rem; }
.sv-jobs button small { opacity: 0.75; font-size: 0.72rem; line-height: 1.25; }
.sv-jobs kbd { position: absolute; top: 6px; right: 8px; background: rgba(255,255,255,0.22); border-radius: 4px; padding: 0 6px; font-family: inherit; font-size: 0.72rem; }
.sv-bar { width: 100%; height: 10px; border-radius: 6px; background: rgba(255,255,255,0.22); overflow: hidden; }
.sv-bar i { display: block; height: 100%; background: linear-gradient(90deg,#38bdf8,#22c55e); transition: width .15s linear; }
.sv-link { background: none; border: 0; color: #93c5fd; font: inherit; cursor: pointer; text-decoration: underline; font-size: 0.8rem; }
.sv-toast { position: absolute; left: 50%; top: 72px; transform: translateX(-50%); background: linear-gradient(135deg,#2563eb,#7c3aed); color: #fff; padding: 9px 16px; border-radius: 12px; font-weight: 700; font-size: 0.88rem; max-width: min(92%, 460px); text-align: center; box-shadow: 0 10px 30px rgba(37,99,235,0.35); }
.sv-attrib { position: absolute; right: 8px; bottom: 6px; font-size: 0.68rem; color: #0f172a; background: rgba(255,255,255,0.82); padding: 2px 7px; border-radius: 6px; text-decoration: none; z-index: 5; }
.sv-pad { position: absolute; inset: auto 0 0 0; height: 0; pointer-events: none; }
.sv-pad-l, .sv-pad-r { position: absolute; bottom: 28px; display: flex; gap: 10px; pointer-events: auto; }
.sv-pad-l { left: 14px; } .sv-pad-r { right: 14px; align-items: flex-end; }
.sv-pad-b { width: 64px; height: 64px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.7); background: rgba(15,23,42,0.55); color: #fff; font-size: 1.5rem; touch-action: none; user-select: none; -webkit-user-select: none; }
.sv-pad-b:active { background: rgba(37,99,235,0.85); }
.sv-pad-b.gas { width: 76px; height: 76px; } .sv-pad-b.fast { width: 52px; height: 52px; font-size: 1.1rem; }
.sv-pad-wash { position: absolute; right: 22px; bottom: 140px; width: 64px; height: 64px; border-radius: 50%; border: 2px solid #fff; background: #db2777; font-size: 1.6rem; pointer-events: auto; }
/* map and sheets */
.sv-map { position: absolute; inset: 0; z-index: 50; display: flex; background: #bfe3f5; }
.sv-map-canvas { position: relative; flex: 1; min-width: 0; }
.sv-map-canvas canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
.sv-zoom { position: absolute; left: 12px; top: 12px; display: flex; flex-direction: column; gap: 6px; }
.sv-zoom button { width: 40px; height: 40px; border-radius: 10px; border: 0; background: #fff; font-size: 1.2rem; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(15,23,42,0.25); }
.sv-side { width: min(380px, 42%); background: #fff; display: flex; flex-direction: column; min-height: 0; box-shadow: -8px 0 30px rgba(15,23,42,0.18); }
.sv-side-top { display: flex; align-items: center; gap: 8px; padding: 10px 10px 6px; }
.sv-tabs { display: flex; gap: 4px; flex: 1; }
.sv-tabs button { flex: 1; font: inherit; font-weight: 700; font-size: 0.82rem; border: 0; padding: 8px 6px; border-radius: 10px; background: #eef2f7; cursor: pointer; }
.sv-tabs button.on { background: #2563eb; color: #fff; }
.sv-x { width: 36px; height: 36px; border-radius: 10px; background: #0f172a; color: #fff; font-size: 1rem; }
.sv-pane { padding: 6px 12px 10px; overflow-y: auto; flex: 1; min-height: 0; }
.sv-pane h4 { margin: 12px 0 4px; font-size: 0.8rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
.sv-search { width: 100%; box-sizing: border-box; font: inherit; padding: 10px 12px; border: 2px solid #cbd5e1; border-radius: 10px; margin: 6px 0; }
.sv-search:focus { outline: none; border-color: #2563eb; }
.sv-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.sv-row { width: 100%; display: flex; gap: 10px; align-items: center; text-align: left; font: inherit; background: #f8fafc; border: 0; border-radius: 10px; padding: 8px 10px; cursor: pointer; }
.sv-row:hover { background: #e0ecff; }
.sv-row b, .sv-stay b { display: block; font-size: 0.9rem; } .sv-row small, .sv-stay small { color: #64748b; font-size: 0.75rem; }
.sv-em { font-size: 1.3rem; }
.sv-stay { background: #f8fafc; border-radius: 12px; padding: 8px 10px; }
.sv-stay-h { display: flex; gap: 10px; align-items: center; }
.sv-stay-b { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.sv-stay-b button, .sv-stay-b a { font: inherit; font-size: 0.78rem; font-weight: 600; padding: 5px 10px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; cursor: pointer; text-decoration: none; color: #0f172a; }
.sv-muted { color: #64748b; font-size: 0.8rem; margin: 8px 0; }
.sv-picked { padding: 10px 12px; border-top: 1px solid #e2e8f0; display: flex; flex-direction: column; gap: 6px; }
.sv-picked small { display: block; color: #64748b; font-size: 0.75rem; }
.sv-picked-b { display: flex; gap: 10px; align-items: center; } .sv-picked-b a { font-size: 0.8rem; }
.sv-sheet { position: absolute; z-index: 50; inset: 0; background: #fff; display: flex; flex-direction: column; overflow-y: auto; }
.sv-sheet-top { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px 4px; } .sv-sheet-top h3 { margin: 0; }
.sv-chips { display: flex; gap: 6px; flex-wrap: wrap; padding: 6px 14px; }
.sv-chips button { background: #eef2f7; padding: 6px 12px; border-radius: 999px; font-weight: 600; font-size: 0.8rem; }
.sv-chips button.on { background: #db2777; color: #fff; }
.sv-spot-card { margin: 4px 14px 8px; background: #fdf2f8; border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; } .sv-spot-card p { margin: 0; font-size: 0.88rem; } .sv-spot-card small { color: #9d174d; }
.sv-media { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; padding: 8px 14px 24px; }
.sv-media figure { margin: 0; background: #f8fafc; border-radius: 12px; overflow: hidden; }
.sv-media img, .sv-media video { width: 100%; display: block; aspect-ratio: 16/9; object-fit: cover; background: #0f172a; }
.sv-media figcaption { padding: 8px 10px 10px; font-size: 0.8rem; color: #334155; } .sv-media figcaption b { display: block; color: #0f172a; font-size: 0.88rem; }
@media (max-width: 720px) {
  .sv-map { flex-direction: column; } .sv-side { width: 100%; height: 46%; box-shadow: 0 -8px 24px rgba(15,23,42,0.2); }
  .sv-mini { width: 110px; height: 110px; } .sv-keys { display: none; }
  .sv-hud-tl { max-width: 52%; } .sv-street b { font-size: 0.95rem; } .sv-spot-chip { top: auto; bottom: 200px; max-width: 80%; }
  .sv-wash { bottom: 170px; } .sv-hud-bl { bottom: 110px; }
}
`;
