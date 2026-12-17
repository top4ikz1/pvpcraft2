# Stage 4 plan: full customization, effect packs, UI animation

Spec section 46, stage 4: "Full customization, effect packs, UI animation." You said on 2026-12-07 to start it once
the bot work was done (stage 3 still waits for your OK on its checklist).

Every spec rule for that list is below. Each line names its spec section and is ticked only after it was run and
checked. Where the spec gives no number, the choice is listed under "Choices" so you can change it.

Added 2026-12-10: you want "an INSANE customization of like EVERYTHING in the game" and "more things that u can
unlock for like coins tiers and more" (docs/SPEC_ADDITIONS.md). So this stage goes well past section 37's launch
minimums, and the counts below are a floor, not the target. The full list of what can be customized and how many
of each will be shown to you before building.

## Asked before building

- Section 11 (Training area: aim and tracking drills, combo and sprint reset trainer, mace and wind charge courses,
  custom bot sandbox, scores, personal bests, friend ghosts) and section 21's waiting mini-games (target range,
  parkour sprint, block-break race, wind charge jump challenge) are not named in any stage of section 46. The
  tutorial and lessons (section 12) were built in stage 3. Which stage should these go in?

Answered by the spec, so not asked:
- Rare cosmetics are earned through tiers, quests and achievements (section 22), which come in stage 8. Until then
  they show exactly how to get them and can be tried in the Customize preview; they unlock when stage 8 builds those.
- Coins and prices (sections 36, 37) are stage 8. Everything that is not rare is free from the start (section 22).
- Chat options in the setup (section 27) are saved now and take effect when chat comes in stage 5.
- GG and reaction buttons (section 21) come with chat in stage 5; the MVP spotlight comes with team modes in stage 6.

## Build, in this order

### 1. Saved to the account (section 22: "Settings and presets are saved to the account")
- [ ] Settings, Customize presets and cosmetics stored on the game server (Accounts), loaded at log in, kept in step
      across computers; the offline file keeps them in the browser.

### 2. Customize screen (sections 22, 25)
- [ ] Customize in the side bar (section 25 lists it), any item within 3 clicks.
- [ ] Live 3D preview of your character holding the kit's weapon, turning with the mouse, playing the chosen trail,
      hit effect, kill effect, victory pose or emote on demand.
- [ ] Search, filters (category, kit, free or earned, new), undo, reset, several saved presets (5, named).
- [ ] The / search box also finds cosmetics (section 25).

### 3. Character (sections 22, 37)
- [ ] At least 24 premade skins (8 today), drawn in code in the game's one style (section 23).
- [ ] Mix-and-match parts: hair, face, tops, bottoms, shoes, each with a color picker; classic and slim arms.
- [ ] Capes, hats and accessories: at least 10 together.
- [ ] Pixel skin editor in the game: 64x64 layout and the 3D preview side by side; pencil, fill, eyedropper,
      mirror, undo.
- [ ] 64x64 skin upload. The server checks size and format; players can report a skin and hide it; a setting turns
      off everyone else's custom skins; an owner removal tool (an Owner button on a reported skin now; the full owner
      panel is stage 5).
- [ ] Cosmetics never change hitboxes or make a player harder to see: the base layer of every skin must be fully
      opaque, capes and accessories add nothing to the hitbox (a test checks both).

### 4. Weapons and effects (sections 22, 24, 37)
- [ ] Looks per weapon (same shape and size, so no one is harder to read), shield designs.
- [ ] At least 6 swing trails, hit particle styles, at least 6 hit sound sets, at least 6 kill effects.
- [ ] Victory poses and emotes.
- [ ] Sounds: human-recorded, CC0 or similar licenses (Kenney and other CC0 libraries), every source in CREDITS.md.

### 5. Effect packs (section 24)
- [ ] Clean, Sharp, Minimal and Heavy impact, picked per player.
- [ ] Sliders: intensity, shake, flashes, particles, slow motion, UI motion. Reduced motion and no flash (already
      there) override them. Auto-lower keeps the frame rate on Chromebooks.
- [ ] Effects never hide the opponent or the crosshair (section 23).

### 6. Final kill and victory (sections 21, 24)
- [ ] Final kill: about 3 s slow-motion replay from the match's recorded positions, then a short victory pose scene.
      Both skippable; under 6 s together. Slow motion never changes the live simulation.
- [ ] Kill effects, impact flashes, crit bursts and weapon trails through the chosen pack.

### 7. HUD and controls (sections 22, 26)
- [ ] HUD editor: drag, resize, recolor, fade and hide each element, with reset. Nothing it offers shows anything an
      opponent cannot see.
- [ ] Crosshair editor: shape, size, gap, thickness, color, outline.
- [ ] Full keybinds (already there); slot order saved per kit (rearrange only: items and stats stay the same).
- [ ] Export and import all settings as a code.

### 8. Profile and menus (section 22, 27)
- [ ] Banner builder, at least 20 titles, badges, name color.
- [ ] Theme accent color: any color, corrected for readable contrast.
- [ ] Menu background (the menu scene's arena and time of day), showcased stats on the profile.

### 9. Animated UI (sections 22, 24)
- [ ] Screen transitions and hover and press motion, 100 to 200 ms, precise easing, never bouncy (section 23).
- [ ] Counters that count up, card reveals, an unlock sequence for cosmetics; rank-up sequence built now, shown when
      tiers arrive (stage 8). Nothing blocks input; every long sequence is skippable; reduced motion turns it down.

### 10. Guided setup (section 27)
- [ ] After registering: skin or upload, body parts and colors, cape and accessories, name color, banner, title,
      accent color, menu background, HUD layout, crosshair, effect pack and intensity, hit and kill effects, sounds and
      volumes, keybinds, mouse or trackpad, graphics preset, favorite kit and slot order, privacy and chat options.
- [ ] Short steps with a progress bar, Back on every step, "Skip, use defaults", "Randomize look". The shortest path
      under 30 s. Progress saved if the page closes. Default: dark with a blue accent.

### 11. Tests and delivery (sections 44, 45, 46)
- [ ] Unit tests: skin checks, hitboxes unchanged by every cosmetic, settings code round trip, unlock rules.
- [ ] Every new screen at 1366x768, 1280x720 and 150% zoom; the visit of every route; speed on Low with each pack.
- [ ] Deployed; link, test checklist, offline file; PROGRESS, CHANGELOG and KNOWN_PROBLEMS updated.

## Choices (any can change)
- 5 saved presets.
- Skins, parts, capes, hats, accessories, trails, kill effects, banners and titles are original pixel art made in code,
  in the style sheet approved in stage 1.
- Which cosmetics are rare: a few per category (about 1 in 5), tied to tiers, quests or achievements.
