// The film on Screen 1 at Damodar Cinemas: our own little cartoon, drawn in code and looping every 30 seconds
// ("The Brick Canoe": a drua sails past an island as the day turns to sunset, a fish jumps, the end). No real film.

export const FILM_LOOP = 30;

/** Draw the film at time t (seconds) onto a canvas w × h. */
export function drawFilm(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const s = ((t % FILM_LOOP) + FILM_LOOP) % FILM_LOOP;
  const title = (lines: [string, number, string][]) => {
    c.fillStyle = '#050505'; c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [text, y, font] of lines) { c.fillStyle = '#fde68a'; c.font = font; c.fillText(text, w / 2, y * h); }
  };
  if (s < 4) {
    c.globalAlpha = Math.min(1, s / 0.8);
    title([['NOQU FILMS presents', 0.38, `600 ${h * 0.07}px system-ui, sans-serif`], ['The Brick Canoe', 0.58, `800 ${h * 0.14}px system-ui, sans-serif`]]);
    c.globalAlpha = 1;
    return;
  }
  if (s > 26) {
    title([['The End', 0.42, `800 ${h * 0.14}px system-ui, sans-serif`], ['Made in Raiwai · vinaka for watching!', 0.62, `500 ${h * 0.06}px system-ui, sans-serif`]]);
    return;
  }
  const k = (s - 4) / 22;                 // 0 → 1 through the story: midday to sunset
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  const sky = c.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, mix([56, 152, 236], [64, 40, 110]));
  sky.addColorStop(1, mix([170, 220, 250], [250, 150, 80]));
  c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.62);
  // the sun going down
  c.fillStyle = mix([255, 240, 160], [255, 120, 60]);
  c.beginPath(); c.arc(w * (0.7 + 0.1 * k), h * (0.12 + 0.42 * k), h * 0.07, 0, Math.PI * 2); c.fill();
  // clouds drifting
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 3; i++) {
    const cx = ((s * 12 + i * 170) % (w + 120)) - 60, cy = h * (0.1 + i * 0.07);
    for (const [dx, r] of [[0, 18], [20, 24], [44, 17]]) { c.beginPath(); c.arc(cx + dx * (w / 512), cy, r * (h / 256), 0, Math.PI * 2); c.fill(); }
  }
  // the sea, with waves
  c.fillStyle = mix([24, 120, 190], [40, 60, 120]); c.fillRect(0, h * 0.6, w, h * 0.4);
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2;
  for (let row = 0; row < 5; row++) {
    c.beginPath();
    const y0 = h * (0.66 + row * 0.07);
    for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x * 0.04 + s * 2 + row) * 3; if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
  }
  // the island and its palm
  c.fillStyle = '#e9d9aa'; c.beginPath(); c.ellipse(w * 0.2, h * 0.62, w * 0.14, h * 0.05, 0, Math.PI, 0); c.fill();
  c.strokeStyle = '#7c4a24'; c.lineWidth = w * 0.012; c.beginPath(); c.moveTo(w * 0.2, h * 0.6); c.quadraticCurveTo(w * 0.22, h * 0.45, w * 0.19, h * 0.33); c.stroke();
  c.fillStyle = '#2f7d32';
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.55 + Math.sin(s * 1.5) * 0.05; c.beginPath(); c.ellipse(w * 0.19 + Math.cos(a) * w * 0.05, h * 0.33 + Math.sin(a) * h * 0.04 + h * 0.03, w * 0.05, h * 0.018, a, 0, Math.PI * 2); c.fill(); }
  // the drua: two hulls, a deck, a sail, sailing left to right and bobbing
  const bx = -w * 0.15 + k * w * 1.3, by = h * 0.62 + Math.sin(s * 2.2) * 3;
  c.fillStyle = '#8b5a2b';
  for (const dy of [0, h * 0.035]) { c.beginPath(); c.ellipse(bx, by + dy, w * 0.07, h * 0.014, 0, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#a16207'; c.fillRect(bx - w * 0.05, by - h * 0.006, w * 0.1, h * 0.012);
  c.strokeStyle = '#5b3a1a'; c.lineWidth = 3; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by - h * 0.2); c.stroke();
  c.fillStyle = '#f5ecd7'; c.beginPath(); c.moveTo(bx + 3, by - h * 0.2); c.lineTo(bx + w * 0.07, by - h * 0.03); c.lineTo(bx + 3, by - h * 0.03); c.closePath(); c.fill();
  // a fish jumps, halfway through
  const j = s - 14;
  if (j > 0 && j < 1.6) {
    const fx = w * 0.62 + j * w * 0.08, fy = h * 0.66 - Math.sin((j / 1.6) * Math.PI) * h * 0.16;
    c.fillStyle = '#f97316'; c.beginPath(); c.ellipse(fx, fy, w * 0.025, h * 0.02, -0.6 + j * 0.8, 0, Math.PI * 2); c.fill();
  }
  // the old-projector flicker
  c.fillStyle = `rgba(0,0,0,${0.04 + 0.04 * Math.sin(s * 47)})`; c.fillRect(0, 0, w, h);
}
