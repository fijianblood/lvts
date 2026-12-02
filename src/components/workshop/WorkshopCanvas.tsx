// The live 3D part of the LvTS Workshop (loaded on its own, after the Home page
// has appeared). Draws the scene, a small button over each tappable thing (so
// they're easy to find and work with a keyboard), and a card for the thing
// you picked with a real link to its page.
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Workshop, type ScreenSpot } from './scene';
import { SPOTS, spotById, type SpotId, type WorkshopSpot } from './spots';
import { spotHref, followSpot } from './links';
import { CONTACT } from '../../data/contact';

interface Props {
  onNav: (page: string) => void;
  lowPower: boolean;
  reducedMotion: boolean;
  /** The first frame is on screen: the still picture can fade out. */
  onReady: () => void;
  /** 3D didn't work here: show the still picture instead. */
  onFail: () => void;
}

export default function WorkshopCanvas({ onNav, lowPower, reducedMotion, onReady, onFail }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const dots = useRef<Partial<Record<SpotId, HTMLButtonElement | null>>>({});
  const ws = useRef<Workshop | null>(null);
  const [selected, setSelected] = useState<SpotId | null>(null);
  const [live, setLive] = useState(false);
  const ready = useRef(onReady);
  const fail = useRef(onFail);
  useEffect(() => { ready.current = onReady; fail.current = onFail; });

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    // A fresh canvas each time: a canvas whose 3D context was closed can't get a new one.
    const canvas = document.createElement('canvas');
    canvas.className = 'ws-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    wrap.prepend(canvas);
    let workshop: Workshop;
    try {
      workshop = new Workshop(canvas, { lowPower, reducedMotion }, {
        onSelect: (id) => setSelected(id),
        onHover: (id) => {
          for (const [key, el] of Object.entries(dots.current)) el?.classList.toggle('is-hot', key === id);
        },
        onFrame: (spots: ScreenSpot[]) => {
          for (const s of spots) {
            const el = dots.current[s.id];
            if (!el) continue;
            el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
            el.style.visibility = s.visible ? 'visible' : 'hidden';
          }
        },
        onContextLost: () => fail.current(),
      });
    } catch {
      canvas.remove();
      fail.current();
      return;
    }
    ws.current = workshop;
    const size = () => workshop.resize(wrap.clientWidth, wrap.clientHeight);
    size();
    const ro = new ResizeObserver(size);
    ro.observe(wrap);
    let onScreen = true;
    const show = () => workshop.setVisible(onScreen && document.visibilityState === 'visible');
    const io = new IntersectionObserver((entries) => { onScreen = entries.some((e) => e.isIntersecting); show(); });
    io.observe(wrap);
    document.addEventListener('visibilitychange', show);
    let cancelled = false;
    workshop.start().then(() => {
      if (cancelled) return;
      setLive(true);
      show();
      ready.current();
    }, () => { if (!cancelled) fail.current(); });
    return () => {
      cancelled = true;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', show);
      workshop.dispose();
      canvas.remove();
      ws.current = null;
    };
  }, [lowPower, reducedMotion]);

  useEffect(() => { ws.current?.focus(selected); }, [selected]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const spot = selected ? spotById(selected) : undefined;

  return (
    <div ref={wrapRef} className={`ws-live${live ? ' is-live' : ''}`}>
      {live && SPOTS.map((s) => (
        <button
          key={s.id}
          type="button"
          ref={(el) => { dots.current[s.id] = el; }}
          className={`ws-dot${selected === s.id ? ' is-on' : ''}`}
          style={{ visibility: 'hidden' }}
          aria-label={`${s.label}: show details`}
          aria-pressed={selected === s.id}
          onClick={() => setSelected((cur) => (cur === s.id ? null : s.id))}
        >
          <span className="ws-dot-ring" aria-hidden="true" />
          <span className="ws-dot-label">{s.emoji} {s.label}</span>
        </button>
      ))}
      {spot && <SpotCard spot={spot} onNav={onNav} onClose={() => setSelected(null)} />}
    </div>
  );
}

function SpotCard({ spot, onNav, onClose }: { spot: WorkshopSpot; onNav: (p: string) => void; onClose: () => void }) {
  const external = spot.action.kind !== 'page';
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (external || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    followSpot(spot, onNav);
  };
  return (
    <div className="ws-card" role="region" aria-live="polite" aria-label={spot.label}>
      <button type="button" className="ws-card-x" onClick={onClose} aria-label="Close">×</button>
      <div className="ws-card-title"><span aria-hidden="true">{spot.emoji}</span> {spot.label}</div>
      <p className="ws-card-text">{spot.blurb}</p>
      <div className="ws-card-actions">
        <a className="ws-card-go" href={spotHref(spot)} onClick={onClick} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          {spot.cta} →
        </a>
        {spot.action.kind === 'contact' && <a className="ws-card-alt" href={CONTACT.phoneHref}>Call {CONTACT.phone}</a>}
      </div>
    </div>
  );
}
