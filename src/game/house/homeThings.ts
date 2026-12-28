// Home life (the kids, Dec 2026): light switches and candles, cupboards, fridges, a drawer and the wardrobe
// that open and shut, the TV, the fan, the laptop and the kettle, cooking at the stove and eating at the
// table, and ordering at Noqu Burger.
//
// Pure data and the rules, no three.js (homeLife.ts draws it and moves it), so it can be unit-tested.
// Everything here is kept for this visit only, on this device: lights, doors and plates start fresh each game.

import { ROOMS, ROAD_Y, C, TREEHUT, TREEHOUSE_Y } from './layout.ts';
import { TREE_KITCHEN, TREE_TV, TREE_CONSOLE } from './treehouse.ts';
import { SHOP_INSIDES } from './shopInsides.ts';

export type ThingKind = 'switch' | 'candle' | 'cupboard' | 'drawer' | 'wardrobe' | 'tv' | 'fan' | 'laptop' | 'kettle' | 'stove' | 'plate' | 'counter' | 'tray' | 'console';

/** A cupboard door (or a drawer's front): a flat panel on the front face of the furniture. */
export interface Panel {
  /** The face is the plane x = at (or z = at); `out` is which way is out of it. */
  axis: 'x' | 'z';
  at: number;
  out: 1 | -1;
  /** Along the face: the hinge end and the free end (a drawer: either end), and the panel's bottom and top. */
  hinge: number;
  free: number;
  y0: number;
  y1: number;
  color: string;
}

export type Inside = 'fridge' | 'drinks' | 'pantry' | 'plates' | 'clothes' | 'drawer';

export interface Thing {
  id: string;
  kind: ThingKind;
  name: string;
  /** Its middle: you use it when you're near it and facing it. */
  x: number;
  y: number;
  z: number;
  reach: number;
  /** The room you have to be in to use it (so nothing works through a wall). A switch lights this room. */
  room: string;
  panels?: Panel[];
  inside?: Inside;
  /** A switch: which way its plate faces (the wall's normal, in x and z). */
  face?: [number, number];
}

const roomName = (id: string) => ROOMS.find((r) => r.id === id)?.name ?? id;

// ── the light switches: one by the door of each room with a ceiling light ──
const sw = (room: string, x: number, z: number, face: [number, number]): Thing =>
  ({ id: `switch-${room}`, kind: 'switch', name: `${roomName(room).toLowerCase()} light`, x, y: 1.25, z, reach: 1.5, room, face });
export const SWITCHES: Thing[] = [
  sw('kids', 6.28, 1.25, [1, 0]),
  sw('bed3', 6.28, -3.65, [1, 0]),
  sw('bath', 4.92, 1.2, [-1, 0]),
  sw('back', 4.92, -2.2, [-1, 0]),
  sw('master', 6.3, -4.08, [0, -1]),
  sw('hall', 5.08, 1.9, [1, 0]),
  sw('kitchen', 4.88, 2.585, [0, 1]),
  sw('dining', 6.12, 8.95, [-1, 0]),
  sw('lounge', 6.28, 12.55, [1, 0]),
  sw('veranda', 6.75, 13.11, [0, 1]),
];
/** The rooms whose lights have a switch. */
export const SWITCHED_ROOMS = SWITCHES.map((s) => s.room);

/** The room with a switch that a point (a ceiling light) is in, if any. */
export function switchedRoomAt(x: number, z: number): string | null {
  const r = ROOMS.find((q) => SWITCHED_ROOMS.includes(q.id) && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
  return r ? r.id : null;
}

// ── candles ──
const candle = (id: string, room: string, x: number, y: number, z: number): Thing => ({ id: `candle-${id}`, kind: 'candle', name: 'candle', x, y, z, reach: 1.5, room });
export const CANDLES: Thing[] = [
  candle('dining-1', 'dining', 2.95, 0.78, 9.75),
  candle('dining-2', 'dining', 2.95, 0.78, 11.65),
  candle('coffee', 'lounge', 9.3, 0.48, 7.95),
  candle('window', 'lounge', 10.65, 0.75, 3.3),
  candle('master', 'master', 9.55, 0.55, -7.15),
];

// ── things that open: the two fridges, the pantry, the kitchen's top cupboards, the wardrobe and a drawer ──
const z = (at: number, out: 1 | -1, hinge: number, free: number, y0: number, y1: number, color: string): Panel => ({ axis: 'z', at, out, hinge, free, y0, y1, color });
const x = (at: number, out: 1 | -1, hinge: number, free: number, y0: number, y1: number, color: string): Panel => ({ axis: 'x', at, out, hinge, free, y0, y1, color });
export const CUPBOARDS: Thing[] = [
  { id: 'fridge', kind: 'cupboard', name: 'fridge', x: 4.35, y: 1.0, z: 3.32, reach: 1.7, room: 'kitchen', inside: 'fridge',
    panels: [z(3.32, 1, 4.75, 3.95, 1.07, 1.74, C.fridge), z(3.32, 1, 4.75, 3.95, 0.03, 1.04, C.fridge)] },
  { id: 'pantry', kind: 'cupboard', name: 'pantry', x: 0.7, y: 1.1, z: 4.85, reach: 1.7, room: 'kitchen', inside: 'pantry',
    panels: [x(0.7, 1, 4.25, 4.85, 0.03, 2.17, C.darkWood), x(0.7, 1, 5.45, 4.85, 0.03, 2.17, C.darkWood)] },
  { id: 'cupboard-left', kind: 'cupboard', name: 'cupboard', x: 0.925, y: 1.8, z: 2.95, reach: 1.6, room: 'kitchen', inside: 'plates',
    panels: [z(2.95, 1, 0.4, 0.925, 1.46, 2.19, C.darkWood), z(2.95, 1, 1.45, 0.925, 1.46, 2.19, C.darkWood)] },
  { id: 'cupboard-right', kind: 'cupboard', name: 'cupboard', x: 3.15, y: 1.8, z: 2.95, reach: 1.6, room: 'kitchen', inside: 'plates',
    panels: [z(2.95, 1, 2.4, 3.15, 1.46, 2.19, C.darkWood), z(2.95, 1, 3.9, 3.15, 1.46, 2.19, C.darkWood)] },
  { id: 'drinks-fridge', kind: 'cupboard', name: 'drinks fridge', x: 4.925, y: 0.9, z: 12.25, reach: 1.7, room: 'dining', inside: 'drinks',
    panels: [z(12.25, -1, 5.25, 4.6, 0.03, 1.68, '#b8bcc0')] },
  { id: 'wardrobe', kind: 'wardrobe', name: 'wardrobe', x: 10.3, y: 1.0, z: -6.525, reach: 1.8, room: 'master', inside: 'clothes',
    panels: [x(10.3, -1, -7.45, -6.525, 0.03, 2.07, C.darkWood), x(10.3, -1, -5.6, -6.525, 0.03, 2.07, C.darkWood)] },
  { id: 'drawer', kind: 'drawer', name: 'drawer', x: 9.55, y: 0.45, z: -6.9, reach: 1.4, room: 'master', inside: 'drawer',
    panels: [z(-6.9, 1, 9.3, 9.8, 0.3, 0.52, C.darkWood)] },
];
/** How far a drawer slides out (m), and how far a door swings (rad). */
export const DRAWER_OUT = 0.32, DOOR_SWING = 1.75;

/** The angle a panel's pivot turns to when open (about y), so its free end swings out of the face. */
export function swingAngle(p: Panel): number {
  const d = Math.sign(p.free - p.hinge);
  return (p.axis === 'z' ? -p.out * d : p.out * d) * DOOR_SWING;
}

// ── the treehouse (treehouse.ts): its kitchen downstairs, its TV and game console upstairs ──
const TK = TREE_KITCHEN, TY = TREEHOUSE_Y;
export const TREE_THINGS: Thing[] = [
  { id: 'tree-fridge', kind: 'cupboard', name: 'fridge', x: (TK.fridge[0] + TK.fridge[1]) / 2, y: TY + 0.9, z: TK.front, reach: 1.6, room: 'treehouse', inside: 'fridge',
    panels: [z(TK.front, 1, TK.fridge[0], TK.fridge[1], TY + 1.02, TY + 1.53, C.fridge), z(TK.front, 1, TK.fridge[0], TK.fridge[1], TY + 0.03, TY + 0.99, C.fridge)] },
  { id: 'tree-stove', kind: 'stove', name: 'stove', x: TK.stove, y: TY + TK.top, z: TK.front, reach: 1.6, room: 'treehouse' },
  { id: 'tree-tv', kind: 'tv', name: 'TV', x: TREE_TV.x, y: TREEHUT.up + TREE_TV.y, z: TREE_TV.z, reach: 2.4, room: 'treetop' },
  { id: 'tree-console', kind: 'console', name: 'game console', x: TREE_CONSOLE.x, y: TREEHUT.up + 0.55, z: TREE_CONSOLE.z, reach: 1.1, room: 'treetop' },
];

// ── devices, the stove and the table ──
export const TV_CHANNELS = ['LvTS', 'Noqu Toons', 'Noqu Weather', 'Noqu Sports', 'Off'] as const;
export const DEVICES: Thing[] = [
  { id: 'tv', kind: 'tv', name: 'TV', x: 10.74, y: 0.95, z: 8.2, reach: 3.8, room: 'lounge' },
  { id: 'fan', kind: 'fan', name: 'fan', x: 7.9, y: 0.9, z: -2.45, reach: 1.7, room: 'bed3' },
  { id: 'laptop', kind: 'laptop', name: 'laptop', x: 0.64, y: 0.78, z: 10.35, reach: 1.5, room: 'dining' },
  { id: 'kettle', kind: 'kettle', name: 'kettle', x: 5.95, y: 1.05, z: 7.2, reach: 1.5, room: 'kitchen' },
  { id: 'stove', kind: 'stove', name: 'stove', x: 1.875, y: 0.9, z: 3.2, reach: 1.7, room: 'kitchen' },
];
/** The places at the dining table where a cooked meal is served. */
export const PLATES: Thing[] = [[2.62, 9.9], [3.28, 9.9], [2.62, 11.2], [3.28, 11.2]].map(([px, pz], i) =>
  ({ id: `plate-${i + 1}`, kind: 'plate', name: 'plate', x: px, y: 0.78, z: pz, reach: 1.4, room: 'dining' }));
PLATES.push({ id: 'tree-plate', kind: 'plate', name: 'plate', x: TK.table[0], y: TY + 0.745, z: TK.table[1], reach: 1.4, room: 'treehouse' });
/** Where each stove's cooking is served. */
const SERVED: Record<string, { room: string; table: string }> = { stove: { room: 'dining', table: 'the dining table' }, 'tree-stove': { room: 'treehouse', table: 'the treehouse table' } };

// ── Noqu Burger: the counter where you order, and the table your tray goes on ──
const NB = SHOP_INSIDES.find((s) => s.id === 'noqu-burger');
/** The shop's inside (shopInsides.ts): side walls, the front wall's inside face, the floor. */
const NBf = 31.6 + 0.12;
export const BURGER_ROOM = 'in-noqu-burger';
export const BURGER: Thing[] = NB ? [
  { id: 'burger-counter', kind: 'counter', name: 'counter', x: (NB.x0 + NB.x1) / 2, y: ROAD_Y + 1.0, z: NBf + 1.95, reach: 1.9, room: BURGER_ROOM },
  { id: 'burger-tray', kind: 'tray', name: 'tray', x: NB.x0 + 0.12 + 1.0, y: ROAD_Y + 0.76, z: NBf + 1.3, reach: 1.5, room: BURGER_ROOM },
] : [];
/** Where Noqu Burger's menu board hangs (the board on its back wall), for homeLife.ts to draw the menu on. */
export const BURGER_BOARD = NB ? { x: (NB.x0 + NB.x1) / 2, y: ROAD_Y + 2.6, z: 37.6 - 0.12 - 0.055, w: 3.0, h: 0.7 } : null;

export const THINGS: Thing[] = [...SWITCHES, ...CANDLES, ...CUPBOARDS, ...DEVICES, ...PLATES, ...BURGER, ...TREE_THINGS];
export const thingIndex = (id: string) => THINGS.findIndex((t) => t.id === id);

// ── what's on the menus ──
export interface Dish { id: string; name: string; emoji: string; color: string }
/** Cooked at the stove, served with rice and roti. */
export const DISHES: Dish[] = [
  { id: 'chicken-curry', name: 'chicken curry', emoji: '🍛', color: '#d98a1e' },
  { id: 'butter-chicken', name: 'butter chicken', emoji: '🍗', color: '#e8743b' },
  { id: 'lamb-curry', name: 'lamb curry', emoji: '🍖', color: '#8a3b16' },
  { id: 'bean-curry', name: 'bean curry', emoji: '🫘', color: '#a2531f' },
];
/** At Noqu Burger (free: keep your stars for the star shops). */
export const BURGER_MENU: Dish[] = [
  { id: 'noqu-burger', name: 'Noqu Burger', emoji: '🍔', color: '#c47a2c' },
  { id: 'cheeseburger', name: 'cheeseburger', emoji: '🧀', color: '#f2b705' },
  { id: 'chicken-burger', name: 'chicken burger', emoji: '🍗', color: '#e0a050' },
  { id: 'chips', name: 'chips', emoji: '🍟', color: '#f2c14e' },
  { id: 'drink', name: 'cold drink', emoji: '🥤', color: '#d63a2f' },
  { id: 'ice-cream', name: 'ice cream', emoji: '🍦', color: '#f8e7c9' },
];

/** Seconds: cooking a pot, eating a plate (or a tray), the kettle coming to the boil. */
export const COOK_SECS = 12, EAT_SECS = 2.4, KETTLE_SECS = 6;
/** Stars for cooking each dish the first time in a game (cooking for the family is a chore too). */
export const COOK_STARS = 1;

export type Sound = 'click' | 'puff' | 'door' | 'bubble' | 'ding' | 'munch' | 'pickup';
export type MenuId = 'cook' | 'burger';
export interface Menu { id: MenuId; title: string; note: string; options: { label: string; emoji: string }[] }
export const MENUS: Record<MenuId, Menu> = {
  cook: { id: 'cook', title: '🍳 What shall we cook?', note: 'Served with rice and roti, on the table.', options: DISHES.map((d) => ({ label: cap(d.name), emoji: d.emoji })) },
  burger: { id: 'burger', title: '🍔 Noqu Burger', note: "What can we get you? It's on the house today.", options: BURGER_MENU.map((d) => ({ label: cap(d.name), emoji: d.emoji })) },
};
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

/** What happens when you use something: words on screen, a sound, a menu or the clothes card to open, stars earned. */
export interface Outcome { say?: string; sound?: Sound; menu?: MenuId; clothes?: boolean; stars?: number }

/** Where you are and who you are, for what you can use. */
export interface Here { room: string | undefined; explore: boolean; crawl: boolean }

/** The state of everything at home (and your Noqu Burger tray), and the rules. */
export class HomeState {
  readonly things: Thing[];
  /** Each switched room's lights (all on to start with, as the house always was). */
  lights: Record<string, boolean> = Object.fromEntries(SWITCHED_ROOMS.map((r) => [r, true]));
  lit: boolean[];
  open: boolean[];
  tv = 0;
  /** The treehouse's TV: its channel, and whether the game console is on it instead. */
  treeTv = 0;
  game = false;
  /** The stove the cooking menu was opened at (its thing's id). */
  private stoveAt = 'stove';
  fan = true;
  laptop = false;
  kettleUntil = -1;
  cooking: { dish: number; until: number; at: string } | null = null;
  /** What's on each plate at the table (a dish), or null. */
  plates: (number | null)[] = PLATES.map(() => null);
  eating: { plate: number; until: number } | null = null;
  /** What's on your tray at Noqu Burger, and when you finish eating it. */
  tray: number | null = null;
  trayUntil = -1;
  /** Dishes cooked this game (each earns its star once). */
  private cooked = new Set<string>();

  constructor(things: Thing[] = THINGS) {
    this.things = things;
    this.lit = things.map(() => false);
    this.open = things.map(() => false);
  }

  /** Can you use thing i from where you are? */
  available(i: number, h: Here): boolean {
    const t = this.things[i];
    if (!t || h.room !== t.room) return false;
    switch (t.kind) {
      case 'tv': case 'fan': case 'console': return true;
      case 'plate': return this.plates[PLATES.findIndex((p) => p.id === t.id)] !== null && !this.eating;
      case 'counter': return h.explore && !h.crawl && this.tray === null;
      case 'tray': return h.explore && this.tray !== null && this.trayUntil < 0;
      case 'kettle': return !h.crawl && this.kettleUntil < 0;
      case 'stove': return !h.crawl && !this.cooking;
      default: return !h.crawl;
    }
  }

  /** What the E prompt says. */
  prompt(i: number, key: string): string {
    const t = this.things[i];
    switch (t.kind) {
      case 'switch': return `${key} · Turn the ${t.name} ${this.lights[t.room] ? 'off' : 'on'} 💡`;
      case 'candle': return this.lit[i] ? `${key} · Blow out the candle` : `${key} · Light the candle 🕯️`;
      case 'wardrobe': return this.open[i] ? `${key} · Close the wardrobe` : `${key} · Open the wardrobe 👕 (change your clothes)`;
      case 'cupboard': case 'drawer': return `${key} · ${this.open[i] ? 'Close' : 'Open'} the ${t.name}`;
      case 'tv': { const on = t.id === 'tree-tv' ? this.treeTv : this.tv, next = TV_CHANNELS[(on + 1) % TV_CHANNELS.length]; return `${key} · ${next === 'Off' ? 'Turn the TV off' : on === TV_CHANNELS.length - 1 ? 'Turn the TV on' : `Change channel: ${next}`} 📺`; }
      case 'console': return `${key} · ${this.game ? 'Turn the game console off' : 'Put Brick Racer on the game console'} 🎮`;
      case 'fan': return `${key} · Turn the fan ${this.fan ? 'off' : 'on'}`;
      case 'laptop': return `${key} · ${this.laptop ? 'Close' : 'Open'} the laptop 💻`;
      case 'kettle': return `${key} · Boil the kettle ☕`;
      case 'stove': return `${key} · Cook something 🍳`;
      case 'plate': { const d = this.plates[PLATES.findIndex((p) => p.id === t.id)]; return `${key} · Eat the ${d !== null ? DISHES[d].name : 'food'} 😋`; }
      case 'counter': return `${key} · Order at the counter 🍔`;
      case 'tray': return `${key} · Eat your ${this.tray !== null ? BURGER_MENU[this.tray].name : 'food'} 😋`;
    }
  }

  /** Use thing i. `now` is the game's clock in seconds. */
  use(i: number, now: number): Outcome {
    const t = this.things[i];
    switch (t.kind) {
      case 'switch': this.lights[t.room] = !this.lights[t.room]; return { sound: 'click' };
      case 'candle': {
        this.lit[i] = !this.lit[i];
        return this.lit[i] ? { sound: 'puff', say: '🕯️ Candle lit. Never leave a candle burning on its own!' } : { sound: 'puff' };
      }
      case 'cupboard': case 'drawer': this.open[i] = !this.open[i]; return { sound: 'door' };
      case 'wardrobe': this.open[i] = !this.open[i]; return this.open[i] ? { sound: 'door', clothes: true } : { sound: 'door' };
      case 'console': this.game = !this.game; return { sound: 'click', say: this.game ? '🎮 Brick Racer! Grab a bean bag.' : '🎮 Console off' };
      case 'tv': if (t.id === 'tree-tv') {
        this.game = false;
        this.treeTv = (this.treeTv + 1) % TV_CHANNELS.length;
        return { sound: 'click', say: `📺 ${TV_CHANNELS[this.treeTv] === 'Off' ? 'TV off' : TV_CHANNELS[this.treeTv]}` };
      }
        this.tv = (this.tv + 1) % TV_CHANNELS.length; return { sound: 'click', say: `📺 ${TV_CHANNELS[this.tv] === 'Off' ? 'TV off' : TV_CHANNELS[this.tv]}` };
      case 'fan': this.fan = !this.fan; return { sound: 'click', say: this.fan ? '🌀 Fan on' : '🌀 Fan off' };
      case 'laptop': this.laptop = !this.laptop; return { sound: 'click' };
      case 'kettle': this.kettleUntil = now + KETTLE_SECS; return { sound: 'click', say: '☕ The kettle is on…' };
      case 'stove': this.stoveAt = t.id; return { menu: 'cook' };
      case 'counter': return { menu: 'burger' };
      case 'plate': {
        const k = PLATES.findIndex((p) => p.id === t.id);
        this.eating = { plate: k, until: now + EAT_SECS };
        return { sound: 'munch' };
      }
      case 'tray': this.trayUntil = now + EAT_SECS; return { sound: 'munch' };
    }
  }

  /** You picked something from a menu. */
  pick(menu: MenuId, choice: number, now: number): Outcome {
    if (menu === 'cook') {
      const d = DISHES[choice];
      if (!d || this.cooking) return {};
      this.cooking = { dish: choice, until: now + COOK_SECS, at: this.stoveAt };
      return { sound: 'bubble', say: `🍳 Cooking ${d.name}… it'll be ready in ${COOK_SECS} seconds.` };
    }
    const b = BURGER_MENU[choice];
    if (!b || this.tray !== null) return {};
    this.tray = choice;
    return { sound: 'ding', say: `${b.emoji} Here's your ${b.name}! It's on a tray at the table near the door.` };
  }

  /** Move the clock on: the kettle boils, the pot's done, a plate or the tray is eaten. What happened, to say. */
  step(now: number): Outcome[] {
    const out: Outcome[] = [];
    if (this.kettleUntil >= 0 && now >= this.kettleUntil) {
      this.kettleUntil = -1;
      out.push({ sound: 'ding', say: "☕ The kettle's boiled! Time for a cup of tea." });
    }
    if (this.cooking && now >= this.cooking.until) {
      const d = DISHES[this.cooking.dish], { room, table } = SERVED[this.cooking.at];
      this.cooking = null;
      const free = this.plates.findIndex((p, k) => p === null && PLATES[k].room === room);
      const first = !this.cooked.has(d.id);
      this.cooked.add(d.id);
      if (free < 0) out.push({ sound: 'ding', say: `${d.emoji} The ${d.name} is ready, but the table's full! Eat something first.` });
      else {
        this.plates[free] = DISHES.indexOf(d);
        out.push({ sound: 'ding', say: `${d.emoji} The ${d.name} is ready! It's on ${table}, with rice and roti.${first ? ` +${COOK_STARS} ⭐` : ''}`, stars: first ? COOK_STARS : 0 });
      }
    }
    if (this.eating && now >= this.eating.until) {
      const d = this.plates[this.eating.plate];
      this.plates[this.eating.plate] = null;
      this.eating = null;
      if (d !== null) out.push({ say: `😋 Yum! That ${DISHES[d].name} was delicious. Vinaka!` });
    }
    if (this.trayUntil >= 0 && now >= this.trayUntil) {
      const b = this.tray !== null ? BURGER_MENU[this.tray] : null;
      this.tray = null;
      this.trayUntil = -1;
      if (b) out.push({ say: `😋 Yum! Vinaka, Noqu Burger! Come back any time.` });
    }
    return out;
  }

  /** How far through the job each thing is (0 to 1), or -1: for the drawings (steam, food going down). */
  cookingT(now: number, at = 'stove') { return this.cooking?.at === at ? 1 - (this.cooking.until - now) / COOK_SECS : -1; }
  kettleT(now: number) { return this.kettleUntil >= 0 ? 1 - (this.kettleUntil - now) / KETTLE_SECS : -1; }
  eatT(now: number, plate: number) { return this.eating?.plate === plate ? 1 - (this.eating.until - now) / EAT_SECS : 0; }
  trayT(now: number) { return this.trayUntil >= 0 ? 1 - (this.trayUntil - now) / EAT_SECS : 0; }

  /** Lit candles in a room (they give a little light when the lights are off). */
  candlesIn(room: string | undefined): number {
    let n = 0;
    this.things.forEach((t, i) => { if (t.kind === 'candle' && t.room === room && this.lit[i]) n++; });
    return n;
  }
}
