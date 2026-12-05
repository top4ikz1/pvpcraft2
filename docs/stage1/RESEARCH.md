# Research: how Minecraft holds things, and how MCTiers ranks players

Done 2026-12-04 because the owner asked to "research EVERYTHING about minecraft and make it exactly like that, same
thing with mctiers". Only facts and numbers are used: angles, offsets, point values, rules. No Mojang files, textures
or models are copied, and nothing from the MCTiers site (logo, art, layout code) is copied either.

## 1. Minecraft: how a held item is placed (third person)

Minecraft puts a held item in three steps. This is what `tools/art/models.py` now does (`held_matrix`).

1. Start at the hand: the arm's pivot, turned by the arm's angles.
2. Turn 90° down and 180° around, then shift 1 px out, 2 px down the arm and 10 px toward the fist.
3. Apply the item model's own "display" transform for that hand: a rotation, a shift (in pixels) and a scale.

Display transforms from the game's item models (Java 1.21.11; checked on mcasset.cloud):

| Item kind | Third-person rotation | Shift (px) | Scale | First-person rotation | Shift (px) | Scale |
|---|---|---|---|---|---|---|
| Swords, axes (`handheld`) | 0, -90, 55 | 0, 4, 0.5 | 0.85 | 0, -90, 25 | 1.13, 3.2, 1.13 | 0.68 |
| Mace (`handheld_mace`) | 0, -90, 55 | 0, 4, 1 | 1.0 | 0, -90, 25 | 0, 3, 0.8 | 0.9 |
| Spear (`spear_in_hand`) | 5, 270, -40 | 0, 2, 2 | 1.7 (depth 0.85) | -20, 90, -35 | 3.13, 2, 0.13 | 1.36 |
| Bow | -80, 260, -40 | -1, -2, 2.5 | 0.9 | 0, -90, 25 | 1.13, 3.2, 1.13 | 0.68 |
| Food, potions (`generated`) | 0, 0, 0 | 0, 3, 1 | 0.55 | (handheld values) | | |
| Shield, right hand | 0, 90, 0 | 10, 6, -4 | 1 | 0, 180, 5 | -10, 2, -10 | 1.25 |
| Shield, left hand | 0, 90, 0 | 10, 6, 12 | 1 | 0, 180, 5 | 10, 0, -10 | 1.25 |

Details:
- For the left hand Minecraft mirrors the y and z turns and the x shift.
- Minecraft draws a separate, thin in-hand picture for spears and scales it 1.7x. We hold the inventory picture
  itself, and the owner asked for it smaller (2026-12-04), so our spear uses 1.0x (depth 0.5) at Minecraft's angle and
  position.
- The shield is a 3D model in Minecraft: a 12 x 22 x 1 px plate with a 2 x 6 x 6 px handle behind it. We build it the
  same way.
- In first person Minecraft shows only the item when the hand holds something. The bare arm shows only when the hand
  is empty. The item starts at (0.56, -0.52, -0.72) blocks from the camera for the right hand (mirrored for the left)
  before its first-person display transform.

## 2. Minecraft: arm and body poses (player model)

These come from the player model's animation code (`HumanoidModel.setupAnim`) and are now in `mc_pose()`. Angles are in
radians, and a negative x angle swings the limb forward.

| Pose | When | Arm angles |
|---|---|---|
| Empty | Nothing in that hand | The walk swing only |
| Item | Holding anything | x = walk swing x 0.5 - π/10 (18° forward), y = 0 |
| Block | Raising a shield (right-click) | x = swing x 0.5 - 0.942 (54°) + head pitch (clamped), y = ∓30° inward + head yaw (clamped) |
| Bow | Drawing a bow | right arm x = -90° + head pitch, y = -0.1 + head yaw; left arm x = -90° + head pitch, y = 0.5 + head yaw |
| Spear | Holding or charging a spear | Its own pose in 1.21.11. Charging, the spear is held out steady, then tilts up toward vertical; we use the Item pose for a held spear until stage 3 |

- **Walk:** arms swing `cos(limbSwing x 0.6662 [+π]) x amount`. Legs swing `cos(limbSwing x 0.6662 [+π]) x 1.4 x amount`.
- **Attack swing** (progress 0 to 1):
  - The body turns `sin(√p x 2π) x 0.2`, and the shoulders move with it.
  - The arm lifts by `sin((1-(1-p)^4) x π) x 1.2 + sin(p x π) x (0.7 - head pitch) x 0.75`.
  - The arm also rolls by `-0.4 x sin(p x π)`.
- **Crouch:** the body leans 0.5 rad, the arms go 0.4 rad further forward, the legs move 4 px back, and the head,
  body and arms drop 3 to 4 px.
- **Idle breathing:** each arm sways `0.05 x cos(age x 0.09) + 0.05` out and `0.05 x sin(age x 0.067)` forward.
- **Slim (3 px) arms** sit 0.5 px lower than classic arms. The held item moves 0.5 px toward the body so it stays in
  the narrower fist.

## 3. What this changes in our renders

- Every character now holds its items with these numbers, so a sword, a mace, a spear, a bow and a shield each sit in
  the hand differently.
- Each character in the kit screen has its own moment from the game: idle hold, mid-swing, shield raised, walking,
  sprinting, crouch-blocking, bow drawn.
- The first-person view shows the held item only, as Minecraft does, placed with the first-person numbers above.
- You then found everything too big and thick (2026-12-04), so:
  - first-person items are scaled to 0.62 and nudged so the whole sword is on screen
  - every held item is 0.6 of a pixel thick instead of 1
  - the opponent in the HUD picture stands about 3.5 blocks away instead of 2.9

## 4. MCTiers: how the ranking works (mctiers.gg, checked 2026-12-04)

- **Modes:** eight tested modes on the overall list: Vanilla (Crystal), UHC, Pot, NethOP, SMP, Sword, Axe, Mace. There
  is also an "LTMs" tab for limited-time modes.
- **Tiers:** Tier 1 (best) to Tier 5, each split into High (HT) and Low (LT): HT1, LT1, HT2 … LT5.
- **Points per tier:** HT1 60, LT1 45, HT2 30, LT2 20, HT3 10, LT3 6, HT4 4, LT4 3, HT5 2, LT5 1.
- **Overall score:** the sum over all modes. Each mode counts the player's peak tier if it is higher than the current
  one, and retired tiers still count. Players with equal totals share a place.
- **Titles by total points:**

  | Title | Points |
  |---|---|
  | Rookie | under 10 |
  | Combat Novice | 10+ |
  | Combat Cadet | 20+ |
  | Combat Specialist | 50+ |
  | Combat Ace | 100+ |
  | Combat Master | 250+ |
  | Combat Grandmaster | 400+ |
- **Regions:** shown as a coloured badge on every row (NA red, EU green; others such as AS and ME exist).
- **Overall list layout:**
  - Rank plates: 1st is gold, 2nd silver, 3rd bronze, and the rest grey. Each plate is slanted and carries a big
    italic number.
  - Each row shows the player's skin render, name, a title line with the title badge and "(N points)", the region
    badge, and a row of round mode icons with a tier label under each.
- **Tier label colours:** HT1 and LT1 gold, HT2 and LT2 silver-grey, HT3 and LT3 bronze, HT4 to LT5 dark.
- **Per-mode page:** five columns, Tier 1 to Tier 5 (gold, silver and bronze trophies on the first three). Each player
  is a row with a skin head and a coloured edge for region, plus up arrows (a double arrow means High).
- **Profile pop-up:** skin bust in a ring, name, title pill, region name, "Position: 1. Overall (N points)" on a gold
  plate, then a row of every tier held.
- **Search:** a player search box at the top of every page, opened with the "/" key.

### How we use it (see DESIGN.md section 6)

Spec section 36 already asks for:
- tiers LT5 to HT1 per kit, from a hidden rating with 5 placement matches
- a per-kit leaderboard and an overall one

It does not say how the overall list is scored. MCTiers' points and titles fill that gap exactly:
- Each kit's best tier (peak) gives the points above.
- The total gives the rank title (Rookie to Combat Grandmaster).
- Our kits stand in for MCTiers' modes: Sword, Axe & Shield, UHC Lite, Pot Lite, Mace & Spear, SMP Simple.
- Region is an optional profile field (spec: about 5 players, so it is cosmetic).
- The rankings screen copies the structure (rank plates, tier badges per kit, title line, region badge, per-kit tier
  columns, profile pop-up), drawn in our own design system with our own art.

## Sources

- Minecraft Wiki, Tutorial: Models (display transform format): https://minecraft.wiki/w/Tutorial:Models
- Minecraft Wiki, Spear (stats, charge stages): https://minecraft.wiki/w/Spear
- Item models, 1.21.11: https://mcasset.cloud/1.21.11/assets/minecraft/models/item/handheld.json,
  .../handheld_mace.json (1.20.6), .../spear_in_hand.json, .../shield.json, .../bow.json
- Minecraft 1.21.11 Pre-Release 3 notes (spear tilts up while charging):
  https://www.minecraft.net/en-us/article/minecraft-1-21-11-pre-release-3
- Arm pose code, as quoted in MCP 1.9 `ModelBiped.java` (Item and Block pose constants):
  https://github.com/CircuitLord/Minecraft-1.9-MCP/blob/master/temp/src/minecraft/net/minecraft/client/model/ModelBiped.java
- Shield blocking pose (`poseBlockingArm`), described in https://github.com/horizon-rust/horizon/pull/2807
- Bow, attack swing, crouch and breathing numbers: from the decompiled `HumanoidModel` as remembered. They are not
  confirmed by a fetched source; the renders match the game's look. Re-check them against the decompiled source in
  stage 3.
- MCTiers points and titles: https://mctiers.gg/guides/mctiers-points-and-titles
- MCTiers overall list, Sword page and profile pop-up (looked at in a browser): https://mctiers.gg/rankings/overall,
  https://mctiers.gg/rankings/sword
