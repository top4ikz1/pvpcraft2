# Combat accuracy pass: every value and its source

Spec section 5: "Research the real mechanics, document each value with its source, and test them. Only the weapon
damage and limits in section 6 deliberately differ, for balance. Tell me wherever you cannot match it."

Researched 2026-12-05. Every value below is in `shared/src/config/game.ts`, and that file's comments point back here.
"Test" names the unit test in `shared/test/` that checks it.

## Sources

Fetched on 2026-12-05:

- **[W-Damage]** Minecraft Wiki, Damage: https://minecraft.wiki/w/Damage
- **[W-Shield]** Minecraft Wiki, Shield (current text and history): https://minecraft.wiki/w/Shield
- **[W-Axe]** https://minecraft.wiki/w/Axe
- **[W-Mace]** https://minecraft.wiki/w/Mace
- **[W-Spear]** https://minecraft.wiki/w/Spear
- **[W-Bow]** https://minecraft.wiki/w/Bow
- **[W-Arrow]** https://minecraft.wiki/w/Arrow
- **[W-Wind]** https://minecraft.wiki/w/Wind_Charge
- **[W-Apple]** https://minecraft.wiki/w/Golden_Apple
- **[W-Regen]** https://minecraft.wiki/w/Regeneration
- **[W-Health]** https://minecraft.wiki/w/Instant_Health
- **[W-Splash]** https://minecraft.wiki/w/Splash_Potion
- **[W-Hunger]** https://minecraft.wiki/w/Hunger
- **[W-Attr]** https://minecraft.wiki/w/Attribute
- **[W-KB]** https://minecraft.wiki/w/Knockback_(mechanic)
- **[W-Expl]** https://minecraft.wiki/w/Explosion
- **[W-Crystal]** https://minecraft.wiki/w/End_Crystal
- **[W-Break]** https://minecraft.wiki/w/Breaking
- **[W-Planks]** https://minecraft.wiki/w/Planks
- **[W-Water]** https://minecraft.wiki/w/Water
- **[W-Sprint]** https://minecraft.wiki/w/Sprinting

The game's own 1.9 code, decompiled by the community (Mod Coder Pack names), at
https://github.com/CircuitLord/Minecraft-1.9-MCP. Only numbers and rules were read from it; no code was copied:

- **[C-Player]** `entity/player/EntityPlayer.java`: the attack
- **[C-Living]** `entity/EntityLivingBase.java`: hurt, knockback, shield check, movement
- **[C-Client]** `client/entity/EntityPlayerSP.java`: sprint start and stop, the sprint packet, item-use slowdown
- **[C-MC]** `client/Minecraft.java`: key handling order, right-click repeat, miss delay
- **[C-Bow]** `item/ItemBow.java`: draw power

1.9 is the version that brought timed combat. Where a later version changed a rule, the current wiki text wins and the
row says so.

## Movement

| Value | Java | Source | Game | Test |
|---|---|---|---|---|
| Ticks per second | 20 (10 ticks = 0.5 s) | W-Damage | 20 | all |
| Walk speed attribute | 0.1 | W-Attr | 0.1, so 4.317 m/s | `walks at 4.317 m/s` |
| Sprint | +30%, about 5.612 m/s | W-Sprint | same | `sprints at 5.612 m/s` |
| Sneak | 0.3 of walking | W-Attr (sneaking_speed) | same | `sneaks at 1.295 m/s` |
| Using an item (shield, bow, eating) | input x 0.2, and the sprint double-tap timer resets | C-Client | same | `using an item slows to 0.2` |
| Jump | 0.42 up | W-Attr, C-Living | same | `jumps 1.2522 blocks high` |
| Sprint-jump push | +0.2 along the look | C-Living | same | `sprint jump adds 0.2` |
| Gravity and air drag | -0.08 a tick, then x 0.98 | W-Attr, C-Living | same | `jumps 1.2522 blocks high` |
| Ground friction | block 0.6 x 0.91; speed scaled by 0.1627 / f^3 | C-Living | same; ice 0.98 (Frostforge) | `walks at 4.317 m/s` |
| Air control | 0.02 (0.026 sprinting) | C-Living | same | |
| Step up | 0.6 blocks | W-Attr | same | |
| Double-tap W | second press within 7 ticks, forward at least 0.8 | C-Client | same | `double-tap W starts a sprint` |
| Sprint key | starts a sprint on any tick with forward held | C-Client | same | |
| Sprint stops | forward under 0.8, hitting a wall, using an item | C-Client, W-Sprint | same (no hunger in duels) | |
| Edge sneaking | never walk off a ledge while sneaking | stage 2 | same | `never walks off an edge` |
| Fall damage | floor(fall - 3) HP, the fall being the whole change in height ("based on the change in an entity's Y coordinate"), so a 4-block drop does 1 | W-Damage (current formula) | **fixed in stage 3**: stage 2 rounded up and left out the landing tick | `fall damage rounds down` |
| Water | resets the fall; any depth stops fall damage | W-Water, W-Damage | same | `water stops fall damage` |
| Water movement | drag 0.8, push 0.02, sink 0.02 a tick | C-Living | same | |
| Void | 4 HP every half second below Y -128 | W-Damage | 4 HP every half second, but 24 blocks under the arena so a fall is decided quickly | |

## Swings, crits and knockback

| Value | Java | Source | Game | Test |
|---|---|---|---|---|
| Cooldown | T = 20 / attack speed ticks | W-Damage, C-Player | section 6 table: Sword 12, Axe 20, Spear 16, Mace 22 ticks | `cooldowns follow section 6` |
| Charge damage | x (0.2 + 0.8 x ((t + 0.5) / T)^2), between 0.2 and 1 | W-Damage, C-Player | same | `charge scales damage` |
| Switching item | resets the charge | C-Player | same (hotbar keys and F) | `switching resets the charge` |
| Missed swing | no new swing for 10 ticks | C-MC | same | `a miss waits 10 ticks` |
| Attacking while using an item | clicks are thrown away | C-MC | same | `no attacks while blocking` |
| Critical hit | x1.5 when falling, charge over 0.9 (84.8% damage), not sprinting, not in water or on a ladder | W-Damage, C-Player | same | `crit needs a fall and charge` |
| Knockback from a hit | 0.4: velocity halved, pushed away, up to 0.4 upward when on the ground | C-Living | same | `knockback matches Java` |
| Sprint hit | +0.5 knockback along the look; the attacker slows to 0.6 and stops sprinting | C-Player, W-Sprint | same | `sprint hit adds knockback` |
| Sprint reset (W-tap, S-tap) | the server only hears "sprinting again" when the sprint stops and starts on your computer; holding the sprint key alone does not reset it | C-Client (packet on change), C-MC (keys before movement), C-Player | **fixed in stage 3**: the game keeps "sprint as the server knows it", so holding the key no longer resets the sprint for free | `holding sprint does not reset`, `w-tap resets` |
| Jump reset | a sprint-jump on the tick of the hit adds 0.2 toward the attacker | C-Living | same, on the same tick | `jump reset cuts knockback` |
| Hit immunity | 20 ticks; for the first 10, only damage above the last hit counts, as the difference | W-Damage, C-Living | same | `immunity takes the difference` |
| Hurt flash and tilt | 10 ticks | C-Living | same | |
| Sweep | sword only; charged, on the ground, not crit, not sprint hit, nearly standing still; 1 HP to others within 1 block of the target, knockback 0.4 | C-Player | same; in a duel there are no others, so it only shows the sweep effect | `sweep only when standing` |
| Knockback resistance | knockback x (1 - resistance); netherite 10% a piece | W-KB | NethOP Lite and SMP Simple: 40% (your answer) | `netherite takes less knockback` |
| Armor | Java uses armor points and toughness | | section 8 flat cuts: iron 20%, medium 16% with 5% faster movement, netherite 24% (your answer) | `armor cuts damage` |
| Largest hit | none | | 14 HP (conflict C4) | `no hit over 14` |

## Weapons and items

The damage, cooldown and reach columns are the spec's (section 6), which deliberately differ from Java.

| Item | Java | Source | Game | Test |
|---|---|---|---|---|
| Sword | diamond 7, 1.6 a second, sweeps | W-Damage | 7, 0.6 s, reach 3, sweep | |
| Axe | diamond 9, 1.0 s; a hit on a raised shield always disables it for 5 s, whatever the charge, even with a crit or sprint hit | W-Axe | 9, 1.0 s, reach 3; disables for **3 s** (section 6) | `axe disables a shield` |
| Shield, raise time | 5 ticks before it blocks | W-Shield | same | `shield needs 5 ticks` |
| Shield, over a network | the server alone decides, so a hit can land on a shield that looks up to one player | W-Shield | a hit from the front is blocked when the shield is up on the holder's own screen as it lands, or was up on the attacker's screen as they swung (owner 2026-12-22: hits went "THRU the shield"); an axe's knock-down still counts at once | `a shield that is up on screen stops the hit` (netcode.test.ts), `a raised shield stops every sword hit from the front` (online.test.ts) |
| Shield, how it looks | the arm is up at once, 5 ticks before it blocks | W-Shield | the arm rises over the 5 ticks and is fully up, with its sound, when it starts to block | `tests/screens/shield.mjs` |
| Shield, on the other player's screen | shown when the news arrives, then 5 ticks | W-Shield | drawn from the newest snapshot, and as far up as its holder already sees it, so it is up on both screens at the same time (owner 2026-12-22: "a couple tenths of a second [later]"; it was 116, 175 and 235 ms late at 20, 80 and 140 ms ping) | `and is up on both screens at the same time` (netcode.test.ts), `tests/screens/shield.mjs` |
| Shield, angle | the front half, by the facing; looking up or down does not matter | W-Shield, C-Living | same | `shield blocks only the front` |
| Shield, blocks | melee, arrows, explosions; not falls | W-Shield | same | |
| Shield, knockback | no knockback to the blocker; none to the attacker since 1.14 | W-Shield | same | `blocked hit has no knockback` |
| Shield, durability | 336 | W-Shield | not counted: a duel round never comes close | |
| Mace | 6, 1.67 s; smash after falling 1.5 blocks or more, at any charge: +4 a block for 3 blocks, +2 a block for the next 5, +1 after; the crit 1.5x covers both parts | W-Mace | 5, 1.1 s, reach 3; same smash; **the whole hit is capped at 12** (section 6) | `smash bonus and cap` |
| Mace, after a smash | the fall is forgiven, the drop stops, others within 2.5 blocks are pushed | W-Mace, W-Damage | same | `smash forgives the fall` |
| Mace, missed smash | Java: no rule, you just land and take the fall | W-Mace | **section 6: "A missed smash must leave the attacker punishable."** A missed smash keeps the fall damage and leaves you off balance for 1 s: no attacks or items, and movement at 40% | `missed smash is punishable` |
| Spear | diamond jab 4, 1.05 s, reach 2 to 4.5; only at full charge; no crits or sprint hits | W-Spear | 6, 0.8 s, reach 3.75; full charge only; no crits or sprint hits; **sprint bonus 1.15x** and **weaker up close**: half damage under 2 blocks (section 6; the 2 blocks is Java's minimum spear reach) | `spear rules` |
| Spear charge attack | hold to charge, damage from speed | W-Spear | not built: right mouse with the spear throws the off-hand wind charge (your stage 1 answer) | |
| Bow | power = (u^2 + 2u) / 3 with u = draw seconds, at most 1; no arrow under 0.1; speed 3 x power; spread +-0.0172 x 1 a tick; full draw is a crit arrow | C-Bow, W-Arrow | same physics; damage **3 to 8 by draw** (section 6) instead of speed-based with a random crit bonus | `bow power curve` |
| Arrow | gravity 0.05, drag 0.99; anyone can pick up a player's arrow from the ground; it stays a minute | W-Bow, W-Arrow | same; arrows come back at round end anyway | `arrow flies like Java` |
| Arrow hit | knockback 0.4 away from the shooter | C-Living | same | |
| Wind charge | 0.5 s cooldown; 1 HP on a direct hit; burst reaches 2.4 blocks (power 1.2) with 1.22x knockback; your own burst can launch you about 6 blocks; fall damage then counts only below where the burst hit | W-Wind, W-Expl | same | `wind charge launch` |
| Wind charge speed | not in the fetched pages | | 1.5 blocks a tick (the throw speed as remembered from the game; **not confirmed**) | |
| Golden apple | eat 32 ticks (1.6 s), even at full hunger; Regeneration II for 5 s (1 HP every 25 ticks = 4 HP) and Absorption I for 2 minutes (4 extra HP) | W-Apple, W-Regen | same | `golden apple heals 4 and gives 4` |
| Healing potion | Instant Health I heals 4; a splash reaches 4 blocks, full at the centre, falling to 0 at 4 blocks | W-Health, W-Splash | **6 HP** (section 8), thrown at your feet with one key (C6), 3 s cooldown; the splash also reaches anyone within 4 blocks, by the same falloff | `potion heals by distance` |
| Natural regeneration | 1 HP every 80 ticks (4 s) when not saturated | W-Hunger | SMP Simple only ("slow Minecraft-like regeneration") | `smp regenerates slowly` |
| Blocks | placed within 4.5 blocks of the eye; right mouse repeats every 4 ticks | W-Attr, C-MC | oak planks; same | `blocks place and break` |
| Breaking | ticks = ceil(1 / (speed / hardness / 30)); planks hardness 2; diamond axe speed 8, netherite 9; 6 ticks between blocks | W-Break, W-Planks, W-Axe | same: axe 8 ticks, sword or hand 60 ticks; only placed blocks break | `only placed blocks break` |
| Water bucket | places a source; water spreads 1 block every 5 ticks, up to 7 on flat ground; the bucket picks a source back up | W-Water | same; only placed water can be picked up; all placed water goes at round end | `water spreads 7` |
| End crystal (Crystal Lite) | explosion power 6; damage = (i^2 + i) / 2 x 7 x 2P + 1 with i = (1 - d / 2P) x exposure; push = (1 - d / 2P) x exposure, toward the eyes; distance to the feet | W-Crystal, W-Expl | same blast; **one button places it, it goes off by itself after a 1.5 s warning, 10 s cooldown, it hurts the placer too** (your answers); capped at 14 like every hit; breaks no blocks | `crystal blast` |

## Where the game cannot match Java

- **Sprinting is judged on the server, so it is honest.** In Java your own computer moves you and the server only
  hears about sprints; the game does the same thing in the open, so the W-tap and S-tap matter exactly as in Java.
- **Shield knockback from explosions.** The wiki says a raised shield "significantly" reduces explosion knockback but
  gives no number. The game blocks the damage and keeps the full push.
- **Wind charge flight speed** is not in any fetched page (1.5 blocks a tick, from memory of the game). Wind charges
  also vanish after 5 s of flight; the fetched pages do not say how long they last.
- **Water** spreads in all four directions. Java first looks up to 4 blocks for the nearest drop and flows only that
  way; the game skips that search. Currents do not push players.
- **Lava (Frostforge)**: 4 HP every half second while in it, like the void; Java also sets you on fire for 15 s
  afterwards. The game leaves the fire out, so one touch is not a slow death (section 9: "no random punishment").
- **Spear charge attack** and **shield durability** are left out (see the table).
- **Weapon numbers and armor** follow sections 6 and 8 on purpose.
- **Tick timing online**: the server judges every hit at the tick the attacker saw (up to 200 ms back), as in stage 2.
