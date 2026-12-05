# Changelog

## 2026-12-05: game name wordmark

Your note: "the font of the name of the game and the 2 right next to it seems too plain".

- The name is no longer plain text with a small blue "2" tag. It is now drawn on a pixel grid (client/src/core/logo.ts):
  - Stone-white block letters with a blue block edge, a dark outline and a light grain.
  - A taller gold "2" in the colours of the crest icon.
- It is original art, not a font and not any Minecraft logo. It is one SVG, so it stays sharp at every size and zoom.
- It shows on the log in, sign up, forgot password and rules screens (4 px per grid cell) and in the side bar (2 px).
- Checked with screenshots at 1366x768, 1280x720 and 150% zoom (tests/screens/visit.mjs, tests/screens/logo.mjs):
  nothing is clipped and there are no console errors.

## 2026-12-04: stage 1 approved

You replied "approved" to the stage 1 checklist. That keeps game icon D, the title points scaled to 6 kits (C15) and
the proposed mod menu tools. Recorded in PROGRESS.md, DESIGN.md, SPEC_ADDITIONS.md and KNOWN_PROBLEMS.md. Stage 2
starts with the questions the spec asks before coding.

## 2026-12-04: more detailed UI, game icon, spec additions

Your notes: "the ui looks overall WAY too simple and undetailed", "i want a good icon for the game", "is there anymore
or better icons", plus three rules for SPEC.md.

- **SPEC.md:** your three rules are added word for word: Crystal Lite (casual only), simple versions of other hard
  modes, and more mod menu tools.
  - The remove list now says "full-speed crystal PvP" instead of "crystals". Nothing else was removed.
  - Build-order fit, the conflict check and the proposed mod menu tools are in docs/SPEC_ADDITIONS.md.
- **Game icon:** seven options drawn in code, A to G. D (3D crest) is in the mockups until you pick. It is also the
  browser-tab icon of every mockup page.
- **New pixel art in code:** 24 menu icons in the item style, ten tier crests (gold, silver, bronze, teal, iron;
  chevrons for High and Low), a Crystal Lite tool, your character on a stone block, and the weekly boss's head.
- **Design system detail layer:**
  - Minecraft-style slots and item tooltip
  - XP bar, segment bars, coin and reward chips
  - panel headers with icon tiles, pixel corner marks, a dither texture
  - a stepped-corner Play button
- **Home, Play, Kit preview, Result and Profile rebuilt with more art and real information.** Rankings got the pixel
  icons and crests.
  - Every menu screen has region and ping, level and XP, coins, your party and notifications at the top.
  - The side bar has your account card and the "Unofficial fan project" line.
  - Crystal Lite shows on the Play screen as casual only.
- The HUD stays uncluttered (section 26). It only gained the crest, a ping icon and a shield icon.
- Screenshots of every screen at 1366x768, 1280x720 and 853x480 (1280x720 at 150% zoom), checked for overlap and
  clipping.

## 2026-12-04: holds, poses, mace and rankings (your feedback: weird mace, same pose for everyone, research Minecraft and MCTiers)

- Research written up in docs/stage1/RESEARCH.md, with sources. It covers Minecraft's hold numbers per item, its player
  poses, and MCTiers' tiers, points, titles and layout.
- Characters hold each item the way Minecraft does:
  - swords and axes tilted forward
  - the mace a little bigger
  - the spear pointing forward
  - a real shield with a plate and a handle
- Each character shows a different moment: holding, mid-swing, shield up, walking, spear ready, swinging with the
  shield down, crouch-blocking, sprinting.
- Spear held at 1.0x instead of Minecraft's 1.7x (you: "keep the old model just make it smaller").
- Mace: three options drawn; you picked A (round head with studs).
- First person: only the item shows, as in Minecraft. Then smaller and thinner (you: "everything seems too big and
  thick"). The shield's back is now oak boards with iron straps. The opponent stands a little farther away.
- New Rankings screen built like MCTiers:
  - overall list with rank plates, titles and points, region badges and a tier per kit
  - a player card
  - a five-column tier list per kit
  - the points table and the title ladder
- Rankings added to the side bar. Profile shows your title and points.

## 2026-12-04: stage 1 art and UI rework (your feedback: beta-looking blocks, weird skins and weapons, plain UI)

- New art engine in tools/art: modern-look block textures (grass, dirt, stone, stone bricks, polished stone, oak and
  birch logs and leaves, planks, sand, water, snow, tall grass, flowers) and a ray tracer with sun shadows,
  see-through leaves, water reflections, 3D clouds, smooth lighting and fog.
- Weapons redrawn pixel by pixel on one centre line (same 3-pixel grip on all, symmetric blades and heads); thinner,
  Minecraft proportions; bigger mace head. Material follows the kit's mode (diamond; netherite for SMP Simple).
- Characters: detailed skins, hair layer, poses, slim 3-pixel arms (Minecraft's slim model), holding their kit in 3D.
- HUD: one first-person 3D render with the opponent in the arena, your own arm, sword and shield, and crit sparks.
- Play screen: map tiles and mode cards use real renders of Cloudstep, Frostforge and Vine Court.
- Design system v2: glass panels with lit edges, glowing active states, sheen on Play, tier badges with metal
  gradients, gentle motion (respects reduced motion).
- Style sheet on the overview page (spec section 23): 3D blocks and items, a character turnaround, three effects.

## 2026-12-04: stage 1 (design)

- Saved the build prompt as SPEC.md.
- Studied the first PvPCraft (source and a local run) and wrote the bug list.
- Wrote the short design with the conflicts found in the spec.
- Made the design system, logo proposal and screen mockups.
- Redrew all mockup art in Minecraft's style (new art, nothing from Mojang): 3D-rendered block worlds with 16x16
  textures, blocky 3D characters and player heads, and the placeable block as an inventory cube.
- Removed the first PvPCraft as a reference: Minecraft Java Edition and MCTiers are the only references.
