# LvTS website: project notes (short handoff)

Add this file to the Claude Project so new chats start with the context and don't need it
re-explained. Last updated 8 December 2026.

## The business and the site
- LomaVata Tech Services (LvTS), Raiwai, Suva, Fiji. Phone 833 1088, WhatsApp +679 746 6941.
- Website: https://fijianblood.github.io/lvts (repo `fijianblood/lvts`). Copy on Cloudflare:
  https://lvts.lomavatatechfiji.workers.dev
- **The official LvTS website, not a portfolio.** Goal: rank well on Google and bring in work.
- Built with React + TypeScript + Vite. Pushing to `main` publishes it automatically.

## Owner rules (always follow)
- Keep **MediTrack** and **Loma**.
- No client sites, LinkedIn certificates, SEO tool or whiteboard on the site (removed on purpose).
- Loma's privacy note stays hidden behind the small "Privacy" link.
- Blog posts are approved by the owner before going live.
- Nothing is merged or published without the owner's OK.
- Never paste secrets (keys, passwords) in chat. Don't put the owner's email in the code.

## Pages
Home, Services, Loma (/loma/, was Ask LvTS), Rewards, Noqublox, Kids (Noqu Vuli + Little Chef),
LabVIEW Help, Neuron Lab (/neuron-lab/) + its guide (/neuron-lab/learn/), Free Tools, MediTrack,
Blog + one page per post. 17 pages in the sitemap.
Each page has its own Google title, description and link-preview image.

## AI learning path (Dec 2026)
- Four steps, easiest first, shown as a path bar under each page's hero and a "Next step" card at the bottom
  (`src/data/aiPath.ts`, `src/components/learn/LearnBits.tsx`): 1 Play = Neuron Lab, 2 Story = How AI learns,
  3 Deep dive 1 = blog post /blog/perceptron-to-backprop/, 4 Deep dive 2 = /blog/how-transformers-work/.
- Each step ends with a "Check yourself" quiz (`src/data/aiQuizzes.ts`). Dotted words open a one-line meaning
  card (`src/data/aiGlossary.ts`, `src/components/learn/Glossary.tsx`); the guide has a full "Words to know" list.
- The two deep dives come from the owner's "Perceptron to Transformer" notes, rewritten to match the Neuron Lab
  (inputs 0/1, dials −2 to 2, nudges of 0.1, 100 rounds). Maths sits behind "Show the maths"; research details
  behind "For the curious". No maths script is downloaded. Worked numbers (backprop, attention) are computed by
  `src/lib/deepDive.ts` and checked in `tests/site/learn.test.ts`.
- Interactive blog posts: set `interactive: true` and `minutes` in `src/data/blogPosts.ts` and put the page in
  `src/pages/posts/<slug>.tsx` (loaded only when opened). Markdown posts work as before.

## Neuron Lab (/neuron-lab/ and /neuron-lab/learn/)
- One artificial neuron (perceptron) visitors play with by hand, then teach AND, OR or NOT
  (XOR never finishes, on purpose). All in the browser: no sign-in, nothing sent anywhere.
- Maths in `src/lib/perceptron.ts` (learning rate 0.1, stops when all four are right or after
  100 rounds), tested in `tests/site/perceptron.test.ts`. Page: `src/pages/NeuronLabPage.tsx`,
  drawing: `src/components/neuron/NeuronDiagram.tsx`.
- Guide: `src/pages/NeuronLearnPage.tsx` (owner's learning notes, parts 1 to 7). Its worked
  example and chart are computed by the same code (`src/lib/neuronExamples.ts`).

## Services page (PS5 first)
- Top: PS5 overheating / loud / shutting down. Full teardown, deep dust clean, liquid metal,
  tested under load. Price quoted before starting (no fixed price shown, on purpose).
- Owner's bench video, then the owner's interactive **3D PS5 Repair Map** (original PS5 disc
  edition, steps and screw counts from iFixit, credited). The map loads only when tapped. On a
  computer the wheel scrolls the page and Ctrl + scroll zooms the model; phones and tablets open
  it as its own page.
- Then other services: PC & laptop repair (from FJD $25), Vitikart store setup, commercial gas
  ovens, website design.

## Loma (AI chat)
- Runs on Claude through the Cloudflare Worker `lvts-loma`. Visitors can attach photos, PDFs,
  Word, Excel, PowerPoint and text files (up to 50 MB each, kept 24 hours), and minimize the chat.
- One conversation is shared by the chat window and the Loma page (`LomaChatProvider`, `LomaChatPanel`), and is kept in the browser tab so it follows the visitor between pages and reloads. Sending a message or tapping Stop interrupts Loma.
- **A person can join** (merged at the owner's request, 24 Dec 2026): the visitor taps the headset, LvTS joins
  from `/loma-desk/` (not linked; same admin key as the Noqublox admin page). See `workers/loma/README.md`, "The desk".
  Tested in headless Chrome against a local copy of the server with a stand-in for Claude; phone alerts not tested on a real phone.
- **Stage 1, make it safe** (PR #79): shared answers off (nothing from one visitor's chat reaches another), 300 messages
  plus uploads a day per internet address (`workers/loma/src/limits.ts`), request logs off because they hold addresses.
  By hand after merging: run `supabase/migrations/002_lock_loma_conversations.sql` in the old Supabase project.
- **Stage 2, web and links** (`workers/loma/src/web.ts`): Loma searches the web and opens links, and lists the pages she looked
  at under the answer. Off in a chat once a file is shared. No SPX share prices until SPX and the Reserve Bank of Fiji
  answer. Off switch: `LOMA_WEB` in `workers/loma/wrangler.jsonc`.
- Describe it to visitors as an "AI assistant" (its brain is Claude by Anthropic).
- Plan: accounts (sign in by email link, owner-only to start), saved chats, memory, then files,
  then MediTrack in accounts, then customer accounts. The database setup is ready in
  `supabase/migrations/001_loma_accounts.sql`.

## Status right now
- **Merged and live (PR #58, at the owner's request):** Noqublox **Drive around Suva** (OpenStreetMap
  map of Suva to drive, street names, map and search, places to stay, photos), the **Monsta
  Autocare car wash**, and **buses to drive** (the Nasese bus, the Vatuwaqa bus (Central Transport),
  Shore Buses, Wainibokasi and the Sunbeam coach) with a **bus bay at Monsta Autocare** (new paint
  job or your own colours, name and plate). The bus companies' names and colours are redrawn by
  hand from the photos and skin templates sent; no photo or skin file is used. The Monsta
  Autocare and Sardar Complex pins were measured from the owner's Google Maps screenshots (still
  about 3 to 5 m out, so marked "about here"). Newer photos/videos: `src/game/suva/README.md` says how.
- **Merged at the owner's request (PR #59):** the **green Nasese bus in the hand-built Raiwai is
  drivable**; the **Monsta Autocare bus bay and its entrance are wider** (a bus up to 15 m long,
  2.6 m wide, 3.8 m high; the way in from Burerua Street is tested on the real map for three bus
  sizes); and **Raiwai and Suva are joined**: drive into the green RAIWAI gate on the real McFarlane
  Road and you carry on in the hand-built Raiwai, and drive out of either end of its McFarlane Road
  and you are back on the real one. Raiwai is a suburb of Suva (OpenStreetMap says so), but the
  hand-built Raiwai has no real coordinates, so it is joined at a chosen point, not laid over the
  map (`src/game/suva/raiwaiLink.ts`, `JOIN`; the owner can ask for it to be moved). Tested by unit
  tests and a driven round trip in headless Chromium on a local copy, not on a phone. The Nasese
  bus's plate is **MV 248**, the owner's choice, in the Fiji format (two letters, a space, three
  digits); the other buses have invented plates in the same format that the owner told me to
  pick (FG 417, KR 530, BW 762, RD 195), not real ones. The owner says all the bus companies
  agreed to their names, logos and colours being shown (said in chat, not seen in writing). The Nasese bus uses pose number 7, so the neighbourhood server
  (`workers/neighbourhood`) must be the new version: its "Deploy neighbourhood server" action runs
  when a change under that folder is merged to main (or run it by hand). An old server drops pose 7,
  so other players would see you standing instead of driving. Cars parked on McFarlane Road and
  the van were moved to make room for the bus.
- **Built, not merged yet (branch `claude/vigilant-darwin-965hgx`, waiting for the owner's OK):** **Suva is
  inside Raiwai.** The owner asked for Suva to be part of the Raiwai world, walked or driven like Loma Castle,
  not another page or control. In Explore mode the real Suva (OpenStreetMap) is now streamed into the
  hand-built Raiwai scene: walk or drive out of the west end of McFarlane Road and you carry on down the
  real road into Suva, same character, same controls, no loading screen. Real buildings are solid, the HUD
  shows the street and suburb, and the corner map and the big map (M) show the OpenStreetMap map of Suva
  out there. How it is placed: the hand-built Raiwai has no real coordinates, so it is put onto the real
  McFarlane Road (a turn and a shift, no stretching, both ends of its road on the real road; a choice, not a
  survey: `src/game/suva/raiwaiPlace.ts`). Inside the hand-built map nothing from OpenStreetMap is drawn;
  beyond its edge the real map is, flat (OpenStreetMap has no hills). Only the west end of the road leads
  out (the east end is the real road's dead end). The shared-world server's position clamp was widened
  (`WORLD_REACH`, 15 km), so **`workers/neighbourhood` must be redeployed on merge** (its action runs on
  merge to main). Tested by unit tests and in headless Chromium on a local copy (walking and driving out,
  the street pill, the big map); not tested on a phone, with the live shared world, or for speed on real
  graphics hardware. **Not moved yet:** the Monsta Autocare car wash, the bus bay and paint, map search,
  places to stay and photos are still only on the separate "Drive around Suva" screen, and the buses other
  than the Nasese bus aren't in the one world.
- **Noqublox shared world: collisions, one driver per vehicle, passengers** (on the branch
  `claude/vigilant-darwin-965hgx`, merged with "Suva inside Raiwai"): visitors can't walk through each
  other or through the cars, pickup and bus another visitor is driving, and a driven vehicle is stopped by
  a visitor standing in its way (`crowd.ts`, `collision.ts`, `engine.ts`). Only one visitor can drive a
  vehicle (the server decides, `busy`); others can ride along (blue car 1 seat, red car 1, pickup 3, bus
  11): E near a driven vehicle takes a seat, E gets out, and passengers are put out when the driver
  leaves. **`workers/neighbourhood` must be redeployed** (new messages `ride`/`busy`, `parked` in the
  welcome). (Not tried against an old server.) Tested by 21 new unit tests
  (`tests/house/crowd.test.ts`, `rides.test.ts`) and in headless Chromium with 2 to 4 pages joined to a
  local copy of the real server code (walkers both ways, a driven car stopped by a person and a person
  stopped by it, boarding the car and the bus, riding along, being put out, a late joiner, two players
  racing for one vehicle). **Not tested:** on a phone, with the live server or with real internet delay
  (on a slow link a person can briefly overlap a car), the pickup's 3 seats in the browser, or many people
  at once. Vehicles are only remembered in the server's memory. From outside the bus you can't see its
  passengers (dark solid windows).
- **Fixed and merged at the owner's request:** on the
  Cloudflare address (`lvts.lomavatatechfiji.workers.dev`) the Noqu Vuli, Little Chef and MediTrack
  games showed the LvTS home page instead of the game, for visitors who had been before. Cause:
  Cloudflare redirects `/kids/app.html` to `/kids/app` (no ".html"), and the service worker answers
  any address without a file extension with the home page. Fix: `vite.config.ts` now tells the service
  worker to leave every page in `public/` that ends in `.html` alone (built from the folder, so a new
  game page is covered without remembering this). GitHub Pages never redirected, so it was not hit.
  Tested in headless Chromium against Cloudflare's own asset server run locally (the old config
  fails the check, the new one passes); not tested on a phone. After it went live, a visitor may need
  to reload once or twice for the service worker to update.
- **Waiting for the owner's OK to merge** the branch `claude/zealous-einstein-livwpm`:
  PS5 Services page + video + 3D map (scroll fix included), smaller menu logo, Loma accounts
  database file. All tested on a local copy; not yet live.
- **Waiting for the owner:** a new Supabase project for Loma accounts. Send the Project URL and
  the public (anon/publishable) key in chat; anything secret goes through the secure form, not chat.
- Not decided yet: blog schedule and topics; free or paid Loma accounts.

## Ideas not started
- Drive Suva: all of Viti Levu (needs an OpenStreetMap extract made on a machine that can reach
  Geofabrik; steps in `tools/osm/README.md`); move the car wash, bus bay, map search and places to stay
  into the one Raiwai + Suva world and retire the separate Drive Suva screen.
- Shrink `payment-methods.png` (217 KB, loads on every page).
- Google Business Profile: right category, photos, real reviews. Re-submit the sitemap in
  Search Console after big changes.
