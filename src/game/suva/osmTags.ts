// What OpenStreetMap's tags mean for the Suva map: which ways are roads (and how
// big), which are buildings, what a named place is. Pure functions on a tag
// object, so tools/osm/build.ts and the tests share them.
import { ROAD_WIDTH, ONEWAY, BRIDGE, TUNNEL, AREA_KINDS, BUILDING_KINDS, PLACE_KINDS, type PoiKind, type PlaceKind } from './format.ts';

export type Tags = Record<string, string>;

const no = (v: string | undefined) => v === undefined || v === 'no' || v === 'false' || v === '0';
const yes = (v: string | undefined) => v !== undefined && !no(v);

// ── roads ──────────────────────────────────────────────────────────────────
const HIGHWAY_CLASS: Record<string, number> = {
  motorway: 0, motorway_link: 0, trunk: 1, trunk_link: 1, primary: 2, primary_link: 2, secondary: 3, secondary_link: 3, tertiary: 4, tertiary_link: 4,
  unclassified: 5, residential: 5, living_street: 5, road: 5, service: 6, track: 7,
  footway: 8, path: 8, cycleway: 8, pedestrian: 8, steps: 8, bridleway: 8,
};

export interface RoadInfo { c: number; f: number; w: number; n?: string; ref?: string; reverse: boolean }

/** A way's tags as a road, or null when it isn't one a car or a person could use (or it's only planned). */
export function roadFromTags(t: Tags): RoadInfo | null {
  const hw = t.highway;
  if (!hw || !(hw in HIGHWAY_CLASS)) return null;
  if (t.area === 'yes') return null;
  // parking aisles and private driveways are clutter on a map this size
  if (hw === 'service' && (t.service === 'parking_aisle' || t.service === 'driveway')) return null;
  const c = HIGHWAY_CLASS[hw];
  let f = 0;
  const ow = t.oneway;
  let reverse = false;
  if (ow === '-1' || ow === 'reverse') { f |= ONEWAY; reverse = true; }
  else if (yes(ow) || t.junction === 'roundabout') f |= ONEWAY;
  if (yes(t.bridge)) f |= BRIDGE;
  if (yes(t.tunnel)) f |= TUNNEL;
  // width: what the mapper wrote, else lanes, else the usual for that kind of road
  let w: number = ROAD_WIDTH[c];
  const wide = parseFloat(t.width ?? '');
  const lanes = parseInt(t.lanes ?? '', 10);
  if (Number.isFinite(wide) && wide >= 1 && wide <= 30) w = wide;
  else if (c <= 5 && Number.isFinite(lanes) && lanes >= 1 && lanes <= 8) w = Math.max(c === 5 ? 5.5 : 6, lanes * 3.2);
  w = Math.round(w * 2) / 2;
  const name = t.name?.trim();
  return { c, f, w, n: name || undefined, ref: t.ref?.trim() || undefined, reverse };
}

// ── buildings ──────────────────────────────────────────────────────────────
const BUILDING_BY_VALUE: Record<string, number> = {};
const put = (kind: (typeof BUILDING_KINDS)[number], values: string[]) => { for (const v of values) BUILDING_BY_VALUE[v] = BUILDING_KINDS.indexOf(kind); };
put('house', ['house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential', 'cabin', 'static_caravan', 'farm']);
put('apartments', ['apartments', 'dormitory', 'flats']);
put('commercial', ['commercial', 'retail', 'office', 'hotel', 'supermarket', 'kiosk', 'bank', 'restaurant', 'shop', 'mall']);
put('industrial', ['industrial', 'warehouse', 'factory', 'manufacture', 'hangar', 'storage_tank', 'silo']);
put('civic', ['school', 'university', 'hospital', 'government', 'public', 'civic', 'college', 'kindergarten', 'fire_station', 'train_station', 'transportation', 'clinic']);
put('worship', ['church', 'mosque', 'temple', 'chapel', 'cathedral', 'synagogue', 'shrine', 'religious', 'place_of_worship']);
put('shed', ['garage', 'garages', 'shed', 'roof', 'carport', 'hut', 'service', 'greenhouse', 'barn', 'stable', 'toilets', 'container']);

export interface BuildingInfo { k: number; h: number; n?: string }

/** A way's tags as a building (kind, height in metres or 0 when unknown), or null. */
export function buildingFromTags(t: Tags): BuildingInfo | null {
  const b = t.building;
  if (!b || no(b)) return null;
  let k = BUILDING_BY_VALUE[b] ?? 0;
  if (k === 0) {
    if (t.amenity === 'place_of_worship') k = BUILDING_KINDS.indexOf('worship');
    else if (t.shop || t.tourism === 'hotel') k = BUILDING_KINDS.indexOf('commercial');
    else if (t.amenity === 'school' || t.amenity === 'university' || t.amenity === 'hospital' || t.amenity === 'college') k = BUILDING_KINDS.indexOf('civic');
  }
  let h = 0;
  const hh = parseFloat(t.height ?? '');
  const levels = parseFloat(t['building:levels'] ?? '');
  if (Number.isFinite(hh) && hh > 0 && hh < 400) h = hh;
  else if (Number.isFinite(levels) && levels > 0 && levels < 120) h = levels * 3.2;
  h = Math.round(h * 10) / 10;
  return { k, h, n: t.name?.trim() || undefined };
}

// ── areas and water ────────────────────────────────────────────────────────
/** A closed way's tags as a flat area to colour in (an AREA_KINDS index), or -1. Buildings are not areas. */
export function areaKindFromTags(t: Tags): number {
  const k = (name: (typeof AREA_KINDS)[number]) => AREA_KINDS.indexOf(name);
  if (t.natural === 'water' || t.landuse === 'reservoir' || t.landuse === 'basin' || t.water === 'river' || t.waterway === 'riverbank') return k('water');
  if (t.natural === 'wetland' || t.natural === 'mangrove' || t.wetland) return k('wetland');
  if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'playground' || t.landuse === 'recreation_ground' || t.landuse === 'village_green' || t.landuse === 'grass' || t.landuse === 'meadow' || t.leisure === 'golf_course' || t.natural === 'grassland') return k('park');
  if (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub') return k('wood');
  if (t.landuse === 'farmland' || t.landuse === 'orchard' || t.landuse === 'plantation' || t.landuse === 'farmyard' || t.landuse === 'vineyard' || t.landuse === 'allotments') return k('farm');
  if (t.natural === 'beach' || t.natural === 'sand') return k('beach');
  if (t.amenity === 'parking') return k('parking');
  if (t.leisure === 'pitch' || t.leisure === 'sports_centre' || t.leisure === 'stadium' || t.leisure === 'track') return k('pitch');
  if (t.landuse === 'industrial' || t.landuse === 'quarry' || t.landuse === 'port') return k('industrial');
  if (t.landuse === 'commercial' || t.landuse === 'retail') return k('commercial');
  if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return k('cemetery');
  return -1;
}

/** A waterway line (river, stream, canal, drain): its usual width in metres, or 0 when the way isn't one. */
export function waterwayWidth(t: Tags): number {
  const w = t.waterway;
  if (!w) return 0;
  const given = parseFloat(t.width ?? '');
  if (Number.isFinite(given) && given > 0 && given < 200) return Math.max(1, Math.round(given));
  return w === 'river' ? 10 : w === 'canal' ? 6 : w === 'stream' ? 3 : w === 'drain' || w === 'ditch' ? 2 : 0;
}

// ── named places ───────────────────────────────────────────────────────────
/** What a named feature is, as a PoiKind, or null when it isn't one the map pins (the first match wins, so a hotel with a café is a hotel). */
export function poiKindFromTags(t: Tags): { k: PoiKind; t?: string } | null {
  const tour = t.tourism, am = t.amenity;
  if (tour && ['hotel', 'hostel', 'guest_house', 'motel', 'apartment', 'chalet', 'resort', 'camp_site', 'caravan_site', 'alpine_hut'].includes(tour)) return { k: 'stay', t: tour };
  if (t.building === 'hotel') return { k: 'stay', t: 'hotel' };
  if (am && ['bank', 'atm', 'bureau_de_change'].includes(am)) return { k: 'bank', t: am };
  if (am === 'fuel') return { k: 'fuel', t: am };
  if (am && ['hospital', 'clinic', 'doctors', 'dentist', 'pharmacy', 'veterinary'].includes(am)) return { k: 'health', t: am };
  if (t.healthcare && t.healthcare !== 'no') return { k: 'health', t: t.healthcare };
  if (am && ['school', 'university', 'college', 'kindergarten', 'library', 'language_school'].includes(am)) return { k: 'edu', t: am };
  if (am === 'place_of_worship') return { k: 'worship', t: t.religion ?? am };
  if (am && ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'food_court', 'ice_cream', 'biergarten', 'nightclub'].includes(am)) return { k: 'food', t: am };
  if (am && ['police', 'fire_station', 'townhall', 'courthouse', 'post_office', 'community_centre', 'embassy', 'public_building', 'social_facility'].includes(am)) return { k: 'civic', t: am };
  if (t.office === 'government' || t.office === 'diplomatic' || t.building === 'government') return { k: 'civic', t: t.office ?? 'government' };
  if (am && ['bus_station', 'taxi', 'ferry_terminal', 'car_rental'].includes(am)) return { k: 'transport', t: am };
  if (t.public_transport === 'station' || t.aeroway === 'terminal') return { k: 'transport', t: t.public_transport ?? 'terminal' };
  if (tour && ['attraction', 'museum', 'viewpoint', 'gallery', 'zoo', 'theme_park', 'artwork'].includes(tour)) return { k: 'sight', t: tour };
  if (t.historic && t.historic !== 'no') return { k: 'sight', t: t.historic };
  if (t.leisure && ['stadium', 'sports_centre', 'swimming_pool', 'fitness_centre', 'golf_course', 'pitch', 'marina', 'water_park'].includes(t.leisure)) return { k: 'sport', t: t.leisure };
  if (t.leisure && ['park', 'garden', 'nature_reserve', 'playground'].includes(t.leisure)) return { k: 'park', t: t.leisure };
  if (am === 'marketplace') return { k: 'shop', t: am };
  if (t.shop && t.shop !== 'no') return { k: 'shop', t: t.shop };
  return null;
}

/** A place name's kind (suburb, town...), or null. */
export function placeKindFromTags(t: Tags): PlaceKind | null {
  const p = t.place;
  if (!p || !t.name) return null;
  if (p === 'city' || p === 'town') return 'city';
  if (p === 'suburb' || p === 'quarter') return 'suburb';
  if (p === 'neighbourhood') return 'neighbourhood';
  if (p === 'village' || p === 'hamlet') return 'village';
  if (p === 'island' || p === 'islet') return 'island';
  if (p === 'locality') return 'locality';
  return null;
}

/** Stars as a number (1 to 5), from the `stars` tag. */
export function starsFromTags(t: Tags): number | undefined {
  const s = parseInt(t.stars ?? '', 10);
  return Number.isFinite(s) && s >= 1 && s <= 5 ? s : undefined;
}

/** A website worth linking to: http(s) only. */
export function webFromTags(t: Tags): string | undefined {
  const w = (t.website ?? t['contact:website'] ?? '').trim();
  if (!w) return undefined;
  const url = /^https?:\/\//i.test(w) ? w : `https://${w}`;
  try { const u = new URL(url); return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : undefined; } catch { return undefined; }
}

export const PLACE_RANK: Record<PlaceKind, number> = Object.fromEntries(PLACE_KINDS.map((k, i) => [k, i])) as Record<PlaceKind, number>;
