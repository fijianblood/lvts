// The car radio: three stations of our own tunes, made up here from a scale, a few chords and a seeded
// melody (no recordings, no real songs). Each tune loops every 8 bars. It plays only while you're in a vehicle.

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
const KEY = 'noqublox-radio';
/** The station left on last time on this device (index into STATIONS), or -1 for off. */
export function savedStation(): number {
  try { const s = Number(localStorage.getItem(KEY) ?? -1); return Number.isInteger(s) && s >= -1 && s < STATIONS.length ? s : -1; } catch { return -1; }
}

/** Plays a station while you're in a vehicle, the game is running and the sound is on. */
export class CarRadio {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private hiss: AudioBuffer | null = null;
  private timer: number | null = null;
  private bar = 0;
  private barAt = 0;
  private inCar = false;
  private muted = false;
  private running = true;
  /** The station on (index into STATIONS), or -1 for off. */
  station = -1;

  constructor() { this.station = savedStation(); }

  /** Off, then each station in turn. Call from a tap or key press (browsers only start sound then). */
  next(): Station | null {
    this.station = this.station + 1 >= STATIONS.length ? -1 : this.station + 1;
    try { localStorage.setItem(KEY, String(this.station)); } catch { /* kept for this visit */ }
    this.bar = 0;
    this.barAt = 0;
    this.update(true);
    return this.station >= 0 ? STATIONS[this.station] : null;
  }
  setInCar(on: boolean) { if (on !== this.inCar) { this.inCar = on; this.update(on); } }
  setMuted(m: boolean) { this.muted = m; this.update(false); }
  setRunning(r: boolean) { this.running = r; this.update(false); }
  dispose() { this.stop(); void this.ctx?.close(); this.ctx = null; }

  private get playing() { return this.station >= 0 && this.inCar && !this.muted && this.running; }

  private update(gesture: boolean) {
    if (!this.playing) { this.stop(); return; }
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

  private stop() {
    if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; }
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    if (this.ctx) this.barAt = this.ctx.currentTime + 0.25;   // what's queued fades out; the next bar starts fresh
  }

  /** Queue the bars that start in the next 0.4 s. */
  private pump() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const st = STATIONS[this.station], spb = 60 / st.bpm;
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
