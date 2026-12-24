// The desk (src/desk.ts) on node's own SQLite: asking, joining, writing, handing back, limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DESK, Desk, type Conn, type Who } from '../src/desk.ts';
import { makeVapid, pushEndpoint, vapidHeader } from '../src/push.ts';
import { splitHandoff } from '../src/validate.ts';

const KEY = 'a-long-admin-key-for-tests';
type Msg = Record<string, any>;
function setup(adminKey: string | undefined = KEY) {
  const db = new DatabaseSync(':memory:');
  const conns: (Conn & { got: Msg[] })[] = [];
  const st = { now: 1_800_000_000_000, alerts: 0, n: 0 };
  const desk = new Desk({
    sql: { exec: (q, ...p) => { const s = db.prepare(q); const rows = /^\s*SELECT/i.test(q) ? s.all(...p) : (s.run(...p), []); return { toArray: () => rows as Record<string, unknown>[] }; } },
    now: () => st.now, random: () => `r${++st.n}`, hash: async (s) => createHash('sha256').update(s).digest('hex'),
    adminKey: () => adminKey, conns: () => conns, alert: () => { st.alerts++; }, vapid: async () => 'pub', savePush: () => true, dropPush: () => {},
  });
  const connect = (ip = 'ip1') => {
    let who: Who = { role: 'new', ip };
    const c = { got: [] as Msg[], send(s: string) { this.got.push(JSON.parse(s)); }, close() {}, who: () => who, set: (w: Who) => { who = w; }, seenAt: () => st.now };
    conns.push(c); desk.hello(c);
    return { c, say: (m: unknown) => desk.message(c, JSON.stringify(m)), last: (t: string) => c.got.filter((m) => m.t === t).at(-1)!, all: (t: string) => c.got.filter((m) => m.t === t), drop: () => { conns.splice(conns.indexOf(c), 1); desk.left(c); } };
  };
  const staff = async () => { const s = connect('lvts'); await s.say({ t: 'staff', key: KEY, name: 'Josese' }); return s; };
  const visitor = async (name = 'Mere') => { const v = connect(); await v.say({ t: 'start', name, contact: '999', transcript: [{ from: 'visitor', text: 'My PS5 is loud' }, { from: 'loma', text: 'It may need a clean' }, { from: 'human', text: 'fake' }] }); return v; };
  return { desk, st, connect, staff, visitor };
}

test('a visitor asks, LvTS sees what was said, joins, and both write', async () => {
  const { staff, visitor, st } = setup();
  const s = await staff(), v = await visitor();
  const { id } = v.last('started');
  assert.equal(st.alerts, 1);
  assert.equal(s.last('chat').chat.status, 'waiting');
  await s.say({ t: 'open', id });
  assert.deepEqual(s.last('log').entries.map((e: Msg) => e.from), ['visitor', 'loma', 'note'], 'a visitor cannot plant a staff message');
  await s.say({ t: 'say', id, cid: 'x', text: 'too early' });
  assert.equal(s.last('refused').cid, 'x');
  await s.say({ t: 'join', id });
  assert.equal(v.last('entry').entry.text, 'Josese has joined the conversation');
  assert.equal(v.last('entry').status, 'live');
  await s.say({ t: 'say', id, cid: 's1', text: 'Bula Mere' });
  assert.equal(v.last('entry').entry.from, 'human');
  assert.equal(v.last('entry').entry.name, 'Josese');
  await v.say({ t: 'say', cid: 'v1', text: 'Bula!' });
  await v.say({ t: 'say', cid: 'v1', text: 'Bula!' });
  assert.equal(s.all('entry').filter((m) => m.entry.cid === 'v1').length, 1, 'a resend is one message');
  await s.say({ t: 'leave', id });
  assert.equal(v.last('entry').status, 'loma');
  await v.say({ t: 'ask' });
  assert.equal(s.last('chat').chat.status, 'waiting');
});

test('coming back after a dropped connection brings only what was missed; a wrong key brings nothing', async () => {
  const { staff, visitor, connect } = setup();
  const s = await staff(), v = await visitor();
  const { id, key, seq } = v.last('started');
  v.drop();
  assert.equal(s.last('chat').chat.online, false);
  await s.say({ t: 'join', id });
  await s.say({ t: 'say', id, cid: 's1', text: 'Are you there?' });
  const back = connect();
  await back.say({ t: 'hello', id, key, since: seq });
  assert.deepEqual(back.last('state').entries.map((e: Msg) => e.text), ['Josese has joined the conversation', 'Are you there?']);
  const thief = connect('other');
  await thief.say({ t: 'hello', id, key: 'guess', since: 0 });
  assert.equal(thief.c.got.at(-1)!.t, 'gone');
});

test('the desk opens only with the key, and guessing is stopped', async () => {
  const { connect, staff } = setup();
  const x = connect('bad');
  for (let i = 0; i < DESK.badKeys; i++) await x.say({ t: 'staff', key: 'nope' });
  assert.match(x.last('error').message, /not right/);
  await x.say({ t: 'staff', key: KEY });
  assert.match(x.last('error').message, /Too many/);
  assert.equal(x.all('welcome').length, 0);
  assert.ok((await staff()).last('welcome'));
  for (const weak of ['', 'short']) { const y = setup(weak).connect(); await y.say({ t: 'staff', key: weak }); assert.equal(y.all('welcome').length, 0); }
});

test('a visitor cannot use staff actions or reach another chat', async () => {
  const { visitor } = setup();
  const a = await visitor('A'), b = await visitor('B');
  await a.say({ t: 'join', id: b.last('started').id });
  await a.say({ t: 'open', id: b.last('started').id });
  assert.equal(a.all('log').length, 0);
  await a.say({ t: 'say', id: b.last('started').id, cid: 'c', text: 'hi' });
  assert.equal(b.all('entry').length, 0);
});

test('limits: asking, bursts, photos', async () => {
  const { visitor, st } = setup();
  const v = await visitor();
  for (let i = 0; i < DESK.burst; i++) await v.say({ t: 'say', cid: `b${i}`, text: 'x' });
  await v.say({ t: 'say', cid: 'over', text: 'x' });
  assert.equal(v.last('refused').cid, 'over');
  st.now += 11_000;
  await v.say({ t: 'photo', cid: 'p1', name: 'a.jpg', data: 'data:image/jpeg;base64,AAAA' });
  assert.equal(v.last('entry').entry.photo, 'data:image/jpeg;base64,AAAA');
  await v.say({ t: 'photo', cid: 'p2', name: 'a.svg', data: 'data:image/svg+xml;base64,AAAA' });
  assert.equal(v.last('refused').cid, 'p2');
  for (let i = 1; i < DESK.startsPerDay; i++) assert.ok((await visitor()).last('started'));
  assert.match((await visitor()).last('error').message, /many times/);
});

test('phones buzz for a message only when nobody is at the desk, at most once a minute', async () => {
  const { visitor, staff, st } = setup();
  const s = await staff(), v = await visitor();
  await s.say({ t: 'join', id: v.last('started').id });
  await v.say({ t: 'say', cid: '1', text: 'a' });
  assert.equal(st.alerts, 1);
  s.drop(); st.now += 61_000;
  await v.say({ t: 'say', cid: '2', text: 'b' });
  await v.say({ t: 'say', cid: '3', text: 'c' });
  assert.equal(st.alerts, 2);
});

test('old chats are deleted after a week', async () => {
  const { desk, visitor, st } = setup();
  const v = await visitor();
  assert.equal(desk.tidy(), 1);
  st.now += DESK.keepMs + 1;
  assert.equal(desk.tidy(), 0);
  assert.equal(v.c.got.at(-1)!.t, 'gone');
});

test('alerts go only to browser push services, with a signature that checks out', async () => {
  assert.ok(pushEndpoint({ endpoint: 'https://web.push.apple.com/abc' }));
  for (const e of ['http://web.push.apple.com/a', 'https://evil.com/push.apple.com', 'https://evilpush.apple.com.evil.com/', 'https://localhost/', 'nope']) assert.equal(pushEndpoint({ endpoint: e }), null, e);
  const keys = await makeVapid();
  const [, jwt, k] = (await vapidHeader('https://web.push.apple.com/abc', keys, 'https://x.example/', 1_800_000_000_000)).match(/^vapid t=(.+), k=(.+)$/)!;
  const [h, p, sig] = jwt.split('.');
  const pub = await webcrypto.subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(sig, 'base64url'), Buffer.from(`${h}.${p}`)));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url').toString()).aud, 'https://web.push.apple.com');
});

test("Loma's [[HUMAN]] mark never reaches the visitor", () => {
  assert.deepEqual(splitHandoff('Tap the button.\n\n[[HUMAN]]'), { text: 'Tap the button.', handoff: true });
  assert.deepEqual(splitHandoff('Plain'), { text: 'Plain', handoff: false });
  assert.ok(splitHandoff('[[human]]').text);
});
