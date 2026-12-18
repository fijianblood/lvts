// "Install the LvTS app": catches the browser's install offer and shares it with every Install button.
//
// Chrome, Edge and Samsung Internet fire `beforeinstallprompt` once the site can be installed (it has
// the manifest and service worker from vite-plugin-pwa). It can fire before React has drawn anything,
// so this file starts listening as soon as it is imported (main.tsx imports it first). We keep the
// event and call its prompt() when someone taps one of our buttons. Safari has no such event: there
// the buttons show the Add to Home Screen steps instead (see installPlatform.ts).
import { useSyncExternalStore } from 'react';
import { installRoute, isStandalone, type InstallRoute } from './installPlatform';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface InstallState {
  /** Opened as the installed app, or installed during this visit. */
  installed: boolean;
  /** How this browser installs: see InstallRoute. */
  route: InstallRoute;
}

let deferred: BeforeInstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
let snapshot: InstallState = { installed: false, route: 'other' };

function compute(): InstallState {
  if (typeof window === 'undefined') return { installed: false, route: 'other' };
  const nav = navigator as Navigator & { standalone?: boolean };
  const installed = justInstalled || isStandalone((q) => window.matchMedia?.(q).matches ?? false, nav.standalone);
  const route = installRoute({ ua: nav.userAgent, maxTouchPoints: nav.maxTouchPoints, hasPrompt: deferred != null });
  return { installed, route };
}

function refresh() {
  const next = compute();
  if (next.installed !== snapshot.installed || next.route !== snapshot.route) {
    snapshot = next;
    listeners.forEach((l) => l());
  }
}

if (typeof window !== 'undefined') {
  snapshot = compute();
  window.addEventListener('beforeinstallprompt', (e) => {
    // Stop Chrome's own mini-bar on Android: our button and card ask instead, at a better moment.
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    refresh();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    justInstalled = true;
    refresh();
  });
  // Opening the installed app from a browser tab (or the reverse) changes the display mode.
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', refresh);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The install state, kept up to date: `const { installed, route } = useInstallApp()`. */
export function useInstallApp(): InstallState {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

/**
 * Opens the browser's install dialog (route 'prompt' only; call it from a tap or click).
 * Resolves to 'accepted', 'dismissed', or 'unavailable' if there was nothing to open.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  // The same event can only be used once; the browser fires a new one later if they said no.
  deferred = null;
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') justInstalled = true;
    return outcome;
  } catch {
    return 'unavailable';
  } finally {
    refresh();
  }
}
