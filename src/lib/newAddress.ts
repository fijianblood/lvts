// Moves people from the old address (fijianblood.github.io/lvts/) to lomavata.com.fj.
//
// GitHub redirects the old address once the domain is set, but anyone who has visited
// before has the old site saved by its service worker (vite-plugin-pwa), which would keep
// opening that saved copy and never see the redirect. So the site checks for itself.
// Until the new address is up, the check fails quietly and nothing changes.

export const OLD_HOST = 'fijianblood.github.io';
export const NEW_ORIGIN = 'https://lomavata.com.fj';
const OLD_BASE = '/lvts/';

/** The same page at the new address, or null when this isn't the old address. */
export function newAddressFor(href: string): string | null {
  const url = new URL(href);
  if (url.hostname !== OLD_HOST || !`${url.pathname}/`.startsWith(OLD_BASE)) return null;
  return `${NEW_ORIGIN}/${url.pathname.slice(OLD_BASE.length)}${url.search}${url.hash}`;
}

export async function moveToNewAddress(): Promise<void> {
  const target = newAddressFor(window.location.href);
  if (!target) return;
  try {
    const res = await fetch(`${NEW_ORIGIN}/site.json`, { cache: 'no-store' });
    // Only once the new address has a build made for it (vite.config.ts writes site.json).
    if (!res.ok || (await res.json()).base !== '/') return;
    const saved = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(saved.filter((r) => new URL(r.scope).pathname === OLD_BASE).map((r) => r.unregister()));
    window.location.replace(target);
  } catch {
    // Not up yet, or offline: stay here.
  }
}
