# Deploy, update, roll back, back up (sections 41, 43, 46)

PvPCraft 2 runs on two Cloudflare Workers on the free plan:

| What | Worker | Address |
|---|---|---|
| The game (the files players download) | `pvpcraft2-final` | https://pvpcraft2-final.trybanme.workers.dev |
| The server (accounts, lobby, matches) | `pvpcraft2-api` | https://pvpcraft2-api.trybanme.workers.dev |

The game is served as static files (Cloudflare's "static assets", which is what Cloudflare Pages now runs on). The
server keeps its data in three Durable Objects with the SQLite backend: `Accounts`, `Lobby` and one `Match` per
duel. Nothing here needs a paid feature.

All commands are typed in PowerShell, in the project folder (the one with `package.json`) unless a step
says otherwise.

## One-time setup on a new computer

1. Install Node.js 24 or newer from nodejs.org.
2. Open PowerShell in the project folder.
3. Install the project's packages: `npm install`
4. Log in to Cloudflare: `npx wrangler login`. A browser page opens; click **Allow**.
5. Check: `npx wrangler whoami` shows your account.

## Update the live game

Always the server first, then the game, so a new game page never talks to an old server.

1. Check the code: `npm run typecheck` and `npm test`. Both must pass.
2. Deploy the server:
   1. `cd server`
   2. `npx wrangler deploy`
   3. `cd ..`
3. Build the game: `npm run build`. It reads the server address from `client\.env.production`.
4. Deploy the game:
   1. `cd client`
   2. `npx wrangler deploy`
   3. `cd ..`
5. Open https://pvpcraft2-final.trybanme.workers.dev, log in and play a bot duel.
6. Optional full check: `node tests/live/site.mjs` (signs up two test players, plays, and deletes them again).

When an update changes the network version (`PROTOCOL_VERSION` in `shared/src/config/game.ts`), players who still
have the old page open are told "A new version is out. Reload the page." Deploy the game right after the server so
the reload gets the new one.

Each deploy prints a "Current Version ID". Keep it with the date if you want to roll back to exactly that version.

## The HTML file (release/PvPCraft2.html)

One file players can keep and double-click. Since 2026-12-14 the whole game runs inside it, online too (owner: "make
online work in the file", "i dont want any redirecting or anything"). It never opens or loads the website: the game
in the file talks to the game's server itself, so log in, Quick Duel, ranked and everything else work from the file.
The server accepts the file because it allows the "null" origin that browsers give files opened from disk (logins
are in the Authorization header, never cookies). When the server cannot be reached, the log in screen offers bot
duels, the tutorial and the lessons.

Build it after deploying the server: `node tools/singlefile.mjs`. Check it: `node tests/screens/html-file.mjs` (needs
the dev API: logs in from a copy of the file, two copies meet online and start a match, and with the server blocked
the offline offer works). `PVP2_OFFLINE=1 node tools/singlefile.mjs` builds a file that plays on this computer only
and contacts nothing. Rebuild the file whenever the game changes.

## GitHub (owner 2026-12-16: "host it", "everything should go there")

| What | Where |
|---|---|
| The code (branch `master`) | https://github.com/top4ikz1/pvpcraft2 |
| The game page (branch `gh-pages`, GitHub Pages) | https://top4ikz1.github.io/pvpcraft2/ |

The game page is the HTML file above as `index.html` (plus an empty `.nojekyll`), so it plays at any address. The
server allows `https://top4ikz1.github.io` in `CLIENT_ORIGINS` (`server/wrangler.jsonc`). The GitHub CLI (`gh`) is
installed and logged in on this computer.

To update GitHub after an update of the live game:

1. Push the code: `git push origin master`.
2. Rebuild the file (`node tools/singlefile.mjs`), copy `release/PvPCraft2.html` as `index.html` into a checkout of
   the `gh-pages` branch, commit and push it. GitHub rebuilds the page within a minute or two.

## Other free hosts (owner 2026-12-22: "host it on as many free platforms as possible")

Every host gets the same one-file game under the game's own name. It needs no build there and no server there: it talks
to the one game server on Cloudflare, so an account works the same everywhere. Two things are needed for each host:

1. The game: after `node tools/singlefile.mjs` run `node tools/platforms.mjs`. It makes `release/web/` (a folder with
   `index.html`) and `release/PvPCraft2-web.zip` (the same file, for game sites).
2. The address: add the host's address to `CLIENT_ORIGINS` in `server/wrangler.jsonc` and deploy the server. Without it
   the game loads there but cannot log in.

| Host | How it gets the game | Address the server must allow |
|---|---|---|
| Cloudflare Pages, live since 2026-12-22 (same account as the server) | `cd release`, then `npx wrangler pages deploy web --project-name pvpcraft2 --branch main` (from the main folder it refuses) | `https://pvpcraft2.pages.dev` (added) |
| itch.io | the zip, on the game's Edit page, "This file will be played in the browser" | `https://html-classic.itch.zone`, `https://html.itch.zone` (added) |
| Netlify | `release/web` | the site's address |
| Vercel | `release/web` | the site's address |
| Game Jolt | the zip, as a browser build | `https://gamejolt.net` (added; check it on the first upload) |
| Newgrounds | the zip | `https://uploads.ungrounded.net` (added; check it on the first upload) |

The page text, the cover and the pictures for the game sites are in `docs/platforms/`. Game sites show the game inside a
frame; `node tests/screens/embed.mjs` checks that it works that way. After every update of the live game, put the new file
on each host too: an old copy cannot play online when `PROTOCOL_VERSION` has changed.

Not used: Amazon S3, because it needs a payment card (owner 2026-12-22: "if u need to pay money for s3 then forget about
it").

## Roll back (undo an update)

Roll back the part that broke. If both broke, roll back the game first, then the server.

**With commands:**

1. `cd client` (the game) or `cd server` (the server).
2. List the versions: `npx wrangler deployments list`. The newest is at the bottom.
3. Roll back to the version before: `npx wrangler rollback <version id> --message "why"`. Without an id it goes
   back one version.
4. `cd ..`

**In the dashboard:**

1. Go to dash.cloudflare.com and log in.
2. Open **Workers & Pages** and click `pvpcraft2-final` (the game) or `pvpcraft2-api` (the server).
3. Open the **Deployments** tab.
4. Find the version that worked, open its menu and choose **Rollback**, then confirm.

Tried on the live game on 2026-12-05: a rollback to the previous version and back again, each live within seconds.

**Limit:** the server cannot be rolled back past an update that changed its Durable Object classes (the
`migrations` list in `server/wrangler.jsonc`). Cloudflare refuses that rollback. Fix forward instead.

## Keeping player data safe

- Accounts, settings, stats and match history live in the `Accounts` Durable Object. Deploying new code never
  wipes it.
- Durable Object classes are only ever added. Never remove a class or a line from `migrations` in
  `server/wrangler.jsonc`: a `deleted_classes` migration erases that class's data for good.
- Database changes inside the code are numbered steps (`MIGRATIONS` in `server/src/accounts.ts`) that run once
  each and only add tables or columns, so an update never loses old rows. Never edit or reorder a step that already
  ran on the live server; add a new one at the end.

## Backups and restoring them (section 43)

Cloudflare keeps 30 days of history for every SQLite Durable Object (point-in-time recovery), so no separate backup
job is needed. The game can put the accounts database back to any moment in the last 30 days. The restore route is
switched off: it only works while a restore key exists, and you create that key only when you need it.

**To restore:**

1. Decide the time to go back to, in UTC, for example `2026-12-05T14:00:00Z` (a minute before the problem).
2. Make a long random key and copy it (PowerShell):
   ```
   $key = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ }); $key
   ```
3. Give it to the server as a secret: `cd server`, then `npx wrangler secret put RESTORE_KEY`. Paste the key when
   asked.
4. Restore:
   ```
   Invoke-RestMethod -Method Post -Uri https://pvpcraft2-api.trybanme.workers.dev/api/maintenance/restore -Headers @{ 'X-Restore-Key' = $key } -ContentType 'application/json' -Body '{"at":"2026-12-05T14:00:00Z"}'
   ```
   The answer has `undo`: copy it somewhere. It is a bookmark of the moment just before the restore.
5. Wait 10 seconds, open the game and check that the accounts look right.
6. If the restore made things worse, go back with the `undo` bookmark:
   ```
   Invoke-RestMethod -Method Post -Uri https://pvpcraft2-api.trybanme.workers.dev/api/maintenance/restore -Headers @{ 'X-Restore-Key' = $key } -ContentType 'application/json' -Body '{"bookmark":"<the undo value>"}'
   ```
7. Switch the route off again: `npx wrangler secret delete RESTORE_KEY` (type `y` to confirm), then `cd ..`.
8. Check that it is off: the bookmark command below now answers 404.

To save a bookmark of "right now" before a risky update (it works only while the key exists):
`Invoke-RestMethod -Method Post -Uri https://pvpcraft2-api.trybanme.workers.dev/api/maintenance/bookmark -Headers @{ 'X-Restore-Key' = $key }`

A restore puts back everything in the accounts database at once (all players), and players are logged out of
sessions made after that moment. Matches in progress are not affected.

Tried on the live server on 2026-12-05, before any player had joined: a test account made after the chosen time
was gone after the restore, came back with the `undo` bookmark, and was gone again after a second restore. The key
was then deleted and the route answered 404.

## The owner code (section 42)

The code is a Cloudflare secret. It is never in the code, the game, the logs or a chat.

1. `cd server`, then `npx wrangler secret put OWNER_CODE`. Type a code of at least 8 characters that you use nowhere
   else, and press Enter.
2. In the game, logged in to your own account: **Settings**, **Account**, **Enter the owner code**.

The first account that enters it is the owner, and that code can not be used by a second account. To move the owner
rights to another account, set a new code the same way and enter it there. To switch the owner panel off for everybody,
`npx wrangler secret delete OWNER_CODE` stops new claims; the owner account keeps its rights.

## Local development

1. Start the server: launch configuration `pvpcraft2-final-api` (http://127.0.0.1:8790).
2. Start the game: launch configuration `pvpcraft2-final-client` (http://127.0.0.1:5190).
3. Tests: `npm test`, then the screen tests in `tests/screens/` and the speed tests in `tests/perf/`.
