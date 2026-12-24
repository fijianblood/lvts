# Loma chat server (`lvts-loma`)

The Cloudflare Worker behind Loma, the chat assistant on the LvTS website. The
site (`src/lib/useLvtsChat.ts`) sends the conversation here and this calls
Claude.

- **Files:** `POST /upload` takes one file as the raw request body (photos,
  PDFs and text, up to 50 MB) and stores it in Claude's Files API, where it
  expires after 24 hours. Chat messages then refer to it by file id, so they stay
  small: Cloudflare's free plan allows only about 10 ms of processing per request,
  and the upload is passed on without being read in JavaScript. The browser
  resizes photos and pulls the text out of Word, Excel, PowerPoint and text files
  first (`src/lib/chatFiles.ts`).
- **Limits:** 50 MB per file (Cloudflare allows 100 MB per request on the free
  plan; the rest is headroom for the Worker's 128 MB of memory). Claude reads up to
  600 pages of a PDF, and a whole conversation must fit its context window.
- **Checks:** `src/validate.ts` only lets through text and uploaded files by id,
  rebuilt field by field, with size and count limits; uploads are checked by size,
  type and name before they are read.
- **Daily limits:** `src/limits.ts` allows 300 messages plus uploads per internet
  address a day (Fiji time). It is high because a school or a mobile network can share
  one address. The counts live in a Durable Object (`src/usage.ts`), which stores only a
  hash of the address with a salt that changes daily. If the counter fails, chat keeps
  working and web lookups stop.
- **The web** (`src/web.ts`): Claude's own web search and page reading. Limits: 3 searches
  and 5 pages a question, 30 questions that use the web per address a day, 200 searches a
  day for the site (US$10 per 1,000, plus tokens). It is off in a chat once a file is
  shared. The stock exchange's site is blocked, and Loma gives no share prices, until SPX
  and the Reserve Bank of Fiji have answered LvTS. If Claude refuses the web tools, Loma
  answers without them (look for `web tools refused` in the logs). To switch the web off,
  set `LOMA_WEB` to `off` in `wrangler.jsonc`.
- **Who can call it:** only the site's two addresses (GitHub Pages and the
  Cloudflare copy).
- **Model:** `LOMA_MODEL` in `wrangler.jsonc`.
- **Noqublox riddle brain** (`src/riddles.ts`, entrypoint `RiddleMaker`, for the
  Neighbourhood server only): once a day `RIDDLE_MODEL` writes children's riddles
  and `LOMA_MODEL` answers each one blind; only those it gets right and passes are
  kept. See the Neighbourhood server's README, "Daily riddles".
- **The desk** (`src/desk.ts`, `src/deskObject.ts`): a visitor taps the headset (or the
  button Loma offers when she ends a reply with `[[HUMAN]]`), LvTS opens `/loma-desk/`,
  signs in with the admin key and joins the same chat over a WebSocket (`GET /desk`).
  Loma stays quiet until LvTS hands back. Chats are deleted 7 days after the last message.
  `ADMIN_TOKEN` is the Noqublox admin key, set by the deploy workflow. Phone alerts
  (`src/push.ts`) carry no words; their signing key makes itself.
- **Key:** the Worker secret `ANTHROPIC_API_KEY` (Cloudflare dashboard → Workers →
  lvts-loma → Settings → Variables and Secrets). Deploying new code keeps it.

```bash
npm ci
npm test            # the message checks
npx tsc --noEmit    # type-check
# try the site against a local copy:
npx wrangler dev --var ADMIN_TOKEN:at-least-16-characters --var EXTRA_ORIGINS:http://localhost:5173
# then, in the repo's top folder: VITE_LOMA_API=http://localhost:8787/ npm run dev
```

Deploys automatically from `main` when this folder changes
(`.github/workflows/loma-server.yml`).
