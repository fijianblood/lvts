// Run with: npm run test:site
// The 3D LvTS Workshop on the Home page (src/components/workshop/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { SPOTS } from '../../src/components/workshop/spots.ts';
import { ROUTES } from '../../src/data/routes.ts';

const scene = readFileSync('src/components/workshop/scene.ts', 'utf8');

test('every thing has its own id, a short label and a sentence', () => {
  assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length);
  for (const s of SPOTS) {
    assert.ok(s.label.length > 0 && s.label.length <= 22, `${s.id}: label "${s.label}" fits on a hotspot`);
    assert.ok(s.blurb.length > 20 && s.blurb.length <= 120, `${s.id}: blurb`);
    assert.ok(s.cta.length > 0 && s.cta.length <= 24, `${s.id}: button text`);
  }
});

test('page links go to real, listed pages, and sections exist', () => {
  for (const s of SPOTS) {
    const a = s.action;
    if (a.kind !== 'page') continue;
    const route = ROUTES.find((r) => r.id === a.page);
    assert.ok(route, `${s.id} → ${a.page} is a page`);
    // (the game's own page is left out of Google on purpose: /noqublox/ is the one it lists)
    assert.ok((!route.aliasOf && route.index !== false) || s.action.page === 'house-play', `${s.id} → ${a.page} is a real page Google lists`);
    if (a.section) {
      const found = ['src/components/WebDesignSection.tsx', 'src/components/Ps5Service.tsx', 'src/pages/ServicesPage.tsx']
        .some((f) => readFileSync(f, 'utf8').includes(`id="${a.section}"`));
      assert.ok(found, `${s.id}: section #${a.section} exists`);
    }
  }
});

test('WhatsApp links have a message ready to send', () => {
  for (const s of SPOTS) if (s.action.kind !== 'page') assert.ok(s.action.message.startsWith('Hi LvTS'), s.id);
});

test('every thing is built in the 3D scene', () => {
  for (const s of SPOTS) assert.match(scene, new RegExp(`spot\\('${s.id}'`), `${s.id} is in scene.ts`);
});

test('the still pictures exist and stay small', () => {
  for (const f of ['public/workshop/lvts-workshop.webp', 'public/workshop/lvts-workshop-phone.webp']) {
    assert.ok(existsSync(f), f);
    assert.ok(statSync(f).size < 80_000, `${f} is under 80 KB`);
  }
});
