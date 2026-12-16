// Driving and riding in the shared world (workers/neighbourhood/src/world.ts): one driver to a vehicle, vehicles that
// stay where the last driver left them, and passengers (seats, reach, being put out). Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, PASSENGER_SEATS, RIDE_REACH, vehicleOf, DRIVE_FIRST, POSES, type Conn, type Hooks, type Saved } from '../../workers/neighbourhood/src/world.ts';
import { VEHICLES, DRIVE_POSE } from '../../src/game/house/vehicles.ts';
import { RIDE_SEATS } from '../../src/game/house/rides.ts';

interface Fake extends Conn { sent: Record<string, unknown>[]; closed?: [number, string]; saved?: Saved }
const fake = (): Fake => {
  const c: Fake = {
    sent: [],
    send: (s) => { c.sent.push(JSON.parse(s)); },
    close: (code, reason) => { c.closed = [code, reason]; },
    save: (s) => { c.saved = structuredClone(s); },
  };
  return c;
};
const all = (c: Fake, t: string) => c.sent.filter((m) => m.t === t);
const last = (c: Fake, t: string) => all(c, t).at(-1);

let n = 0;
function setup() {
  let t = 1_800_000_000_000;
  const timers: (() => void)[] = [];
  const hooks: Hooks = {
    now: () => t,
    random: () => `p${++n}`,
    approvedName: async () => null,
    isBanned: () => false,
    report: () => true,
    later: (fn) => { timers.push(fn); },
  };
  const world = new World(hooks);
  const join = async (visitor: string, p: number[] = [0, -3.6, 25, 0]) => {
    const c = fake();
    world.connect(c, visitor);
    await world.message(c, JSON.stringify({ t: 'join', who: { kind: 'family', id: 'zane' }, p }));
    return { c, id: last(c, 'welcome')!.you as string };
  };
  const move = async (who: { c: Fake }, p: number[]) => { t += 200; await world.message(who.c, JSON.stringify({ t: 'm', p })); };
  const say = async (who: { c: Fake }, m: Record<string, unknown>) => { await world.message(who.c, JSON.stringify(m)); };
  return { world, join, move, say, flush: () => { while (timers.length) timers.shift()!(); } };
}

const CAR = DRIVE_POSE;       // vehicle 0 (the blue car)
const BUS = DRIVE_POSE + 3;   // vehicle 3 (the Nasese bus)

test('rides: the seat tables match the vehicles the game draws', () => {
  assert.equal(DRIVE_FIRST, DRIVE_POSE);
  assert.equal(POSES, DRIVE_POSE + VEHICLES.length - 1, 'one pose for each vehicle');
  assert.equal(PASSENGER_SEATS.length, VEHICLES.length);
  VEHICLES.forEach((v, i) => assert.equal(RIDE_SEATS[v.kind].length, PASSENGER_SEATS[i], `${v.id}: seats the server counts and seats the game draws`));
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(vehicleOf), [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, -1]);
  assert.equal(vehicleOf(undefined), -1);
});

test('drive: one driver to a vehicle; the second to try is told and stays on foot', async () => {
  const { world, join, move } = setup();
  const a = await join('va'), b = await join('vb');
  await move(a, [-9, -3.6, 23, 1, CAR]);
  assert.equal(world.players.find((p) => p.id === a.id)!.p[4], CAR);
  await move(b, [-8, -3.6, 24, 1, CAR]);              // the same car at the same moment
  assert.deepEqual(last(b.c, 'busy'), { t: 'busy', v: 0 });
  assert.equal(world.players.find((p) => p.id === b.id)!.p[4], undefined, 'their move was not taken');
  await move(b, [60, -3.6, 25, 1, CAR + 1]);          // the red car is free
  assert.equal(last(b.c, 'busy')!.v, 0, 'no new "busy"');
  assert.equal(world.players.find((p) => p.id === b.id)!.p[4], CAR + 1);
});

test('drive: a player joining while their pose is a vehicle someone else is driving joins on foot', async () => {
  const { world, join, move } = setup();
  const a = await join('va');
  await move(a, [-9, -3.6, 23, 1, CAR]);
  const b = await join('vb', [1, -3.6, 25, 0, CAR]);
  assert.equal(world.players.find((p) => p.id === b.id)!.p[4], undefined);
});

test('drive: a vehicle stays where its last driver left it, and a new arrival is told where', async () => {
  const { world, join, move } = setup();
  const a = await join('va');
  assert.deepEqual(last((await join('vz')).c, 'welcome')!.parked, [], 'nothing moved yet');
  await move(a, [-9, -3.6, 23, 1, CAR]);
  await move(a, [-120, -3.6, 25, 1.5, CAR]);          // driven off down the road
  await move(a, [-121, -3.6, 28, 1.5]);               // and got out beside it
  const late = await join('vc');
  assert.deepEqual(last(late.c, 'welcome')!.parked, [[0, -120, -3.6, 25, 1.5]]);
  // someone else takes it from there and leaves it elsewhere
  const b = await join('vb', [-119, -3.6, 28, 0]);
  await move(b, [-119, -3.6, 26, 0, CAR]);
  await move(b, [-300, -3.6, 52, 0.4, CAR]);
  await move(b, [-299, -3.6, 55, 0.4]);
  assert.deepEqual(last((await join('vd')).c, 'welcome')!.parked, [[0, -300, -3.6, 52, 0.4]]);
  void world;
});

test('drive: a driver who goes (a lost connection) leaves the vehicle where it was', async () => {
  const { world, join, move } = setup();
  const a = await join('va');
  await move(a, [-9, -3.6, 23, 1, BUS]);
  await move(a, [-60, -3.6, 26, 1, BUS]);
  world.leave(a.c);
  assert.deepEqual(last((await join('vb')).c, 'welcome')!.parked, [[3, -60, -3.6, 26, 1]]);
  // and it's free to drive again
  const c = await join('vc', [-58, -3.6, 28, 0]);
  await move(c, [-60, -3.6, 26, 1, BUS]);
  assert.equal(all(c.c, 'busy').length, 0);
});

// a driver in the bus, and a walker beside it
async function inBus() {
  const s = setup();
  const driver = await s.join('va');
  await s.move(driver, [90, -3.6, 27.8, Math.PI / 2, BUS]);
  const walker = await s.join('vb', [90, -3.6, 31, 0]);
  return { ...s, driver, walker };
}

test('ride: a walker beside a driven vehicle gets in a free seat, and everyone is told', async () => {
  const { world, say, driver, walker, join } = await inBus();
  await say(walker, { t: 'ride', d: driver.id, s: 2 });
  const told = { t: 'ride', id: walker.id, d: driver.id, s: 2 };
  assert.deepEqual(last(walker.c, 'ride'), told);
  assert.deepEqual(last(driver.c, 'ride'), told);
  assert.deepEqual(world.players.find((p) => p.id === walker.id)!.r, [driver.id, 2]);
  // somebody joining later is told who is riding where
  const late = await join('vc', [0, -3.6, 25, 0]);
  const riders = (last(late.c, 'welcome')!.players as { id: string; r?: unknown }[]).filter((p) => p.r);
  assert.deepEqual(riders.map((p) => [p.id, p.r]), [[walker.id, [driver.id, 2]]]);
  // the connection keeps it, so a world that wakes up from sleep still knows
  assert.deepEqual(walker.c.saved?.player?.ride, { d: driver.id, s: 2 });
});

test('ride: seats are not shared, there are only so many, and you can only ride a vehicle that is being driven', async () => {
  const { say, driver, walker, join, world } = await inBus();
  const other = await join('vc', [91, -3.6, 31, 0]);
  await say(walker, { t: 'ride', d: driver.id, s: 4 });
  await say(other, { t: 'ride', d: driver.id, s: 4 });
  assert.equal(last(other.c, 'no')!.text, "That seat's taken.");
  await say(other, { t: 'ride', d: driver.id, s: PASSENGER_SEATS[3] });
  assert.equal(last(other.c, 'no')!.text, "There's no seat there.");
  await say(other, { t: 'ride', d: driver.id, s: -1 });
  await say(other, { t: 'ride', d: driver.id, s: 1.5 });
  await say(other, { t: 'ride', d: driver.id, s: '1' });
  assert.equal(all(other.c, 'ride').length, 1, 'only the first rider was ever seated (and told, once)');
  // the last seat of the bus works; a walker is not a vehicle
  await say(other, { t: 'ride', d: driver.id, s: PASSENGER_SEATS[3] - 1 });
  assert.equal(last(other.c, 'ride')!.s, PASSENGER_SEATS[3] - 1);
  const third = await join('vd', [92, -3.6, 31, 0]);
  await say(third, { t: 'ride', d: walker.id, s: 0 });
  assert.equal(last(third.c, 'no')!.text, 'That vehicle has just gone.');
  await say(third, { t: 'ride', d: 'nobody', s: 0 });
  await say(third, { t: 'ride', d: third.id, s: 0 });
  assert.equal(all(third.c, 'ride').length, 0);
  void world;
});

test('ride: a car has one seat beside the driver, the pickup three', async () => {
  const { world, join, move, say } = setup();
  const d1 = await join('va'), p1 = await join('vb', [-8, -3.6, 24, 0]), p2 = await join('vc', [-8, -3.6, 24, 0]);
  await move(d1, [-9, -3.6, 23, 0, CAR]);
  await say(p1, { t: 'ride', d: d1.id, s: 0 });
  await say(p2, { t: 'ride', d: d1.id, s: 1 });
  assert.equal(last(p1.c, 'ride')!.s, 0);
  assert.equal(last(p2.c, 'no')!.text, "There's no seat there.");
  const d2 = await join('vd', [13, -3.6, -2, 0]), q = [await join('ve', [13, -3.6, -2, 0]), await join('vf', [13, -3.6, -2, 0]), await join('vg', [13, -3.6, -2, 0])];
  await move(d2, [13.5, 0, -2.6, 0, DRIVE_POSE + 2]);
  for (let i = 0; i < 3; i++) await say(q[i], { t: 'ride', d: d2.id, s: i });
  assert.deepEqual(q.map((x) => world.players.find((p) => p.id === x.id)!.r), [[d2.id, 0], [d2.id, 1], [d2.id, 2]]);
});

test('ride: too far away to get in, or driving yourself, or already riding', async () => {
  const { say, driver, join, move } = await inBus();
  const far = await join('vf', [90 + RIDE_REACH + 1, -3.6, 27.8, 0]);
  await say(far, { t: 'ride', d: driver.id, s: 0 });
  assert.equal(last(far.c, 'no')!.text, "You're too far away to get in.");
  const up = await join('vu', [90, 10, 27.8, 0]);          // on another level
  await say(up, { t: 'ride', d: driver.id, s: 0 });
  assert.equal(last(up.c, 'no')!.text, "You're too far away to get in.");
  const near = await join('vn', [93, -3.6, 28, 0]);
  await say(near, { t: 'ride', d: driver.id, s: 0 });
  assert.equal(last(near.c, 'ride')!.s, 0);
  await say(near, { t: 'ride', d: driver.id, s: 1 });      // already riding: ignored
  assert.equal(last(near.c, 'ride')!.s, 0);
  const other = await join('vo', [93, -3.6, 28, 0]);
  await move(other, [93, -3.6, 28, 0, CAR]);                // driving the blue car
  await say(other, { t: 'ride', d: driver.id, s: 5 });
  assert.equal(last(other.c, 'no')!.text, "You're driving: get out first.");
});

test('ride: a passenger gets out; a passenger moves with the vehicle, so their own moves are ignored', async () => {
  const { world, say, move, driver, walker } = await inBus();
  await say(walker, { t: 'ride', d: driver.id, s: 0 });
  await move(walker, [500, -3.6, 500, 0]);
  assert.deepEqual(world.players.find((p) => p.id === walker.id)!.p, [90, -3.6, 31, 0], 'not taken');
  await say(walker, { t: 'ride' });
  assert.deepEqual(last(driver.c, 'ride'), { t: 'ride', id: walker.id });
  assert.equal(world.players.find((p) => p.id === walker.id)!.r, undefined);
  await move(walker, [95, -3.6, 33, 0]);
  assert.deepEqual(world.players.find((p) => p.id === walker.id)!.p, [95, -3.6, 33, 0]);
  await say(walker, { t: 'ride' });                          // getting out twice is harmless
  assert.equal(all(driver.c, 'ride').filter((m) => m.id === walker.id && !m.d).length, 1);
});

test('ride: when the driver gets out, or goes, the passengers are put out', async () => {
  const { world, say, move, driver, walker, join } = await inBus();
  const w2 = await join('vc', [91, -3.6, 31, 0]);
  await say(walker, { t: 'ride', d: driver.id, s: 0 });
  await say(w2, { t: 'ride', d: driver.id, s: 1 });
  await move(driver, [90, -3.6, 31.5, 0]);                   // out of the bus
  const out = (c: Fake) => all(c, 'ride').filter((m) => !m.d).map((m) => m.id).sort();
  for (const c of [walker.c, w2.c, driver.c]) assert.deepEqual(out(c), [walker.id, w2.id].sort(), 'everyone is told both are out');
  assert.deepEqual(world.players.filter((p) => p.r), []);
  assert.equal(walker.c.saved?.player?.ride, undefined);
  // again, this time the driver's connection drops
  const d2 = await join('vd', [90, -3.6, 27.8, 0]);
  await move(d2, [90, -3.6, 27.8, 0, BUS]);
  await say(walker, { t: 'ride', d: d2.id, s: 0 });
  assert.equal(last(walker.c, 'ride')!.d, d2.id);
  world.leave(d2.c);
  assert.deepEqual(last(walker.c, 'ride'), { t: 'ride', id: walker.id });   // (the other passenger was put out earlier)
  assert.equal(last(walker.c, 'leave')!.id, d2.id);
});

test('ride: a passenger who goes frees the seat', async () => {
  const { world, say, driver, walker, join } = await inBus();
  await say(walker, { t: 'ride', d: driver.id, s: 0 });
  world.leave(walker.c);
  const next = await join('vc', [91, -3.6, 31, 0]);
  await say(next, { t: 'ride', d: driver.id, s: 0 });
  assert.equal(last(next.c, 'ride')!.s, 0);
});
