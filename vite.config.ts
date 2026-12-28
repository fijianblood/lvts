import { randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { VitePWA } from 'vite-plugin-pwa'
import { encodePrizeCodes } from './src/game/house/prizeCodec.ts'
import { SHOP_PROMOS, PROMO_CODE } from './src/game/house/promos.ts'
import { LISTED_ROUTES, ROUTES, SITE_URL, canonicalFor, ogImageFor, pathFor, type PageRoute } from './src/data/routes.ts'
import { NOQUBLOX_HEAD } from './src/data/noqubloxApp.ts'
import { BLOG_POSTS, type BlogPost } from './src/data/blogPosts.ts'

/**
 * The standalone pages in public/ (the Little Chef, Noqu Vuli and MediTrack games shown in frames, the
 * database-index poster...), as paths like "kids/app.html". Cloudflare answers "/kids/app.html" with a redirect
 * to "/kids/app", an address with no file extension, so the service worker needs to be told about these too
 * (see navigateFallbackDenylist below), or it hands back the site's own home page in place of the page.
 */
function standalonePages(dir = 'public', from = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name)
    if (e.isDirectory()) return standalonePages(full, from)
    return e.name.endsWith('.html') ? [full.slice(from.length + 1).split('\\').join('/')] : []
  })
}

/** Matches exactly this address, with or without a trailing slash or a query. */
const addressPattern = (path: string) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/?(?:\\?.*)?$`)

// Every page has a real address (/lvts/services/), and GitHub Pages only serves
// files that exist, so after the build this writes one HTML file per page
// (dist/services/index.html, ...) from dist/index.html. Each has the page's own
// title, description, canonical address and preview image for Google and link previews, and a
// heading, summary and links to every page inside #root, which the app replaces
// as soon as it starts. It also writes sitemap.xml (every page) and 404.html.
// The pages, their addresses and their wording are in src/data/routes.ts.
function pageFiles(base: string): Plugin {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const tag = (attr: 'name' | 'property', key: string) => new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`)
  function swap(html: string, re: RegExp, value: string, what: string) {
    if (!re.test(html)) throw new Error(`[pages] index.html has no ${what} to replace`)
    return html.replace(re, () => value)
  }
  const listed = LISTED_ROUTES
  const links = listed.map((r) => `<a href="${pathFor(r.id, base)}" style="color:#2563eb;margin:0 .5rem;white-space:nowrap">${esc(r.label)}</a>`).join(' ')
  const postOf = (r: PageRoute) => BLOG_POSTS.find((p) => `post-${p.slug}` === r.id)
  // A Markdown post's whole text, so search engines and AI assistants that don't run JavaScript can read it.
  const article = (p?: BlogPost) => !p || p.interactive ? '' :
    `<article style="text-align:left;line-height:1.8;margin:0 0 2rem">${renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, readFileSync(`src/blog/posts/${p.slug}.md`, 'utf8')))}</article>`
  // Details for Google (schema.org): the site's name on the home page, the article's on a blog post.
  const publisher = { '@type': 'Organization', name: 'LomaVata Tech Services', url: SITE_URL, logo: `${SITE_URL}logo.jpg` }
  function schemaFor(r: PageRoute) {
    const p = postOf(r)
    if (r.id === 'home') return { '@context': 'https://schema.org', '@type': 'WebSite', name: 'LomaVata Tech Services', alternateName: ['LvTS', 'LomaVata'], url: SITE_URL }
    if (p) return {
      '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date,
      image: ogImageFor(r.id), mainEntityOfPage: canonicalFor(r.id), author: { '@type': 'Person', name: p.author }, publisher,
    }
    return null
  }
  const body = (heading: string, text: string, more = '') =>
    `<div style="max-width:760px;margin:0 auto;padding:120px 24px 60px;text-align:center;font-family:'Space Grotesk',system-ui,sans-serif;color:#0f172a">` +
    `<h1 style="font-family:'Syne',system-ui,sans-serif;font-size:clamp(1.6rem,4vw,2.3rem);line-height:1.2;margin:0 0 1rem">${esc(heading)}</h1>` +
    `<p style="color:#475569;line-height:1.7;margin:0 0 1.5rem">${esc(text)}</p>${more}` +
    `<nav aria-label="Pages" style="font-size:.9rem;line-height:2.2">${links}</nav></div>`

  function pageHtml(shell: string, r: PageRoute) {
    const url = canonicalFor(r.id)
    let html = shell
    html = swap(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(r.title)}</title>`, 'title')
    html = swap(html, tag('name', 'description'), `<meta name="description" content="${esc(r.description)}" />`, 'description')
    html = swap(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`, 'canonical link')
    html = swap(html, tag('property', 'og:url'), `<meta property="og:url" content="${url}" />`, 'og:url')
    html = swap(html, tag('property', 'og:title'), `<meta property="og:title" content="${esc(r.title)}" />`, 'og:title')
    html = swap(html, tag('property', 'og:description'), `<meta property="og:description" content="${esc(r.description)}" />`, 'og:description')
    html = swap(html, tag('name', 'twitter:title'), `<meta name="twitter:title" content="${esc(r.title)}" />`, 'twitter:title')
    html = swap(html, tag('name', 'twitter:description'), `<meta name="twitter:description" content="${esc(r.description)}" />`, 'twitter:description')
    // Each page's own preview image (public/og/<id>.jpg), so a shared link shows that page.
    const img = ogImageFor(r.id)
    html = swap(html, tag('property', 'og:image'), `<meta property="og:image" content="${img}" />`, 'og:image')
    html = swap(html, tag('property', 'og:image:alt'), `<meta property="og:image:alt" content="${esc(r.heading)}" />`, 'og:image:alt')
    html = swap(html, tag('name', 'twitter:image'), `<meta name="twitter:image" content="${img}" />`, 'twitter:image')
    // The desk installs as its own app (public/desk.webmanifest), so a tapped alert opens the desk.
    if (r.id === 'loma-desk') html = swap(html, /<link rel="manifest" href="[^"]*"/, `<link rel="manifest" href="${base}desk.webmanifest"`, 'manifest link')
    // The game's page installs as an app of its own too, "Noqublox", which opens with no browser bars.
    if (r.id === 'house-play') {
      for (const h of NOQUBLOX_HEAD) {
        const line = `<${h.tag} ${h.key[0]}="${h.key[1]}" ${h.attr}="${h.value.replace(/^\.\//, base)}" />`
        const re = new RegExp(`<${h.tag} ${h.key[0]}="${h.key[1]}"[^>]*>`)
        html = re.test(html) ? html.replace(re, () => line) : html.replace('</title>', () => `</title>\n    ${line}`)
      }
    }
    if (r.index === false) html = html.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />')
    const schema = schemaFor(r)
    if (schema) html = html.replace('</head>', () => `  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>\n  </head>`)
    return swap(html, /<div id="root"><\/div>/, `<div id="root">${body(r.heading, r.description, article(postOf(r)))}</div>`, '<div id="root">')
  }

  return {
    name: 'lvts-page-files',
    apply: 'build',
    writeBundle(options, bundle) {
      // Each page's address fetches that page's own code straight away, rather than after the main file has run and asked for it.
      const app = readFileSync('src/App.tsx', 'utf8')
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk')
      const entry = chunks.find((c) => c.isEntry)
      const preload = (id: string) => {
        const name = id.startsWith('post-') ? 'BlogPostPage' : app.match(new RegExp(`case '${id}':[^<]*(?:<Suspense[^\\n]*?>\\s*)?[^\\n]*?<(\\w+Page)\\b`))?.[1]
        const own = name && chunks.find((c) => c.facadeModuleId?.endsWith(`/src/pages/${name}.tsx`))
        if (!own || own === entry) return ''
        const files = [own.fileName, ...own.imports].filter((f) => f !== entry?.fileName && !entry?.imports.includes(f))
        return [...files.map((f) => `    <link rel="modulepreload" crossorigin href="${base}${f}" />`),
          ...[...(own.viteMetadata?.importedCss ?? [])].map((f) => `    <link rel="stylesheet" crossorigin href="${base}${f}" />`)].join('\n')
      }
      const out = options.dir ?? 'dist'
      const shell = readFileSync(join(out, 'index.html'), 'utf8')
      for (const r of ROUTES) {
        const dir = r.slug ? join(out, r.slug) : out
        mkdirSync(dir, { recursive: true })
        const links = r.id === 'home' ? '' : preload(r.id)
        writeFileSync(join(dir, 'index.html'), links ? pageHtml(shell, r).replace('</head>', () => `${links}\n  </head>`) : pageHtml(shell, r))
      }
      // GitHub Pages sends this (with a "not found" status) for any address that isn't a page.
      // The app then shows the home page.
      let notFound = swap(shell, /<title>[\s\S]*?<\/title>/, '<title>Page not found | LomaVata Tech Services</title>\n    <meta name="robots" content="noindex" />', 'title')
      notFound = swap(notFound, /<link rel="canonical" href="[^"]*"\s*\/?>/, '', 'canonical link')
      notFound = swap(notFound, /<div id="root"><\/div>/, `<div id="root">${body('Page not found', "That page isn't here any more. Try one of these:")}</div>`, '<div id="root">')
      writeFileSync(join(out, '404.html'), notFound)
      // Read by src/lib/newAddress.ts, to know that this address is up and built for its own root.
      writeFileSync(join(out, 'site.json'), JSON.stringify({ base }))
      const urls = listed.map((r) => {
        const date = postOf(r)?.date
        return `  <url>\n    <loc>${canonicalFor(r.id)}</loc>\n${date ? `    <lastmod>${date}</lastmod>\n` : ''}  </url>`
      }).join('\n')
      writeFileSync(join(out, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Written by the build from src/data/routes.ts. Submit it in Google Search Console. -->\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
      console.log(`[pages] wrote ${ROUTES.length} page files, 404.html and sitemap.xml (${listed.length} addresses)`)
    },
  }
}

export default defineConfig(({ mode }) => {
  // The site is hosted in two places from this repo:
  //  - GitHub Pages (.github/workflows/deploy.yml) serves it at fijianblood.github.io/lvts/, or at the
  //    root of its own domain once one is set in the repo's Pages settings. The workflow passes SITE_BASE.
  //  - Cloudflare Workers Builds (wrangler.jsonc) serves it at the root of its address.
  // Workers Builds sets WORKERS_CI=1, so the build picks the right base path by itself.
  const base = process.env.WORKERS_CI === '1' ? '/' : process.env.SITE_BASE || '/lvts/'
  console.log(`[site] base path: ${base}${process.env.WORKERS_CI === '1' ? ' (Cloudflare)' : ' (GitHub Pages)'}`)

  // Noqublox prize codes come from the HOUSE_PRIZE_CODES secret (GitHub Actions)
  // or .env.local, never from the repo. They are scrambled with a fresh salt on
  // every build. See src/game/house/prizeCodec.ts.
  const env = loadEnv(mode, process.cwd(), '')
  const rawCodes = process.env.HOUSE_PRIZE_CODES ?? env.HOUSE_PRIZE_CODES
  const { bundle: housePrize, warnings } = encodePrizeCodes(rawCodes, randomBytes(12).toString('hex'))
  for (const w of warnings) console.warn(`[house-hunt] ${w}`)
  console.log(`[house-hunt] ${housePrize.entries.length} prize code(s) loaded${housePrize.until ? `, contest ends ${housePrize.until}` : ''}`)
  // The hidden reward cards in Damodar City's Digicel and Vodafone shops: 8-digit codes from
  // DIGICEL_PROMO_CODES and VODAFONE_PROMO_CODES, the same format and scrambling (see promos.ts).
  const shopPromos = Object.fromEntries(SHOP_PROMOS.map((p) => {
    const { bundle, warnings: w } = encodePrizeCodes(process.env[p.secret] ?? env[p.secret], randomBytes(12).toString('hex'), PROMO_CODE)
    for (const msg of w) console.warn(`[house-hunt] ${p.secret}: ${msg}`)
    console.log(`[house-hunt] ${p.shop} reward: ${bundle.entries.length} code(s) loaded${bundle.until ? `, ends ${bundle.until}` : ''}`)
    return [p.id, bundle]
  }))
  // The neighbourhood server (workers/neighbourhood). Set NEIGHBOURHOOD_API to change it, or to 'off' for none.
  const hoodRaw = process.env.NEIGHBOURHOOD_API ?? env.NEIGHBOURHOOD_API
  const hood = hoodRaw === 'off' ? '' : hoodRaw || 'https://lvts-neighbourhood.lomavatatechfiji.workers.dev'
  console.log(`[house-hunt] neighbourhood server: ${hood || 'off'}`)
  // The online chess server (workers/chess). Set CHESS_API to change it (e.g. http://localhost:8787 to test).
  const chess = process.env.CHESS_API ?? env.CHESS_API ?? 'https://lvts-chess.lomavatatechfiji.workers.dev'
  console.log(`[chess] server: ${chess}`)

  return {
    base,
    define: {
      __HOUSE_PRIZE__: JSON.stringify(housePrize),
      __SHOP_PROMOS__: JSON.stringify(shopPromos),
      __NEIGHBOURHOOD_API__: JSON.stringify(hood),
      __CHESS_API__: JSON.stringify(chess),
    },
    plugins: [
      react(),
      tailwindcss(),
      pageFiles(base),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        // The browser fetches the maskable icons itself when someone installs, so they aren't
        // added to the offline cache every visitor downloads (globPatterns below lists what is).
        includeManifestIcons: false,
        // The "LvTS app": what people get when they install the site (the Install button in
        // src/components/InstallApp.tsx). Icons are made by tools/app-icon (see its render.py);
        // the screenshots in public/app/ by tools/app-icon/screenshots.py. Re-run both after a redesign.
        manifest: {
          // Keep id the same as the old start_url, so anyone who already installed it keeps the same app.
          id: base,
          name: 'LomaVata Tech Services',
          short_name: 'LvTS',
          description: 'PS5 & PC repair, websites and free AI tech help from LvTS in Raiwai, Suva, Fiji. Chat with Loma, play Noqublox and use the free tools.',
          lang: 'en',
          dir: 'ltr',
          categories: ['business', 'utilities', 'education'],
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          start_url: base,
          scope: base,
          // Opening the app again brings back the window that's already open.
          launch_handler: { client_mode: ['navigate-existing', 'auto'] },
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            // Full-bleed versions for Android, which crops icons to a circle or rounded shape.
            { src: 'pwa-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          // Long-press the app icon (Android) or right-click it (Windows) to jump straight to these.
          shortcuts: [
            { name: 'Ask Loma', short_name: 'Loma', description: 'Free AI tech help chat', url: pathFor('ask', base) },
            { name: 'PS5 & PC repair', short_name: 'Repairs', description: 'Services and repair quotes', url: pathFor('services', base) },
            { name: 'Play Noqublox', short_name: 'Noqublox', description: 'Explore Raiwai, Suva in 3D', url: pathFor('house-play', base) },
            { name: 'Free Tools', short_name: 'Tools', description: 'Image to PDF, PDF merge, photo sketch', url: pathFor('tools', base) },
          ],
          // Shown in the install dialog on Android ("narrow") and computers ("wide").
          screenshots: [
            { src: 'app/screen-home-phone.webp', sizes: '1080x1920', type: 'image/webp', form_factor: 'narrow', label: 'LvTS home: the 3D workshop in Raiwai' },
            { src: 'app/screen-services-phone.webp', sizes: '1080x1920', type: 'image/webp', form_factor: 'narrow', label: 'PS5 and PC repair in Suva' },
            { src: 'app/screen-loma-phone.webp', sizes: '1080x1920', type: 'image/webp', form_factor: 'narrow', label: 'Loma, the free AI tech help chat' },
            { src: 'app/screen-home-wide.webp', sizes: '1920x1080', type: 'image/webp', form_factor: 'wide', label: 'LvTS home on a computer' },
            { src: 'app/screen-services-wide.webp', sizes: '1920x1080', type: 'image/webp', form_factor: 'wide', label: 'PS5 and PC repair on a computer' },
          ],
        },
        workbox: {
          // Phone alerts for the desk (only LvTS's own devices ever get them).
          importScripts: ['desk-push.js'],
          // Precache only the true app shell: the eagerly-loaded entry JS/CSS,
          // the HTML shell, and small icons. ToolsPage's heavy dynamic imports
          // (heic2any, jspdf, html2canvas) and all photos/videos are NOT
          // precached — they're cached lazily via runtimeCaching below the
          // first time they're actually requested, so a first-time visitor
          // isn't forced to download megabytes of code/media they never use.
          globPatterns: ['index.html', 'favicon.png', 'pwa-192.png', 'pwa-512.png', 'apple-touch-icon.png', 'assets/index-*.js', 'assets/index-*.css', 'assets/{rolldown-runtime,jsx-runtime,createLucideIcon,loader-circle}-*.js'],
          navigateFallback: `${base}index.html`,
          // Don't hijack direct navigations to real static files (images, videos,
          // pdfs, etc — anything with a file extension) — only fall back to the
          // SPA shell for actual app routes. Without this, clicking a
          // target="_blank" link straight to e.g. /lvts/rammap.png gets
          // intercepted as a navigation and incorrectly redirected to index.html.
          // The same goes for the standalone pages, at the address Cloudflare redirects them to (no ".html").
          // The desk page and the game's own page come from the server too, because each has its own manifest.
          navigateFallbackDenylist: [/\.[a-zA-Z0-9]{2,5}$/, addressPattern(`${base}loma-desk`), addressPattern(`${base}noqublox/play`), ...standalonePages().map((f) => addressPattern(base + f.replace(/\.html$/, '')))],
          runtimeCaching: [
            {
              // Any other hashed JS/CSS chunk (dynamic imports like jspdf,
              // heic2any, html2canvas) — filenames are content-hashed so it's
              // safe to cache forever once actually fetched.
              urlPattern: ({ url, request }) => (request.destination === 'script' || request.destination === 'style') && url.pathname.includes('/assets/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'lvts-assets',
                expiration: { maxEntries: 90, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: 'lvts-images',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'video',
              handler: 'CacheFirst',
              options: {
                cacheName: 'lvts-videos',
                expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
                rangeRequests: true,
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'google-fonts-stylesheets' },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
          ],
        },
      }),
    ],
  }
})
