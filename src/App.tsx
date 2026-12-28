import { Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import './index.css';
import NavBar from './components/NavBar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ChatWidget from './components/ChatWidget';
import { InstallAppCard } from './components/InstallApp';
import { postById } from './data/blogPosts';
import { canonicalFor, ogImageFor, pageFromPath, routeById } from './data/routes';
import { BASE, hrefFor } from './links';
import { lazyPage } from './lib/lazyPage';
import { NOQUBLOX_HEAD } from './data/noqubloxApp';

// Every page but Home is fetched when someone opens it, so no one waits for pages they aren't looking at. (The build has
// each page's address fetch its file straight away: pageFiles in vite.config.ts.)
const ServicesPage = lazyPage(() => import('./pages/ServicesPage'));
const RewardsPage = lazyPage(() => import('./pages/RewardsPage'));
const ToolsPage = lazyPage(() => import('./pages/ToolsPage'));
const AskLvtsPage = lazyPage(() => import('./pages/AskLvtsPage'));
const MediTrackPage = lazyPage(() => import('./pages/MediTrackPage'));
const KidsPage = lazyPage(() => import('./pages/KidsPage'));
const LabviewPage = lazyPage(() => import('./pages/LabviewPage'));
const BlogPage = lazyPage(() => import('./pages/BlogPage'));
const BlogPostPage = lazyPage(() => import('./pages/BlogPostPage'));

// three.js is heavy, so the game (Noqublox) loads only when someone opens it.
const HouseHuntPage = lazyPage(() => import('./pages/HouseHuntPage'));
const NoqubloxPlayPage = lazyPage(() => import('./pages/NoqubloxPlayPage'));
// LvTS only (not linked anywhere): approve visitors' neighbourhood characters.
const NeighbourhoodAdminPage = lazyPage(() => import('./pages/NeighbourhoodAdminPage'));
// LvTS only (not linked anywhere): join the chat of a visitor who asked for a person.
const LomaDeskPage = lazyPage(() => import('./pages/LomaDeskPage'));
// Neuron Lab and its Learn page load only when someone opens them.
const NeuronLabPage = lazyPage(() => import('./pages/NeuronLabPage'));
const NeuronLearnPage = lazyPage(() => import('./pages/NeuronLearnPage'));
// The Hand Tracker (a webcam game) loads only when someone opens it.
// LvTS Chess (online games) too.
const ChessPage = lazyPage(() => import('./pages/ChessPage'));
const HandTrackerPage = lazyPage(() => import('./pages/HandTrackerPage'));

// Each page has its own address (/lvts/services/), listed in src/data/routes.ts.
// Links people already shared still use the old # addresses (/lvts/#services):
// move those to the page's real address.
function upgradeOldHashLink() {
  const id = window.location.hash.slice(1);
  if (id && routeById(id) && pageFromPath(window.location.pathname, BASE) === 'home') {
    window.history.replaceState(null, '', hrefFor(id));
  }
}

/** An old address that is now a tab of another page: the page's address, with ?tab=. */
function aliasTarget(id: string): { page: string; path: string } | null {
  const r = routeById(id);
  return r?.aliasOf ? { page: r.aliasOf, path: `${hrefFor(r.aliasOf)}${r.tab ? `?tab=${r.tab}` : ''}` } : null;
}

function currentPage(): string {
  const page = pageFromPath(window.location.pathname, BASE);
  const alias = page ? aliasTarget(page) : null;
  if (alias) {
    window.history.replaceState(null, '', alias.path);
    return alias.page;
  }
  if (page) return page;
  // Not one of the pages (an old or mistyped address): show the home page at the home address.
  window.history.replaceState(null, '', BASE);
  return 'home';
}

function setHeadAttr(selector: string, attr: string, value: string) {
  document.head.querySelector(selector)?.setAttribute(attr, value);
}

/** Keeps the tab title, description and canonical address in step with the page on screen. */
function applyPageHead(id: string) {
  const route = routeById(id);
  if (!route) return;
  const url = canonicalFor(id);
  document.title = route.title;
  setHeadAttr('meta[name="description"]', 'content', route.description);
  setHeadAttr('link[rel="canonical"]', 'href', url);
  setHeadAttr('meta[property="og:url"]', 'content', url);
  setHeadAttr('meta[property="og:title"]', 'content', route.title);
  setHeadAttr('meta[property="og:description"]', 'content', route.description);
  setHeadAttr('meta[name="twitter:title"]', 'content', route.title);
  setHeadAttr('meta[name="twitter:description"]', 'content', route.description);
  setHeadAttr('meta[property="og:image"]', 'content', ogImageFor(id));
  setHeadAttr('meta[name="twitter:image"]', 'content', ogImageFor(id));
  setHeadAttr('meta[property="og:image:alt"]', 'content', route.heading);
  let robots = document.head.querySelector('meta[name="robots"]');
  if (route.index === false) {
    if (!robots) {
      robots = document.createElement('meta');
      robots.setAttribute('name', 'robots');
      document.head.appendChild(robots);
    }
    robots.setAttribute('content', 'noindex');
  } else {
    robots?.remove();
  }
}

function PageLoading({ what }: { what: string }) {
  return <div style={{ padding: '160px 1.5rem', textAlign: 'center', color: '#64748b' }}>Loading {what}…</div>;
}

/** What the site's other pages have for the tags the game's page changes (someone may have opened the game's page first). */
const SITE_HEAD: Record<string, string> = {
  'link[rel="manifest"]': `${BASE}manifest.webmanifest`,
  'link[rel="apple-touch-icon"]': `${BASE}apple-touch-icon.png`,
  'meta[name="viewport"]': 'width=device-width, initial-scale=1.0',
};

/** Pages that are the whole window: no menu, footer or chat bubble. */
const SOLO_PAGES = new Set(['house-play']);

/** The menu icon to light up: blog posts light Blog, the Neuron Lab guide lights Neuron Lab. */
function menuPage(page: string): string {
  if (page.startsWith('post-')) return 'blog';
  if (page === 'neuron-learn') return 'neuron-lab';
  return page;
}

function renderPage(page: string, onNav: (p: string) => void) {
  switch (page) {
    case 'home':     return <HomePage     onNav={onNav} />;
    case 'services': return <ServicesPage />;
    case 'rewards':  return <RewardsPage />;
    case 'house':    return (
      <Suspense fallback={<div style={{ padding: '160px 1.5rem', textAlign: 'center', color: '#64748b' }}>Loading Noqublox…</div>}>
        <HouseHuntPage onNav={onNav} />
      </Suspense>
    );
    case 'house-play': return <NoqubloxPlayPage onNav={onNav} />;
    case 'kids':     return <KidsPage onNav={onNav} />;
    case 'little-chef': return <KidsPage onNav={onNav} />; // old address: currentPage opens the Kids tab
    case 'labview':  return <LabviewPage />;
    case 'tools':    return <ToolsPage />;
    case 'whiteboard': return <ToolsPage />; // removed page: its old address opens Free Tools
    case 'meditrack': return <MediTrackPage />;
    case 'seo':      return <ToolsPage />; // removed page, as above
    case 'ask':      return <AskLvtsPage />;
    case 'ask-old':  return <AskLvtsPage />; // old address: currentPage moves it to /loma/
    case 'neighbours-admin': return <Suspense fallback={null}><NeighbourhoodAdminPage /></Suspense>;
    case 'loma-desk': return <Suspense fallback={<PageLoading what="the desk" />}><LomaDeskPage /></Suspense>;
    case 'neuron-lab': return <Suspense fallback={<PageLoading what="Neuron Lab" />}><NeuronLabPage onNav={onNav} /></Suspense>;
    case 'neuron-learn': return <Suspense fallback={<PageLoading what="the guide" />}><NeuronLearnPage onNav={onNav} /></Suspense>;
    case 'chess': return <Suspense fallback={<PageLoading what="LvTS Chess" />}><ChessPage onNav={onNav} /></Suspense>;
    case 'hand-tracker': return <Suspense fallback={<PageLoading what="Hand Tracker" />}><HandTrackerPage onNav={onNav} /></Suspense>;
    case 'blog':     return <BlogPage onNav={onNav} />;
    default: {
      const post = postById(page);
      return post ? <BlogPostPage post={post} onNav={onNav} /> : null;
    }
  }
}

// Apple's UINavigationController easing curve — gives page swaps an iOS "push" feel.
const IOS_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export default function App() {
  const [page, setPage] = useState(() => {
    upgradeOldHashLink();
    return currentPage();
  });
  const reduceMotion = useReducedMotion();

  const navigate = useCallback((p: string) => {
    const alias = aliasTarget(p);
    const path = alias ? alias.path : hrefFor(p);
    if (`${window.location.pathname}${window.location.search}` !== path || window.location.hash) window.history.pushState(null, '', path);
    setPage(alias ? alias.page : p);
  }, []);

  // The browser's back and forward buttons (and someone typing an old # link).
  useEffect(() => {
    function onAddressChange() {
      upgradeOldHashLink();
      setPage(currentPage());
    }
    window.addEventListener('popstate', onAddressChange);
    window.addEventListener('hashchange', onAddressChange);
    return () => {
      window.removeEventListener('popstate', onAddressChange);
      window.removeEventListener('hashchange', onAddressChange);
    };
  }, []);

  useEffect(() => { applyPageHead(page); }, [page]);
  const solo = SOLO_PAGES.has(page);
  useEffect(() => { window.scrollTo(0, 0); }, [solo]);

  // the game's page is an app of its own on the Home Screen; the site's own tags go back when you leave it
  useEffect(() => {
    if (page !== 'house-play') return;
    const undo = NOQUBLOX_HEAD.map((h) => {
      const found = document.head.querySelector(h.find), el = found ?? document.createElement(h.tag), was = el.getAttribute(h.attr);
      if (!found) { el.setAttribute(...h.key); document.head.appendChild(el); }
      el.setAttribute(h.attr, h.value.replace(/^\.\//, BASE));
      return () => { if (!found) el.remove(); else if (was !== null) el.setAttribute(h.attr, SITE_HEAD[h.find] ?? was); };
    });
    return () => undo.forEach((u) => u());
  }, [page]);

  if (solo) return <main><Suspense fallback={<div className="solo-loading">Opening Noqublox…</div>}>{renderPage(page, navigate)}</Suspense></main>;

  return (
    <>
      <NavBar page={menuPage(page)} onNav={navigate} />
      {/* The page's main content (a "main" landmark, for screen readers). */}
      <main>
      <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
        <motion.div
          key={page}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, scale: 0.97, y: -12 }}
          transition={{ duration: 0.32, ease: IOS_EASE }}
        >
          <Suspense fallback={<PageLoading what="the page" />}>{renderPage(page, navigate)}</Suspense>
        </motion.div>
      </AnimatePresence>
      </main>
      <Footer />
      <ChatWidget page={page} />
      <InstallAppCard page={page} />
    </>
  );
}
