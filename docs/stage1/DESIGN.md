# PvPCraft 2: Stage 1 design

Short design for the whole game, written after studying the first PvPCraft. The full rules are in
[SPEC.md](../../SPEC.md); this file only adds what the spec leaves open, the conflicts found in it, and how it gets
built. Nothing here is built yet.

## 1. What PvPCraft 2 is

A fully online, Minecraft-style PvP game in the browser, with MCTiers-style tiers per kit. Quick 1v1 duels are the
heart of it: a returning player is in a duel within 20 seconds and fits 5 to 8 duels into a 10-minute visit.
Everyone in a match has identical gear, so only skill decides. It must run at 60 FPS on Low on a weak school-class
Chromebook and be fully playable on a trackpad. It is an unofficial fan project with original art, sounds, names and
logo.

## 2. Your answers so far

| Question | Your answer | What it means |
|---|---|---|
| Where it lives | New folder `claude\pvpcraft2-final` | Separate from the first PvPCraft (`claude\pvpcraft`) and the early rebuild (`claude\pvpcraft2`); neither is changed. |
| The early rebuild | "I don't like that one" | Nothing is copied from `claude\pvpcraft2`. |
| The first PvPCraft | "Completely new game, don't touch the original"; "no reference" | `claude\pvpcraft` stays untouched and is not used as a reference. PvPCraft 2 is a Minecraft-style PvP game with MCTiers tiers for Chromebooks. Its references are Minecraft Java Edition (mechanics and look) and MCTiers (tiers). |
| Art | "The arts have to look exactly like in Minecraft" | Spec sections 2 and 23 forbid copying Mojang's files, so every texture, item, character and sound is drawn or recorded new, in Minecraft's exact style: 16x16 pixel textures, Minecraft's block and character proportions, hearts and hotbar. |
| Sprint default | Double-tap W | Ctrl can be chosen in Settings; see conflict C1. |
| Wind charges | Off-hand, right-click | See conflict C2. |
| Menu look | Sleek PvP client | Glassy dark panels over the 3D world, one blue accent, readable fonts, coloured tier badges (the mockups). |
| How to work | "Follow the prompt and do nothing else unless I ask" | Only what the spec asks, stage by stage; defaults are confirmed at the stage where they matter. |
| Stage 1 checklist | "approved" (2026-12-04) | The mockups and design are the base for stage 2. Game icon D (3D crest), the C15 title points scaled to 6 kits, and the mod menu tools in docs/SPEC_ADDITIONS.md are accepted as proposed. |

## 3. Conflicts in the spec and how I resolved them

The spec says to report every conflict, with stability and fairness first. Each one below has a decision; you can
overrule any of them.

| # | Conflict | Decision |
|---|---|---|
| C1 | Section 10's default sprint key is Ctrl, but Ctrl+W (sprint + forward) closes the browser tab and a page cannot block it in a window (section 4). | Double-tap W by default (your answer). Toggle sprint stays in Settings and is on in the Trackpad preset. Ctrl can be bound; the game then warns about Ctrl+W and, in fullscreen, uses Chrome's keyboard lock so Ctrl+W cannot close the tab. |
| C2 | Section 4 forbids rapid hotbar swapping, but the Mace and Spear kit's wind-charge jump into a mace smash needs one. | Wind charges sit in the off-hand; right-click with the spear or mace throws one (your answer). SMP Simple keeps its shield in the off-hand, so its 3 wind charges sit in the hotbar; they are optional there, never needed for a combo. |
| C3 | Section 1 calls the first PvPCraft the reference for feel; you asked for no reference to it. | Your newer instruction wins: Minecraft Java Edition (section 5) is the only reference for feel and numbers. Stage 3 documents every value with its Java source. |
| C4 | Section 6's hard rule ("no single hit takes a full-health player below 6 HP") needs one place to enforce it. | One clamp after every multiplier (charge, crit, sprint, spear bonus, mace fall): a single hit deals at most 14 HP. The mace's own cap of 12 stays inside it. A test checks every weapon at its worst case. |
| C5 | Section 7 lists 7 UHC Lite items plus arrows, but the hotbar has 6 slots. | Section 8's version wins: Sword, Axe, Bow, Golden Apples, Blocks, Water Bucket; shield in the off-hand; arrows are ammo and use no slot (shown next to the bow). |
| C6 | Pot Lite throws potions with "ONE key", which section 10 does not list. | R throws a healing potion at your feet (rebindable). It is the only extra default key. |
| C7 | Section 29: "no automatic word filter or auto-deletion"; section 43: keep chat history only 30 days. | No message is ever removed by a filter. Chat history older than 30 days is deleted, as section 43 asks. |
| C8 | Section 21's final-kill replay and victory pose take up to 6 s; section 20 wants the next fight in under 5 s. | The 5 s is counted from pressing Rematch. The replay and pose skip with any key, and pressing Rematch skips them too. |
| C9 | Section 20: in a duel within 20 s of page load; sections 19/20: offer a bot after 15 s without a human. | Target load time is under 4 s on a Chromebook with a warm cache. The bot offer appears at 15 s as one click, and "Fill with a bot right away" is a setting. With no humans online, Quick Duel offers the bot at once. |
| C10 | Section 4 forbids getting around school filters. Your school blocks `pages.dev`, `workers.dev` and `github.io`, and the first PvPCraft's README explains free-domain and one-file workarounds. | Those workarounds are dropped. On a network that blocks the site, the game cannot load. On one that only blocks the server, the game says so and offers offline bots (section 4). Asking the school to allow the site is up to you. |
| C11 | BedWars has "one-button bridging assist"; section 26 says no assists. | Section 26 is about HUD options that give one player an edge. The bridging assist is a BedWars rule that is the same for every player, so it stays. |
| C12 | The owner mod menu works "in every mode", including against real players. | As section 42 says: the match becomes unrated, everyone sees an owner badge, and no rating, leaderboard or quest progress changes. |
| C13 | Team Fight is ranked, but with about 5 players a 3v3 usually needs bots, and bot matches never change tiers (section 19). | Team Fight only changes tiers when every slot is a human. The queue screen says so before the match starts. |
| C14 | Section 36: seasons last about a week; section 39: themed seasons with rewards. | Weekly seasons (points and the weekly race reset); the theme and its reward set change every 4 weeks. Proposed for stage 8. |
| C15 | You asked for rankings "exactly like MCTiers". MCTiers' titles assume 8 modes (Combat Grandmaster at 400 of 480 points); we have 6 kits (360 points at most), so Grandmaster could never be reached. | Same points per tier as MCTiers (HT1 60 … LT5 1). Title thresholds scaled to 6 kits: Novice 10, Cadet 15, Specialist 40, Ace 75, Master 190, Grandmaster 300. Approved with stage 1 (2026-12-04). |
| C16 | Section 29 lets players change their username; section 40 says usernames are fixed and only the display nickname changes. | Your answer (2026-12-04): usernames are fixed; the display nickname can change. The username always shows on the profile and in reports. |

## 4. How it is built

- **Language and layout:** TypeScript in npm workspaces: `shared` (the simulation, all numbers in one config file,
  the binary protocol), `client` (renderer, menus, audio), `server` (Cloudflare Worker and Durable Objects). The
  same simulation runs in the server, in the browser for prediction, and offline for training bots.
- **Rendering:** Three.js, imported piece by piece to stay small.
  Greedy chunk meshing in a Web Worker. Presets Low/Medium/High; Low has no shadows, no bloom, a lower render scale
  and a frame-time governor that lowers effects to hold 60 FPS.
- **Simulation:** fixed 20 ticks per second, the classic per-tick movement model, all combat numbers in
  `shared/src/config/game.ts` (section 6).
- **Online (section 41):** Cloudflare Pages serves the client. One Worker routes requests. Durable Objects with the
  SQLite backend:
  - `Accounts`: users, password hashes, sessions, profiles, ratings, settings. Password hashing runs here because a
    plain Worker gets only 10 ms of CPU per request on the free plan, too little for a slow hash; a Durable Object
    gets 30 s. Hash: PBKDF2-SHA256 with a per-user salt, at the highest iteration count Workers allow.
  - `Lobby`: presence, the shared lobby list, Quick Play queues, parties, chat. It uses hibernating WebSockets, so
    it costs nothing while people only sit in menus.
  - `Match`: one per match, placed near the players, running the authoritative 20-tick loop. It shuts down when the
    match ends or empties.
- **Netcode:** clients send inputs only, batched 2 ticks per message (10 messages a second instead of 20). The
  server validates reach, cooldowns, speed and inventory. The client predicts its own movement and reconciles; others
  are interpolated about 100 ms behind; hits get limited lag compensation (up to 200 ms). Binary messages, a version
  check on connect, a 30 s reconnect grace.
- **Free-plan budget (checked 2026-12-04 on Cloudflare's pricing page):** 100,000 Durable Object requests a day
  (incoming WebSocket messages count 20 to 1), 13,000 GB-s of duration a day, 100,000 SQLite rows written a day.
  - Requests: 5 players x 10 messages a second = 2.5 requests a second, so about **11 hours of play a day**.
  - Duration: a running match object is billed at 128 MB, so 13,000 GB-s is about 29 match-hours a day. Two or three
    matches at once for 5 players gives about **10 to 14 hours a day**.
  - So the expected daily ceiling is **about 9 to 11 hours of 5-player play**. The server counts its own usage, the
    Owner panel shows it, and when a limit is reached the game shows a clear message with the reset time (00:00 UTC);
    offline training keeps working. No paid feature is turned on without asking you.

## 5. Kits, weapons and modes

As in spec sections 6 to 8, 13 and 14. The defaults in section 8 (armor 20% and 16%, potion 6 HP with a 3 s
cooldown, 5 wind charges, 32 blocks, SMP regeneration) are what the mockups show; they are confirmed with you in
stage 3 with the balance report. The hotbar has 6 slots, keys 1 to 6, each key printed on its slot.

**Weapon material follows the mode** (your rule, 2026-12-04: "the material depends on what the specific gamemode
uses"). The spec sets armor only, so weapons follow the MCTiers-style kit each mode is based on:

| Kit | Weapons |
|---|---|
| Sword | diamond sword |
| Axe and Shield | diamond axe, diamond sword, shield |
| Mace and Spear | mace, diamond spear |
| UHC Lite | diamond sword, diamond axe, bow, shield |
| Pot Lite | diamond sword |
| SMP Simple | netherite sword, netherite axe, shield |

Material changes the look only; damage stays as in section 6 so kits stay equal.

**Crystal Lite (your addition, 2026-12-04; see docs/SPEC_ADDITIONS.md):**
- A casual-only kit: a sword, armor, and a crystal tool. One button places a crystal at the spot you aim at and sets it
  off.
- It has a visible warning, a long cooldown, and the 14 HP rule.
- It is built in stage 3. In the mockups it shows on the Play screen with a "Casual" tag. In Ranked it is greyed out,
  with the reason "Casual only".
- Its tool is an original pixel crystal on an iron base, not Minecraft's end crystal.

## 6. Minecraft feel and look

- **Movement (Java per-tick values):** gravity 0.08, vertical drag 0.98, ground friction 0.6 x 0.91, jump 0.42,
  sprint x1.3, sneak x0.3, sprint-jump boost 0.2 (walk 4.3, sprint 5.6, sneak 1.3 blocks per second). Tests check
  them; stage 3 lists every combat value with its source.
- **Combat (section 5):** 1.9+ attack charge, sprint-hit knockback, falling crits at 90% charge or more, 10-tick hurt
  immunity, shields that block the front, axes that disable shields. Hit feedback (sound, particles, hit marker,
  damage tilt, light hit-stop) is adjustable.
- **Look (section 23):** Minecraft's style with new art: 16x16 pixel block textures and items, Minecraft's character
  proportions (head 8, body 12, arms and legs 12 pixels tall), hearts and a hotbar in the HUD. Nothing is copied from
  Mojang's files.
- **Holding and poses (RESEARCH.md sections 1 to 3):** items sit in the hand with Minecraft's own hold numbers. Swords
  and axes tilt forward. The mace is held a little bigger. The spear points forward, at 1.0x (your call, 2026-12-04:
  smaller than Minecraft's 1.7x). The shield is a plate with a handle.
- **Player poses:** come from Minecraft's player animation: holding (arm 18° forward), shield raised, bow drawn,
  attack swing, walking, sprinting, crouching and idle breathing.
- **First person:** a hand that holds something shows only the item, as in Minecraft. You found Minecraft's
  first-person size too big and thick, so items there are about 40% smaller, and every held item is 0.6 of a pixel
  thick instead of 1.
- **Sound (section 24):** human-made recordings under licences that allow it (for example CC0 libraries), each
  download asked first, all listed in the credits.

## 7. Screens and navigation

- A fixed left side bar in every menu: Play, Rankings, Social, Customize, Events, Profile; Settings and Owner (owner only) at
  the bottom. Icon plus word. One screen manager with a stack: every screen has Back, Esc always works, at most one
  popup at a time.
- Home: your character in the animated 3D scene, one large Play button that starts your last mode (kit and map shown
  on it), three suggested activities, friends online, the activity feed.
- Play: Quick Duel (largest), then Modes, Challenges, Custom. Any mode within 3 clicks; `/` opens search.
- Buttons have hover, pressed, disabled-with-reason and loading states; every network action has a timeout, an error
  and Retry.
- Layouts fit 1366x768 and 1280x720 at 100% to 150% zoom and scroll instead of clipping.

- **Rankings (built like MCTiers, RESEARCH.md section 4):**
  - Tabs: Overall plus one per kit, and an Everyone / Friends switch.
  - Overall list:
    - a gold, silver or bronze slanted rank plate with the player's bust
    - the player's name and title line, e.g. "Combat Master (205 points)"
    - a region badge
    - a round icon per kit with the tier under it
  - Clicking a player opens their card: bust in a ring, title, region, overall place and points, every tier, and
    Challenge.
  - A kit tab shows five tier columns (Tier 1 to Tier 5) with High or Low marked and region as the row's edge colour.
  - Points per tier and the title ladder are shown on the page.
  - Each kit counts your best tier ever (peak), as on MCTiers.

- **More detail (your note, 2026-12-04: "WAY too simple and undetailed"):** every menu screen now carries more game
  art and real game information. Each screen still has one obvious main button.
  - **Top right on every menu screen:** region and ping, your level with an XP bar, coins, your party (you plus open
    places), and notifications.
  - **Side bar:** pixel icons, your account card with level, and the line "Unofficial fan project" (spec section 2).
  - **Home:**
    - your character on a stone block, with a Minecraft name tag, your title and what you wear
    - the Play card with the map's picture, your tier and progress in that kit, the wait time, who is waiting, and
      your last 5 duels
    - quests with segment bars, coin and XP rewards, and when they renew
    - friends grouped as Playing and Online, with what they are doing
    - an activity feed with icons and times
  - **Play:**
    - kit tiles with 3D item art, your tier crest and how many are waiting for each kit
    - map tiles with a one-line description
    - the queue panel with who is waiting
    - mode cards with their items, player counts and wait times
    - a custom-lobby code typed into slots
  - **Kit preview:**
    - a Minecraft-style hotbar
    - an item tooltip in Minecraft's style
    - a bar for each stat: damage, cooldown, reach
    - three rule tiles: healing, reset, armor
  - **Result:**
    - a Victory banner with the score and both heads
    - rating change drawn on the tier bar
    - each round with the hearts left and the time
    - stats with icons
    - one tip
    - rewards: coins, XP, level, quests
  - **Profile:**
    - a banner with your clan, level, region, overall place and showcased badges
    - a crest per kit with progress and points
    - recent duels with heads, kit, score and rating change

The mockups (main menu, play screen, HUD, kit preview, result screen, profile, rankings), the design system and the
game icon options are linked from the stage 1 handover. The HUD stays as it was, because section 26 asks for exactly
those elements and no clutter. It only gained the tier crest on the name plate, a ping icon and a shield icon.

## 8. Design system (for every screen)

- **Colours:** background `#0A0D14`, panels `#121826` at 82% over a blurred world, raised `#1A2234`, lines
  `rgba(255,255,255,0.08)`, text `#E9EDF5`, secondary text `#9AA6BC`, accent blue `#4C8DFF` (the player can change
  it later, with contrast correction), good `#3DD68C`, danger `#FF5A5F`, crit gold `#FFC145`.
- **Tier badges:** HT is filled, LT is outlined. Tier 1 gold, 2 silver, 3 bronze, 4 teal, 5 slate.
- **Type:** Chakra Petch (headings, numbers, buttons; squared, game-like) and Inter (body). Both are SIL Open Font
  License fonts, self-hosted and trimmed to the characters used.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48. Corner radius 6 (cards, buttons), 999 (pills).
- **Motion:** 120 to 180 ms ease-out for UI; nothing bouncy. Reduced motion turns movement into fades.
- **Shared parts:** primary, secondary and ghost buttons; cards; tabs; toggles; sliders; pills; one popup style; toasts
  in the top-right corner.
- **Detail layer (2026-12-04):**
  - **Pixel icons:** 24 hand-drawn 16x16 icons in the item style, shown at 2x (tools/art/ui_icons.py).
  - **Tier crests:** gold, silver, bronze, teal and iron for tiers 1 to 5. Two chevrons mean High, one means Low.
  - **Slots and tooltips:** Minecraft-style bevelled slots, and an item tooltip that is a dark violet box with a
    glowing frame.
  - **Bars and chips:** a green segmented XP bar, segment bars for quests, coin and reward chips.
  - **Panels:** panel headers with an icon tile and a dotted pixel rule, small pixel corner marks on some panels, and
    a faint 4-pixel dither on panels.
  - **Play button:** stepped pixel corners with a bevel, like a block.
  - **Corners:** radius 6 for cards and buttons.
- **Game icon:** seven options drawn in code (docs/stage1/review/icon-options.png and icon-options-2.png). D, a 3D gold
  crest with crossed diamond swords, is in the mockups until you pick.

## 9. Stage plan

As in spec section 46. Stage 2 (first playable) delivers: accounts (register, log in, recovery codes, stay logged in),
the main menu and design system, online Sword duels with rounds (first to 3) on one duel arena, a training bot,
Minecraft-style hit feel and sounds (section 6), the Low preset measured on a throttled CPU, and an automated visit of every
screen. Each stage ends with a link, a test checklist and a stop for your OK.

## 10. Testing

- Unit tests (Vitest): movement numbers, combat maths, the 14 HP rule, rounds, matchmaking, ratings.
- Browser tests: an automated visit of every route at both resolutions and at 150% zoom (no screen without a way
  out), plus screenshots of every screen.
- Online: two-client duels against a local Worker, a 10-player load test with 150 ms simulated ping and packet loss.
- Security: a modified client tries every owner action and must fail.
- Performance: there is no Chromebook here, so Chrome's CPU throttling (4x and 6x) stands in. The handover reports
  those numbers honestly; the real-device number needs you to try it.
