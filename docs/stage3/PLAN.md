# Stage 3 plan: combat accuracy, all kits, balance report

Spec section 46, stage 3: "Combat accuracy pass, all kits, balance report."

Every spec rule for that list is below, plus what stage 1 and stage 2 moved here (the other two duel arenas, map
ban, the tutorial). Each line names its spec section and is ticked only after it was run and checked.

## Asked before building

- Section 8: "Confirm these with me before building them" (the kit details).
- Section 7: Crystal Lite's open details (from docs/SPEC_ADDITIONS.md).
- Section 7: "Any other hard Minecraft or MCTiers mode is offered only as a simple version like this. Propose these to
  me before building them."

### Your answers (2026-12-05)

- Section 8 kit details: use them as written (iron armor 20%; medium armor 16% with 5% faster movement; Mace and
  Spear with 5 wind charges; UHC Lite with 32 blocks and healing from golden apples only; Pot Lite with 5 potions of
  6 HP and a 3 s cooldown; SMP Simple with slow regeneration; everything restored between rounds).
- Crystal Lite: the blast also hurts the player who placed it.
- Crystal Lite: 1.5 s warning before the blast, 10 s cooldown between crystals.
- Changed 2026-12-09 (you: "like real crystal but simplified but not like right now like its a C4"): no timer; a hit
  pops it, from either player; the blast hurts everyone close, whoever popped it too; blast power 2.5 instead of 6
  (radius 5 instead of 12); 10 s cooldown kept.
- NethOP Lite: yes, casual only (netherite armor, a sword, golden apples, healing potions thrown with one key on a
  cooldown, no totems, no inventory refilling). The 6 ranked kits and the approved title points stay as they are.
- NethOP Lite numbers: netherite armor 24% (with Minecraft's 40% knockback resistance), 3 golden apples, 6 healing
  potions (6 HP each, 3 s cooldown), a netherite sword.

Answered by the spec, so not asked:
- Crystal Lite breaks no map blocks: "only placed blocks can be broken in duels" (section 8), and the kit has no
  blocks to place.
- The crystal blast follows the 14 HP rule (sections 6 and 7).

## Build

### Combat accuracy pass (section 5)
- [x] Research Java Edition 1.9+ combat and movement from fetched sources; every value in
      `docs/stage3/COMBAT.md` with its source; "tell me wherever you cannot match it"
- [x] Knockback, sprint resets (W-tap, S-tap), jump resets, strafing, combos and hit timing match Java; a test for
      each
- [x] Shields block the front, take time to raise, and can be disabled by axes (Java values, axe 3 s from section 6)
- [x] Every hit gives feedback, including shield blocks and shield breaks; all adjustable
- [x] The config file's comments point at COMBAT.md for every Minecraft value

### Weapons and items (sections 6, 8)
- [x] Axe: 9 damage, 1.0 s, reach 3, disables a shield for 3 s
- [x] Spear: 6 damage, 0.8 s, reach 3.75, sprint bonus 1.15x, weaker up close
- [x] Mace: 5 damage, 1.1 s, reach 3, fall smash with the whole hit capped at 12; a missed smash leaves the attacker
      punishable
- [x] Bow: 3 to 8 damage by draw, 1 s full draw, limited arrows; draw meter and arrow arc in training only
- [x] Wind charge, golden apple, simple healing potion, blocks, water bucket (only in kits that list them)
- [x] Blocks: only placed blocks can be broken in duels; placed water disappears at round end
- [x] Hard rule: no single hit, including crits and fall bonus, takes a full-health player below 6 HP; a test checks
      every weapon at its worst case (C4)
      Checked: `npm test` (combat.test.ts, one test per value in COMBAT.md, including "no hit over 14").

### Kits (sections 7, 8, 9)
- [x] Axe and Shield; Mace and Spear; UHC Lite; Pot Lite; SMP Simple; Crystal Lite (casual only), with the section 8
      details as you confirm them
- [x] Healing rule per kit, documented and shown on the kit preview (section 9)
- [x] Off-hand and F swap, right mouse use or block, R throws a potion at your feet (C6), 6 hotbar slots with keys
- [x] Weapon material follows the mode (stage 1 design, section 5); everything restored between rounds
- [x] The kit is chosen on the Play screen and preselected from last time (section 20); bot duels in every kit
- [x] Opponent shield and cooldown hints on the HUD (section 26)

### Balance report (section 6)
- [x] Headless simulator and bot-vs-bot tests: win rate and time to kill per matchup
- [ ] Targets: 15 to 30 s for an even duel; no kit above about 55% in mirrored-skill tests of mixed-kit modes
- [x] The report is shown to you before any number changes
      Measured, not yet judged: `docs/stage3/BALANCE.md` (two questions for you; no number changed). Mirror rounds
      take 6.3 to 8.9 s and whole first-to-3 duels 27.8 to 35.3 s; in mixed-kit tests Pot and NethOP win over 80%,
      but no mode mixes kits.

### Simple versions of other hard modes (section 7)
- [x] Proposed to you; built only after a yes
      `docs/stage3/HARD_MODES.md`; nothing built, waiting for your answer.

### Duel arenas and map choice (sections 16, 17, 18; moved here in stage 2)
- [x] Frostforge (lava and ice) and Vine Court (temple and jungle), mirrored or rotationally symmetric, no spawn traps
- [ ] A top-down layout and screenshot of each, with size, spawns, hazards, void edges, jump pads and wind spots,
      shown to you before finalizing
      `docs/stage3/MAPS.md`. On 2026-12-09 you said they were "way too boring and plain and small" and asked for
      several in each size: there are now seven (three medium, two large, two huge with zones), each with its
      layout and in-game tour there. You approved all seven on 2026-12-09 ("they are good to go") and asked for
      some small ones too, which you can still pick: three small ones (64 x 64: Blossom Shrine, Snowfall Yard, Neon
      Rooftops) were shown there too. You then found them "just some hide and seek maps" and asked for open
      ones, two in each size: six open arenas (Meadow Isle, Cinder Knoll, Moss Hollow, Neon Park, Highland Isle,
      Glacier Flats) are at the top of MAPS.md for your OK. Quick Duel and the map ban use only those six; on my
      recommendation (for your OK) the other ten stay for bot duels and the menu background.
- [x] Quick Duel: each player may ban one map, then random without immediate repeats; 10 s timer, default random

### Learning the game (section 12; moved here in stage 2 because it needs shields and axes)
- [x] A skippable playable tutorial under 3 minutes: move, sprint hit, charge timing, critical, shield, axe disable,
      win one round
      Checked: `tests/screens/tutorial.mjs` plays all 7 steps in a browser (28 s), saved as done; Skip on the start
      card and in the pause menu.
- [x] Contextual tips as you play, each shown once, with an off switch
      Checked: `tests/screens/tips.mjs` (shown once, saved, not repeated, the Settings switch turns them off).
- [x] Optional advanced lessons per kit with measurable goals, replayable from Training
      Checked: `tests/screens/lessons.mjs` (all 8 start with their kit, opponent and timer; six score as played;
      end card, Try again, pause menu, saved best on the Training card).

### Tests and delivery (sections 44, 45, 46)
- [x] Unit tests for every weapon, item, kit rule and the clamp; bot duels finish in every kit
- [x] Every screen at 1366x768, 1280x720 and 150% zoom; two clients online in a non-Sword kit; live site check
      Checked: `tests/screens/visit.mjs` (51 screenshots with the tutorial, a lesson, Mace and Spear on Frostforge
      and Training; no clipping, no console errors), `tests/screens/online.mjs` (two browsers in Mace and Spear
      with the map ban), `tests/screens/offline.mjs` (server unreachable: bot duel, tutorial, lesson),
      `tests/live/site.mjs` on the live site.
- [ ] Deployed; link and test checklist; PROGRESS, CHANGELOG and KNOWN_PROBLEMS updated
      Live update 2026-12-10 (owner: "Update live"): hit-to-pop crystal, six open arenas, network version 5. Server
      c4e6c546-68a6-476c-ba44-f9d56ed674fc, game c6382a46-a863-4354-be97-9c61d30ac9f8; release/PvPCraft2.html rebuilt.
