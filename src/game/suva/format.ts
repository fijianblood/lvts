// The map files the Suva view reads (public/osm/<region>/). They are made from
// OpenStreetMap by tools/osm/build.ts, so the street names, roads, buildings and
// places in the game are the ones on openstreetmap.org.
//
//   index.json    the region, its size, which tiles exist, where to start
//   base.json     the land (from the coastline), the big water and the parks, the suburb names
//   overview.json every named road in one file, for the whole-of-Suva map
//   places.json   every named place and street, for the map's search
//   t_<i>_<j>.json  one square kilometre: all its roads, buildings, small areas, waterways, places
//
// Positions are metres from the region's origin: x to the east, z to the south
// (the same way round as the game and three.js, where -z is north).
// In the files, a shape's points are one flat list of whole decimetres: the first
// point is measured from the tile's corner, every later point from the one before.
//
// © OpenStreetMap contributors, Open Database Licence (ODbL): https://www.openstreetmap.org/copyright

export const FORMAT = 1;

/** One tile is this many metres square. */
export const TILE_M = 1000;

export const ATTRIBUTION = '© OpenStreetMap contributors';
export const ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';

// ── roads ──────────────────────────────────────────────────────────────────
/** Road classes, biggest first. Everything from `PATH` down is for people on foot or bikes, not cars. */
export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'service', 'track', 'path'] as const;
export const [MOTORWAY, TRUNK, PRIMARY, SECONDARY, TERTIARY, RESIDENTIAL, SERVICE, TRACK, PATH] = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
/** How wide a road is drawn and driven, when OpenStreetMap doesn't say (m). */
export const ROAD_WIDTH = [14, 13, 12, 10, 8, 6.5, 4.2, 3.2, 1.6] as const;

/** Road flags. */
export const ONEWAY = 1, BRIDGE = 2, TUNNEL = 4;

// ── areas, buildings, places ───────────────────────────────────────────────
export const AREA_KINDS = ['water', 'wetland', 'park', 'wood', 'farm', 'beach', 'parking', 'pitch', 'industrial', 'commercial', 'cemetery'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export const BUILDING_KINDS = ['building', 'house', 'apartments', 'commercial', 'industrial', 'civic', 'worship', 'shed'] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];

/** What a named place is, for the map's pins, the search and the "nearby" list. */
export const POI_KINDS = ['stay', 'food', 'shop', 'health', 'edu', 'worship', 'civic', 'transport', 'sight', 'sport', 'park', 'fuel', 'bank'] as const;
export type PoiKind = (typeof POI_KINDS)[number];

export const POI_LABEL: Record<PoiKind, string> = {
  stay: 'Place to stay', food: 'Food & drink', shop: 'Shop', health: 'Health', edu: 'School & university', worship: 'Place of worship',
  civic: 'Public service', transport: 'Transport', sight: 'Sight', sport: 'Sport & leisure', park: 'Park', fuel: 'Fuel', bank: 'Bank & ATM',
};
export const POI_EMOJI: Record<PoiKind, string> = {
  stay: '🛏️', food: '🍽️', shop: '🛍️', health: '🏥', edu: '🎓', worship: '🛐', civic: '🏛️', transport: '🚌', sight: '📸', sport: '🏟️', park: '🌳', fuel: '⛽', bank: '🏦',
};

export const PLACE_KINDS = ['city', 'suburb', 'neighbourhood', 'village', 'island', 'locality'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

// ── the files ──────────────────────────────────────────────────────────────
export interface RegionIndex {
  format: number;
  id: string;
  name: string;
  origin: { lat: number; lon: number };
  /** west, south, east, north (degrees) */
  bbox: [number, number, number, number];
  /** The region in metres from the origin. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  tile: number;
  /** Tile corner (x, z in metres) of tile column i, row j is (tileX0 + i * tile, tileZ0 + j * tile). */
  tileX0: number;
  tileZ0: number;
  /** The tiles that exist ([i, j]); the others are all sea. */
  tiles: [number, number][];
  generated: string;
  /** When OpenStreetMap's data was current (the newest edit in what was downloaded). */
  osmNewest: string;
  attribution: string;
  start: { street: string; x: number; z: number; yaw: number };
  counts: { roads: number; buildings: number; named: number; streets: number; stays: number };
}

/** A shape, flat and in metres, ready to draw. */
export type Ring = number[];

export interface Road {
  id: number;
  /** A road class (ROAD_CLASSES index). */
  c: number;
  /** Its name, from OpenStreetMap. */
  n?: string;
  ref?: string;
  /** ONEWAY | BRIDGE | TUNNEL */
  f: number;
  /** Width in metres. */
  w: number;
  /** x0, z0, x1, z1, ... */
  p: Ring;
}

export interface Building {
  id: number;
  p: Ring;
  /** Height in metres; 0 when OpenStreetMap doesn't say. */
  h: number;
  k: number;
  n?: string;
}

export interface Area {
  id: number;
  k: number;
  p: Ring;
  n?: string;
}

export interface Waterway { id: number; n?: string; w: number; p: Ring }

export interface Poi {
  k: PoiKind;
  n: string;
  x: number;
  z: number;
  /** hotel, hostel, guest_house, apartment, resort... for a place to stay; the OpenStreetMap tag otherwise. */
  t?: string;
  /** Stars, for a place to stay. */
  s?: number;
  /** Its website, if OpenStreetMap has one. */
  web?: string;
}

export interface Place { k: PlaceKind; n: string; x: number; z: number }

export interface Tile {
  i: number;
  j: number;
  roads: Road[];
  buildings: Building[];
  areas: Area[];
  waterways: Waterway[];
  pois: Poi[];
}

export interface Base {
  /** Land: polygons, the first ring of each is the outline (holes are not used). */
  land: Ring[];
  /** Big lakes, rivers' mouths and the like. */
  water: Ring[];
  parks: Ring[];
  places: Place[];
}

export interface Overview {
  /** Every named road (and every main road), simplified. */
  roads: { c: number; n?: string; p: Ring }[];
}

export interface Places {
  streets: { n: string; c: number; x: number; z: number; len: number }[];
  pois: Poi[];
}

// ── packing: whole decimetres, each point measured from the one before ──────
/** Pack metres into the files' flat list (first point from the corner `ox, oz`). */
export function packRing(ring: Ring, ox = 0, oz = 0): number[] {
  const out: number[] = [];
  let px = ox, pz = oz;
  for (let i = 0; i < ring.length; i += 2) {
    const x = Math.round((ring[i] - ox) * 10) / 10 + ox, z = Math.round((ring[i + 1] - oz) * 10) / 10 + oz;   // snap to 0.1 m
    out.push(Math.round((x - px) * 10), Math.round((z - pz) * 10));
    px = x; pz = z;
  }
  return out;
}

/** The other way: back to metres from the corner. */
export function unpackRing(packed: number[], ox = 0, oz = 0): Ring {
  const out: number[] = new Array(packed.length);
  let x = ox, z = oz;
  for (let i = 0; i < packed.length; i += 2) {
    x += packed[i] / 10; z += packed[i + 1] / 10;
    out[i] = x; out[i + 1] = z;
  }
  return out;
}

/** Cheap rounding for single numbers in the files (metres to a decimetre). */
export const dm = (v: number) => Math.round(v * 10) / 10;
