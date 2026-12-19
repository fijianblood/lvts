// Changing clothes (the kids, Dec 2026): pick what a family character wears (Home, Aunties & Uncles,
// Cousins) at the wardrobe in the main bedroom. Kept on this device, per character, and sent to the
// shared world so friends see it too. The colours are the same 16 the character maker uses
// (workers/neighbourhood/src/rules.ts CLOTHES), so the server can check them.
import { CLOTHES, cleanOutfit, type Outfit } from '../../../workers/neighbourhood/src/rules.ts';
import type { Look } from './characters.ts';

const KEY = 'noqublox-outfits';

/** Every outfit saved on this device, by character id. */
export function readOutfits(): Record<string, Outfit> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: Record<string, Outfit> = {};
    for (const [id, o] of Object.entries(raw)) { const ok = cleanOutfit(o); if (ok) out[id] = ok; }
    return out;
  } catch { return {}; }
}

/** Save one character's outfit (null puts their own clothes back). */
export function saveOutfit(id: string, o: Outfit | null) {
  try {
    const all = readOutfits();
    if (o) all[id] = o; else delete all[id];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* private mode: it lasts this visit only */ }
}

/** A character's look in an outfit (their own look if there's none). The baby keeps her own clothes. */
export function wearing(look: Look, o: Outfit | null | undefined): Look {
  if (!o || look.kind === 'baby') return look;
  return { ...look, shirt: o.shirt, pants: o.pants, longPants: o.longPants, print: undefined };
}

/** What a character is wearing now, as an outfit (to start the card from). */
export const outfitOf = (look: Look): Outfit => ({ shirt: look.shirt, pants: look.pants, longPants: !!look.longPants });

export { CLOTHES, cleanOutfit, type Outfit };
