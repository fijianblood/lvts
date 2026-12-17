// Inside the Raiwai Jame Masjid's prayer hall, after the owner's photos (Dec 2026): a deep red carpet with cream patterned
// stripes marking the rows, white walls tiled white to waist height, ceiling fans and round lights, green boards and
// white boards of duʿās on the walls, a black board with the Shahada in gold, a carved wooden minbar with a green cloth, a
// wooden board of prayer clocks, a glass-fronted bookcase of Qurans, white folding chairs and wall air conditioners.
//
// The rows and the mihrab face the real Qibla (qibla.ts), so in the game they run across the hall at an angle: the
// hand-built Raiwai is turned from real north, and its walls don't face Makkah. The boards carry only their titles and
// lines standing for the words: the game doesn't write out Qur'anic text or duʿās, where a slip would matter.
import * as THREE from 'three';
import { paint as basePaint } from './models.ts';
import { canvasTexture } from './textures.ts';
import { MASJID, MASJID_HALL, MIHRAB, MINBAR, QURAN_SHELF, PRAYER_MATS } from './layout.ts';
import { QIBLA_YAW, MATS, rowLine } from './qibla.ts';

type G = THREE.Object3D;
const paint = (color: string) => basePaint(color, { finish: 'matte' });

const CARPET = '#9b1c2e', STRIPE = '#efe3c6', STRIPE_INK = '#8a5f3c', WOOD = '#6b4226', WOOD_DARK = '#4e2f1b', GREEN = '#1f6a45', WHITE = '#fbfbf8', TILE = '#eef1f0';

function box(g: G, w: number, h: number, d: number, color: string, x: number, y: number, z: number, yaw = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.005, w), Math.max(0.005, h), Math.max(0.005, d)), paint(color));
  m.position.set(x, y, z);
  m.rotation.y = yaw;
  g.add(m);
  return m;
}

/** A board on a wall: a canvas picture `w` by `h` metres, its face toward `face` (yaw of the way it looks out). */
function board(g: G, tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, face: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  m.position.set(x, y, z);
  m.rotation.y = face;
  g.add(m);
  return m;
}

// the boards' pictures, drawn once
let boards: Record<string, THREE.CanvasTexture> | undefined;
function boardTextures() {
  if (boards) return boards;
  // lines standing for words: rows of short bars
  const lines = (c: CanvasRenderingContext2D, x0: number, y0: number, w: number, rows: number, gap: number, ink: string, seed: number) => {
    c.fillStyle = ink;
    let s = seed;
    for (let r = 0; r < rows; r++) {
      let x = x0;
      while (x < x0 + w - 20) {
        s = (s * 9301 + 49297) % 233280;
        const len = 14 + (s / 233280) * 46;
        c.fillRect(x, y0 + r * gap, Math.min(len, x0 + w - x), gap * 0.42);
        x += len + 9;
      }
    }
  };
  const title = (c: CanvasRenderingContext2D, text: string, w: number, y: number, ink: string, size = 30) => {
    c.fillStyle = ink; c.font = `800 ${size}px "Space Grotesk", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, y, w - 24);
  };
  boards = {
    // green, white words: the duʿā boards
    green: canvasTexture(512, 256, (c, w, h) => {
      c.fillStyle = '#1d6b46'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#f3f1e7'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12);
      lines(c, 34, 34, w - 68, 8, 25, '#f3f1e7', 7);
    }),
    // the Shahada in gold on black (the words as they're written in English letters on the real board)
    shahada: canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#121212'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c9a646'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#d8b65a'; c.font = 'italic 700 58px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('Lā ilāha illa-llāh', w / 2, h * 0.36, w - 60);
      c.fillText('Muḥammadur Rasūlu-llāh', w / 2, h * 0.68, w - 60);
    }),
    // Ayatul Kursi, white with black lines
    kursi: canvasTexture(256, 384, (c, w, h) => {
      c.fillStyle = '#f7f7f4'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#1f2937'; c.lineWidth = 3; c.strokeRect(3, 3, w - 6, h - 6);
      title(c, 'AYATUL KURSI', w, 30, '#111827', 26);
      lines(c, 22, 62, w - 44, 15, 20, '#374151', 3);
    }),
    // the prayer times, a whiteboard with a table: the five prayers across (the times themselves change through the year)
    times: canvasTexture(512, 320, (c, w, h) => {
      c.fillStyle = '#fbfbfb'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#475569'; c.lineWidth = 3; c.strokeRect(3, 3, w - 6, h - 6);
      const cols = ['', 'Fajr', 'Zohar', 'Asar', 'Magrib', 'Isha'], cw = (w - 20) / cols.length;
      c.font = '700 24px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#0f172a';
      cols.forEach((t, i) => c.fillText(t, 10 + cw * (i + 0.5), 34, cw - 4));
      c.lineWidth = 2;
      for (let r = 0; r <= 4; r++) { c.beginPath(); c.moveTo(10, 56 + r * 56); c.lineTo(w - 10, 56 + r * 56); c.stroke(); }
      for (let i = 1; i < cols.length; i++) { c.beginPath(); c.moveTo(10 + cw * i, 12); c.lineTo(10 + cw * i, h - 40); c.stroke(); }
      c.fillStyle = '#64748b';
      for (let r = 0; r < 4; r++) for (let i = 1; i < cols.length; i++) c.fillRect(10 + cw * (i + 0.25), 76 + r * 56, cw * 0.5, 14);
    }),
    // the Arabic letters' chart: rows of black letter shapes on white
    alphabet: canvasTexture(256, 320, (c, w, h) => {
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#111'; c.font = '700 18px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('ARABIC ALPHABETS', w / 2, 26);
      for (let r = 0; r < 7; r++) for (let i = 0; i < 4; i++) {
        const x = 40 + i * 58, y = 62 + r * 36;
        c.beginPath(); c.arc(x, y, 9, 0.2, Math.PI * 1.3); c.lineWidth = 5; c.strokeStyle = '#111'; c.stroke();
        if ((r + i) % 3 === 0) c.fillRect(x - 2, y - 22, 5, 5);
      }
    }),
    // the prayer clocks: six white faces on dark wood, a red count above
    clocks: canvasTexture(256, 384, (c, w, h) => {
      c.fillStyle = '#5a361f'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1a1a1a'; c.fillRect(40, 16, w - 80, 40);
      c.fillStyle = '#ff3b30'; c.font = '700 30px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('12:07', w / 2, 37);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) {
        const x = 78 + i * 100, y = 120 + r * 92;
        c.fillStyle = '#f8f8f5'; c.beginPath(); c.arc(x, y, 36, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#222'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16 * Math.sin(r + i * 2), y - 16 * Math.cos(r + i * 2)); c.stroke();
        c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 26); c.stroke();
      }
    }),
  };
  return boards;
}

/** A ceiling fan hanging from a ceiling at `top`. */
function fan(g: G, x: number, top: number, z: number, turn: number) {
  box(g, 0.04, 0.32, 0.04, WHITE, x, top - 0.16, z);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 14), paint('#f4f4f1'));
  hub.position.set(x, top - 0.38, z);
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = turn + (i * Math.PI * 2) / 3;
    box(g, 0.62, 0.015, 0.11, '#f1f1ee', x + Math.cos(a) * 0.4, top - 0.4, z - Math.sin(a) * 0.4, a);
  }
}

/** A white folding chair, its seat facing `yaw`. */
function chair(g: G, x: number, y: number, z: number, yaw: number) {
  const c = new THREE.Group();
  c.position.set(x, y, z);
  c.rotation.y = yaw;
  box(c, 0.42, 0.04, 0.4, '#f2f2f0', 0, 0.45, 0);
  box(c, 0.42, 0.32, 0.03, '#f2f2f0', 0, 0.78, 0.2);
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.17, 0.19]) box(c, 0.025, sz > 0 ? 0.95 : 0.47, 0.025, '#c9cdd1', sx, sz > 0 ? 0.47 : 0.235, sz);
  g.add(c);
}

/**
 * Fill the masjid's prayer hall. `g` is the masjid's group (its middle at MASJID, front toward -z, not turned), `b0` the
 * hall's floor and `hall` its height.
 */
export function masjidHall(g: G, b0: number, hall: number) {
  const X = (x: number) => x - MASJID.x, Z = (z: number) => z - MASJID.z;
  const h = { x0: X(MASJID_HALL.x0), x1: X(MASJID_HALL.x1), z0: Z(MASJID_HALL.z0), z1: Z(MASJID_HALL.z1) };
  const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, w = h.x1 - h.x0, d = h.z1 - h.z0;
  const top = b0 + hall - 0.06;

  // the carpet, and its stripes square to the Qibla: one at the front of each row, all the way back. The hall is lit (its
  // lights are on, the walls are white), so the carpet and the walls glow a little rather than sit in the storey's shadow
  box(g, w, 0.03, d, CARPET, cx, b0 + 0.015, cz).material = new THREE.MeshStandardMaterial({ color: CARPET, emissive: '#3a0710', roughness: 0.95 });
  const { l, between, imamGap, frontRow } = MATS;
  for (let k = 0; k < 12; k++) {
    const line = rowLine(MASJID_HALL, MIHRAB, imamGap + l + frontRow + k * (l + between));
    if (!line) break;
    const [a, b] = line, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mx = X((a[0] + b[0]) / 2), mz = Z((a[1] + b[1]) / 2);
    box(g, len, 0.034, 0.24, STRIPE, mx, b0 + 0.031, mz, QIBLA_YAW);
    for (const off of [-0.07, 0.07]) {
      const m = box(g, len, 0.036, 0.025, STRIPE_INK, mx, b0 + 0.033, mz, QIBLA_YAW);
      m.position.x += Math.sin(QIBLA_YAW) * off; m.position.z += Math.cos(QIBLA_YAW) * off;
    }
  }
  // the imam's dark green prayer rug in front
  const imam = PRAYER_MATS.find((m) => m.row === -1);
  if (imam) box(g, 0.68, 0.04, 1.15, '#174a3a', X(imam.cx), b0 + 0.035, Z(imam.cz), QIBLA_YAW);

  // white tiles to waist height round the walls, with a trim along their top, and white paint above
  const T = 1.15, t = 0.012;
  const tile = new THREE.MeshStandardMaterial({ color: TILE, emissive: '#4d5150', roughness: 0.35 });
  const wall = new THREE.MeshStandardMaterial({ color: WHITE, emissive: '#55554f', roughness: 0.9 });
  for (const [x, z, sw, sd] of [[cx, h.z0 + t, w, t * 2], [cx, h.z1 - t, w, t * 2], [h.x0 + t, cz, t * 2, d], [h.x1 - t, cz, t * 2, d]] as const) {
    box(g, sw, T, sd, TILE, x, b0 + T / 2, z).material = tile;
    box(g, sw === w ? w : sw + 0.01, 0.03, sd === d ? d : sd + 0.01, '#d6d9d8', x, b0 + T, z);
    box(g, sw, hall - 0.06 - T, sd, WHITE, x, b0 + T + (hall - 0.06 - T) / 2, z).material = wall;
  }

  // the mihrab: the corner behind its panel built in, white; a wooden-framed niche, dark green inside
  const ring = MIHRAB.fill.map(([x, z]) => new THREE.Vector2(X(x), -Z(z)));
  const fill = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(ring), { depth: hall - 0.06, bevelEnabled: false }), paint(WHITE));
  fill.geometry.rotateX(-Math.PI / 2);
  fill.position.y = b0;
  g.add(fill);
  const m = new THREE.Group();
  m.position.set(X(MIHRAB.mid[0]), b0, Z(MIHRAB.mid[1]));
  m.rotation.y = QIBLA_YAW;      // its -z toward the Qibla, its face (+z) into the hall
  g.add(m);
  const arch = (wd: number, ht: number) => {
    const s = new THREE.Shape();
    s.moveTo(-wd / 2, 0); s.lineTo(wd / 2, 0); s.lineTo(wd / 2, ht - wd / 2);
    s.absarc(0, ht - wd / 2, wd / 2, 0, Math.PI, false); s.lineTo(-wd / 2, 0);
    return s;
  };
  const frame = new THREE.Mesh(new THREE.ShapeGeometry(arch(1.02, 2.25)), paint(WOOD));
  frame.position.z = 0.012; m.add(frame);
  const niche = new THREE.Mesh(new THREE.ShapeGeometry(arch(0.82, 2.1)), paint('#1b4d3a'));
  niche.position.z = 0.02; m.add(niche);
  box(m, 1.2, 0.08, 0.1, WOOD_DARK, 0, 2.38, 0.05);

  // the minbar: carved dark wood, three steps up toward the Qibla to a seat with a high back, a green cloth on it
  const mb = new THREE.Group();
  mb.position.set(X(MINBAR.c[0]), b0, Z(MINBAR.c[1]));
  mb.rotation.y = MINBAR.yaw;
  g.add(mb);
  const ml = MINBAR.l, mw = MINBAR.w;
  for (let i = 0; i < 3; i++) box(mb, mw, 0.2 * (i + 1), ml / 4, WOOD, 0, 0.1 * (i + 1), ml / 2 - (i + 0.5) * (ml / 4));
  box(mb, mw, 0.7, ml / 4, WOOD, 0, 0.35, -ml / 2 + ml / 8);
  box(mb, mw - 0.06, 0.05, ml / 4 - 0.04, GREEN, 0, 0.72, -ml / 2 + ml / 8);
  box(mb, mw, 1.2, 0.08, WOOD_DARK, 0, 1.3, -ml / 2 + 0.04);                 // the high back
  for (const sx of [-1, 1]) {
    box(mb, 0.06, 1.0, ml, WOOD_DARK, sx * (mw / 2 - 0.03), 0.9, 0);          // the rails up the sides
    box(mb, 0.09, 0.14, 0.09, '#c9a646', sx * (mw / 2 - 0.03), 1.95, -ml / 2 + 0.04);
  }

  // the boards on the walls: the prayer clocks and Ayatul Kursi on the back wall, the Shahada high, the duʿā boards;
  // the prayer times and the Arabic alphabet on the east wall; a duʿā board over the door
  const tx = boardTextures(), back = h.z1 - 0.015, east = h.x1 - 0.015, front = h.z0 + 0.015;
  box(g, 0.66, 1.02, 0.06, WOOD_DARK, 0.65, b0 + 1.75, back - 0.02);
  board(g, tx.clocks, 0.58, 0.9, 0.65, b0 + 1.75, back - 0.055, Math.PI);
  board(g, tx.kursi, 0.62, 0.93, 1.9, b0 + 1.6, back, Math.PI);
  board(g, tx.shahada, 1.6, 0.4, 3.4, b0 + 2.42, back, Math.PI);
  board(g, tx.green, 1.1, 0.55, 5.1, b0 + 2.25, back, Math.PI);
  board(g, tx.times, 0.9, 0.56, east, b0 + 1.45, 3.0, -Math.PI / 2);
  board(g, tx.alphabet, 0.6, 0.75, east, b0 + 1.6, 0.6, -Math.PI / 2);
  board(g, tx.green, 1.1, 0.5, -0.9, b0 + 2.55, front, 0);
  board(g, tx.kursi, 0.5, 0.75, h.x0 + 0.015, b0 + 1.65, 1.6, Math.PI / 2);
  // the brown slatted panels on the walls
  for (const [x, z, face] of [[h.x0 + 0.03, -0.6, 'x'], [h.x1 - 0.03, 1.8, 'x'], [2.6, h.z1 - 0.03, 'z']] as const) {
    if (face === 'x') box(g, 0.05, hall - 0.06, 0.34, '#7a4528', x, b0 + (hall - 0.06) / 2, z);
    else box(g, 0.34, hall - 0.06, 0.05, '#7a4528', x, b0 + (hall - 0.06) / 2, z);
  }

  // ceiling fans and round lights, the air conditioners high on the walls
  for (const [fx, fz] of [[1.2, -0.6], [4.0, -0.6], [1.2, 3.4], [4.0, 3.4]] as const) fan(g, fx, top, fz, fx * 0.7 + fz);
  // the white ceiling, lit (the hall's lights are on: it isn't left in the dark under the storey above), and the round lights
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02), new THREE.MeshStandardMaterial({ color: '#f4f3ee', emissive: '#8f8d86', roughness: 0.9 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, top - 0.004, cz);
  g.add(ceiling);
  const glow = new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff3d1', emissiveIntensity: 0.9 });
  for (const [lx, lz] of [[2.6, 1.4], [0.2, 1.0], [5.2, 1.0]] as const) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18), glow);
    lamp.position.set(lx, top - 0.03, lz); g.add(lamp);
  }
  box(g, 0.85, 0.28, 0.22, '#f4f5f4', east - 0.1, b0 + 2.5, -1.2);
  box(g, 0.85, 0.28, 0.22, '#f4f5f4', 1.9, b0 + 2.5, back - 0.1);

  // the Qurans' bookcase by the door: dark wood, glass doors, books on its shelves
  const q = { x0: X(QURAN_SHELF.x0), x1: X(QURAN_SHELF.x1), z0: Z(QURAN_SHELF.z0), z1: Z(QURAN_SHELF.z1) };
  const qw = q.x1 - q.x0, qd = q.z1 - q.z0, qx = (q.x0 + q.x1) / 2, qz = (q.z0 + q.z1) / 2;
  box(g, qw, 1.85, qd, WOOD, qx, b0 + 0.925, qz);
  box(g, qw + 0.06, 0.12, qd + 0.04, WOOD_DARK, qx, b0 + 1.9, qz);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) box(g, 0.1, 0.26, 0.2, ['#1f5f46', '#7f1d1d', '#1e3a5f', '#6b4226'][(i + r) % 4], q.x0 + 0.12 + i * 0.125, b0 + 0.55 + r * 0.45, q.z1 + 0.004);
  box(g, qw - 0.08, 1.4, 0.01, '#9fc7d1', qx, b0 + 1.02, q.z1 + 0.12).material = new THREE.MeshStandardMaterial({ color: '#cfe8ee', transparent: true, opacity: 0.25, roughness: 0.1 });

  // white folding chairs along the east wall, for anyone who prays sitting
  chair(g, h.x1 - 0.35, b0, -1.25, Math.PI / 2);
  chair(g, h.x1 - 0.35, b0, -0.55, Math.PI / 2);
}
