// Run with: npm run test:site
// "Get the LvTS app": which install route each browser gets (src/lib/installPlatform.ts), and the app's
// icons, screenshots and shortcuts in the manifest (vite.config.ts, public/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { installRoute, isInAppBrowser, isSnoozed, isStandalone, NO_CARD_PAGES, SNOOZE_DAYS } from '../../src/lib/installPlatform.ts';
import { ROUTES } from '../../src/data/routes.ts';
import { LVTS_KNOWLEDGE } from '../../src/data/lvtsKnowledge.ts';

const UA = {
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-A146P) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  facebookIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.40.107;FBBV/123;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.5;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]',
  tiktokAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 trill_370104 BytedanceWebview/d8a21c6 musical_ly_2023701040',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109 (iPhone15,2; iOS 18_5; en_US; en; scale=3.00; 1179x2556)',
};

test('each browser gets the right way to install', () => {
  assert.equal(installRoute({ ua: UA.chromeAndroid }), 'android');
  assert.equal(installRoute({ ua: UA.chromeAndroid, hasPrompt: true }), 'prompt');
  assert.equal(installRoute({ ua: UA.samsung, hasPrompt: true }), 'prompt');
  assert.equal(installRoute({ ua: UA.iphoneSafari, maxTouchPoints: 5 }), 'ios');
  assert.equal(installRoute({ ua: UA.iphoneChrome, maxTouchPoints: 5 }), 'ios');
  assert.equal(installRoute({ ua: UA.ipadDesktop, maxTouchPoints: 5 }), 'ios', 'an iPad asking for the desktop site');
  assert.equal(installRoute({ ua: UA.macSafari, maxTouchPoints: 0 }), 'mac-safari');
  assert.equal(installRoute({ ua: UA.macChrome }), 'desktop');
  assert.equal(installRoute({ ua: UA.macChrome, hasPrompt: true }), 'prompt');
  assert.equal(installRoute({ ua: UA.winEdge }), 'desktop');
  assert.equal(installRoute({ ua: UA.winFirefox }), 'other');
});

test('in-app browsers (Facebook, TikTok, Instagram) are told to open Chrome or Safari, even with an offer', () => {
  for (const ua of [UA.facebookIos, UA.tiktokAndroid, UA.instagram]) {
    assert.ok(isInAppBrowser(ua), ua);
    assert.equal(installRoute({ ua, maxTouchPoints: 5, hasPrompt: true }), 'in-app');
  }
  for (const ua of [UA.chromeAndroid, UA.samsung, UA.iphoneSafari, UA.iphoneChrome, UA.macSafari, UA.winEdge]) {
    assert.ok(!isInAppBrowser(ua), ua);
  }
});

test('installed app is recognised (home screen, dock, Start menu)', () => {
  assert.equal(isStandalone(() => false), false);
  assert.equal(isStandalone((q) => q === '(display-mode: standalone)'), true);
  assert.equal(isStandalone((q) => q === '(display-mode: window-controls-overlay)'), true);
  assert.equal(isStandalone(() => false, true), true, 'iPhone home screen (navigator.standalone)');
});

test('"Not now" hides the card for 30 days', () => {
  const day = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 18);
  assert.equal(SNOOZE_DAYS, 30);
  assert.equal(isSnoozed(null, now), false);
  assert.equal(isSnoozed(Number.NaN, now), false);
  assert.equal(isSnoozed(now - 29 * day, now), true);
  assert.equal(isSnoozed(now - 31 * day, now), false);
  assert.equal(isSnoozed(now + day, now), false, 'a date in the future (clock changed) does not hide it forever');
});

test('pages without the card are real pages', () => {
  for (const id of NO_CARD_PAGES) assert.ok(ROUTES.some((r) => r.id === id), id);
});

/** Width and height of a PNG (from its IHDR chunk). */
function pngSize(file: string): [number, number] {
  const b = readFileSync(file);
  assert.equal(b.toString('ascii', 1, 4), 'PNG', `${file} is a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

/** Width and height of a WebP (lossy VP8 or lossless VP8L). */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error(`${file}: unknown WebP kind ${kind}`);
}

const config = readFileSync('vite.config.ts', 'utf8');

test('app icons exist at the sizes the manifest says', () => {
  const icons = [...config.matchAll(/\{ src: '([^']+\.png)', sizes: '(\d+)x(\d+)'/g)];
  assert.ok(icons.length >= 4, 'four icons in the manifest');
  assert.ok(config.includes("purpose: 'maskable'"), 'maskable icons for Android');
  for (const [, src, w, h] of icons) {
    const file = `public/${src}`;
    assert.ok(existsSync(file), file);
    assert.deepEqual(pngSize(file), [Number(w), Number(h)], file);
  }
  assert.deepEqual(pngSize('public/apple-touch-icon.png'), [180, 180], 'iPhone home-screen icon');
});

test('install-dialog screenshots exist at the sizes the manifest says (phone and computer)', () => {
  const shots = [...config.matchAll(/\{ src: '([^']+\.webp)', sizes: '(\d+)x(\d+)', type: 'image\/webp', form_factor: '(narrow|wide)'/g)];
  assert.ok(shots.some((s) => s[4] === 'narrow') && shots.some((s) => s[4] === 'wide'));
  for (const [, src, w, h, form] of shots) {
    const file = `public/${src}`;
    assert.ok(existsSync(file), file);
    const [fw, fh] = webpSize(file);
    assert.deepEqual([fw, fh], [Number(w), Number(h)], file);
    assert.ok(form === 'narrow' ? fh > fw : fw > fh, `${file} is ${form}`);
    assert.ok(readFileSync(file).length < 200_000, `${file} stays small`);
  }
});

test('app shortcuts open real pages', () => {
  const ids = [...config.matchAll(/url: pathFor\('([^']+)', base\)/g)].map((m) => m[1]);
  assert.ok(ids.length >= 3);
  for (const id of ids) {
    const r = ROUTES.find((x) => x.id === id);
    assert.ok(r && !r.aliasOf, `${id} is a real page`);
  }
});

test('Loma knows about the app, without changing what is sent to the AI', () => {
  const at = LVTS_KNOWLEDGE.findIndex((e) => e.id === 'lvts-app');
  assert.ok(at >= 30, 'after the first 30 entries (LVTS_KNOWLEDGE_SUMMARY)');
  const entry = LVTS_KNOWLEDGE[at];
  // Every keyword names LvTS, Loma or Noqublox, so "how do I install apps on a new PC" still gets the winget answer.
  for (const kw of entry.keywords) assert.match(kw, /\b(lvts|loma|noqublox)\b/, kw);
  assert.match(entry.answer, /Install the app/);
});
