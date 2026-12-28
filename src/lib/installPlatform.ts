// Which way of installing the LvTS app this visitor's browser offers. No DOM here, so it can be tested.
// Used by src/lib/installApp.ts and src/components/InstallApp.tsx.

/**
 * - prompt:      Chrome, Edge, Samsung Internet... fired `beforeinstallprompt`, so our button opens the
 *                browser's own install dialog.
 * - ios:         iPhone or iPad (any browser): Share, then Add to Home Screen. There is no install event.
 * - mac-safari:  Safari on a Mac: File (or Share), then Add to Dock.
 * - android:     Android browser that hasn't offered the event (yet): use the browser menu.
 * - desktop:     Chrome, Edge or Opera on a computer that hasn't offered the event (yet, or already
 *                installed, or they said no this visit): the install icon in the address bar or the menu.
 * - in-app:      Facebook, Instagram, TikTok, Messenger... in-app browsers can't install anything:
 *                open the page in Chrome or Safari first.
 * - other:       anything else (Firefox on a computer...): suggest Chrome or Edge.
 */
export type InstallRoute = 'prompt' | 'ios' | 'mac-safari' | 'android' | 'desktop' | 'in-app' | 'other';

export interface PlatformHints {
  /** navigator.userAgent */
  ua: string;
  /** navigator.maxTouchPoints: iPads report themselves as a Mac, but with touch. */
  maxTouchPoints?: number;
  /** A `beforeinstallprompt` event has been caught and not used yet. */
  hasPrompt?: boolean;
}

const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|musical_ly|TikTok|BytedanceWebview|Line\/|Snapchat|Pinterest|Twitter|LinkedInApp|\bwv\)/i;

export function isInAppBrowser(ua: string): boolean {
  return IN_APP.test(ua);
}

export function isIOS(ua: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ asks for the desktop site and says "Macintosh"; only the iPad has a touch screen.
  return /Macintosh/i.test(ua) && maxTouchPoints > 1;
}

export function installRoute({ ua, maxTouchPoints = 0, hasPrompt = false }: PlatformHints): InstallRoute {
  // An in-app browser never installs, even if it pretends to be Chrome.
  if (isInAppBrowser(ua)) return 'in-app';
  if (hasPrompt) return 'prompt';
  if (isIOS(ua, maxTouchPoints)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  // Safari on a Mac (not Chrome, Edge, Firefox or Opera, which all say "Safari" too).
  if (/Macintosh/i.test(ua) && /Version\/\d+.*Safari/i.test(ua) && !/Chrome|CriOS|Chromium|Edg|Firefox|FxiOS|OPR/i.test(ua)) return 'mac-safari';
  // Chrome, Edge, Opera, Brave... on Windows, Mac, Linux or ChromeOS (Firefox has no install).
  if (/Chrome\/|Chromium\/|Edg\//i.test(ua) && !/Firefox/i.test(ua)) return 'desktop';
  return 'other';
}

/** Running as the installed app (opened from the home screen, dock or Start menu), not in a browser tab. */
export function isStandalone(matches: (query: string) => boolean, iosStandalone?: boolean): boolean {
  if (iosStandalone) return true;
  return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some((m) => matches(`(display-mode: ${m})`));
}

/** How long "Not now" keeps the install card away. */
export const SNOOZE_DAYS = 30;

/** True if the install card was snoozed less than SNOOZE_DAYS ago. */
export function isSnoozed(snoozedAt: number | null, now: number): boolean {
  if (snoozedAt == null || !Number.isFinite(snoozedAt)) return false;
  return now - snoozedAt < SNOOZE_DAYS * 24 * 60 * 60 * 1000 && now >= snoozedAt;
}

/** Pages where a card at the top would get in the way (the game, the full-screen chat, webcam games, admin). */
export const NO_CARD_PAGES = new Set(['house', 'house-play', 'ask', 'ask-old', 'chess', 'hand-tracker', 'neighbours-admin', 'loma-desk']);
