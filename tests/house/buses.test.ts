// Drive Suva's buses (src/game/suva/buses.ts, busLivery.ts): the schemes, the paint a visitor can
// choose, the bus bay's rules and the paint job's timing. The 3D bus (busModel.ts) needs a browser.
// Run with: node --test tests/house/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTS, CUSTOM_ARTS, CUSTOM_DEFAULT, LIVERIES, RIDES, BUS_DIMS, BAY_MAX, PAINT_PHASES, PaintRun, busBayFor, busBumpers, cleanPaint,
  liveryById, paintFor, paintSecs, rideById, type BusPaint,
} from '../../src/game/suva/buses.ts';
import { AXLES, END_W, PANEL_H, drawBack, drawFlat, drawFront, drawSide, readable, sideSize } from '../../src/game/suva/busLivery.ts';
import { BAYS, BUS_BAY, LOT, SHED, lotPush, lotToWorld, worldToLot, yawFromLot, type Lot } from '../../src/game/suva/carWash.ts';
import { DIMS } from '../../src/game/house/vehicles.ts';

const near = (a: number, b: number, eps: number, msg?: string) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} vs ${b} (±${eps})`.trim());
const LOTS: Lot[] = [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.6].map((heading) => ({ x: 120.5, z: -40.25, heading }));
const HEX = /^#[0-9a-f]{6}$/;
/** The brick car's top speed in Drive Suva (engine.ts), m/s. */
const SUVA_CAR_TOP = 22;

test('buses: the five schemes are complete, with real colours, and every ride names a known one', () => {
  assert.deepEqual(LIVERIES.map((l) => l.id), ['nasese', 'vatuwaqa', 'sunbeam', 'shore', 'wainibokasi']);
  assert.equal(new Set(LIVERIES.map((l) => l.id)).size, LIVERIES.length, 'ids are unique');
  for (const l of LIVERIES) {
    assert.equal(l.paint.livery, l.id);
    assert.ok((ARTS as readonly string[]).includes(l.paint.art), `${l.id} art`);
    for (const c of [l.paint.body, l.paint.accent, l.paint.trim, l.paint.roof]) assert.match(c, HEX, `${l.id} colour`);
    assert.ok(l.paint.name.length > 0 && l.paint.name.length <= 24, `${l.id} name`);
    assert.ok(l.paint.dest.length > 0 && l.paint.dest.length <= 14, `${l.id} destination`);
    assert.ok(l.paint.plate.length > 0 && l.paint.plate.length <= 8, `${l.id} plate`);
    assert.equal(cleanPaint(l.paint, l.paint).name, l.paint.name, `${l.id}: its own words survive cleaning`);
    assert.deepEqual(cleanPaint(l.paint, l.paint), l.paint, `${l.id}: cleaning a good paint changes nothing`);
  }
  assert.deepEqual(RIDES.map((r) => r.id), ['car', 'nasese', 'vatuwaqa', 'shore', 'wainibokasi', 'sunbeam']);
  for (const r of RIDES) {
    assert.equal(rideById(r.id), r);
    if (r.kind === 'car') { assert.equal(r.livery, undefined); continue; }
    assert.ok(r.livery && liveryById(r.livery), `${r.id} has a scheme`);
  }
  // the Sunbeam is the long coach, the rest are local buses
  assert.equal(rideById('sunbeam')!.kind, 'coach');
  for (const id of ['nasese', 'vatuwaqa', 'shore', 'wainibokasi']) assert.equal(rideById(id)!.kind, 'local');
  // the paint a picker hands out is a copy, so changing it never changes the scheme
  const mine = paintFor('nasese'); mine.body = '#000000';
  assert.notEqual(liveryById('nasese')!.paint.body, '#000000');
  assert.deepEqual(paintFor('nope'), CUSTOM_DEFAULT);
  assert.ok(CUSTOM_ARTS.every((a) => (ARTS as readonly string[]).includes(a.id)));
});

test('buses: the plates are in the Fiji format (two letters, a space, three digits) and the Nasese bus is MV 248', () => {
  for (const l of LIVERIES) assert.match(l.paint.plate, /^[A-Z]{2} \d{3}$/, `${l.name}: ${l.paint.plate}`);
  assert.match(CUSTOM_DEFAULT.plate, /^[A-Z]{2} \d{3}$/);
  assert.equal(LIVERIES.find((l) => l.id === 'nasese')!.paint.plate, 'MV 248');
  // a visitor can still type MV 248 into their own paint and it is kept as typed
  assert.equal(cleanPaint({ plate: 'mv 248' }).plate, 'MV 248');
});

test('buses: cleaning the paint a visitor types keeps only colours and plain capital letters', () => {
  const p = cleanPaint({ body: '#FF00AA', accent: 'red', trim: '#12345', roof: 123 as unknown as string, name: "  my <b>fast</b>   bus!! & co.  ", dest: 'a very long destination name here', plate: 'ab-12 ☃ x', art: 'swoosh' });
  assert.equal(p.body, '#ff00aa', 'colours are lower-cased');
  assert.equal(p.accent, CUSTOM_DEFAULT.accent, 'a colour name is not a colour: the old one stays');
  assert.equal(p.trim, CUSTOM_DEFAULT.trim);
  assert.equal(p.roof, CUSTOM_DEFAULT.roof);
  assert.equal(p.name, 'MY BFASTB BUS & CO.', 'capitals, no angle brackets or exclamation marks, one space');
  assert.equal(p.dest, 'A VERY LONG DE', 'cut to 14');
  assert.ok(p.dest.length <= 14 && p.name.length <= 24 && p.plate.length <= 8);
  assert.equal(p.plate, 'AB-12 X');
  assert.equal(p.art, 'swoosh');
  assert.equal(cleanPaint({ art: 'graffiti' as never }).art, CUSTOM_DEFAULT.art, 'an unknown art is ignored');
  assert.equal(cleanPaint({ livery: 'Not Valid!' }).livery, CUSTOM_DEFAULT.livery);
  assert.equal(cleanPaint({ livery: 'shore' }).livery, 'shore');
  assert.deepEqual(cleanPaint({}), CUSTOM_DEFAULT);
  assert.equal(cleanPaint({ name: '' }).name, '', 'an empty name is allowed: a plain bus');
  assert.equal(cleanPaint({ name: 12 as unknown as string }).name, CUSTOM_DEFAULT.name);
  assert.equal(cleanPaint({ plate: '<script>' }).plate, 'SCRIPT');
});

test('buses: the two bodies are the right size, slower than the car, and the wheelbase fits the axles', () => {
  for (const kind of ['local', 'coach'] as const) {
    const d = BUS_DIMS[kind];
    near(d.halfL * 2, d.length, 1e-9, `${kind} half-length`);
    assert.ok(d.length >= 10 && d.length <= 13, `${kind} length ${d.length}`);
    assert.ok(d.halfW >= 1.2 && d.halfW <= 1.4, `${kind} width`);
    assert.ok(d.height >= 3 && d.height <= 3.6, `${kind} height`);
    assert.ok(d.maxSpeed >= 14 && d.maxSpeed < SUVA_CAR_TOP && d.accel < DIMS.car.accel, `${kind} tops out below the car in Drive Suva and is slower to get going`);
    assert.ok(d.cam > DIMS.car.cam, `${kind}: the camera stays further back`);
    const ax = AXLES(d.length, kind === 'coach');
    near(ax.rear - ax.front, d.base, 0.1, `${kind} wheelbase matches the axles on the paint`);
    assert.ok(ax.front > 1.5 && ax.rear < d.length - 1, `${kind} axles are on the bus`);
  }
  assert.ok(BUS_DIMS.coach.length > BUS_DIMS.local.length);
});

test('buses: bumpers run the whole length, one every couple of metres, each as wide as the bus', () => {
  for (const kind of ['local', 'coach'] as const) {
    const d = BUS_DIMS[kind];
    for (const yaw of [0, 0.7, Math.PI, -2]) {
      const pts = busBumpers(10, -20, yaw, d);
      assert.ok(pts.length >= 3, `${kind} has at least three circles`);
      // the first and last circles reach the nose and the tail
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const along = pts.map(([x, z]) => (x - 10) * fx + (z + 20) * fz);
      near(Math.max(...along), d.halfL - d.halfW, 1e-9); near(Math.min(...along), -(d.halfL - d.halfW), 1e-9);
      // each circle is on the middle line, and neighbours are close enough to leave no gap
      for (const [x, z] of pts) near(Math.abs((x - 10) * fz - (z + 20) * fx), 0, 1e-9, 'on the middle line');
      const sorted = [...along].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] <= 2 * d.halfW * 0.95, `no gap between circles (${kind})`);
    }
  }
});

test('bus bay: it is under the canopy, clear of the car bays and the shed, and a bus fits in and out between the posts', () => {
  const r = BUS_BAY.roof;
  assert.ok(r.u0 >= LOT.u0 && r.u1 <= LOT.u1 && r.v0 >= LOT.v0 && r.v1 <= LOT.v1, 'the canopy is inside the lot');
  assert.ok(BUS_BAY.u > r.u0 && BUS_BAY.u < r.u1 && BUS_BAY.v > r.v0 && BUS_BAY.v < r.v1, 'the mark is under the canopy');
  const free = BAYS.find((b) => !b.npc)!;
  assert.ok(free.u + 1.2 < r.u0, 'the free car bay (and its way in) is not under the canopy');
  // built wide: the biggest bus (15 m long, 2.6 m wide, 3.8 m tall) has about 2 m to spare either side between the posts, and the roof is well above it
  const clear = BUS_BAY.postU[1] - BUS_BAY.postU[0] - 0.26;
  assert.ok(clear >= BAY_MAX.halfW * 2 + 3.5, `${clear.toFixed(2)} m clear between the posts`);
  assert.ok(Math.abs((BUS_BAY.postU[0] + BUS_BAY.postU[1]) / 2 - BUS_BAY.u) < 1e-9, 'the posts are either side of the lane');
  assert.ok(r.h >= BAY_MAX.height + 0.9, 'the roof clears the tallest bus and the gantry under it');
  assert.ok(BAY_MAX.length >= BUS_DIMS.coach.length + 2 && BAY_MAX.halfW * 2 >= 2.6 - 1e-9, 'the design bus is bigger than every bus in the game');
  for (const kind of ['local', 'coach', 'max'] as const) {
    const d = kind === 'max' ? BAY_MAX : BUS_DIMS[kind];
    // stopped on the mark, nose to the shed: tail and nose are inside the canopy and the nose is short of the shed
    assert.ok(BUS_BAY.v - d.halfL > SHED.v1 + 1, `${kind}: nose stays clear of the shed front`);
    assert.ok(BUS_BAY.v + d.halfL <= r.v1, `${kind}: the tail is under the canopy`);
    assert.ok(BUS_BAY.v + d.halfL <= LOT.v1, `${kind}: the tail is inside the lot`);
    for (const lot of LOTS) {
      // roll along the lane from the front of the lot to the mark: nothing in the way
      for (let v = LOT.v1 + 3; v >= BUS_BAY.v; v -= 0.5) {
        for (const [x, z] of busBumpers(...lotToWorld(lot, BUS_BAY.u, v), yawFromLot(lot, 0), d)) {
          assert.equal(lotPush(lot, x, z, d.halfW), null, `${kind} clear at v=${v} (heading ${lot.heading})`);
        }
      }
    }
  }
});

test('bus bay: ready only when the bus is straight, in the lane, on the mark and almost stopped', () => {
  for (const kind of ['local', 'coach'] as const) {
    const d = BUS_DIMS[kind];
    for (const lot of LOTS) {
      const at = (du: number, dv: number, yaw = 0, speed = 0) => { const [x, z] = lotToWorld(lot, BUS_BAY.u + du, BUS_BAY.v + dv); return busBayFor(lot, x, z, yawFromLot(lot, yaw), speed, d); };
      const ok = at(0, 0);
      assert.ok(ok?.ready, `${kind} ready on the mark`); assert.equal(ok?.hint, null);
      assert.ok(at(0.6, 1.2)?.ready, 'a little off is fine');
      assert.equal(at(1.5, 0)?.ready, false, 'too far to the side');
      assert.match(at(1.5, 0)!.hint!, /middle of the lane/i);
      assert.equal(at(0, 3)?.ready, false); assert.match(at(0, 3)!.hint!, /forward/i, 'too far back from the shed: roll forward');
      assert.equal(at(0, -3)?.ready, false); assert.match(at(0, -3)!.hint!, /back up/i, 'too close to the shed: back up');
      assert.equal(at(0, 0, 0.5)?.ready, false); assert.match(at(0, 0, 0.5)!.hint!, /straighten/i);
      assert.equal(at(0, 0, Math.PI)?.ready, false, 'facing out');
      assert.equal(at(0, 0, 0, 4)?.ready, false); assert.match(at(0, 0, 0, 4)!.hint!, /stop/i);
      assert.ok(at(0, 0, 0, -0.5)?.ready, 'rolling slowly backwards counts as stopped');
      assert.equal(at(5, 0), null, 'beside the bay');
      const [bu, bv] = worldToLot(lot, ...lotToWorld(lot, BUS_BAY.u, BUS_BAY.v));
      near(bu, BUS_BAY.u, 1e-9); near(bv, BUS_BAY.v, 1e-9);
      // far away, or in the shed: not in the bus bay
      const [fx, fz] = lotToWorld(lot, BUS_BAY.u, -6);
      assert.equal(busBayFor(lot, fx, fz, yawFromLot(lot, 0), 0, d), null);
      assert.equal(busBayFor(lot, lot.x + 500, lot.z, 0, 0, d), null);
    }
  }
});

test('paint job: five phases in order, the base coat then the art sweep nose to tail, ending finished and shiny', () => {
  assert.deepEqual(PAINT_PHASES.map((p) => p.id), ['mask', 'prep', 'base', 'art', 'clear']);
  near(paintSecs(), PAINT_PHASES.reduce((t, p) => t + p.secs, 0), 1e-9);
  assert.ok(paintSecs() > 10 && paintSecs() < 30, 'long enough to watch, short enough not to be a chore');
  const run = new PaintRun();
  assert.equal(run.state.flat, 0); assert.equal(run.state.art, 0); assert.equal(run.state.done, false);
  assert.equal(run.state.phase.id, 'mask');
  let prev = run.state, seenPaint = false, seenDust = false, frames = 0;
  const order: string[] = [];
  while (!run.state.done && frames++ < 10000) {
    const s = run.step(1 / 30);
    assert.ok(s.progress >= prev.progress && s.flat >= prev.flat && s.art >= prev.art && s.shine >= prev.shine, 'never goes backwards');
    assert.ok(s.progress <= 1 && s.flat <= 1 && s.art <= 1 && s.shine <= 1 && s.flat >= 0);
    assert.ok(s.art <= s.flat + 1e-9, 'the art never gets ahead of the base coat');
    assert.ok(s.phaseIndex >= prev.phaseIndex, 'phases go forward');
    if (s.phase.id !== order[order.length - 1]) order.push(s.phase.id);
    if (s.gun !== null) assert.ok(s.gun >= 0 && s.gun <= 1, 'the gun is on the bus');
    if (s.paint) { seenPaint = true; assert.ok(s.gun !== null, 'spraying paint means the gun is out'); }
    if (s.gun !== null && !s.paint) seenDust = true;
    if (s.phase.id === 'mask') assert.equal(s.flat, 0, 'no new colour while masking');
    prev = s;
  }
  assert.deepEqual(order, ['mask', 'prep', 'base', 'art', 'clear']);
  assert.ok(seenPaint && seenDust, 'sanding dust first, then paint');
  const end = run.state;
  assert.equal(end.done, true); assert.equal(end.flat, 1); assert.equal(end.art, 1); assert.equal(end.shine, 1); assert.equal(end.gun, null); assert.equal(end.progress, 1);
  assert.equal(run.step(5), end, 'nothing changes once it is done');
  // the whole job lasts as long as it says (within a frame)
  near(frames / 30, paintSecs(), 1 / 30 + 1e-6);
});

// ── the drawing: no browser here, so a recording stand-in for the canvas ─────
function fakeCanvas() {
  const calls: { fn: string; args: unknown[] }[] = [];
  const bad: string[] = [];
  const target: Record<string, unknown> = {};
  const g = new Proxy(target, {
    get(_t, key: string) {
      if (key === 'measureText') return (t: string) => { calls.push({ fn: key, args: [t] }); return { width: t.length * 9 }; };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return (...a: number[]) => { for (const v of a) if (!Number.isFinite(v)) bad.push(`${key}(${a.join(',')})`); return { addColorStop() {} }; };
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) bad.push(`${key}(${args.join(',')})`);
        calls.push({ fn: key, args });
      };
    },
    set(t, key: string, value) { t[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, calls, bad };
}

test('livery drawing: every scheme, every art and both bodies draw without a bad number, and the words reach the canvas', () => {
  const paints: BusPaint[] = [...LIVERIES.map((l) => l.paint), ...ARTS.map((art) => ({ ...CUSTOM_DEFAULT, art, name: 'TEST NAME' }))];
  for (const p of paints) {
    for (const coach of [false, true]) {
      const len = BUS_DIMS[coach ? 'coach' : 'local'].length;
      const sz = sideSize(len, 1024);
      assert.equal(sz.w, 1024); near(sz.h, (1024 * PANEL_H) / len, 1);
      for (const side of ['left', 'right'] as const) {
        for (const [label, draw] of [['side', drawSide], ['flat', drawFlat]] as const) {
          const c = fakeCanvas();
          draw(c.g, sz.w, sz.h, p, len, side, coach);
          assert.deepEqual(c.bad, [], `${p.livery}/${p.art} ${label} ${side} ${coach ? 'coach' : 'local'}: no NaN or infinity`);
          assert.ok(c.calls.length > 15, `${p.livery}/${p.art} ${label} draws something`);
          const words = c.calls.filter((x) => x.fn === 'fillText').map((x) => String(x.args[0]));
          if (label === 'flat') assert.equal(words.length, 0, 'the base coat has no lettering');
        }
      }
    }
    for (const draw of [drawFront, drawBack]) {
      const c = fakeCanvas();
      draw(c.g, 256, 256, p);
      assert.deepEqual(c.bad, [], `${p.livery}/${p.art} ends`);
      assert.ok(c.calls.some((x) => x.fn === 'fillText' && String(x.args[0]).includes(p.plate)), 'the plate is written');
    }
  }
  // a scheme's name is lettered along the side
  const c = fakeCanvas();
  const len = BUS_DIMS.local.length, sz = sideSize(len, 1024);
  drawSide(c.g, sz.w, sz.h, liveryById('shore')!.paint, len, 'left', false);
  assert.ok(c.calls.some((x) => x.fn === 'fillText' && String(x.args[0]).includes('SHORE BUSES')));
  near(END_W, 2.5, 0); assert.equal(readable('#ffffff'), '#14181d'); assert.equal(readable('#000000'), '#ffffff');
});
