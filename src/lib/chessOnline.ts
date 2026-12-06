// The Chess page's connection to the LvTS Chess server (workers/chess).
// One WebSocket; it reconnects by itself, and puts you back in your game after
// a reload (each seat's secret is kept on this device in localStorage).
// The messages are described in workers/chess/src/hub.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { randomName, validName, type Side } from './chess';

declare const __CHESS_API__: string | undefined;
const API = (typeof __CHESS_API__ === 'string' ? __CHESS_API__ : '').replace(/\/+$/, '');
const WS_URL = API ? `${API.replace(/^http/, 'ws')}/play` : '';

export interface Player { name: string; online: boolean }
export interface GameView {
  code: string;
  public: boolean;
  white: Player | null;
  black: Player | null;
  moves: string[];
  result: { winner: Side | null; reason: string } | null;
  drawOffer: Side | null;
  rematch: { w: boolean; b: boolean };
  next: string | null;
}
export interface OpenChallenge { code: string; name: string; color: Side; age: number }
export interface Invite { code: string; name: string; color: Side; open: boolean }

export type Link = 'off' | 'connecting' | 'open' | 'down';

const SEATS_KEY = 'lvts-chess-seats';
const NAME_KEY = 'lvts-chess-name';

function readSeats(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SEATS_KEY) ?? '{}') ?? {}; } catch { return {}; }
}
function writeSeats(seats: Record<string, string>) {
  // Keep the 20 newest.
  const entries = Object.entries(seats).slice(-20);
  try { localStorage.setItem(SEATS_KEY, JSON.stringify(Object.fromEntries(entries))); } catch { /* private mode */ }
}

export function savedName(): string {
  try {
    const n = localStorage.getItem(NAME_KEY);
    if (validName(n)) return n;
  } catch { /* private mode */ }
  return randomName();
}
export function saveName(n: string) { try { localStorage.setItem(NAME_KEY, n); } catch { /* private mode */ } }

/** The game code in the address (?game=abc123), if any. */
export function codeFromUrl(): string | null {
  const c = new URLSearchParams(window.location.search).get('game');
  return c && /^[a-z0-9]{6}$/.test(c) ? c : null;
}
function setUrlCode(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('game', code); else url.searchParams.delete('game');
  window.history.replaceState(window.history.state, '', url);
}

export function useChessOnline(active: boolean) {
  const [link, setLink] = useState<Link>(WS_URL ? 'off' : 'down');
  const [open, setOpen] = useState<OpenChallenge[]>([]);
  const [online, setOnline] = useState(0);
  const [game, setGame] = useState<GameView | null>(null);
  const [seat, setSeat] = useState<{ code: string; color: Side } | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState('');

  const ws = useRef<WebSocket | null>(null);
  const want = useRef<{ code: string | null }>({ code: codeFromUrl() });
  const seatRef = useRef(seat);
  useEffect(() => { seatRef.current = seat; }, [seat]);

  const send = useCallback((msg: object) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(msg));
  }, []);

  useEffect(() => {
    if (!active || !WS_URL) return;
    let stopped = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    const connect = () => {
      setLink('connecting');
      const sock = new WebSocket(WS_URL);
      ws.current = sock;
      sock.onopen = () => {
        retry = 0;
        setLink('open');
        sock.send(JSON.stringify({ t: 'lobby' }));
        // Back to the game we were in, or the one in the address.
        const code = seatRef.current?.code ?? want.current.code;
        if (code) {
          const token = readSeats()[code];
          sock.send(JSON.stringify(token ? { t: 'rejoin', code, token } : { t: 'peek', code }));
        }
        ping = setInterval(() => { if (sock.readyState === WebSocket.OPEN) sock.send('ping'); }, 25_000);
      };
      sock.onmessage = (e) => {
        if (e.data === 'pong') return;
        let m: Record<string, unknown>;
        try { m = JSON.parse(String(e.data)); } catch { return; }
        switch (m.t) {
          case 'lobby':
            setOpen(m.open as OpenChallenge[]);
            setOnline(Number(m.online) || 0);
            break;
          case 'joined': {
            const code = String(m.code);
            const seats = readSeats();
            // A rematch keeps the old seat's secret.
            const token = typeof m.token === 'string' ? m.token : (typeof m.rematchOf === 'string' ? seats[m.rematchOf] : undefined);
            if (token) { seats[code] = token; writeSeats(seats); }
            setSeat({ code, color: m.color as Side });
            setInvite(null);
            setError('');
            want.current.code = code;
            setUrlCode(code);
            break;
          }
          case 'game':
            setGame(m as unknown as GameView);
            break;
          case 'peek':
            setInvite(m as unknown as Invite);
            break;
          case 'cancelled':
            setSeat(null); setGame(null);
            want.current.code = null;
            setUrlCode(null);
            break;
          case 'error':
            if (m.code === 'gone') {
              // A seat or link that no longer exists: forget it and show the lobby.
              const code = want.current.code;
              if (code) { const seats = readSeats(); delete seats[code]; writeSeats(seats); }
              want.current.code = null;
              setSeat(null); setGame(null); setInvite(null);
              setUrlCode(null);
            }
            if (m.code === 'resync' && seatRef.current) {
              const token = readSeats()[seatRef.current.code];
              if (token) sock.send(JSON.stringify({ t: 'rejoin', code: seatRef.current.code, token }));
            }
            setError(String(m.message ?? 'Something went wrong.'));
            break;
        }
      };
      sock.onclose = () => {
        clearInterval(ping);
        if (ws.current === sock) ws.current = null;
        if (stopped) return;
        setLink('down');
        // Try again: 1 s, 2 s, 4 s … up to 20 s.
        timer = setTimeout(connect, Math.min(20_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(ping);
      ws.current?.close(1000, 'bye');
      ws.current = null;
      setLink('off');
    };
  }, [active]);

  const actions = {
    create: (name: string, isPublic: boolean, color: Side | 'random') => { setError(''); send({ t: 'create', name, public: isPublic, color }); },
    join: (code: string, name: string) => { setError(''); want.current.code = code; send({ t: 'join', code, name }); },
    move: (move: string) => send({ t: 'move', move }),
    resign: () => send({ t: 'resign' }),
    draw: () => send({ t: 'draw' }),
    rematch: () => send({ t: 'rematch' }),
    cancel: () => send({ t: 'cancel' }),
    leave: () => {
      send({ t: 'leave' });
      setSeat(null); setGame(null); setInvite(null); setError('');
      want.current.code = null;
      setUrlCode(null);
    },
    dismissInvite: () => { setInvite(null); want.current.code = null; setUrlCode(null); },
    clearError: () => setError(''),
  };

  return { available: !!WS_URL, link, open, online, game, seat, invite, error, ...actions };
}
