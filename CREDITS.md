# Credits

PvPCraft 2 is an unofficial fan project, not made by or linked to Mojang or Microsoft. Nothing in it is copied from
Minecraft: no textures, models, sounds, fonts or logos. The same list is in the game on the Rules and privacy page.

## Art

Every texture, character skin, item, menu icon, tier crest, the game icon and the logo is drawn for this game in code
(`tools/`, `client/src/core/logo.ts`). They are original, in Minecraft's style.

## Sounds

Human-recorded sounds by Kenney (www.kenney.nl), public domain (CC0 1.0). Downloaded from Kenney's uploads on
OpenGameArt. Only the sounds the game uses were copied, under clear names:

| Game sound (`client/public/assets/sounds/`) | Kenney pack | Original file |
|---|---|---|
| hit | RPG Audio | chop.ogg |
| hit-strong | RPG Audio | knifeSlice.ogg |
| crit | RPG Audio | metalClick.ogg |
| swing1, swing2 | RPG Audio | cloth1.ogg, cloth3.ogg |
| death | RPG Audio | dropLeather.ogg |
| hurt | RPG Audio | handleSmallLeather.ogg |
| step0 to step5 | RPG Audio | footstep00.ogg to footstep05.ogg |
| ui-hover, ui-click, ui-back | Interface Sounds | click_002.ogg, select_002.ogg, back_002.ogg |
| ui-toggle, ui-open, ui-close | Interface Sounds | toggle_002.ogg, open_002.ogg, close_002.ogg |
| ui-error | Interface Sounds | error_004.ogg |
| match-found | Interface Sounds | confirmation_002.ogg |
| count, fight | Interface Sounds | tick_002.ogg, bong_001.ogg |
| round-win, round-lose | Interface Sounds | maximize_006.ogg, minimize_006.ogg |
| victory, defeat | Interface Sounds | confirmation_004.ogg, error_008.ogg |
| shield-up | RPG Audio | beltHandle1.ogg |
| block, shield-break | RPG Audio | doorClose_2.ogg, doorClose_4.ogg |
| bow-draw, bow-shoot, throw | RPG Audio | creak1.ogg, drawKnife2.ogg, drawKnife3.ogg |
| arrow-land, place, break | RPG Audio | bookPlace2.ogg, bookPlace1.ogg, doorClose_1.ogg |
| stagger | RPG Audio | cloth4.ogg |
| eat, heal | Interface Sounds | scratch_001.ogg, maximize_002.ogg |
| potion, bucket | Interface Sounds | glass_004.ogg, drop_002.ogg |
| crystal-place | Interface Sounds | glass_001.ogg |
| wind-burst, explosion, smash | Sci-fi Sounds | lowFrequency_explosion_001.ogg, explosionCrunch_002.ogg, impactMetal_003.ogg |
| hit-punch, hit-punch-strong (hit sound set Punch) | Impact Sounds | impactPunch_medium_000.ogg, impactPunch_heavy_000.ogg |
| hit-plate, hit-plate-strong (Plate) | Impact Sounds | impactPlate_light_000.ogg, impactPlate_medium_000.ogg |
| hit-wood, hit-wood-strong (Wood) | Impact Sounds | impactWood_medium_000.ogg, impactWood_heavy_000.ogg |
| hit-glass, hit-glass-strong (Glass) | Impact Sounds | impactGlass_light_000.ogg, impactGlass_medium_000.ogg |
| hit-soft, hit-soft-strong (Soft) | Impact Sounds | impactSoft_medium_000.ogg, impactSoft_heavy_000.ogg |
| hit-bell, hit-bell-strong (Bell) | Interface Sounds | switch_002.ogg, switch_001.ogg |
| hit-stomp, hit-stomp-strong (Stomp) | RPG Audio | footstep06.ogg, footstep08.ogg |
| hit-tin, hit-tin-strong (Tin) | RPG Audio | metalPot3.ogg, metalPot2.ogg |
| hit-click, hit-click-strong (Click) | Interface Sounds | select_007.ogg, toggle_004.ogg |
| hit-slice, hit-slice-strong (Slice) | Interface Sounds, RPG Audio | scratch_002.ogg, knifeSlice2.ogg |
| hit-arcade, hit-arcade-strong (Arcade) | Sci-fi Sounds | laserRetro_000.ogg, laserRetro_003.ogg |
| hit-pop, hit-pop-strong (Pop) | Interface Sounds | drop_003.ogg, drop_001.ogg |
| ui-soft-hover, ui-soft-back (menu sound set Soft) | Interface Sounds | click_005.ogg, back_004.ogg |
| ui-crisp-hover (Crisp) | Interface Sounds | tick_001.ogg |
| ui-glass-click, ui-glass-back, ui-glass-toggle (Glass) | Interface Sounds | glass_002.ogg, glass_006.ogg, glass_005.ogg |
| ui-pluck-click, ui-pluck-back, ui-pluck-toggle (Pluck) | Interface Sounds | pluck_001.ogg, pluck_002.ogg, select_001.ogg |

- RPG Audio: https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip (Kenney, CC0)
- Interface Sounds: https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip (Kenney, CC0)
- Sci-fi Sounds: https://opengameart.org/sites/default/files/sci-fi_sounds.zip (Kenney, CC0)
- Impact Sounds 1.0: https://kenney.nl/assets/impact-sounds (Kenney, CC0; its License.txt says Creative Commons Zero)

## Fonts

Both are under the SIL Open Font License 1.1, which allows use and bundling in games. The woff2 files are in
`client/public/assets/fonts/`.

- Chakra Petch, by Cadson Demak (headings, numbers, buttons, the logo).
- Inter, by Rasmus Andersson (body text).
- Kenney Mini Square, from Kenney Fonts by Kenney (www.kenney.nl), public domain (CC0 1.0; its License.txt says
  Creative Commons Zero): titles, the side menu and buttons in the Block and Crafted menu looks.
  https://kenney.nl/assets/kenney-fonts, file `client/public/assets/fonts/kenney-mini-square.ttf`.

## Code libraries

- three.js 0.187 (3D drawing), MIT License.
- Development only, not shipped to players: Vite, TypeScript, Vitest, Wrangler, Playwright.
