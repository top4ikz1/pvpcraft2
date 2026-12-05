# Duel arenas for your review (spec sections 17 and 18)

Section 18: "Show me a top-down layout and screenshot of each before finalizing. Include size, spawns, hazards, void
edges and where jump pads or wind spots sit." Cloudstep was approved in stage 2; Frostforge and Vine Court are new.
Each layout is drawn from the map data the game uses; each screenshot is the game itself (`tests/screens/maps.mjs`).

All three are the same after a half turn (rotationally symmetric), so both spawns get the same map. None has jump pads
or wind spots (section 9: ranked maps use them sparingly).

## Frostforge (lava and ice)

![Frostforge layout](maps/frostforge-layout.png)

![Frostforge in the game](maps/frostforge-ingame.png)

- Size: 48 x 48 blocks; the basalt island is 30 x 35.
- Spawns: 25 blocks apart, same height, on polished stone pads.
- Below: a lava sea. Falling off the island is out of the round.
- Hazards: the lava sea all round; two small lava pits by the sides (1 deep, step out; 4 HP every half second while
  in lava); the packed ice lane across the middle, where knockback slides further. The lane stays 5 blocks inside
  every edge.
- Cover and height: two obsidian pillars off the spawn line, low basalt walls to jump over, a one-block ledge on
  each long side for crits.

## Vine Court (temple and jungle)

![Vine Court layout](maps/vine_court-layout.png)

![Vine Court in the game](maps/vine_court-ingame.png)

- Size: 48 x 48 blocks; the walled yard is 30 x 34.
- Spawns: 27 blocks apart, same height.
- Below: the void. The yard has no open edge: 3-high walls keep the fight in, so a wind charge over a wall is a fall,
  never a safe place to heal.
- Hazards: none inside the walls. Two shallow pools (1 deep) break falls and slow you down.
- Cover and height: a stepped platform in the middle (+1 and +2), four mossy pillars, cut corners so nobody can hide
  in them.

## Cloudstep (sky islands, approved in stage 2)

![Cloudstep layout](maps/cloudstep-layout.png)

![Cloudstep in the game](maps/cloudstep-ingame.png)

## Checked

- Bots finish a first-to-3 in every kit on every arena (`shared/test/bots.test.ts`). This found that bots stalled
  at Vine Court's middle step; they now jump up one-block steps and slide along taller walls, as a player would.
- The balance report (BALANCE.md) has the time to kill per arena.
