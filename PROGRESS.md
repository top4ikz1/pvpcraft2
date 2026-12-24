# Progress

| Stage | What | State |
|---|---|---|
| 1 | Study the original; short design, bug list, screen mockups | Done and approved 2026-12-04 |
| 2 | First playable: accounts, main menu and design system, online Sword duels with rounds, training bot, hit effects and sound, Chromebook performance | Done and live; approved 2026-12-05 |
| 3 | Combat accuracy pass, all kits, balance report | Built and live. 2026-12-22 you wrote "ok continue if u did everything i asked u"; I read that as the go-ahead. The questions in BALANCE.md and HARD_MODES.md are still open |
| 4 | Full customization, effect packs, UI animation | Live 2026-12-22, new menu look live 2026-12-23. You wrote "after u are done with everything, dont stop for anything", so stage 5 started right after. Try docs/stage4/CHECKLIST.md |
| 5 | Friends, chat, parties, custom lobbies, spectating, owner panel and mod menu | Live 2026-12-23. Try docs/stage5/CHECKLIST.md |
| 6 | Team Fight and Last One Standing | Live 2026-12-23. Try docs/stage6/CHECKLIST.md |
| 7 | Capture the Flag, then BedWars Lite | Live 2026-12-23. Try docs/stage7/CHECKLIST.md |
| 7+ | Fourteen kits (your words of 2026-12-23: "more kits and actually fun kits ... u pick") | Live 2026-12-23. docs/kits/PLAN.md |
| 7+ | New sounds, music, Minecraft armor and items, custom everything, Settings and pause menu made again (your words of 2026-12-23) | Live 2026-12-23. docs/custom/PLAN.md, try docs/custom/CHECKLIST.md |
| 8 | Tiers, leaderboards, quests, achievements, seasons (and the coin shop, daily event, weekly boss, bot ladder) | Live 2026-12-24. docs/stage8/PLAN.md, try docs/stage8/CHECKLIST.md |
| 9 | Replays, tournaments, clans | Not started |
| 10 | Polish, load test, final bug pass | Not started |

## Stage 1 deliverables

- `docs/stage1/DESIGN.md`: the short design, your answers, 15 conflicts in the spec with a decision each, the
  architecture and the free-plan budget.
- `docs/stage1/BUGS_IN_ORIGINAL.md`: problems found in the first PvPCraft.
- `docs/stage1/RESEARCH.md`: how Minecraft holds items and poses players, and how MCTiers ranks players, with
  sources.
- `docs/stage1/mockups/`: design system with the detail layer (pixel icons, tier crests, slots, tooltip, XP bar), game icon options A to G, main menu, play screen, HUD, kit preview, result screen,
  profile, rankings (built like MCTiers); screenshots at 1366x768, 1280x720 and 1280x720 with 150% zoom in `docs/stage1/mockups/shots/`.
- Art in Minecraft's style, all made in code (`tools/art/`, driven by `tools/make_mock_art.py`): item icons, 16x16
  block textures, 3D characters with slim arms holding their kit with Minecraft's hold numbers, each in a different
  pose, heads, 3D renders of a landscape, the duel arena,
  three maps and a first-person duel, and the style sheet (3D blocks and items, a character turnaround, three effects).
- `docs/SPEC_ADDITIONS.md`: your 2026-12-04 additions (Crystal Lite, simple versions of hard modes, mod menu tools), where they fit in the build order, and the proposed mod menu tools.
- Design canvas with every screen and the test checklist: https://claude.ai/artifact/U9VsABLm6TJLaEJ9w7EDCn

## Stage 2 deliverables

- **Play it:** https://pvpcraft2-final.trybanme.workers.dev (game server: https://pvpcraft2-api.trybanme.workers.dev).
- `docs/stage2/PLAN.md`: every stage 2 rule from the spec, ticked after it was run and checked, with the partial
  items and the decisions made while building.
- `docs/stage2/CHECKLIST.md`: what to try, step by step.
- `docs/stage2/NUMBERS.md`: speed (frame time with a slowed CPU, first download, slow connections) and the
  free-plan budget, with what could not be measured here.
- `docs/DEPLOY.md`: deploy, update, roll back, back up and restore, click by click.
- `CREDITS.md`: every sound, font and library and its license.
- Code: `shared/` (simulation, bot, protocol, config), `server/` (Worker and Durable Objects), `client/` (the game).
- Tests:
  - `npm test`: 26 unit tests of movement, combat, rounds and spawn protection.
  - `tests/online/`: 10 server tests (accounts, recovery, queue, full duel, reconnect, flood limit).
  - `tests/screens/`: every screen at three sizes, a bot duel, and two browsers playing online.
  - `tests/live/site.mjs`: the live site through its real screens.
  - `tests/perf/`: the speed tests.

## Stage 3 deliverables

- **Play it:** https://pvpcraft2-final.trybanme.workers.dev, or from one file: `release/PvPCraft2.html` (made by
  `node tools/singlefile.mjs`; the whole game with online play and no redirecting, and bot duels, tutorial and
  lessons when the server cannot be reached).
- `docs/stage3/PLAN.md`: every stage 3 rule, ticked after it was run and checked.
- `docs/stage3/CHECKLIST.md`: what to try, step by step.
- `docs/stage3/COMBAT.md`: every Minecraft combat value with its source, and where the game cannot match Java.
- `docs/stage3/BALANCE.md`: time to kill and win rates per kit and map from bot-vs-bot runs; two questions for you.
- `docs/stage3/HARD_MODES.md`: simple versions of other hard modes, proposed; nothing built.
- `docs/stage3/MAPS.md`: top-down layout and in-game shot of each arena.
- `docs/stage3/BOTS.md`: the reworked bots, old and new measured side by side, the twelve named bots.
- Code: all eight kits, the shield, axe, spear, mace, bow, wind charge, golden apple, potions, blocks and water,
  Frostforge and Vine Court, the map ban, the tutorial, tips and lessons, offline play when the server is unreachable.
- Tests:
  - `npm test`: 99 unit tests (one per combat value in COMBAT.md, the 14 HP rule, kits, maps, bots and named bots, the dummy).
  - `tests/screens/`: tutorial, lessons, tips, kits, hands, opponent, maps, bots, offline, online and every screen.

## Stage 4 deliverables

- **Play it:** https://pvpcraft2-final.trybanme.workers.dev or https://pvpcraft2.pages.dev, or the game file.
- `docs/stage4/PLAN.md`: every stage 4 rule, ticked after it was run and checked, with the speed numbers.
- `docs/stage4/CUSTOMIZE.md`: everything you can customize, with counts.
- `docs/stage4/CHECKLIST.md`: what to try, step by step.
- Tests: `npm test` runs 343 unit tests; `tests/online/` has 11 server tests; `tests/screens/` has about 55 screen tests
  (new: `setup`, `unlocks`, `hud-style`, `skin-report`, `frames`). They draw with the graphics card now (`browser.mjs`),
  which made them several times faster.

## Stage 5 deliverables

- **Play it:** https://pvpcraft2-final.trybanme.workers.dev or https://pvpcraft2.pages.dev, or the game file.
- `docs/stage5/PLAN.md`: every stage 5 rule, ticked after it was run and checked, with the test for each part.
- `docs/stage5/CHECKLIST.md`: what to try, step by step, with how to set your owner code.
- Tests: `npm test` runs 362 unit tests; `tests/online/` has 26 server tests; new screen tests: `social` (friends, chat,
  party, lobby, privacy, cards), `owner`, `mods`, `mods-online`, `watching`, `custom-duel`, `bot-chat`, `fit`.

## Stage 6 deliverables

- **Play it:** https://pvpcraft2-final.trybanme.workers.dev or https://pvpcraft2.pages.dev, or the game file.
- `docs/stage6/PLAN.md`: every stage 6 rule, ticked after it was run and checked, the choices where the prompt gives no
  number, and the speed numbers.
- `docs/stage6/CHECKLIST.md`: what to try, step by step.
- Tests: `shared/test/crowd.test.ts` (places, sides, rounds, ring, pickups, messages, votes), `tests/online/crowd.test.ts`
  (queue, party, vote, leaving, team chat, rematch and lobbies with real connections), `tests/screens/crowds.mjs` (every
  new screen).
