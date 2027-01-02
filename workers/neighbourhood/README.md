# LvTS Neighbourhood server

Keeps the characters visitors make in Noqublox's character creator, so
they stay in the neighbourhood for everyone, and runs the **shared world**:
everyone exploring at the same time sees each other walk around and can chat.
A Cloudflare Worker with one Durable Object, which keeps the characters,
reports and bans in its own SQLite database and holds the players' WebSockets.
It runs on Cloudflare's free Workers plan.

- New characters wait for approval; nobody else sees them until LvTS approves
  them on the site's hidden admin page: `https://lomavata.com.fj/neighbours-admin/`.
- Names are first names or nicknames only: 2–16 letters, no numbers, links or
  symbols. Looks are picked from fixed lists, so nothing else a visitor types is stored.
- The creator gets a secret key (kept on their device) to change or delete
  their character. Changing the name sends it back for approval.
- At most 3 new characters per visitor per day (visitors are told apart by a
  salted hash of their IP address; the address itself is never stored), and no
  new ones while 300 are waiting.
- Only the Noqublox site (and local development) can call it from a browser.

### Player accounts

`src/accounts.ts` (the rules) and the `Accounts` Durable Object in `src/index.ts` (its own SQLite database).
The game's side is `src/game/house/account.ts` and `AccountCard.tsx`.

- Sign up with a player name (first name or nickname) and a tick that a grown-up said yes. No email, age, phone
  or full name. The server makes a secret code (four words and a number); name + code sign in on any device.
- Kept: the name, a hash of the code, when they signed up and last played, stars by Fiji day, and the game's saved
  things (`SAVE_KEYS`: clothes, pets, best times, today's riddles, own character, painted bus). Not builds.
- Stars: the game sends what was done, the server decides what it's worth (`STAR_VALUES`; a test keeps it the same
  as the game's numbers), counts it once, and adds it to that day. Stars from before signing up are kept apart
  (`carried`). **It can't prove the chore was really done**, because the game runs on the player's device. Check the
  days on the admin page before paying a prize.
- A lost code can't be looked up: LvTS makes a new one on the admin page. A player can change it or delete the account.
- Offline, stars wait on the device (up to 7 days keep their own day). Two devices' progress is merged.
- The star prize (`PRIZE`, `prizeOf`): 10,000 counted stars within 6 months of signing up, at most 100 a day.
  **One phone, for the first to get there.** Progress is worked out from the stars by day; who reached it, and when the
  server counted it, is kept in `racers`. On the admin page LvTS says "They won" (the prize is over for everyone) or
  "Stars aren't real" (the next one is first). Players never see each other's names.
- Limits: 40 new accounts and 100 wrong codes a day per internet connection, 10 devices per account, 1,000 stars a day.

### The shared world

- Explore mode only: the hunt (and its prize) stays a game you play on your own.
- Up to 40 players at once; anyone after that explores on their own and the
  game tries again a minute later. Positions go out about 6 times a second.
- **Vehicles are shared.** Each of the four vehicles (blue car, red car, pickup,
  Nasese bus) has **one driver at a time**: if two players get in at once, the
  first move the server hears wins and the other is told ("Someone else is already
  driving that one", `busy`) and put out. Other players can **ride along**: a
  passenger asks for a seat (`ride`: the driver's id and a seat number), the server
  checks the seat exists (blue car 1 passenger seat, red car 1, pickup 3, bus 11),
  isn't taken, and the player is within 9 m of the vehicle and not driving
  themselves, then tells everyone. A passenger's position is the vehicle's, so
  their moves are ignored while they ride. When the driver gets out, goes away or
  is disconnected the passengers are put out (a `ride` message with no driver).
  Where a vehicle was left is kept in memory (`parked`, sent in the welcome) so a
  late joiner sees it where it is; it is **not saved**: when the Durable Object
  sleeps, the vehicles go back to their starting places. The messages are listed at
  the top of `src/world.ts`; the rules are tested in `tests/house/rides.test.ts`.
  The collisions (people and driven vehicles are solid to each other) are done by
  each player's own game from where it draws the others, not by this server.
- Names: a character LvTS has approved shows its own name (checked with its
  secret key). Everyone else is "Visitor 12", and someone playing as a family
  member shows "as Josese" under it, so nobody can pass themselves off as LvTS
  or the family.
- **Chat** is typed (up to 100 characters), and checked here as well as in the
  game. A message is not sent if it has rude words (English and Fiji Hindi,
  however they're spelled) or anything that looks like a way to find or
  contact someone: phone numbers (even spelled out), emails, links, social
  media names, "where do you live", "what school", "meet up". Three blocked
  messages in 5 minutes and that player can't chat for 10 minutes. No filter
  catches everything, so:
- **Report**: any player can report another (rude, personal details, spam,
  other). The report keeps the reported player's last 20 lines of chat;
  messages the filter stopped are kept only as "not sent", never what they said.
- **Bans**: on the admin page LvTS sees the reports, who's in the world now,
  and can ban a visitor for 1, 7 or 30 days (they're removed straight away).
  Visitors are told apart by the salted hash of their internet address, so a
  ban can also catch others on the same Wi-Fi, and a different connection gets
  round it.
- Chat isn't stored, except the lines kept with a report. When nobody is
  connected the Durable Object sleeps and costs nothing.

**Free plan limits** ([Cloudflare's pricing page](https://developers.cloudflare.com/durable-objects/platform/pricing)):
100,000 requests a day, where each connection counts as one and incoming
WebSocket messages count 20 to 1. Players send about 5
messages a second while they move, so that's very roughly 100 player-hours of
moving about a day. Past it, the shared world stops until 00:00 UTC (12 noon in
Fiji) and the game carries on with everyone exploring on their own.

## Daily riddles (the Riddle Hunt)

- The six "?" posts on McFarlane Road ask **new riddles every day** (Fiji time).
  Every child gets the same riddle at the same post that day; a wrong answer shows
  the answer and the post moves on to its next riddle. Each post gives one star a
  day (kept on the player's device), so stars can't be farmed by reloading.
- **Loma's riddle brain** (`workers/loma/src/riddles.ts`, service binding `RIDDLES`)
  writes them: Claude (`RIDDLE_MODEL`) writes about 36, then a second model
  (`LOMA_MODEL`) answers each one **without being told the answer**. Only riddles it
  gets right, and says have one clear answer and suit children, are kept. Then
  `src/riddles.ts` checks every one again (three different short answers, plain
  text, the chat filter's rude-word and personal-details checks, nothing built in
  or used in the last 60 days). A day needs at least 12 good ones, and keeps 24.
- **When:** this server's Durable Object alarm writes tomorrow's set every day at
  06:00 UTC (6 pm in Fiji), so LvTS can read it on the admin page and take any out
  before midnight. If a day has none when a player comes, it's written then (at most
  every 20 minutes, 6 tries a day: each try is a Claude call).
- **Without them** (brain switched off, Claude busy, server down) the game uses its
  built-in riddles (`src/riddleBank.ts`), a different 24 each day.
- `GET /riddles/today` → `{ day, riddles }`. Admin: `GET /admin/riddles`,
  `DELETE /admin/riddles/:day/:n` (take one out), `POST /admin/riddles/:day/make`
  (write today's or tomorrow's again). Tests: `tests/house/riddles.test.ts`.
- **Switch off:** take the `RIDDLES` line out of `wrangler.jsonc`.

## Noqu Tower (the building site)

- A construction site on the first block of Suva past Raiwai's west end (the game's
  `towerSite.ts`), where everyone builds one 50-storey tower together: the excavator
  digs soil and the backhoe loader scoops gravel into the dump truck (3 scoops), the
  truck tips its load in the tipping bay, every 3 loads make a pallet, and the tower
  crane lifts a pallet onto the top: a new floor, for everyone.
- This server keeps the one count (`src/tower.ts`): `GET /tower`,
  `POST /tower/deliver`, `POST /tower/lift`. Each player must wait 30 s between
  deliveries and 15 s between lifts, and can do each at most 60 times a day. At most
  3 pallets wait at once. Every change goes to everyone in the shared world
  (`{ t: 'tower', floors, loads, pallets }`).
- LvTS can set the count on the admin page (`POST /admin/tower`).

## The Noqublox Vote

- `GET /vote`, `POST /vote { voter, picks }`, `GET /admin/vote` (`src/vote.ts`). One vote per device, up to 15 from one
  connection. The roll (hashes) and the counts are separate tables, so nobody can tell how anyone voted.
- The counts are only public after 6 pm in Fiji on 3 February 2027. A game vote: never parties or the real referendum.
- The machines are shared vehicles (vehicles 8–10, one driver each, the dump truck
  has a passenger seat). How full the truck is stays on each player's own device.

## Builds (the Build Zone)

- Six empty plots behind the house (`src/game/house/buildZone.ts`). Anyone exploring
  can type what to build ("a bure with a coconut tree"); Claude answers with a list
  of bricks (place, size, colour), never code (`src/builds.ts` checks every brick).
- Claude is reached through Loma's Worker (`workers/loma/src/bricks.ts`), with a
  service binding called `BRICKS`, so this server needs no Claude key of its own
  and the brick builder has no web address anyone else can call.
- **Plots:** the six in the Build Zone, then 24 out in the real Suva by the roads
  (plot numbers 7 to 30; most of the map's buildings were left out to make room).
- **From a photo:** a player can send a photo of a house or shop instead of (or as
  well as) typing. The game makes it a JPEG at most 1024 px across; this server
  takes only a real JPEG, PNG or WebP up to 450 KB (`cleanPhoto`), and Loma's builder
  is told to build that building as close as bricks allow, leaving out people,
  cars, signs and writing. The photo is kept with the waiting build only so LvTS can
  compare it on the admin page (`GET /admin/builds/:id/photo`), and deleted when the
  build is approved or rejected. Players never get it back.
- Every build waits for LvTS to approve it on the admin page; until then only the
  player who made it sees it. Approving one puts it on its plot for everyone
  online (it replaces what was there). At most 10 builds per visitor per day.
- Houses are built big enough to walk into. Standing on a plot with a build
  (inside a house), a player can add something where they stand (a bed, a
  table…): Claude gets a floor plan of the build and answers with just the new
  bricks; the server makes a new version of the build, which waits for approval too.

## Setting it up (once)

1. Cloudflare dashboard → **My Profile → API Tokens → Create Token** → use the
   **Edit Cloudflare Workers** template, scoped to your account. Copy the token.
2. Copy your **Account ID** (Workers & Pages overview, right-hand side).
3. GitHub → this repo → **Settings → Secrets and variables → Actions → New repository secret**, add:
   - `CLOUDFLARE_API_TOKEN` — the token
   - `CLOUDFLARE_ACCOUNT_ID` — the account ID
   - `NEIGHBOURHOOD_ADMIN_TOKEN` — a long random password (16+ characters) for approving characters
4. **Actions → Deploy neighbourhood server → Run workflow.** It deploys to
   `https://lvts-neighbourhood.<your-subdomain>.workers.dev`.

The settings are in `wrangler.jsonc`. Keep it a `.jsonc` file: Wrangler looks
for `wrangler.jsonc` in the folders above before it looks for a
`wrangler.toml` here, so a `.toml` loses to the website's `wrangler.jsonc` in
the repo's top folder and `wrangler deploy` would pick up the website instead.

The site expects `https://lvts-neighbourhood.lomavatatechfiji.workers.dev` (the
same Cloudflare account as the Loma chatbot). If yours is different, add a
repository **variable** (not a secret) `NEIGHBOURHOOD_API` with the address and
re-run the Pages deploy.

## API

| Call | What it does |
|---|---|
| `GET /characters` | Approved characters (newest 60) |
| `GET /builds` | Approved builds (one per plot) |
| `POST /builds` | `{ prompt, plot }` (or `{ prompt, plot, parent, at }` to add to a build) → Claude builds it → `{ build, status: 'pending' }` |
| `GET /admin/builds`, `POST /admin/builds/:id/approve`, `POST /admin/builds/:id/reject`, `DELETE /admin/builds/:id` | Builds waiting and on the plots; approve, reject, remove |
| `POST /characters` `{ name, look }` | Make one → `{ id, key, status: 'pending' }` |
| `POST /characters/:id` `{ key }` | The creator checks its status |
| `PUT /characters/:id` `{ key, name, look }` | Change it |
| `DELETE /characters/:id` `{ key }` | Delete it |
| `GET /admin/pending`, `GET /admin/approved` | Lists (needs `Authorization: Bearer <admin key>`) |
| `POST /admin/:id/approve`, `POST /admin/:id/reject`, `DELETE /admin/:id` | Approve, reject, remove |
| `GET /admin/reports`, `DELETE /admin/reports/:id` | Reports from the shared world; dismiss one |
| `GET /admin/bans`, `POST /admin/bans` `{ visitor, days, reason }`, `DELETE /admin/bans/:visitor` | Bans |
| `GET /admin/online` | Who's in the shared world now |
| `GET /world` (WebSocket) | The shared world; the messages are listed at the top of `src/world.ts` |

## Running it on your computer

```
cd workers/neighbourhood
npm install
printf 'ADMIN_TOKEN=a-long-local-test-key\nVISITOR_SALT=dev\n' > .dev.vars
npx wrangler dev
```

Then run the site with `NEIGHBOURHOOD_API=http://127.0.0.1:8787 npm run dev`.
The rules live in `src/registry.ts` and `src/rules.ts`, the shared world in
`src/world.ts` and the chat filter in `src/chat.ts`; `npm run test:game` in the
repo root tests them. To try the shared world with two players, open the site
in two different browsers (or one normal and one private window) and explore
in both.
