import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Camera, Maximize, RotateCcw, Play, ShieldCheck, Wrench, MessageCircle } from 'lucide-react';
import { HAND_SIGNS, growReach, newGame, parseReach, signFor, stepGame, type Box, type Game, type Reach } from '../lib/handGame';
import { pageLink } from '../links';
import { CONTACT } from '../data/contact';

// Hand Tracker, made by LomaVata Tech Services (LvTS): the webcam finds your hands (handtrack.js, a TensorFlow.js model)
// and you keep a ball in the air by bouncing it off them. The video never leaves
// the device: the model runs in the browser. The game rules are in
// src/lib/handGame.ts (tested in tests/site/handGame.test.ts).
//
// handtrack.js (about 0.9 MB) and its model load from jsDelivr only after the
// visitor presses Start, pinned to one version so an update can't break the page.

const HANDTRACK_VERSION = '0.1.5';
const HANDTRACK_JS = `https://cdn.jsdelivr.net/npm/handtrackjs@${HANDTRACK_VERSION}/dist/handtrack.min.js`;
const MODEL_PATH = `https://cdn.jsdelivr.net/npm/handtrackjs@${HANDTRACK_VERSION}/models/webmodel/`;

const ACCENT = '#ea580c';
const INK = '#0f172a';
const MUTED = '#64748b';
const REACH_KEY = 'handtrack-reach';
const BEST_KEY = 'handtrack-best';

interface Prediction { bbox: Box; label: string; score: string }
interface HandModel { detect(v: HTMLVideoElement): Promise<Prediction[]>; dispose?(): void }
declare global {
  interface Window { handTrack?: { load(params?: Record<string, unknown>): Promise<HandModel> } }
}

let scriptLoading: Promise<void> | null = null;
function loadHandtrack(): Promise<void> {
  if (window.handTrack) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HANDTRACK_JS;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptLoading = null; s.remove(); reject(new Error('Could not download the hand-tracking model. Check your internet connection.')); };
    document.head.appendChild(s);
  });
  return scriptLoading;
}

function readStored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function store(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode */ }
}

type Phase = 'idle' | 'loading' | 'running' | 'error';

export default function HandTrackerPage({ onNav }: { onNav: (p: string) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [aspect, setAspect] = useState(4 / 3);
  const [over, setOver] = useState(false);
  /** The hand signs seen in the latest frame, e.g. ['open', 'closed']. */
  const [signs, setSigns] = useState<string[]>([]);

  // Everything the frame loop reads lives in refs, so it never goes stale.
  const live = useRef({
    running: false,
    frame: 0,
    model: null as HandModel | null,
    stream: null as MediaStream | null,
    game: newGame(800) as Game,
    reach: parseReach(readStored(REACH_KEY)) as Reach | null,
    best: Number(readStored(BEST_KEY)) || 0,
  });

  const stop = useCallback(() => {
    const l = live.current;
    l.running = false;
    cancelAnimationFrame(l.frame);
    setSigns([]);
    l.stream?.getTracks().forEach((t) => t.stop());
    l.stream = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const restart = useCallback(() => {
    live.current.game = newGame(canvasRef.current?.width ?? 800);
    setOver(false);
  }, []);

  const resetReach = useCallback(() => {
    live.current.reach = null;
    store(REACH_KEY, null);
  }, []);

  // Turn the camera off when leaving the page (and when the tab is closed).
  useEffect(() => {
    const l = live.current;
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      stop();
      try { l.model?.dispose?.(); } catch { /* already gone */ }
    };
  }, [stop]);

  // Keep the canvas the same size as the stage on screen.
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const fit = () => {
      canvas.width = Math.max(1, Math.round(stage.clientWidth));
      canvas.height = Math.max(1, Math.round(stage.clientHeight));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // SPACE plays again, C resets the reach box (only while the game is on).
  useEffect(() => {
    if (phase !== 'running') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.code === 'Space' && live.current.game.over) { e.preventDefault(); restart(); }
      if (e.code === 'KeyC') resetReach();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phase, restart, resetReach]);

  async function track() {
    const l = live.current;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!l.running || !l.model || !video || !canvas || !ctx) return;

    let found: Prediction[] = [];
    try { found = await l.model.detect(video); } catch { /* a dropped frame */ }
    if (!l.running) return;

    // Boxes come in the video element's pixels; scale them to the canvas.
    const sx = canvas.width / video.width;
    const sy = canvas.height / video.height;
    const hands = found
      .filter((p) => p.label !== 'face')
      .map((p) => ({ ...p, bbox: [p.bbox[0] * sx, p.bbox[1] * sy, p.bbox[2] * sx, p.bbox[3] * sy] as Box }));
    const boxes = hands.map((p) => p.bbox);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const p of hands) {
      const [x, y, w, h] = p.bbox;
      ctx.strokeStyle = 'lime';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = 'lime';
      ctx.font = '16px sans-serif';
      const sign = signFor(p.label);
      ctx.fillText(`${sign.emoji} ${sign.name} ${Math.round(Number(p.score) * 100)}%`, x, y > 18 ? y - 6 : y + 16);
    }

    // The hand signs on screen now (only re-render when they change).
    const seen = [...new Set(hands.map((p) => p.label))].sort();
    setSigns((prev) => (prev.join() === seen.join() ? prev : seen));

    // Reach: the furthest your hand has been.
    const reach = growReach(l.reach, boxes, canvas.width, canvas.height);
    if (reach !== l.reach) { l.reach = reach; store(REACH_KEY, JSON.stringify(reach)); }
    if (reach) {
      const x = reach.minX * canvas.width;
      const y = reach.minY * canvas.height;
      ctx.strokeStyle = 'yellow';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.strokeRect(x, y, (reach.maxX - reach.minX) * canvas.width, (reach.maxY - reach.minY) * canvas.height);
      ctx.setLineDash([]);
      ctx.fillStyle = 'yellow';
      ctx.font = '16px sans-serif';
      ctx.fillText('Your reach (C to reset)', x + 6, y + 20);
    }

    // The game.
    const wasOver = l.game.over;
    l.game = stepGame(l.game, boxes, canvas.width, canvas.height);
    if (l.game.over && !wasOver) {
      if (l.game.score > l.best) { l.best = l.game.score; store(BEST_KEY, String(l.best)); }
      setOver(true);
    }
    const { ball, score } = l.game;
    ctx.fillStyle = 'orange';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 4;
    ctx.font = '26px sans-serif';
    for (const [text, y] of [[`Score: ${score}`, 34], [`Best: ${l.best}`, 66]] as const) {
      ctx.strokeText(text, 15, y);
      ctx.fillText(text, 15, y);
    }
    if (l.game.over) {
      ctx.font = `${Math.max(22, Math.min(44, canvas.width / 18))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeText('Game over! Press SPACE', canvas.width / 2, canvas.height / 2);
      ctx.fillText('Game over! Press SPACE', canvas.width / 2, canvas.height / 2);
      ctx.textAlign = 'left';
    }

    // Brand mark, bottom right.
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.lineWidth = 3;
    ctx.strokeText('Hand Tracker by LomaVata Tech Services (LvTS)', canvas.width - 12, canvas.height - 12);
    ctx.fillText('Hand Tracker by LomaVata Tech Services (LvTS)', canvas.width - 12, canvas.height - 12);
    ctx.textAlign = 'left';

    l.frame = requestAnimationFrame(track);
  }

  async function start() {
    const video = videoRef.current;
    if (!video) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      setMessage('This browser cannot use a camera here. Try Chrome, Edge, Safari or Firefox.');
      return;
    }
    setPhase('loading');
    setMessage('Loading the hand model… (about 1 MB, first time only)');
    try {
      const l = live.current;
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user' } }),
        (async () => {
          await loadHandtrack();
          if (!l.model) l.model = await window.handTrack!.load({ basePath: MODEL_PATH });
        })(),
      ]);
      l.stream = stream;
      video.srcObject = stream;
      await new Promise<void>((resolve) => {
        if (video.readyState >= 1) resolve(); else video.onloadedmetadata = () => resolve();
      });
      // handtrack.js reads the box size from the element's width and height.
      video.width = 640;
      video.height = Math.round(640 * (video.videoHeight / video.videoWidth)) || 480;
      setAspect(video.videoWidth / video.videoHeight || 4 / 3);
      await video.play();
      l.running = true;
      setPhase('running');
      setMessage('');
      restart();
      track();
    } catch (err) {
      stop();
      setPhase('error');
      const name = (err as { name?: string })?.name;
      setMessage(
        name === 'NotAllowedError' ? 'Camera permission was blocked. Allow the camera for this site in your browser settings, then try again.'
        : name === 'NotFoundError' ? 'No camera was found on this device.'
        : name === 'NotReadableError' ? 'The camera is busy in another app. Close it and try again.'
        : (err as Error)?.message || 'Something went wrong starting the camera.',
      );
    }
  }

  function fullscreen() {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.().catch(() => {});
  }

  const btn = (primary = false): CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0.6rem 1.1rem', borderRadius: 999,
    border: primary ? 'none' : '1px solid #e2e8f0', background: primary ? ACCENT : '#fff', color: primary ? '#fff' : INK,
    fontWeight: 600, fontSize: '0.92rem', cursor: 'pointer', fontFamily: 'inherit',
  });

  return (
    <section style={{ padding: '96px 1.5rem 100px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center', marginBottom: '2rem' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: ACCENT, marginBottom: '0.75rem' }}>
          LomaVata Tech Services · Hand Tracker
        </div>
        <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(2rem,5vw,3.2rem)', color: INK, lineHeight: 1.1, marginBottom: '1rem' }}>
          Bounce the ball <span className="grad-text">with your hands</span>
        </h1>
        <p style={{ color: MUTED, fontSize: '1rem', lineHeight: 1.75 }}>
          A free webcam game made by <b>LomaVata Tech Services (LvTS)</b> in Raiwai, Suva. A small AI model running
          right in your browser finds your hands and reads your hand sign: open hand, fist, pinch or pointing. Keep
          the orange ball in the air: hit it with the left side of your hand to send it left, the right side to send
          it right. Every bounce makes it faster.
        </p>
      </div>

      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div
          ref={stageRef}
          style={{ position: 'relative', width: `min(100%, ${(78 * aspect).toFixed(1)}vh)`, margin: '0 auto', aspectRatio: String(aspect), background: '#000', borderRadius: 18, overflow: 'hidden', boxShadow: '0 20px 50px rgba(15,23,42,0.25)' }}
        >
          <video ref={videoRef} playsInline muted autoPlay
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill' }} />
          <canvas ref={canvasRef}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            aria-label="Webcam view with hand boxes and the bouncing ball" />

          {phase !== 'running' && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '1.5rem', textAlign: 'center', color: '#e2e8f0' }}>
              <Camera size={44} color={ACCENT} />
              {message && <p role="status" style={{ maxWidth: 460, lineHeight: 1.6 }}>{message}</p>}
              {phase !== 'loading' && (
                <button type="button" onClick={start} style={btn(true)}>
                  <Play size={18} /> {phase === 'error' ? 'Try again' : 'Start camera'}
                </button>
              )}
            </div>
          )}

          {phase === 'running' && over && (
            <button type="button" onClick={restart}
              style={{ ...btn(true), position: 'absolute', left: '50%', top: '62%', transform: 'translateX(-50%)' }}>
              <RotateCcw size={18} /> Play again
            </button>
          )}
        </div>

        <div role="status" aria-live="polite"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', alignItems: 'center', marginTop: '1rem', minHeight: 44 }}>
          <span style={{ fontWeight: 700, color: INK, fontSize: '0.9rem' }}>Hand sign:</span>
          {phase !== 'running' ? <span style={{ color: MUTED }}>start the camera to see it</span>
            : signs.length === 0 ? <span style={{ color: MUTED }}>no hand seen yet</span>
            : signs.map((label) => {
              const sign = signFor(label);
              return (
                <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0.35rem 0.85rem', borderRadius: 999, background: '#fff7ed', border: `1px solid ${ACCENT}`, color: INK, fontWeight: 600 }}>
                  <span style={{ fontSize: '1.3rem' }} aria-hidden="true">{sign.emoji}</span> {sign.name}
                </span>
              );
            })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: '0.75rem' }}>
          <button type="button" onClick={fullscreen} style={btn()}><Maximize size={16} /> Full screen</button>
          <button type="button" onClick={resetReach} style={btn()}><RotateCcw size={16} /> Reset reach box</button>
          {phase === 'running' && (
            <button type="button" onClick={() => { stop(); setPhase('idle'); setMessage('Camera off.'); }} style={btn()}>
              <Camera size={16} /> Turn camera off
            </button>
          )}
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: '2.5rem auto 0', display: 'grid', gap: '1rem' }}>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: '1.5rem 1.75rem' }}>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.1rem', color: INK, marginBottom: '0.6rem' }}>How to play</h2>
          <ul style={{ color: '#334155', lineHeight: 1.8, paddingLeft: '1.2rem', margin: 0 }}>
            <li>Press <b>Start camera</b> and allow the camera. Stand back so your hands are in view, in good light.</li>
            <li>Green boxes show the hands it finds, with the hand sign it reads. Get under the ball and let it land on your hand.</li>
            <li>The dashed yellow box is your <b>reach</b>: the furthest your hand has been. Press <b>C</b> or the button to reset it.</li>
            <li>If the ball falls off the bottom it's game over: press <b>SPACE</b> or <b>Play again</b>. Your best score is saved on this device.</li>
          </ul>
        </div>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: '1.5rem 1.75rem' }}>
          <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.1rem', color: INK, marginBottom: '0.6rem' }}>Hand signs it can read</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {['open', 'closed', 'pinch', 'point'].map((label) => (
              <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0.4rem 0.9rem', borderRadius: 12, background: '#fff', border: '1px solid #e2e8f0', color: '#334155' }}>
                <span style={{ fontSize: '1.4rem' }} aria-hidden="true">{HAND_SIGNS[label].emoji}</span> {HAND_SIGNS[label].name}
              </span>
            ))}
          </div>
          <p style={{ color: MUTED, fontSize: '0.88rem', lineHeight: 1.6, margin: '0.75rem 0 0' }}>
            The model is a quick guesser, not perfect: good light, a plain background and your whole hand in view help
            it read your sign. The percentage is how sure it is.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 16, padding: '1.25rem 1.5rem' }}>
          <ShieldCheck size={22} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
          <p style={{ color: '#334155', lineHeight: 1.7, margin: 0, fontSize: '0.95rem' }}>
            Your camera video stays on your device: the hand model runs in your browser and nothing is recorded or
            uploaded. The model itself (handtrack.js, open source) is downloaded from the jsDelivr CDN when you press
            Start. The camera turns off when you leave this page.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: '1rem auto 0', background: INK, borderRadius: 18, padding: '1.75rem 2rem', color: '#e2e8f0' }}>
        <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#fdba74', marginBottom: '0.5rem' }}>
          Made in Fiji by LvTS
        </div>
        <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.35rem', color: '#fff', marginBottom: '0.75rem' }}>
          Built by LomaVata Tech Services
        </h2>
        <p style={{ lineHeight: 1.75, margin: '0 0 1.25rem' }}>
          Hand Tracker is one of the free things LomaVata Tech Services makes in Raiwai, Suva, to show what
          technology can do, right in a web browser. We also build websites and web apps, repair PCs, laptops and
          PS5s, and set up networks for homes and businesses across Fiji. Want something like this for your school,
          shop or event? Talk to us.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <a {...pageLink('services', onNav)} style={{ ...btn(true), textDecoration: 'none' }}><Wrench size={16} /> See LvTS services</a>
          <a href={CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" style={{ ...btn(), textDecoration: 'none' }}>
            <MessageCircle size={16} /> WhatsApp {CONTACT.whatsapp}
          </a>
        </div>
      </div>
    </section>
  );
}
