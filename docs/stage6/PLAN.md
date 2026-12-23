# Stage 6 plan: Team Fight and Last One Standing

Spec section 46, stage 6: "Team Fight and Last One Standing." Started on 2026-12-23 after your "Yes, go on".

Every spec rule for this stage is a line below with its section. A line is ticked only after it was run and checked.

## How it is built

- One simulation for every mode (`shared/src/sim/duel.ts`): any number of players, each on a side. A duel is two sides of
  one, a team fight two sides of two or three, last one standing everybody for themselves. The duel's own rules and
  numbers do not change.
- Alone against bots, the match runs in your browser and costs the server nothing. As soon as two people are in it, the
  server runs it, bots included (section 34: "simulate matches only when a real player is in them").

## Build, in this order

### 1. More than two players in one match (sections 5, 6, 13, 41)
- [x] 2v2, 3v3 and 4 to 12 for themselves; hits, arrows, blasts and potions work between any of them; the sword's sweep and
      the mace's shockwave now reach the others standing close (Minecraft's rules).
- [x] Friendly fire off in teams (section 14).
- [x] Rounds: 5 s countdown, no respawn within a round, full reset; team fight first to 3, last one standing first to 2.
- [x] Spawn protection ends the moment you attack.
- [x] Snapshots stay small with 12 players; the server checks reach, cooldowns and items for everybody.

### 2. The arena shrinks (sections 13, 14)
- [x] Team fight: after 3 minutes. Last one standing: from the start of the round. A ring closes in; outside it you lose
      health. Everybody sees when and how far.
- [x] Two arenas made for last one standing, whose ground really goes: Sinking Temple, and one in place of Molten Ring
      (section 18 names it, but it is lava, and you had the lava maps deleted).
- [x] Pickups in last one standing: visible, evenly placed, the same for everybody, never random (section 9).

### 3. Bots that fight in teams and in a crowd (sections 19, 34)
- [x] They pick whom to fight, help a teammate, stay inside the ring, fetch pickups. Four levels, all tagged BOT.

### 4. Finding a match (sections 16, 19, 20)
- [x] Tick several ways to play; the first that fills wins. One queue, one lobby list.
- [x] After 15 s: fill up with bots. Matches with bots never change ranks.
- [x] Parties queue together and stay on one side.
- [x] Teams balanced by strength (by record until ratings come in stage 8).
- [x] Vote from three arenas, ties random, 10 s. The kit is voted on too, so players are not split by kit.
- [x] Leaving: 30 s to come back, then a bot plays on in your place, so the others can finish.

### 5. Custom lobbies, watching, live list (sections 16, 19, 28, 34)
- [x] The host picks the mode, seats for everyone, bots in free seats, arena, kit and rules; up to 12 seats.
- [x] Watch team and last-one-standing matches: follow anyone or fly.
- [x] Eliminated players watch their teammates (section 13); in last one standing, whoever is left.

### 6. Screens (sections 21, 22, 25, 26, 28, 29)
- [x] Home: both modes as cards with a picture, a one-line rule, kit and player count. Any mode within 3 clicks.
- [x] In the match: teams or players left, the ring, a list of who knocked out whom, teammates' health; names over heads in
      team colors, never through walls.
- [x] Team chat (Enter) and a key to write to everybody.
- [x] Final kill, then a result with everybody's numbers and an MVP by a formula you can read (section 21).
- [x] Rematch, Queue again, Main menu. History, profile and feed show the new modes.

### 7. Owner tools that waited for this (section 42)
- [x] Many bots at once, swap teams, add time, sudden death, shrink the arena now; every tool works on any player.

### 8. Test, speed, deploy, checklist
- [x] Unit tests, server tests with real connections, screen tests; frame time with 12 players on a slowed CPU; the free-plan
      cost. Then live, with docs/stage6/CHECKLIST.md.

## Choices (where the spec gives no number)

| What | Choice |
|---|---|
| Last One Standing from the queue | starts with 4 people; bots fill it up to 8 |
| The ring in a team fight | shrinks over 60 s from minute 3, then closes completely |
| The ring in Last One Standing | waits 12 s, shrinks over 50 s, then closes completely (bots end most rounds in 15 to 35 s) |
| Outside the ring | 1 heart a second, more when it closes completely |
| Pickups | golden apple, healing, wind charges; back after 25 s |
| MVP | 1 point for each point of damage, 10 for a knockout, 5 for an assist |

## How it was checked

- `shared/test/crowd.test.ts`: 67 tests of places on all 24 arenas for 4 to 12 players, friendly fire, sweep, mace, arrows and
  crystals among many, rounds, assists, the ring, sinking ground, pickups, the vote and the message size.
- `tests/online/crowd.test.ts`: real connections against the local server: queue with several modes, a party on one side,
  the vote with and without votes, someone leaving during the vote and during the match, coming back within 30 s, team chat
  (also its history), rematch with bots for those who left, lobbies with bots, watching, and twelve people in one match
  (20 states a second for everybody, 12 KB a second each).
- `tests/screens/crowds.mjs`: Home, the queue, the vote, a whole match, being out, the ring, the result, watching, lobbies, the
  owner tools and a reload in the middle, on real pages; nothing cut off at 1366 x 650 and 2560 x 1300.
- Sixty-six bot matches on all arenas ended; every bot of a match together costs the server under a millisecond a tick.
- Speed with the processor slowed six times, Low preset, everybody fighting at once in one browser with all bots:
  12 players 77 pictures a second (11.6 ms of work in the median; 60 needs under 16.7), eight 123, a duel 167.
- Free plan: a match costs one running object, as a duel does; a player sends the same few messages, so four people cost
  twice a duel's messages and the same running time.
- Not checked: twelve real people on their own connections, a real Chromebook, how the speed of the ring feels.
