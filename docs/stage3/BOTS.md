# Bots reworked (2026-12-07, spec sections 19, 34 and 35)

You said: "the thing with bots is that they are too hard, like even the easy one i think its because they have a 0
delay, and also they dont act like actual players i want u to REALLY work on them".

You were right about the delay. The old bot reacted in 50 ms on Normal, Hard and Expert, a single game tick, and in
about 120 ms on Easy. Worse, it decided to swing by checking whether the swing would really land, so it never wasted
a swing on a strafing player the way a person does, and it changed its mind 20 times a second.

## How the bot plays now

Like a person at a keyboard and mouse. All of it is in `shared/src/bot/bot.ts`; the numbers per level are
`BOT_LEVELS` in `shared/src/config/game.ts`.

- **Eyes.** It sees you 150 to 250 ms late, and only what a player can see: where you are and how you move, what you
  hold, a raised shield, eating or drawing a bow, your swing, the red hurt flash and the health bar the HUD shows.
  Never your keys, your attack charge, your item cooldowns or anything else hidden (section 34).
- **Reactions.** Something new (you step into reach, raise a shield, start eating) is acted on only after a reaction
  time drawn each time: Easy about 480 ms, Normal 360, Hard 285, Expert 205, each with a spread.
- **Decisions.** Where to walk, which way to strafe and what item to use are decided about 3 to 5 times a second,
  not 20. Between decisions it keeps doing what it decided. Now and then it pauses.
- **Hand.** The crosshair follows you like a hand on a mouse: it lags, overshoots quick turns a little, wanders and
  shakes, and a hit taken throws it off for a moment.
- **Clicks.** It clicks when it believes its crosshair is on you, where it saw you and led a little. The hit is then
  checked against where you really are, the same as for you. So strafing makes it miss. Easy also clicks early and
  from too far away, as new players do.
- **Habits.** Each bot favours one strafe side and has its own rhythm. Higher levels sprint-reset (W-tap), jump for
  critical hits and lower their shield when you hold an axe.
- **Adapting a little.** Within a match it learns which way you usually strafe and leads that side, keeps its axe out
  if you shield a lot, and plays more carefully after losing a round (the rusher does not).
- **Retreating to heal.** When low, it runs off before eating a golden apple, and throws potions at its feet.

## Numbers: old bot and new bot

Measured with `tools/bots/measure.ts` (raw output in `tools/bots/results-final.md`). The bots play against scripted
reference players, not against each other only:

- **statue**: stands still. **strafer**: keeps about 2.6 blocks away and strafes left and right.
- **novice**: plays like a new player: sees you a third of a second late, turns slowly, walks straight in, clicks at
  any charge.
- **steady**: a machine, not a person: perfect aim at your real position, swings only at full charge.

Reaction = from a walking player coming into reach to the bot's first swing.

| Level | Reaction, old → new | Hits vs a still player, old → new | Hits vs a strafing player, old → new | Rounds won vs the novice, old → new |
|---|---|---|---|---|
| Easy | 122 ms → 442 ms | 34% → 54% | 38% → 35% | 64% → **45%** |
| Normal | 55 ms → 363 ms | 60% → 65% | 53% → 47% | 99% → 85% |
| Hard | 52 ms → 330 ms | 97% → 88% | 70% → 80% | 100% → 96% |
| Expert | 52 ms → 213 ms | 100% → 98% | 91% → 88% | 100% → 100% |

(The old Easy's low hit rate came from a flat 35% chance to swing at nothing, not from aim: it still reacted in a
tenth of a second.)

Each level against the level below (first to 3, Sword, all three arenas, 24 matches each):

| | Old | New |
|---|---|---|
| Normal beats Easy | 90% of rounds | 81% |
| Hard beats Normal | 88% | 79% |
| Expert beats Hard | 83% | 71% |

New against old at the same level: the new Easy wins 9% of rounds against the old Easy, the new Normal 25%, the new
Hard 30%, the new Expert 16%. Every level is easier than before, Easy the most.

What it means:
- **Easy** now loses to a new player more often than it wins (45% of rounds). That was the goal.
- **Expert** still reacts in about a fifth of a second and hits nearly everything that stands still, but it misses
  more against someone who strafes well, and it has no inhuman edge: the steady machine beats every new level.
- The levels are evenly spaced: each wins about 70 to 80% of rounds against the one below.

## Named bots (section 35)

Twelve bots, three of each personality at different levels (`shared/src/bot/roster.ts`). Every one carries the BOT
tag wherever its name shows. On Play, under the bot levels, pick **Any** or one of the level's three; its card shows
how it plays, its favourite kit and arena (**Use their kit and map**), and your record against it.

| Level | Rusher | Defender | Trickster | Coach |
|---|---|---|---|---|
| Easy | Bramble (Sword, Cloudstep) | Oakshield (Axe and Shield, Vine Court) | | Coach Maple (Sword, Cloudstep) |
| Normal | Torrent (UHC, Frostforge) | | Jinx (Mace and Spear, Cloudstep) | Coach Rowan (SMP, Vine Court) |
| Hard | | Bastion (Mace and Spear, Frostforge) | Mirage (Crystal, Vine Court) | Coach Juniper (Axe and Shield, Frostforge) |
| Expert | Red Comet (Sword, Frostforge) | Ironwall (Axe and Shield, Vine Court) | Featherfall (Mace and Spear, Cloudstep) | |

- **Reckless rusher**: fights up close, swings more often at a lower charge, rarely blocks, rarely backs off to heal.
- **Patient defender**: keeps its distance, holds the shield up while its charge builds and lowers it now and then to
  counter, raises it a moment after it sees you swing, and keeps it up even against an axe, so an axe keeps knocking
  it down (section 35: "vulnerable to axes"). Bastion is the spear spacing one.
- **Trickster**: feints in and out, strafes oddly, three times as many wind charge mace jumps (Featherfall is the mace
  jumper), and now and then swings wildly from too far.
- **Coach**: after you miss a swing or take three hits in a row, it gives you a second or so to reset (at most once
  every five seconds, so it is still a real fight). After the match its tip replaces the usual one on the result
  screen and uses your own numbers, for example "You landed 11 of 30 swings. Click only when your crosshair is on me:
  a swing at the air stops your next swing for half a second."

How the personalities play at Normal (12 matches per row, against the plain Normal bot):

| Personality | Kit | Rounds vs plain Normal | Rounds vs novice | Distance when close | Shield up when close | Swings a minute | Swings that hit | Time in the air |
|---|---|---|---|---|---|---|---|---|
| Plain | Sword | 59% | 82% | 3.4 | - | 36 | 64% | 28% |
| Rusher | Sword | 55% | 76% | 3.1 | - | 49 | 55% | 31% |
| Defender | Sword | 47% | 69% | 3.6 | - | 33 | 66% | 29% |
| Trickster | Sword | 43% | 65% | 3.5 | - | 41 | 50% | 33% |
| Coach | Sword | 37% | 62% | 3.5 | - | 30 | 64% | 29% |
| Plain | Axe and Shield | 70% | 73% | 3.5 | 4% | 37 | 65% | 28% |
| Rusher | Axe and Shield | 54% | 69% | 3.1 | 0% | 52 | 53% | 29% |
| Defender | Axe and Shield | 44% | 79% | 3.3 | 23% | 27 | 63% | 25% |
| Trickster | Axe and Shield | 58% | 82% | 3.5 | 3% | 38 | 57% | 33% |
| Coach | Axe and Shield | 47% | 65% | 3.5 | 4% | 31 | 67% | 29% |
| Plain | Mace and Spear | 50% | 90% | 3.1 | - | 32 | 63% | 34% |
| Rusher | Mace and Spear | 62% | 90% | 2.5 | - | 35 | 67% | 35% |
| Defender | Mace and Spear | 50% | 84% | 3.1 | - | 32 | 64% | 33% |
| Trickster | Mace and Spear | 54% | 92% | 2.9 | - | 26 | 59% | 50% |
| Coach | Mace and Spear | 53% | 90% | 3.0 | - | 29 | 63% | 36% |

The rusher swings most and stays closest; the defender has its shield up a quarter of the time close in (the other
styles almost never), and the plain bot's axe keeps knocking it down; the trickster is in the air half the time with
the mace. In Sword and Axe and Shield the coach wins the fewest rounds, as a practice partner should. A plain bot
against itself should be 50%: at 12 matches a row can be off by about 10 points.

**A bug found and fixed while measuring.** The first version of the wind charge mace jump swung the mace as soon as it
started falling, while still about 6 blocks above you, so every smash missed and the 1 s stagger for a missed smash
followed. Mace and Spear then won only 1.8% of mixed-kit duels in the balance run. Now it swings when its crosshair is
on where it believes you are and you are within reach of its eyes. Hard now lands 48 smashes in 12 matches against
Sword (the old bot 44); unlike the old bot it sometimes misses one and is staggered, as a person would.

**Chat lines.** Each named bot has short lines of its own for the start, a round won or lost, the end, a long combo of
yours and being low. They show bottom left in a duel with its head, name and BOT tag, for 4.5 seconds; at most one
line every 5 seconds, not after every event, and the same line does not come back until the others were said. They
are friendly, never claim to be a person and never ask you to keep playing (a test checks every line). Settings, HUD,
**Bot chat** turns them off. Chat with people comes in stage 5; when it does, a bot asked whether it is a person
answers "I'm a bot. The BOT tag stays on me everywhere."

## Checked

- `shared/test/bots.test.ts` (8 tests): duels finish in every kit on every arena; reactions are human (Easy over
  380 ms on average, every level slower than the one above it, none instant); each level beats the one below; every
  named bot finishes a match in its favourite kit and arena; 12 bots, three of each personality at three levels; no
  line claims to be a person or presses you to keep playing; lines do not repeat; the coach's tip uses your numbers.
- `tests/screens/bots.mjs` in a real browser: the opponent picker and card, a whole duel against Bastion with his line
  and BOT tag on screen, your record kept, and Coach Rowan's tip on the result screen.

## Not done here

- Section 34 also has bots in the lobby list, team fights and larger modes, a bot ladder and a weekly bot boss. Those
  come with the stages that build those modes (5 to 8).
- The balance report was first measured with the old bots. It is measured again with the new ones at the top of
  `BALANCE.md`; no game number was changed.
