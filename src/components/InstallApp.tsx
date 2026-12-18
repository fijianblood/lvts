// "Get the LvTS app": the Install button in the footer (every page) and a small one-time card at the top.
// The browser part (catching the install offer, working out iPhone vs Android...) is in src/lib/installApp.ts
// and src/lib/installPlatform.ts. Nothing here is sent anywhere; "Not now" is remembered on this device only.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { promptInstall, useInstallApp } from '../lib/installApp';
import { NO_CARD_PAGES, isSnoozed, type InstallRoute } from '../lib/installPlatform';

const ICON = `${import.meta.env.BASE_URL}pwa-192.png`;
const GRADIENT = 'linear-gradient(135deg,#2563eb,#7c3aed)';
const SNOOZE_KEY = 'lvts-install-snoozed';
/** The card waits until someone has looked at a second page, or stayed this long. */
const CARD_DELAY_MS = 30_000;

/** Short name of the in-app browser, for "You're in the TikTok browser". */
function inAppName(ua: string): string {
  if (/TikTok|musical_ly|Bytedance/i.test(ua)) return 'TikTok';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/Messenger/i.test(ua)) return 'Messenger';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  return 'in-app';
}

function Steps({ route }: { route: InstallRoute }) {
  const [copied, setCopied] = useState(false);
  const steps: Record<Exclude<InstallRoute, 'prompt'>, { intro?: string; list: string[] }> = {
    ios: {
      list: [
        'Tap the Share button (the square with an arrow ↑). In Safari on iOS 26, tap ••• next to the address bar first, then Share.',
        'Scroll down and tap Add to Home Screen.',
        'Leave "Open as Web App" on, then tap Add.',
      ],
    },
    'mac-safari': {
      list: ['In the menu bar, choose File, then Add to Dock (or use the Share button, then Add to Dock).', 'Tap Add. LvTS opens from your Dock like any app.'],
    },
    android: {
      list: ['Tap ⋮ (the three dots) at the top right of your browser.', 'Tap Add to Home screen or Install app.', 'Tap Install.'],
    },
    desktop: {
      list: [
        'Click the install icon at the right end of the address bar (a screen with an arrow), if you see one.',
        'Or open the browser menu (⋮ in Chrome, … in Edge) and choose Install (in Chrome: Cast, save and share, then Install page as app).',
      ],
    },
    'in-app': {
      intro: `You're in the ${inAppName(typeof navigator === 'undefined' ? '' : navigator.userAgent)} browser, which can't install apps.`,
      list: ['Tap ••• or ⋮ at the top or bottom of the screen.', 'Choose Open in browser (or Open in Chrome / Safari).', 'Then tap Install the app again.'],
    },
    other: {
      intro: "This browser doesn't show an install option.",
      list: ['Open this site in Chrome or Edge on your computer or Android phone, or in Safari on an iPhone.', 'Then tap Install the app.'],
    },
  };
  if (route === 'prompt') return null;
  const s = steps[route];
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch { /* no clipboard access: the steps above still work */ }
  }
  return (
    <div style={{ textAlign: 'left', fontSize: '0.88rem', color: '#334155', lineHeight: 1.55 }}>
      {s.intro && <p style={{ margin: '0 0 0.4rem' }}>{s.intro}</p>}
      <ol style={{ margin: 0, paddingLeft: '1.25rem' }}>
        {s.list.map((t) => <li key={t} style={{ marginBottom: '0.25rem' }}>{t}</li>)}
      </ol>
      {route === 'in-app' && (
        <button type="button" onClick={copyLink} style={{ marginTop: '0.4rem', background: 'none', border: '1px solid #cbd5e1', borderRadius: 999, padding: '0.35rem 0.85rem', fontWeight: 600, color: '#1e40af', cursor: 'pointer', fontSize: '0.82rem' }}>
          {copied ? 'Link copied ✓ Paste it in Chrome or Safari' : 'Copy the link'}
        </button>
      )}
    </div>
  );
}

/** The main button: opens the browser's install dialog, or shows the steps for this browser. */
function InstallButton({ route, open, onToggle, onDismissed, compact = false }: { route: InstallRoute; open: boolean; onToggle: () => void; onDismissed?: () => void; compact?: boolean }) {
  const pad = compact ? '0.5rem 1rem' : '0.7rem 1.4rem';
  const style = { background: GRADIENT, color: '#fff', border: 'none', borderRadius: 999, padding: pad, fontWeight: 700, fontSize: compact ? '0.85rem' : '0.95rem', cursor: 'pointer', boxShadow: '0 6px 16px rgba(124,58,237,0.3)', whiteSpace: 'nowrap' as const };
  if (route === 'prompt') {
    return (
      <button type="button" style={style} onClick={() => { void promptInstall().then((o) => { if (o === 'dismissed') onDismissed?.(); }); }}>
        {compact ? 'Install' : 'Install the app'}
      </button>
    );
  }
  return <button type="button" style={style} aria-expanded={open} onClick={onToggle}>{compact ? (open ? 'Hide' : 'How?') : (open ? 'Hide the steps' : 'How to install')}</button>;
}

/** In the footer on every page. Hidden when the site is already open as the installed app. */
export function InstallAppSection() {
  const { installed, route } = useInstallApp();
  const [open, setOpen] = useState(false);
  if (installed) return null;
  return (
    <section aria-labelledby="get-the-app" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 18, padding: '1.25rem', margin: '0 auto 1.75rem', maxWidth: 560, boxShadow: '0 4px 14px rgba(15,23,42,0.06)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', textAlign: 'left' }}>
        <img src={ICON} alt="" width={56} height={56} style={{ width: 56, height: 56, borderRadius: 14, flexShrink: 0 }} />
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <h2 id="get-the-app" style={{ fontFamily: "'Syne', system-ui, sans-serif", fontSize: '1.15rem', margin: '0 0 0.2rem', color: '#0f172a' }}>Get the LvTS app</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.5 }}>
            Free, with no app store: put LvTS on your phone or computer and open Loma, Noqublox and the free tools from your home screen.
          </p>
        </div>
        <InstallButton route={route} open={open} onToggle={() => setOpen((o) => !o)} />
      </div>
      {open && route !== 'prompt' && <div style={{ marginTop: '0.9rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.8rem' }}><Steps route={route} /></div>}
    </section>
  );
}

function readSnooze(): number | null {
  try { const v = localStorage.getItem(SNOOZE_KEY); return v ? Number(v) : null; } catch { return null; }
}

/**
 * A small card at the top of the screen, once a visit at most: only where installing is one tap
 * (Chrome, Edge...) or a few (iPhone), after a second page or 30 seconds, and never on the game,
 * the chat page or webcam games. "Not now" hides it for 30 days on this device.
 */
export function InstallAppCard({ page }: { page: string }) {
  const { installed, route } = useInstallApp();
  const reduceMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const [open, setOpen] = useState(false);
  const [snoozed] = useState(() => isSnoozed(readSnooze(), Date.now()));
  const firstPage = useRef(page);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), CARD_DELAY_MS);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => { if (page !== firstPage.current) setReady(true); }, [page]);

  const show = ready && !closed && !installed && (route === 'prompt' || route === 'ios')
    && !NO_CARD_PAGES.has(page) && !snoozed;

  function notNow() {
    try { localStorage.setItem(SNOOZE_KEY, String(Date.now())); } catch { /* private browsing: just this visit */ }
    setClosed(true);
  }

  return (
    <AnimatePresence>
      {show && (
        <motion.aside
          role="dialog" aria-label="Get the LvTS app"
          initial={reduceMotion ? false : { opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -16 }}
          transition={{ duration: 0.25 }}
          style={{ position: 'fixed', top: 'max(12px, env(safe-area-inset-top))', left: 0, right: 0, margin: '0 auto', zIndex: 61, width: 'min(440px, calc(100vw - 24px))', background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 12px 32px rgba(15,23,42,0.2)', padding: '0.75rem 0.8rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <img src={ICON} alt="" width={44} height={44} style={{ width: 44, height: 44, borderRadius: 11, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>Get the LvTS app</div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', lineHeight: 1.35 }}>Free. Opens from your home screen like an app.</div>
            </div>
            <InstallButton compact route={route} open={open} onToggle={() => setOpen((o) => !o)} onDismissed={notNow} />
            <button type="button" onClick={notNow} aria-label="Not now" title="Not now"
              style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', lineHeight: 1, cursor: 'pointer', padding: '0.25rem', flexShrink: 0 }}>×</button>
          </div>
          {open && route !== 'prompt' && <div style={{ marginTop: '0.7rem' }}><Steps route={route} /></div>}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
