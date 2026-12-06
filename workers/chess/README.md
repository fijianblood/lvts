# LvTS Chess server

Online play for the website's chess page (`/chess`). A Cloudflare Worker
(`lvts-chess`) with one Durable Object (`ChessHub`) that holds the lobby and
every game. Players connect with a WebSocket to `/play`; `/` answers a health check.

- No accounts. Each player gets a random name ("Gold Turtle 42") and a seat token
  kept in their browser, so a reload puts them back in their game.
- The server checks every move with the same rules the page uses
  (`src/lib/chess.ts`), so nobody can play an illegal move or move for the other side.
- Only the website's own addresses (and the branch previews) may connect.
- Limits: 3 open challenges per visitor, 30 new games an hour, 40 messages per
  10 seconds. Open challenges are forgotten after 24 hours, finished games after
  3 days, idle games after 14 days.

## Work on it

```bash
npm ci
npm test
npx wrangler dev
```

Point a local site build at it with `CHESS_API=http://127.0.0.1:8787 npm run build`.

## Deploy

`.github/workflows/chess-server.yml` deploys it when this folder changes on main,
using the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
