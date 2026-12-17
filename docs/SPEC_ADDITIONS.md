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

## Where they fit in the build order (section 46)

| Addition | Stage | What happens there |
|---|---|---|
| Crystal Lite (casual only) | 3: combat accuracy, all kits, balance report | Built with the other kits. All its numbers go in the config file, and bot tests check them. You see the numbers before they change. It has no tier, because it is casual only. Until then it shows in the stage 1 mockups as a casual kit. |
| Simple versions of other hard modes | Proposed in stage 3, built only after your yes | New kits are built in stage 3. Anything that needs a new mode is built in stage 6 or 7. |
| Mod menu tools | 5: owner panel and mod menu | The list below was approved with stage 1 (2026-12-04). It is built in stage 5. |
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
