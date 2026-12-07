// OpenStreetMap elements in, the Noqublox map files out (see src/game/suva/format.ts).
// Pure: no files, no network, so the tests can run it on a few made-up ways.
import {
  FORMAT, TILE_M, ATTRIBUTION, AREA_KINDS, TERTIARY, SERVICE, packRing, dm,
  type RegionIndex, type Tile, type Base, type Overview, type Places, type Ring, type Road, type Poi, type Place,
} from '../../src/game/suva/format.ts';
import { toXZ, ringArea, ringArea2, ringBounds, ringCentroid, simplify, clipLine, lineLength, boxesTouch } from '../../src/game/suva/geo.ts';
import {
  roadFromTags, buildingFromTags, areaKindFromTags, waterwayWidth, poiKindFromTags, placeKindFromTags, starsFromTags, webFromTags, type Tags,
} from '../../src/game/suva/osmTags.ts';
import type { Region } from './regions.ts';

export interface OsmNode { type: 'node'; id: number; lat: number; lon: number; tags?: Tags; timestamp?: string }
export interface OsmWay { type: 'way'; id: number; nodes: number[]; tags?: Tags; timestamp?: string }
export type OsmElement = OsmNode | OsmWay | { type: 'relation'; id: number; tags?: Tags; timestamp?: string };

type Rect = { x0: number; x1: number; z0: number; z1: number };

// ── the sea: the coastline, made into land ──────────────────────────────────
/** Join ways end to end where one ends at the node another starts from (OpenStreetMap coastlines are split into many ways). */
export function joinWays(ways: number[][]): number[][] {
  const ends = new Set(ways.map((w) => w[w.length - 1]));
  const byStart = new Map<number, number[]>();
  ways.forEach((w, i) => { const l = byStart.get(w[0]); if (l) l.push(i); else byStart.set(w[0], [i]); });
  const used = new Set<number>();
  const chains: number[][] = [];
  const order = [...ways.keys()].sort((a, b) => Number(ends.has(ways[a][0])) - Number(ends.has(ways[b][0])));   // open chains' real starts first
  for (const i of order) {
    if (used.has(i)) continue;
    used.add(i);
    let chain = ways[i].slice();
    for (;;) {
      const end = chain[chain.length - 1];
      if (end === chain[0]) break;
      const next = (byStart.get(end) ?? []).find((j) => !used.has(j));
      if (next === undefined) break;
      used.add(next);
      chain = chain.concat(ways[next].slice(1));
    }
    chains.push(chain);
  }
  return chains;
}

interface Run { pts: number[]; t0: number; t1: number; used: boolean }

/**
 * The land inside a rectangle, from coastlines. OpenStreetMap draws a coastline with the land on its left,
 * so land is what you keep on your left as you walk the coast and, where it leaves the rectangle, the rectangle's edge.
 * Works in x east / y north (`chains` are lists of [x, y]); returns rings in the same space, counter-clockwise.
 */
export function landFromCoast(chains: number[][], x0: number, y0: number, x1: number, y1: number): number[][] {
  const W = x1 - x0, H = y1 - y0, P = 2 * (W + H);
  const eps = 1e-6 * Math.max(W, H);
  /** Distance along the rectangle's edge, counter-clockwise from its bottom-left corner. */
  const along = (x: number, y: number): number | null => {
    if (Math.abs(y - y0) < eps) return Math.min(Math.max(x - x0, 0), W);
    if (Math.abs(x - x1) < eps) return W + Math.min(Math.max(y - y0, 0), H);
    if (Math.abs(y - y1) < eps) return W + H + Math.min(Math.max(x1 - x, 0), W);
    if (Math.abs(x - x0) < eps) return 2 * W + H + Math.min(Math.max(y1 - y, 0), H);
    return null;
  };
  const rings: number[][] = [];
  const runs: Run[] = [];
  for (const chain of chains) {
    const n = chain.length / 2;
    const closed = n > 3 && chain[0] === chain[chain.length - 2] && chain[1] === chain[chain.length - 1];
    const inside = (i: number) => chain[i * 2] >= x0 && chain[i * 2] <= x1 && chain[i * 2 + 1] >= y0 && chain[i * 2 + 1] <= y1;
    let all = true;
    for (let i = 0; i < n && all; i++) all = inside(i);
    // a closed coast wholly inside is an island: land on the left means counter-clockwise. (An open one whose ends lie exactly on the
    // box's edge, as in an extract cut to the box, is not an island: it goes on to be clipped like any other.)
    if (all && closed) { if (ringArea2(chain) > 0) rings.push(chain.slice(0, -2)); continue; }
    // clipLine's z is our y here: the rectangle test doesn't care which way round it is
    let pieces = clipLine(chain, x0, x1, y0, y1);
    if (closed && pieces.length > 1) {
      const a = pieces[0], b = pieces[pieces.length - 1];
      if (a[0] === chain[0] && a[1] === chain[1] && b[b.length - 2] === chain[chain.length - 2] && b[b.length - 1] === chain[chain.length - 1]) pieces = [b.concat(a.slice(2)), ...pieces.slice(1, -1)];
    }
    for (const pts of pieces) {
      const t0 = along(pts[0], pts[1]), t1 = along(pts[pts.length - 2], pts[pts.length - 1]);
      if (t0 === null || t1 === null) continue;   // a coastline that stops short inside the box: a gap in the map data
      runs.push({ pts, t0, t1, used: false });
    }
  }
  const corners = [0, W, W + H, 2 * W + H];
  const cornerXY: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (const first of runs) {
    if (first.used) continue;
    const ring = first.pts.slice();
    first.used = true;
    let cur = first;
    for (let guard = 0; guard <= runs.length; guard++) {
      let best: Run | null = null, bestD = Infinity;
      for (const s of runs) {
        if (s.used && s !== first) continue;
        const d = (((s.t0 - cur.t1) % P) + P) % P;
        if (d < bestD) { bestD = d; best = s; }
      }
      if (!best) break;
      // the rectangle's corners we pass on the way
      corners.map((c, k) => ({ d: (((c - cur.t1) % P) + P) % P, k })).filter((c) => c.d > 0 && c.d < bestD).sort((a, b) => a.d - b.d).forEach((c) => ring.push(...cornerXY[c.k]));
      if (best === first) break;
      ring.push(...best.pts);
      best.used = true;
      cur = best;
    }
    rings.push(ring);
  }
  return rings;
}

// ── the conversion ─────────────────────────────────────────────────────────
export interface Converted {
  files: Record<string, unknown>;
  stats: Record<string, number>;
}

const SKIP_SMALL_BUILDING_M2 = 8;

export function convert(elements: OsmElement[], region: Region, generated = new Date().toISOString().slice(0, 10)): Converted {
  const o = region.origin;
  const nodes = new Map<number, [number, number]>();
  const ways = new Map<number, OsmWay>();
  const taggedNodes: OsmNode[] = [];
  let newest = '';
  for (const e of elements) {
    if (e.timestamp && e.timestamp > newest) newest = e.timestamp;
    if (e.type === 'node') { nodes.set(e.id, [e.lat, e.lon]); if (e.tags && Object.keys(e.tags).length) taggedNodes.push(e); }
    else if (e.type === 'way') ways.set(e.id, e);
  }
  const sw = toXZ(o, region.bbox[1], region.bbox[0]), ne = toXZ(o, region.bbox[3], region.bbox[2]);
  const bounds: Rect = { x0: Math.min(sw[0], ne[0]), x1: Math.max(sw[0], ne[0]), z0: Math.min(sw[1], ne[1]), z1: Math.max(sw[1], ne[1]) };
  const tileX0 = Math.floor(bounds.x0 / TILE_M) * TILE_M, tileZ0 = Math.floor(bounds.z0 / TILE_M) * TILE_M;
  const tileCols = Math.ceil((bounds.x1 - tileX0) / TILE_M), tileRows = Math.ceil((bounds.z1 - tileZ0) / TILE_M);

  const tiles = new Map<string, Tile>();
  const tileAt = (i: number, j: number): Tile => {
    const key = `${i}_${j}`;
    let t = tiles.get(key);
    if (!t) { t = { i, j, roads: [], buildings: [], areas: [], waterways: [], pois: [] }; tiles.set(key, t); }
    return t;
  };
  const tileIJ = (x: number, z: number): [number, number] => [Math.floor((x - tileX0) / TILE_M), Math.floor((z - tileZ0) / TILE_M)];
  const inBounds = (x: number, z: number, pad = 0) => x >= bounds.x0 - pad && x <= bounds.x1 + pad && z >= bounds.z0 - pad && z <= bounds.z1 + pad;
  const wayRing = (w: OsmWay): Ring | null => {
    const out: number[] = [];
    for (const id of w.nodes) {
      const n = nodes.get(id);
      if (!n) return null;
      const [x, z] = toXZ(o, n[0], n[1]);
      out.push(x, z);
    }
    return out;
  };
  /** The tiles a line crosses, each with the part of the line that's in it, cut on the tile's edge. */
  const splitIntoTiles = (p: Ring, put: (tile: Tile, piece: Ring) => void) => {
    const b = ringBounds(p);
    if (!boxesTouch(b, bounds)) return;
    const [i0, j0] = tileIJ(b.x0, b.z0), [i1, j1] = tileIJ(b.x1, b.z1);
    for (let j = Math.max(j0, 0); j <= Math.min(j1, tileRows - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, tileCols - 1); i++) {
      const rx0 = tileX0 + i * TILE_M, rz0 = tileZ0 + j * TILE_M;
      const pieces = i0 === i1 && j0 === j1 ? [p] : clipLine(p, rx0, rx0 + TILE_M, rz0, rz0 + TILE_M);
      for (const piece of pieces) if (piece.length >= 4) put(tileAt(i, j), piece);
    }
  };

  const coast: number[][] = [];
  const pois: Poi[] = [];
  const places: Place[] = [];
  const bigWater: Ring[] = [], bigParks: Ring[] = [];
  const overviewRoads: Overview['roads'] = [];
  const streetParts: { n: string; c: number; x: number; z: number; len: number }[] = [];
  let roadCount = 0, buildingCount = 0;

  for (const w of ways.values()) {
    const t = w.tags;
    if (!t) continue;
    if (t.natural === 'coastline') { coast.push(w.nodes); continue; }
    const ring = wayRing(w);
    if (!ring || ring.length < 4) continue;
    const closed = w.nodes.length > 3 && w.nodes[0] === w.nodes[w.nodes.length - 1];

    const road = roadFromTags(t);
    if (road) {
      let pts = ring;
      if (road.reverse) { pts = []; for (let i = ring.length - 2; i >= 0; i -= 2) pts.push(ring[i], ring[i + 1]); }
      pts = simplify(pts, 0.6);
      splitIntoTiles(pts, (tile, piece) => {
        const r: Road = { id: w.id, c: road.c, f: road.f, w: road.w, p: [] };
        if (road.n) r.n = road.n;
        if (road.ref) r.ref = road.ref;
        r.p = piece;
        tile.roads.push(r);
      });
      roadCount++;
      if (inBounds(pts[0], pts[1], 200)) {
        if (road.c <= TERTIARY || (road.n && road.c <= SERVICE)) overviewRoads.push({ c: road.c, ...(road.n ? { n: road.n } : {}), p: simplify(pts, 5) });
        if (road.n && road.c <= SERVICE) {
          const len = lineLength(pts), mid = Math.floor(pts.length / 4) * 2;
          streetParts.push({ n: road.n, c: road.c, x: pts[mid], z: pts[mid + 1], len });
        }
      }
      continue;
    }

    const wwWidth = waterwayWidth(t);
    if (wwWidth > 0 && !closed && t.tunnel !== 'yes') {
      const pts = simplify(ring, 1);
      splitIntoTiles(pts, (tile, piece) => { tile.waterways.push({ id: w.id, ...(t.name ? { n: t.name } : {}), w: wwWidth, p: piece }); });
      continue;
    }

    if (!closed) {
      // a named line that is a place (a named path, say) isn't pinned
      continue;
    }
    const poly = ring.slice(0, -2);
    if (poly.length < 6) continue;
    const [cx, cz] = ringCentroid(poly);
    if (!inBounds(cx, cz)) continue;
    const [ti, tj] = tileIJ(cx, cz);

    const b = buildingFromTags(t);
    if (b) {
      const area = ringArea(poly);
      if (area >= SKIP_SMALL_BUILDING_M2) {
        tileAt(ti, tj).buildings.push({ id: w.id, p: simplify(poly, 0.25), h: b.h, k: b.k, ...(b.n ? { n: b.n } : {}) });
        buildingCount++;
      }
    } else {
      const k = areaKindFromTags(t);
      if (k >= 0) {
        const area = ringArea(poly);
        if (area >= 30) {
          const p = simplify(poly, 1.2);
          tileAt(ti, tj).areas.push({ id: w.id, k, p, ...(t.name ? { n: t.name } : {}) });
          if (area > 40_000 && (AREA_KINDS[k] === 'water')) bigWater.push(simplify(poly, 4));
          if (area > 40_000 && AREA_KINDS[k] === 'park') bigParks.push(simplify(poly, 4));
        }
      }
    }
    // a named thing that is also somewhere to go (a hotel's building, a school's grounds...)
    const name = t.name?.trim();
    if (name) {
      const kind = poiKindFromTags(t);
      if (kind) pois.push({ k: kind.k, n: name, x: cx, z: cz, ...(kind.t ? { t: kind.t } : {}), ...(starsFromTags(t) ? { s: starsFromTags(t) } : {}), ...(kind.k === 'stay' && webFromTags(t) ? { web: webFromTags(t) } : {}) });
    }
  }

  for (const n of taggedNodes) {
    const t = n.tags!;
    const [x, z] = toXZ(o, n.lat, n.lon);
    if (!inBounds(x, z)) continue;
    const name = t.name?.trim();
    if (!name) continue;
    const place = placeKindFromTags(t);
    if (place) { places.push({ k: place, n: name, x, z }); continue; }
    const kind = poiKindFromTags(t);
    if (kind) pois.push({ k: kind.k, n: name, x, z, ...(kind.t ? { t: kind.t } : {}), ...(starsFromTags(t) ? { s: starsFromTags(t) } : {}), ...(kind.k === 'stay' && webFromTags(t) ? { web: webFromTags(t) } : {}) });
  }

  // the same shop mapped twice (a node on its building): keep one
  const keptPois: Poi[] = [];
  const seen = new Map<string, Poi[]>();
  for (const p of pois) {
    const key = `${p.k}|${p.n.toLowerCase()}`;
    const near = seen.get(key)?.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 60);
    if (near) continue;
    (seen.get(key) ?? seen.set(key, []).get(key)!).push(p);
    keptPois.push(p);
  }
  for (const p of keptPois) { const [i, j] = tileIJ(p.x, p.z); tileAt(i, j).pois.push(p); }

  // the sea: the land inside the region
  const coastChains = joinWays(coast.filter((c) => c.every((id) => nodes.has(id))));
  const toXY = (chain: number[]) => chain.flatMap((id) => { const n = nodes.get(id)!; const [x, z] = toXZ(o, n[0], n[1]); return [x, -z]; });
  const landXY = coast.length
    ? landFromCoast(coastChains.map(toXY), bounds.x0, -bounds.z1, bounds.x1, -bounds.z0)
    : [[bounds.x0, -bounds.z1, bounds.x1, -bounds.z1, bounds.x1, -bounds.z0, bounds.x0, -bounds.z0]];
  const land: Ring[] = landXY.map((r) => {
    const flat: number[] = [];
    for (let i = 0; i < r.length; i += 2) flat.push(r[i], -r[i + 1]);
    return simplify(flat, 1.5);
  }).filter((r) => r.length >= 6);

  // named streets: one entry per street name (and per stretch of it, if the same name turns up far apart)
  const byName = new Map<string, { n: string; c: number; x: number; z: number; len: number; best: number }[]>();
  for (const s of streetParts.sort((a, b) => b.len - a.len)) {
    const list = byName.get(s.n) ?? [];
    const near = list.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < 900);
    if (near) { near.len += s.len; near.c = Math.min(near.c, s.c); }
    else list.push({ n: s.n, c: s.c, x: s.x, z: s.z, len: s.len, best: s.len });
    byName.set(s.n, list);
  }
  const streets = [...byName.values()].flat().map((s) => ({ n: s.n, c: s.c, x: Math.round(s.x), z: Math.round(s.z), len: Math.round(s.len) }));
  streets.sort((a, b) => a.n.localeCompare(b.n));

  // where a driver starts: on the named road, nearest the spot we want
  const [sx, sz] = toXZ(o, region.start.lat, region.start.lon);
  let start = { street: region.start.street, x: Math.round(sx), z: Math.round(sz), yaw: 0 };
  {
    let bestD = Infinity;
    for (const tile of tiles.values()) for (const r of tile.roads) {
      if (r.n !== region.start.street) continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const mx = (r.p[i] + r.p[i + 2]) / 2, mz = (r.p[i + 1] + r.p[i + 3]) / 2;
        const d = Math.hypot(mx - sx, mz - sz);
        if (d < bestD) { bestD = d; const dx = r.p[i + 2] - r.p[i], dz = r.p[i + 3] - r.p[i + 1]; start = { street: r.n, x: Math.round(mx), z: Math.round(mz), yaw: Math.atan2(-dx, -dz) }; }
      }
    }
  }

  // ── files ─────────────────────────────────────────────────────────────
  const files: Record<string, unknown> = {};
  const tileList: [number, number][] = [];
  let stays = 0;
  for (const tile of [...tiles.values()].sort((a, b) => a.j - b.j || a.i - b.i)) {
    if (!(tile.roads.length || tile.buildings.length || tile.areas.length || tile.waterways.length || tile.pois.length)) continue;
    const ox = tileX0 + tile.i * TILE_M, oz = tileZ0 + tile.j * TILE_M;
    const packed = (p: Ring) => packRing(p, ox, oz);
    files[`t_${tile.i}_${tile.j}.json`] = {
      i: tile.i, j: tile.j,
      roads: tile.roads.map((r) => ({ id: r.id, c: r.c, ...(r.n ? { n: r.n } : {}), ...(r.ref ? { ref: r.ref } : {}), f: r.f, w: r.w, p: packed(r.p) })),
      buildings: tile.buildings.map((b) => ({ id: b.id, h: b.h, k: b.k, ...(b.n ? { n: b.n } : {}), p: packed(b.p) })),
      areas: tile.areas.map((a) => ({ id: a.id, k: a.k, ...(a.n ? { n: a.n } : {}), p: packed(a.p) })),
      waterways: tile.waterways.map((w) => ({ id: w.id, ...(w.n ? { n: w.n } : {}), w: w.w, p: packed(w.p) })),
      pois: tile.pois.map((p) => ({ ...p, x: dm(p.x - ox), z: dm(p.z - oz) })),
    };
    tileList.push([tile.i, tile.j]);
    stays += tile.pois.filter((p) => p.k === 'stay').length;
  }
  const base: Base = {
    land: land.map((r) => packRing(r)),
    water: bigWater.map((r) => packRing(r)),
    parks: bigParks.map((r) => packRing(r)),
    places: places.map((p) => ({ ...p, x: Math.round(p.x), z: Math.round(p.z) })),
  };
  files['base.json'] = base;
  const overview: Overview = { roads: overviewRoads.map((r) => ({ ...r, p: packRing(r.p) })) };
  files['overview.json'] = overview;
  const placesFile: Places = {
    streets,
    pois: keptPois.map((p) => ({ ...p, x: Math.round(p.x), z: Math.round(p.z) })).sort((a, b) => a.n.localeCompare(b.n)),
  };
  files['places.json'] = placesFile;
  const index: RegionIndex = {
    format: FORMAT, id: region.id, name: region.name, origin: o, bbox: region.bbox, bounds, tile: TILE_M, tileX0, tileZ0, tiles: tileList,
    generated, osmNewest: newest, attribution: ATTRIBUTION, start,
    counts: { roads: roadCount, buildings: buildingCount, named: keptPois.length, streets: streets.length, stays },
  };
  files['index.json'] = index;
  return {
    files,
    stats: { tiles: tileList.length, roads: roadCount, buildings: buildingCount, streets: streets.length, pois: keptPois.length, stays, places: places.length, landRings: land.length },
  };
}
