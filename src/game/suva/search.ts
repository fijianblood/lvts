// Searching the map's streets and places by name (the names are OpenStreetMap's).
import { POI_EMOJI, POI_LABEL, ROAD_CLASSES, type Places, type Poi } from './format.ts';

/** What a place to stay is, in words. */
export function stayLabel(t?: string): string {
  switch (t) {
    case 'hotel': return 'Hotel';
    case 'hostel': return 'Hostel';
    case 'guest_house': return 'Guest house';
    case 'motel': return 'Motel';
    case 'apartment': return 'Apartments';
    case 'resort': return 'Resort';
    case 'chalet': return 'Chalet';
    case 'camp_site': return 'Camp site';
    default: return 'Place to stay';
  }
}

/** Metres as "350 m" or "1.4 km". */
export const km = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

export interface Hit { kind: 'street' | 'poi'; name: string; sub: string; emoji: string; x: number; z: number; poi?: Poi }

export function searchPlaces(places: Places, q: string, near: { x: number; z: number }, max = 8): Hit[] {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const words = t.split(/\s+/);
  const out: (Hit & { rank: number })[] = [];
  for (const s of places.streets) {
    const n = s.n.toLowerCase();
    if (!words.every((w) => n.includes(w))) continue;
    out.push({ kind: 'street', name: s.n, sub: `Street · ${ROAD_CLASSES[s.c]}`, emoji: '🛣️', x: s.x, z: s.z, rank: (n.startsWith(t) ? 0 : 1) + Math.hypot(s.x - near.x, s.z - near.z) / 1e5 });
  }
  for (const p of places.pois) {
    const n = p.n.toLowerCase();
    if (!words.every((w) => n.includes(w))) continue;
    out.push({ kind: 'poi', name: p.n, sub: p.k === 'stay' ? stayLabel(p.t) : POI_LABEL[p.k], emoji: POI_EMOJI[p.k], x: p.x, z: p.z, poi: p, rank: (n.startsWith(t) ? 0 : 1) + (p.k === 'stay' ? -0.2 : 0) + Math.hypot(p.x - near.x, p.z - near.z) / 1e5 });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, max);
}

