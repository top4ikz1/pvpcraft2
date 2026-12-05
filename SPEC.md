# FINAL BUILD PROMPT: PvPCraft 2

Attach the original PvPCraft HTML file along with this prompt.

**Start here:** Read this whole document first and save it as SPEC.md. Ask me your questions as multiple choice, then do stage 1 only. Reread the relevant sections before each stage. If two rules conflict, tell me; stability and fairness come first. Items marked (defaults) are proposals I have not confirmed: check them with me at the stage where they matter.

---

# PART A: FOUNDATION

## 1. Your job
Name the game PvPCraft 2. Build a fully online rework of the attached original PvPCraft: a very custom, Minecraft-style PvP game in the browser, with a tier system inspired by MCTiers. It must be deep and polished underneath but simple to understand and play. "Simple" means clear controls and menus, NOT a bare 3D scene with one sword. I don't write code, so you write, test and explain everything, and give me click-by-click steps for anything only I can do.

The attached file is a minified build. Use it as the reference for feel, features and numbers; write clean new TypeScript source instead of patching it. Do not use the separate "early" version as the base.

## 2. Design pillars (in priority order)
1. Stable: no crashes, stuck screens or dead buttons.
2. Pure skill: everyone in a match has equal gear. Nothing bought or grinded changes combat.
3. Easy to play on a Chromebook: every ranked mode works with simple inputs.
4. Minecraft and MCTiers feel: physics, knockback, sprint hits, criticals, shields, timed swings, kits, tiers.
5. Fun to come back to: mastery, variety and friends. No loot boxes, no paid items, no streaks that punish missing a day, no fake urgency.

Use original textures, sounds, names and logo (or properly licensed ones, with credits). Do not copy Mojang assets. Label it an unofficial fan project.

## 3. How to work with me
- Before coding, ask me about anything unclear, using multiple-choice questions where possible.
- Explain in plain words. Keep a PROGRESS file, a changelog and a known-problems list.
- Do not silently remove or simplify a requested feature. Say what you changed and why.
- Commit after each working step so we can roll back.

## 4. Platform and controls
- Desktop browsers, with a weak school-class Chromebook as the minimum target: steady 60 FPS on Low, playable load on slow Wi-Fi, small initial download.
- Mouse and keyboard is primary. Also fully playable on a trackpad.
- No mode may require rapid hotbar swapping, very fast clicking, or more than two mouse buttons. No middle click, no scroll wheel requirement.
- Rebindable keys, toggle sprint, toggle sneak, optional "hold to attack when charged" ONLY in training (never ranked), sensitivity, FOV, GUI scale, colorblind modes, reduced motion.
- Never rely on Ctrl+W or other browser-reserved shortcuts. Handle lost pointer lock with a clear "Click to resume" screen.
- Do not add anything designed to get around school or network filters (no mirror hopping, disguised hosting or proxies). If the server is unreachable, say so and offer offline bots.

---

# PART B: GAMEPLAY

## 5. Combat
Movement, knockback, sprint resets, jump resets, strafing, combos, hit timing and shields should feel exactly like modern Minecraft Java Edition (1.9+ timed combat). Research the real mechanics, document each value with its source, and test them. Only the weapon damage and limits in section 6 deliberately differ, for balance. Tell me wherever you cannot match it.

- Fixed 20 ticks per second simulation. Movement: walk, sprint, sneak, jump, momentum, air control, edge sneaking, void and fall damage.
- Timed swings with a visible charge indicator; early swings do much less damage.
- Sprint hits add knockback; falling attacks crit (1.5x at 90% charge or more); short hit immunity window.
- Shields block the front, take time to raise, and can be disabled by axes.
- Every hit gives feedback: sound, particles, hit marker, damage tilt, light hit-stop on big hits. All adjustable.
- Show a death recap: who, with what, damage dealt and taken.

## 6. Weapons and items
Keep: Sword, Axe, Shield, Spear, Mace, Bow, Wind Charge, golden apple, simple healing potions, a few blocks and a water bucket (only in kits that list them).
Remove: Twin Daggers, Double Axe, Maul, Scythe, orbital strikes, Railgun, OMC MK1, full-speed crystal PvP (crystals come back only as the Crystal Lite kit in section 7), elytra, and anything else fantasy-like or input-heavy.

Starting values (20 HP). Put ALL numbers in one config file:
| Weapon | Damage | Cooldown | Reach | Role |
|---|---|---|---|---|
| Sword | 7 | 0.6 s | 3 | Combos, small sweep |
| Axe | 9 | 1.0 s | 3 | Disables shield for 3 s |
| Spear | 6 | 0.8 s | 3.75 | Spacing; sprint bonus 1.15x; weaker up close |
| Mace | 5 | 1.1 s | 3 | Fall smash, total hit capped at 12 |
| Bow | 3 to 8 by draw | draw 1 s | ranged | Limited arrows |

Hard rule: no single hit, including crits and fall bonus, can take a full-health player below 6 HP. (The original allows a mace smash of up to 28.) A missed smash must leave the attacker punishable.

These are starting points, not proof of balance. Build a headless simulator and bot-vs-bot tests that report win rate and time to kill per matchup. Target 15 to 30 seconds for an even duel, and no kit above about 55% in mirrored-skill tests of mixed-kit modes. Show me the report before changing numbers.

## 7. Kits (equal for both sides)
- Sword: sword, iron armor.
- Axe and Shield: axe, sword, shield, iron armor.
- Mace and Spear: spear, mace, limited wind charges, medium armor.
- UHC Lite: sword, axe, shield, bow, 8 arrows, 3 golden apples, a few blocks, 1 water bucket. No natural regeneration.
- Pot Lite: sword, iron armor, healing potions used with ONE key that throws at your feet, with a cooldown. No inventory refilling.
- SMP Simple: sword, axe, shield, armor, 2 golden apples, 3 wind charges.
- Crystal Lite (casual only; added 2026-12-04): sword, armor, and a crystal tool where ONE button places and detonates a crystal at the aimed spot. It has a visible warning, a long cooldown, and follows the rule that no single hit can take a full-health player below 6 HP. No hotbar swapping or fast clicking. This replaces the full removal of crystals; full-speed crystal PvP stays out.
- Any other hard Minecraft or MCTiers mode is offered only as a simple version like this. Propose these to me before building them. (added 2026-12-04)
Maximum 6 hotbar slots. Number keys 1 to 6, plus an on-screen hotbar that shows each key.

## 8. Kit and weapon details (defaults)
Confirm these with me before building them.
- Armor damage reduction: iron 20%, medium 16% with 5% faster movement. Both sides of a duel always match.
- Sword kit: slots Sword. No healing during a round.
- Axe and Shield: Axe, Sword, shield in off-hand. No healing during a round.
- Mace and Spear: Spear, Mace, 5 wind charges. No healing during a round.
- UHC Lite: Sword, Axe, Bow, golden apples, blocks (32), water bucket; shield in off-hand. Healing from apples only.
- Pot Lite: Sword and 5 healing potions (6 HP each, 3 s cooldown).
- SMP Simple: Sword, Axe, golden apples, wind charges; shield in off-hand; slow Minecraft-like regeneration.
- Everything is restored between rounds.
- Bow: visible draw meter and arrow arc in training only. Water and cobwebs: placed water disappears at round end. Blocks: only placed blocks can be broken in duels.

## 9. Movement, healing and pickups
- Pure Minecraft movement plus map features: jump pads, wind charge jump spots, ladders, water, cobwebs. They must be fun, readable and never annoying: no long trapping, no random punishment, symmetric placement, tested for exploits. Ranked maps use them sparingly.
- Healing depends on the kit, following each MCTiers-style kit. Document the rule per kit and show it on the kit preview.
- Last One Standing: identical starting kit plus visible, evenly placed pickups. No random loot chests.

## 10. Default controls
WASD move, Space jump, Ctrl or double-tap W sprint, Shift sneak, left mouse attack, right mouse use or block, 1 to 6 hotbar, F swap off-hand, E shop or items, Tab scoreboard, Enter chat, B emote wheel, Esc menu. Provide Mouse and Trackpad presets (trackpad: toggle sprint on, optional key for use or block, adjustable sensitivity). All rebindable. Watch for Ctrl shortcuts the browser reserves.

## 11. Training area
Aim and tracking drills, combo and sprint reset trainer, mace and wind charge courses, custom bot sandbox. Each drill has scores, personal bests and friend ghosts.

## 12. Learning the game
- A skippable playable tutorial under 3 minutes: move, sprint hit, charge timing, critical, shield, axe disable, win one round.
- Contextual tips as you play, each shown once, with an off switch.
- Optional advanced lessons per kit with measurable goals, and replayable from Training.

---

# PART C: MODES AND MAPS

## 13. Modes
Only modes that need rounds have rounds.
| Mode | Players | Structure |
|---|---|---|
| Duel (any kit) | 1v1 | Rounds, first to 3 |
| Team Fight | 2v2, 3v3 | Rounds, first to 3, no respawn within a round |
| Last One Standing | 4 to 12 | Rounds, shrinking arena, first to 2 |
| Capture the Flag | 2v2 to 6v6 | One continuous match, pick a kit, 5 s respawn, equal map pickups off by default, first to 3 captures or 8 minutes, overtime |
| BedWars Lite | 2 to 4 teams | One continuous match. Auto-collected currency, a one-click shop with about 8 items, one-button bridging assist, player picks Quick (about 8 minutes, tiny shop) or Full (about 15 minutes, upgrades and more items), sudden death |
| Training | solo | Dummies, aim and timing drills, adjustable bots |
Spawn protection ends the moment you attack. Spectate teammates when eliminated.

Round flow: loading, 5 s countdown (movement locked), fight, round result with score, full reset of health, items, cooldowns, projectiles and map, next countdown. After the match: result screen, stats, Rematch, Queue Again, Main Menu.

## 14. Team modes in detail (defaults)
- Team Fight: balance teams by rating; friendly fire off; eliminated players spectate teammates; after a time limit of 3 minutes the arena shrinks.
- Capture the Flag: carrier is visible to all, moves 10% slower, cannot use wind charges; dropped flags return after 15 s or on a teammate's touch; you need your own flag home to score.
- BedWars: iron every 1.5 s and gold every 8 s at each base, rarer gems at the center; a broken bed ends respawns; 5 s respawn; sudden death removes all beds. Put every price and upgrade in the config file and tune with tests.

## 15. Full BedWars shop
- Blocks, swords, armor tiers; bow, arrows, wind charges; traps and base upgrades; healing, ender pearl with an aim arc preview, TNT.
- One key opens the shop; large buttons, favorites row, one-click buy, clear prices. No drag and drop needed.
- Quick mode uses a small subset. These items exist only in BedWars. Everyone has the same prices and income rules.

## 16. Map selection (all methods)
- Quick Duel: each player may ban one map, then random without immediate repeats.
- Casual and team modes: vote from three, ties random.
- Custom lobbies and challenges: host chooses Ban then random, Vote, Random no repeats, or a specific map.
- A 10 second timer, with default random if no input. Add favorites.

## 17. Maps
Themes: sky islands, lava and ice, temple and jungle, neon night city.
At least 3 duel arenas, 2 team maps, 2 last-one-standing maps, 2 capture-the-flag maps, 2 BedWars maps. Mirrored or rotationally symmetric for fairness, with a distinct theme each. No spawn traps or camping spots.

## 18. Maps in detail (defaults)
- Duel: Cloudstep (sky islands), Frostforge (lava and ice), Vine Court (temple and jungle).
- Team: Neon Crossing (night city), Twin Spires (sky islands).
- Last One Standing: Sinking Temple, Molten Ring.
- Capture the Flag: Jungle Gates, Neon Districts.
- BedWars: Sky Archipelago, Ember Isles.
Show me a top-down layout and screenshot of each before finalizing. Include size, spawns, hazards, void edges and where jump pads or wind spots sit.

## 19. Playing with about 5 people
Design for about 5 real players online. 1v1 and 2v2 must feel great with no bots. Larger modes must be fully fun with bots filling empty slots. Use one shared lobby list showing who is online and what they are waiting for, with one-click Join and Challenge. Do not split players across many queues. Tiers and leaderboards must still make sense in a tiny group (show personal bests and head-to-head records).
- One main Quick Play button. Players may tick several modes; the first to fill wins.
- After about 15 s offer bots to fill. Bots have 4 skill levels, human-like reaction delay and aim, and are clearly labeled.
- Matches with bots never change ranked tier.
- Parties up to 6, friend codes, rematch, public and private custom lobbies with a 6-character code, spectating.

## 20. The 10-minute visit (the main experience is quick duels)
- From page load, a returning player is in a duel within 20 seconds on school-class hardware.
- Kit and map are preselected from last time. Change either without leaving the queue screen.
- While waiting, play a warm-up arena. If a real player does not appear in 15 s, offer a bot duel immediately, and offer to switch if a human arrives before round 1.
- After a duel: result, damage dealt, accuracy, longest combo, one useful tip, rating change, then a large Rematch button. Next fight in under 5 seconds.
- One 10-minute visit should fit about 5 to 8 duels and always show visible progress.
- Stopping is easy: no penalty for leaving between matches.

## 21. Final kill, social fun and waiting
- Final kill: about 3 seconds of slow-motion replay, then a short victory pose scene. Both skippable; total under 6 seconds.
- Emotes, victory poses, GG and reaction buttons, MVP spotlight based on a visible formula.
- Waiting mini-games: target range, parkour sprint, block-break race, wind charge jump challenge. Leaving for a match is instant.

---

# PART D: LOOK, FEEL AND SCREENS

## 22. Menus and UI (the original has stuck screens, cut-off layouts and dead buttons)
- Navigation follows the side bar in the Simple access section. Any mode reachable in 3 clicks.
- One central screen manager with a stack. Every screen has a visible Back button and Esc works everywhere. No screen without an exit.
- Every button has hover, pressed, disabled (with reason) and loading states. Every network action has a timeout, error message and Retry. Block double submits.
- Layout must fit 1366x768 and 1280x720 at 100% to 150% zoom, with scrolling instead of clipping.
- Modern, clean style (sleek panels over the blocky world), readable font, short plain labels, a skippable tutorial.

### Visual design (top priority: super clean)
- Before building screens, make a small design system: one color palette, one distinctive heading font plus a very readable body font, a spacing scale, and shared buttons, cards, tabs, toggles and popups. Every screen uses only these.
- Show me mockups of the main menu, play screen, HUD, kit preview, result screen and profile, and wait for my approval.
- Uncluttered: one obvious primary button per screen, generous spacing, consistent icons, little text.
- The game opens on a main menu: animated 3D scene with my character, a large Play button, friends online at the side. No walkable lobby needed.
- Game world: the look of the original PvPCraft, but far better: richer textures, lighting, water, sky, animations and particles, all adjustable, with a Low preset for Chromebooks.
- Mode cards show a picture, one-line rule, kit and player count.
- HUD: uncluttered, with exactly the elements in the Fair HUD section.
- Smooth short transitions (under 200 ms), satisfying click sounds, clear round and victory banners, tier badges that look worth earning.
- Check every screen with screenshots at both target resolutions and fix overlap, clipping and misalignment before calling a stage done.

### Deep personal customization
Every player gets a Customize screen with a live 3D preview, search, filters, undo, reset and several saved presets.
- Character: many premade skins, mix-and-match parts (hair, face, tops, bottoms, shoes) with color pickers, an in-game pixel skin editor, 64x64 skin upload, classic and slim arms, capes, hats and accessories. Cosmetics never change hitboxes or make a player harder to see.
- Weapons and effects: looks per weapon, swing trails, hit particles, hit sounds, kill effects, shield designs, victory poses, emotes.
- HUD and controls: drag, resize and fade every HUD element; crosshair editor (shape, size, gap, thickness, color, outline); full keybinds; slot order saved per kit; export and import settings as a code.
- Profile and menus: banner builder, titles, badges, name color, theme accent color, menu background, showcased stats.
- Unlocks: most items free from the start. Rare ones are earned through tiers, quests and achievements, and each shows exactly how to get it.
- Kits: players may only rearrange slots. Items and stats stay identical.
- Uploaded skins and custom art: validate size and format on the server, allow report and hide, give the owner (me) a removal tool, and let players turn off others' custom skins.
- Settings and presets are saved to the account.

## 23. Art direction: what to avoid
- No AI-looking art: no generated paintings, mushy textures, inconsistent icons or random glow. Pixel textures and icons are hand-authored in code or taken from properly licensed human-made packs, in one consistent style.
- No anime or over-the-top effects, speed lines or screen-filling auras.
- No bouncy, elastic or childish motion. Use quick, precise easing: 100 to 200 ms for UI.
- No floaty or stiff characters: weighted walk and sprint cycles, arm swing timed to damage, landing dip, hurt reaction, blended transitions.
- Effects never hide opponents or the crosshair.
- Show me a style sheet with sample textures, icons, one character and three effects before producing the rest.

## 24. Animations, VFX and audio (very important)
- The feel of the best TikTok PvP edits, but readable during real play: weapon trails, impact flashes, crit bursts, combo counter, shield-break shatter, mace shockwave, kill effects, final-kill slow motion, round banners, victory scenes, rank-up and unlock sequences.
- Animated UI everywhere: screen transitions, hover and press motion, counters, card reveals. Never block input; every long sequence is skippable.
- Effect packs (clean, sharp, minimal, heavy impact) chosen per player, with sliders for intensity, shake, flashes, particles, slow motion and UI motion. Reduced-motion and no-flash options. Auto-lower effects to hold frame rate on Chromebooks. Slow motion never changes the live simulation.
- Audio: clean, instant, punchy PvP sound. Use mainly human-made recorded sounds and music with licenses that allow this (for example CC0 libraries), not mostly AI-generated. List every source in credits. Sound packs and per-category volume.
- Almost everything visual and audible is customizable.

## 25. Simple access (many features, never confusing)
- Fixed left side bar everywhere in menus: Play, Social, Customize, Events, Profile, with Settings and Owner (owner only) at the bottom. Icon plus word.
- Home shows only: my character, one large Play button that starts my last mode, three suggested activities, friends online, and the activity feed.
- Play screen order: Quick Duel (largest), Modes, Challenges, Custom. Quick Duel takes one click from Home.
- Any feature within 3 clicks. A search box (key: /) finds any mode, setting or cosmetic. Recently used and favorites appear first.
- New features unlock into view gradually through short hints; nothing is permanently hidden, and a Show Everything switch exists.
- Settings are split into Basic and Advanced. Every setting has a one-line explanation, preview and reset.
- Never more than one popup at a time. Rewards collect into one summary screen.

## 26. Fair HUD
- Default HUD: health, hotbar, charge, cooldowns, score, round, timer, combo, ping.
- Everyone also sees opponent health bar, tier badge, shield and cooldown hints, and damage numbers.
- Players may move, resize, recolor, fade or hide elements. No option may reveal anything others cannot see (no through-wall display, no extra trackers, no assists). Only the owner mod menu can.

## 27. New account personalization
After registering, a guided setup with a live preview lets the player pick everything: skin or upload, body parts and colors, cape and accessories, name color, banner, title, UI accent color (any color, with readable-contrast correction), menu background, HUD layout, crosshair, effect pack and intensity, hit and kill effects, sounds and volumes, keybinds, mouse or trackpad preset, graphics preset, favorite kit and slot order, privacy and chat options.
- Short steps with a progress bar, Back on every step, "Skip, use defaults" and "Randomize look".
- A minimum path takes under 30 seconds. Everything can be changed later.
- Default theme: dark with one bright accent (blue until the player chooses). Progress saves if the page closes.

## 28. Screen-by-screen specification
For each screen below, deliver loading, empty, error and normal states, plus keyboard and mouse behavior.
- Login and Register: show password toggle, clear rules, recovery codes with copy and download, forgot-password flow using a code.
- Home: as in section 25.
- Play and Queue: mode cards, kit preview, estimated wait, cancel, who else is waiting.
- Lobby (custom): code, invite, teams, kit, map, rules, ready, host controls, chat.
- Match HUD: as in the Fair HUD section.
- Pause menu: Resume, Settings, Controls, Leave (with confirmation in ranked). The online match continues.
- Results: as in section 20, plus replay and report.
- Social: friends, requests, messages, party, clan, blocked.
- Customize: categories, live preview, presets.
- Events: daily, weekly, season, tournaments, challenges.
- Profile: tiers per kit, history, statistics, achievements, replays.
- Settings: Controls, Video, Audio, HUD, Accessibility, Account.
- Owner: players, reports, matches, announcements, events, mod menu settings, action log.
- Connection problems: reconnecting overlay, countdown, return to Home.

---

# PART E: ACCOUNTS, SOCIAL AND PROGRESSION

## 29. Full accounts and social
- Required account with username and password (salted, hashed with a slow algorithm) and one-time recovery codes. No email or real name. Not just typing a name to join.
- Register, log in, stay logged in, log out, change password or username, device list, log out other devices, delete account, login rate limits.
- Profile, match history, stats, settings and cosmetics synced to the account.
- Friends, requests, online status, parties, blocking.
- Full chat: lobby, match, team, party and direct messages, emoji, history, replies. No automatic word filter or auto-deletion. Each player can mute, block and report; the owner can delete messages and mute. Keep rate limits against spam, and always escape text so it cannot run code.

## 30. Friends and rivalry
- Direct duel invite, custom rules per challenge, head-to-head rivalry record with streak and favorite kit, weekly friend leaderboard.
- No wagering of coins or items.

## 31. Notifications
- Friend online, challenge or party invite, event or tournament starting, reward unlocked.
- Small corner cards, never covering combat; held until the round ends. Each type can be turned off, with a Do Not Disturb switch. No notifications pressuring players to return.

## 32. Clans
- Create, name, tag, banner editor, invite, roles (leader, officer, member), leave, kick, disband, transfer leadership.
- Clan chat, clan page, member stats.
- Clan levels from playing together, with cosmetic rewards only.
- Clan wars: challenge another clan, pick a time, 2v2 or 3v3 or a series of duels, shared score, history. Work with few members.
- Clan leaderboard per season and all time. With very few players, one-person clans can still take part in a duel ladder.

## 33. Tournaments
- Any player can create a quick bracket; the owner can schedule official events with special banners and rewards.
- Options: kit, 1v1 or 2v2, single or double elimination, round robin for 3 to 6 players, rounds to win, bot fill, start time.
- Sign up, check in, visible bracket, ready button, spectate other matches, 2 minute no-show timer, reconnect grace, champion screen and history.
- Official and player events are clearly marked. Bots can fill but are tagged, and player-made events with bots give no rare rewards. Limit rewards so repeated private brackets cannot be farmed.

## 34. Never feels dead
- Bots populate the lobby list, quick duels, team fights and larger modes. Every bot always carries a clear BOT tag in lists, chat, nameplates, feeds and results. Bots never count as online humans.
- Bots play like believable people: reaction time, aim drift, missed swings, strafing habits, sprint resets at higher levels, retreating to heal, adapting a little within a match. No reading hidden inputs, no impossible reach or aim.
- At least 12 named bots with personalities, preferred kit, skin, difficulty and short chat lines. Examples: a patient shield user, a reckless rusher, a spacing expert with the spear, a mace jumper. Write original names and lines; keep them friendly and not repetitive; allow muting bot chat. Bots never pretend to be human if asked, and never pressure anyone to keep playing.
- Live activity feed of real events: wins, streaks, rank-ups, challenge records, tournaments. Bot events are tagged.
- Daily event and rotating mode with a set reset time, weekly bot boss challenge, a bot ladder, aim and movement time trials, ghost records of friends, and personal bests.
- The lobby shows who is doing what, with one-click Challenge, Spectate and Join.
- Bot activity must respect the Cloudflare budget: simulate matches only when a real player is in them. Offline or training bots run in the browser.

## 35. Bot personalities
All keep the BOT tag and the fairness rules in section 34. Create at least three named bots of each, at different skill levels.
- Reckless Rusher: sprints in, chains attacks, overextends, punishable.
- Patient Defender: shields, waits for charge, counters, vulnerable to axes.
- Trickster: feints, wind charge mace jumps, odd strafing, sometimes misses big.
- Coach: friendly, eases off after your mistakes in practice, gives one concrete tip after the fight.
Each has a profile card, skin, favorite kit and map, original chat lines, and your record against it.

## 36. Progression
- Tiers per kit, from LT5 up to HT1, driven by a hidden rating with 5 placement matches. Per-kit leaderboard and an overall one. Seasons last about one week: skill rating and tier carry over, season points and the weekly race reset.
- Ranked modes are Duels (per kit) and Team Fight; all other modes are casual. Coins buy cosmetics only: skins, name colors, weapon trails, kill effects, titles. Earned only by playing.
- Daily and weekly quests that stack for a few days, and achievements.
- Prevent farming: no rewards for repeated matches against the same friend beyond a limit, none for idle players.

## 37. Tiers and cosmetics (defaults)
- Tier order low to high: LT5, HT5, LT4, HT4, LT3, HT3, LT2, HT2, LT1, HT1. Show progress to the next tier; protect against dropping for 3 matches after a promotion. Each new highest tier unlocks a badge and one cosmetic.
- Typical earnings should buy a common item about every session. Publish all prices and earn rates in the config file. Launch with at least 24 skins, 6 trails, 6 kill effects, 6 hit sound sets, 10 capes or accessories and 20 titles.

## 38. Statistics
- Wins, losses, streaks, accuracy, longest combo, damage dealt and taken, shield blocks, crits.
- Head-to-head against each friend, and progress graphs by day and season, filtered by kit and mode. Bot matches are shown separately.

## 39. Extra features
- Tournaments and clans: see their own sections.
- Replays saved from match data, with slow motion, camera angles, highlight detection and clip export.
- Themed seasons with earnable rewards.

## 40. Rules, accounts, rewards and extras
- Quitting a ranked match counts as a loss if the player does not reconnect within 30 s. Server crashes count for nobody.
- Lost password and recovery codes: security questions (answers hashed, rate limited, avoid easily guessed or personal questions) or an owner-issued one-time temporary password that must be changed at next login. Log both.
- Usernames are fixed; display nickname is flexible. Always show the username on the profile and in reports.
- Coins come fast: something new in most sessions. Plan enough cosmetics and show the earn rates.
- Quests: playing and winning, skill feats, team and friend quests, trying other modes.
- Extras: photo mode (not usable to scout in live matches), harmless secret easter eggs, in-game patch notes, feedback and bug button visible to the owner.

---

# PART F: TECHNOLOGY AND OWNERSHIP

## 41. Online architecture
- Cloudflare: static client on Pages, a Worker for the API, Durable Objects (SQLite backend) for matchmaking and one per match, SQLite or D1 for accounts and ratings.
- Server authoritative: clients send inputs only. Client prediction, reconciliation, interpolation of others, and limited lag compensation for hits.
- Binary messages, version check on connect, 30 s reconnect grace, clean handling of leavers, matches and empty rooms always shut down.
- Server validates reach, cooldowns, speed and inventory. Rate-limit everything.
- Everything online (site, API, matches, accounts, saves, skins, replays) runs on Cloudflare. Nothing is hosted on a player's computer. Place match rooms near the players and show ping. Minimize delay, and report measured latency honestly.
- Accounts: see the Full accounts section.
- Free tier budget: check current Cloudflare limits before designing. At the time of writing, the free plan lists 100,000 Durable Object requests per day (incoming WebSocket messages count 20 to 1) and 13,000 GB-s of duration per day. By estimate, 5 players each sending 20 messages a second would use the request limit in about 5.5 hours of play per day. So batch inputs, send less when idle, use hibernation outside matches, measure usage, show me estimated play hours per day, and fail with a friendly message. Never enable paid features without asking me.

## 42. Owner panel and mod menu (PvPCraft 2 only)
- Unlocked by an owner code that I will enter myself as a Cloudflare secret. Never put the code in source files, the client, logs or chat. Verify on the server, rate-limit attempts, bind owner rights to my account.
- Every owner action is checked server-side, so editing the client gives nobody else anything.
- Admin: ban, kick, mute, reset password, view reports, give or remove items, coins and ranks, announcements, events, live match list, spectating, server stats, action log.
- Mod menu, usable by the owner in every mode: fly, speed, god mode, noclip, teleport, spawn items and bots, hitboxes and debug info, live physics and damage changes, time control in training, freecam, one-click reset to defaults. Searchable, with keybinds.
- While a mod is active, show everyone a visible owner badge and do not change ratings, leaderboards or quest progress for that match.
- Mod menu: include as many useful tools as possible and propose more to me. It stays owner-only, checked by the server, with the owner badge and no effect on ratings, leaderboards or quests. (added 2026-12-04)

## 43. Identity, safety and upkeep (defaults)
- Propose an original logo, loading screens and short, confident, friendly text for my approval.
- Players may be young: collect as little data as possible, publish a short plain rules and privacy page, and offer report and block everywhere. Rules cover harassment, hate, sharing personal information, inappropriate skins and cheating. The owner decides penalties.
- Keep chat history and logs only as long as needed (default 30 days).
- Back up accounts and ratings, document how to restore, and use safe database migrations so updates never wipe progress.
- If a free limit is reached, show a clear message and the reset time; offline training still works.
- Give me step-by-step instructions for deploying, updating and rolling back.

---

# PART G: DELIVERY

## 44. Quality bar
- Automated tests for combat math, round logic, matchmaking, reconnects and every menu path.
- Load test with 10 simulated players and simulated 150 ms ping and packet loss.
- Error boundary with a "copy bug report" button.
- No placeholder buttons. Anything not built yet is hidden.

## 45. Acceptance checklist (all must pass)
- A new person can register, finish setup and start a duel without help.
- Two computers can play a full first-to-3 duel with correct score and reset.
- No screen can trap the player, tested by an automated visit of every route.
- Refreshing mid-match reconnects within 30 s.
- 60 FPS on Low on the target Chromebook, or report the real number.
- A non-owner cannot use any owner or mod action, even with a modified client. Test this.
- Every bot is visibly tagged.
- Every ranked mode is winnable with a trackpad.

## 46. Build order (stop after each stage, give me a link and a test checklist, wait for my OK)
1. Study the original; write a short design, bug list and screen mockups. Wait for approval.
2. First playable: full accounts, main menu and design system, online Sword duels with rounds, a training bot, core hit effects and sound, Chromebook performance.
3. Combat accuracy pass, all kits, balance report.
4. Full customization, effect packs, UI animation.
5. Friends, chat, parties, custom lobbies, spectating, owner panel and mod menu.
6. Team Fight and Last One Standing.
7. Capture the Flag, then BedWars Lite.
8. Tiers, leaderboards, quests, achievements, seasons.
9. Replays, tournaments, clans.
10. Polish, load test, final bug pass.
Never say something works unless you ran it. List known problems honestly.
