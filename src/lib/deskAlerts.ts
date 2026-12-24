// Phone alerts for LvTS at /loma-desk/ (Web Push, shown by public/desk-push.js).

const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Why alerts can't be switched on here, or ''. */
export function alertsProblem(): string {
  if (canPush()) return '';
  return /iPhone|iPad/.test(navigator.userAgent)
    ? 'For alerts on an iPhone: in Safari, tap Share, then Add to Home Screen, and open the desk from its new icon.'
    : 'This browser can’t show alerts. Chrome, Edge and Firefox can.';
}

/** The site's service worker, or null when this browser has none yet (it isn't there in `npm run dev`). */
async function worker(): Promise<ServiceWorkerRegistration | null> {
  if (!canPush()) return null;
  const wait = new Promise<null>((r) => window.setTimeout(() => r(null), 4000));
  return Promise.race([navigator.serviceWorker.ready, wait]);
}

export async function alertsOn(): Promise<boolean> {
  if (!canPush() || Notification.permission !== 'granted') return false;
  return !!(await (await worker())?.pushManager.getSubscription());
}

/** Asks for permission and returns this device's alert address for the server. */
export async function startAlerts(vapid: string): Promise<PushSubscriptionJSON> {
  if (!canPush()) throw new Error(alertsProblem());
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Alerts are blocked for this site. Allow notifications in your browser settings, then try again.');
  const reg = await worker();
  if (!reg) throw new Error('The site is still getting ready. Reload the page and try again.');
  const raw = atob(vapid.replace(/-/g, '+').replace(/_/g, '/'));
  const applicationServerKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  try {
    return (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })).toJSON();
  } catch {
    throw new Error('This device could not switch alerts on. Please try again.');
  }
}

export async function stopAlerts(): Promise<string> {
  const sub = await (await worker())?.pushManager.getSubscription();
  await sub?.unsubscribe();
  return sub?.endpoint ?? '';
}
