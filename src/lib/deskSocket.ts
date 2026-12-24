// The live connection to Loma's desk (workers/loma/src/desk.ts), for a visitor who asked for a
// person and for LvTS at /loma-desk/. It reconnects by itself, and notices a dead connection
// (a phone that slept, lost Wi-Fi) by pinging.
import type { ChatRow, Entry, Status } from '../../workers/loma/src/desk.ts';
import { WORKER_URL } from './lomaApi';

export type { ChatRow, Entry, Status };
export interface ServerMsg {
  t: string; id?: string; key?: string; cid?: string; seq?: number; status?: Status; agent?: string; staffOnline?: boolean;
  entry?: Entry; entries?: Entry[]; message?: string; chats?: ChatRow[]; chat?: ChatRow; vapid?: string; on?: boolean;
}

const PING_MS = 25_000;
const PONG_MS = 8_000;

export class DeskSocket {
  private ws: WebSocket | null = null;
  private tries = 0;
  private closed = false;
  private timers: number[] = [];
  private pong = 0;
  private onOpen: () => void;
  private onMessage: (m: ServerMsg) => void;
  private onState: (up: boolean) => void;

  constructor(onOpen: () => void, onMessage: (m: ServerMsg) => void, onState: (up: boolean) => void) {
    this.onOpen = onOpen; this.onMessage = onMessage; this.onState = onState;
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  }

  get up() { return this.ws?.readyState === WebSocket.OPEN; }

  /** Sends now; false when there is no connection (the caller sends again after onOpen). */
  send(m: unknown): boolean {
    if (!this.up) return false;
    this.ws!.send(JSON.stringify(m));
    return true;
  }

  close() {
    this.closed = true;
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    this.clear();
    this.ws?.close();
  }

  private clear() { this.timers.forEach((t) => window.clearTimeout(t)); this.timers = []; window.clearTimeout(this.pong); this.pong = 0; }

  private connect() {
    this.clear();
    const ws = new WebSocket(`${WORKER_URL.replace(/^http/, 'ws')}desk`);
    this.ws = ws;
    // A connection that never opens is given up after a while.
    this.timers.push(window.setTimeout(() => { if (ws.readyState === WebSocket.CONNECTING) this.drop(ws); }, 12_000));
    ws.onopen = () => { if (this.ws !== ws) return; this.tries = 0; this.onState(true); this.onOpen(); this.later(); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      if (e.data === 'pong') { window.clearTimeout(this.pong); this.pong = 0; return; }
      try { this.onMessage(JSON.parse(String(e.data)) as ServerMsg); } catch (x) { console.warn('desk message:', x); }
    };
    ws.onclose = () => this.drop(ws);
  }

  private later() { this.timers.push(window.setTimeout(() => { this.ping(); this.later(); }, PING_MS)); }

  private ping() {
    if (!this.up || this.pong) return;
    const ws = this.ws!;
    ws.send('ping');
    this.pong = window.setTimeout(() => this.drop(ws), PONG_MS);
  }

  private drop(ws: WebSocket) {
    if (this.ws !== ws) return;
    this.ws = null;
    ws.close();
    this.clear();
    this.onState(false);
    if (!this.closed) this.timers.push(window.setTimeout(() => this.connect(), Math.min(20_000, 800 * 2 ** this.tries++)));
  }

  private wake = () => {
    if (this.closed || document.visibilityState === 'hidden') return;
    if (this.up) this.ping();
    else if (!this.ws) { this.tries = 0; this.connect(); }
  };
}
