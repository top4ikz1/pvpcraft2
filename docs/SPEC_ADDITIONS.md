# Owner additions to SPEC.md (2026-12-04)

The owner added three rules. They are now in SPEC.md word for word:
- section 6: the remove list now says "full-speed crystal PvP" instead of "crystals"
- section 7: Crystal Lite, and the rule about simple versions of other modes
- section 42: the mod menu rule

Nothing else in SPEC.md was removed.

Changed 2026-12-09: section 7 says Crystal Lite's "ONE button places and detonates a crystal at the aimed spot". You
said it felt "like its a C4" and asked for it "like real crystal but simplified", then chose: right mouse sets the
crystal, a hit pops it (from either player, a swing or an arrow), no timer and no warning ring (the standing crystal
is the warning), one crystal each at a time, blast power 2.5 (radius 5). The 10 s cooldown, the 14 HP rule and "no
hotbar swapping or fast clicking" stay: the crystal sits in the off-hand, so placing and popping never need a swap.
You saw it in the game on 2026-12-10 and said it "looks good".

Added 2026-12-10, for later: "in the future i want an INSANE customization of like EVERYTHING in the game, and i want
more things that u can unlock for like coins tiers and more". Section 22 already asks for deep customization and
section 37 sets launch minimums (24 skins, 6 trails, 6 kill effects, 6 hit sound sets, 10 capes or accessories, 20
titles). This addition means going well past those minimums, with more things to unlock through coins, tiers and
other ways. Section 36's rules stay: coins buy cosmetics only and are earned only by playing, and section 22's rule
stays: kits only rearrange, items and stats never change.

Changed 2026-12-14: section 18 lists "lava and ice" as a map theme. You said "either delete the magma maps or rebuild
them because cold and hot dont go together", so no map mixes them any more: Cinder Knoll is a volcano (lava, basalt,
ash, no snow or ice); Glacier Flats and Frostforge are ice (snow, ice and stone in an icy sea, no lava or magma). The
theme is now split into "volcano" and "ice". All sixteen arenas stay.

Changed again 2026-12-22: "delete all the neon maps they are ass and anoying samee thing with the lava maps and replace
them with something cooler". The four neon cities and Cinder Knoll are gone, so section 18's neon and volcano themes
(and its Neon Crossing and Neon Districts) are too. See "Arenas and the map vote" below.

Changed again 2026-12-23: "delete those old maps that are like boring ... make some that are like open and yk detailed fun
and make others that u already made like special like the cake the chess the dinasaur ribs". The eleven stage 3 arenas are
gone, and with them the names section 18 lists (Cloudstep, Frostforge, Vine Court, Twin Spires, Jungle Gates). Eleven new
arenas took their place (docs/stage3/MAPS.md). Section 17's counts hold: far more than three duel arenas, and team and
last-one-standing maps come from the same set, with two made for Last One Standing in stage 6.

## Where they fit in the build order (section 46)

| Addition | Stage | What happens there |
|---|---|---|
| Crystal Lite (casual only) | 3: combat accuracy, all kits, balance report | Built with the other kits. All its numbers go in the config file, and bot tests check them. You see the numbers before they change. It has no tier, because it is casual only. Until then it shows in the stage 1 mockups as a casual kit. |
| Simple versions of other hard modes | Proposed in stage 3, built only after your yes | New kits are built in stage 3. Anything that needs a new mode is built in stage 6 or 7. |
| Mod menu tools | 5: owner panel and mod menu | The list below was approved with stage 1 (2026-12-04). Built in stage 5, 61 tools (2026-12-23); the ones that need team modes, flags, beds, coins or ranks wait for those stages. |
| Customization of everything, more unlockables (2026-12-10) | 4: full customization; 8: tiers, coins, quests, achievements | Stage 4 makes everything customizable and adds the cosmetics; stage 8 adds the coins, tier rewards and other ways to unlock them. The full lists and counts are shown to you before building. |

## Conflict check

None of the three needs another rule changed, so nothing else was touched.
- **Crystal Lite and the input rules (section 4):** one button, no hotbar swapping, no fast clicking. It fits.
- **Crystal Lite and the hit rule (section 6):** no single hit takes a full-health player below 6 HP. The crystal follows it.
- **Crystal Lite and tiers (sections 36 and 37):** casual only, so it gets no tier and no ranked queue. The 6 ranked kits and the C15 title question stay as they are.
- **Mod menu (section 42):** the new rule matches what section 42 already says.

Some Crystal Lite details are open. These are details for stage 3, not conflicts:
- whether the blast hurts the player who placed it
- whether it breaks blocks (section 8 says only placed blocks can be broken in duels)
- how long the warning and the cooldown are

They will be asked as multiple choice at stage 3, before building.

## First idea for a simple version (not built until you say yes)

- **NethOP Lite:** netherite armor, a sword, golden apples, and healing potions thrown with ONE key on a cooldown, like Pot Lite. No totems and no inventory refilling.
- More candidates come with stage 3. Each one is asked about first.

## Mod menu: proposed extra tools

The spec already lists:
- fly, speed, god mode, noclip, teleport
- spawn items and bots
- hitboxes and debug info
- live physics and damage changes
- time control in training, freecam
- one-click reset to defaults
- search and keybinds

Proposed on top of those:

1. **Movement and camera**
   - teleport to a player, to a saved spot, or to where you look
   - camera paths for freecam: record a path, then play it back for clips
   - zoom
   - hide the HUD and your own hand for clean clips
2. **Player**
   - heal, refill items and reset cooldowns instantly
   - infinite arrows, wind charges, apples and crystals
   - switch to any kit mid-round
   - Minecraft-style effects on yourself (speed, slowness, jump boost)
3. **Combat lab**
   - a full damage breakdown on each hit: base, crit, armor, cap
   - knockback arrows and a reach line
   - a hit log that compares what the client saw with what the server decided
   - pause, slow motion and frame-by-frame in training
   - add fake ping and packet loss to yourself, to test the netcode
4. **Bots**
   - spawn any personality and level, and set the kit
   - freeze a bot, or make it copy your moves
   - drill dummies that only block or only strafe
   - spawn many bots for a stress test
   - show what a bot is planning
5. **Match control**
   - pause and resume, with a banner for everyone
   - end the round, set the score, restart the round, add time
   - choose the next map, swap teams
   - shrink the arena now, sudden death now
   - reset flags, beds and pickups
6. **World**
   - place or break any block, fill and clear areas, reset the map
   - time of day and weather, for screenshots only
   - turn jump pads and wind spots on or off
7. **Server and debug**
   - a net graph: ping, jitter, packet loss, server tick time, messages per second
   - today's free-tier use against the limit
   - ghosts showing the server's position next to the client's
   - a player list with ping and version; kick or mute from the match
   - an error log with "copy bug report"
8. **Convenience**
   - saved mod sets
   - favorites
   - a key per tool
   - one "all mods off" key

Every tool, existing or proposed:
- is owner-only and checked by the server
- shows the owner badge to everyone
- is written to the action log
- makes the match unrated: no change to ratings, leaderboards or quests

## Crystal Lite changed by you (2026-12-15)

Your words: "make it so u can place ur crystal everywhere and make like an actual crystal so like theres no reload etc
but make it balanced". This replaces two earlier choices: the crystal set only in front of you, and one crystal
every 10 s. Now: any block you aim at, no cooldown, 8 a round, two standing at once (a third replaces your oldest).
To keep it balanced a blast takes at most 9. The section 6 hit rule still holds (no single hit takes a full-health
player below 6 HP). Full-speed crystal PvP (section 7) is still out: no fast clicking, no hotbar swapping, one button.
Measured in docs/stage3/BALANCE.md.

## Menus rebuilt, one look (2026-12-17)

Your words: "i DONT like the UI AT ALL ... fullyy rework every bit of it and make it look like an actual AAA game
UI", then "i want everything to be like colored and have icons, i like A and B", "Yes, build it" (the merged A+B
mockup, docs/aaa/rework/direction-ab-*.png) and "make sure everything is neat and corresponds to each other".
This replaces the four switchable menu looks (Block, Crafted, Smooth, Glass): there is one look now, Forged.
- Tabs along the top: Play, Customize, Profile, Settings (Q and E switch them, Esc goes Home).
- Home is where you pick how to play: Quick Duel blue, Bot duel red, Training green, each with its own panel and one
  big PLAY button in that colour (1, 2, 3 pick, Enter plays). The old Play screen is gone.
- Every panel has a coloured header with an icon, and a thing keeps its colour everywhere: a mode's colour is the
  same on Home, the loading screen, the cards in a match and the result; a Settings tab's colour is the same in
  first-time setup.
- The accent colour (Settings, Menus and colours) still paints every primary button.

## What you see of the opponent (2026-12-17, changed 2026-12-22)

Your words: "remove the esp in game because u can see a lot of stuff about ur opponent ... make it so u can see
their health but not esp health", then "dont put the health on them put it somewhere fixed on the opponent screen".
- Then on the Ideas board: "make it so the opponent health is in minecraft hearts and not numbers and make the health
  appear above the name tag but like the name not like esp". So now, over the opponent: a row of hearts and their name
  (and "Protected" in the first seconds of a round). No charge, no hints.
- A wall or block between you hides the hearts and the name. They never show through walls.
- The fixed panel at the top of your screen shows their health in hearts too.

## Updates and the Ideas board (2026-12-17)

Your words: "make like a change list or a log list of what changes we made", "add an option for anyone to send like
messages or edits they want in the game to us", "make it so everybody can see it", "add so the button is big and
everybody can see the button". Spec section 34 (Extras) asked for in-game patch notes and a feedback and bug button.
- A big Updates and ideas button on Home and a big What's new button on the log-in screen, marked NEW until you open
  the newest update.
- The Updates and ideas page: every update, newest first, and the Ideas board.
- The Ideas board: any player posts an idea, a bug or a message (3 to 500 letters, 5 an hour). Everybody who is
  logged in reads every post with its author. You take down your own post; the owner can take down any. Anyone can
  report a post; the owner sees the reports. Deleting your account deletes your posts. The rules page says all this.

## Characters and weapons switches (2026-12-17)

Your AAA order, part 3 (docs/aaa/PLAN.md): "Smoother walking, swinging and hit animations, better held items, stronger
hit and kill effects. Each with its own switch, on top of the effect packs." Section 23 keeps it Minecraft-style.
- Seven switches under Settings, Effects, Characters and weapons: Smooth walking, Smooth swings and poses, Hit
  reactions, Held item weight, Held items in world light, Stronger hits, Kill shatter. All on to start with.
- Off is Minecraft's own animation for each. None of them changes the fight: hits, reach and knockback stay the same.
- Reduce motion turns Held item weight and the weapon's knock back off; No flashes turns the white hit flash off.

## Arenas and the map vote (2026-12-22)

Your posts on the Ideas board and your messages. Replaces section 16's map ban and parts of section 18's map list.
- Eleven new arenas: Sky Dojo, Colosseum, Sunken Oasis, Crystal Cavern and Stonewatch ("add more maps for
  singleplayer"); Clockface, Great Stump, Giant's Table, Grand Chess, Broadside and Dragon's Rest in place of the neon
  and lava maps. Layouts and pictures are in docs/stage3/MAPS.md.
- All twenty-two arenas are in Quick Duel ("make the big maps usable for 1v1"). On Twin Spires and Jungle Gates the two
  players start much closer together.
- A vote instead of a ban: both vote for a map. The same map wins; a draw picks one of the two at random; a single vote
  counts; with no votes a random map comes up, but not one you just played.

## Smooth edges you control (2026-12-22)

"fix the anti aliasing and make it so that we can control it because right now u can see the pixels in the game like
the outlines of blocks." Settings, Video, Smooth edges has three controls: Smooth outlines (off up to the smoothest),
Block textures (crisp or smooth) and Soften.

## Hotbar, hearts and the left hand (2026-12-22)

"rework this menu, it looks too bad and weird" (the hotbar and hearts), "what are the hearts so big", and "fix how ur
charater is holding the weapon when its in the left hand".
- One framed bar with crisp pixel hearts, a third smaller than before; the key of each slot sits on a small tab.
- With the main hand set to left, the weapon is held the right way round, in your view and on the character.

## The skin editor (2026-12-22)

"make the skin editor better because its really hard to edit ur skin". Replaces the small flat picture.
- Paint straight on the 3D character, or on big sides with names (front, back, left, right, top, bottom).
- Tools: pencil, fill, lighter, darker, pick a colour, eraser, mirror both sides, three sizes, a speckled brush, undo
  and redo. The paper doll hides parts that are in the way; the top layer (hat, sleeves) has its own switch.

## Pictures on the Ideas board (2026-12-22)

"make it so we can add pictures on the ideas board." The board is open to every player, so I set limits:
- Up to three pictures a post, twelve a day for each player. Paste, drop or pick a file.
- Every picture is made small again in the browser and cleaned on the server (no location or camera data stays in it).
- A picture reported by three different players is hidden until you look at it. You can take it down, or say
  "Pictures are fine".
- Taking down a post or deleting an account deletes its pictures. All pictures together may use 200 MB, so the free
  server never fills up.

## Stage 6 choices (2026-12-23)

Where the prompt gives no number or no rule for Team Fight and Last One Standing (docs/stage6/PLAN.md has the table):
- The kit is voted on together with the arena (three of each), so a small group is never split up by kit.
- Someone who leaves is replaced by a tagged bot; for the one who left it counts as a loss.
- Thin Ice stands in place of section 18's Molten Ring, because you had the lava maps deleted.
- Bigger matches are counted apart from duels: your duel record, streak and win rate do not change.

## Stage 7 choices (2026-12-23)

Where the prompt gives no number or no rule for Capture the Flag and BedWars (docs/stage7/PLAN.md has the table):
- Every team has the color of its base (blue, red, green, yellow) on every screen, with its name beside it. In Team Fight
  your side stays blue and theirs red.
- Everybody picks their own kit in Capture the Flag instead of voting on one, as section 13 says ("pick a kit").
- Beds go in sudden death after 6 minutes in Quick and 12 in Full; then a ring closes until 8 and 15 minutes.
- Leaving when you are out for good in BedWars costs nothing: the match counts as you played it.
- The shop key is E and the bridging key C; both can be changed in Settings, Controls.

## More kits, 2026-12-23

Your words: "i want u to make more kits and actually fun kits like in pvpclub or rework the old ones which ever one u think is
the best idk u pick think like me". This replaces section 7's list of kits and its "Crystal Lite"; docs/kits/PLAN.md has all
fourteen. What stays as the prompt says it:

- At most 6 hotbar slots, the same for both players, every number in the config file.
- No single hit takes a player with full health below 6 HP; a test tries every weapon and blast.
- Elytra stay out. No fast clicking: a hit needs its charge, a crystal needs a place and a hit.
- Ranked (stage 8) is for the six ranked kits of the prompt: Sword, Axe and Shield, Mace, UHC, Pot, SMP. The other eight are
  casual until you say otherwise.

## Armor, nine slots, sounds, music and matches of your own, 2026-12-23 (late)

Your words are at the top of docs/custom/PLAN.md. What they change in the prompt:

- **Nine hotbar slots** instead of at most six (section 7), as in Minecraft.
- **Minecraft's armor** instead of "iron 20%, medium 16%" (section 8): four pieces, six materials, points, toughness and knockback
  resistance by Minecraft's own formula, seen on every player. A switch hides it on your screen; it protects either way.
- **Custom matches choose everything** (sections 16, 28, 30): own kits, every rule, any arena, the time of day. Only the normal
  rules count for records, and later for ranks. The server checks every number against its limits.
- **Sounds and music by people** (section 11): only recordings under CC0, every one named in CREDITS.md. No sound is generated.
- What stays: the same for both sides, no hit takes a player with full health below 6 HP with normal rules, elytra stay out,
  ranked (stage 8) only with the ranked kits as they are.

## Stage 8 choices, 2026-12-24

You wrote "Yes, go on". Where the prompt gives no number I chose one; the table is in docs/stage8/PLAN.md. What else is mine:

- **The rankings look like MCTiers**, as in the mockups you approved in stage 1: points and titles as there, the titles moved to six
  kits (conflict C15).
- **One switch, Ranked or Casual**, on Quick Duel. When somebody waits in the other one you get a button to play them, so two of five
  players never wait past each other.
- **Seasons last a week, their theme four** (conflict C14): Frostfall, Clockwork, Deep Sea, Starfall. Each has ten rewards; what you
  did not reach is in the shop afterwards. Nothing is ever gone for good.
- **More to unlock** (your wish of 2026-12-10): 676 things to wear in all, 106 of them in the shop, the rest free or earned.
- **Coins for what you did before**: every goal you had already reached pays once.
- Buying asks once, because coins do not come back.
- Goals moved from Customize to Profile, Achievements. Customize has the Shop in that place.
- The protocol stays 14: a game file from yesterday still plays online.
