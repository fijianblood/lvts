# LvTS website roadmap

The plan for fijianblood.github.io/lvts, kept here so any future work session
can pick up where the last one stopped. Update it when a step is done or the
plan changes.

Last updated: 7 December 2026.

## Where the site is now

- **This is the official LomaVata Tech Services website, not a portfolio.**
- **Services page = PS5 service first** (`src/components/Ps5Service.tsx`): bench video
  (`public/services/ps5-service.mp4`), signs, what's included, liquid metal, questions to ask,
  then the owner's interactive 3D **PS5 Repair Map** (`public/services/ps5-repair-map.html`,
  three.js 0.147 from jsDelivr, noindex). The map loads only on tap; embedded on desktop it never
  scrolls inside and the wheel scrolls the page (Ctrl + scroll zooms); phones and touch tablets
  open it as its own page. Then PC repair, Vitikart, gas ovens, Website Design. No PS5 price on
  purpose ("quoted before we start").
- **Pages (17 in Google):** Home, Services (with a Website Design section),
  Loma (was Ask LvTS, at /loma/), Rewards, Noqublox, Kids (Noqu Vuli + Little Chef), LabVIEW Help,
  Neuron Lab (/neuron-lab/, one neuron that learns) and its guide (/neuron-lab/learn/), the first two
  steps of the AI learning path (steps 3 and 4 are the two interactive deep-dive blog posts),
  Free Tools (image to PDF, PDF merge, photo sketch, and the LvTS YouTube Downloader: the site
  card copies an "LvTS link" (`?lvts=<quality>[-drive]`, `src/lib/ytLink.ts`) and opens
  `public/colab/LvTS_YouTube_Downloader.ipynb` in Colab, which sends the file straight to the
  visitor's device and deletes it from Colab), MediTrack,
  Blog, and one page per blog post.
- **Noqublox: Drive around Suva** (merged, PR #58): a drivable 3D map of Suva from OpenStreetMap
  (`src/game/suva/`, data in `public/osm/suva/` built by `tools/osm/`), with street names, map and
  search, places to stay, photos of the Sardar Complex side street, the playable Monsta Autocare car
  wash, and buses to drive (Nasese, Vatuwaqa, Shore Buses, Wainibokasi, Sunbeam coach) with a paint
  bay at Monsta Autocare. Viti Levu is next, via an OpenStreetMap extract.
- **Noqublox: Nasese bus in Raiwai, wider bus bay, Raiwai joined to Suva** (merged, PR #59): the green
  bus in the hand-built Raiwai is drivable (pose number 7: needs the current `workers/neighbourhood`
  deployed), the bus bay and its entrance fit any bus up to 15 m, and gates join the hand-built
  McFarlane Road to the real one in Drive Suva. Plates are invented in the Fiji format (MV 248 on
  the Nasese bus is the owner's choice, the rest were picked on the owner's say-so); swap in real
  ones any time in `LIVERIES` (`src/game/suva/buses.ts`).
- **Noqublox: Suva inside Raiwai** (on the branch `claude/vigilant-darwin-965hgx`, not merged): in Explore
  mode the real Suva (OpenStreetMap tiles) is streamed into the hand-built Raiwai scene, so you walk or
  drive out of the west end of McFarlane Road and carry on down the real one, with the same character and
  controls (`src/game/suva/raiwaiPlace.ts`, `engine.ts`). Real buildings are solid; the HUD names the street;
  the corner map and the big map show Suva out there. The hand-built Raiwai is put onto the real road (a
  chosen placement, not a survey). The shared-world server clamp is widened (`WORLD_REACH`), so
  `workers/neighbourhood` must be redeployed. Still on the separate Drive Suva screen: the car wash, the bus
  bay, map search and places to stay; moving them into the one world and retiring that screen is next.
- **Noqublox shared world: collisions and riding together** (on the same branch, not merged yet): visitors
  collide with each other and with the vehicles others drive, one driver per vehicle, and others can ride
  along as passengers (blue car 1, red car 1, pickup 3, bus 11). Needs `workers/neighbourhood`
  redeployed. Not done: seeing passengers through the bus's windows, saving where vehicles were left
  (they are only in the server's memory), and a test on a phone / the live server.
- **Old addresses still work:** `/little-chef/` opens its tab on Kids; the
  removed `/whiteboard/` and `/seo-tools/` open Free Tools (`aliasOf` in
  `src/data/routes.ts`).
- **Every page has its own link-preview image** in `public/og/`, made by
  `python3 tools/og/make_og.py`. Run it after adding a page or blog post.
- **Blog:** posts are Markdown in `src/blog/posts/`, listed in
  `src/data/blogPosts.ts`. Each gets its own address and sitemap entry.
- **Loma (chat):** Cloudflare Worker `lvts-loma` calling Claude, now kept in
  `workers/loma/` and deployed by `.github/workflows/loma-server.yml`; key stored
  as the Worker secret `ANTHROPIC_API_KEY`. Visitors can attach photos, PDFs,
  Word/Excel/PowerPoint and text files (up to 50 MB each, stored in Claude's Files
  API for 24 hours), and minimize the chat. The privacy note is behind a small
  "Privacy" link under the message box. Shared answers
  (Supabase `loma_conversations`) were turned off in December 2026: Loma remembers only the
  current chat, and nothing is saved or shared between visitors.

## Noqublox: the kids' ideas (13 Dec 2026)

Kahaani, Yash, Maanvi and Zane gave 31 ideas by voice; the owner gave the green light to build them in stages, each stage waiting for his OK. The full list is in the claude.ai project (noqublox-kids-ideas-2026-12-13.md).

- **Stage 1 (before Christmas):** Christmas tree and decorations at Damodar City (1 Dec to 6 Jan), "get me out" 🆘 button and wedged cars can drive out, touch buttons no longer overlap on short screens, round arena (no invisible wall), Malvin almost bald, white pickup and Fiji truck. The floating building was the masjid (fixed in stage 2).
- **Stage 2:** swimming in the pool, 62 riddles that change (wrong answer = new riddle after 15 s, each solve +1 star), six more chores, sleeping in a bed at night, passenger seats fixed (position sent before asking), four seats in the pickups' tray, the masjid on the ground with its prayer hall open. Sea swimming moved to stage 4: past the beach the game is the real Suva map, so its houses would stand in the water.
- **Stage 3:** the Hindu temple's hall and the church open inside (the masjid opened in stage 2); the arena open through four doorways with stands and a court; Noqu Burger at the west end of the shops; star shops (Jack's of Fiji: sunglasses, hibiscus, sun hat, backpack; R.C. Manubhai: gold rims, spoiler, roof light bar, neon underglow), paid from unspent stars, so places stay open; family characters stroll near their spot and greet you by name. The star-shop items show on your own screen only.
- **Stage 4:** build plots 12 m across (30 studs, 28 layers high; old builds still fit) moved to open ground west of the house; number plates, wing mirrors, exhausts and door handles on the cars; Zane's two supercars at Damodar City (our own design, no makes); a car radio with three stations of tunes made in code (no real songs; tap 📻 or press R); the bus you decorate at Monsta Autocare in Drive Suva is the bus you drive in Noqublox (kept on the device); fix-it jobs (a parked car breaks down now and then, and at night the power can go at home: fix the engine or pull-start the generator in the back yard, +2 ⭐ each); two dogs at home (Bingo and Snowy) and Noqu Zoo (lions, giraffes, elephants, zebras and a fish tank) south of the west end of the shops; a HARD course on from the Hop & Climb finish to a gold trophy (+3 ⭐ once a visit), with the easy course kept. Sea swimming moved to stage 5: the sea lies past the edge of the hand-built map.
- **Stage 5:** sea swimming at Raiwai Beach (a lagoon inside the reef, west of the arena: shallow off the sand, deep by the buoys, fish; no driving in); Damodar City's seven waiting units opened as shops with our own names (Toy Lagoon, Coral Shoes, Bula Books, Reef Sports, Sweet Treats, LvTS Tech Corner, Island Threads) and Garden City's units signed; Damodar Cinemas' Screen 1 behind the lobby (seats, a big screen playing our own 30-second cartoon, "The Brick Canoe"); the real Suva's houses now have hipped iron roofs, windows and a front door, and its bigger buildings windows on every floor; the sister's house on Ratu Sukuna Road (number 123, never the real one), about 170 m from the Laucala Bay Road corner, until the owner says exactly where it stands.
- **Stage 6:** Navua town: True Mart and True Kids (indoor play place: slides, swings, ball pit, trampolines). Photos of both would help.

## Owner decisions on record

- **Keep MediTrack** in the menu and in Google. It will store records in
  accounts once the database exists (below).
- **Keep Loma (formerly Ask LvTS).** It will grow into the accounts platform (below).
- LinkedIn certificates were removed from the site on purpose.
- The SEO tool, the Whiteboard and the client-site portfolio were removed on purpose.
  Don't add client sites to the website.
- Blog posts are reviewed and approved by the owner before going live.

## Next: accounts, memory and uploads (Loma, then MediTrack)

Goal: people sign in on the Loma page; Loma remembers each person; they can upload
photos, PDFs, documents and videos; LvTS can later host accounts for customers.

Proposed stack (services already in use):

| Part | Service | Notes |
|---|---|---|
| Sign-in and database | Supabase | Free plan to start; Pro about US$25/month when needed |
| Files and videos | Cloudflare R2 | 10 GB free/month, no charge for downloads |
| AI | `lvts-loma` Worker (Claude) | Per-account limits so costs can't run away |

Steps:

1. **Lock down security first.** The site no longer uses `loma_conversations`.
   Run `supabase/migrations/002_lock_loma_conversations.sql` in Supabase to close the
   old table to the public before any personal data goes in.
2. **Accounts and memory:** sign-in (email and/or Google), saved chats, saved
   facts per person.
3. **Photos and PDFs:** private per account; Loma can read them.
4. **Videos and any file type:** per-account gallery with storage limits.
5. **MediTrack in accounts:** strictest privacy (owner-only, nothing shared
   with Loma unless the person chooses), with a clear privacy note.
6. **Hosting accounts for customers:** possibly paid plans.

Before opening to the public: privacy policy and terms, malware checks on
uploads, a way to report content, storage and message limits, and backups.

Decided (15 Nov 2026): accounts for the owner only at first, to test; sign in
with an email link; a new Supabase project (the owner is creating it). The
database setup is ready in `supabase/migrations/001_loma_accounts.sql`
(sign-ups limited to `allowed_emails`, owner-only row level security on every
table).

Open questions for the owner:

- Who gets accounts first (owner only, customers, everyone)?
- Sign-in with email, Google, or both?
- Free, paid, or free with paid upgrades?

## Blog plan

- 2 to 3 original posts a week on tech that matters in Fiji and the Pacific:
  scams, security, Windows fixes, internet and mobile, AI, small-business tech.
- Each post: our own words, original sources linked, what it means locally,
  how LvTS can help. No copying news articles; no mass-produced posts.
- Option: a scheduled task drafts posts and opens a pull request for the owner
  to approve. Waiting on the owner for frequency and topics to avoid.

## Google and growth

- Re-submit `https://fijianblood.github.io/lvts/sitemap.xml` in Search Console
  after big changes.
- Google Business Profile: right category, photos, real customer reviews.
- Links from other Fiji websites (clients, partners, directories).
