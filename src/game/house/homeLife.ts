// Home life, drawn: the switches, candles, cupboard doors and what's inside, the TV's channels, the laptop,
// the steam off the kettle and the pot, the meals on the table and your tray at Noqu Burger.
// The rules and the places are in homeThings.ts; the engine asks HomeState what you can do and calls step().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HomeState, THINGS, PLATES, DISHES, BURGER_MENU, BURGER_BOARD, TV_CHANNELS, DRAWER_OUT, swingAngle, type Thing, type Panel, type Inside } from './homeThings.ts';
import { TREEHOUSE_Y } from './layout.ts';
import { TREE_KITCHEN, TREE_TV } from './treehouse.ts';

/** Many small coloured parts merged into one mesh (one draw call), the colour carried per vertex. */
class Kit {
  private parts: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, ry = 0, rx = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g === geo) g = geo.clone();
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new THREE.Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    geo.dispose();
    return this;
  }
  /** A box by its size, centred at (x, y, z). */
  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry); }
  /** A cylinder standing on (x, y, z). */
  cyl(r: number, h: number, color: string, x: number, y: number, z: number, seg = 14, top = r) { return this.add(new THREE.CylinderGeometry(top, r, h, seg), color, x, y + h / 2, z); }
  get empty() { return this.parts.length === 0; }
  mesh(mat: THREE.Material = VC()): THREE.Mesh {
    const m = new THREE.Mesh(mergeGeometries(this.parts), mat);
    this.parts = [];
    m.receiveShadow = true;
    return m;
  }
}
let vcMat: THREE.MeshStandardMaterial | null = null, vcGloss: THREE.MeshStandardMaterial | null = null;
const VC = () => (vcMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
const VCG = () => (vcGloss ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }));

/** A soft round glow (for candle flames). */
let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,220,140,0.9)');
  r.addColorStop(0.35, 'rgba(255,170,60,0.35)');
  r.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/** A canvas you draw on now and then, as a texture. */
/** The steam's start over the pot on the treehouse's stove. */
const POT_TREE: [number, number, number] = [TREE_KITCHEN.stove + 0.15, TREEHOUSE_Y + TREE_KITCHEN.top + 0.18, 16.44];

function drawable(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { g: canvas.getContext('2d')!, tex, w, h };
}

/** A frame on a thing's front face: local +z points out of the face, local x runs along it; its middle is the face's middle. */
function faceFrame(p: Panel, mid: number): THREE.Group {
  const f = new THREE.Group();
  if (p.axis === 'z') { f.position.set(mid, 0, p.at); f.rotation.y = p.out > 0 ? 0 : Math.PI; }
  else { f.position.set(p.at, 0, mid); f.rotation.y = p.out > 0 ? Math.PI / 2 : -Math.PI / 2; }
  return f;
}

/** What's inside a cupboard, in its face frame (x along the face, y up from the floor, z out of the face). */
function fillInside(k: Kit, what: Inside, w: number, y0: number, y1: number) {
  const back = what === 'fridge' || what === 'drinks' ? '#eef2f5' : what === 'clothes' ? '#d9c7a8' : '#e6d6b8';
  if (what !== 'drawer') k.box(w - 0.04, y1 - y0 - 0.02, 0.008, back, 0, (y0 + y1) / 2, 0.016);
  const shelf = (y: number, col = back === '#eef2f5' ? '#d7e6ee' : '#cdb58f') => k.box(w - 0.06, 0.018, 0.13, col, 0, y, 0.07);
  const pick = (list: string[], i: number) => list[i % list.length];
  if (what === 'fridge') {
    // the fridge (bottom) and freezer (top), with a light at the top of each
    for (const y of [0.38, 0.72]) shelf(y);
    shelf(1.06, '#cfd8de');
    k.box(0.16, 0.02, 0.04, '#fffbe6', 0, 1.0, 0.03).box(0.16, 0.02, 0.04, '#fffbe6', 0, 1.7, 0.03);
    k.box(0.07, 0.2, 0.07, '#f8fafc', -0.25, 0.48, 0.07).box(0.07, 0.04, 0.07, '#2563eb', -0.25, 0.6, 0.07);   // milk
    k.box(0.07, 0.2, 0.07, '#f97316', -0.14, 0.48, 0.07);                                                      // juice
    k.box(0.2, 0.05, 0.1, '#f2e2c4', 0.12, 0.41, 0.07);                                                        // eggs
    for (let i = 0; i < 4; i++) k.add(new THREE.SphereGeometry(0.022, 8, 6), '#f5e6c8', 0.05 + i * 0.05, 0.45, 0.07);
    k.cyl(0.08, 0.06, '#c0392b', 0.18, 0.74, 0.08, 16).cyl(0.075, 0.03, '#2f9e44', 0.18, 0.8, 0.08, 16);       // watermelon
    k.cyl(0.06, 0.07, '#f8fafc', -0.18, 0.74, 0.08, 14).cyl(0.05, 0.02, '#d98a1e', -0.18, 0.81, 0.08, 14);     // leftover curry
    k.box(0.16, 0.08, 0.1, '#86efac', 0, 0.07, 0.08).box(0.12, 0.06, 0.08, '#f87171', -0.2, 0.06, 0.08);       // salad, tomatoes
    k.box(0.14, 0.12, 0.1, '#f9a8d4', -0.18, 1.14, 0.07).box(0.14, 0.12, 0.1, '#7c4a2b', 0.0, 1.14, 0.07);     // ice cream
    k.box(0.18, 0.05, 0.09, '#cbd5e1', 0.2, 1.11, 0.07);                                                       // frozen fish
  } else if (what === 'drinks') {
    for (const y of [0.42, 0.84, 1.24]) shelf(y);
    const cols = ['#d63a2f', '#2563eb', '#16a34a', '#f2b705', '#f97316', '#e5e7eb'];
    [0.42, 0.84, 1.24].forEach((y, row) => { for (let i = 0; i < 5; i++) k.cyl(0.035, 0.22, pick(cols, i + row * 2), -0.22 + i * 0.11, y + 0.01, 0.07, 10); });
    k.cyl(0.08, 0.3, '#bfe4ff', -0.12, 0.05, 0.08, 14).cyl(0.08, 0.3, '#bfe4ff', 0.12, 0.05, 0.08, 14);         // water jugs
  } else if (what === 'pantry') {
    const shelves = [0.45, 0.9, 1.35, 1.8];
    shelves.forEach((y) => shelf(y));
    k.box(0.36, 0.42, 0.12, '#f4f1ea', -0.25, 0.22, 0.07).box(0.2, 0.06, 0.122, '#c0392b', -0.25, 0.28, 0.07); // rice bag
    k.box(0.3, 0.36, 0.12, '#fde68a', 0.25, 0.19, 0.07);                                                      // flour
    const tins = ['#c0392b', '#2f6db5', '#2f9e44', '#f2b705', '#e8742b', '#7c3aed'];
    for (let i = 0; i < 8; i++) k.cyl(0.04, 0.11, pick(tins, i), -0.42 + i * 0.12, 0.46, 0.07, 12);
    for (let i = 0; i < 5; i++) k.box(0.14, 0.04, 0.1, i % 2 ? '#f2b705' : '#d63a2f', -0.36 + i * 0.18, 0.93, 0.07);   // noodles
    for (let i = 0; i < 9; i++) k.cyl(0.028, 0.09, pick(['#b45309', '#dc2626', '#f59e0b', '#65a30d', '#7c2d12'], i), -0.44 + i * 0.11, 1.36, 0.07, 10);   // spices
    k.box(0.18, 0.12, 0.1, '#166534', -0.25, 1.87, 0.07).box(0.22, 0.2, 0.1, '#2563eb', 0.22, 1.91, 0.07);     // tea, cat food
  } else if (what === 'plates') {
    shelf(1.82);
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) k.cyl(0.11, 0.012, '#f8fafc', sx * 0.15, 1.48 + i * 0.016, 0.07, 18);   // plates
    const cups = ['#ef4444', '#3b82f6', '#22c55e', '#facc15'];
    for (let i = 0; i < 4; i++) k.cyl(0.035, 0.08, cups[i], -0.24 + i * 0.16, 1.84, 0.07, 12, 0.04);
  } else if (what === 'clothes') {
    k.add(new THREE.CylinderGeometry(0.012, 0.012, w - 0.08, 8).rotateZ(Math.PI / 2), '#9aa0a6', 0, 1.82, 0.12);
    const cols = ['#ef4444', '#f8fafc', '#3b82f6', '#22c55e', '#1f2937', '#a855f7', '#f97316', '#14b8a6', '#facc15', '#ec4899'];
    for (let i = 0; i < 10; i++) { const len = 0.72 - (i % 3) * 0.12; k.box(0.06, len, 0.24, cols[i], -w / 2 + 0.16 + i * ((w - 0.3) / 9), 1.78 - len / 2, 0.12); }
    for (let i = 0; i < 4; i++) k.box(0.1, 0.07, 0.2, ['#1f2937', '#8b5e34', '#f8fafc', '#dc2626'][i], -0.6 + i * 0.4, 0.07, 0.12);   // shoes
    shelf(2.0);
  }
}

/** The TV's channels, drawn now and then (our own made-up shows: no real ones). */
/** The treehouse console's game, playing itself: a brick car weaving up a road past the others. */
function drawRacer(g: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const sky = h * 0.38, mid = w / 2;
  g.fillStyle = '#7dd3fc'; g.fillRect(0, 0, w, sky);
  g.fillStyle = '#3f9b4f'; g.fillRect(0, sky, w, h - sky);
  g.fillStyle = '#2f7a3d'; g.beginPath(); g.moveTo(0, sky); g.lineTo(w * 0.22, sky * 0.45); g.lineTo(w * 0.4, sky); g.lineTo(w * 0.62, sky * 0.55); g.lineTo(w, sky); g.fill();
  // the road, in strips that run toward you
  const bend = Math.sin(t * 0.5) * 70, at = (p: number) => mid + bend * (1 - p) ** 2;
  for (let y = sky; y < h; y += 4) {
    const p = (y - sky) / (h - sky), half = 14 + p * w * 0.42, band = Math.floor(6 / (p + 0.12) + t * 9) % 2;
    g.fillStyle = band ? '#e11d48' : '#f8fafc'; g.fillRect(at(p) - half * 1.08, y, half * 2.16, 4);
    g.fillStyle = '#374151'; g.fillRect(at(p) - half, y, half * 2, 4);
    if (band) { g.fillStyle = '#fde047'; g.fillRect(at(p) - half * 0.02 - 1, y, half * 0.04 + 2, 4); }
  }
  const car = (x: number, y: number, s: number, c: string) => {
    g.fillStyle = '#111827'; g.fillRect(x - 38 * s, y - 14 * s, 16 * s, 18 * s); g.fillRect(x + 22 * s, y - 14 * s, 16 * s, 18 * s);
    g.fillStyle = c; g.fillRect(x - 34 * s, y - 30 * s, 68 * s, 24 * s); g.fillRect(x - 24 * s, y - 48 * s, 48 * s, 20 * s);
    for (const d of [-14, 6]) g.fillRect(x + d * s, y - 53 * s, 9 * s, 5 * s);   // brick studs
    g.fillStyle = '#bfe4ff'; g.fillRect(x - 19 * s, y - 45 * s, 38 * s, 13 * s);
    g.fillStyle = '#fca5a5'; g.fillRect(x - 31 * s, y - 24 * s, 9 * s, 6 * s); g.fillRect(x + 22 * s, y - 24 * s, 9 * s, 6 * s);
  };
  for (let i = 0; i < 3; i++) {
    const p = ((t * 0.32 + i / 3) % 1) ** 2, side = [-0.5, 0.5, -0.45][i];
    if (p > 0.03) car(at(p) + side * (14 + p * w * 0.42), sky + p * (h - sky), 0.15 + p, ['#f59e0b', '#22c55e', '#a855f7'][i]);
  }
  car(mid + Math.sin(t * 1.05) * w * 0.16, h * 0.93, 1.15, '#2563eb');
  g.fillStyle = 'rgba(15,23,42,0.75)'; g.fillRect(0, 0, w, 34);
  g.fillStyle = '#fff'; g.font = 'bold 22px system-ui, sans-serif';
  g.fillText('BRICK RACER', 12, 25); g.textAlign = 'right'; g.fillText(`${Math.floor(t * 11) % 9000} m`, w - 12, 25);
}

function drawChannel(g: CanvasRenderingContext2D, w: number, h: number, ch: string, t: number) {
  g.save();
  if (ch === 'Off') { g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.restore(); return; }
  if (ch === 'LvTS') {   // the lounge has the logo in the room; the treehouse's TV draws a plain LvTS card
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f172a'); bg.addColorStop(0.55, '#2563eb'); bg.addColorStop(1, '#7c3aed');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = '900 96px system-ui, sans-serif'; g.fillText('LvTS', w / 2, h * 0.56);
    g.font = '600 26px system-ui, sans-serif'; g.fillText('Living With Technology', w / 2, h * 0.74);
    g.restore(); return;
  }
  if (ch === 'Brick Racer') { drawRacer(g, w, h, t); g.restore(); return; }
  if (ch === 'Noqu Toons') {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#5eb3ff'); sky.addColorStop(1, '#bfe6ff');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.62);
    g.fillStyle = '#1e88c7'; g.fillRect(0, h * 0.55, w, h * 0.1);
    g.fillStyle = '#f4dca4'; g.fillRect(0, h * 0.65, w, h * 0.35);
    g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(w * 0.85, h * 0.18, 26, 0, Math.PI * 2); g.fill();
    // a palm that sways
    const px = w * 0.18, sway = Math.sin(t * 1.6) * 8;
    g.strokeStyle = '#8b5e34'; g.lineWidth = 10; g.beginPath(); g.moveTo(px, h * 0.85); g.quadraticCurveTo(px + 10, h * 0.55, px + sway, h * 0.3); g.stroke();
    g.fillStyle = '#2f9e44';
    for (let i = 0; i < 5; i++) { g.save(); g.translate(px + sway, h * 0.3); g.rotate(-1.3 + i * 0.65 + Math.sin(t * 2 + i) * 0.06); g.beginPath(); g.ellipse(34, 0, 38, 9, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    // a brick car driving along the beach, with a coconut bouncing on its roof
    const cx = ((t * 90) % (w + 220)) - 110, cy = h * 0.8;
    g.fillStyle = '#2f5fd0'; g.fillRect(cx - 60, cy - 34, 120, 34); g.fillRect(cx - 30, cy - 56, 60, 24);
    g.fillStyle = '#bfe4ff'; g.fillRect(cx - 24, cy - 52, 48, 16);
    g.fillStyle = '#1e2126'; for (const dx of [-36, 36]) { g.beginPath(); g.arc(cx + dx, cy + 2, 14, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#7a4a22'; g.beginPath(); g.arc(cx, cy - 66 - Math.abs(Math.sin(t * 6)) * 18, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 26px system-ui, sans-serif'; g.fillText('NOQU TOONS', 16, 34);
  } else if (ch === 'Noqu Weather') {
    g.fillStyle = '#0b4f8a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1565a8'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 34 + ((t * 10) % 34), w, 2);
    g.fillStyle = '#7cc46a';
    g.beginPath(); g.ellipse(w * 0.42, h * 0.62, 90, 62, -0.2, 0, Math.PI * 2); g.fill();     // a big island
    g.beginPath(); g.ellipse(w * 0.66, h * 0.36, 95, 34, -0.35, 0, Math.PI * 2); g.fill();    // and another
    g.beginPath(); g.ellipse(w * 0.8, h * 0.72, 22, 14, 0, 0, Math.PI * 2); g.fill();
    // the sun over the big island, a cloud drifting
    g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(w * 0.47, h * 0.62, 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f8fafc'; const cl = w * 0.6 + Math.sin(t * 0.5) * 30;
    for (const [dx, r] of [[0, 18], [20, 24], [44, 17]] as const) { g.beginPath(); g.arc(cl + dx, h * 0.3, r, 0, Math.PI * 2); g.fill(); }
    g.font = 'bold 30px system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText('29°', w * 0.47 + 24, h * 0.62 + 10);
    g.font = 'bold 26px system-ui, sans-serif'; g.fillText('NOQU WEATHER', 16, 34);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, h - 40, w, 40);
    g.fillStyle = '#fff'; g.font = '20px system-ui, sans-serif';
    g.fillText('Sunny, a shower or two later · Game weather, not a real forecast', w - ((t * 70) % (w + 620)), h - 14);
  } else if (ch === 'Noqu Sports') {
    g.fillStyle = '#2f8f3a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#34a043'; for (let i = 0; i < 8; i++) if (i % 2) g.fillRect(i * (w / 8), 0, w / 8, h);
    g.strokeStyle = '#f8fafc'; g.lineWidth = 3;
    for (const x of [0.12, 0.5, 0.88]) { g.beginPath(); g.moveTo(w * x, 50); g.lineTo(w * x, h - 10); g.stroke(); }
    // players passing the ball along a line
    const k = (t * 0.6) % 1, n = 5;
    for (let i = 0; i < n; i++) {
      const px = w * (0.2 + i * 0.15), py = h * 0.55 + Math.sin(t * 3 + i) * 12;
      g.fillStyle = i % 2 ? '#2563eb' : '#dc2626'; g.beginPath(); g.arc(px, py, 11, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(px, py - 15, 7, 0, Math.PI * 2); g.fill();
    }
    const seg = Math.floor(k * (n - 1)), u = k * (n - 1) - seg;
    const bx = w * (0.2 + (seg + u) * 0.15), by = h * 0.55 - 30 - Math.sin(u * Math.PI) * 30;
    g.fillStyle = '#8b5e34'; g.beginPath(); g.ellipse(bx, by, 10, 6, u * 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(12, 10, 300, 36);
    g.fillStyle = '#fff'; g.font = 'bold 22px system-ui, sans-serif';
    g.fillText(`RAIWAI ${12 + Math.floor(t / 20) % 3 * 5}  –  7 NASESE`, 22, 36);
  }
  g.restore();
}

/** The laptop's screen: the LvTS website. */
function drawLaptop(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#13254a'; g.fillRect(0, 0, w, 34);
  g.fillStyle = '#fff'; g.font = 'bold 20px system-ui, sans-serif'; g.fillText('LvTS', 12, 24);
  g.font = '14px system-ui, sans-serif'; g.fillText('Services   Loma   Noqublox   Free Tools', 80, 23);
  const grad = g.createLinearGradient(0, 34, w, h);
  grad.addColorStop(0, '#1d4ed8'); grad.addColorStop(1, '#7c3aed');
  g.fillStyle = grad; g.fillRect(0, 34, w, 110);
  g.fillStyle = '#fff'; g.font = 'bold 26px system-ui, sans-serif'; g.fillText('Living With Technology', 16, 80);
  g.font = '15px system-ui, sans-serif'; g.fillText('PC & PS5 repair · websites · Raiwai, Suva', 16, 106);
  g.fillStyle = '#facc15'; g.fillRect(16, 116, 120, 22); g.fillStyle = '#13254a'; g.font = 'bold 13px system-ui, sans-serif'; g.fillText('Call 833 1088', 30, 132);
  for (let i = 0; i < 3; i++) { g.fillStyle = '#e2e8f0'; g.fillRect(16 + i * (w - 32) / 3, 160, (w - 32) / 3 - 10, 80); g.fillStyle = '#64748b'; g.fillRect(26 + i * (w - 32) / 3, 172, 70, 10); }
}

/** Noqu Burger's menu board. */
function drawMenu(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#1f2328'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8590c'; g.font = 'bold 44px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('NOQU BURGER', w / 2, 52);
  g.font = '24px system-ui, sans-serif'; g.fillStyle = '#f8fafc'; g.textAlign = 'left';
  BURGER_MENU.forEach((b, i) => g.fillText(`• ${b.name.charAt(0).toUpperCase() + b.name.slice(1)}`, 40 + (i % 3) * 300, 100 + Math.floor(i / 3) * 36));
  g.fillStyle = '#facc15'; g.font = 'bold 22px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('Free today!', w - 20, 30);
}

export class HomeLife {
  readonly state = new HomeState();
  readonly group = new THREE.Group();
  /** Per thing: its doors' pivots (or a drawer), what's inside, how open it is now (0 to 1). */
  private pivots: THREE.Object3D[][] = THINGS.map(() => []);
  private insides: (THREE.Object3D | null)[] = THINGS.map(() => null);
  private amount: number[] = THINGS.map(() => 0);
  private nubs = new Map<number, THREE.Object3D>();
  private flames = new Map<number, { flame: THREE.Object3D; glow: THREE.Sprite }>();
  /** The TVs' pictures: the lounge's (over the LvTS logo in the room) and the treehouse's. */
  private tvs: { mesh: THREE.Mesh; d: ReturnType<typeof drawable>; drawnAt: number; channel: string; tree: boolean }[] = [];
  private lid: THREE.Object3D | null = null;
  private lidAmt = 0;
  private keys: THREE.Object3D | null = null;
  private puffs: THREE.Mesh[] = [];
  private burners = new Map<string, THREE.Mesh>();
  private plates: { group: THREE.Group; food: THREE.Group; curry: THREE.Mesh; dish: number }[] = [];
  private trayItems: THREE.Object3D[] = [];
  private tray: THREE.Object3D | null = null;

  constructor() {
    THINGS.forEach((t, i) => this.build(t, i));
    this.buildPuffs();
    this.buildPlates();
    this.buildTray();
    this.buildBoard();
  }

  private build(t: Thing, i: number) {
    if (t.kind === 'switch' && t.face) {
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);
      g.rotation.y = Math.atan2(t.face[0], t.face[1]);
      g.add(new Kit().box(0.08, 0.12, 0.012, '#f4f4f2', 0, 0, 0.006).box(0.03, 0.05, 0.004, '#dcdcd8', 0, 0, 0.013).mesh());
      const nub = new Kit().box(0.022, 0.026, 0.012, '#fafaf8', 0, 0, 0).mesh();
      nub.position.set(0, 0.012, 0.02);
      g.add(nub);
      this.nubs.set(i, nub);
      this.group.add(g);
    } else if (t.kind === 'candle') {
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);
      g.add(new Kit().cyl(0.05, 0.015, '#c9a227', 0, 0, 0, 16).cyl(0.026, 0.14, '#fbf3e1', 0, 0.015, 0, 14).cyl(0.003, 0.015, '#222', 0, 0.155, 0, 6).mesh(VCG()));
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 10), new THREE.MeshBasicMaterial({ color: '#ffcf5a' }));
      flame.position.y = 0.19;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.scale.setScalar(0.32);
      glow.position.y = 0.19;
      flame.visible = glow.visible = false;
      g.add(flame, glow);
      this.flames.set(i, { flame, glow });
      this.group.add(g);
    } else if (t.panels) {
      for (const p of t.panels) this.buildPanel(t, i, p);
      // what's inside, on the face (shown only once the door's well open)
      const p0 = t.panels[0], span = t.panels.flatMap((p) => [p.hinge, p.free]), lo = Math.min(...span), hi = Math.max(...span);
      if (t.inside && t.kind !== 'drawer') {
        const k = new Kit();
        fillInside(k, t.inside, hi - lo, Math.min(...t.panels.map((p) => p.y0)), Math.max(...t.panels.map((p) => p.y1)));
        const f = faceFrame(p0, (lo + hi) / 2);
        f.add(k.mesh());
        if (t.inside === 'fridge' || t.inside === 'drinks') {
          const light = new THREE.Mesh(new THREE.PlaneGeometry(hi - lo - 0.1, 0.5), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18, depthWrite: false }));
          light.position.set(0, (t.inside === 'fridge' ? 0.7 : 0.8), 0.012);
          f.add(light);
        }
        f.visible = false;
        this.insides[i] = f;
        this.group.add(f);
      }
    } else if (t.kind === 'tv') {
      const d = drawable(512, 266), tree = t.id === 'tree-tv';
      const mesh = new THREE.Mesh(tree ? new THREE.PlaneGeometry(TREE_TV.w, TREE_TV.h) : new THREE.PlaneGeometry(1.48, 0.77), new THREE.MeshBasicMaterial({ map: d.tex, toneMapped: false }));
      if (tree) mesh.position.set(t.x - 0.03, t.y, t.z); else mesh.position.set(10.735, 0.955, 8.2);
      mesh.rotation.y = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.tvs.push({ mesh, d, drawnAt: -1, channel: '', tree });
    } else if (t.kind === 'laptop') {
      // the lid hinges at the back edge (by the wall) and the screen shows the LvTS website
      const lid = new THREE.Group();
      lid.position.set(0.5, 0.782, 10.35);
      const shell = new Kit().box(0.28, 0.012, 0.38, '#3b3d41', 0.14, 0.006, 0).mesh(VCG());
      const d = drawable(384, 256);
      drawLaptop(d.g, d.w, d.h);
      d.tex.needsUpdate = true;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.25), new THREE.MeshBasicMaterial({ map: d.tex, toneMapped: false }));
      // the picture's right along -z and its top along the lid (+x), facing down out of the lid: up and toward you once it's open
      screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)));
      screen.position.set(0.14, -0.001, 0);
      lid.add(shell, screen);
      this.group.add(lid);
      this.lid = lid;
      const keys = new Kit();
      keys.box(0.25, 0.002, 0.34, '#2a2c30', 0.64, 0.781, 10.35);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) keys.box(0.035, 0.003, 0.025, '#4b4f56', 0.56 + r * 0.04, 0.783, 10.2 + c * 0.032);
      this.keys = keys.mesh();
      this.keys.visible = false;
      this.group.add(this.keys);
    } else if (t.kind === 'stove') {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.014, 6, 28), new THREE.MeshBasicMaterial({ color: '#ff5a1f' }));
      b.rotation.x = Math.PI / 2;
      if (t.id === 'tree-stove') { b.position.set(POT_TREE[0], t.y + 0.016, POT_TREE[2]); b.scale.setScalar(0.75); } else b.position.set(2.07, 0.912, 2.95);
      b.visible = false;
      this.burners.set(t.id, b);
      this.group.add(b);
    }
  }

  private buildPanel(t: Thing, i: number, p: Panel) {
    const w = Math.abs(p.free - p.hinge), h = p.y1 - p.y0, d = Math.sign(p.free - p.hinge), T = 0.035;
    const pivot = new THREE.Group();
    const k = new Kit();
    const handle = t.kind === 'cupboard' && (t.inside === 'fridge' || t.inside === 'drinks') ? '#9aa0a6' : '#c9a227';
    if (t.kind === 'drawer') {
      // a drawer: its front, and a tray behind it (inside the cabinet until it slides out) with a book and a torch in it
      const along = (p.hinge + p.free) / 2;
      if (p.axis === 'z') pivot.position.set(along, p.y0, p.at);
      else pivot.position.set(p.at, p.y0, along);
      pivot.rotation.y = p.axis === 'z' ? (p.out > 0 ? 0 : Math.PI) : (p.out > 0 ? Math.PI / 2 : -Math.PI / 2);
      k.box(w - 0.02, h, T, p.color, 0, h / 2, T / 2 + 0.003).box(0.12, 0.025, 0.02, handle, 0, h / 2, T + 0.012);
      k.box(w - 0.06, 0.012, 0.38, '#8a5a36', 0, 0.02, -0.19).box(0.012, 0.12, 0.38, '#8a5a36', -(w - 0.07) / 2, 0.08, -0.19).box(0.012, 0.12, 0.38, '#8a5a36', (w - 0.07) / 2, 0.08, -0.19);
      k.box(0.16, 0.03, 0.22, '#1d4ed8', -0.08, 0.04, -0.2).box(0.15, 0.005, 0.21, '#f8fafc', -0.08, 0.057, -0.2);
      k.add(new THREE.CylinderGeometry(0.02, 0.025, 0.16, 10).rotateX(Math.PI / 2), '#f2b705', 0.12, 0.05, -0.2);
    } else if (p.axis === 'z') {
      pivot.position.set(p.hinge, p.y0, p.at + p.out * 0.004);
      k.box(w - 0.006, h, T, p.color, (d * w) / 2, h / 2, (p.out * T) / 2);
      const hy = t.inside === 'plates' ? 0.1 : t.inside === 'fridge' ? (p.y0 > 1 ? 0.1 : h - 0.12) : 1.0 - p.y0;
      k.box(0.025, 0.16, 0.025, handle, d * (w - 0.05), Math.min(h - 0.08, Math.max(0.08, hy)), p.out * (T + 0.015));
    } else {
      pivot.position.set(p.at + p.out * 0.004, p.y0, p.hinge);
      k.box(T, h, w - 0.006, p.color, (p.out * T) / 2, h / 2, (d * w) / 2);
      k.box(0.025, 0.16, 0.025, handle, p.out * (T + 0.015), Math.min(h - 0.08, Math.max(0.08, 1.0 - p.y0)), d * (w - 0.05));
    }
    const mesh = k.mesh(t.inside === 'fridge' || t.inside === 'drinks' ? VCG() : VC());
    mesh.castShadow = false;
    pivot.add(mesh);
    pivot.userData.panel = p;
    this.pivots[i].push(pivot);
    this.group.add(pivot);
  }

  /** Steam puffs: some for the kettle, some for the pot on the stove. */
  private buildPuffs() {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
    const geo = new THREE.SphereGeometry(0.05, 8, 6);
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(geo, mat.clone()); m.visible = false; this.puffs.push(m); this.group.add(m); }
  }

  /** The meals at the table: a plate of rice, the curry and a roti (shown when served). */
  private buildPlates() {
    PLATES.forEach((p) => {
      const group = new THREE.Group();
      group.position.set(p.x, p.y, p.z);
      group.add(new Kit().cyl(0.14, 0.014, '#f8fafc', 0, 0, 0, 24).cyl(0.1, 0.006, '#e5e7eb', 0, 0.014, 0, 24).mesh(VCG()));
      const food = new THREE.Group();
      food.position.y = 0.016;
      food.add(new Kit()
        .add(new THREE.SphereGeometry(0.06, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), '#fbfbf5', -0.04, 0, 0.02)   // rice
        .cyl(0.06, 0.008, '#d9a35b', 0.03, 0, 0.07, 16)                                                                          // roti
        .mesh());
      const curry = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.02, 16), new THREE.MeshStandardMaterial({ color: '#d98a1e', roughness: 0.35 }));
      curry.position.set(0.045, 0.01, -0.02);
      food.add(curry);
      group.add(food);
      group.visible = false;
      this.group.add(group);
      this.plates.push({ group, food, curry, dish: -1 });
    });
  }

  /** Your tray at Noqu Burger, and each thing on the menu to put on it. */
  private buildTray() {
    const t = THINGS.find((x) => x.kind === 'tray');
    if (!t) return;
    const tray = new THREE.Group();
    tray.position.set(t.x, t.y, t.z);
    tray.add(new Kit().box(0.42, 0.02, 0.3, '#e8590c', 0, 0.01, 0).box(0.3, 0.002, 0.2, '#fff3d6', 0, 0.021, 0).mesh());
    const bun = '#d08a3a';
    const items = [
      new Kit().cyl(0.07, 0.025, bun, 0, 0.02, 0, 16).cyl(0.072, 0.02, '#5a3220', 0, 0.045, 0, 16).cyl(0.075, 0.008, '#4ade80', 0, 0.065, 0, 16)
        .add(new THREE.SphereGeometry(0.072, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), bun, 0, 0.073, 0),
      new Kit().cyl(0.07, 0.025, bun, 0, 0.02, 0, 16).cyl(0.072, 0.02, '#5a3220', 0, 0.045, 0, 16).box(0.13, 0.008, 0.13, '#facc15', 0, 0.069, 0, 0.3)
        .add(new THREE.SphereGeometry(0.072, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), bun, 0, 0.075, 0),
      new Kit().cyl(0.07, 0.025, bun, 0, 0.02, 0, 16).cyl(0.075, 0.024, '#e0a050', 0, 0.045, 0, 16).cyl(0.075, 0.008, '#4ade80', 0, 0.069, 0, 16)
        .add(new THREE.SphereGeometry(0.072, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), bun, 0, 0.077, 0),
      (() => { const k = new Kit().box(0.1, 0.1, 0.06, '#dc2626', 0, 0.07, 0); for (let i = 0; i < 9; i++) k.box(0.012, 0.09, 0.012, '#facc15', -0.035 + (i % 5) * 0.018, 0.14 + (i % 3) * 0.01, -0.012 + Math.floor(i / 5) * 0.022); return k; })(),
      new Kit().cyl(0.04, 0.15, '#d63a2f', 0, 0.02, 0, 16, 0.048).cyl(0.049, 0.008, '#f8fafc', 0, 0.17, 0, 16).cyl(0.005, 0.08, '#f8fafc', 0.01, 0.17, 0, 6),
      new Kit().cyl(0.004, 0.1, '#d9a35b', 0, 0.02, 0, 12, 0.035).add(new THREE.SphereGeometry(0.04, 12, 10), '#f8e7c9', 0, 0.14, 0).add(new THREE.SphereGeometry(0.032, 12, 10), '#f472b6', 0, 0.19, 0),
    ].map((k) => { const m = k.mesh(); m.visible = false; tray.add(m); return m; });
    tray.visible = false;
    this.group.add(tray);
    this.tray = tray;
    this.trayItems = items;
  }

  private buildBoard() {
    if (!BURGER_BOARD) return;
    const d = drawable(1024, 240);
    drawMenu(d.g, d.w, d.h);
    d.tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(BURGER_BOARD.w, BURGER_BOARD.h), new THREE.MeshBasicMaterial({ map: d.tex, toneMapped: false }));
    m.position.set(BURGER_BOARD.x, BURGER_BOARD.y, BURGER_BOARD.z);
    m.rotation.y = Math.PI;
    this.group.add(m);
  }

  /** Move everything on a frame. `now`: the game clock (s); `eye`: where the camera is (the TV only redraws when you're near). */
  step(dt: number, now: number, eye: THREE.Vector3) {
    const s = this.state, ease = 1 - Math.exp(-dt * 9);
    // doors and drawers
    this.pivots.forEach((list, i) => {
      if (!list.length) return;
      const target = s.open[i] ? 1 : 0;
      const a = (this.amount[i] += (target - this.amount[i]) * ease);
      for (const pv of list) {
        const p = pv.userData.panel as Panel;
        if (THINGS[i].kind === 'drawer') {
          const out = a * DRAWER_OUT * p.out;
          if (p.axis === 'z') pv.position.z = p.at + out; else pv.position.x = p.at + out;
        } else pv.rotation.y = swingAngle(p) * a;
      }
      const inside = this.insides[i];
      if (inside) inside.visible = a > 0.3;
    });
    // switches: the nub up when the light's on
    for (const [i, nub] of this.nubs) nub.position.y = s.lights[THINGS[i].room] ? 0.012 : -0.012;
    // candles flicker
    for (const [i, c] of this.flames) {
      const on = s.lit[i];
      c.flame.visible = c.glow.visible = on;
      if (on) {
        const f = 0.85 + Math.sin(now * 17 + i) * 0.08 + Math.sin(now * 29 + i * 3) * 0.06;
        c.flame.scale.set(1, f, 1);
        (c.glow.material as THREE.SpriteMaterial).opacity = 0.7 + (f - 0.85) * 2;
      }
    }
    // the TV: our own channels on a screen in front of the LvTS logo
    for (const tv of this.tvs) {
      const ch = tv.tree && s.game ? 'Brick Racer' : TV_CHANNELS[tv.tree ? s.treeTv : s.tv];
      tv.mesh.visible = tv.tree || ch !== 'LvTS';
      const near = eye.distanceTo(tv.mesh.position) < (tv.tree ? 9 : 22), still = ch === 'Off' || ch === 'LvTS';
      if (tv.mesh.visible && (tv.channel !== ch || (near && !still && now - tv.drawnAt > 0.1))) {
        drawChannel(tv.d.g, tv.d.w, tv.d.h, ch, now);
        tv.d.tex.needsUpdate = true;
        tv.drawnAt = now;
      }
      tv.channel = ch;
    }
    // the laptop's lid
    if (this.lid) {
      this.lidAmt += ((s.laptop ? 1 : 0) - this.lidAmt) * ease;
      this.lid.rotation.z = this.lidAmt * 1.78;
      if (this.keys) this.keys.visible = this.lidAmt > 0.2;
    }
    // steam: off the kettle while it heats, off the pot while it cooks
    const kt = s.kettleT(now), at = s.cooking?.at ?? 'stove', ct = s.cookingT(now, at);
    this.puffs.forEach((m, i) => {
      const pot = i >= 6, t = pot ? ct : kt;
      if (t < 0 || (!pot && t < 0.35 && i % 2)) { m.visible = false; return; }
      const k = (now * 0.5 + (i % 6) / 6) % 1;
      const [x, y, z] = pot ? (at === 'tree-stove' ? POT_TREE : [2.07, 1.12, 2.95]) : [5.95, 1.23, 7.2];
      m.visible = true;
      m.position.set(x + Math.sin(i * 2.1 + now) * 0.04 * k, y + k * 0.45, z + Math.cos(i * 1.3) * 0.03 * k);
      m.scale.setScalar(0.5 + k * 1.4);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k) * Math.min(1, t * 3 + 0.3);
    });
    for (const [id, b] of this.burners) b.visible = s.cookingT(now, id) >= 0;
    // the meals at the table
    this.plates.forEach((p, k) => {
      const dish = s.plates[k];
      p.group.visible = dish !== null;
      if (dish === null) return;
      if (p.dish !== dish) { (p.curry.material as THREE.MeshStandardMaterial).color.set(DISHES[dish].color); p.dish = dish; }
      const e = s.eatT(now, k);
      p.food.scale.setScalar(Math.max(0.05, 1 - e));
    });
    // the tray at Noqu Burger
    if (this.tray) {
      this.tray.visible = s.tray !== null;
      this.trayItems.forEach((m, k) => { m.visible = s.tray === k; if (m.visible) m.scale.setScalar(Math.max(0.05, 1 - s.trayT(now))); });
    }
  }

}
