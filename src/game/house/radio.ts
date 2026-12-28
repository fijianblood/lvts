// The radio: Fiji's real stations, live from their own streams. Nothing of ours to play or load (our own three tunes
// came out on the owner's word, 29 Dec 2026). It plays wherever you are while the game is running: walking, driving or
// building (Josese, 28 Dec 2026).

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

const KEY = 'noqublox-radio-station';
/** The station left on last time on this device (index into LIVE; kept by its id), or -1 for off. */
export function savedStation(): number {
  try { const id = localStorage.getItem(KEY); return LIVE.findIndex((c) => c.id === id); } catch { return -1; }
}

/** How long a live station gets to start before we say it isn't answering. */
const LIVE_WAIT = 15000;

/** Plays a station while the game is running and the sound is on. */
export class CarRadio {
  private muted = false;
  private running = false;
  /** The station's player, and the one it's on. A new player each time, so a late answer from the last one can't count. */
  private live: HTMLAudioElement | null = null;
  private liveId = '';
  private wait: number | null = null;
  /** A station began to play, or didn't answer. */
  onLive?: (st: LiveStation, ok: boolean) => void;
  /** The station on (index into LIVE), or -1 for off. */
  station = -1;

  constructor() { this.station = savedStation(); }

  /** Off, then each station in turn. Call from a tap or key press (browsers only start sound then). */
  next() { return this.tune(this.station + 1 >= LIVE.length ? -1 : this.station + 1); }
  /** Go straight to a station (index into LIVE), or -1 for off. Call from a tap or key press too. */
  tune(i: number): LiveStation | null {
    this.station = i >= 0 && i < LIVE.length ? i : -1;
    try { localStorage.setItem(KEY, LIVE[this.station]?.id ?? ''); } catch { /* kept for this visit */ }
    this.stopLive();   // also lets you try a station that didn't answer again
    this.update();
    return LIVE[this.station] ?? null;
  }
  setMuted(m: boolean) { this.muted = m; this.update(); }
  setRunning(r: boolean) { this.running = r; this.update(); }
  dispose() { this.stopLive(); }

  private update() {
    if (this.station >= 0 && !this.muted && this.running) this.playLive(LIVE[this.station]);
    else this.stopLive();
  }

  private playLive(st: LiveStation) {
    if (this.live && this.liveId === st.id) return;
    this.stopLive();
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
}
