# Known problems

Things that are not done, not checked, or only estimated. Updated every stage (last: sounds, music, armor and custom matches, 2026-12-23).

## Not measured or not tested

- **60 FPS on a Chromebook is not proven.** There is no Chromebook here. With the CPU slowed 4x to 6x in Chrome, a
  match frame needs about 4.5 ms in the median (60 FPS allows 16.7 ms), but only the CPU was slowed: the graphics
  card was this PC's desktop card, and another heavy program was running during the runs. The real number needs a
  try on a real Chromebook (docs/stage2/NUMBERS.md says how).
- Eight players on a big arena are the heaviest thing in the game: with the CPU slowed 6x about 30 to 36 pictures a
  second (a duel in the same test: well over 100). Armor adds 40 of 173 draws; the rest was there before armor.
- Only Chrome on Windows was tested. Edge, Firefox and ChromeOS were not.
- Both players in the online tests were on this one PC. Two players far apart, and match rooms placed between them,
  were not tested.
- The free-plan play-hours figure (about 27 match-hours a day) comes from a few minutes of test matches. It gets more
  accurate as people play; the current figure is `hoursLeft` at https://pvpcraft2-api.trybanme.workers.dev/api/status.
- The Trackpad control preset exists but was not tried on a real trackpad.
- The owner panel and the mod menu were tested with an owner account on this PC's test server. On the live game there is
  no owner until you set your owner code (docs/stage5/CHECKLIST.md, part 5).
- Chat is deleted after 30 days, party, lobby and duel chat after one day. Tested by making old messages on the test
  server, not by waiting 30 days.
- Many players at once (load test) is stage 10. One match with twelve connections was tested, all from this PC.
- Bigger matches were tested with pretend players and bots, not with twelve people. How the ring's speed feels is a guess.
- BedWars prices were tuned with bots only: with bots in every place Quick takes 2 to 8 minutes and Full 4 to 14. Matches
  between people were not tested; they should last longer, up to the 8 and 15 minutes of the clock.
- The bridging help was tried with a slow connection only in simulation (tests), not between two far away computers.

- **Stage 8 went live without the full round of screen tests** (you wrote "no test"). The rules, the server and the new screens were
  tested; the older screens were not clicked through again after the new tabs came in. docs/stage8/PLAN.md names what was never run.
- **Tiers and coins were tuned by simulation, not by people.** A pretend group of five playing for three months stayed
  spread out; how fast it feels in yours is for you to say. All numbers are in `shared/src/progress/`.
- Ranked works best with a few people. After 10 ranked duels a day with the same person in one kit no more count for the tier, so two
  friends can not push each other up.
- The bosses were balanced with bots in your place: an Expert bot wins about half of the fights, a Normal one hardly ever.
- The letters for the part of the world come from Cloudflare and are only the continent. A VPN shows the wrong one. Settings, Social
  hides them.
- Time trials, ghosts of friends, training courses and the waiting mini-games (sections 11, 21, 34) are in no stage of section 46 and
  are not built. I would make them a step of their own before stage 10.
- **Nobody has listened to the new sounds yet.** I can not hear. I chose and mixed them by measuring: how fast each one starts, how
  long it lasts, how loud and how bright it is, and pictures of the sound. The songs were chosen by how often people play them on
  the Free Music Archive, their tempo and their energy. If one annoys you, say which; each song also has its own switch.
- With real armor a round between two bots lasts longer than before: 10 to 46 seconds in the middle, the longest with netherite,
  apples and a totem (Crystal). The prompt aims for 15 to 30.
- Own rules can make a match silly on purpose (one hit, 50 hearts, no gravity to speak of). Only normal rules keep the prompt's
  promise that no hit takes a player with full health below 6 HP.
- Bots play with own kits and rules, but not cleverly with every mix: they do not dig through an arena that can be broken.
- The songs need a browser that plays WebM with Opus: Chrome and Edge do; an old Safari stays silent.
- The numbers of the new kits (trident, fireball, cart, bow, speed, Sumo's push) come from Minecraft where it has them and from
  bots fighting bots otherwise. People have not played them yet; docs/kits/PLAN.md has the table.

## Limits of the current build

- School networks that block `workers.dev` will block the game. No workaround is built, per your rules.
- The scenery around the arenas (far islands, mountains, giant trees) is drawn on Medium and High only; Low, the
  Chromebook preset, leaves it out to keep frames fast. The arenas themselves look the same on every preset.
- The "Show Everything" switch of section 25 is not built, and no stage in section 46 names it. Settings has "Show
  advanced", which is not the same thing.
- Hiding an opponent's custom skin works from the pause menu and the result screen, not from the Ideas board.
- Spawn protection lasts at most 3 s. The spec says only that it ends when you attack; 3 s is my default and can
  change.
- In BedWars only blocks that players placed can be broken; the arena itself stays, and TNT does not hurt beds.
- With bots on your own computer, leaving after you are out ends the match there: the other teams' places stay open.
- The Clan part of Friends comes with clans (stage 9).
- Teams are balanced by everybody's Team Fight tier, or their best one; without a tier by their record. Two new players count as
  equal.
- Last One Standing starts as soon as four people wait. More than that meet only when they come at the same moment, or in a
  custom lobby (up to 12).
- A player who is knocked out can not chat about where the others are: they can. Team chat stays open while you watch.
- Watching someone is live. Replays of finished duels are stage 9.
- The game file (`release/PvPCraft2.html`) plays online by talking to the game's server directly. On a network that
  blocks the server's address (your school blocks Cloudflare addresses) it cannot reach it and offers offline play
  instead. Log in from the file was tested against the local server, not with an account on the live one. A login
  in the file is kept apart from a login on the website (the browser keeps them separately).
- The balance targets (section 6) are measured but not judged: docs/stage3/BALANCE.md waits for your two answers.
- Spear charge attack and shield durability are not built (docs/stage3/COMBAT.md says why).
- The simple versions of other hard modes (docs/stage3/HARD_MODES.md) wait for your answer; none is built.
- Bot difficulty is measured against scripted players (docs/stage3/BOTS.md), not against people. Whether Easy feels
  easy to you is the real test.
- Bots answer chat from a fixed set of lines on your own computer; they do not understand everything you write. Asked if
  they are a person they always say they are a bot. Bots in team modes, a bot ladder and a weekly bot boss (section 34)
  come with the stages that build those modes.

## Art and research notes (from stage 1)

- The weapon art is new pixel art in Minecraft's style. Copies of Minecraft's own textures were asked for and
  declined: they are Mojang's art, and a near-copy is still a copy.
- Some of Minecraft's pose numbers in docs/stage1/RESEARCH.md come from the decompiled player model as remembered,
  not from a fetched source: bow, attack swing, crouch and idle breathing. The hold numbers and the item and shield
  pose constants were checked against fetched files. The rest were not re-checked in stage 3.
- A held spear uses the normal holding pose for now; Minecraft 1.21.11 has its own spear pose whose exact numbers were
  not found. There is no charge pose: the spear's charge attack is left out (docs/stage3/COMBAT.md).
- First-person items are deliberately smaller and thinner than Minecraft's (your request).
- The stage 1 mockups use made-up sample data (levels, coins, quests, ping, waiting counts, rewards, recent duels)
  and load their fonts from Google Fonts. The game itself shows only real data and serves its own fonts.
- Crystal Lite's rules were answered on 2026-12-05 (the blast hurts the placer, 1.5 s warning, 10 s cooldown, no
  block breaking) and changed on 2026-12-09 (hit to pop, either player, power 2.5, no timer).
- The crystal in your off-hand sits low at the screen's left edge in first person: Minecraft's usual place for any
  flat item there.
