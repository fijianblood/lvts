import { lazy, type ComponentType } from 'react';

const KEY = 'lvts-reloaded-for-update';
/**
 * A page that's fetched only when someone opens it. If its file is gone (the site was updated while this tab was open, and
 * the new version's files have new names), the page is loaded afresh, once, to get the new version.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const page = await load();
      try { sessionStorage.removeItem(KEY); } catch { /* private window */ }
      return page;
    } catch (err) {
      let again = false;
      try { again = navigator.onLine && !sessionStorage.getItem(KEY); if (again) sessionStorage.setItem(KEY, '1'); } catch { again = false; }
      if (!again) throw err;
      window.location.reload();
      return new Promise<{ default: T }>(() => { /* the page is reloading */ });
    }
  });
}
