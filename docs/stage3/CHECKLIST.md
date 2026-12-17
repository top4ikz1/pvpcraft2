# Stage 3 test checklist

Game: https://pvpcraft2-final.trybanme.workers.dev (use Chrome). The offline file `PvPCraft2-stage3.html` is the
same game in one file (section 7 below). This list is for you to try it yourself; docs/stage3/PLAN.md says how each
part was checked.

## 1. Tutorial (section 12)
- [ ] Make a new account. Home offers **New here: Tutorial** first. Start it.
- [ ] The start card lists the 7 steps and has **Skip the tutorial**. Click to start.
- [ ] A panel on the left says what to do: walk to the training dummy, a sprint hit, 3 full-charge hits, a jumping
      critical, block with the shield (right mouse), knock the dummy's shield down with the axe (1), then win one
      round against the Easy bot. Nobody can lose until the last step.
- [ ] Wrong tries get a reason, for example "Too early: 2.1 damage. Wait for the full bar."
- [ ] It ends with **Tutorial complete** and your time (my test run took 28 s of play; the limit is 3 minutes).
- [ ] Esc during the tutorial: **Skip the tutorial** and **Leave the tutorial**.

## 2. Every kit (Play, pick a kit, Play bot duel)
- [ ] **Axe and Shield:** hold right mouse to raise the shield (it blocks only from the front and takes a moment to
      come up). An axe hit knocks a raised shield down for 3 s. The bot's name plate shows **Blocking**, and its
      shield shows its face (at its side, in front when raised).
- [ ] **Mace and Spear:** right mouse throws a wind charge; throw one at your feet to fly up, then hit while falling
      for a smash (whole hit at most 12). A missed smash leaves you off balance for 1 s. The spear reaches 3.75
      blocks, needs a full bar, and does half damage closer than 2 blocks.
- [ ] **UHC Lite:** bow (hold right mouse, full draw 1 s, 8 arrows), 32 planks (right mouse places; only placed
      blocks break), water bucket, golden apples, shield.
- [ ] **Pot Lite:** R throws a healing potion at your feet from any slot (6 HP, 3 s apart, 5 potions).
- [ ] **SMP Simple:** netherite armor and weapons, golden apples, wind charges, shield, 1 HP back every 4 s.
- [ ] **Crystal Lite** (casual; reworked 2026-12-09, "like real crystal but simplified", not a timed bomb): right
      mouse sets a crystal on the block you aim at. It looks like a simple end crystal (a pink core in two spinning
      glass frames over an obsidian base) and stands there until a hit pops it: a swing or an arrow, from either
      player. The blast hurts everyone close, whoever popped it too, at most 9. Changed 2026-12-15 (your "place ur
      crystal everywhere ... no reload"): any block you aim at (a wall puts it on the floor in front), no cooldown,
      8 a round, two standing at once (a third replaces your oldest).
- [ ] **NethOP Lite** (casual): netherite armor, a sword, 3 golden apples, 6 healing potions on R.
- [ ] F swaps the off-hand. Keys 1 to 6 pick a slot; the hotbar shows counts and a cooldown sweep.
- [ ] After each round everything is back: items, health, and placed blocks and water are gone.
- [ ] The kit preview on Play shows the healing rule (for example "Healing: None during a round"). The kit you
      used last is picked when you come back.
- [ ] Items in your hands are smaller (70%), and your shield faces straight ahead.

## 3. Arenas and the map ban (sections 16 to 18)
- [ ] Six open arenas, added 2026-12-09 ("i need big open maps, small open maps etc"; "only make 2 maps for each"):
      gentle hills on two or three levels, no buildings, caves or walls. Small Meadow Isle and Cinder Knoll
      (64 x 64), medium Moss Hollow and Neon Park (96 x 96), big Highland Isle and Glacier Flats (128 x 128). Quick
      Duel and the map ban use only these six (two rows of three, keys 1 to 6). Each one's layout and tour is at the
      top of `docs/stage3/MAPS.md`.
- [ ] Meadow Isle: a mound in the middle, a knoll and a pond on each side, a stream pouring off the edge.
- [ ] Cinder Knoll (a volcano since 2026-12-15, no snow or ice): one island in a lava sea, a basalt ridge between two
      ash fields, a knoll in the middle, a lava pool and channel at each end of the ridge (4 HP every half second).
- [ ] Moss Hollow: a wide hollow with a sun mosaic in its floor, a ridge along each long side, a pool on each side,
      cliffs down into the jungle all round.
- [ ] Neon Park (night): a raised plaza with neon rings, a mound and a long reflecting pool on each side, lit walks,
      a promenade round the edge.
- [ ] Highland Isle: a long ridge across the middle, a big hill with a rocky top and a smaller hill on each side,
      ponds, flower meadows, trees at the rim only.
- [ ] Glacier Flats (all ice since 2026-12-15, no lava): an island in an icy sea, a band of snowy stone with a stone
      dome in the middle, a slippery frozen lake and a meltwater stream on each side.
- [ ] The other ten (my recommendation, for your OK): out of Quick Duel and the map ban, still in the bot duel list
      (after the six open ones) and the menu background list.
- [ ] Bot duel: Random or any of the sixteen arenas. Star maps on the Quick Duel cards: starred maps come first, and
      Random in a bot duel picks from them (from the six open ones if none is starred).
- [ ] Seven arenas (bot duels and the menu background), rebuilt and added 2026-12-09 ("way too boring and plain and
      small"; "build multiple for each size"): medium Cloudstep, Frostforge and Vine Court (100 x 100), large Twin
      Spires and Neon Crossing (128 x 128), huge Jungle Gates and Neon Districts (150 x 150, with zones). Scenery all
      round on Medium and High (hidden on Low). Each one's top-down layout and in-game tour is in
      `docs/stage3/MAPS.md`.
- [ ] Cloudstep: a ruined shrine with a crypt under it, a hill on each side with a cave and a watchtower, waterfalls,
      a cherry grove round a ruined chapel, bridges to two side islands.
- [ ] Frostforge (an old forge frozen over since 2026-12-15, no lava): a rift down to the icy sea with an arched
      stone bridge and two narrow half-ice bridges, a glacier with an ice cave, a snowy stone crag with tunnels;
      ice slides.
- [ ] Vine Court: a walled yard round a stepped pyramid (stairs up each face, a shrine on top, a hall inside, a
      crypt under it), a sunken court with a pool and a tunnel to the crypt, a terrace with a giant tree and a hut.
- [ ] Twin Spires: five sky islands; climb a spire's spiral stair and cross the high walkway to the other spire.
- [ ] Neon Crossing (night): a canal across the city with bridges, an arcade with a roof, a container yard, a park, a
      metro station under the canal.
- [ ] Three small arenas, added 2026-12-09 ("make some like small maps but u can still pick them"; 64 x 64), in
      the bot duel and menu background lists like the other seven.
- [ ] Blossom Shrine: a garden island with a two-storey pavilion in the middle, a pond with an arched bridge, a tea
      house on a terrace with a grotto under it, a gravel garden.
- [ ] Snowfall Yard: a snowy village square with a frozen fountain over a cellar, log cabins (one with a loft), a
      watchtower to climb, a smithy; the ice in the basin and the cellar slides.
- [ ] Neon Rooftops (night): cross a railed catwalk down to the helipad roof, climb the fire escape to the tall
      block, take the stair hut down into the penthouse under your roof.
- [ ] Jungle Gates: a gate fort round each spawn (walk the walls, climb the towers), a stilt village, a cave hill with
      a tunnel down to the crypt, tree houses, the big temple in the middle.
- [ ] Neon Districts (night): climb a tower to its roof and cross the sky bridge, walk the shophouse lane, board the
      ship at the docks, walk along the elevated railway, go down to the subway under the Boulevard.
- [ ] Two players: a second window in Incognito (Ctrl+Shift+N), a second account. Both tick a kit that is not Sword
      and press **Find duel**. The map ban shows the six open arenas for 10 s; ban one map or choose no ban. The
      duel is on another map.

## 4. Lessons (section 12)
- [ ] Play, scroll to **Training**: the tutorial, then 8 lessons, one per kit, each with a goal.
- [ ] Play one. A panel shows your count and the time left. At the end: your score, whether you met the goal,
      **Try again** and **Back to Training**. Your best shows on the lesson card.
- [ ] Lessons with the dummy: Sprint resets (Sword), Break and punish (Axe), Wind charge smash (Mace), Archery (UHC),
      Crystal placement (Crystal). Against a bot: Potion timing (Pot), Win with health to spare (SMP), Beat a Hard
      bot (NethOP).

## 5. Tips (section 12)
- [ ] In bot and online duels, a short tip shows at the top left the first time something happens (an early hit,
      their shield, your shield at the start, lava, their crystal, low health). Each shows once.
- [ ] Settings, Controls, **Tips while you play** turns them off.

## 6. Feedback on hits
- [ ] Every hit has a sound, particles and a marker; a block has a shield sound; a knocked-down shield has its own
      sound and breaks into pieces, and the shield goes down for 3 s. Settings, HUD and Video change or turn these
      off.

## 7. The offline file
- [ ] Double-click `PvPCraft2.html` (Chrome). The game starts inside the file (2026-12-14: no redirecting). Log in
      and play Quick Duel from it, as on the website.
- [ ] Where the game's server cannot be reached, the log in screen offers a bot duel in any kit on any arena, the
      tutorial and the lessons.

## 8. Bots (reworked 2026-12-07, sections 34 and 35)
- [ ] Play, **Bot duel**: each level shows how fast it reacts (Easy about 480 ms, Expert about 205 ms).
- [ ] Easy should feel beatable: it reacts late, swings early and from too far, and misses a lot. Strafe and it misses
      more. Every level misses when you strafe well; none of them hits back the instant you step in.
- [ ] Under the levels, **Opponent**: Any, or one of three named bots for that level. Pick one: its card shows how it
      plays, its favourite kit and map (**Use their kit and map**), and your record against it.
- [ ] In the duel, the bot's name has the BOT tag everywhere. Its short lines show bottom left now and then (start,
      rounds, the end, your long combo). Settings, HUD, **Bot chat** turns them off.
- [ ] Try a defender (Oakshield, Ironwall) in Axe and Shield: shield up a lot, and your axe knocks it down. Try a
      coach (Coach Maple): it backs off after your mistakes, and its tip is on the result screen.
- [ ] Rematch on the result screen plays the same bot again.

## Read and answer
- `docs/stage3/BOTS.md`: how the bots play now, old and new measured side by side, the twelve named bots.
- `docs/stage3/BALANCE.md`: time to kill per kit and map, mixed-kit matchups and what-if runs, measured again with the
  new bots at the top. Two questions at the end. No number was changed.
- `docs/stage3/HARD_MODES.md`: simple versions of other hard modes (Bridge, Build UHC, Anchor, Archer and more).
  Nothing is built; pick any, all or none.
- `docs/stage3/MAPS.md`: top-down layout and in-game tour of all sixteen arenas, the six open ones first, with size,
  spawns, hazards and features (section 18: "before finalizing"), and what I recommend for the other ten.
- `docs/stage3/COMBAT.md`: every Minecraft value with its source, and "Where the game cannot match Java".

## Choices I made where the spec gives no number (any can change)
- SMP Simple: netherite armor; netherite weapons use the same numbers as diamond (section 6 gives one set).
- UHC Lite's blocks are oak planks.
- A missed mace smash: 1 s off balance, moving at 40% speed (section 6 says only "punishable").
- Spear "weaker up close": half damage under 2 blocks.
- Lava: 4 HP every half second, no fire afterwards.
- Wind charges vanish after 5 s of flight.
- The opponent's charge shows as a thin line on their name plate (section 26 asks for cooldown hints).
- Crystal Lite: a new crystal takes the place of your old one if nobody popped it; a blast sets off any other crystal
  inside it (as in Minecraft); arrows pop crystals too. Hitting a crystal uses up your swing's charge, as hitting a
  player does (Minecraft). Checked in the game by `node tests/screens/crystal.mjs` (held, set, still there after 3 s,
  up close, popped from about 3 blocks: the dummy took 14, I took 6.5).
- The shield is our own flat picture, so its positions in hand are my numbers, not Minecraft's.
- Sounds for the new items come from the same Kenney CC0 packs as stage 2 (CREDITS.md).
- Favorite maps come first, and Random in a bot duel picks from your favorites.
- The six open arenas' themes (one sky and one lava-and-ice arena in the small and big sizes, a jungle and a neon
  arena in the medium size), their names, and Random in a bot duel picking from them when no map is starred.
- Bots jump up one-block steps (they got stuck at Vine Court's raised middle).
- Training is a card on the Play screen (tutorial and lessons), and Home offers the tutorial first to new players.
- The tutorial is on Vine Court with Axe and Shield (the kit that has every step in it).
- The lesson goals (for example 6 sprint hits in 30 s) are my guesses at "good but reachable".
- Bot reaction times (Easy about 480 ms, Normal 360, Hard 285, Expert 205) and how much they miss: tuned so Easy loses
  to a scripted new player more often than it wins, and each level beats the one below about 3 rounds in 4.
- The twelve bot names, which level each personality gets, their favourite kits and maps, and their lines.
- Bot lines show as a line bottom left in duels until chat exists (stage 5).
- The coach backs off for 0.8 to 1.5 s after your mistake, at most once every 5 s.

## Tell me
- Anything that looks or feels wrong, with the screen it was on.
- The two balance questions, and which hard modes (if any) to build.
- "OK" on the six open arenas, and on keeping the other ten out of Quick Duel (bot duels and the menu background
  only).
- "OK" to finish stage 3 and start stage 4.
