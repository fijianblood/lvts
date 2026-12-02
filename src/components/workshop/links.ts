// Where a Workshop thing links to. Kept apart from the 3D code so the plain
// text links under the scene can use it without loading three.js.
import { hrefFor } from '../../links';
import { CONTACT } from '../../data/contact';
import type { WorkshopSpot } from './spots';

/** The real address behind a Workshop thing (a page on this site, or WhatsApp). */
export function spotHref(spot: WorkshopSpot): string {
  const a = spot.action;
  if (a.kind === 'page') return `${hrefFor(a.page)}${a.section ? `#${a.section}` : ''}`;
  return `${CONTACT.whatsappUrl}?text=${encodeURIComponent(a.message)}`;
}

/** Opens a page on this site without reloading, then scrolls to the section if there is one. */
export function followSpot(spot: WorkshopSpot, onNav: (page: string) => void) {
  const a = spot.action;
  if (a.kind !== 'page') return;
  onNav(a.page);
  const section = a.section;
  if (!section) return;
  // The new page appears after the page-change animation, so wait for the section.
  const started = performance.now();
  const look = () => {
    const el = document.getElementById(section);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (performance.now() - started < 3000) setTimeout(look, 120);
  };
  setTimeout(look, 120);
}
