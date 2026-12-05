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

- RPG Audio: https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip (Kenney, CC0)
- Interface Sounds: https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip (Kenney, CC0)

## Fonts

Both are under the SIL Open Font License 1.1, which allows use and bundling in games. The woff2 files are in
`client/public/assets/fonts/`.

- Chakra Petch, by Cadson Demak (headings, numbers, buttons, the logo).
- Inter, by Rasmus Andersson (body text).

## Code libraries

- three.js 0.187 (3D drawing), MIT License.
- Development only, not shipped to players: Vite, TypeScript, Vitest, Wrangler, Playwright.
