# Arenas (spec sections 17 and 18)

Section 18: "Show me a top-down layout and screenshot of each before finalizing. Include size, spawns, hazards, void
edges and where jump pads or wind spots sit."

## Where things stand (2026-12-23)

Twenty-two arenas for every way to play (Quick Duel, Team Fight, Last One Standing, bot duels, the menu background), and two more
only for Last One Standing, whose ground sinks:

| Size | Open and detailed | Special |
|---|---|---|
| Small | Petal Garden, Sky Dojo | Clockface, Great Stump |
| Medium | Harvest Field, Frost Fair, Moonfall, Colosseum, Sunken Oasis, Crystal Cavern | Storybook, Sugar Rush, Pinball, Giant's Table, Grand Chess |
| Large | Kickoff, Stonewatch | Playroom, Sandcastle Bay, Kraken's Cove, Dragon's Rest, Broadside |

What changed on 2026-12-23, your words: "delete those old maps that are like boring ... make some that are like open and
yk detailed fun and make others that u already made like special like the cake the chess the dinasaur ribs etc":
- Deleted: the eleven arenas of stage 3 (Meadow Isle, Moss Hollow, Highland Isle, Glacier Flats, Cloudstep, Frostforge,
  Vine Court, Twin Spires, Jungle Gates, Blossom Shrine, Snowfall Yard). They are still in the project's history (commit
  before 2026-12-23's "eleven new arenas"), so any of them can come back. Old duels in your history keep their names.
- New: the eleven below. Thirty new block textures were drawn for them, in code like all others.

No arena has jump pads or wind spots yet. The three that keep everybody in (nothing to fall off) are Kickoff, Playroom and
Pinball, besides Crystal Cavern and Stonewatch.

## The two that sink (stage 6, 2026-12-23)

Only for Last One Standing (the vote always has one of them). The ground goes under, column by column, one and a half blocks
behind the closing ring, and is whole again when the next round starts. Everybody's browser works that out from the size of
the ring, so nothing extra is sent.

### Sinking Temple (drowned temple)

![Sinking Temple layout](maps/sinking_temple-layout.png)

![Sinking Temple in the game](maps/sinking_temple-tour.jpg)

- Size: 96 x 96 blocks (the round floor 74 across).
- Spawns: up to twelve on a circle, all the same way from the middle.
- Hazards: the sea all round (out).
- On it: a floor laid in rings, two steps up to a golden sun in the middle, eight pillars, some still carrying their lintels,
  two giant stone faces, fallen columns to jump onto, braziers, trees that broke through the tiles.

### Thin Ice (frozen lake)

It stands in place of the prompt's Molten Ring, a lava arena, because you had the lava maps deleted.

![Thin Ice layout](maps/thin_ice-layout.png)

![Thin Ice in the game](maps/thin_ice-tour.jpg)

- Size: 96 x 96 blocks (the ice 76 across).
- Spawns: up to twelve on a circle.
- Hazards: the lake all round (out); slippery where the ice is bare.
- On it: two mammoths frozen in the lake to run under, cracks that show where it will give, spikes of blue ice, a camp behind
  a low ice wall, a fishing hole with its flag, penguins.

### Checked (both)

- The same tests as every arena, and places for 4, 5, 8 and 12 players with a free view and no roof
  (`shared/test/crowd.test.ts`).
- Matches of eight bots end on both; the ground sinks without a stutter (the slowest picture took 35 ms).

## The eleven new arenas (2026-12-23)

### Petal Garden (small, sky islands)

![Petal Garden layout](maps/petal_garden-layout.png)

![Petal Garden in the game](maps/petal_garden-tour.jpg)

- Size: 64 x 64 blocks (the island 44 x 56).
- Spawns: 32 apart, same height.
- Hazards: The void on every side; the stream across the middle, one block deep (water slows you and stops critical
  hits).
- On it: A lawn with one mound (+2) on each half, a koi stream with a low bridge (+1) in the middle and stepping
  stones on both sides, a round gate behind each spawn, raked sand, stone lanterns, four cherry trees on each half,
  all at the rim.

### Harvest Field (medium, autumn farm)

![Harvest Field layout](maps/harvest_field-layout.png)

![Harvest Field in the game](maps/harvest_field-tour.jpg)

- Size: 96 x 96 blocks (the hilltop 60 x 76).
- Spawns: 44 apart, same height.
- Hazards: The drop to the fields on every side (out).
- On it: Open farmland: a giant pumpkin in the middle beside the road, and on each half ripe wheat to run through, a
  pumpkin patch, a stair of hay bales (+3), a cart, a scarecrow, low fences and a windmill on a rise (+2) at the rim.

### Frost Fair (medium, winter fair)

![Frost Fair layout](maps/frost_fair-layout.png)

![Frost Fair in the game](maps/frost_fair-tour.jpg)

- Size: 96 x 96 blocks (the hilltop 60 x 76).
- Spawns: 44 apart, same height.
- Hazards: The drop to the forest on every side (out); the frozen pond is slippery.
- On it: Open snow round a frozen pond 23 wide with two ice horses on it; on each half two striped tents open on all
  sides, a snowman, an igloo with two ways in on a rise (+2), a sledge with presents, lamp posts and a great decorated
  fir at the rim.

### Moonfall (medium, the moon)

![Moonfall layout](maps/moonfall-layout.png)

![Moonfall in the game](maps/moonfall-tour.jpg)

- Size: 112 x 112 blocks (the ground 70 x 82).
- Spawns: 48 apart, same height.
- Hazards: The void on every side.
- On it: Open moon dust with craters (one to three blocks deep, soft edges): the big one in the middle holds a meteor;
  on each half a gold lander, a rover, a flag, a dish, a glass dome you can enter and a few boulders.

### Kickoff (large, stadium)

![Kickoff layout](maps/kickoff-layout.png)

![Kickoff in the game](maps/kickoff-tour.jpg)

- Size: 112 x 112 blocks (the pitch 44 x 68).
- Spawns: 44 apart, same height.
- Hazards: None: a wall behind the top row of seats keeps everybody in.
- On it: A flat striped pitch with all its lines, a giant football on the centre spot, a goal with a net at each end,
  a running track, six rows of seats to run up (+1 to +6), benches, corner flags, floodlights and scoreboards.

### Storybook (medium, a pop-up book)

![Storybook layout](maps/storybook-layout.png)

![Storybook in the game](maps/storybook-tour.jpg)

- Size: 96 x 96 blocks (the open book 64 x 56).
- Spawns: 42 apart, same height.
- Hazards: The drop to the desk on every side (out).
- On it: Flat pages with writing, a painted border, a sun and a treasure map; on each half paper pictures stand up one
  block thick as cover: a castle with an open gate, a dragon, a ship and three pop-up trees.

### Sugar Rush (medium, candy land)

![Sugar Rush layout](maps/sugar_rush-layout.png)

![Sugar Rush in the game](maps/sugar_rush-tour.jpg)

- Size: 96 x 96 blocks (the cookie 58 x 74).
- Spawns: 42 apart, same height.
- Hazards: The drop off the cookie on every side (out).
- On it: Open icing: a doughnut in the middle to jump on (+3) or fight inside, a chocolate path; on each half candy
  canes, lollipops, gumdrops, a fallen ice cream, a stack of chocolate (+3), a wafer and a standing doughnut to run
  through.

### Pinball (medium, an arcade)

![Pinball layout](maps/pinball-layout.png)

![Pinball in the game](maps/pinball-tour.jpg)

- Size: 96 x 96 blocks (the playfield 48 x 72).
- Spawns: 42 apart, same height.
- Hazards: None: the rails keep everybody in.
- On it: A flat painted field; on each half three bumpers (+4), a pair of flippers to jump over (+1), two kickers, a
  ramp up along the side (+4) with a low rail, five drop targets and a steel ball.

### Playroom (large, a child's room)

![Playroom layout](maps/playroom-layout.png)

![Playroom in the game](maps/playroom-tour.jpg)

- Size: 128 x 128 blocks (the floor inside the bricks 64 x 80).
- Spawns: 52 apart, same height.
- Hazards: None: a wall of building bricks, five high, keeps everybody in.
- On it: A flat play mat with roads; a rainbow of stacking rings in the middle to climb (+5); on each half a wooden
  train, letter blocks with bricks piled up to their top (+7), a brick stair to a platform (+5), dominoes, crayons, a
  ball and a teddy bear.

### Sandcastle Bay (large, a giant's beach)

![Sandcastle Bay layout](maps/sandcastle_bay-layout.png)

![Sandcastle Bay in the game](maps/sandcastle_bay-tour.jpg)

- Size: 128 x 128 blocks (the beach 80 x 96).
- Spawns: 52 apart, same height.
- Hazards: The sea on every side (out); a tide pool in the middle, one block deep.
- On it: Open sand; on each half a sandcastle you can run through or climb (walls +4, four towers), a bucket, a spade,
  a beach ball, a towel under a sunshade, a crab, a starfish (+1) and shells.

### Kraken's Cove (large, stormy sea)

![Kraken's Cove layout](maps/krakens_cove-layout.png)

![Kraken's Cove in the game](maps/krakens_cove-tour.jpg)

- Size: 128 x 128 blocks (the island 80 x 96).
- Spawns: 54 apart, same height.
- Hazards: The sea on every side (out); the tide pool in the middle, one block deep.
- On it: Open grass and sand; on each half three arms of the kraken (one arching over the field to run under), a
  wrecked ship open on one side, a treasure chest, an anchor, barrels, palms and a rocky rise (+3).

### Checked (the eleven new arenas, 2026-12-23)

- The same after a half turn, block for block; both spawns level, on solid ground; a player can walk from one to the other;
  nothing outside to hide on within reach of a wind charge (`shared/test/maps.test.ts`, every arena).
- Bots walk up the brick stair and the rainbow (Playroom), onto the castle wall (Sandcastle Bay), up the ramp (Pinball), up
  the seats (Kickoff) and onto the rocks (Kraken's Cove) (`shared/test/nav.test.ts`).
- Sixty-six duels between two Hard bots, three kits on each new arena: every one finished, in 47 to 146 s, and nobody fell
  off by accident.

## The eleven arenas of 2026-12-22

Open in the middle with a little cover, so they work for aim and movement in every kit. Five for "add more maps for
singleplayer", six in place of the neon and lava maps. All eleven are in Quick Duel, bot duels and the menu background.

| Size | Arena | World | Spawns apart | Why |
|---|---|---|---|---|
| Small | Sky Dojo (sky islands) | 64 x 64 | 28 | more maps |
| Small | Clockface (clockwork) | 64 x 64 | 28 | in place of neon and lava |
| Small | Great Stump (giant forest) | 64 x 64 | 28 | in place of neon and lava |
| Medium | Colosseum (desert) | 96 x 96 | 38 | more maps |
| Medium | Sunken Oasis (desert) | 96 x 96 | 40 | more maps |
| Medium | Crystal Cavern (underground) | 96 x 96 | 40 | more maps |
| Medium | Giant's Table (a giant's house) | 96 x 96 | 46 | in place of neon and lava |
| Medium | Grand Chess (dream) | 96 x 96 | 40 | in place of neon and lava |
| Large | Broadside (open sea) | 112 x 112 | 37 | in place of neon and lava |
| Large | Stonewatch (castle) | 112 x 112 | 58 | more maps |
| Large | Dragon's Rest (highlands) | 128 x 128 | 56 | in place of neon and lava |

### Sky Dojo (small, sky islands)

![Sky Dojo layout](maps/sky_dojo-layout.png)

![Sky Dojo in the game](maps/sky_dojo-tour.jpg)

- Size: 64 x 64 blocks (the island 38 x 48).
- Spawns: 28 apart, same height, facing each other across the middle.
- Hazards: The void on every side.
- Features: Flat: a plank court 24 x 36 with white lines and a ring in the middle, a raked gravel garden round it, a
  stone lantern every few blocks along the sides, a red gate behind each spawn, a cherry tree in each corner.

### Clockface (small, clockwork)

![Clockface layout](maps/clockface-layout.png)

![Clockface in the game](maps/clockface-tour.jpg)

- Size: 64 x 64 blocks (the clock 46 across).
- Spawns: 28 apart, same height, facing each other across the middle.
- Hazards: The void on every side.
- Features: Flat: a clock face with a gold rim and twelve hour marks; two hands one block high lie across it as low
  cover, round a gold hub (+2) in the middle; gears and a pendulum underneath.

### Great Stump (small, giant forest)

![Great Stump layout](maps/great_stump-layout.png)

![Great Stump in the game](maps/great_stump-tour.jpg)

- Size: 64 x 64 blocks (the stump 44 across).
- Spawns: 28 apart, same height, facing each other across the middle.
- Hazards: The drop over the edge on every side (out), partly behind torn bark one or two blocks high.
- Features: Flat wood with growth rings and cracks, torn bark along parts of the edge, a giant axe stuck in each half,
  two giant mushrooms and a young tree on the moss of each half.

### Colosseum (medium, desert)

![Colosseum layout](maps/colosseum-layout.png)

![Colosseum in the game](maps/colosseum-tour.jpg)

- Size: 96 x 96 blocks (the arena 61 x 79, its sand floor 40 x 52).
- Spawns: 38 apart, same height, facing each other across the middle.
- Hazards: A drop of three blocks from the stands to the sand; off the outer wall into the desert (out).
- Features: An oval sand floor with a low stage (+1) in the middle and two broken pillars on each half, a wall (+3)
  round it, four rows of stands (+3 to +6) with three flights of steps up on each half, an outer wall with red and
  gold banners, a barred gate behind each spawn.

### Sunken Oasis (medium, desert)

![Sunken Oasis layout](maps/sunken_oasis-layout.png)

![Sunken Oasis in the game](maps/sunken_oasis-tour.jpg)

- Size: 96 x 96 blocks (the rock 56 x 72).
- Spawns: 40 apart, same height, facing each other across the middle.
- Hazards: The drop to the desert on every side (out); the pool in the middle slows you and stops critical hits.
- Features: Open sand: a wide hollow (-2) in the middle with a shallow pool, grass and palms, a high dune (+3) and a
  low one (+2) on each half, the stumps of an old wall (two blocks high at most), a paved path from each spawn down to
  the water.

### Crystal Cavern (medium, underground)

![Crystal Cavern layout](maps/crystal_cavern-layout.png)

![Crystal Cavern in the game](maps/crystal_cavern-tour.jpg)

- Size: 96 x 96 blocks (the cave 54 x 68, up to 24 high).
- Spawns: 40 apart, same height, facing each other across the middle.
- Hazards: None to fall off: the cave is closed all round. A pool on one side of each half slows you and stops
  critical hits.
- Features: An open cave floor with a low rise (+2) and a crystal in the middle, a pool on one side of each half,
  glowing crystals along the walls, glowing stones flush in the floor, glowstone veins and stalactites in the roof.

### Giant's Table (medium, a giant's house)

![Giant's Table layout](maps/giants_table-layout.png)

![Giant's Table in the game](maps/giants_table-tour.jpg)

- Size: 96 x 96 blocks (the table 42 x 60).
- Spawns: 46 apart, same height, facing each other across the middle.
- Hazards: The drop to the floor on every side (out).
- Features: Flat table top with a cloth runner; a climbable cake (+3) in the middle; on each half a plate with a loaf,
  a wedge of cheese to climb (+5), a mug, a candle, a knife and sugar lumps.

### Grand Chess (medium, dream)

![Grand Chess layout](maps/grand_chess-layout.png)

![Grand Chess in the game](maps/grand_chess-tour.jpg)

- Size: 96 x 96 blocks (the board 54 x 54).
- Spawns: 40 apart, same height, facing each other across the middle.
- Hazards: The void on every side.
- Features: Flat: a chess board of 64 squares, six blocks each, in a wooden frame; on each half a white rook, knight
  and pawn and a black pawn, bishop and queen as cover.

### Broadside (large, open sea)

![Broadside layout](maps/broadside-layout.png)

![Broadside in the game](maps/broadside-tour.jpg)

- Size: 112 x 112 blocks (each ship 66 x 17).
- Spawns: 37 apart, same height, one on each ship.
- Hazards: The sea all round and between the ships (out); a rail one block high round each deck, open at the boarding
  planks.
- Features: Two galleons side by side, bow to stern, joined by four boarding planks; on each a clear deck, a raised
  stern (+3) with steps on both sides, a step at the bow (+1), three masts with sails high above, cannons, barrels and
  crates.

### Stonewatch (large, castle)

![Stonewatch layout](maps/stonewatch-layout.png)

![Stonewatch in the game](maps/stonewatch-tour.jpg)

- Size: 112 x 112 blocks (the castle 60 x 80).
- Spawns: 58 apart, same height, facing each other across the middle.
- Hazards: The drop over the battlements into the valley (out); a fall of five blocks from the walkway to the yard.
- Features: An open grass yard 54 x 74 with cobbled paths, a wall round it with a walkway (+5) and steps up on each
  side, a climbable tower in each corner (+11), the low remains of a keep (+1) in the middle, open on all four sides,
  two trees and a few crates on each half, a closed gate behind each spawn.

### Dragon's Rest (large, highlands)

![Dragon's Rest layout](maps/dragons_rest-layout.png)

![Dragon's Rest in the game](maps/dragons_rest-tour.jpg)

- Size: 128 x 128 blocks (the valley floor 84 x 104).
- Spawns: 56 apart, same height, facing each other across the middle.
- Hazards: The cliff on every side (out).
- Features: Open grass with a low mound (+2) in the middle under a scattered hoard of gold; on each half a dragon
  skeleton 60 long (skull, neck, a rib cage to run under, a folded wing, a tail), a hill (+3) and a knoll (+2).

### Checked (the eleven new arenas, 2026-12-22)

- Each is the same after a half turn, both spawns stand on solid ground, a player can walk from one spawn to the
  other, and nothing outside the arena is within reach of a jump or a wind charge (`shared/test/maps.test.ts`).
- Bots finish a first-to-3 in every kit on each of them (`shared/test/bots.test.ts`).
- None has jump pads or wind spots. None has been tried on a real Chromebook.
