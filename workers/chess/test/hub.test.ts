// Run with: npm test (in workers/chess)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hub, LIMITS, type Conn, type Game, type Saved } from '../src/hub.ts';

/** A pretend browser tab: keeps what the hub sends it. */
class Tab implements Conn {
  inbox: Record<string, any>[] = [];
  saved: Saved | null = null;
  closed = false;
  send(s: string) { this.inbox.push(JSON.parse(s)); }
  close() { this.closed = true; }
  save(s: Saved) { this.saved = s; }
  last(t: string) { return [...this.inbox].reverse().find((m) => m.t === t); }
  clear() { this.inbox = []; }
}

function setup(start = 1_000_000) {
  let clock = start;
  let n = 0;
  const stored = new Map<string, Game>();
  const hub = new Hub({
    now: () => clock,
    random: (bytes) => { n++; return `r${n}`.padEnd(bytes, 'abcdefgh'[n % 8]); },
    hash: async (s) => `h(${s})`,
    store: {
      list: async () => [...stored.values()].map((g) => structuredClone(g)),
      put: async (g) => { stored.set(g.code, structuredClone(g)); },
      delete: async (code) => { stored.delete(code); },
    },
  });
  const tab = (visitor = 'v1') => { const t = new Tab(); hub.connect(t, visitor); return t; };
  const say = (t: Tab, msg: object) => hub.message(t, JSON.stringify(msg));
  return { hub, tab, say, stored, tick: (ms: number) => { clock += ms; } };
}

/** Two players in a game: a made it as White, b joined as Black. */
async function game() {
  const s = setup();
  const a = s.tab('va'), b = s.tab('vb');
  await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: true, color: 'w' });
  const { code, token } = a.last('joined');
  await s.say(b, { t: 'join', code, name: 'Blue Shark 3' });
  return { ...s, a, b, code, tokenA: token, tokenB: b.last('joined').token };
}

test('a public challenge shows in the lobby, and goes when taken', async () => {
  const s = setup();
  const watcher = s.tab('vw');
  await s.say(watcher, { t: 'lobby' });
  assert.deepEqual(watcher.last('lobby').open, []);
  const a = s.tab('va');
  await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: true, color: 'w' });
  const joined = a.last('joined');
  assert.equal(joined.color, 'w');
  assert.ok(joined.token);
  assert.deepEqual(watcher.last('lobby').open.map((g: any) => [g.code, g.name, g.color]), [[joined.code, 'Gold Turtle 7', 'w']]);
  const b = s.tab('vb');
  await s.say(b, { t: 'join', code: joined.code, name: 'Blue Shark 3' });
  assert.equal(b.last('joined').color, 'b');
  assert.deepEqual(watcher.last('lobby').open, []);
  const view = a.last('game');
  assert.equal(view.white.name, 'Gold Turtle 7');
  assert.equal(view.black.name, 'Blue Shark 3');
  assert.equal(view.white.online && view.black.online, true);
});

test('a private challenge is never in the lobby, but its link works', async () => {
  const s = setup();
  const watcher = s.tab('vw');
  await s.say(watcher, { t: 'lobby' });
  const a = s.tab('va');
  await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: false, color: 'b' });
  assert.deepEqual(watcher.last('lobby').open, []);
  const b = s.tab('vb');
  await s.say(b, { t: 'peek', code: a.last('joined').code });
  assert.deepEqual(b.last('peek'), { t: 'peek', code: a.last('joined').code, name: 'Gold Turtle 7', color: 'w', open: true });
  await s.say(b, { t: 'join', code: a.last('joined').code, name: 'Blue Shark 3' });
  assert.equal(b.last('joined').color, 'w');
  await s.say(b, { t: 'peek', code: a.last('joined').code });
  assert.equal(b.last('peek').open, false);
});

test('moves are checked: turn, legality, and only the players can move', async () => {
  const g = await game();
  await g.say(g.b, { t: 'move', move: 'e7e5' });
  assert.match(g.b.last('error').message, /not your turn/);
  await g.say(g.a, { t: 'move', move: 'e2e5' });
  assert.match(g.a.last('error').message, /isn’t allowed/);
  await g.say(g.a, { t: 'move', move: 'e2e4' });
  await g.say(g.b, { t: 'move', move: 'e7e5' });
  assert.deepEqual(g.a.last('game').moves, ['e2e4', 'e7e5']);
  const stranger = g.tab('vs');
  await g.say(stranger, { t: 'move', move: 'g1f3' });
  assert.match(stranger.last('error').message, /not in a game/);
  // a seat can't be taken twice
  await g.say(stranger, { t: 'join', code: g.code, name: 'Calm Eel 1' });
  assert.match(stranger.last('error').message, /already took/);
});

test("checkmate ends the game (fool's mate)", async () => {
  const g = await game();
  for (const [who, mv] of [[g.a, 'f2f3'], [g.b, 'e7e5'], [g.a, 'g2g4'], [g.b, 'd8h4']] as const) await g.say(who, { t: 'move', move: mv });
  assert.deepEqual(g.a.last('game').result, { winner: 'b', reason: 'checkmate' });
  await g.say(g.a, { t: 'move', move: 'a2a3' });
  assert.match(g.a.last('error').message, /over/);
});

test('promotion keeps the chosen piece', async () => {
  const g = await game();
  const line = ['h2h4', 'g7g5', 'h4g5', 'f8g7', 'g5g6', 'g8f6', 'g6h7', 'h8g8'];
  for (let i = 0; i < line.length; i++) await g.say(i % 2 ? g.b : g.a, { t: 'move', move: line[i] });
  await g.say(g.a, { t: 'move', move: 'h7h8n' });
  assert.equal(g.a.last('game').moves.at(-1), 'h7h8n');
});

test('resign, and draws by offer and acceptance', async () => {
  const g = await game();
  await g.say(g.a, { t: 'draw' });
  assert.equal(g.b.last('game').drawOffer, 'w');
  await g.say(g.a, { t: 'move', move: 'e2e4' }); // a move takes the offer back
  assert.equal(g.b.last('game').drawOffer, null);
  await g.say(g.b, { t: 'draw' });
  await g.say(g.a, { t: 'draw' });
  assert.deepEqual(g.a.last('game').result, { winner: null, reason: 'agreed' });

  const h = await game();
  await h.say(h.b, { t: 'resign' });
  assert.deepEqual(h.a.last('game').result, { winner: 'w', reason: 'resign' });
});

test('rematch: when both ask, a new game starts with colours swapped', async () => {
  const g = await game();
  await g.say(g.a, { t: 'resign' });
  await g.say(g.a, { t: 'rematch' });
  assert.deepEqual(g.b.last('game').rematch, { w: true, b: false });
  await g.say(g.b, { t: 'rematch' });
  const ja = g.a.last('joined'), jb = g.b.last('joined');
  assert.equal(ja.code, jb.code);
  assert.notEqual(ja.code, g.code);
  assert.equal(ja.color, 'b');
  assert.equal(jb.color, 'w');
  assert.equal(g.a.last('game').white.name, 'Blue Shark 3');
  // their old secrets still work for the new seats
  const back = g.tab('vb');
  await g.say(back, { t: 'rejoin', code: ja.code, token: g.tokenB });
  assert.equal(back.last('joined').color, 'w');
});

test('rejoin after a reload needs the seat’s secret', async () => {
  const g = await game();
  await g.hub.leave(g.a);
  assert.equal(g.b.last('game').white.online, false, 'the other player sees them go offline');
  const again = g.tab('va');
  await g.say(again, { t: 'rejoin', code: g.code, token: 'wrong' });
  assert.equal(again.last('error').code, 'gone');
  await g.say(again, { t: 'rejoin', code: g.code, token: g.tokenA });
  assert.equal(again.last('joined').color, 'w');
  assert.equal(g.b.last('game').white.online, true);
  await g.say(again, { t: 'move', move: 'd2d4' });
  assert.deepEqual(g.b.last('game').moves, ['d2d4']);
});

test('a challenge leaves the lobby while its maker is away, and comes back when they return', async () => {
  const s = setup();
  const watcher = s.tab('vw');
  await s.say(watcher, { t: 'lobby' });
  const a = s.tab('va');
  await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: true, color: 'w' });
  const { code, token } = a.last('joined');
  await s.hub.leave(a);
  assert.deepEqual(watcher.last('lobby').open, []);
  const back = s.tab('va');
  await s.say(back, { t: 'rejoin', code, token });
  assert.equal(watcher.last('lobby').open.length, 1);
  await s.say(back, { t: 'cancel' });
  assert.equal(back.last('cancelled').code, code);
  assert.deepEqual(watcher.last('lobby').open, []);
  assert.equal(s.stored.size, 0);
});

test('games survive the server sleeping (a new hub reads them back)', async () => {
  const g = await game();
  await g.say(g.a, { t: 'move', move: 'e2e4' });
  const fresh = new Hub({
    now: () => 1_000_000, random: (b) => 'x'.repeat(b), hash: async (s) => `h(${s})`,
    store: { list: async () => [...g.stored.values()], put: async () => {}, delete: async () => {} },
  });
  const t = new Tab();
  fresh.connect(t, 'vb');
  await fresh.message(t, JSON.stringify({ t: 'rejoin', code: g.code, token: g.tokenB }));
  assert.deepEqual(t.last('game').moves, ['e2e4']);
});

test('names must come from the fixed words; limits hold', async () => {
  const s = setup();
  const a = s.tab('va');
  await s.say(a, { t: 'create', name: 'Some Rude Name', public: true });
  assert.match(a.last('error').message, /dice/);
  for (let i = 0; i < LIMITS.openPerVisitor; i++) await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: true });
  await s.say(a, { t: 'create', name: 'Gold Turtle 7', public: true });
  assert.match(a.last('error').message, /already have open/);
  await s.say(a, { t: 'join', code: 'nope', name: 'Gold Turtle 7' });
  assert.match(a.last('error').message, /wasn’t found/);
  await s.hub.message(a, 'not json');
  assert.match(a.last('error').message, /Bad message/);
  await s.hub.message(a, 'x'.repeat(LIMITS.maxMessage + 1));
  assert.match(a.last('error').message, /too big/);
});

test('old games are forgotten: open after a day, finished after 3 days', async () => {
  const g = await game();
  await g.say(g.a, { t: 'resign' });
  const s2 = g.tab('vx');
  await g.say(s2, { t: 'create', name: 'Calm Eel 1', public: false });
  g.tick(25 * 3600_000);
  await g.say(s2, { t: 'create', name: 'Calm Eel 1', public: false }); // a create triggers the clean-up
  assert.equal(g.stored.size, 2, 'the finished game and the new one stay; the day-old open one goes');
  g.tick(3 * 24 * 3600_000);
  await g.say(s2, { t: 'create', name: 'Calm Eel 1', public: false });
  assert.equal(g.stored.size, 1);
});

test('too many messages too fast are refused', async () => {
  const s = setup();
  const a = s.tab('va');
  for (let i = 0; i < LIMITS.burst + 1; i++) await s.say(a, { t: 'lobby' });
  assert.match(a.last('error').message, /Slow down/);
});
