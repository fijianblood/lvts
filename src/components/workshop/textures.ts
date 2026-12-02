// Pictures drawn in code for the 3D Workshop: the screens, the sign, the
// window view, the floor. Nothing to download, so the scene stays small.
import * as THREE from 'three';

const SYNE = "'Syne', 'Space Grotesk', system-ui, sans-serif";
const BODY = "'Space Grotesk', system-ui, sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, monospace";

function draw(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('No 2D canvas');
  paint(c);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  // Safari before 16 has no roundRect: square corners there.
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

/** Text with extra space between the letters (canvas letterSpacing is not everywhere yet). */
function spaced(c: CanvasRenderingContext2D, text: string, cx: number, y: number, gap: number) {
  const widths = [...text].map((ch) => c.measureText(ch).width);
  let x = cx - (widths.reduce((a, b) => a + b, 0) + gap * (text.length - 1)) / 2;
  c.textAlign = 'left';
  [...text].forEach((ch, i) => { c.fillText(ch, x, y); x += widths[i] + gap; });
}

/** Makes sure the site's fonts are ready before text is drawn into the scene (gives up after 1.5 s). */
export async function fontsReady(): Promise<void> {
  if (!document.fonts?.load) return;
  const wanted = Promise.all([
    document.fonts.load(`800 64px ${SYNE}`),
    document.fonts.load(`700 32px ${BODY}`),
    document.fonts.load(`500 22px ${MONO}`),
  ]).then(() => undefined, () => undefined);
  await Promise.race([wanted, new Promise<void>((r) => setTimeout(r, 1500))]);
}

export const floorTexture = () => draw(512, 512, (c) => {
  const tones = ['#c99563', '#c28d5a', '#cf9c6a', '#c69160'];
  for (let i = 0; i < 8; i++) {
    c.fillStyle = tones[i % tones.length];
    c.fillRect(0, i * 64, 512, 64);
    c.fillStyle = 'rgba(90,52,25,0.55)';
    c.fillRect(0, i * 64, 512, 3);
    // Board ends, staggered row by row.
    const off = (i * 197) % 512;
    c.fillRect(off, i * 64, 3, 64);
    c.fillRect((off + 256) % 512, i * 64, 3, 64);
    c.fillStyle = 'rgba(120,70,35,0.12)';
    for (let k = 0; k < 6; k++) c.fillRect((off + k * 83) % 512, i * 64 + 18 + (k % 3) * 12, 60, 2);
  }
}, [2, 2]);

export const pegboardTexture = () => draw(256, 128, (c) => {
  c.fillStyle = '#d0a77c';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = 'rgba(70,40,20,0.55)';
  for (let y = 8; y < 128; y += 16) for (let x = 8; x < 256; x += 16) { c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill(); }
}, [3, 2]);

export const signTexture = () => draw(1024, 256, (c) => {
  const g = c.createLinearGradient(0, 0, 1024, 256);
  g.addColorStop(0, '#0f1d4a');
  g.addColorStop(1, '#1e3a8a');
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 256);
  c.strokeStyle = '#67e8f9';
  c.lineWidth = 6;
  roundRect(c, 14, 14, 996, 228, 26);
  c.stroke();
  c.fillStyle = '#ffffff';
  c.font = `800 128px ${SYNE}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText('LvTS', 512, 140);
  c.fillStyle = '#67e8f9';
  c.font = `700 40px ${BODY}`;
  spaced(c, 'LOMAVATA TECH SERVICES', 512, 210, 6);
});

export const windowTexture = () => draw(512, 384, (c) => {
  const sky = c.createLinearGradient(0, 0, 0, 260);
  sky.addColorStop(0, '#f78a6b');
  sky.addColorStop(0.55, '#ffc48a');
  sky.addColorStop(1, '#ffe2a8');
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 384);
  // The sun going down over the harbour.
  const sun = c.createRadialGradient(300, 250, 10, 300, 250, 150);
  sun.addColorStop(0, 'rgba(255,248,220,1)');
  sun.addColorStop(0.25, 'rgba(255,236,180,0.9)');
  sun.addColorStop(1, 'rgba(255,200,140,0)');
  c.fillStyle = sun;
  c.fillRect(0, 0, 512, 384);
  c.fillStyle = '#fff4d6';
  c.beginPath(); c.arc(300, 252, 34, 0, Math.PI * 2); c.fill();
  // Islands far away.
  c.fillStyle = '#8d6a8f';
  c.beginPath(); c.moveTo(0, 262); c.quadraticCurveTo(80, 222, 170, 258); c.quadraticCurveTo(220, 240, 260, 262); c.fill();
  // The sea.
  const sea = c.createLinearGradient(0, 262, 0, 384);
  sea.addColorStop(0, '#4f78b0');
  sea.addColorStop(1, '#27497a');
  c.fillStyle = sea;
  c.fillRect(0, 262, 512, 122);
  c.fillStyle = 'rgba(255,230,170,0.7)';
  for (let i = 0; i < 9; i++) c.fillRect(262 + ((i * 37) % 80) - 40, 270 + i * 11, 40 + (i % 3) * 18, 3);
  // A palm in front.
  c.strokeStyle = '#3b2c45';
  c.fillStyle = '#3b2c45';
  c.lineWidth = 10;
  c.beginPath(); c.moveTo(440, 384); c.quadraticCurveTo(452, 250, 412, 150); c.stroke();
  for (const [dx, dy] of [[-90, 20], [-60, -40], [10, -60], [70, -20], [80, 40], [-30, 50]]) {
    c.beginPath();
    c.moveTo(412, 150);
    c.quadraticCurveTo(412 + dx * 0.5, 150 + dy - 30, 412 + dx, 150 + dy);
    c.quadraticCurveTo(412 + dx * 0.5, 150 + dy * 0.6, 412, 156);
    c.fill();
  }
});

export const laptopTexture = () => draw(512, 320, (c) => {
  c.fillStyle = '#0b1020';
  c.fillRect(0, 0, 512, 320);
  c.fillStyle = '#1e293b';
  c.fillRect(0, 0, 512, 34);
  for (const [i, col] of ['#f87171', '#fbbf24', '#34d399'].entries()) { c.fillStyle = col; c.beginPath(); c.arc(20 + i * 22, 17, 6, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#94a3b8';
  c.font = `500 18px ${MONO}`;
  c.textAlign = 'left';
  c.fillText('LvTS repair bench', 96, 23);
  const lines: [string, string][] = [
    ['#67e8f9', 'C:\\> sfc /scannow'],
    ['#cbd5e1', 'Verification 100% complete.'],
    ['#67e8f9', 'C:\\> DISM /Online /Cleanup-Image'],
    ['#67e8f9', '      /RestoreHealth'],
    ['#4ade80', 'The operation completed'],
    ['#4ade80', 'successfully.'],
    ['#fbbf24', 'C:\\> chkdsk C: /scan'],
    ['#cbd5e1', 'No problems found.  _'],
  ];
  c.font = `500 21px ${MONO}`;
  lines.forEach(([col, text], i) => { c.fillStyle = col; c.fillText(text, 18, 70 + i * 31); });
});

export const lomaTexture = () => draw(320, 440, (c) => {
  c.fillStyle = '#f0fdfa';
  c.fillRect(0, 0, 320, 440);
  c.fillStyle = '#0f766e';
  c.fillRect(0, 0, 320, 70);
  c.fillStyle = '#ffffff';
  c.font = `800 34px ${SYNE}`;
  c.textAlign = 'left';
  c.fillText('Loma', 70, 47);
  c.fillStyle = '#5eead4';
  c.beginPath(); c.arc(38, 36, 17, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0f766e';
  c.beginPath(); c.arc(38, 36, 7, 0, Math.PI * 2); c.fill();
  c.font = `600 21px ${BODY}`;
  const bubble = (x: number, y: number, w: number, h: number, bg: string, fg: string, lines: string[]) => {
    c.fillStyle = bg;
    roundRect(c, x, y, w, h, 18);
    c.fill();
    c.fillStyle = fg;
    lines.forEach((t, i) => c.fillText(t, x + 16, y + 32 + i * 26));
  };
  bubble(120, 96, 184, 66, '#2563eb', '#ffffff', ['My laptop is', 'very slow']);
  bubble(16, 182, 250, 92, '#ffffff', '#0f172a', ['Bula! Let\'s check', 'the startup apps', 'first...']);
  bubble(150, 294, 154, 40, '#2563eb', '#ffffff', ['Vinaka!']);
  c.fillStyle = '#ffffff';
  roundRect(c, 16, 352, 86, 40, 18);
  c.fill();
  c.fillStyle = '#94a3b8';
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(40 + i * 19, 372, 6, 0, Math.PI * 2); c.fill(); }
});

export const websiteTexture = () => draw(640, 384, (c) => {
  c.fillStyle = '#f1f5f9';
  c.fillRect(0, 0, 640, 384);
  c.fillStyle = '#e2e8f0';
  c.fillRect(0, 0, 640, 34);
  for (const [i, col] of ['#f87171', '#fbbf24', '#34d399'].entries()) { c.fillStyle = col; c.beginPath(); c.arc(20 + i * 22, 17, 6, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#ffffff';
  roundRect(c, 96, 8, 300, 18, 9);
  c.fill();
  c.fillStyle = '#0f172a';
  c.fillRect(0, 34, 640, 46);
  c.fillStyle = '#ffffff';
  c.font = `800 24px ${SYNE}`;
  c.textAlign = 'left';
  c.fillText('Your Business', 22, 66);
  c.fillStyle = '#94a3b8';
  c.font = `600 16px ${BODY}`;
  ['Home', 'Menu', 'Book', 'Contact'].forEach((t, i) => c.fillText(t, 330 + i * 76, 63));
  const hero = c.createLinearGradient(0, 80, 640, 250);
  hero.addColorStop(0, '#0e7490');
  hero.addColorStop(1, '#7c3aed');
  c.fillStyle = hero;
  c.fillRect(0, 80, 640, 170);
  c.fillStyle = '#ffffff';
  c.font = `800 42px ${SYNE}`;
  c.fillText('Bula, welcome!', 34, 150);
  c.font = `600 19px ${BODY}`;
  c.fillText('Fresh food and friendly service in Suva', 36, 184);
  c.fillStyle = '#f59e0b';
  roundRect(c, 36, 202, 140, 34, 17);
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = `700 17px ${BODY}`;
  c.fillText('Book now', 66, 225);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = '#ffffff';
    roundRect(c, 24 + i * 204, 266, 184, 102, 12);
    c.fill();
    c.fillStyle = ['#bae6fd', '#fde68a', '#ddd6fe'][i];
    roundRect(c, 36 + i * 204, 278, 160, 44, 8);
    c.fill();
    c.fillStyle = '#cbd5e1';
    c.fillRect(36 + i * 204, 334, 130, 8);
    c.fillRect(36 + i * 204, 350, 96, 8);
  }
});

export const letterTexture = (letter: string, bg: string) => draw(128, 128, (c) => {
  c.fillStyle = bg;
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 6;
  roundRect(c, 10, 10, 108, 108, 14);
  c.stroke();
  c.fillStyle = '#ffffff';
  c.font = `800 78px ${SYNE}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(letter, 64, 70);
});

export const doorLogoTexture = () => draw(256, 96, (c) => {
  c.fillStyle = '#ffffff';
  c.font = `800 62px ${SYNE}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('LvTS', 128, 44);
  c.fillStyle = '#67e8f9';
  c.fillRect(70, 80, 116, 6);
});

export const signpostTexture = () => draw(256, 128, (c) => {
  c.fillStyle = '#7a4a2a';
  c.fillRect(0, 0, 256, 128);
  c.strokeStyle = '#f5e6cf';
  c.lineWidth = 5;
  roundRect(c, 8, 8, 240, 112, 12);
  c.stroke();
  c.fillStyle = '#fff7ea';
  c.font = `800 46px ${SYNE}`;
  c.textAlign = 'center';
  c.fillText('RAIWAI', 128, 64);
  c.font = `700 22px ${BODY}`;
  spaced(c, 'SUVA · FIJI', 128, 100, 3);
});

export const plateTexture = () => draw(256, 76, (c) => {
  c.fillStyle = '#f8fafc';
  c.fillRect(0, 0, 256, 76);
  c.strokeStyle = '#0f172a';
  c.lineWidth = 5;
  roundRect(c, 4, 4, 248, 68, 8);
  c.stroke();
  c.fillStyle = '#0f172a';
  c.font = `800 44px ${SYNE}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('LvTS', 128, 40);
});
