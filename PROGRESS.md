# Progress

| Stage | What | State |
|---|---|---|
| 1 | Study the original; short design, bug list, screen mockups | Done 2026-12-04, waiting for your approval |
| 2 | First playable: accounts, main menu and design system, online Sword duels with rounds, training bot, hit effects and sound, Chromebook performance | Not started |
| 3 | Combat accuracy pass, all kits, balance report | Not started |
| 4 | Full customization, effect packs, UI animation | Not started |
| 5 | Friends, chat, parties, custom lobbies, spectating, owner panel and mod menu | Not started |
| 6 | Team Fight and Last One Standing | Not started |
| 7 | Capture the Flag, then BedWars Lite | Not started |
| 8 | Tiers, leaderboards, quests, achievements, seasons | Not started |
| 9 | Replays, tournaments, clans | Not started |
| 10 | Polish, load test, final bug pass | Not started |

## Stage 1 deliverables

- `docs/stage1/DESIGN.md`: the short design, your answers, 15 conflicts in the spec with a decision each, the
  architecture and the free-plan budget.
- `docs/stage1/BUGS_IN_ORIGINAL.md`: problems found in the first PvPCraft.
- `docs/stage1/RESEARCH.md`: how Minecraft holds items and poses players, and how MCTiers ranks players, with
  sources.
- `docs/stage1/mockups/`: design system with the detail layer (pixel icons, tier crests, slots, tooltip, XP bar), game icon options A to G, main menu, play screen, HUD, kit preview, result screen,
  profile, rankings (built like MCTiers); screenshots at 1366x768, 1280x720 and 1280x720 with 150% zoom in `docs/stage1/mockups/shots/`.
- Art in Minecraft's style, all made in code (`tools/art/`, driven by `tools/make_mock_art.py`): item icons, 16x16
  block textures, 3D characters with slim arms holding their kit with Minecraft's hold numbers, each in a different
  pose, heads, 3D renders of a landscape, the duel arena,
  three maps and a first-person duel, and the style sheet (3D blocks and items, a character turnaround, three effects).
- `docs/SPEC_ADDITIONS.md`: your 2026-12-04 additions (Crystal Lite, simple versions of hard modes, mod menu tools), where they fit in the build order, and the proposed mod menu tools.
- Design canvas with every screen and the test checklist: https://claude.ai/artifact/U9VsABLm6TJLaEJ9w7EDCn
