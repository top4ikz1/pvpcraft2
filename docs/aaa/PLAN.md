# AAA look (owner, 2026-12-14)

Your words: "i want this game to look like an AAA game". Asked what that means, you picked all of it, in this order,
and added: "make it so u can switch, pick, and choose everything". Section 23 asks for the same: "richer textures,
lighting, water, sky, animations and particles, all adjustable, with a Low preset for Chromebooks". It stays
Minecraft-style (section 23: no anime or over-the-top effects), and Low keeps 60 FPS on a school Chromebook.

Every effect below is its own setting (Settings, Graphics; the tab was called Video until 2026-12-16). The Graphics preset (Low, Medium, High, Ultra) sets them
all at once; after that you can change any one of them. Each part gets screenshots, before and after.

## Part 1: world and lighting

| Setting | Choices | What it does |
|---|---|---|
| Sun shadows | Off, Soft, Sharp | Blocks and players cast shadows from the sun. |
| Glow | slider, 0 is off | Lava, glowstone, neon, lamps and the sun glow softly (bloom). |
| Water | Simple, Fancy | Fancy: water ripples, reflects the sky and catches the sun. |
| Clouds | Off, Flat, 3D | 3D: thick blocky clouds instead of a flat layer. |
| Sun halo | On, Off | A soft glow round the sun and moon. |
| Moving plants | On, Off | Grass, flowers and ferns sway in the wind. |
| Smooth lighting | On, Off | Darker corners where blocks meet (on until now, always). |
| Smooth edges | On, Off | Anti-aliasing: no jagged edges. |
| Colour | Natural, Vivid, Warm, Cool | The picture's colour style. |

| Preset | Shadows | Glow | Water | Clouds | Sun halo | Plants | Smooth lighting | Smooth edges |
|---|---|---|---|---|---|---|---|---|
| Low | Off | Off | Simple | Flat | Off | Off | On | Off |
| Medium | Off | 50% | Fancy | 3D | On | On | On | Off |
| High | Soft | 70% | Fancy | 3D | On | On | On | On |
| Ultra | Sharp | 80% | Fancy | 3D | On | On | On | On |

Colour is Natural in every preset. Ultra also draws sharper (up to 2x screen pixels) and farther than High.

Status: built and checked (comparison sheet docs/aaa/presets-low-to-ultra.png); live since 2026-12-16.

## Part 2: menus and animation

Smoother screen changes, buttons that react, your 3D character posing in the menus, more polish on every screen.
Each with its own switch (UI motion already has a slider).

Started 2026-12-16 with your list of 2026-12-15: loading screens for start-up and every match, a calmer Home, the
flicker fixes, and Settings in order (Menus and colours is its own tab). The menu look stays switchable (Block,
Crafted, Smooth, Glass) and Menu motion still turns the motion down or off.

Built 2026-12-16 evening, each its own switch under Menus: Screen changes, Buttons react, Character poses (Home and
Profile). Pictures: docs/aaa/part2/menu-poses-21s.png (21 s of Home: a swing, the victory pose, an emote),
button-flash.png, settings-part2-switches.png. Still to do in part 2: polish of the Play, Profile, Customize and
Result screens.

2026-12-17: you did not like the menus at all, so every screen was rebuilt in one new look, Forged (the merged A+B
mockup in docs/aaa/rework/): coloured headers with icons on every panel, tabs along the top, Home as the place to
pick a mode. The four switchable menu looks are gone (one look). This also did the Play, Profile, Customize and
Result polish. Before and after pictures: docs/aaa/rework/before-*.png and after-*.png.

## Part 3: characters and weapons

Smoother walking, swinging and hit animations, better held items, stronger hit and kill effects. Each with its own
switch, on top of the effect packs.
