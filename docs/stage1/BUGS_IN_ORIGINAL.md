# Bugs and problems in the first PvPCraft

Studied on 2026-12-04 from its source (`claude\pvpcraft`, the same build as `Downloads\pvpcraft.html`: it contains
OMC MK1, the Railgun, Twin Daggers, the Maul and the mace cap of 28). I ran it locally and visited its menus
automatically at 1366x768 and at 1280x720 with 150% zoom (an 853x480 page). Screenshots are in `original/`.

Each item says how it was found. PvPCraft 2 is new code, so these are things to avoid, not things to patch.

## Seen when running it

| # | Problem | How found | Avoided in PvPCraft 2 by |
|---|---|---|---|
| O1 | At 1280x720 with 150% zoom the title screen clips: the logo is cut off at the top and cannot be scrolled to, the version footer sits on top of the King of the Hill button, and the Settings/Profile/... row is below the screen. Cause: a vertically centred column inside a scrolling box, so whatever overflows above is unreachable. | Screenshot `original/05-title-clipped-1280x720-150pct.jpg`, button positions measured | Top-aligned scroll areas, footers outside the button column, and an automated check at both sizes and 150% that fails if anything is off-screen and unreachable. |
| O2 | Esc does nothing on the "Can't reach the server" screen and on the "Thanks for playing" screen (both have a Back button). | Automated visit: Escape pressed, the screen stayed | One screen stack where Esc always means Back. |
| O3 | Quit leads to a dead-end "Thanks for playing" page, because a web page cannot close its own tab. A button that cannot do what it says. | Clicked it | No Quit button. Log out lives in Settings > Account. |
| O4 | The Leaderboard shows "Can't reach the server" with no Retry. | Automated visit with the server off | Every network action has a timeout, an error message and Retry. |
| O5 | At 150% zoom the first-person shield crowds the off-hand slot of the hotbar. | Screenshot in Training Grounds | The view model is placed from the HUD's real size, and the HUD screenshot check covers 150%. |
| O6 | After pressing Enter on "Press Enter to skip the tutorial", the pause menu still offered "Skip tutorial". Seen once; not confirmed (the key press may not have reached the game). | Pause menu screenshot `original/03-pause.jpg` | The tutorial state lives in the screen manager; the automated visit covers it. |

## Design problems the spec fixes

| # | Problem in the original | Spec rule |
|---|---|---|
| D1 | A mace smash deals up to 28 HP, more than a full health bar. | Section 6: no hit below 6 HP from full; mace total capped at 12. |
| D2 | Sprint defaults to Ctrl; Ctrl+W closes the tab. | Sections 4 and 10 (conflict C1 in DESIGN.md). |
| D3 | Hotbar 1 to 9 plus the scroll wheel; combos need fast swaps. | Section 4 and 7: 6 slots, no scroll wheel requirement. |
| D4 | Fantasy weapons and gear: Twin Daggers, Double Axe, Maul, Scythe, Railgun, OMC MK1 orbital strikes, Glider Wings, Ember and Feather armor, enchantments. | Section 6: removed. |
| D5 | "Own gear" bought with coins changed combat in the Progression queue and some lobbies. | Section 2: nothing bought or grinded changes combat. |
| D6 | Sneak edge-guard only worked in Training Grounds. | Section 5: edge sneaking everywhere. |
| D7 | Shields block 90% of frontal damage and halve knockback; sprint hits use a x1.5 knockback. Not Java values. | Section 5: Java values only. |
| D8 | Ratings are plain Elo (K = 32) with no placement matches; ranks Bronze to Diamond. | Section 36: hidden rating, 5 placement matches, tiers LT5 to HT1. |
| D9 | Cosmetics are only shown on your own screen (stored in the browser). | Section 22: cosmetics synced to the account, seen by everyone, with an option to hide others' custom skins. |
| D10 | Players are anonymous ids with a display name; no password, no recovery. | Section 29: real accounts with passwords and recovery codes. |
| D11 | A 20-second countdown in the Village hub before every online match. | Section 20: next fight in under 5 seconds, no walkable lobby. |
| D12 | Inputs go out 20 times a second, one message per tick. | Section 41: batch inputs (2 ticks per message) to stretch the free plan. |
| D13 | Other players cannot tell the Railgun from the OMC (known gap in its decision log). | Gone with D4. |
| D14 | The README explains how to get around school filters (free domains, one-file builds). | Section 4: no filter workarounds (conflict C10). |

## What PvPCraft 2 takes from it

Nothing. This list is only the stage 1 bug study the spec asks for. PvPCraft 2 is a new game: its references are
Minecraft Java Edition (mechanics and look) and MCTiers (tiers), and no code, art, sound or map comes from the first
PvPCraft.
