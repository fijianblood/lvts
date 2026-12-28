// The radio: Fiji's real stations, live from their own streams (LIVE), then three stations of our own tunes,
// made up here from a scale, a few chords and a seeded melody (no recordings). Each tune loops every 8 bars.
// It plays wherever you are while the game is running: walking, driving or building (Josese, 28 Dec 2026).

export interface Station {
  id: string;
  name: string;
  bpm: number;
  /** MIDI note of the key's root (60 is middle C). */
  root: number;
  /** The scale, in semitones above the root. */
  scale: number[];
  /** One chord per bar, as the scale step it's built on (0 is the root chord), looping. */
  chords: number[];
  style: 'island' | 'beat' | 'chill';
  seed: number;
}

export const STATIONS: Station[] = [
  { id: 'island', name: 'Island Breeze FM', bpm: 96, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 4, 5, 3], style: 'island', seed: 11 },
  { id: 'beat', name: 'Raiwai Beat', bpm: 118, root: 57, scale: [0, 3, 5, 7, 10], chords: [0, 3, 2, 4], style: 'beat', seed: 29 },
  { id: 'chill', name: 'Sunset Chill', bpm: 74, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 2, 6], style: 'chill', seed: 47 },
];

/** A real Fiji station, played live from its own stream. Nothing is recorded or passed through our server. */
export interface LiveStation { id: string; name: string; url: string; about: string; by: string }

// Every stream was checked from lomavata.com.fj on 28 Dec 2026: https, and real sound came back.
const FBC = 'https://icecast1.sere.plus/', CFL = 'https://stream.rcs.revma.com/';
export const LIVE: LiveStation[] = [
  { id: 'rf1', name: 'Radio Fiji One', url: `${FBC}RFOne`, about: 'iTaukei', by: 'FBC' },
  { id: 'bula', name: 'Bula FM', url: `${FBC}Bula`, about: 'iTaukei', by: 'FBC' },
  { id: 'rf2', name: 'Radio Fiji Two', url: `${FBC}RFTwo`, about: 'Hindi', by: 'FBC' },
  { id: 'mirchi', name: 'Mirchi FM', url: `${FBC}MirchiFiji`, about: 'Hindi', by: 'FBC' },
  { id: 'gold', name: 'Gold FM', url: `${FBC}Gold`, about: 'English', by: 'FBC' },
  { id: '2day', name: '2Day FM', url: `${FBC}2Day`, about: 'English', by: 'FBC' },
  { id: 'fm96', name: 'FM96', url: `${CFL}q8txpfyyay3vv`, about: 'English', by: 'CFL' },
  { id: 'legend', name: 'Legend FM', url: `${CFL}7wnnz47a303vv`, about: 'English', by: 'CFL' },
  { id: 'viti', name: 'Viti FM', url: `${CFL}3c11kc9a303vv`, about: 'iTaukei', by: 'CFL' },
  { id: 'navtarang', name: 'Navtarang', url: `${CFL}5f56gd8a303vv`, about: 'Hindi', by: 'CFL' },
  { id: 'sargam', name: 'Radio Sargam', url: `${CFL}8a38ru8a303vv`, about: 'Hindi', by: 'CFL' },
  { id: 'life', name: 'Life FM', url: 'https://streams3.vision.org.au/fiji.aac', about: 'Christian', by: 'Life FM Fiji' },
  { id: 'worship', name: 'Life Worship', url: 'https://streams3.vision.org.au/worshipap.aac', about: 'Christian', by: 'Life FM Fiji' },
  { id: 'andaaz', name: 'Radio Andaaz', url: 'https://stream.zeno.fm/7681nkdb0rhvv', about: 'Online', by: 'Radio Andaaz' },
  { id: 'unifiji', name: 'The Vox Populi', url: 'https://s5.radio.co/s9ccc1e3bd/listen', about: 'UniFiji campus', by: 'UniFiji' },
];

/** Every station on the dial, in order: the live ones, then our own tunes. */
export const CHANNELS: (LiveStation | Station)[] = [...LIVE, ...STATIONS];
export const isLive = (c: LiveStation | Station): c is LiveStation => 'url' in c;

export type Voice = 'lead' | 'chord' | 'bass' | 'kick' | 'snare' | 'hat';
/** A note in a bar: when (in beats from the bar's start), how long (beats), which note (MIDI) and which instrument. */
export interface Note { beat: number; len: number; midi: number; voice: Voice }

/** A tiny repeatable random number maker. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** The note of scale step `step` (any whole number: past the scale's end wraps up an octave). */
export function stepMidi(st: Station, step: number): number {
  const n = st.scale.length, oct = Math.floor(step / n);
  return st.root + oct * 12 + st.scale[((step % n) + n) % n];
}

/** The chord for this bar, as three scale steps. A five-note scale builds its chords from every other step all the same. */
export const chordSteps = (st: Station, bar: number): number[] => { const c = st.chords[bar % st.chords.length]; return [c, c + 2, c + 4]; };

/** Everything that plays in one bar (4 beats). The same bar number always gives the same notes; the tune loops every 8 bars. */
export function barNotes(st: Station, bar: number): Note[] {
  const out: Note[] = [];
  const chord = chordSteps(st, bar), n = st.scale.length;
  const r = rng(st.seed * 131 + (bar % 8) * 7919);
  // melody: eighth notes, walking up and down the scale, landing on a chord note on the strong beats
  let step = n + chord[0] + (bar % 2 ? 2 : 0);
  const rest = st.style === 'chill' ? 0.45 : st.style === 'beat' ? 0.25 : 0.3;
  for (let i = 0; i < 8; i++) {
    if (i > 0 && r() < rest) continue;
    if (i % 4 === 0) {
      const tones = chord.map((c) => c + n);
      step = tones.reduce((best, t) => (Math.abs(t - step) < Math.abs(best - step) ? t : best), tones[0]);
    } else step += [-2, -1, -1, 1, 1, 2][Math.floor(r() * 6)];
    step = Math.max(n - 1, Math.min(n * 2 + 2, step));
    const len = st.style === 'chill' ? 1 : i === 7 || r() < 0.2 ? 1 : 0.5;
    out.push({ beat: i / 2, len: Math.min(len, 4 - i / 2), midi: stepMidi(st, step), voice: 'lead' });
  }
  // chords: the island off-beat strum, the beat's stabs, or a long chill pad
  const tri = chord.map((c) => stepMidi(st, c));
  const hits = st.style === 'island' ? [0.5, 1.5, 2.5, 3.5].map((b) => [b, 0.3]) : st.style === 'beat' ? [[0, 0.75], [2, 0.75]] : [[0, 4]];
  for (const [b, l] of hits) for (const m of tri) out.push({ beat: b, len: l, midi: m, voice: 'chord' });
  // bass: the chord's root, an octave down
  const low = stepMidi(st, chord[0]) - 12;
  const bass = st.style === 'beat' ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : st.style === 'island' ? [0, 1.5, 2, 3.5] : [0, 2];
  for (const b of bass) out.push({ beat: b, len: st.style === 'chill' ? 2 : 0.45, midi: low + (st.style === 'beat' && b % 1 ? 12 : 0), voice: 'bass' });
  // drums
  if (st.style === 'beat') {
    for (const b of [0, 1.5, 2]) out.push({ beat: b, len: 0.2, midi: 0, voice: 'kick' });
    for (const b of [1, 3]) out.push({ beat: b, len: 0.2, midi: 0, voice: 'snare' });
    for (let b = 0; b < 4; b += 0.5) out.push({ beat: b, len: 0.1, midi: 0, voice: 'hat' });
  } else if (st.style === 'island') {
    for (const b of [0, 2]) out.push({ beat: b, len: 0.2, midi: 0, voice: 'kick' });
    out.push({ beat: 2, len: 0.15, midi: 0, voice: 'snare' });
    for (let b = 0.5; b < 4; b += 1) out.push({ beat: b, len: 0.1, midi: 0, voice: 'hat' });
  } else {
    for (let b = 1; b < 4; b += 2) out.push({ beat: b, len: 0.1, midi: 0, voice: 'hat' });
  }
  return out;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const KEY = 'noqublox-radio-station';
/** The station left on last time on this device (index into CHANNELS; kept by its id), or -1 for off. */
export function savedStation(): number {
  try { const id = localStorage.getItem(KEY); return CHANNELS.findIndex((c) => c.id === id); } catch { return -1; }
}

/** How long a live station gets to start before we say it isn't answering. */
const LIVE_WAIT = 15000;

/** Plays a station while the game is running and the sound is on. */
export class CarRadio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hiss: AudioBuffer | null = null;
  private timer: number | null = null;
  private bar = 0;
  private barAt = 0;
  private muted = false;
  private running = false;
  /** The live station's player, and the one it's on. A new player each time, so a late answer from the last one can't count. */
  private live: HTMLAudioElement | null = null;
  private liveId = '';
  private wait: number | null = null;
  /** A live station began to play, or didn't answer. */
  onLive?: (st: LiveStation, ok: boolean) => void;
  /** The station on (index into CHANNELS), or -1 for off. */
  station = -1;

  constructor() { this.station = savedStation(); }

  /** Off, then each station in turn. Call from a tap or key press (browsers only start sound then). */
  next() { return this.tune(this.station + 1 >= CHANNELS.length ? -1 : this.station + 1); }
  /** Go straight to a station (index into CHANNELS), or -1 for off. Call from a tap or key press too. */
  tune(i: number): LiveStation | Station | null {
    this.station = i >= 0 && i < CHANNELS.length ? i : -1;
    try { localStorage.setItem(KEY, CHANNELS[this.station]?.id ?? ''); } catch { /* kept for this visit */ }
    this.stop();   // also lets you try a station that didn't answer again
    this.bar = 0;
    this.barAt = 0;
    this.update(true);
    return CHANNELS[this.station] ?? null;
  }
  setMuted(m: boolean) { this.muted = m; this.update(false); }
  setRunning(r: boolean) { this.running = r; this.update(r); }
  dispose() { this.stop(); void this.ctx?.close(); this.ctx = null; }

  private get playing() { return this.station >= 0 && !this.muted && this.running; }

  private update(gesture: boolean) {
    if (!this.playing) { this.stop(); return; }
    const st = CHANNELS[this.station];
    if (isLive(st)) { this.playLive(st); return; }
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try { this.ctx = new Ctor(); } catch { return; }
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.16;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;   // a little like a car speaker
      this.out.connect(lp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.25;
      this.hiss = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended' && gesture) void this.ctx.resume();
    if (this.timer === null) {
      this.out!.gain.setTargetAtTime(0.16, this.ctx.currentTime, 0.05);
      this.barAt = Math.max(this.barAt, this.ctx.currentTime + 0.08);
      this.timer = window.setInterval(() => this.pump(), 60);
      this.pump();
    }
  }

  private playLive(st: LiveStation) {
    if (this.live && this.liveId === st.id) return;
    this.stop();
    const a = new Audio();
    this.live = a;
    this.liveId = st.id;
    a.volume = 0.5;   // under the game's own sounds
    let told = false;
    const tell = (ok: boolean) => {
      if (this.live !== a || (told && ok)) return;
      told = true;
      if (this.wait !== null) { window.clearTimeout(this.wait); this.wait = null; }
      if (!ok) this.stopLive();
      this.onLive?.(st, ok);
    };
    a.onplaying = () => tell(true);
    a.onerror = a.onended = () => tell(false);
    this.wait = window.setTimeout(() => tell(false), LIVE_WAIT);
    a.src = st.url;
    a.play().catch(() => tell(false));
  }

  /** Hang up, so a paused or muted game uses no data. */
  private stopLive() {
    if (this.wait !== null) { window.clearTimeout(this.wait); this.wait = null; }
    const a = this.live;
    this.live = null;
    this.liveId = '';
    if (!a) return;
    a.onplaying = a.onerror = a.onended = null;
    a.pause();
    a.removeAttribute('src');
    a.load();
  }

  private stop() {
    this.stopLive();
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    if (this.ctx) this.barAt = this.ctx.currentTime + 0.25;   // what's queued fades out; the next bar starts fresh
  }

  /** Queue the bars that start in the next 0.4 s. */
  private pump() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const st = CHANNELS[this.station];
    if (isLive(st)) return;
    const spb = 60 / st.bpm;
    if (this.barAt < ctx.currentTime) this.barAt = ctx.currentTime + 0.05;
    while (this.barAt < ctx.currentTime + 0.4) {
      for (const n of barNotes(st, this.bar)) this.play(n, this.barAt + n.beat * spb, n.len * spb, st);
      this.barAt += 4 * spb;
      this.bar++;
    }
  }

  private play(n: Note, t: number, dur: number, st: Station) {
    const ctx = this.ctx!, out = this.out!;
    const env = (g: GainNode, peak: number, attack: number, end: number) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + end);
    };
    if (n.voice === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      env(g, 0.9, 0.005, 0.22);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
      return;
    }
    if (n.voice === 'snare' || n.voice === 'hat') {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.hiss;
      f.type = 'highpass';
      f.frequency.value = n.voice === 'hat' ? 7000 : 1500;
      env(g, n.voice === 'hat' ? 0.12 : 0.35, 0.003, n.voice === 'hat' ? 0.05 : 0.14);
      src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + 0.2);
      return;
    }
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(hz(n.midi), t);
    if (n.voice === 'bass') {
      o.type = st.style === 'beat' ? 'sawtooth' : 'triangle';
      env(g, st.style === 'beat' ? 0.18 : 0.4, 0.01, Math.max(0.15, dur * 0.95));
    } else if (n.voice === 'chord') {
      o.type = st.style === 'chill' ? 'sine' : 'triangle';
      env(g, st.style === 'chill' ? 0.07 : 0.09, st.style === 'chill' ? 0.4 : 0.008, st.style === 'island' ? 0.18 : dur * 0.95);
    } else {
      o.type = st.style === 'beat' ? 'square' : st.style === 'island' ? 'triangle' : 'sine';
      // island lead is a plucked, ukulele-like note; the others hold
      env(g, st.style === 'beat' ? 0.07 : 0.22, 0.01, st.style === 'island' ? Math.min(0.5, dur + 0.15) : dur * 0.95);
    }
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.6);
  }
}
