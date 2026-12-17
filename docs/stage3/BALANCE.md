# Balance report (stage 3, nothing changed yet)

Spec section 6: "Build a headless simulator and bot-vs-bot tests that report win rate and time to kill per matchup.
Target 15 to 30 seconds for an even duel, and no kit above about 55% in mirrored-skill tests of mixed-kit modes. Show
me the report before changing numbers."

No number in the game has been changed because of this report. Two questions for you are at the end.

## Measured again with the new bots (2026-12-08)

The bots were reworked to play like people (`docs/stage3/BOTS.md`): they react later, miss more and strafe. Since the
bots are the measuring stick, the report was run again the same way (864 duels, every one finished). Sections 1 to 3
below are the first run, with the old bots; the old raw numbers are kept in `balance-oldbots.json`, the new ones are
in `balance.json`.

| Kit (same kit both sides) | Per round, old bots → new | Fighting time per match (first to 3), old → new | Mixed-kit win rate, old → new |
|---|---|---|---|
| Sword | 6.5 → 8.0 s | 27.8 → 35.7 s | 42.3% → 38.7% |
| Axe and Shield | 6.3 → 8.7 s | 29.3 → 35.1 s | 43.5% → 42.9% |
| Mace and Spear | 6.8 → 8.4 s | 31.9 → 38.5 s | 47.6% → 44.6% |
| UHC Lite | 8.9 → 11.0 s | 35.0 → 42.3 s | 28.0% → 39.3% |
| Pot Lite | 8.4 → 10.2 s | 35.3 → 43.5 s | 86.9% → **83.3%** |
| SMP Simple | 6.3 → 9.6 s | 29.3 → 43.0 s | 36.9% → 43.5% |
| Crystal Lite | 6.5 → 8.0 s | 30.4 → 39.8 s | 29.8% → 26.8% |
| NethOP Lite | 7.3 → 10.1 s | 32.3 → 43.1 s | 85.1% → **81.0%** |

What changed in the answers below:
- One round now takes 8 to 11 s. If "15 to 30 seconds for an even duel" means one round, every kit is now about 1.5 to
  2 times too fast (it was 2 to 4 times).
- A whole first-to-3 duel now takes 35 to 44 s of fighting. If the 15 to 30 s means the whole duel, every kit is now a
  little over the target (it was inside it).
- Pot and NethOP are still far above the 55% line in mixed duels; nothing else is above it.

## Crystal Lite measured again after its change (2026-12-10)

Crystal Lite changed on 2026-12-09 (your answers: a hit pops the crystal, either player can pop it, blast power 2.5,
no timer). Only its mirror was run again, the same way as above (24 duels, the three arenas, levels taking turns); the
rows above and the mixed-kit table still show Crystal Lite from before the change.

| | Before (timer, power 6) | After (hit to pop, power 2.5) |
|---|---|---|
| Per round | 8.0 s | 10.3 s (Cloudstep 10.4, Frostforge 9.3, Vine Court 10.8) |
| Fighting time per match | 39.8 s | 43.9 s |
| Crystals set | 78 | 62, of which 34 were popped (the rest were replaced or left when the round ended) |
| Kills by a blast | 46 of 133 | 21 of 112 |

- A popped crystal hit the other player 33 times for 10.7 on average, and the one who popped it 31 times for 5.0.
- 7 deaths were in lava or the rift on Frostforge, each 1 to 2 s after a sword hit knocked a bot there with little
  health left (Crystal Lite has no healing). The other kits had 1 such death in the run above.

## How it was measured

- `tools/balance.ts`: bots of the same level (Easy, Normal and Hard taking turns) play full first-to-3 duels with the
  real game simulation, on all three duel arenas (Cloudstep, Frostforge, Vine Court), both spawns.
- Every kit against itself and against every other kit: 36 pairings x 3 arenas x 8 duels = 864 duels, about 3,500
  rounds. Every duel finished (none stopped at the 12-minute limit).
- Time to kill = seconds from "Fight" to the round's kill. "A match" = the fighting time of the whole first-to-3 match,
  countdowns not included.
- Raw numbers: `docs/stage3/balance.json` (and `balance-<what-if>.json`). Rerun: `node --experimental-transform-types
  --no-warnings tools/balance.ts 8`.
- Limits: bots are the measuring stick, so this measures the kits as bots play them. Each mixed matchup below is 24
  duels, so a single cell can move by about 10 points between runs; the per-kit totals (168 duels each) are steadier.

## 1. Time to kill, same kit on both sides (every mode in the game today)

| Kit | Median per round | Fighting time per match (first to 3) | Cloudstep / Frostforge / Vine Court (per round) | What the bots used |
|---|---|---|---|---|
| Sword | 6.5 s | 27.8 s | 5.5 / 6.8 / 7.2 s | - |
| Axe and Shield | 6.3 s | 29.3 s | 5.8 / 6.3 / 6.9 s | 22 blocks |
| Mace and Spear | 6.8 s | 31.9 s | 6.8 / 7.0 / 7.1 s | 378 wind charges, 141 smashes |
| UHC Lite | 8.9 s | 35.0 s | 7.4 / 9.8 / 9.6 s | 395 arrows, 98 apples |
| Pot Lite | 8.4 s | 35.3 s | 7.1 / 9.1 / 9.1 s | 314 potions |
| SMP Simple | 6.3 s | 29.3 s | 5.0 / 9.3 / 6.6 s | 103 wind charges, 64 apples |
| Crystal Lite | 6.5 s | 30.4 s | 5.3 / 6.5 / 7.2 s | 46 crystals, 31 kills by blast |
| NethOP Lite | 7.3 s | 32.3 s | 6.4 / 9.0 / 7.3 s | 301 potions, 51 apples |

Bot level barely changes it (Sword: 6.5 s Easy, 6.5 s Normal, 6.7 s Hard), because both sides are the same level.

What this means:
- If "15 to 30 seconds for an even duel" means **one kill** (one round), every kit is about 2 to 4 times too fast.
- If it means **the whole duel** (first to 3), every kit is inside the target or just above it (28 to 35 s).

## 2. Mixed kits (one kit against another)

Section 7 says kits are "equal for both sides", and Quick Duel, ranked and bot duels always use the same kit for both
players. There is no mixed-kit mode in the game, so this table matters only if one is added later.

Win rate of the kit on the left against the kit on top (same bot level on both sides):

| vs | Sword | Axe | Mace | UHC | Pot | SMP | Crystal | NethOP |
|---|---|---|---|---|---|---|---|---|
| Sword | - | 67% | 46% | 62% | 0% | 46% | 71% | 4% |
| Axe | 33% | - | 42% | 79% | 8% | 58% | 75% | 8% |
| Mace | 54% | 58% | - | 83% | 21% | 58% | 50% | 8% |
| UHC | 38% | 21% | 17% | - | 8% | 33% | 75% | 4% |
| Pot | 100% | 92% | 79% | 92% | - | 96% | 92% | 58% |
| SMP | 54% | 42% | 42% | 67% | 4% | - | 42% | 8% |
| Crystal | 29% | 25% | 50% | 25% | 8% | 58% | - | 12% |
| NethOP | 96% | 92% | 92% | 96% | 42% | 92% | 88% | - |

Overall: Pot 86.9%, NethOP 85.1%, Mace 47.6%, Axe 43.5%, Sword 42.3%, SMP 36.9%, Crystal 29.8%, UHC 28.0%.
Pot and NethOP are far above the 55% line: 6 potions of 6 HP every 3 s outheal any kit without potions.

## 3. What-if runs (changed inside the simulator only, not in the game)

| What if | Per round (Sword / Pot / NethOP) | Per match (Sword / Pot / NethOP) | Mixed win rate Pot / NethOP | Other effects |
|---|---|---|---|---|
| Today | 6.5 / 8.4 / 7.3 s | 27.8 / 35.3 / 32.3 s | 86.9% / 85.1% | - |
| Armor blocks twice as much | 7.8 / 13.6 / 11.1 s | 36.2 / 54.2 / 53.3 s | 88.7% / 95.8% | all kits about 20% slower; healing kits get even stronger; SMP rises to 60.7% |
| Potions 5 s apart (not 3 s) | 6.5 / 7.8 / 6.9 s | 27.8 / 32.3 / 32.5 s | 81.5% / 80.4% | only Pot and NethOP change |
| Potions heal 4 HP (not 6) | 6.5 / 7.7 / 7.0 s | 27.8 / 31.9 / 34.9 s | 75.0% / 81.5% | only Pot and NethOP change |

None of the single changes brings Pot or NethOP near 55% in mixed duels; a mixed mode would need both potion changes or
fewer potions. Making rounds last 15 to 30 s would take much bigger changes than doubling armor (for example lower
weapon damage across the board), and the section 6 starting damage table would change with it.

## Questions for you

1. "15 to 30 seconds for an even duel": does that mean one round (one kill) or the whole first-to-3 duel? With the new
   bots, read as the whole duel, every kit is a little over (35 to 44 s). Read as one round, every kit needs to be
   about 2 times slower.
2. Should any number change now? Since every mode uses the same kit on both sides, the mixed-kit numbers above do not
   affect any mode that exists. Nothing changes until you say which.

## Crystal Lite measured again after your 2026-12-15 change

The change: set on any block, no cooldown, 8 a round, two standing at once, a blast takes at most 9 (was up to 14).
48 bot mirror duels (`tools/crystal-mirror.ts`), same bots and maps as the run above:

| | Before (one every 10 s) | After |
|---|---|---|
| Time per round | 10.3 s | 8.9 s (the other kits: 6.5 to 8 s) |
| Crystals set | (not counted then) | 140, of which 83 were popped |
| Blast hits | | 76, 8.2 on average |
| Deaths by blast | 21 of 112 | 27 of 209 |

Rounds are a little quicker and still slower than the sword kits. Blasts now decide about one death in eight (one in
five before), because a blast hits for less. No number here is final: tell me if crystals should hit harder or come slower.
