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
- [ ] 2v2, 3v3 and 4 to 12 for themselves; hits, arrows, blasts and potions work between any of them; the sword's sweep and
      the mace's shockwave now reach the others standing close (Minecraft's rules).
- [ ] Friendly fire off in teams (section 14).
- [ ] Rounds: 5 s countdown, no respawn within a round, full reset; team fight first to 3, last one standing first to 2.
- [ ] Spawn protection ends the moment you attack.
- [ ] Snapshots stay small with 12 players; the server checks reach, cooldowns and items for everybody.

### 2. The arena shrinks (sections 13, 14)
- [ ] Team fight: after 3 minutes. Last one standing: from the start of the round. A ring closes in; outside it you lose
      health. Everybody sees when and how far.
- [ ] Two arenas made for last one standing, whose ground really goes: Sinking Temple, and one in place of Molten Ring
      (section 18 names it, but it is lava, and you had the lava maps deleted).
- [ ] Pickups in last one standing: visible, evenly placed, the same for everybody, never random (section 9).

### 3. Bots that fight in teams and in a crowd (sections 19, 34)
- [ ] They pick whom to fight, help a teammate, stay inside the ring, fetch pickups. Four levels, all tagged BOT.

### 4. Finding a match (sections 16, 19, 20)
- [ ] Tick several ways to play; the first that fills wins. One queue, one lobby list.
- [ ] After 15 s: fill up with bots. Matches with bots never change ranks.
- [ ] Parties queue together and stay on one side.
- [ ] Teams balanced by strength (by record until ratings come in stage 8).
- [ ] Vote from three arenas, ties random, 10 s. The kit is voted on too, so players are not split by kit.
- [ ] Leaving: 30 s to come back, then a bot plays on in your place, so the others can finish.

### 5. Custom lobbies, watching, live list (sections 16, 19, 28, 34)
- [ ] The host picks the mode, seats for everyone, bots in free seats, arena, kit and rules; up to 12 seats.
- [ ] Watch team and last-one-standing matches: follow anyone or fly.
- [ ] Eliminated players watch their teammates (section 13); in last one standing, whoever is left.

### 6. Screens (sections 21, 22, 25, 26, 28, 29)
- [ ] Home: both modes as cards with a picture, a one-line rule, kit and player count. Any mode within 3 clicks.
- [ ] In the match: teams or players left, the ring, a list of who knocked out whom, teammates' health; names over heads in
      team colors, never through walls.
- [ ] Team chat (Enter) and a key to write to everybody.
- [ ] Final kill, then a result with everybody's numbers and an MVP by a formula you can read (section 21).
- [ ] Rematch, Queue again, Main menu. History, profile and feed show the new modes.

### 7. Owner tools that waited for this (section 42)
- [ ] Many bots at once, swap teams, add time, sudden death, shrink the arena now; every tool works on any player.

### 8. Test, speed, deploy, checklist
- [ ] Unit tests, server tests with real connections, screen tests; frame time with 12 players on a slowed CPU; the free-plan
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
