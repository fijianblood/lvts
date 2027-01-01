// The star shops: Jack's of Fiji sells things to wear, R.C. Manubhai sells car parts, and you pay in stars.
// Spending never takes back a place you've opened: the places open on every star you've ever earned (chores.ts),
// and the shops take from what you haven't spent yet. All kept on this device.

export type StarItemFor = 'me' | 'car' | 'drone';
export interface StarItem { id: string; name: string; emoji: string; for: StarItemFor; price: number; shop: string }

export const STAR_ITEMS: StarItem[] = [
  { id: 'shades', name: 'Sunglasses', emoji: '🕶️', for: 'me', price: 3, shop: 'jacks' },
  { id: 'hibiscus', name: 'Hibiscus flower', emoji: '🌺', for: 'me', price: 3, shop: 'jacks' },
  { id: 'sunhat', name: 'Sun hat', emoji: '👒', for: 'me', price: 5, shop: 'jacks' },
  { id: 'backpack', name: 'Backpack', emoji: '🎒', for: 'me', price: 6, shop: 'jacks' },
  { id: 'gold-rims', name: 'Gold rims', emoji: '🛞', for: 'car', price: 5, shop: 'manubhai' },
  { id: 'spoiler', name: 'Rear spoiler', emoji: '🏁', for: 'car', price: 6, shop: 'manubhai' },
  { id: 'light-bar', name: 'Roof light bar', emoji: '💡', for: 'car', price: 6, shop: 'manubhai' },
  { id: 'underglow', name: 'Neon underglow', emoji: '🌈', for: 'car', price: 8, shop: 'manubhai' },
  // the drone's parts (droneField.ts), at the Noqu Drones workbench: bought with stars you earned, then fitted by you
  { id: 'drone-frame', name: 'Frame', emoji: '🦴', for: 'drone', price: 6, shop: 'drones' },
  { id: 'drone-motors', name: 'Four motors', emoji: '⚙️', for: 'drone', price: 8, shop: 'drones' },
  { id: 'drone-props', name: 'Propellers', emoji: '🌀', for: 'drone', price: 4, shop: 'drones' },
  { id: 'drone-battery', name: 'Battery', emoji: '🔋', for: 'drone', price: 6, shop: 'drones' },
  { id: 'drone-brain', name: 'Flight computer', emoji: '🧠', for: 'drone', price: 8, shop: 'drones' },
  { id: 'drone-camera', name: 'Camera', emoji: '📷', for: 'drone', price: 6, shop: 'drones' },
];

export interface Wardrobe { spent: number; owned: string[]; worn: string[] }
const KEY = 'noqublox-wardrobe';

export const shopItems = (shopId: string) => STAR_ITEMS.filter((i) => i.shop === shopId);
export const wallet = (stars: number, w: Wardrobe) => Math.max(0, stars - w.spent);

export function loadWardrobe(): Wardrobe {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Wardrobe> | null;
    const known = (a: unknown) => (Array.isArray(a) ? a.filter((id): id is string => STAR_ITEMS.some((i) => i.id === id)) : []);
    const owned = known(raw?.owned);
    return { spent: Math.max(0, Math.floor(Number(raw?.spent) || 0)), owned, worn: known(raw?.worn).filter((id) => owned.includes(id)) };
  } catch { return { spent: 0, owned: [], worn: [] }; }
}
export function saveWardrobe(w: Wardrobe) { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode: kept for this visit */ } }

/** Buy an item with unspent stars (and put it on; a drone's part you fit yourself). Null if it's unknown, already yours, or you're short. */
export function buy(w: Wardrobe, id: string, stars: number): Wardrobe | null {
  const item = STAR_ITEMS.find((i) => i.id === id);
  if (!item || w.owned.includes(id) || wallet(stars, w) < item.price) return null;
  return { spent: w.spent + item.price, owned: [...w.owned, id], worn: item.for === 'drone' ? w.worn : [...w.worn, id] };
}
/** Put on or take off something you own. */
export function toggleWear(w: Wardrobe, id: string): Wardrobe {
  if (!w.owned.includes(id)) return w;
  return { ...w, worn: w.worn.includes(id) ? w.worn.filter((x) => x !== id) : [...w.worn, id] };
}
