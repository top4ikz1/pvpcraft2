# Stage 8 plan: tiers, leaderboards, quests, achievements, seasons

Spec section 46, stage 8. You said "Yes, go on" on 2026-12-24. Sections 19, 20, 26, 28, 30, 34, 36 to 38, 40 and 42 say what
belongs here; the look comes from the mockups you approved in stage 1 (Rankings, Result, Profile). A box is ticked only after
it was run and checked. Every number is in `shared/src/progress/` (section 6: all numbers in the config).

## Tiers (sections 36, 37)

- [x] A tier per ranked kit: LT5, HT5, LT4, HT4, LT3, HT3, LT2, HT2, LT1, HT1, from a hidden rating. Six kits: Sword, Axe,
      Mace, UHC, Pot, SMP. Team Fight has a tier of its own (it is ranked too), which is not part of the points.
- [x] 5 placement matches per kit before a tier shows. Progress to the next tier always shows.
- [x] After a promotion you can not drop for 3 matches.
- [x] Ranked duels: only people, only normal rules, only the six kits. Team Fight counts when every place is a person.
- [x] Bots, custom rules and the owner's tools never change a tier.
- [ ] Leaving a ranked match, or not coming back within 30 s, is a loss. A server crash counts for nobody.
- [x] Every new highest tier unlocks a badge and one cosmetic, and pays coins.

## Leaderboards (sections 19, 36; the approved mockup)

- [x] Rankings tab: Overall, one tab per kit, Team Fight, and this week's race. Everyone or Friends. A search box.
- [x] Points as on MCTiers (HT1 60 ... LT5 1) from your best tier in each kit, and the titles Rookie to Combat Grandmaster.
- [x] A kit tab has five columns, Tier 1 to Tier 5, High before Low. Region colors. The player's card with every tier.
- [x] Makes sense with five players: your own row always shows, with head-to-head and what is next.

## Coins, level, seasons (sections 36, 37, 39, 40)

- [x] Coins for playing, winning, quests, tiers, levels and achievements. They buy cosmetics only. No gambling, no paid items.
- [x] Every price and earn rate is in the config and shown in the game.
- [x] Nothing for the same opponent over and over, for idle players, or for endless bot duels (a daily limit).
- [x] Seasons of one week: rating and tier stay, season points and the weekly race start over. The theme and its rewards change
      every four weeks (conflict C14). What you missed can be bought with coins later: nothing is gone for good.

## Quests and achievements (sections 36, 40)

- [x] Three daily and three weekly quests. Unfinished ones wait: daily three days, weekly two weeks. One swap a day.
- [x] Playing and winning, skill, with friends and teams, trying other modes. Never more than one a day that needs people.
- [x] Achievements: every goal with its progress and reward on one page, by kind.

## Events (sections 28, 34)

- [x] An event a day (a ready mix of rules) and a mode of the day that pays more coins, with the time they change.
- [x] A boss of the week, and a ladder of the named bots. Both are tagged BOT.
- [x] Rank-ups, streaks and weekly winners in the news on Home.

## Screens

- [x] Home: a Ranked or Casual switch for Quick Duel, your tier and progress for the kit, today's quests, coins and level.
- [ ] In a match: tier badges beside names (section 26). Leaving a ranked match asks first and says it counts as a loss.
- [x] Result: the tier bar moving, coins, XP, season points, quests, new items, rank-up scene.
- [x] Profile: tiers per kit, history with filters, statistics with graphs by day, kit and mode (bots apart), achievements.
- [x] Customize: a Shop with every item coins can buy, and a buy button on each.

## Owner (section 42)

- [ ] Give and take coins, set or reset a tier, in the owner panel and the mod menu. Written to the action log.

## Choices where the prompt gives no number

| What | Choice | Why |
|---|---|---|
| Ranked and casual queue | One switch. If somebody waits in the other one, you get a button to play them | Five players must not wait past each other |
| Hidden rating | Elo from 1000; a win pays a little more than a loss costs | A small group still climbs over the weeks |
| Highest tier after placement | LT3 | HT1 has to be earned |
| Same opponent | 10 ranked duels a day per kit count; coins full for 8, half for 8 more, then none | Section 36: no farming |
| Daily limit of coins from bots | 120 | Playing alone still buys something in most sessions |
| Level | 1 to 100 and on, from every match and quest; pays coins | It was in the approved mockups |
| Season 1 | The week of Monday 21 December 2026 | Mondays 00:00 UTC, as the friends' weekly table |

## Open boxes

Built, but one part of each was never run: a ranked player who drops out and does not come back for 30 s, the question before leaving a
ranked match, and the coins button in the mod menu (the same box works in the owner panel). On 2026-12-24 you wrote "no test", so the
older screen tests were not run again after stage 8 either.

## Later

- Replays, tournaments, clans: stage 9 (the Events page shows no empty places for them).
- Aim and movement time trials, ghosts of friends, the training courses and the waiting mini-games (sections 11, 21, 34) are in no
  stage of section 46. They get a step of their own before stage 10.
