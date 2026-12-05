# Known problems

Things that are not done, not checked, or only estimated. Updated every stage.

- Nothing is playable yet (stage 1 is design only).
- The free-plan play-hours figure (about 9 to 11 hours of 5-player play a day) is an estimate from Cloudflare's
  published limits, not a measurement. Stage 2 measures real usage.
- There is no Chromebook here. Performance will be measured with Chrome's CPU throttling; the real-device number needs
  the owner to try it.
- The worlds behind the mockups are still images (3D renders made with tools/make_mock_art.py); the real menu and
  match scenes are rendered live in 3D from stage 2.
- Fonts in the mockups load from Google Fonts; the game will self-host trimmed copies.
- The weapon art is new pixel art in Minecraft's style. Copies of Minecraft's own textures were asked for and declined:
  they are Mojang's art, and a near-copy is still a copy.
- Only some art exists as a 3D render so far (one arena, three maps, eight characters). The rest is made in the
  stages that need it.
- Some of Minecraft's pose numbers in RESEARCH.md come from the decompiled player model as remembered, not from a
  fetched source: bow, attack swing, crouch and idle breathing. The hold numbers and the item and shield pose
  constants were checked against fetched files. Stage 3 re-checks the rest.
- A held spear uses the normal holding pose for now; Minecraft 1.21.11 has its own spear pose whose exact numbers were
  not found. The charge pose is built in stage 3.
- First-person items are deliberately smaller and thinner than Minecraft's (your request).
- Rankings title thresholds are scaled to 6 kits (conflict C15), waiting for your call.
- The game icon is not chosen yet. Option D is in the mockups until you pick A to G.
- The mockup numbers are made-up sample data, not real players or games: levels, coins, quests, ping, waiting
  counts, rewards, and recent duels.
- Crystal Lite appears in the mockups only as a casual kit tile and an icon. Its rules are open questions for stage 3:
  self-damage, block breaking, and the warning and cooldown times.
- The mod menu tool list in docs/SPEC_ADDITIONS.md is a proposal waiting for your yes or no. It is built in stage 5.
