// The LvTS Workshop at the top of the Home page: a 3D repair workshop in
// Raiwai where every thing links to a page (PS5 → Services, brick truck →
// Noqublox, ...).
//
// Google and visitors lose nothing if the 3D never runs:
//  - the heading and text of the page stay normal HTML (HomePage.tsx);
//  - every thing in the workshop is also a plain text link below the scene;
//  - a still picture of the workshop shows first, and stays for devices that
//    shouldn't run 3D (data saver, 2G, very little memory, no graphics chip);
//  - three.js and the scene load only after the page has finished loading and
//    the browser is idle, and only when the workshop is (nearly) on screen.
// Testing: ?workshop=3d forces the 3D, ?workshop=still forces the picture.
import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { SPOTS, type WorkshopSpot } from './workshop/spots';
import { followSpot, spotHref } from './workshop/links';

const WorkshopCanvas = lazy(() => import('./workshop/WorkshopCanvas'));

type Nav = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };

/** 'still' if this device should get the picture instead of 3D. */
function pickMode(): 'still' | 'wait' {
  const forced = new URLSearchParams(window.location.search).get('workshop');
  if (forced === 'still') return 'still';
  if (forced === '3d') return 'wait';
  const nav = navigator as Nav;
  if (nav.connection?.saveData) return 'still';
  if (/2g$/.test(nav.connection?.effectiveType ?? '')) return 'still';
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 2) return 'still';
  try {
    // No real graphics chip (software drawing): far too slow for 3D.
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return 'still';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return 'still';
  }
  return 'wait';
}

function devicePrefs() {
  const nav = navigator as Nav;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return {
    lowPower: coarse || (nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    coarse,
  };
}

const BASE = import.meta.env.BASE_URL;
const ALT = 'The LvTS Workshop in 3D at sunset in Raiwai, Suva: a repair bench with a PS5, a laptop, a toolbox and Loma on a tablet, a CCTV camera, a brick truck, ABC blocks and a glowing neuron on the shelf, a web design desk, and the LvTS pickup outside.';

export default function WorkshopHero({ onNav }: { onNav: (page: string) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'wait' | '3d' | 'still'>('wait');
  const [ready, setReady] = useState(false);
  const [prefs] = useState(devicePrefs);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    let idleId = 0;
    // Decide (and test for a graphics chip) only once the page is loaded and the browser is idle.
    const go = () => { if (!cancelled) setMode(pickMode() === 'still' ? 'still' : '3d'); };
    // Safari has no requestIdleCallback.
    const ric = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;
    const whenIdle = () => { idleId = ric ? window.requestIdleCallback(go, { timeout: 3000 }) : window.setTimeout(go, 900); };
    const afterLoad = () => (document.readyState === 'complete' ? whenIdle() : window.addEventListener('load', whenIdle, { once: true }));
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      afterLoad();
    }, { rootMargin: '250px' });
    io.observe(stage);
    return () => {
      cancelled = true;
      io.disconnect();
      window.removeEventListener('load', whenIdle);
      if (ric) window.cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
    };
  }, []);

  const linkProps = (s: WorkshopSpot) => {
    if (s.action.kind !== 'page') return { href: spotHref(s), target: '_blank', rel: 'noopener noreferrer' };
    return {
      href: spotHref(s),
      onClick: (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        followSpot(s, onNav);
      },
    };
  };

  return (
    <div className="ws-wrap">
      <div ref={stageRef} className="ws-stage">
        <span className="ws-sun" aria-hidden="true" />
        <picture>
          <source media="(max-width: 639px)" srcSet={`${BASE}workshop/lvts-workshop-phone.webp`} />
          <img
            className={`ws-still${ready ? ' is-gone' : ''}`}
            src={`${BASE}workshop/lvts-workshop.webp`}
            alt={ALT}
            width={1200}
            height={900}
            decoding="async"
            fetchPriority="low"
          />
        </picture>
        {mode === '3d' && (
          <Suspense fallback={null}>
            <WorkshopCanvas
              onNav={onNav}
              lowPower={prefs.lowPower}
              reducedMotion={prefs.reducedMotion}
              onReady={() => setReady(true)}
              onFail={() => { setReady(false); setMode('still'); }}
            />
          </Suspense>
        )}
        {ready && <div className="ws-hint" aria-hidden="true">{prefs.coarse ? '👆 Tap anything in the workshop' : '🖱️ Click anything · drag to look around'}</div>}
      </div>
      <div className="ws-links" role="group" aria-label="Inside the LvTS Workshop">
        <span className="ws-links-label">In the workshop</span>
        {SPOTS.map((s) => (
          <a key={s.id} className="ws-chip" {...linkProps(s)}>
            <span aria-hidden="true">{s.emoji}</span> {s.label}
          </a>
        ))}
      </div>
    </div>
  );
}
