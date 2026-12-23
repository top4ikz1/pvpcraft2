# Stage 7 plan: Capture the Flag, then BedWars Lite

Spec section 46, stage 7: "Capture the Flag, then BedWars Lite." Started on 2026-12-23 after your "Yes, go on".

Every spec rule for this stage is a line below with its section. A line is ticked only after it was run and checked; the
table at the end says how.

## How it is built

- The same simulation as every other mode (`shared/src/sim/duel.ts`) with one new thing, a **goal**: flags
  (`sim/flags.ts`) or beds (`sim/beds.ts`). A match with a goal has no rounds: one clock, and you come back after 5 s.
- Alone with bots it runs in your browser and costs the server nothing; with two or more people the server runs it.
- Every number is in `shared/src/config/modes.ts` (flags, clocks) and `shared/src/config/bedwars.ts` (prices, upgrades).

## Build, in this order

### 1. One long match (sections 13, 14)
- [x] No rounds: a 5 s countdown, one clock, coming back 5 s after being knocked out.
- [x] Spawn protection, and it ends the moment you attack.
- [x] Whoever is waiting to come back, or is out for good, watches a team mate.
- [x] Teams of any size: 2 to 6 a side, and 2 to 4 teams.

### 2. Capture the Flag (sections 13, 14)
- [x] 2v2 to 6v6. Everybody picks their own kit, and can pick another one for the next time they come back.
- [x] First to 3 captures, or 8 minutes, then overtime.
- [x] Whoever carries the flag is seen by everybody, moves 10% slower and can not use wind charges.
- [x] A dropped flag goes home after 15 s, or as soon as a team mate touches it.
- [x] You need your own flag at home to score.
- [x] Things to pick up on the arena, equal for both sides, off by default (a custom lobby can turn them on).

### 3. BedWars Lite (sections 13, 14, 15)
- [x] 2 to 4 teams. A broken bed means nobody of that team comes back any more; the last team standing wins.
- [x] Money comes by itself: iron every 1.5 s, gold every 8 s; gems lie in the middle and are rarer.
- [x] Quick (about 8 minutes, a tiny shop of 8 things) or Full (about 15 minutes, more things and upgrades).
- [x] The shop: one key, large buttons, a favorites row, one click buys, clear prices, nothing to drag.
- [x] Full shop: blocks, swords and armor in steps, bow and arrows, wind charges, traps, base upgrades, healing, ender pearl
      with its path drawn before you throw, TNT.
- [x] One button to bridge: hold it and walk, blocks go under your feet and you can not fall.
- [x] Sudden death: every bed goes.
- [x] The things of the shop exist only here; the same prices and income for everybody.

### 4. Bots (sections 19, 34)
- [x] They take, carry, bring back and guard flags; they shop, bridge, cover their bed, go for other beds.
- [x] Four levels, always tagged BOT. A match with only bots and you is a real game.

### 5. Arenas (sections 9, 17, 18)
- [x] Two for Capture the Flag, two for BedWars, each with its own idea, the same for every team.
- [x] No place to trap people where they come back, no place to sit and wait.
- [x] Jump pads where they help, easy to see, never in the way.
- [x] A layout from above and pictures of each, with size, starts, dangers, edges and pads.

### 6. Finding a match, lobbies, watching (sections 16, 19, 20, 28, 34)
- [x] Both modes can be ticked together with the others; the first that fills starts; bots after 15 s.
- [x] Vote for the arena; parties stay together.
- [x] Custom lobbies: number of teams, players in a team, Quick or Full, pickups.
- [x] Watching, coming back after a lost connection, a bot in the place of whoever leaves.

### 7. Screens (sections 21, 22, 26, 44)
- [x] Home: both modes as cards. In the match: flags, beds, clock, money, who is left, who carries.
- [x] Result with everybody's numbers: captures, flags brought back, beds, last knockouts; MVP by a formula you can read.
- [x] History, profile, live list and feed know the new modes.

### 8. Owner tools that waited for this (section 42)
- [x] Put flags and beds back, give money, jump pads on and off, sudden death now, more time.

### 9. Test, speed, deploy, checklist
- [x] Unit tests, server tests with real connections, screen tests, bot matches for the length and balance of both kinds,
      speed on a slowed processor. Then live, with docs/stage7/CHECKLIST.md.

## Choices (where the spec gives no number)

| What | Choice |
|---|---|
| Arenas | Section 18 names Jungle Gates, Neon Districts, Sky Archipelago and Ember Isles. You had Jungle Gates, the neon maps and the lava maps deleted, so only Sky Archipelago is made as named; the other three get new ideas |
| Capture the Flag from the queue | starts with 4 people, bots fill it to 4 against 4 |
| Overtime | the next capture wins, and your own flag does not have to be home any more; after 2 more minutes the team with more knockouts wins |
| A flag that falls off the arena | goes home at once |
| BedWars from the queue | 4 teams of 2, starts with 4 people |
| Sudden death | Quick: beds go at 6:00, a ring closes from 6:45 to 8:00. Full: beds go at 12:00, the ring closes from 13:00 to 15:00 |
| What you keep when knocked out in BedWars | sword, armor and bow; blocks, arrows, food, charges, pearls and TNT are gone |
| Where you can shop | at your own base, and while you wait to come back |
| Keys | E for the shop (in Capture the Flag: another kit), C to bridge; both can be changed |
| Who carries a flag | a small flag over their head that everybody sees, also through walls. Nothing else in the game does that |
| Which kit in Capture the Flag | the one you picked last: on Home, in the lobby or at the vote. Change it in the countdown or for the next time |
| TNT | goes off after 2 s, blows away placed blocks (stone bricks only right next to it), never beds or the arena |
| Traps | go off once, for the first enemy at your base; only your own team knows of them |
| Leaving when you are out for good | counts as you played it, not as a loss for leaving |
| People and bots | people are shared out over the teams first, then bots make the teams even |

## How it was checked

| What | How |
|---|---|
| Rules of flags, beds, shop, bridging, pearls, TNT, pads | 40 unit tests (`shared/test/goals.test.ts`) |
| Arenas: the same for all teams, everything reachable, pads land safely, nobody gets stuck | 21 tests (`shared/test/maps.test.ts`) and pictures |
| Bots in whole matches | 12 tests (`shared/test/goalbots.test.ts`), 66 more Quick matches for the balance: 13, 16, 16 and 21 wins for the four teams |
| Over the net: own kits, money, secrets, coming back, leaving, lobbies, rematch, history | 6 tests with real connections (`tests/online/goals.test.ts`) |
| Every screen, by mouse and by key | `tests/screens/goals.mjs`, eight parts |
| Speed | processor slowed six times, Low preset, 1366 x 768: Capture the Flag 84 pictures a second with twelve players and 160 with eight, BedWars 157 with twelve and 158 with eight (`tests/perf/fps.mjs`). Only the processor was slowed, not the graphics card |
