# Duel arenas for your review (spec sections 17 and 18)

Section 18: "Show me a top-down layout and screenshot of each before finalizing. Include size, spawns, hazards, void
edges and where jump pads or wind spots sit."

You asked on 2026-12-05 for the arenas to be less plain and bigger, so all three were rebuilt (Cloudstep too). Each
layout is drawn from the map data the game uses (`tools/maps/dump.ts`, `tools/maps/layout.py`); each screenshot is
the game itself (`tests/screens/maps.mjs`): the menu camera, then what you see standing on spawn A.

All three are the same after a half turn (rotationally symmetric), so both spawns get the same map. None has jump pads
or wind spots (section 9: ranked maps use them sparingly).

What changed on all three:

- Bigger: the world is 72 x 72 blocks (was 48 x 48) and the floor you fight on is about twice the size. Spawns are 31
  to 33 blocks apart (were 25 to 27).
- Richer: 13 new block kinds (cobblestone, mossy cobblestone, cracked and chiseled bricks, gravel, blackstone and its
  bricks, moss, ferns, glowstone, spruce logs and needles, blue ice), floors in patterns, ruins, lamps, trees.
- Scenery all round: far islands, mountains, lava falls, giant trees, a lava sea or a jungle canopy far below. It is
  drawn only by the browser, has nothing to stand on, and sits at least 16 blocks from any floor, further than a wind
  charge can throw you (`shared/test/maps.test.ts` checks every block of it). It is hidden on the Low preset.

## Cloudstep (sky islands)

![Cloudstep layout](maps/cloudstep-layout.png)

![Cloudstep from the menu camera](maps/cloudstep-ingame.png)

![Cloudstep from spawn A](maps/cloudstep-spawn.png)

- Size: 72 x 72 blocks; the main island is 33 x 45, with a small island (+2) on each side reached by a stepped plank
  bridge.
- Spawns: 31 blocks apart, same height, on stone pads under a stone arch with glowstone.
- Below: the void, on every side. Every edge is outlined in white on the layout.
- Middle: a ruined shrine (carved floor, a ring of broken pillars, two lintels over the way in).
- Height: two grassy mounds (+1, +2) for crits; trees and bushes for a little cover.
- Around it: nine far islands, a ruined tower and a waterfall into the clouds.

## Frostforge (lava and ice)

![Frostforge layout](maps/frostforge-layout.png)

![Frostforge from the menu camera](maps/frostforge-ingame.png)

![Frostforge from spawn A](maps/frostforge-spawn.png)

- Size: 72 x 72 blocks; the island is 39 x 47.
- Spawns: 33 blocks apart, same height, on polished pads with gold corners, with the forge gate and a parapet behind.
- Below: a lava sea. Falling off the island is out of the round (orange edge on the layout).
- Hazards: the lava sea; a lava basin in each forge yard (1 deep, step out; 4 HP every half second in lava); packed
  ice in the plaza, the lane across the middle and patches on the glacier, where knockback slides further.
- Each player has the glacier on their left (ice spikes, snowy spruces, a snowbank +1) and the forge on their right
  (a hall with a chimney, anvil, gold, braziers, a basalt ledge +1). A blackstone road leads to the ice plaza.
- Around it: glacier and volcano mountains, lava falls, basalt columns and a forge tower.

## Vine Court (temple and jungle)

![Vine Court layout](maps/vine_court-layout.png)

![Vine Court from the menu camera](maps/vine_court-ingame.png)

![Vine Court from spawn A](maps/vine_court-spawn.png)

- Size: 72 x 72 blocks; the walled yard is 40 x 46 with cut corners.
- Spawns: 33 blocks apart, same height, in front of a sealed temple gate with a gold crest.
- Below: the void. The yard has no open edge: 3-high walls with merlons keep the fight in, so a wind charge over a wall
  is a fall onto the plateau below, which is out (faded on the layout), never a safe place to heal.
- Hazards: none inside the walls. Two shallow pools (1 deep) break falls and slow you down.
- Middle: a three-step altar (+1, +2, +3) with lamp posts; four pillars with vines; a giant jungle tree in two
  corners, its branches kept inside the walls.
- Around it: stepped temples, giant trees, a mossy cliff with a waterfall, a jungle canopy to the horizon.

## Checked

- Every floor is reachable from both spawns, and nothing outside the arena is within reach of a jump or a wind
  charge, scenery included (`shared/test/maps.test.ts`, 20 tests).
- Bots finish a first-to-3 in every kit on every arena (`shared/test/bots.test.ts`).
- Tutorial, lessons, tips, offline play, two browsers online and every screen at three sizes pass on the new arenas
  (`tests/screens/`).
- Speed, below.

## Speed on the new arenas

A bot duel on the Low preset at 1366 x 768 with Chrome's CPU slowed 4x (`MAP=<id> node tests/perf/fps.mjs 4 20`).
"Busy" is how long the page worked on a frame; 60 FPS needs under 16.7 ms. The graphics card is this PC's, so
the triangle count is the fairer guide to a Chromebook's graphics load.

| Arena | busy median | busy 95% | busy 99% | frames over 16.7 ms | triangles |
|---|---|---|---|---|---|
| Cloudstep | 3.3 ms | 8.9 ms | 14.1 ms | 0.7% | 19,255 |
| Frostforge | 5.3 ms | 11.2 ms | 18.2 ms | 1.2% | 13,304 |
| Vine Court | 6.5 ms | 12.0 ms | 17.5 ms | 1.2% | 33,153 |

With the scenery (Medium preset, Vine Court, the heaviest; CPU not slowed): 1.7 ms median, 3.0 ms at 99%, no frame
over 16.7 ms, 69,420 triangles in 157 draw calls. A Chromebook should use Low, which leaves the scenery out.
