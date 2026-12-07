// Draws the 2D map of Suva (the corner minimap and the full map) on a canvas, from the
// same OpenStreetMap files the 3D world uses: coastline, water, parks, roads, street
// names, places to stay. Plain canvas 2D, no three.js.
import type { SuvaData, DecodedOverview } from './data.ts';
import { ROAD_WIDTH, SERVICE, type Poi, type Ring } from './format.ts';
import { AREA_KINDS } from './format.ts';

export interface MapView {
  /** The map point at the middle of the canvas (metres from the region's origin). */
  cx: number;
  cz: number;
  /** Metres per pixel. */
  mpp: number;
  /** Radians the map is turned (the minimap keeps the car's nose up). */
  rot: number;
}

export interface MapSpot { id: string; name: string; emoji: string; x: number; z: number; approx?: boolean }

export interface MapDraw {
  car?: { x: number; z: number; yaw: number } | null;
  spots: MapSpot[];
  stays: Poi[];
  /** A search result or a tapped place. */
  pin?: { x: number; z: number; name?: string } | null;
  /** Street names. */
  names?: boolean;
  /** Draw the minor roads of tiles already loaded (zoomed in). */
  tiles?: boolean;
  /** The lot of the car wash, to show where it is. */
  small?: boolean;
}

const SEA = '#bfe3f5', LAND = '#f1f0e6';
const ROAD_FILL = ['#f2a93b', '#f2a93b', '#f5b95a', '#f8d775', '#ffffff', '#ffffff', '#ffffff', '#d8c9a8', '#d8c9a8'];
const ROAD_EDGE = ['#b9781a', '#b9781a', '#c48a30', '#c9a54a', '#c8c8c0', '#c8c8c0', '#d4d4cc', '#b8a98a', '#b8a98a'];
const AREA = Object.fromEntries(AREA_KINDS.map((k) => [k, k === 'water' ? '#a8d6f0' : k === 'park' || k === 'pitch' ? '#cfe8b8' : k === 'wood' || k === 'wetland' ? '#bcd9a5' : k === 'beach' ? '#f4e9c4' : k === 'parking' ? '#e3e3de' : '#e9e5d8']));

export interface Projector { (x: number, z: number): [number, number] }
export function projector(w: number, h: number, v: MapView): Projector {
  const c = Math.cos(v.rot), s = Math.sin(v.rot);
  return (x, z) => {
    const dx = (x - v.cx) / v.mpp, dz = (z - v.cz) / v.mpp;
    return [w / 2 + dx * c - dz * s, h / 2 + dx * s + dz * c];
  };
}
/** The other way: a point on the canvas to the map. */
export function unproject(w: number, h: number, v: MapView, sx: number, sy: number): [number, number] {
  const c = Math.cos(-v.rot), s = Math.sin(-v.rot), dx = sx - w / 2, dy = sy - h / 2;
  return [v.cx + (dx * c - dy * s) * v.mpp, v.cz + (dx * s + dy * c) * v.mpp];
}

function ring(ctx: CanvasRenderingContext2D, r: Ring, p: Projector) {
  for (let i = 0; i < r.length; i += 2) {
    const [x, y] = p(r[i], r[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function line(ctx: CanvasRenderingContext2D, r: Ring, p: Projector) {
  for (let i = 0; i < r.length; i += 2) {
    const [x, y] = p(r[i], r[i + 1]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
}

export function drawMap(ctx: CanvasRenderingContext2D, w: number, h: number, v: MapView, data: SuvaData, overview: DecodedOverview | null, o: MapDraw) {
  const p = projector(w, h, v);
  // the view's extent on the map, with a margin, so shapes off screen are skipped
  const R = Math.hypot(w, h) / 2 * v.mpp + 60;
  const near = (x: number, z: number) => Math.abs(x - v.cx) < R && Math.abs(z - v.cz) < R;
  ctx.fillStyle = SEA; ctx.fillRect(0, 0, w, h);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  ctx.fillStyle = LAND;
  ctx.beginPath(); for (const r of data.base.land) ring(ctx, r, p); ctx.fill('evenodd');
  ctx.fillStyle = AREA.park;
  ctx.beginPath(); for (const r of data.base.parks) ring(ctx, r, p); ctx.fill();
  ctx.fillStyle = AREA.water;
  ctx.beginPath(); for (const r of data.base.water) ring(ctx, r, p); ctx.fill();

  // areas and buildings of tiles that are loaded, when zoomed in
  if (o.tiles && v.mpp < 3.2) {
    for (const t of data.loadedTiles) {
      if (!near(t.x0 + 500, t.z0 + 500) && Math.hypot(t.x0 + 500 - v.cx, t.z0 + 500 - v.cz) > R + 800) continue;
      for (const a of t.areas) { ctx.fillStyle = AREA[AREA_KINDS[a.k]] ?? '#e9e5d8'; ctx.beginPath(); ring(ctx, a.p, p); ctx.fill(); }
    }
    ctx.fillStyle = '#e1ddd0';
    for (const t of data.loadedTiles) {
      if (Math.hypot(t.x0 + 500 - v.cx, t.z0 + 500 - v.cz) > R + 800) continue;
      ctx.beginPath();
      for (const b of t.buildings) if (near(b.p[0], b.p[1])) ring(ctx, b.p, p);
      ctx.fill();
    }
  }

  // roads: biggest on top
  type RoadLine = { c: number; n?: string; p: Ring };
  const roads: RoadLine[] = [];
  const tiled = o.tiles && v.mpp < 4;
  if (tiled) {
    for (const t of data.loadedTiles) {
      if (Math.hypot(t.x0 + 500 - v.cx, t.z0 + 500 - v.cz) > R + 800) continue;
      for (const r of t.roads) if (near(r.p[0], r.p[1]) || near(r.p[r.p.length - 2], r.p[r.p.length - 1])) roads.push(r);
    }
  }
  if (overview && (!tiled || v.mpp >= 3)) for (const r of overview.roads) if (!tiled || r.c <= SERVICE) roads.push(r);
  roads.sort((a, b) => b.c - a.c);
  for (const pass of [0, 1]) {
    for (const r of roads) {
      const wpx = Math.max(pass ? 1.2 : 2.2, (ROAD_WIDTH[r.c] * (v.mpp < 4 ? 1 : 1.6)) / v.mpp * (r.c >= 7 ? 0.7 : 1));
      if (r.c >= 7 && v.mpp > 6) continue;
      ctx.beginPath(); line(ctx, r.p, p);
      ctx.lineWidth = pass ? wpx : wpx + 1.6;
      ctx.strokeStyle = pass ? ROAD_FILL[r.c] : ROAD_EDGE[r.c];
      ctx.stroke();
    }
  }

  // street names, along the road
  if (o.names && v.mpp < 7) {
    ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const taken: [number, number][] = [];
    const seen = new Set<string>();
    for (const r of roads) {
      if (!r.n || r.c > 5 || seen.has(r.n + Math.round(r.p[0] / 400))) continue;
      // the longest stretch of the road is where the name goes
      let best = 0, bi = -1;
      for (let i = 0; i + 3 < r.p.length; i += 2) { const l = Math.hypot(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]); if (l > best) { best = l; bi = i; } }
      if (bi < 0 || best / v.mpp < ctx.measureText(r.n).width * 0.8) continue;
      const [x0, y0] = p(r.p[bi], r.p[bi + 1]), [x1, y1] = p(r.p[bi + 2], r.p[bi + 3]);
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (mx < -40 || my < -20 || mx > w + 40 || my > h + 20) continue;
      if (taken.some(([a, b]) => Math.abs(a - mx) < 70 && Math.abs(b - my) < 14)) continue;
      taken.push([mx, my]); seen.add(r.n + Math.round(r.p[0] / 400));
      let ang = Math.atan2(y1 - y0, x1 - x0);
      if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.strokeText(r.n, 0, 0);
      ctx.fillStyle = '#1f2a44'; ctx.fillText(r.n, 0, 0);
      ctx.restore();
    }
  }

  // places to stay, then the hand-picked spots, then the car
  const dot = (x: number, z: number, r: number, fill: string, label?: string) => {
    const [sx, sy] = p(x, z);
    if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) return;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (label) { ctx.fillStyle = '#fff'; ctx.font = `${Math.round(r * 1.1)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, sx, sy + 1); }
  };
  const stayR = o.small ? 3.5 : v.mpp < 12 ? 9 : 6;
  for (const s of o.stays) dot(s.x, s.z, stayR, '#2563eb', o.small || v.mpp > 12 ? undefined : '🛏');
  for (const s of o.spots) {
    dot(s.x, s.z, o.small ? 5 : 11, '#db2777', o.small ? undefined : s.emoji);
    if (!o.small && v.mpp < 14) {
      const [sx, sy] = p(s.x, s.z);
      ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.strokeText(s.name + (s.approx ? ' (about here)' : ''), sx + 15, sy);
      ctx.fillStyle = '#9d174d'; ctx.fillText(s.name + (s.approx ? ' (about here)' : ''), sx + 15, sy);
    }
  }
  if (o.pin) {
    const [sx, sy] = p(o.pin.x, o.pin.z);
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fillStyle = '#f59e0b'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }
  if (o.car) {
    const [sx, sy] = p(o.car.x, o.car.z);
    const fx = -Math.sin(o.car.yaw), fz = -Math.cos(o.car.yaw);
    const [nx, ny] = p(o.car.x + fx * 10, o.car.z + fz * 10);
    const a = Math.atan2(ny - sy, nx - sx);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 5); ctx.lineTo(-8, 9); ctx.closePath();
    ctx.fillStyle = '#2f5fd0'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.restore();
  }
}
