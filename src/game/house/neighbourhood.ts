// Explore Your Neighbourhood: the street outside the front gate, the shop spots
// along it, the offers businesses can put in them, and visitors' characters.
//
// Visitors' characters live on the LvTS Neighbourhood server
// (workers/neighbourhood). A new character only appears to other people after
// LvTS approves it. Until the server is set up, a visitor's character is kept
// on their own device and the street shows only the family.

import { ROAD_Y, MCFARLANE, heightAt, type XYZ } from './layout.ts';
import { SHOPS, SHOP_FRONTS, type ShopKind } from './shops.ts';
import type { Character, Look } from './characters.ts';
import { cleanLook, cleanName, type VisitorCharacter, type VisitorLook } from '../../../workers/neighbourhood/src/rules.ts';

import { cleanTower, type TowerState } from './towerSite.ts';
export { SKIN, HAIR, CLOTHES, SIZES, cleanName, cleanLook, type VisitorLook, type VisitorCharacter } from '../../../workers/neighbourhood/src/rules.ts';

declare const __NEIGHBOURHOOD_API__: string | undefined;
/** Where the server lives (set at build time; see vite.config.ts). */
export const API = (typeof __NEIGHBOURHOOD_API__ === 'string' ? __NEIGHBOURHOOD_API__ : '').replace(/\/+$/, '');

// ── The street ─────────────────────────────────────────────────────────────
/** Where you can walk along McFarlane Road in explore mode: the road and the footpath across it (the side road is separate). */
export const STREET = MCFARLANE;
/** The shopfronts face the road along this line. */
export const SHOP_LINE = 31.6;
const SHOP_DEPTH = 6;

/** How an offer is unlocked in the game. */
export type Unlock =
  | { type: 'visit' }                       // walk up to the shop
  | { type: 'stars'; stars: number }        // have this many ⭐ from chores
  | { type: 'chip' };                       // have found the Golden Chip this game

export interface Offer {
  id: string;
  /** "Free soft drink with any pie", "10% off phone repairs". */
  title: string;
  details: string;
  kind: 'free' | 'discount';
  unlock: Unlock;
  /**
   * What the player shows at the shop. It is in the website's code, so anyone
   * determined could find it: only use it for offers a business is happy to
   * give anyone who asks. Limited or one-per-person offers need codes from the
   * server (planned for a later stage).
   */
  code: string;
  terms: string;
  /** YYYY-MM-DD (Fiji). The offer only shows between these dates. */
  from?: string;
  until?: string;
}

export interface ShopSpot {
  id: string;
  /** The business's name as it appears on the sign and its panel. */
  name: string;
  kind: ShopKind;
  /** Along the street (x, metres). */
  x0: number;
  x1: number;
  /** Wall and sign colours. */
  wall: string;
  sign: string;
  /** The business's logo in public/neighbourhood/logos/, on the sign board above the front. */
  logo?: string;
  logoBg?: string;
  sub?: string;
  /** A photo of the real shopfront in public/neighbourhood/ (e.g. 'shop-1.jpg'), shown on the front of the building. */
  photo?: string;
  blurb: string;
  offers: Offer[];
}

/**
 * The shops across the road, from the list in shops.ts (add a shop there and
 * the row grows). Offers go in `OFFERS` below, by shop id, once a business has
 * agreed to them.
 */
export const OFFERS: Record<string, Offer[]> = {};
export const SHOP_SPOTS: ShopSpot[] = SHOPS.map((d, i) => ({
  id: d.id, name: d.name, kind: d.kind, x0: SHOP_FRONTS[i].x0, x1: SHOP_FRONTS[i].x1, wall: d.wall, sign: d.sign,
  logo: d.logo, logoBg: d.logoBg, sub: d.sub, blurb: d.blurb, offers: OFFERS[d.id] ?? [],
}));
export const shopBox = (s: ShopSpot) => ({ x0: s.x0, x1: s.x1, z0: SHOP_LINE, z1: SHOP_LINE + SHOP_DEPTH, y: ROAD_Y });

/** Is an offer showing today? `today` is YYYY-MM-DD. */
export const offerLive = (o: Offer, today: string) => (!o.from || today >= o.from) && (!o.until || today <= o.until);

/** Has the player unlocked an offer? */
export function unlocked(o: Offer, s: { stars: number; golden: boolean }) {
  if (o.unlock.type === 'visit') return true;
  if (o.unlock.type === 'stars') return s.stars >= o.unlock.stars;
  return s.golden;
}

/**
 * Where visitors' characters stand, like guests who've come to the house (the family are all inside). On the front
 * veranda first (the owner, Dec 2026): the first VERANDA_SPOTS of them, 1.5 m apart so you can walk between them,
 * clear of the furniture, the front door, the veranda gate and where the hunt starts. Any more stand in the front
 * garden, clear of the treehouse and its ladder.
 */
const VERANDA: [number, number, number][] = [
  // x, z, facing: along the house wall looking out to the garden, by the railing looking in, at the east end looking at the door
  [2.5, 13.55, Math.PI], [4.0, 13.55, Math.PI], [5.5, 13.55, Math.PI],
  [3.25, 14.88, 0], [10.3, 14.88, 0.6], [11.8, 14.4, Math.PI / 2],
];
export const VERANDA_SPOTS = VERANDA.length;
export const VISITOR_SPOTS: XYZ[] = ([
  ...VERANDA.map(([x, z]) => [x, z] as const),
  [4.9, 16], [7.7, 16], [10.3, 16], [-2.1, 16.1], [6.3, 16.7], [9, 16.8], [-0.9, 17.2], [4.9, 17.5], [10.6, 17.5],
  [7.7, 17.6], [-2.1, 18.1], [6.3, 18.2], [9.3, 18.3], [10.7, 19], [5.1, 19.1], [8, 19.1], [-1, 19.2], [6.5, 19.7],
  [9.4, 19.8], [4.3, 20.4], [-2.1, 20.3], [0.7, 20.3], [10.8, 20.5], [8, 20.6], [-0.7, 20.9], [6.6, 21.2], [9.5, 21.3],
] as const).map(([x, z]) => [x, heightAt(x, z), z] as XYZ);
/** Which way visitor i faces (on the veranda, as above; in the garden, roughly at the house). */
export const visitorYaw = (i: number) => (i < VERANDA.length ? VERANDA[i][2] : ((i % 3) - 1) * 0.35);

// ── Turning a visitor's look into a 3D character ───────────────────────────
const HEIGHT = { kid: 1.25, teen: 1.58, adult: 1.74 } as const;

export function visitorLook(v: VisitorLook): Look {
  return {
    height: HEIGHT[v.size], build: v.size === 'kid' ? 0.92 : 1.05, skin: v.skin, hair: v.hair, hairStyle: v.hairStyle,
    shirt: v.shirt, pants: v.pants, longPants: v.longPants, beard: v.beard, earrings: v.earrings ? '#d4a537' : undefined,
    shoes: '#2f3237', kind: v.size === 'kid' ? 'kid' : 'adult',
  };
}

const line = (name: string) => (room: string | null) =>
  room ? `Bula! I'm ${name}, new in the neighbourhood. Someone said the Golden Chip is in the ${room}.` : `Bula! I'm ${name}. Vinaka for visiting the neighbourhood!`;

/** A character for the game from a visitor's name and look. `mine` is the visitor's own (playable as 'me'). */
export function visitorCharacter(name: string, look: VisitorLook, id: string, mine: boolean): Character {
  const l = visitorLook(look);
  return {
    id: mine ? 'me' : `v:${id}`, name, role: mine ? 'You' : 'Neighbour', group: mine ? 'you' : 'visitors',
    perk: mine ? 'Your own character, made by you' : 'A visitor to the neighbourhood',
    look: l, eye: Math.round(l.height * 0.92 * 100) / 100, walk: 2.6, run: 4.4, radius: look.size === 'kid' ? 0.25 : 0.28,
    thirdDist: look.size === 'kid' ? 2.2 : 2.6, line: line(name),
  };
}

// ── Your own character, kept on this device ────────────────────────────────
const KEY = 'neighbourhood-me-v1';
export type Sharing = 'local' | 'pending' | 'approved' | 'offline';
export interface Mine { name: string; look: VisitorLook; id?: string; key?: string; status?: 'pending' | 'approved' }

export function loadMine(): Mine | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Mine;
    const name = cleanName(m.name), look = cleanLook(m.look);
    return name && look ? { ...m, name, look } : null;
  } catch { return null; }
}
export function storeMine(m: Mine | null) {
  try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

export const DEFAULT_LOOK: VisitorLook = { size: 'adult', skin: '#93603f', hair: '#16110e', hairStyle: 'short', shirt: '#3b82f6', pants: '#1f2937', longPants: false, beard: false, earrings: false };

// ── Talking to the server ──────────────────────────────────────────────────
export async function call<T>(method: string, path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: T | { error: string } }> {
  if (!API) return { ok: false, status: 0, data: { error: 'Sharing is not switched on yet.' } };
  try {
    const res = await fetch(API + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({ error: 'Unexpected answer from the server.' }));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "The neighbourhood server can't be reached right now." } };
  }
}

/** Everyone's approved characters (empty if the server can't be reached). */
export async function fetchNeighbours(): Promise<VisitorCharacter[]> {
  const r = await call<{ characters: VisitorCharacter[] }>('GET', '/characters');
  if (!r.ok || !('characters' in r.data)) return [];
  return r.data.characters.filter((c) => cleanName(c.name) && cleanLook(c.look));
}

/** How far Noqu Tower has got (null if the server can't be reached). */
export async function fetchTower(): Promise<TowerState | null> {
  const r = await call<{ tower: unknown }>('GET', '/tower');
  return r.ok && 'tower' in r.data ? cleanTower(r.data.tower) : null;
}

/** A truckload tipped at the tower, or a pallet the crane put on top. `status` 0: the server couldn't be reached. */
export async function towerCall(what: 'deliver' | 'lift'): Promise<{ ok: boolean; status: number; tower?: TowerState; error?: string; made?: string }> {
  const r = await call<{ tower: unknown; made?: string; error?: string }>('POST', `/tower/${what}`);
  const d = r.data as { tower?: unknown; made?: string; error?: string };
  return { ok: r.ok, status: r.status, tower: d.tower ? cleanTower(d.tower) : undefined, error: d.error, made: d.made };
}

/** Today's riddles from Loma's riddle brain (none if it hasn't written any yet, null if the server can't be reached). */
export async function fetchRiddles(): Promise<{ day: string; riddles: unknown[] } | null> {
  const r = await call<{ day: string; riddles: unknown[] }>('GET', '/riddles/today');
  if (!r.ok || !('day' in r.data) || typeof r.data.day !== 'string' || !Array.isArray(r.data.riddles)) return null;
  return { day: r.data.day, riddles: r.data.riddles };
}

/** Save your character: on this device straight away, and on the server for approval. */
export async function shareMine(m: Mine): Promise<{ mine: Mine; sharing: Sharing; message?: string }> {
  storeMine(m);
  if (!API) return { mine: m, sharing: 'local' };
  const r = m.id && m.key
    ? await call<{ id: string; status: 'pending' | 'approved' }>('PUT', `/characters/${m.id}`, { key: m.key, name: m.name, look: m.look })
    : await call<{ id: string; key: string; status: 'pending' }>('POST', '/characters', { name: m.name, look: m.look });
  if (r.ok && 'status' in r.data) {
    const next: Mine = { ...m, id: r.data.id, status: r.data.status, key: 'key' in r.data && typeof r.data.key === 'string' ? r.data.key : m.key };
    storeMine(next);
    return { mine: next, sharing: next.status === 'approved' ? 'approved' : 'pending' };
  }
  // the server didn't take it (bad name, limit reached, unreachable): it's still saved on this device
  if (r.status === 404 && m.id) { const fresh = { name: m.name, look: m.look }; storeMine(fresh); return shareMine(fresh); }
  return { mine: m, sharing: r.status === 0 ? 'offline' : 'local', message: 'error' in r.data ? r.data.error : undefined };
}

/** Delete your character: from the server (if it was shared) and from this device. */
export async function deleteMine(m: Mine): Promise<void> {
  if (API && m.id && m.key) await call('DELETE', `/characters/${m.id}`, { key: m.key });
  storeMine(null);
}

/** Has LvTS approved your character yet? */
export async function checkMine(m: Mine): Promise<Sharing> {
  if (!API) return 'local';
  if (!m.id || !m.key) return 'local';
  const r = await call<{ status: 'pending' | 'approved' }>('POST', `/characters/${m.id}`, { key: m.key });
  if (r.ok && 'status' in r.data) { if (r.data.status !== m.status) storeMine({ ...m, status: r.data.status }); return r.data.status; }
  return r.status === 0 ? 'offline' : 'local';
}
