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
- [ ] **Crystal Lite** (casual): right mouse places a crystal where you aim; a red ring pulses for 1.5 s, then it
      blows up and hurts everyone close, you too. 10 s between crystals.
- [ ] **NethOP Lite** (casual): netherite armor, a sword, 3 golden apples, 6 healing potions on R.
- [ ] F swaps the off-hand. Keys 1 to 6 pick a slot; the hotbar shows counts and a cooldown sweep.
- [ ] After each round everything is back: items, health, and placed blocks and water are gone.
- [ ] The kit preview on Play shows the healing rule (for example "Healing: None during a round"). The kit you
      used last is picked when you come back.
- [ ] Items in your hands are smaller (70%), and your shield faces straight ahead.

## 3. Arenas and the map ban (sections 16 to 18)
- [ ] Bot duel: Random, Cloudstep, Frostforge or Vine Court. Star maps on the Quick Duel cards: starred maps come
      first, and Random in a bot duel picks from them.
- [ ] All three arenas are bigger and richer (rebuilt 2026-12-05), with scenery all round on Medium and High (hidden
      on Low). Their top-down layouts and shots are in `docs/stage3/MAPS.md`.
- [ ] Cloudstep: an old stone floor with four boulders in the middle, two mounds, a plank bridge up to a small island
      on each side.
- [ ] Frostforge: the glacier on your left and volcanic rock on your right, a lava basin on each side (4 HP every
      half second while in lava), packed ice in the plaza and the lane where knockback slides further, a lava sea.
- [ ] Vine Court: a walled temple yard with a three-step altar, pillars, pools that break falls, giant trees; a
      wind charge over the wall is a fall.
- [ ] Two players: a second window in Incognito (Ctrl+Shift+N), a second account. Both tick a kit that is not Sword
      and press **Find duel**. The map ban shows for 10 s; ban one map or choose no ban. The duel is on another map.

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
- [ ] Double-click `PvPCraft2-stage3.html` (Chrome). It needs no internet: when the server cannot be reached, the
      log in screen offers a bot duel in any kit on any arena, the tutorial and the lessons.
- [ ] Logging in and online duels need the link above. From the file, the game shows the server as unreachable,
      because the server only accepts the game's own site.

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
- `docs/stage3/MAPS.md`: top-down layout and in-game shot of Frostforge and Vine Court, with size, spawns and
  hazards (section 18: "before finalizing").
- `docs/stage3/COMBAT.md`: every Minecraft value with its source, and "Where the game cannot match Java".

## Choices I made where the spec gives no number (any can change)
- SMP Simple: netherite armor; netherite weapons use the same numbers as diamond (section 6 gives one set).
- UHC Lite's blocks are oak planks.
- A missed mace smash: 1 s off balance, moving at 40% speed (section 6 says only "punishable").
- Spear "weaker up close": half damage under 2 blocks.
- Lava: 4 HP every half second, no fire afterwards.
- Wind charges vanish after 5 s of flight.
- The opponent's charge shows as a thin line on their name plate (section 26 asks for cooldown hints).
- Crystal warning ring: drawn where the blast still does about 14 HP before armor.
- The shield is our own flat picture, so its positions in hand are my numbers, not Minecraft's.
- Sounds for the new items come from the same Kenney CC0 packs as stage 2 (CREDITS.md).
- Favorite maps come first, and Random in a bot duel picks from your favorites.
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
- "OK" to finish stage 3 and start stage 4.
