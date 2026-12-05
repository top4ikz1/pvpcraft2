# Stage 2 plan: first playable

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

### Foundation
- [ ] TypeScript workspaces: `shared` (simulation, config, protocol), `client` (Vite, Three.js), `server` (Worker and
      Durable Objects) (section 1, DESIGN.md section 4)
- [ ] All game numbers in one config file `shared/src/config/game.ts` (section 6)
- [ ] Commit after each working step (section 3)

### Simulation (sections 5, 6, 8, 9)
- [ ] Fixed 20 ticks per second
- [ ] Walk, sprint, sneak, jump, momentum, air control, edge sneaking (no walking off edges while sneaking)
- [ ] Void and fall damage
- [ ] Timed swings: charge 0 to 1, damage x (0.2 + 0.8 x charge²); visible charge indicator
- [ ] Sprint hits add knockback; falling hits at 90% charge or more crit for 1.5x
- [ ] Short hit immunity window (Minecraft's 10 ticks)
- [ ] Hard rule: no single hit takes a full-health player below 6 HP (14 HP clamp, conflict C4)
- [ ] Sword: 7 damage, 0.6 s cooldown, 3 reach, small sweep
- [ ] Iron armor: flat 20% reduction (your answer)
- [ ] Death recap: who, with what, damage dealt and taken
- [ ] Unit tests for movement numbers, combat maths, the clamp and round logic (section 44)

### Rounds and duel flow (sections 13, 20)
- [ ] Round flow: loading, 5 s countdown with movement locked, fight, round result with score, full reset, next
      countdown; first to 3
- [ ] Spawn protection ends the moment you attack
- [ ] After the match: result screen with damage dealt, accuracy, longest combo, one useful tip, then a large Rematch
      button, Queue Again, Main Menu; next fight in under 5 s from Rematch (C8)
- [ ] No penalty for leaving between matches

### Online (section 41)
- [ ] Cloudflare: client on Pages, a Worker for the API, Durable Objects with the SQLite backend (accounts, lobby,
      one per match)
- [ ] Server authoritative: clients send inputs only; client prediction and reconciliation; others interpolated;
      limited lag compensation for hits
- [ ] Binary messages, version check on connect, 30 s reconnect grace, leavers handled, matches and empty rooms shut
      down
- [ ] Server checks reach, cooldowns, speed and inventory; everything rate-limited
- [ ] Match rooms placed near the players; ping shown; latency reported honestly
- [ ] Free-plan budget: inputs batched, less sent when idle, hibernation outside matches, usage counted, estimated
      play hours per day shown to you, a friendly message with the reset time when a limit is reached
- [ ] If the server cannot be reached: say so and offer offline bots (section 4)

### Accounts (sections 29, 40, 43, 28)
- [ ] Register with username and password (salted, slow hash), one-time recovery codes with copy and download; no
      email or real name
- [ ] Log in, stay logged in, log out, change password, change display nickname (username fixed, C16)
- [ ] Device list, log out other devices, delete account, login rate limits
- [ ] Forgot password with a recovery code; security questions as the backup (hashed, rate-limited, nothing personal)
- [ ] Settings synced to the account; match history and stats on the account
- [ ] Short plain rules and privacy page (section 43); as little data as possible
- [ ] Safe database migrations so updates never wipe progress; backup and restore written down (section 43)
- [ ] Login and Register screens: show-password toggle, clear rules, loading, empty, error and normal states

### Menus and design system (sections 22, 25, 26, 27, 28)
- [ ] Design system from the approved mockups: palette, Chakra Petch and Inter, spacing, buttons, cards, tabs,
      toggles, popups
- [ ] One screen manager with a stack; every screen has Back; Esc works everywhere
- [ ] Every button: hover, pressed, disabled with a reason, loading; every network action: timeout, error, Retry;
      no double submits
- [ ] Fits 1366x768 and 1280x720 at 100% to 150% zoom, scrolling instead of clipping
- [ ] Side bar: Play, Social, Customize, Events, Profile, Settings, Owner (owner only). Anything not built yet is
      hidden (section 44)
- [ ] Home: my character in an animated 3D scene, one large Play button that starts my last mode, suggested
      activities, friends online, activity feed (only the parts that exist in stage 2 are shown)
- [ ] Play and Queue: Quick Duel largest; kit and map preselected; estimated wait; cancel; who else is waiting; one
      shared lobby list
- [ ] Bot offer after 15 s without a human; switch to a human who arrives before round 1 (sections 19, 20)
- [ ] Warm-up arena while waiting (section 20)
- [ ] Pause menu: Resume, Settings, Controls, Leave (online match keeps running)
- [ ] Settings: Controls, Video, Audio, HUD, Accessibility, Account; Basic and Advanced; one-line explanation and reset
      for each setting
- [ ] New account setup (section 27): short steps, progress bar, Back on each step, "Skip, use defaults", under 30 s
      for the minimum path, progress saved if the page closes. Stage 2 has the steps whose features exist; the
      look and effect steps arrive with stage 4's customization.
- [ ] Search box (key /) for modes and settings (section 25)
- [ ] Connection problems: reconnecting overlay, countdown, return to Home
- [ ] Error boundary with a "copy bug report" button (section 44)
- [ ] Profile with match history and stats (tiers come in stage 8)

### Controls (sections 4, 10)
- [ ] WASD, Space, double-tap W sprint (Ctrl optional, C1), Shift sneak, left mouse attack, right mouse use, 1 to 6,
      F off-hand swap, Tab scoreboard, Esc menu
- [ ] Mouse and Trackpad presets; all keys rebindable; toggle sprint and sneak; sensitivity, FOV, GUI scale,
      colorblind modes, reduced motion
- [ ] Never rely on browser-reserved shortcuts; lost pointer lock shows "Click to resume"
- [ ] On-screen hotbar shows each key (section 7)

### Look, feel and sound (sections 5, 22, 23, 24, 26)
- [ ] Game world in the mockups' Minecraft style: 16x16 textures, sky, lighting, blocky characters holding the sword
      with Minecraft's hold numbers
- [ ] Cloudstep duel arena (sky islands), symmetric, no spawn traps
- [ ] Fair HUD: health, hotbar, charge, cooldowns, score, round, timer, combo, ping; opponent health bar, tier badge
      slot, damage numbers
- [ ] Hit feedback: sound, particles, hit marker, damage tilt, light hit-stop on big hits; all adjustable
- [ ] Weighted walk and sprint cycles, arm swing timed to damage, hurt reaction
- [ ] Human-recorded CC0 sounds, listed in credits; per-category volume
- [ ] UI transitions under 200 ms, click sounds, round and victory banners

### Bots (sections 11, 34)
- [ ] A training bot running in the browser, with a BOT tag everywhere, human-like reaction delay and aim, 4 skill
      levels
- [ ] Bot duels never change anything ranked

### Chromebook performance (section 4)
- [ ] Low, Medium and High presets; Low holds 60 FPS by lowering effects automatically
- [ ] Small first download; playable load on slow Wi-Fi
- [ ] Measured with Chrome's CPU throttling (there is no Chromebook here), numbers reported honestly

### Tests and delivery (sections 44, 45, 43)
- [ ] Automated visit of every screen at 1366x768, 1280x720 and 150% zoom: no screen without a way out, no clipping
- [ ] Two clients play a full first-to-3 duel online with the right score and reset
- [ ] Refreshing mid-match reconnects within 30 s
- [ ] Deploy, update and roll back instructions, click by click
- [ ] Link and test checklist; PROGRESS, CHANGELOG and KNOWN_PROBLEMS updated

## Later stages (so nothing is lost)

- Stage 3: all other kits including Crystal Lite, shields, the combat accuracy pass with sources, the balance report,
  the three duel arenas with top-down layouts (section 18), map ban, the tutorial (section 12) once shields and axes
  exist.
- Stage 4: full customization, effect packs, the rest of the new-account setup.
- Stage 5: friends, chat, parties, custom lobbies, spectating, owner panel (including the temporary password) and mod
  menu.
- Stage 8: tiers, ratings, leaderboards, quests, quitting ranked counts as a loss.
