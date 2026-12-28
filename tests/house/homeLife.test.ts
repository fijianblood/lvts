// Home life (homeThings.ts), the game's own day (daynight.ts) and changing clothes (outfits.ts, and the
// shared world passing outfits on). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameHour, cycleAt, shiftTo, secondsToNight, DAY_MS, NIGHT_MS, CYCLE_MS, DAWN, DUSK } from '../../src/game/house/daynight.ts';
import {
  HomeState, THINGS, SWITCHES, CANDLES, CUPBOARDS, PLATES, DISHES, BURGER, BURGER_MENU, BURGER_ROOM, COOK_SECS, EAT_SECS, KETTLE_SECS, COOK_STARS,
  TV_CHANNELS, SWITCHED_ROOMS, switchedRoomAt, swingAngle, thingIndex, type Here,
} from '../../src/game/house/homeThings.ts';
import { ROOMS, PROPS, roomAt } from '../../src/game/house/layout.ts';
import { wearing } from '../../src/game/house/outfits.ts';
import { characterById } from '../../src/game/house/characters.ts';
import { cleanOutfit, CLOTHES } from '../../workers/neighbourhood/src/rules.ts';
import { World, type Conn, type Hooks } from '../../workers/neighbourhood/src/world.ts';

// ── the game's own day ──
test('day and night: 15 minutes of day, then 5 of night, the same for everyone', () => {
  assert.equal(DAY_MS, 15 * 60_000);
  assert.equal(NIGHT_MS, 5 * 60_000);
  assert.equal(gameHour(0), DAWN, 'a cycle starts at dawn');
  assert.ok(Math.abs(gameHour(DAY_MS - 1) - DUSK) < 0.01, 'the day ends at dusk');
  assert.equal(gameHour(CYCLE_MS), DAWN, 'and goes round again');
  // the beds offer sleep from 18:45 (engine isNight), which is where the night starts
  const night = (h: number) => h >= 18.75 || h < 5.5;
  let dayMs = 0;
  for (let t = 0; t < CYCLE_MS; t += 1000) if (!night(gameHour(t))) dayMs += 1000;
  assert.ok(Math.abs(dayMs - DAY_MS) < 2 * 60_000, `about 15 minutes awake (${dayMs / 60_000} min)`);
  // the hours only go forward
  let last = gameHour(0);
  for (let t = 1000; t < CYCLE_MS; t += 1000) { const h = gameHour(t); assert.ok(h > last || (last > 23 && h < 1), `forward at ${t}`); last = h; }
  for (const h of [0, 3, 6, 7, 12, 18, 18.75, 20, 23.9]) assert.ok(Math.abs(gameHour(cycleAt(h)) - h) < 1e-6, `cycleAt(${h}) undoes gameHour`);
  assert.equal(secondsToNight(0), DAY_MS / 1000);
  assert.equal(secondsToNight(DAY_MS + 1), 0);
});

test('day and night: sleeping moves your clock on to 7 in the morning, never back', () => {
  for (const at of [DAY_MS + 10_000, DAY_MS + NIGHT_MS - 5000, 123_456_789]) {
    const shift = shiftTo(at, 7);
    assert.ok(shift >= 0 && shift < CYCLE_MS);
    assert.ok(Math.abs(gameHour(at + shift) - 7) < 1e-6);
  }
});

// ── where things are ──
test('home: every switch, candle, cupboard and device sits in the room you use it from', () => {
  for (const t of THINGS.filter((x) => x.room !== BURGER_ROOM)) {
    const r = ROOMS.find((q) => q.id === t.room);
    assert.ok(r, `${t.id}: room ${t.room} exists`);
    assert.ok(t.x >= r.x0 - 0.1 && t.x <= r.x1 + 0.1 && t.z >= r.z0 - 0.1 && t.z <= r.z1 + 0.1, `${t.id} is in (or on the wall of) the ${r.name}`);
  }
  assert.equal(new Set(THINGS.map((t) => t.id)).size, THINGS.length, 'ids are unique');
  assert.equal(BURGER.length, 2, 'Noqu Burger has its counter and tray');
  for (const t of BURGER) {
    const r = ROOMS.find((q) => q.id === BURGER_ROOM)!;
    assert.ok(t.x > r.x0 && t.x < r.x1 && t.z > r.z0 && t.z < r.z1, `${t.id} is inside Noqu Burger`);
  }
});

test('home: each switched room has a ceiling light for its switch to turn off', () => {
  const lights = PROPS.filter((p) => p.kind === 'box' && p.emissive && !p.tex) as { min: number[]; max: number[] }[];
  for (const room of SWITCHED_ROOMS) {
    const n = lights.filter((p) => switchedRoomAt((p.min[0] + p.max[0]) / 2, (p.min[2] + p.max[2]) / 2) === room).length;
    assert.ok(n >= 1, `${room} has ${n} lights`);
  }
  assert.equal(SWITCHES.length, SWITCHED_ROOMS.length, 'one switch a room');
  for (const s of SWITCHES) {
    assert.ok(s.face && Math.hypot(...s.face) === 1, 'faces straight out of its wall');
    // a step out from the switch, the way it faces, you're in its room
    assert.equal(roomAt(s.x + s.face![0] * 0.3, s.z + s.face![1] * 0.3)?.id, s.room, `${s.id} faces into the ${s.room}`);
  }
});

test('home: doors swing out of the furniture, never into it', () => {
  for (const t of CUPBOARDS) for (const p of t.panels!) {
    if (t.kind === 'drawer') continue;
    const a = swingAngle(p), w = p.free - p.hinge;
    // the free end, turned about the hinge (three.js turns +x toward -z for a positive angle about y)
    const out = p.axis === 'z' ? -w * Math.sin(a) : w * Math.sin(a);
    assert.ok(out * p.out > 0.5 * Math.abs(w), `${t.id}: the free end swings out (${out.toFixed(2)})`);
  }
});

// ── the rules ──
const at = (room: string, more: Partial<Here> = {}): Here => ({ room, explore: false, crawl: false, ...more });

test('home: switches and candles', () => {
  const s = new HomeState();
  const k = thingIndex('switch-kitchen');
  assert.ok(s.available(k, at('kitchen')));
  assert.ok(!s.available(k, at('lounge')), 'not through the wall');
  assert.ok(!s.available(k, at('kitchen', { crawl: true })), 'the baby can’t reach');
  assert.match(s.prompt(k, 'E'), /off/);
  s.use(k, 0);
  assert.equal(s.lights.kitchen, false);
  assert.match(s.prompt(k, 'E'), /on/);
  const c = thingIndex(CANDLES[0].id);
  assert.equal(s.candlesIn('dining'), 0);
  assert.match(s.use(c, 0).say ?? '', /never leave/i);
  assert.equal(s.candlesIn('dining'), 1);
  s.use(c, 1);
  assert.equal(s.candlesIn('dining'), 0);
});

test('home: cupboards, the wardrobe (which opens the clothes card), the TV, fan and laptop', () => {
  const s = new HomeState();
  const f = thingIndex('fridge'), w = thingIndex('wardrobe'), tv = thingIndex('tv');
  s.use(f, 0);
  assert.ok(s.open[f]);
  assert.match(s.prompt(f, 'E'), /Close the fridge/);
  assert.equal(s.use(w, 0).clothes, true, 'opening the wardrobe offers clothes');
  assert.equal(s.use(w, 0).clothes, undefined, 'closing it does not');
  const seen: string[] = [];
  for (let i = 0; i < TV_CHANNELS.length; i++) { s.use(tv, 0); seen.push(TV_CHANNELS[s.tv]); }
  assert.deepEqual(seen, [...TV_CHANNELS.slice(1), 'LvTS'], 'the channels go round and back to the LvTS logo');
  assert.ok(s.fan);
  s.use(thingIndex('fan'), 0);
  assert.ok(!s.fan);
  s.use(thingIndex('laptop'), 0);
  assert.ok(s.laptop);
  const kettle = thingIndex('kettle');
  s.use(kettle, 10);
  assert.ok(!s.available(kettle, at('kitchen')), 'already on');
  assert.equal(s.step(10 + KETTLE_SECS - 0.1).length, 0);
  assert.match(s.step(10 + KETTLE_SECS).map((o) => o.say).join(), /boiled/);
});

test('home: cook a dish, it’s served at the table, eat it; a star for each dish once', () => {
  const s = new HomeState();
  const stove = thingIndex('stove');
  assert.equal(s.use(stove, 0).menu, 'cook');
  s.pick('cook', 1, 0);
  assert.ok(!s.available(stove, at('kitchen')), 'one pot at a time');
  assert.deepEqual(s.step(COOK_SECS - 0.1), []);
  const done = s.step(COOK_SECS);
  assert.equal(done[0].stars, COOK_STARS);
  assert.match(done[0].say ?? '', new RegExp(DISHES[1].name));
  assert.equal(s.plates[0], 1, 'served on the first plate');
  const plate = thingIndex(PLATES[0].id);
  assert.ok(s.available(plate, at('dining')));
  assert.match(s.prompt(plate, 'E'), /butter chicken/);
  s.use(plate, 20);
  assert.match(s.step(20 + EAT_SECS).map((o) => o.say).join(), /Yum/);
  assert.equal(s.plates[0], null);
  // the same dish again: no more stars
  s.pick('cook', 1, 30);
  assert.equal(s.step(30 + COOK_SECS)[0].stars, 0);
  // a full table
  for (let i = 0; i < PLATES.length; i++) { s.pick('cook', 0, 100 + i * 20); s.step(100 + i * 20 + COOK_SECS); }
  assert.ok(s.plates.every((p, i) => (p !== null) === (PLATES[i].room === 'dining')), 'the dining table is full, and nothing went up to the treehouse');
  s.pick('cook', 2, 300);
  assert.match(s.step(300 + COOK_SECS)[0].say ?? '', /table's full/);
});

test('home: Noqu Burger: order at the counter, eat from the tray, only when exploring', () => {
  const s = new HomeState();
  const counter = thingIndex('burger-counter'), tray = thingIndex('burger-tray');
  assert.ok(!s.available(counter, at(BURGER_ROOM)), 'not in the hunt');
  assert.ok(s.available(counter, at(BURGER_ROOM, { explore: true })));
  assert.equal(s.use(counter, 0).menu, 'burger');
  s.pick('burger', 3, 0);
  assert.equal(BURGER_MENU[s.tray!].name, 'chips');
  assert.ok(!s.available(counter, at(BURGER_ROOM, { explore: true })), 'one tray at a time');
  assert.ok(s.available(tray, at(BURGER_ROOM, { explore: true })));
  s.use(tray, 5);
  assert.match(s.step(5 + EAT_SECS).map((o) => o.say).join(), /Noqu Burger/);
  assert.equal(s.tray, null);
});

// ── clothes ──
test('clothes: an outfit is two of the 16 colours and shorts or long; the baby keeps hers', () => {
  assert.deepEqual(cleanOutfit({ shirt: CLOTHES[0], pants: CLOTHES[3], longPants: true }), { shirt: CLOTHES[0], pants: CLOTHES[3], longPants: true });
  assert.equal(cleanOutfit({ shirt: '#123456', pants: CLOTHES[3], longPants: true }), null);
  assert.equal(cleanOutfit({ shirt: CLOTHES[0], pants: CLOTHES[3] }), null);
  const o = { shirt: CLOTHES[1], pants: CLOTHES[2], longPants: false };
  const zane = characterById('zane');
  assert.equal(wearing(zane.look, o).shirt, CLOTHES[1]);
  assert.equal(wearing(zane.look, null), zane.look);
  const aisha = characterById('aisha');
  assert.equal(wearing(aisha.look, o), aisha.look);
});

test('clothes: friends see your family character in your outfit (and a bad one is dropped)', async () => {
  const hooks: Hooks = { now: () => 1_800_000_000_000, random: (() => { let n = 0; return () => `q${++n}`; })(), approvedName: async () => null, isBanned: () => false, report: () => true, later: () => {} };
  const world = new World(hooks);
  const conn = () => { const sent: Record<string, unknown>[] = []; const c: Conn & { sent: typeof sent } = { sent, send: (m) => { sent.push(JSON.parse(m)); }, close: () => {}, save: () => {} }; return c; };
  const a = conn(), b = conn(), c = conn();
  world.connect(a, 'va');
  await world.message(a, JSON.stringify({ t: 'join', who: { kind: 'family', id: 'zane', o: { shirt: CLOTHES[4], pants: CLOTHES[11], longPants: true } }, p: [0, -3.6, 25, 0] }));
  world.connect(b, 'vb');
  await world.message(b, JSON.stringify({ t: 'join', who: { kind: 'family', id: 'mahala', o: { shirt: 'red', pants: CLOTHES[1], longPants: false } }, p: [2, -3.6, 25, 0] }));
  world.connect(c, 'vc');
  await world.message(c, JSON.stringify({ t: 'join', who: { kind: 'family', id: 'hussein' }, p: [4, -3.6, 25, 0] }));
  const players = c.sent.find((m) => m.t === 'welcome')!.players as { f?: string; o?: unknown }[];
  assert.deepEqual(players.find((p) => p.f === 'zane')?.o, { shirt: CLOTHES[4], pants: CLOTHES[11], longPants: true });
  assert.equal(players.find((p) => p.f === 'mahala')?.o, undefined, 'a bad outfit is just left off');
});
