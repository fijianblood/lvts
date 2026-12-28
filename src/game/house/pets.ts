// The pets' rules (Josese, Dec 2026): Loma the myna bird, the two dogs and the cat. Talk to one (buttons, or type to it in
// your own words), tell it to follow, stay, come, do a trick or go home, and it becomes your friend. Pets that spend time
// together with you become friends with each other too. Pure functions, no three.js, so they can be unit-tested; the
// drawing and walking are in petPals.ts. What you type to a pet is only read here, on your own device: it's never sent.
import type { XYZ } from './layout.ts';

export type PetId = 'loma' | 'bingo' | 'snowy' | 'kitty';
export type PetKind = 'bird' | 'dog' | 'cat';
export interface PetInfo { id: PetId; name: string; kind: PetKind; emoji: string; about: string; trick: string; }
/** In the order the engine numbers them. */
export const PALS: readonly PetInfo[] = [
  { id: 'loma', name: 'Loma', kind: 'bird', emoji: '🐦', about: 'Myna bird', trick: 'Loop the loop' },
  { id: 'bingo', name: 'Bingo', kind: 'dog', emoji: '🐶', about: 'Brown dog', trick: 'Spin round' },
  { id: 'snowy', name: 'Snowy', kind: 'dog', emoji: '🐶', about: 'White dog', trick: 'Spin round' },
  { id: 'kitty', name: 'Kitty', kind: 'cat', emoji: '🐱', about: 'Orange cat', trick: 'Big jump' },
];
export const petInfo = (id: PetId): PetInfo => PALS.find((p) => p.id === id)!;

/** Loma's perch: on the front lawn beside the driveway's low wall (clear of the drive, so the truck gets past), in view when you arrive. Its top is this high off the ground; its foot is solid. */
export const PERCH = { x: 11.7, z: 16.5, h: 1.3, r: 0.2 };

export type PetMode = 'home' | 'follow' | 'stay' | 'leaving';
export type PetWord = 'follow' | 'stay' | 'come' | 'home' | 'trick' | 'cuddle' | 'hello' | 'how' | 'joke' | 'friend' | 'love' | 'thanks' | 'who' | 'food' | 'sad';

// ── Friendship, kept on this device ────────────────────────────────────────
export interface PetMemory { /** Friendship points, by pet. */ points: Partial<Record<PetId, number>>; /** Pets who are friends with each other: pairKey()s. */ pals: string[] }
/** Points for each heart, 1 to 5. */
export const HEARTS = [1, 4, 9, 16, 25] as const;
export const heartsFor = (points: number): number => HEARTS.filter((n) => points >= n).length;
export const FRIEND_AT = 2, BEST_AT = HEARTS.length;
/** Stars you get, once for each pet, when it becomes your best friend. */
export const BEST_STARS = 2;
/** How long two pets are out with you, close together, before they're friends. */
export const PALS_SECONDS = 20;
export const pairKey = (a: PetId, b: PetId): string => [a, b].sort().join('+');

export function cleanMemory(v: unknown): PetMemory {
  const m = (v && typeof v === 'object' ? v : {}) as { points?: unknown; pals?: unknown };
  const pts = (m.points && typeof m.points === 'object' ? m.points : {}) as Record<string, unknown>;
  const points: PetMemory['points'] = {};
  for (const p of PALS) { const n = Number(pts[p.id]); if (Number.isFinite(n) && n > 0) points[p.id] = Math.min(999, Math.floor(n)); }
  const good = new Set(PALS.flatMap((a) => PALS.filter((b) => b.id > a.id).map((b) => pairKey(a.id, b.id))));
  return { points, pals: Array.isArray(m.pals) ? [...new Set(m.pals.filter((x): x is string => typeof x === 'string' && good.has(x)))] : [] };
}

export interface Grown { memory: PetMemory; hearts: number; /** What it just became, if this took it there. */ became: 'friend' | 'best' | null }
export function befriend(m: PetMemory, id: PetId, by = 1): Grown {
  const was = heartsFor(m.points[id] ?? 0), points = { ...m.points, [id]: Math.min(999, (m.points[id] ?? 0) + by) }, hearts = heartsFor(points[id]!);
  return { memory: { ...m, points }, hearts, became: was < BEST_AT && hearts >= BEST_AT ? 'best' : was < FRIEND_AT && hearts >= FRIEND_AT ? 'friend' : null };
}

const KEY = 'noqublox-pets';
export function loadPets(): PetMemory { try { return cleanMemory(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return cleanMemory(null); } }
export function savePets(m: PetMemory) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage unavailable: friends for this visit */ } }

// ── Understanding what you say ─────────────────────────────────────────────
/** In this order: the first that fits wins, so "don't follow me" is stay and "come home" is home. */
const WORDS: [PetWord, RegExp][] = [
  ['stay', /\b(stay|wait|stop|sit|freeze|halt|don'?t (follow|come|move)|do not (follow|come|move))\b/],
  ['home', /\b(go|come|back|run|fly)\b.*\b(home|house|perch|yard)\b|^home$/],
  ['follow', /\b(follow|with me|let'?s (go|walk|explore|fly)|join me|muri au)\b/],
  ['come', /\b(come|here|lako mai)\b/],
  ['trick', /\b(tricks?|spin|roll|jump|loop|dance|flip|fly)\b/],
  ['joke', /\b(joke|funny|laugh)\b/],
  ['friend', /\b(friends?|buddy|pal|bff)\b/],
  ['cuddle', /\b(pet|cuddle|hug|pat|stroke|scratch|belly|kiss)\b/],
  ['love', /\b(love|like you|good (boy|girl|bird|dog|cat|kitty|loma)|cute|beautiful|clever|best)\b/],
  ['food', /\b(hungry|eat|food|treat|bone|fish|seed|snack)\b/],
  ['how', /\bhow('?s| are| is)\b|\byou (ok|okay|good)\b/],
  ['who', /\b(who|what) are you\b|\byour name\b|\bwho'?s\b/],
  ['sad', /\b(sad|lonely|scared|upset|cry|crying|bored)\b/],
  ['thanks', /\b(thanks?|thank you|vinaka)\b/],
  ['hello', /\b(bula|hello|hi|hey|hiya|good (morning|afternoon|evening))\b/],
];
/** What you mean, and whether it's for all of them ("everyone, follow me"). Null when it can't tell. */
export function understand(text: string): { word: PetWord; all: boolean } | null {
  const t = text.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const all = /\b(all|everyone|everybody|both|pets|guys|you two)\b/.test(t);
  for (const [word, re] of WORDS) if (re.test(t)) return { word, all };
  return null;
}
export const SAY_MAX = 80;

// ── What they say back ─────────────────────────────────────────────────────
type Lines = Partial<Record<PetWord | 'lost', readonly string[]>>;
const BIRD: Lines = {
  follow: ["Let's go, {you}! I'll fly beside you.", 'Yay, an adventure! Lead the way, {you}.'],
  stay: ["Okay, I'll wait right here.", "I'll keep watch from here, {you}."],
  come: ['Coming, {you}!', 'Whoosh! On my way!'],
  home: ["I'll be on my perch if you need me. Moce, {you}!"],
  trick: ['Watch this! Wheeee!', 'Loop the loop!'],
  cuddle: ['Chirp! That tickles my feathers.', 'Ooh, a bit to the left. Chirp!'],
  hello: ["Bula, {you}! I'm Loma. Want to explore?", 'Bula vinaka, {you}! What shall we do today?'],
  how: ["I'm flying high, vinaka! How about you?", 'Chirpy as ever, {you}!'],
  joke: ["What's a bird's favourite kind of maths? Owl-gebra!", 'Why do birds fly home? Because it is too far to walk!', 'What do you call a parrot that flew away? A polygon!'],
  friend: ["I'd love to be your friend, {you}!", 'Friends fly together. Tell me to follow you!'],
  love: ['Aww, vinaka {you}! You are the best too.', "You make my feathers fluffy, {you}!"],
  thanks: ['Any time, {you}!', 'Vinaka to you too!'],
  who: ["I'm Loma, the LvTS myna bird. I live right here in Raiwai!"],
  food: ['I like fruit and seeds. Is there a mango tree round here?'],
  sad: ["I'm here with you, {you}. Talking to Mum, Dad or someone you trust helps too.", "Let's take a slow walk together. It's good to tell a grown-up you trust how you feel."],
  lost: ['Chirp? Try "follow me", "stay", "do a trick" or "tell me a joke".'],
};
const DOG: Lines = {
  follow: ['Woof! (tail wagging, ready to go)', 'Arf arf! (bounces round your feet)'],
  stay: ['(sits down and waits) Woof.'],
  come: ['(comes running) Woof woof!'],
  home: ['Woof! (trots off to the back yard)'],
  trick: ['(spins round and round) Arf!'],
  cuddle: ['(rolls over for a belly rub) Woof!', '(licks your hand)'],
  hello: ['Woof woof! (so happy to see you, {you})'],
  how: ['(wags its tail so hard its whole body wiggles)'],
  joke: ['(tilts its head) …Woof? (then rolls about laughing)'],
  friend: ['(puts a paw on your foot) Woof!'],
  love: ['(jumps up and licks your face) Arf!'],
  thanks: ['(gives you a paw)'],
  who: ['Woof! (shows you the tag on its collar)'],
  food: ['(sits very, very nicely and stares at your pockets)'],
  sad: ['(leans against your leg and stays close to you)'],
  lost: ['(tilts its head) Woof? Try "follow me", "stay" or "do a trick".'],
};
const CAT: Lines = {
  follow: ['Meow. (stretches, then pads after you)', 'Mrrp! (tail up, coming along)'],
  stay: ['(curls its tail round its paws and sits)'],
  come: ['(trots over) Mrrp?'],
  home: ['Meow. (off for a nap on the back walkway)'],
  trick: ['(wiggles… and LEAPS!) Meow!'],
  cuddle: ['Purrrrr… (rubs its head on your hand)', 'Purrr… (closes its eyes)'],
  hello: ['Meow, {you}. (slow blink: that means it likes you)'],
  how: ['Purrr… (that means very well)'],
  joke: ['(knocks a brick off the step and looks at you)'],
  friend: ['(rubs against your legs) Purrr!'],
  love: ['(slow blink) Purrrrr.'],
  thanks: ['Mrrp.'],
  who: ['Meow. (it is Kitty, and this is Kitty\'s yard)'],
  food: ['MEOW! (runs a circle round its bowl)'],
  sad: ['(sits on your feet and purrs until you feel better)'],
  lost: ['(blinks) Try "follow me", "stay" or "do a trick".'],
};
export function reply(id: PetId, word: PetWord | 'lost', you: string, n: number): string {
  const kind = petInfo(id).kind, lines = (kind === 'bird' ? BIRD : kind === 'dog' ? DOG : CAT)[word] ?? ['…'];
  return lines[((n % lines.length) + lines.length) % lines.length].replaceAll('{you}', you);
}
/** The words that send it off or set it going, so the card can step out of the way. */
export const isOrder = (w: PetWord) => w === 'follow' || w === 'stay' || w === 'come' || w === 'home';
/** What it does next: null leaves it as it is. */
export const modeAfter = (w: PetWord): PetMode | null => (w === 'follow' || w === 'come' ? 'follow' : w === 'stay' ? 'stay' : w === 'home' ? 'leaving' : null);

// ── Where each one goes beside you ─────────────────────────────────────────
/** Turned from the way you face (+ is to your right), and how far: in view, but not in the way of what you're looking at. */
const SLOTS: readonly [number, number][] = [[0.5, 3.3], [-0.55, 3.2], [0.95, 2.9], [-1.0, 2.8]];
/** The spot for follower number `n`, before anything in the way is thought about. `reach` (0 to 1) pulls it in closer, `spread` in towards the way you face. */
export function slotFor(pos: readonly [number, number], yaw: number, n: number, reach = 1, spread = 1): [number, number] {
  const [a, d] = SLOTS[n % SLOTS.length], face = yaw - a * spread;
  return [pos[0] - Math.sin(face) * d * reach, pos[1] - Math.cos(face) * d * reach];
}
/** Too far behind (or stuck): it catches up beside you instead of walking all the way. */
export const CATCH_UP = { far: 13, stuck: 2.2 };
export const mustCatchUp = (at: XYZ, pos: readonly [number, number], stuckFor: number): boolean =>
  Math.hypot(at[0] - pos[0], at[2] - pos[1]) > CATCH_UP.far || stuckFor > CATCH_UP.stuck;
