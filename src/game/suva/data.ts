// Loads the Suva map files (public/osm/<region>/, made from OpenStreetMap) and
// answers questions about them: which named road is this, what's nearby.
// No three.js here, so the 2D map, the 3D world and the tests all use it.
import {
  unpackRing, TRACK, type RegionIndex, type Tile, type Base, type Overview, type Places, type Ring, type Poi, type Place, type PoiKind, type Road,
} from './format.ts';
import { segDist2, pointInRing, ringBounds } from './geo.ts';

/** A tile with its shapes unpacked to metres. */
export interface LoadedTile extends Tile {
  /** Corner of the tile (m). */
  x0: number;
  z0: number;
}

export interface DecodedBase { land: Ring[]; landBounds: ReturnType<typeof ringBounds>[]; water: Ring[]; parks: Ring[]; places: Place[] }
export interface DecodedOverview { roads: { c: number; n?: string; p: Ring }[] }

export interface RoadHit { road: Road; /** metres from the road's edge (negative: on the road) */ edge: number }

type Fetcher = (url: string) => Promise<unknown>;

const jsonFetch: Fetcher = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
};

export class SuvaData {
  index!: RegionIndex;
  base!: DecodedBase;
  private tiles = new Map<string, LoadedTile>();
  private pending = new Map<string, Promise<LoadedTile | null>>();
  private existing = new Set<string>();
  private overviewP: Promise<DecodedOverview> | null = null;
  private placesP: Promise<Places> | null = null;

  readonly baseUrl: string;
  private fetcher: Fetcher;

  constructor(baseUrl: string, fetcher: Fetcher = jsonFetch) {
    this.baseUrl = baseUrl;
    this.fetcher = fetcher;
  }

  /** Open a region: its index and its land/water/places. `baseUrl` ends with a slash, e.g. "/lvts/osm/suva/". */
  static async open(baseUrl: string, fetcher?: Fetcher): Promise<SuvaData> {
    const d = new SuvaData(baseUrl, fetcher);
    const [index, base] = await Promise.all([d.fetcher(`${baseUrl}index.json`), d.fetcher(`${baseUrl}base.json`)]) as [RegionIndex, Base];
    d.index = index;
    for (const [i, j] of index.tiles) d.existing.add(`${i}_${j}`);
    const land = base.land.map((r) => unpackRing(r));
    d.base = { land, landBounds: land.map(ringBounds), water: base.water.map((r) => unpackRing(r)), parks: base.parks.map((r) => unpackRing(r)), places: base.places };
    return d;
  }

  // ── tiles ────────────────────────────────────────────────────────────────
  tileIJ(x: number, z: number): [number, number] {
    return [Math.floor((x - this.index.tileX0) / this.index.tile), Math.floor((z - this.index.tileZ0) / this.index.tile)];
  }
  tileCorner(i: number, j: number): [number, number] { return [this.index.tileX0 + i * this.index.tile, this.index.tileZ0 + j * this.index.tile]; }
  hasTile(i: number, j: number) { return this.existing.has(`${i}_${j}`); }
  /** A tile if it's loaded already. */
  tileNow(i: number, j: number): LoadedTile | undefined { return this.tiles.get(`${i}_${j}`); }
  get loadedTiles(): LoadedTile[] { return [...this.tiles.values()]; }

  /** Load a tile (null if the region has none there: it's all sea). */
  tile(i: number, j: number): Promise<LoadedTile | null> {
    const key = `${i}_${j}`;
    if (!this.existing.has(key)) return Promise.resolve(null);
    const have = this.tiles.get(key);
    if (have) return Promise.resolve(have);
    let p = this.pending.get(key);
    if (!p) {
      p = this.fetcher(`${this.baseUrl}t_${key}.json`).then((raw) => {
        const t = decodeTile(raw as Tile, ...this.tileCorner(i, j));
        this.tiles.set(key, t);
        this.pending.delete(key);
        return t;
      }).catch((err) => { this.pending.delete(key); throw err; });
      this.pending.set(key, p);
    }
    return p;
  }

  /** The tiles within `radius` metres of a point that exist. */
  tilesNear(x: number, z: number, radius: number): [number, number][] {
    const [i0, j0] = this.tileIJ(x - radius, z - radius), [i1, j1] = this.tileIJ(x + radius, z + radius);
    const out: [number, number][] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (this.hasTile(i, j)) out.push([i, j]);
    return out;
  }

  /** Every tile the region has, for the map (the 3D view only loads the ones near the car). */
  get allTiles(): [number, number][] { return this.index.tiles; }

  overview(): Promise<DecodedOverview> {
    return (this.overviewP ??= (this.fetcher(`${this.baseUrl}overview.json`) as Promise<Overview>).then((o) => ({ roads: o.roads.map((r) => ({ c: r.c, ...(r.n ? { n: r.n } : {}), p: unpackRing(r.p) })) })));
  }
  places(): Promise<Places> { return (this.placesP ??= this.fetcher(`${this.baseUrl}places.json`) as Promise<Places>); }

  // ── questions ────────────────────────────────────────────────────────────
  /** Is this spot on land (inside the coastline)? */
  isLand(x: number, z: number): boolean {
    const { land, landBounds } = this.base;
    for (let k = 0; k < land.length; k++) {
      const b = landBounds[k];
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (pointInRing(x, z, land[k])) return true;
    }
    return false;
  }

  /** The nearest drivable road to a point (only from tiles that are loaded), within `max` metres of its edge. */
  roadAt(x: number, z: number, max = 12, named = false): RoadHit | null {
    const [ci, cj] = this.tileIJ(x, z);
    let best: RoadHit | null = null;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const t = this.tiles.get(`${i}_${j}`);
      if (!t) continue;
      for (const r of t.roads) {
        if (r.c > TRACK || (named && !r.n)) continue;
        const p = r.p;
        let d2 = Infinity;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const s = segDist2(x, z, p[k], p[k + 1], p[k + 2], p[k + 3]).d2;
          if (s < d2) d2 = s;
        }
        const edge = Math.sqrt(d2) - r.w / 2;
        if (edge > max) continue;
        // on equal footing, the bigger road
        if (!best || edge < best.edge - 0.75 || (Math.abs(edge - best.edge) <= 0.75 && r.c < best.road.c)) best = { road: r, edge };
      }
    }
    return best;
  }

  /** The nearest named place of a kind (a suburb, say) to a point. */
  nearestPlace(x: number, z: number): Place | null {
    let best: Place | null = null, bd = Infinity;
    for (const p of this.base.places) {
      if (p.k === 'island' || p.k === 'locality') continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** Named places near a point, from the loaded tiles, nearest first. */
  poisNear(x: number, z: number, radius: number, kinds?: PoiKind[], max = 12): (Poi & { d: number })[] {
    const out: (Poi & { d: number })[] = [];
    const [ci, cj] = this.tileIJ(x, z);
    const reach = Math.ceil(radius / this.index.tile);
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) {
      const t = this.tiles.get(`${i}_${j}`);
      if (!t) continue;
      for (const p of t.pois) {
        if (kinds && !kinds.includes(p.k)) continue;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d <= radius) out.push({ ...p, d });
      }
    }
    return out.sort((a, b) => a.d - b.d).slice(0, max);
  }
}

/** Unpack a tile file's shapes to metres. */
export function decodeTile(t: Tile, ox: number, oz: number): LoadedTile {
  return {
    i: t.i, j: t.j, x0: ox, z0: oz,
    roads: t.roads.map((r) => ({ ...r, p: unpackRing(r.p, ox, oz) })),
    buildings: t.buildings.map((b) => ({ ...b, p: unpackRing(b.p, ox, oz) })),
    areas: t.areas.map((a) => ({ ...a, p: unpackRing(a.p, ox, oz) })),
    waterways: t.waterways.map((w) => ({ ...w, p: unpackRing(w.p, ox, oz) })),
    pois: t.pois.map((p) => ({ ...p, x: p.x + ox, z: p.z + oz })),
  };
}

