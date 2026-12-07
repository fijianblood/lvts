// How the Suva map looks: colours (the same as the Raiwai drone photos the rest of
// Noqublox is built from) and the small canvas textures: road markings, street
// signs, floating labels.
import * as THREE from 'three';
import { canvasTexture } from '../house/textures.ts';
import { POI_EMOJI, type PoiKind } from './format.ts';

/** Wall and roof colours from the Raiwai drone photos (the same as raiwaiPlan.ts PALETTE). */
export const WALLS = ['#f4f2ec', '#efe7d3', '#cfe3f3', '#5b8fd6', '#5fc6c9', '#f2df8a', '#8a7fd6', '#f0c9c9', '#e9e9e4', '#b9d7c8'];
export const ROOFS = ['#c3c8cb', '#b4babd', '#3f73bf', '#3c7f5d', '#9c3d30', '#d6d4ce', '#6e7a84', '#c3c8cb'];

/** The flat colours: the sea, the land, and each kind of area (format.ts AREA_KINDS). */
export const SEA = '#3f9bd6';
export const LAND = '#cfd9a8';
export const AREA_COLOR = ['#6fb7e8', '#a9c9a0', '#9ccc78', '#78a863', '#c8d68a', '#f0e3b5', '#8d9094', '#8fcf7c', '#d9d4c8', '#e6d9c4', '#b8cfa5'];
export const WATERWAY = '#6fb7e8';

/** A seeded random from a number, so a building looks the same every visit. */
export function hash(n: number): number {
  let s = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
  return s / 4294967296;
}

// ── road textures: u across the road, v along it (one repeat is 8 m) ───────
export type RoadStyle = 'main' | 'minor' | 'track' | 'path';
const roadCache = new Map<RoadStyle, THREE.CanvasTexture>();

export function roadTexture(style: RoadStyle): THREE.CanvasTexture {
  let t = roadCache.get(style);
  if (t) return t;
  t = canvasTexture(128, 128, (g, w, h) => {
    const base = style === 'main' ? '#474a50' : style === 'minor' ? '#575a60' : style === 'track' ? '#a68c64' : '#cbbb98';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    let s = 17;
    const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 500; i++) {
      const v = Math.floor(r() * 40) - 20;
      g.fillStyle = style === 'main' || style === 'minor' ? `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 300})` : `rgba(80,60,30,${Math.abs(v) / 200})`;
      g.fillRect(r() * w, r() * h, 2, 2);
    }
    if (style === 'main') {
      g.fillStyle = '#e9e9e2'; g.fillRect(5, 0, 3, h); g.fillRect(w - 8, 0, 3, h);   // the edges
      g.fillStyle = '#f3d54e'; g.fillRect(w / 2 - 2, 0, 4, h / 2);                   // a dashed centre line
    } else if (style === 'minor') {
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(6, 0, 2, h); g.fillRect(w - 8, 0, 2, h);
    }
  }, true);
  roadCache.set(style, t);
  return t;
}

// ── signs and labels ───────────────────────────────────────────────────────
const labelCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

function fit(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, weight = 700): number {
  let s = size;
  for (; s > 12; s -= 2) { g.font = `${weight} ${s}px system-ui, sans-serif`; if (g.measureText(text).width <= maxW) break; }
  return s;
}

/** A street-name sign: white on green, like the ones on Suva's roads. */
export function streetSign(name: string): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `sign|${name}`;
  let c = labelCache.get(key);
  if (c) return c;
  const W = 384, H = 72;
  const tex = canvasTexture(W, H, (g, w, h) => {
    g.fillStyle = '#0d6b3a'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 10); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.roundRect(7, 7, w - 14, h - 14, 7); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${fit(g, name, w - 40, 38)}px system-ui, sans-serif`;
    g.fillText(name, w / 2, h / 2 + 2);
  });
  c = { tex, aspect: W / H };
  labelCache.set(key, c);
  return c;
}

export interface LabelStyle { bg: string; fg: string; emoji?: string }
export const LABEL_STYLE: Record<'stay' | 'spot' | 'home' | 'poi', LabelStyle> = {
  stay: { bg: '#1d4ed8', fg: '#ffffff' },
  spot: { bg: '#db2777', fg: '#ffffff' },
  /** The way into the hand-built Raiwai. */
  home: { bg: '#0f6b2a', fg: '#ffffff' },
  poi: { bg: 'rgba(15,23,42,0.82)', fg: '#ffffff' },
};

/** A floating name tag: an emoji and the name, on a coloured pill. */
export function nameTag(text: string, emoji: string, style: LabelStyle, sub?: string): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `tag|${emoji}|${text}|${style.bg}|${sub ?? ''}`;
  let c = labelCache.get(key);
  if (c) return c;
  const W = 512, H = sub ? 112 : 84;
  const tex = canvasTexture(W, H, (g, w, h) => {
    g.fillStyle = style.bg; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, h / 2.2); g.fill();
    g.textBaseline = 'middle';
    g.font = `${sub ? 54 : 46}px system-ui, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#fff';
    g.fillText(emoji, 22, h / 2 + 3);
    g.fillStyle = style.fg; g.textAlign = 'left';
    const tw = w - 108 - 22;
    g.font = `700 ${fit(g, text, tw, sub ? 36 : 38)}px system-ui, sans-serif`;
    g.fillText(text, 92, sub ? h / 2 - 15 : h / 2 + 2);
    if (sub) { g.font = `500 ${fit(g, sub, tw, 26, 500)}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(sub, 92, h / 2 + 26); }
  });
  c = { tex, aspect: W / H };
  labelCache.set(key, c);
  return c;
}

export const emojiFor = (k: PoiKind) => POI_EMOJI[k];

export function disposeLabels() {
  for (const { tex } of labelCache.values()) tex.dispose();
  labelCache.clear();
  for (const t of roadCache.values()) t.dispose();
  roadCache.clear();
}
