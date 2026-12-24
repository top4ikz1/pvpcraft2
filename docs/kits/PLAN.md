# New kits, and the old ones made more fun

Your words, 2026-12-23: "i want u to make more kits and actually fun kits like in pvpclub or rework the old ones which ever
one u think is the best idk u pick think like me". So I picked. PvP Club's list was looked up on server lists (its own page
names no items): Vanilla (crystals), UHC, Pot, Axe, Sword, Netherite, Mace, SMP, and extras such as Speed, Bow, Cart and
Diamond SMP. Names and ideas only; items, numbers, code and art are ours.

Fourteen kits in two rows of seven. The rules of the prompt stay (nine slots since the evening of 2026-12-23, docs/custom/PLAN.md): the same for both, all numbers in
the config, and no single hit takes a player with full health below 6 HP.

## Reworked
| Kit | Before | Now |
|---|---|---|
| Mace | 5 wind charges, then the fun was over | 6 wind charges and **one comes back every 5 s**, 2 ender pearls |
| Pot | 5 potions | 7 potions and Speed (15% faster) |
| SMP | 2 apples, 3 wind charges | 3 apples, 3 wind charges, 2 ender pearls |
| Netherite (was NethOP Lite) | no totem | a **totem** in the off-hand saves you once |
| Crystal (was Crystal Lite) | sword and 8 crystals | crystals that come back, 3 pearls, 3 apples, a totem, netherite armor |

Sword, Axe and UHC stay as they are.

## New
| Kit | What it is |
|---|---|
| Speed | A sword, 40% faster, higher jumps |
| Sumo | A knockback stick. Nothing hurts: whoever falls off loses. Two small arenas of its own |
| Bow | Bow with arrows that come back, a small sword, wind charges to get away |
| Trident | Throw it and it flies back to you; a second trident throws **you**, and rams whoever is in the way |
| Fireball | Fireballs that blow people (and you) away, wool to build with, TNT |
| Cart | Set a TNT cart, shoot it with the bow. A hit with the hand takes it away without a blast |

## Build
- [x] Items, kits, refills, totem, trident, riptide, fireball, cart, sumo in the simulation, with tests
- [x] Protocol 13
- [x] Pictures of the new items, how they are held, thrown and seen
- [x] Two sumo arenas: Thunder Drum and Pizza Night
- [x] Bots play all of them
- [x] Every screen that lists kits: Home, votes, lobbies, Capture the Flag, lessons, badges, profile
- [x] Balance report: length of a duel for every kit, bot against bot (below)
- [x] Live, with the changelog

## Balance, bot against bot (2026-12-23, late: with real armor)

Seven to nine duels each on different arenas, both with the same kit and level. How long a round lasts (the middle one, and the
longest), and what did the damage in a round between two Expert bots. The prompt aims for 15 to 30 seconds in an even duel. The kits
with netherite, potions and a totem take longer, as in Minecraft; their healing was cut for this. People have not played these
numbers yet.

| Kit | Normal bots | Expert bots | Damage in a round (Expert) |
|---|---|---|---|
| Sword | 19 s (31 s) | 19 s (27 s) | Diamond Sword 37.1 |
| Axe and Shield | 19 s (28 s) | 22 s (29 s) | Diamond Sword 32.0, Bow 3.9, Diamond Axe 0.6 |
| Mace | 14 s (31 s) | 13 s (20 s) | Mace 22.0, Diamond Spear 17.8 |
| UHC | 20 s (54 s) | 25 s (57 s) | Diamond Sword 51.2, Bow 8.7, Diamond Axe 0.8 |
| Pot | 39 s (76 s) | 31 s (42 s) | Diamond Sword 108.6 |
| SMP | 24 s (53 s) | 41 s (89 s) | Netherite Sword 81.8, Netherite Axe 2.1, Wind Charge 0.6 |
| Netherite | 37 s (52 s) | 33 s (50 s) | Netherite Sword 145.1 |
| Crystal | 39 s (55 s) | 46 s (74 s) | Netherite Sword 79.4, Crystal 17.2 |
| Speed | 14 s (22 s) | 15 s (22 s) | Diamond Sword 44.8 |
| Sumo | 32 s (51 s) | 25 s (39 s) | nothing hurts |
| Bow | 16 s (35 s) | 13 s (34 s) | Bow 37.7, Stone Sword 0.8, Wind Charge 0.2 |
| Trident | 19 s (28 s) | 21 s (29 s) | Trident 49.2, Riptide Trident 3.8 |
| Fireball | 11 s (16 s) | 10 s (12 s) | Fireball 26.3, Diamond Sword 10.4, TNT 1.0 |
| Cart | 12 s (28 s) | 17 s (38 s) | Diamond Sword 16.0, Bow 10.1, TNT Cart 9.4 |
