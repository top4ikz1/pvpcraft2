# Changelog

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
