// The full map of Suva: pan and zoom, search for a street or a place, and the list of
// places to stay. All of it is OpenStreetMap data (the names come from the map, not from us).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SuvaData, DecodedOverview } from './data.ts';
import type { Places } from './format.ts';
import { drawMap, unproject, type MapSpot, type MapView } from './mapDraw.ts';
import { osmLink, toLatLon } from './geo.ts';
import { km, searchPlaces, stayLabel } from './search.ts';

export interface MapProps {
  data: SuvaData;
  overview: DecodedOverview | null;
  places: Places | null;
  car: { x: number; z: number; yaw: number };
  spots: MapSpot[];
  /** Start on the list of places to stay. */
  tab?: 'search' | 'stay';
  onDrive: (x: number, z: number) => void;
  onSpot: (id: string) => void;
  onClose: () => void;
}

export default function SuvaMap({ data, overview, places, car, spots, tab: startTab = 'search', onDrive, onSpot, onClose }: MapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const view = useRef<MapView>({ cx: car.x, cz: car.z, mpp: 6, rot: 0 });
  const size = useRef({ w: 1, h: 1, dpr: 1 });
  const pin = useRef<{ x: number; z: number; name?: string } | null>(null);
  const raf = useRef(0);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'search' | 'stay'>(startTab);
  const [picked, setPicked] = useState<{ x: number; z: number; name?: string } | null>(null);

  const stays = useMemo(() => (places ? places.pois.filter((p) => p.k === 'stay') : []), [places]);
  const results = useMemo(() => (places ? searchPlaces(places, q, car) : []), [places, q, car]);
  const stayList = useMemo(() => stays.map((s) => ({ s, d: Math.hypot(s.x - car.x, s.z - car.z) })).sort((a, b) => a.d - b.d), [stays, car]);

  const draw = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) return;
      const { w, h, dpr } = size.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMap(ctx, w, h, view.current, data, overview, { car, spots, stays, pin: pin.current, names: true, tiles: true });
    });
  }, [data, overview, car, spots, stays]);

  /** Load the tiles in view when zoomed in, so the small streets and buildings show. */
  const want = useCallback(() => {
    const v = view.current;
    if (v.mpp >= 4) return;
    const r = Math.hypot(size.current.w, size.current.h) / 2 * v.mpp;
    for (const [i, j] of data.tilesNear(v.cx, v.cz, r)) if (!data.tileNow(i, j)) void data.tile(i, j).then(draw).catch(() => { /* a tile that won't load just stays blank */ });
  }, [data, draw]);

  useEffect(() => {
    const el = wrapRef.current, c = canvasRef.current;
    if (!el || !c) return;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = el.clientWidth || 1, h = el.clientHeight || 1;
      size.current = { w, h, dpr };
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    want();
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); };
  }, [draw, want]);
  useEffect(() => { draw(); }, [draw, picked]);

  // drag to pan, pinch or wheel to zoom, tap to drop a pin
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinch = useRef(0);
  const zoomBy = useCallback((f: number, sx?: number, sy?: number) => {
    const v = view.current, { w, h } = size.current;
    const [bx, bz] = unproject(w, h, v, sx ?? w / 2, sy ?? h / 2);
    v.mpp = Math.max(0.6, Math.min(48, v.mpp * f));
    const [ax, az] = unproject(w, h, v, sx ?? w / 2, sy ?? h / 2);
    v.cx += bx - ax; v.cz += bz - az;
    draw(); want();
  }, [draw, want]);

  const onDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinch.current = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  const onMove = (e: React.PointerEvent) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.current > 0) zoomBy(pinch.current / d, (a.x + b.x) / 2 - (canvasRef.current?.getBoundingClientRect().left ?? 0), (a.y + b.y) / 2 - (canvasRef.current?.getBoundingClientRect().top ?? 0));
      pinch.current = d;
      return;
    }
    const v = view.current;
    v.cx -= dx * v.mpp; v.cz -= dy * v.mpp;
    draw(); want();
  };
  const onUp = (e: React.PointerEvent) => {
    const wasTap = moved.current < 6 && pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    pinch.current = 0;
    if (!wasTap) return;
    const r = canvasRef.current!.getBoundingClientRect();
    const [x, z] = unproject(size.current.w, size.current.h, view.current, e.clientX - r.left, e.clientY - r.top);
    // a tap on a hand-picked spot or a place to stay selects it
    const reach = Math.max(18, view.current.mpp * 16);
    const spot = spots.find((s) => Math.hypot(s.x - x, s.z - z) < reach);
    const stay = stays.find((s) => Math.hypot(s.x - x, s.z - z) < reach);
    const target = spot ? { x: spot.x, z: spot.z, name: spot.name } : stay ? { x: stay.x, z: stay.z, name: stay.n } : { x, z };
    pin.current = target;
    setPicked(target);
  };
  const onWheel = (e: React.WheelEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    zoomBy(e.deltaY > 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top);
  };

  const fly = (x: number, z: number, name?: string, mpp = 2.2) => {
    view.current.cx = x; view.current.cz = z; view.current.mpp = mpp;
    pin.current = { x, z, name };
    setPicked({ x, z, name });
    draw(); want();
  };

  const pickedSpot = picked ? spots.find((s) => Math.hypot(s.x - picked.x, s.z - picked.z) < 3) : null;
  const pickedLL = picked ? toLatLon(data.index.origin, picked.x, picked.z) : null;

  return (
    <div className="sv-map" role="dialog" aria-label="Map of Suva">
      <div ref={wrapRef} className="sv-map-canvas">
        <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} aria-label="Map of Suva from OpenStreetMap" />
        <div className="sv-zoom">
          <button type="button" onClick={() => zoomBy(0.6)} aria-label="Zoom in">＋</button>
          <button type="button" onClick={() => zoomBy(1.6)} aria-label="Zoom out">−</button>
          <button type="button" onClick={() => fly(car.x, car.z, undefined, 6)} aria-label="Where I am" title="Where I am">◎</button>
        </div>
        <a className="sv-attrib" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
      </div>

      <aside className="sv-side">
        <div className="sv-side-top">
          <div className="sv-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'search'} className={tab === 'search' ? 'on' : ''} onClick={() => setTab('search')}>🔎 Search</button>
            <button type="button" role="tab" aria-selected={tab === 'stay'} className={tab === 'stay' ? 'on' : ''} onClick={() => setTab('stay')}>🛏️ Places to stay{stays.length ? ` (${stays.length})` : ''}</button>
          </div>
          <button type="button" className="sv-x" onClick={onClose} aria-label="Close the map">✕</button>
        </div>

        {tab === 'search' && (
          <div className="sv-pane">
            <input className="sv-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={places ? 'Search a street or place in Suva…' : 'Loading the street list…'} disabled={!places} aria-label="Search the map" autoComplete="off" />
            {q.trim().length >= 2 && !results.length && <p className="sv-muted">Nothing on the map by that name.</p>}
            <ul className="sv-list">
              {results.map((r, i) => (
                <li key={`${r.name}${i}`}>
                  <button type="button" className="sv-row" onClick={() => fly(r.x, r.z, r.name, r.kind === 'street' ? 3.2 : 1.6)}>
                    <span className="sv-em">{r.emoji}</span>
                    <span><b>{r.name}</b><small>{r.sub}</small></span>
                  </button>
                </li>
              ))}
            </ul>
            {!q && (
              <>
                <h4>Hand-picked</h4>
                <ul className="sv-list">
                  {spots.map((s) => (
                    <li key={s.id}>
                      <button type="button" className="sv-row" onClick={() => fly(s.x, s.z, s.name, 1.2)}>
                        <span className="sv-em">{s.emoji}</span>
                        <span><b>{s.name}</b><small>{s.approx ? 'Pin placed by eye' : 'Pin from OpenStreetMap'}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="sv-muted">Tap the map to drop a pin and drive there. Street names, roads and places to stay all come from OpenStreetMap.</p>
              </>
            )}
          </div>
        )}

        {tab === 'stay' && (
          <div className="sv-pane">
            {!places && <p className="sv-muted">Loading…</p>}
            {places && !stays.length && <p className="sv-muted">OpenStreetMap has no places to stay in this area.</p>}
            <p className="sv-muted">Nearest to your car first. Blue dots on the map. From OpenStreetMap: it may not list every place, or the latest rates.</p>
            <ul className="sv-list">
              {stayList.map(({ s, d }) => (
                <li key={`${s.n}${s.x}`} className="sv-stay">
                  <div className="sv-stay-h">
                    <span className="sv-em">🛏️</span>
                    <span><b>{s.n}</b><small>{stayLabel(s.t)}{s.s ? ` · ${'★'.repeat(s.s)}` : ''} · {km(d)} away</small></span>
                  </div>
                  <div className="sv-stay-b">
                    <button type="button" onClick={() => fly(s.x, s.z, s.n, 1.6)}>Show on map</button>
                    <button type="button" onClick={() => onDrive(s.x, s.z)}>🚗 Drive there</button>
                    {s.web && /^https?:\/\//i.test(s.web) && <a href={s.web} target="_blank" rel="noopener noreferrer">Website</a>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {picked && pickedLL && (
          <div className="sv-picked">
            <div><b>{picked.name ?? 'Dropped pin'}</b><small>{pickedLL[0].toFixed(5)}, {pickedLL[1].toFixed(5)}{pickedSpot?.approx ? ' · about here' : ''}</small></div>
            <div className="sv-picked-b">
              <button type="button" className="go" onClick={() => (pickedSpot ? onSpot(pickedSpot.id) : onDrive(picked.x, picked.z))}>🚗 Drive here</button>
              <a href={osmLink(pickedLL[0], pickedLL[1])} target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
