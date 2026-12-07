// Draws a bus's paint (its livery) on canvases: the two sides, the front and the back.
// The colour schemes are the owner's local buses, redrawn by hand from photos: no photo or
// skin file is used, and the lettering is plain text. Everything is laid out in metres on the
// bus and drawn at whatever size the canvas is, so a coach and a local bus both come out right.
//
// A side is seen from outside with the lettering reading left to right, so the nose is at
// the left on the bus's left side and at the right on its right side (`side`).
import type { Art, BusPaint } from './buses.ts';

/** Height of the side and end panels, in metres (from just under the sills to the roof edge). */
export const PANEL_H = 2.5;
/** Width of the front and back panels (the bus's width). */
export const END_W = 2.5;

const FONT = '"Space Grotesk", "Segoe UI", system-ui, sans-serif';

/** Black or white, whichever reads on this colour. */
export function readable(hex: string): string {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14181d' : '#ffffff';
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Drawing in metres on a canvas: (x, y) are metres from the nose and from the top of the panel. */
class Pen {
  readonly s: number;
  readonly g: CanvasRenderingContext2D;
  readonly w: number;
  readonly h: number;
  readonly lengthM: number;
  readonly side: 'left' | 'right';
  constructor(g: CanvasRenderingContext2D, w: number, h: number, lengthM: number, side: 'left' | 'right') {
    this.g = g; this.w = w; this.h = h; this.lengthM = lengthM; this.side = side;
    this.s = w / lengthM;
  }
  X = (xm: number) => (this.side === 'left' ? xm : this.lengthM - xm) * this.s;
  Y = (ym: number) => ym * this.s;
  /** A rectangle from x0 to x1 (metres from the nose) and y0 to y1. */
  rect(x0: number, y0: number, x1: number, y1: number, fill: string) {
    const a = this.X(x0), b = this.X(x1);
    this.g.fillStyle = fill;
    this.g.fillRect(Math.min(a, b), this.Y(y0), Math.abs(b - a), this.Y(y1) - this.Y(y0));
  }
  poly(pts: [number, number][], fill: string, stroke?: string, lw = 0.04) {
    const g = this.g;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(this.X(x), this.Y(y)) : g.moveTo(this.X(x), this.Y(y))));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw * this.s; g.lineJoin = 'round'; g.stroke(); }
  }
  /** A curved band: its top edge and its bottom edge are each a list of points (nose to tail), joined smoothly. */
  band(top: [number, number][], bottom: [number, number][], fill: string) {
    const g = this.g;
    g.beginPath();
    const curve = (pts: [number, number][], first: boolean) => {
      pts.forEach(([x, y], i) => {
        const px = this.X(x), py = this.Y(y);
        if (i === 0) { if (first) g.moveTo(px, py); else g.lineTo(px, py); return; }
        const [qx, qy] = pts[i - 1];
        const mx = (this.X(qx) + px) / 2, my = (this.Y(qy) + py) / 2;
        g.quadraticCurveTo(this.X(qx), this.Y(qy), mx, my);
        if (i === pts.length - 1) g.lineTo(px, py);
      });
    };
    curve(top, true);
    curve([...bottom].reverse(), false);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  circle(xm: number, ym: number, rm: number, fill: string) {
    this.g.beginPath(); this.g.arc(this.X(xm), this.Y(ym), rm * this.s, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  /** Text centred at (xm, ym) with letters `hm` metres tall, shrunk to fit `maxW` metres. */
  text(str: string, xm: number, ym: number, hm: number, fill: string, opts: { italic?: boolean; weight?: number; maxW?: number; stroke?: string; spacing?: number } = {}) {
    if (!str) return;
    const g = this.g;
    let px = hm * this.s;
    const font = (p: number) => `${opts.italic ? 'italic ' : ''}${opts.weight ?? 800} ${p}px ${FONT}`;
    g.font = font(px);
    if (opts.spacing !== undefined) (g as unknown as { letterSpacing: string }).letterSpacing = `${opts.spacing * px}px`;
    if (opts.maxW) { const mw = g.measureText(str).width; if (mw > opts.maxW * this.s) { px *= (opts.maxW * this.s) / mw; g.font = font(px); } }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (opts.stroke) { g.lineWidth = px * 0.12; g.strokeStyle = opts.stroke; g.lineJoin = 'round'; g.strokeText(str, this.X(xm), this.Y(ym)); }
    g.fillStyle = fill;
    g.fillText(str, this.X(xm), this.Y(ym));
    if (opts.spacing !== undefined) (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
  }
}

// ── the side ────────────────────────────────────────────────────────────────
// Down the panel (metres from the top): roof edge 0–0.35, windows 0.35–1.45, body 1.45–2.5.
const ROOF_EDGE = 0.35, WIN_TOP = 0.35, WIN_BOT = 1.45, SILL = 2.5;
/** Where the axles are, metres from the nose: the door is ahead of the front axle, as on the real buses. */
export const AXLES = (lengthM: number, coach = false) => ({ front: coach ? 2.7 : 2.35, rear: lengthM - 2.15 });
/** The stretch of body between the wheel arches, where the lettering goes: its middle and its width. */
function zone(lengthM: number, coach: boolean) {
  const ax = AXLES(lengthM, coach), l = ax.front + 0.75, r = ax.rear - 0.8;
  return { l, r, c: (l + r) / 2, w: r - l };
}
/** Whether the art has black glass all along the windows (the others show a darker blue-grey glass). */
const BLACK_BAND: Art[] = ['nasese', 'vatuwaqa', 'wainibokasi'];

function windows(p: Pen, paint: BusPaint, lengthM: number, side: 'left' | 'right', coach: boolean) {
  const black = BLACK_BAND.includes(paint.art);
  const glass = black ? '#14191d' : coach ? '#1c2a3a' : '#243241';
  const x0 = coach ? 1.7 : 0.25, x1 = lengthM - (coach ? 0.5 : 0.25);
  p.rect(x0, WIN_TOP, x1, WIN_BOT, glass);
  // a soft reflection across the glass
  const g = p.g, gr = g.createLinearGradient(0, p.Y(WIN_TOP), 0, p.Y(WIN_BOT));
  gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = gr;
  g.fillRect(Math.min(p.X(x0), p.X(x1)), p.Y(WIN_TOP), Math.abs(p.X(x1) - p.X(x0)), p.Y(WIN_BOT) - p.Y(WIN_TOP));
  // pillars between the windows (the first window after the door on the kerb side)
  const pillar = paint.art === 'wainibokasi' || paint.art === 'vatuwaqa' ? '#0b0d0f' : paint.art === 'nasese' ? paint.body : shade(paint.body, -0.25);
  const first = side === 'left' ? 1.75 : 1.0, step = coach ? 1.5 : 1.12;
  for (let x = first; x < x1 - 0.2; x += step) p.rect(x - 0.045, WIN_TOP, x + 0.045, WIN_BOT, pillar);
  // open sliding window tops: a thin frame line along the middle of each window
  for (let x = first + step / 2; x < x1 - 0.3; x += step) p.rect(x - 0.35, 0.78, x + 0.35, 0.8, 'rgba(255,255,255,0.28)');
  // the frame round the whole band
  p.rect(x0, WIN_TOP - 0.03, x1, WIN_TOP + 0.03, shade(paint.body, -0.35));
  p.rect(x0, WIN_BOT - 0.03, x1, WIN_BOT + 0.03, shade(paint.body, -0.35));
}

/** What goes over the art: the wheel arches, the kerb-side door at the front (two glass leaves, a handrail, steps) and the skirt. */
function fittings(p: Pen, lengthM: number, side: 'left' | 'right', coach: boolean) {
  const ax = AXLES(lengthM, coach);
  for (const x of [ax.front, ax.rear]) p.circle(x, SILL - 0.1, 0.6, '#0e1013');
  if (side === 'left') {
    p.rect(0.42, 0.3, 1.5, SILL - 0.3, '#0f1317');
    p.rect(0.46, 0.34, 0.95, 1.55, '#2b3a47');
    p.rect(0.98, 0.34, 1.46, 1.55, '#2b3a47');
    p.rect(0.45, 1.6, 1.47, 1.66, 'rgba(255,255,255,0.35)');
    p.rect(0.45, 1.95, 1.47, 2.0, '#3a4046');
    p.rect(0.45, 2.2, 1.47, 2.25, '#3a4046');
  }
  p.rect(0, SILL - 0.06, lengthM, SILL, 'rgba(0,0,0,0.35)');
}

function base(p: Pen, paint: BusPaint, lengthM: number, side: 'left' | 'right', coach: boolean) {
  p.rect(0, 0, lengthM, PANEL_H, paint.body);
  p.rect(0, 0, lengthM, ROOF_EDGE, paint.roof);
  windows(p, paint, lengthM, side, coach);
}

/** The flat colour of the body with its windows and wheel arches, and no stripes or lettering: the base coat. */
export function drawFlat(g: CanvasRenderingContext2D, w: number, h: number, paint: BusPaint, lengthM: number, side: 'left' | 'right', coach = false) {
  const p = new Pen(g, w, h, lengthM, side);
  base(p, paint, lengthM, side, coach);
  fittings(p, lengthM, side, coach);
}

/** One whole side of the bus, finished. */
export function drawSide(g: CanvasRenderingContext2D, w: number, h: number, paint: BusPaint, lengthM: number, side: 'left' | 'right', coach = false) {
  const p = new Pen(g, w, h, lengthM, side);
  base(p, paint, lengthM, side, coach);
  const L = lengthM, name = paint.name, z = zone(L, coach);
  const lo = (hm: number) => 1.45 + hm;     // metres down the panel, inside the lower body
  const x0 = coach ? 2.2 : 1.7;             // the art starts after the door
  switch (paint.art) {
    case 'nasese': {
      // a pale parallelogram with a green outline inside it (the wheel arches cut into it), the name in blue italic
      p.rect(0, 2.2, L, 2.32, '#e9f6ef');
      p.poly([[x0 + 0.5, lo(0.12)], [L - 0.7, lo(0.12)], [L - 1.2, lo(0.98)], [x0, lo(0.98)]], paint.accent, undefined);
      p.poly([[x0 + 0.6, lo(0.2)], [L - 0.8, lo(0.2)], [L - 1.28, lo(0.9)], [x0 + 0.12, lo(0.9)]], '', paint.trim, 0.04);
      p.text(name || 'NASESE BUSES', z.c, lo(0.4), 0.3, '#1d4ed8', { italic: true, weight: 800, maxW: z.w });
      p.rect(0, 2.42, L, 2.5, paint.trim);
      break;
    }
    case 'vatuwaqa': {
      p.rect(0, 2.05, L, SILL, '#f09c00');
      p.rect(0, 1.55, L, 1.68, paint.accent);
      p.text(name || 'CENTRAL TRANSPORT CO LTD', z.c, 1.86, 0.2, '#8a1a1d', { italic: true, weight: 600, maxW: z.w });
      p.poly([[0, 2.05], [0.5, 2.05], [0.4, SILL], [0, SILL]], paint.accent, undefined);
      break;
    }
    case 'sunbeam': {
      p.rect(0, 2.3, L, SILL, shade(paint.body, -0.3));
      // the name, then the sunburst, and the waves running back from it under the windows
      p.text(name || 'SUNBEAM', z.l + 1.3, 1.78, 0.36, '#ffffff', { italic: true, weight: 800, maxW: 2.3 });
      const cx = z.l + 3.2, cy = 1.9;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        p.poly([[cx + Math.cos(a - 0.12) * 0.3, cy + Math.sin(a - 0.12) * 0.3], [cx + Math.cos(a) * 0.55, cy + Math.sin(a) * 0.55], [cx + Math.cos(a + 0.12) * 0.3, cy + Math.sin(a + 0.12) * 0.3]], paint.accent, undefined);
      }
      p.circle(cx, cy, 0.27, paint.accent);
      p.circle(cx, cy, 0.18, '#f58a1f');
      const wave = (dy: number, th: number, fill: string) => p.band(
        [[cx + 0.3, cy + dy], [cx + 1.5, cy + dy - 0.2], [L * 0.6, cy + dy - 0.04], [L - 0.5, cy + dy - 0.3]],
        [[cx + 0.3, cy + dy + th], [cx + 1.5, cy + dy - 0.2 + th * 0.9], [L * 0.6, cy + dy - 0.04 + th * 0.8], [L - 0.5, cy + dy - 0.3 + th * 0.4]], fill);
      wave(-0.06, 0.12, paint.trim); wave(0.09, 0.1, '#ff5a3c'); wave(0.22, 0.08, paint.accent);
      break;
    }
    case 'shore': {
      // the red-orange swoosh rises over the front wheel and sweeps back, with feather lines under it
      p.band([[0, 1.5], [1.2, 1.55], [2.8, 1.6], [4.6, 1.78], [L - 0.9, 1.52]], [[0, SILL], [1.8, SILL], [3.4, 2.36], [5, 2.12], [L - 0.9, 1.7]], paint.accent);
      for (let i = 0; i < 6; i++) {
        const t = 1.85 + i * 0.1;
        p.band([[4.2 + i * 0.12, t - 0.02], [6.4, t - 0.18 - i * 0.015], [L - 0.5, 1.5 + i * 0.04]], [[4.2 + i * 0.12, t + 0.045], [6.4, t - 0.14 - i * 0.015], [L - 0.5, 1.54 + i * 0.04]], paint.trim);
      }
      p.poly([[z.c - 1.55, 1.52], [z.c + 1.55, 1.52], [z.c + 1.55, 1.84], [z.c - 1.55, 1.84]], '#ffffff', undefined);
      p.text(name || 'SHORE BUSES', z.c, 1.68, 0.24, '#d62d1f', { italic: true, weight: 800, maxW: 3 });
      break;
    }
    case 'wainibokasi': {
      p.rect(0, 2.42, L, SILL, '#17191c');
      p.text(name || 'WAINIBOKASI BUS', z.c, 1.96, 0.34, paint.accent, { weight: 800, maxW: z.w, spacing: 0.03 });
      break;
    }
    case 'stripe': {
      p.rect(0, 1.62, L, 1.84, paint.accent);
      p.rect(0, 1.9, L, 1.96, paint.trim);
      p.text(name, z.c, 2.2, 0.28, readable(paint.body), { weight: 800, maxW: z.w });
      break;
    }
    case 'swoosh': {
      p.band([[0, 1.45], [2.2, 1.7], [5, 1.62], [L, 1.5]], [[0, SILL], [2.8, 2.26], [5.6, 2.0], [L, 1.68]], paint.accent);
      p.band([[0, 1.45], [2.2, 1.7], [5, 1.62], [L, 1.5]], [[0, 1.55], [2.2, 1.78], [5, 1.7], [L, 1.54]], paint.trim);
      if (name) {
        p.poly([[z.c - 1.55, 1.54], [z.c + 1.55, 1.54], [z.c + 1.55, 1.86], [z.c - 1.55, 1.86]], '#ffffff', undefined);
        p.text(name, z.c, 1.7, 0.24, shade(paint.accent, -0.35), { italic: true, weight: 800, maxW: 3 });
      }
      break;
    }
    case 'panel': {
      p.poly([[x0 + 0.5, lo(0.12)], [L - 0.7, lo(0.12)], [L - 1.2, lo(0.98)], [x0, lo(0.98)]], paint.accent, paint.trim, 0.05);
      p.text(name, z.c, lo(0.4), 0.3, readable(paint.accent), { italic: true, weight: 800, maxW: z.w });
      break;
    }
    case 'plain': {
      p.text(name, z.c, 2.0, 0.24, readable(paint.body), { weight: 700, maxW: z.w });
      break;
    }
  }
  fittings(p, L, side, coach);
  if (side === 'right') p.rect(1.0, 1.8, 1.35, 2.05, 'rgba(0,0,0,0.25)');   // the fuel flap, ahead of the front wheel where the left side has its door
}

// ── the ends ────────────────────────────────────────────────────────────────
function endPen(g: CanvasRenderingContext2D, w: number, h: number) { return new Pen(g, w, h, END_W, 'left'); }

/** The front: destination board, windscreen, lamps, grille, plate. Right-hand drive: the driver's side is on the right as you look at it from behind. */
export function drawFront(g: CanvasRenderingContext2D, w: number, h: number, paint: BusPaint) {
  const p = endPen(g, w, h);
  p.rect(0, 0, END_W, PANEL_H, paint.body);
  p.rect(0, 0, END_W, 0.32, paint.roof);
  // destination board
  p.rect(0.2, 0.36, END_W - 0.2, 0.74, '#0d0f11');
  p.text(paint.dest, END_W / 2, 0.55, 0.26, '#ffb020', { weight: 800, maxW: END_W - 0.7, spacing: 0.06 });
  // windscreen
  p.rect(0.12, 0.8, END_W - 0.12, 1.62, '#10161c');
  const gr = g.createLinearGradient(0, p.Y(0.8), p.w, p.Y(1.62));
  gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(120,170,220,0.12)');
  g.fillStyle = gr; g.fillRect(p.X(0.12), p.Y(0.8), p.X(END_W - 0.12) - p.X(0.12), p.Y(1.62) - p.Y(0.8));
  p.rect(END_W / 2 - 0.03, 0.8, END_W / 2 + 0.03, 1.62, shade(paint.body, -0.3));
  // the lower front takes the trim colour on the schemes that have a red or contrasting nose
  const nose = paint.art === 'vatuwaqa' || paint.art === 'shore' ? paint.accent : paint.body;
  p.rect(0, 1.68, END_W, PANEL_H, nose);
  if (paint.art === 'vatuwaqa') {
    // three small flags under the windscreen
    for (let i = 0; i < 3; i++) { const cx = 0.55 + i * 0.7; p.rect(cx - 0.22, 1.7, cx + 0.22, 1.9, '#3b82c4'); p.rect(cx - 0.05, 1.7, cx + 0.05, 1.9, '#ffffff'); p.rect(cx - 0.22, 1.77, cx + 0.22, 1.83, '#ffffff'); p.rect(cx - 0.02, 1.7, cx + 0.02, 1.9, '#d3262b'); }
  }
  // lamps, grille, plate, bumper
  for (const x of [0.38, END_W - 0.38]) { p.rect(x - 0.2, 1.98, x + 0.2, 2.2, '#f6f1d8'); p.rect(x - 0.2, 2.2, x + 0.2, 2.26, '#f2a900'); }
  p.rect(0.8, 1.98, END_W - 0.8, 2.26, '#17191c');
  for (let i = 0; i < 5; i++) p.rect(0.86, 2.0 + i * 0.05, END_W - 0.86, 2.025 + i * 0.05, '#3c4146');
  p.rect(0, 2.3, END_W, PANEL_H, '#e8e6df');
  p.rect(0.95, 2.31, END_W - 0.95, 2.47, '#f7f7f4');
  p.text(paint.plate, END_W / 2, 2.39, 0.12, '#1c1f23', { weight: 800, maxW: 0.5 });
}

export function drawBack(g: CanvasRenderingContext2D, w: number, h: number, paint: BusPaint) {
  const p = endPen(g, w, h);
  p.rect(0, 0, END_W, PANEL_H, paint.body);
  p.rect(0, 0, END_W, 0.32, paint.roof);
  p.rect(0.2, 0.5, END_W - 0.2, 1.3, '#10161c');
  p.rect(0.3, 0.55, END_W - 0.3, 0.7, 'rgba(255,255,255,0.12)');
  p.text(paint.name, END_W / 2, 1.62, 0.2, readable(paint.body), { weight: 800, italic: true, maxW: END_W - 0.5 });
  for (const x of [0.28, END_W - 0.28]) { p.rect(x - 0.18, 1.85, x + 0.18, 2.2, '#c81e1e'); p.rect(x - 0.18, 2.2, x + 0.18, 2.28, '#f2a900'); }
  p.rect(0.95, 2.0, END_W - 0.95, 2.3, '#f7f7f4');
  p.text(paint.plate, END_W / 2, 2.15, 0.14, '#1c1f23', { weight: 800, maxW: 0.55 });
  p.rect(0, 2.34, END_W, PANEL_H, '#e8e6df');
}

/** Sizes for a canvas: wide enough to read the lettering, no bigger than it needs. */
export function sideSize(lengthM: number, wide: number): { w: number; h: number } {
  return { w: wide, h: Math.round((wide * PANEL_H) / lengthM) };
}
