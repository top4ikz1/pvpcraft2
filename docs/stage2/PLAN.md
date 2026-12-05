# Stage 2 plan: first playable

**Approved 2026-12-05.**

Spec section 46, stage 2: "First playable: full accounts, main menu and design system, online Sword duels with
rounds, a training bot, core hit effects and sound, Chromebook performance."

Every spec rule that applies to that list is below. Each line names its spec section and is ticked only after it was
run and checked. Rules for later stages are listed at the end, so nothing gets lost.

## Your answers for stage 2 (2026-12-04)

- Sword kit: diamond sword in slot 1, iron armor that blocks a flat 20%, no healing during a round, everything
  restored between rounds (section 8 default).
- C16: usernames are fixed and the display nickname can change (section 40 wins over section 29).
- Lost password and lost recovery codes: security questions now; an owner-issued temporary password comes with the
  owner panel in stage 5.
- Downloads allowed: npm packages, CC0 sounds, and the fonts (Chakra Petch and Inter, SIL Open Font License).
- Only ask about things the spec does not cover.

## Build

Ticked = built, run and checked by 2026-12-05. A note after a line says what is partial or hidden, and why.

### Foundation
- [x] TypeScript workspaces: `shared` (simulation, config, protocol), `client` (Vite, Three.js), `server` (Worker and
      Durable Objects) (section 1, DESIGN.md section 4)
- [x] All game numbers in one config file `shared/src/config/game.ts` (section 6)
- [x] Commit after each working step (section 3)

### Simulation (sections 5, 6, 8, 9)
- [x] Fixed 20 ticks per second
- [x] Walk, sprint, sneak, jump, momentum, air control, edge sneaking (no walking off edges while sneaking)
- [x] Void and fall damage
- [x] Timed swings: charge 0 to 1, damage x (0.2 + 0.8 x charge²); visible charge indicator
- [x] Sprint hits add knockback; falling hits at 90% charge or more crit for 1.5x
- [x] Short hit immunity window (Minecraft's 10 ticks)
- [x] Hard rule: no single hit takes a full-health player below 6 HP (14 HP clamp, conflict C4)
- [x] Sword: 7 damage, 0.6 s cooldown, 3 reach, small sweep
- [x] Iron armor: flat 20% reduction (your answer)
- [x] Death recap: who, with what, damage dealt and taken
- [x] Unit tests for movement numbers, combat maths, the clamp and round logic (section 44): 26 tests in
      `shared/test/`

### Rounds and duel flow (sections 13, 20)
- [x] Round flow: loading, 5 s countdown with movement locked, fight, round result with score, full reset, next
      countdown; first to 3
- [x] Spawn protection ends the moment you attack. It lasts at most 3 s from the start of each fight (the spec gives
      no length, so change it on request). Only hits from the other player are blocked; falls and the void still
      count. "Spawn protection" shows on your screen and "Protected" on the opponent's name plate.
- [x] After the match: result screen with damage dealt, accuracy, longest combo, one useful tip, then a large Rematch
      button, Queue Again, Main Menu; next fight in under 5 s from Rematch (C8): measured 0.5 to 0.7 s
- [x] No penalty for leaving between matches

### Online (section 41)
- [x] Cloudflare: client on Pages, a Worker for the API, Durable Objects with the SQLite backend (accounts, lobby,
      one per match). Cloudflare now runs Pages as Workers static assets, so the game is the Worker
      `pvpcraft2-final` with static files (docs/DEPLOY.md).
- [x] Server authoritative: clients send inputs only; client prediction and reconciliation; others interpolated;
      limited lag compensation for hits
- [x] Binary messages, version check on connect, 30 s reconnect grace, leavers handled, matches and empty rooms shut
      down
- [x] Server checks reach, cooldowns, speed and inventory; everything rate-limited. The server runs the movement
      itself from inputs, so speed cannot be faked. Lobby messages got their limit on 2026-12-05.
- [x] Match rooms placed near the players; ping shown; latency reported honestly
- [x] Free-plan budget: inputs batched, less sent when idle, hibernation outside matches, usage counted, estimated
      play hours per day shown to you, a friendly message with the reset time when a limit is reached. Until the
      owner panel (stage 5), the hours are at https://pvpcraft2-api.trybanme.workers.dev/api/status (`hoursLeft`).
- [x] If the server cannot be reached: say so and offer offline bots (section 4)

### Accounts (sections 29, 40, 43, 28)
- [x] Register with username and password (salted, slow hash), one-time recovery codes with copy and download; no
      email or real name
- [x] Log in, stay logged in, log out, change password, change display nickname (username fixed, C16)
- [x] Device list, log out other devices, delete account, login rate limits
- [x] Forgot password with a recovery code; security questions as the backup (hashed, rate-limited, nothing personal)
- [x] Settings synced to the account; match history and stats on the account
- [x] Short plain rules and privacy page (section 43); as little data as possible
- [x] Safe database migrations so updates never wipe progress; backup and restore written down (section 43):
      docs/DEPLOY.md. The restore and its undo were tried on the live server on 2026-12-05 with test accounts.
- [x] Login and Register screens: show-password toggle, clear rules, loading, empty, error and normal states

### Menus and design system (sections 22, 25, 26, 27, 28)
- [x] Design system from the approved mockups: palette, Chakra Petch and Inter, spacing, buttons, cards, tabs,
      toggles, popups
- [x] One screen manager with a stack; every screen has Back; Esc works everywhere
- [x] Every button: hover, pressed, disabled with a reason, loading; every network action: timeout, error, Retry;
      no double submits
- [x] Fits 1366x768 and 1280x720 at 100% to 150% zoom, scrolling instead of clipping (tests/screens/visit.mjs)
- [x] Side bar: Play, Social, Customize, Events, Profile, Settings, Owner (owner only). Anything not built yet is
      hidden (section 44): stage 2 shows Home, Play, Profile, Settings
- [x] Home: my character in an animated 3D scene, one large Play button that starts my last mode, suggested
      activities, friends online, activity feed (only the parts that exist in stage 2 are shown: who is online and
      the feed; friends come in stage 5)
- [x] Play and Queue: Quick Duel largest; kit and map preselected; estimated wait; cancel; who else is waiting; one
      shared lobby list
- [x] Bot offer after 15 s without a human; switch to a human who arrives before round 1 (sections 19, 20)
- [x] Warm-up arena while waiting (section 20)
- [x] Pause menu: Resume, Settings, Controls, Leave (online match keeps running)
- [x] Settings: Controls, Video, Audio, HUD, Accessibility, Account; Basic and Advanced; one-line explanation and reset
      for each setting
- [x] New account setup (section 27): short steps, progress bar, Back on each step, "Skip, use defaults", under 30 s
      for the minimum path, progress saved if the page closes. Stage 2 has the steps whose features exist; the
      look and effect steps arrive with stage 4's customization.
- [x] Search box (key /) for modes and settings (section 25)
- [x] Connection problems: reconnecting overlay, countdown, return to Home
- [x] Error boundary with a "copy bug report" button (section 44)
- [x] Profile with match history and stats (tiers come in stage 8)

### Controls (sections 4, 10)
- [ ] WASD, Space, double-tap W sprint (Ctrl optional, C1), Shift sneak, left mouse attack, right mouse use, 1 to 6,
      F off-hand swap, Tab scoreboard, Esc menu. **Partial:** all of these work except right mouse use and F swap,
      which are hidden until stage 3 because the Sword kit has nothing to use or swap (section 44: nothing unbuilt
      is shown).
- [x] Mouse and Trackpad presets; all keys rebindable; toggle sprint and sneak; sensitivity, FOV, GUI scale,
      colorblind modes, reduced motion
- [x] Never rely on browser-reserved shortcuts; lost pointer lock shows "Click to resume"
- [x] On-screen hotbar shows each key (section 7)

### Look, feel and sound (sections 5, 22, 23, 24, 26)
- [x] Game world in the mockups' Minecraft style: 16x16 textures, sky, lighting, blocky characters holding the sword
      with Minecraft's hold numbers
- [x] Cloudstep duel arena (sky islands), symmetric, no spawn traps
- [ ] Fair HUD: health, hotbar, charge, cooldowns, score, round, timer, combo, ping; opponent health bar, tier badge
      slot, damage numbers. **Partial:** all of it except the tier badge, which stays hidden until tiers exist
      (stage 8).
- [x] Hit feedback: sound, particles, hit marker, damage tilt, light hit-stop on big hits; all adjustable
- [x] Weighted walk and sprint cycles, arm swing timed to damage, hurt reaction
- [x] Human-recorded CC0 sounds, listed in credits; per-category volume (CREDITS.md)
- [x] UI transitions under 200 ms, click sounds, round and victory banners

### Bots (sections 11, 34)
- [x] A training bot running in the browser, with a BOT tag everywhere, human-like reaction delay and aim, 4 skill
      levels (Easy, Normal, Hard, Expert)
- [x] Bot duels never change anything ranked

### Chromebook performance (section 4)
- [ ] Low, Medium and High presets; Low holds 60 FPS by lowering effects automatically. **Built, not proven:** the
      presets and the frame-rate governor work, but 60 FPS on a real Chromebook is not measured
      (docs/stage2/NUMBERS.md).
- [x] Small first download; playable load on slow Wi-Fi: 373 kB, Home in 3.7 s on Chrome's Slow 4G preset
- [x] Measured with Chrome's CPU throttling (there is no Chromebook here), numbers reported honestly
      (docs/stage2/NUMBERS.md)

### Tests and delivery (sections 44, 45, 43)
- [x] Automated visit of every screen at 1366x768, 1280x720 and 150% zoom: no screen without a way out, no clipping
- [x] Two clients play a full first-to-3 duel online with the right score and reset (locally and on the live server)
- [x] Refreshing mid-match reconnects within 30 s (measured 1.9 to 2.4 s)
- [x] Deploy, update and roll back instructions, click by click (docs/DEPLOY.md; the rollback was tried on the live
      game)
- [x] Link and test checklist; PROGRESS, CHANGELOG and KNOWN_PROBLEMS updated

## Decisions made while building

- Hit feedback (marker, sound, numbers) comes from the server's events, never from the client's guess, so a hit you
  see is a hit that counted.
- The ping on menu screens is to the lobby; in a match it is to the match room.
- Bots are named by their level (Easy, Normal, Hard, Expert) and always carry the BOT tag.
- The world mesh is built once on the main thread when a map loads; the arena is small enough that it needs no
  worker.
- Right mouse use and F swap are hidden until stage 3 (the Sword kit has nothing to use or swap).
- Map bans come with the three duel arenas in stage 3.
- The owner-issued temporary password comes with the owner panel in stage 5 (your answer).
- Spawn protection: at most 3 s from the start of each fight, ends on your first swing; falls and the void still
  hurt.
- The game is hosted as a Worker with static files (Cloudflare's current form of Pages), on workers.dev.
- The restore route stays off unless a restore key secret exists (docs/DEPLOY.md).

## Later stages (so nothing is lost)

- Stage 3: all other kits including Crystal Lite, shields, the combat accuracy pass with sources, the balance report,
  the three duel arenas with top-down layouts (section 18), map ban, the tutorial (section 12) once shields and axes
  exist.
- Stage 4: full customization, effect packs, the rest of the new-account setup.
- Stage 5: friends, chat, parties, custom lobbies, spectating, owner panel (including the temporary password) and mod
  menu.
- Stage 8: tiers, ratings, leaderboards, quests, quitting ranked counts as a loss.
