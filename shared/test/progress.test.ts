/** Stage 8: tiers, coins, levels, quests, seasons and the events (shared/src/progress). */
import { describe, expect, it } from 'vitest';
import { CATALOG, cosItem, type Cat } from '../src/cosmetics/catalog.ts';
import { forSale, picksOf, priceNow } from '../src/progress/shop.ts';
import { emptyStats, progressOf, goalRows, type UserStats } from '../src/cosmetics/unlocks.ts';
import { KITS } from '../src/config/game.ts';
import { MODES } from '../src/config/modes.ts';
import { customMaps } from '../src/world/maps.ts';
import { ROSTER } from '../src/bot/roster.ts';
import { cleanRules } from '../src/social/rules.ts';
import { cleanGearCode } from '../src/cosmetics/gear.ts';
import { parseAppearance } from '../src/cosmetics/look.ts';
import { LADDERS, RANKED_KITS, RANKS, TIER_NAMES, TIER_POINTS, TITLES, TOP_TIER, bestTier, newRating, packTiers, pointsOf, progressIn, rate, tierAt, tierFor, tierIn, titleOf, type Rating } from '../src/progress/ranks.ts';
import { DAY, SEASON_ONE, THEMES, WEEK, dayAt, seasonAt, seasonEnd, seasonStart, themeEnds, themeOf } from '../src/progress/season.ts';
import { EARN, LIMITS, levelOf, rarityOf, xpFor } from '../src/progress/coins.ts';
import { QUESTS, countQuest, drawQuests, questText, swapQuest, type Facts, type Quest } from '../src/progress/quests.ts';
import { collect, coinsOf, newProg, roll, settle, spend, swap, type Prog } from '../src/progress/engine.ts';
import { BOSSES, DAY_EVENTS, LADDER, bossAt, dayModeAt, eventAt, eventRules, isDayMode } from '../src/progress/events.ts';
import { rng } from '../src/util/rng.ts';
import { Duel } from '../src/sim/duel.ts';
import { mapOf } from '../src/world/maps.ts';

const NOW = Date.UTC(2026, 11, 29, 15); // a Tuesday in season 2
const facts = (o: Partial<Facts> = {}): Facts => ({
  at: NOW, mode: 'duel', kit: 'sword', map: 'petal_garden', won: true, left: false, people: true, bot: null, ranked: false, lost: 1, durationS: 80, friend: false, ...o,
  s: { swings: 40, hits: 20, damageDealt: 60, crits: 5, longestCombo: 4, sprintHits: 6, blocked: 3, broken: 1, ...o.s },
});
const play = (p: Prog, st: UserStats, o: Partial<Facts> = {}, x: Partial<Parameters<typeof settle>[3]> = {}) => {
  const f = facts(o), g = settle(p, st, f, { uid: 7, counts: true, foe: f.people ? 'kim' : '', ...x });
  return collect(p, st, f.at, () => progressOf(st), g);
};

describe('tiers (sections 36, 37)', () => {
  it('gives a tier after five placement matches, never above LT3', () => {
    let a = newRating();
    for (let i = 1; i <= 5; i++) {
      const { now, move } = rate(a, { r: 1000, placing: true }, true, 'sword');
      expect(move.placed).toBe(i);
      expect(move.by).toBeNull();
      expect(now.tier).toBe(i < 5 ? -1 : TIER_NAMES.indexOf('LT3'));
      if (i < 5) expect(move.after.f).toBeCloseTo(i / 5);
      a = now;
    }
    expect(a.peak).toBe(a.tier);
    let b = newRating();
    for (let i = 0; i < 5; i++) b = rate(b, { r: 1000, placing: true }, false, 'sword').now;
    expect(TIER_NAMES[b.tier]).toBe('LT5');
  });

  it('protects a new tier for three matches, then lets it drop', () => {
    let a: Rating = { r: RANKS.from[3]! - 2, n: 20, wins: 10, tier: 2, peak: 2, guard: 0 };
    let m = rate(a, { r: 1000, placing: false }, true, 'sword');
    expect(m.move).toMatchObject({ up: true, peak: true, after: { tier: 3 } });
    a = m.now;
    for (let i = 0; i < 3; i++) {
      m = rate(a, { r: 700, placing: false }, false, 'sword');
      expect(m.now.tier, `loss ${i + 1}`).toBe(3);
      expect(m.move.saved).toBe(true);
      a = m.now;
    }
    m = rate(a, { r: 700, placing: false }, false, 'sword');
    expect(m.move.down).toBe(true);
    expect(m.now.tier).toBe(2);
    expect(m.now.peak).toBe(3);
  });

  it('moves more against a stronger player, half against one still in placement, and not at all after too many', () => {
    const me: Rating = { r: 1100, n: 40, wins: 20, tier: 4, peak: 4, guard: 0 };
    const win = (r: number, placing = false) => rate(me, { r, placing }, true, 'sword').now.r - me.r;
    expect(win(1300)).toBeGreaterThan(win(1100));
    expect(win(1100)).toBeGreaterThan(win(900));
    expect(win(1100, true)).toBeCloseTo(win(1100) / 2);
    const same = rate(me, { r: 1100, placing: false }, true, 'sword', true);
    expect(same.now).toEqual(me);
    expect(same.move.same).toBe(true);
    // A win always shows at least +1, and the bar stays between 0 and 1.
    expect(rate({ ...me, r: 1900, tier: TOP_TIER }, { r: 700, placing: false }, true, 'sword').move.by).toBeGreaterThanOrEqual(1);
    for (let r = 400; r < 2200; r += 13) expect(progressIn({ r, n: 30, tier: tierAt(r) })).toSatisfy((f: number) => f >= 0 && f <= 1);
  });

  it('stays spread out over months in a small group: the best is high, the weakest is not', () => {
    const r = rng(11), skill = [820, 910, 1000, 1090, 1180], p = skill.map(newRating);
    for (let i = 0; i < 5 * 3 * 90; i++) {
      const a = Math.floor(r() * 5), b = (a + 1 + Math.floor(r() * 4)) % 5, w = r() < 1 / (1 + 10 ** ((skill[b]! - skill[a]!) / 400)), [x, y] = [p[a]!, p[b]!];
      p[a] = rate(x, { r: y.r, placing: y.n < 5 }, w, 'sword').now;
      p[b] = rate(y, { r: x.r, placing: x.n < 5 }, !w, 'sword').now;
    }
    expect(Math.max(...p.map((x) => x.tier))).toBeGreaterThanOrEqual(TIER_NAMES.indexOf('LT2'));
    expect(p[0]!.tier).toBeLessThan(TIER_NAMES.indexOf('LT1'));
    expect(p[4]!.r).toBeGreaterThan(p[0]!.r);
  });

  it('counts points and titles as MCTiers does, and packs tiers into a short code', () => {
    expect(TIER_POINTS).toEqual([1, 2, 3, 4, 6, 10, 20, 30, 45, 60]);
    const all = packTiers(() => TOP_TIER);
    expect(all).toBe('9999999');
    expect(pointsOf(all)).toBe(360); // six kits: Team Fight gives no points
    expect(TITLES[titleOf(360)]!.name).toBe('Combat Grandmaster');
    expect(TITLES[titleOf(0)]!.name).toBe('Rookie');
    const some = packTiers((l) => ({ sword: 4, uhc: 0 })[l as string] ?? -1);
    expect(some).toBe('4--0---');
    expect(tierIn(some, 'uhc')).toBe(0);
    expect(bestTier(some)).toBe(4);
    expect(pointsOf(some)).toBe(7);
    expect(tierFor(some, 'uhc')).toBe(0);
    expect(tierFor(some, 'trident')).toBe(4); // a casual kit shows the best tier
    expect(tierFor(some, 'pot')).toBe(-1);
    expect([bestTier(undefined), pointsOf(undefined), LADDERS.length]).toEqual([-1, 0, 7]);
    for (const k of RANKED_KITS) expect(KITS[k].casual).toBe(false);
  });
});

describe('seasons', () => {
  it('last a week from Monday to Monday, with a theme for four of them', () => {
    expect(new Date(SEASON_ONE).getUTCDay()).toBe(1);
    expect(seasonAt(SEASON_ONE)).toBe(1);
    expect(seasonAt(SEASON_ONE + WEEK - 1)).toBe(1);
    expect(seasonAt(SEASON_ONE + WEEK)).toBe(2);
    expect(seasonEnd(3)).toBe(seasonStart(4));
    expect([1, 4, 5, 8, 9, 16, 17].map((n) => themeOf(n).id)).toEqual(['frost', 'frost', 'clock', 'clock', 'sea', 'stars', 'frost']);
    expect(themeEnds(2)).toBe(seasonStart(5));
  });
  it('every step gives coins or an item of its own, which can be bought afterwards', () => {
    for (const t of THEMES) {
      expect(t.steps.length).toBe(10);
      t.steps.forEach((s, i) => i && expect(s.at).toBeGreaterThan(t.steps[i - 1]!.at));
      for (const s of t.steps) if ('item' in s) {
        const c = cosItem(...(s.item.split(':') as ['title', string]));
        expect(c?.unlock?.by, s.item).toBe('season');
        expect(c!.unlock!.price, s.item).toBeGreaterThan(0);
      }
    }
    expect(CATALOG.filter((c) => c.unlock?.by === 'season').length).toBe(THEMES.length * 7);
  });
});

describe('coins and levels', () => {
  it('every locked item can be got: with a goal, or for coins at a price with a rarity', () => {
    for (const c of CATALOG) if (c.unlock) {
      expect(!!c.unlock.need !== !!c.unlock.price, `${c.cat}:${c.id}`).toBe(true);
      if (c.unlock.price) expect(rarityOf(c.unlock.price).name).toBeTruthy();
    }
    const shop = CATALOG.filter((c) => c.unlock?.by === 'coins');
    expect(shop.length).toBeGreaterThan(80);
    // Something for a small purse in most sessions (section 37), and big things to save for.
    expect(shop.filter((c) => c.unlock!.price! <= 150).length).toBeGreaterThanOrEqual(20);
    expect(shop.some((c) => c.unlock!.price! >= 1500)).toBe(true);
  });
  it('each new highest tier has a badge and something to wear or use (section 37)', () => {
    TIER_NAMES.forEach((_, i) => {
      const got = CATALOG.filter((c) => c.unlock?.need?.stat === 'tier' && c.unlock.need.n === i + 1);
      expect(got.some((c) => c.cat === 'badge'), TIER_NAMES[i]).toBe(true);
      expect(got.some((c) => c.cat !== 'badge'), TIER_NAMES[i]).toBe(true);
    });
  });
  it('levels go up one after another', () => {
    expect(levelOf(0)).toMatchObject({ level: 1, into: 0 });
    expect(levelOf(xpFor(1)).level).toBe(2);
    expect(levelOf(xpFor(1) + xpFor(2) - 1)).toMatchObject({ level: 2, into: xpFor(2) - 1 });
  });
  it('a visit of six duels and a quest is worth a common item (section 37)', () => {
    const six = 3 * EARN.people.win.coins + 3 * EARN.people.loss.coins + EARN.daily.coins;
    expect(six).toBeGreaterThanOrEqual(120);
  });
});

describe('quests (sections 36, 40)', () => {
  it('three a day and three a week, one of each kind, at most one that needs people, the same every time', () => {
    const seen = new Set<string>();
    for (let uid = 1; uid < 60; uid++) for (const [on, week] of [[20450 + uid, false], [uid % 9, true]] as const) {
      const q = drawQuests(uid, on, week);
      expect(q.length).toBe(3);
      expect(q).toEqual(drawQuests(uid, on, week));
      const defs = q.map((x) => QUESTS.find((d) => d.id === x.id)!);
      expect(defs.map((d) => d.kind)).toEqual(['play', 'skill', 'more']);
      expect(defs.filter((d) => d.people).length).toBeLessThanOrEqual(1);
      for (const x of q) {
        seen.add(x.id);
        expect(questText(x).length).toBeGreaterThan(5);
      }
    }
    expect(seen.size).toBeGreaterThan(25);
  });
  it('count matches, the best of one, and different ones', () => {
    const q = (id: string, n: number): Quest => ({ id, week: false, on: 1, n, have: 0 });
    const a = q('hits', 30), b = q('combo', 5), c = q('arenas', 2), d = q('kit:trident', 1), e = q('team', 1);
    expect([a, b, c, d, e].map((x) => countQuest(x, facts()))).toEqual([true, true, true, false, false]);
    expect(countQuest(c, facts())).toBe(false); // the same arena again
    expect(countQuest(b, facts({ s: { longestCombo: 2 } as Facts['s'] }))).toBe(false);
    countQuest(a, facts());
    countQuest(c, facts({ map: 'moonfall' }));
    countQuest(d, facts({ kit: 'trident' }));
    countQuest(e, facts({ mode: 'team2' }));
    expect([a.done, a.have, c.done, d.done, e.done, b.done]).toEqual([true, 30, true, true, true, undefined]);
  });
  it('wait three days (weekly two weeks), and nobody gets older ones than their first day', () => {
    const p = newProg();
    roll(p, 7, NOW);
    expect(p.quests.filter((q) => !q.week).length).toBe(3);
    expect(p.quests.filter((q) => q.week).length).toBe(3);
    roll(p, 7, NOW + 2 * DAY);
    expect(p.quests.filter((q) => !q.week).length).toBe(9);
    expect(new Set(p.quests.filter((q) => !q.week).map((q) => q.id)).size).toBe(9); // never the same one twice
    roll(p, 7, NOW + 9 * DAY);
    const days = p.quests.filter((q) => !q.week).map((q) => q.on);
    expect(days.length).toBe(9);
    expect(Math.min(...days)).toBe(dayAt(NOW) + 7);
    expect(p.quests.filter((q) => q.week).length).toBe(6);
  });
  it('one swap a day, for another of its kind that needs nobody', () => {
    const p = newProg();
    roll(p, 7, NOW);
    const q = p.quests[0]!;
    expect(swap(p, 7, q.id, q.on, NOW)).toBe('');
    expect(p.quests[0]!.id).not.toBe(q.id);
    expect(swap(p, 7, p.quests[1]!.id, q.on, NOW)).toMatch(/tomorrow/);
    expect(swap(p, 7, p.quests[1]!.id, q.on, NOW + DAY)).toBe('');
    expect(swapQuest(1, { id: 'hits', week: false, on: 5, n: 1, have: 0 }, [])).toBeTruthy();
  });
});

describe('what a match pays', () => {
  it('coins, experience and season points, more for a ranked one', () => {
    const [a, b] = [newProg(), newProg()], [x, y] = [emptyStats(), emptyStats()];
    const plain = play(a, x), ranked = play(b, y, { ranked: true });
    expect(plain.coins.find((c) => c.why === 'Victory')!.n).toBe(EARN.people.win.coins);
    expect(ranked.coins.find((c) => c.why === 'Victory')!.n).toBe(EARN.people.win.coins + EARN.ranked.coins);
    expect(a.coins).toBe(coinsOf(plain));
    expect(a.made).toBe(a.coins);
    expect(plain.xpNow).toBe(a.xp);
    expect(a.sp).toBe(plain.sp);
  });
  it('stops paying for the same person over and over, for idle players, short ones and those who leave', () => {
    const p = newProg(), st = emptyStats();
    const paid = Array.from({ length: 20 }, () => play(p, st, { won: false }).coins.find((c) => c.why === 'Played')?.n ?? 0);
    expect(paid.slice(0, LIMITS.pairFull).every((n) => n === EARN.people.loss.coins)).toBe(true);
    expect(paid[LIMITS.pairFull]).toBe(EARN.people.loss.coins / 2);
    expect(paid[19]).toBe(0);
    expect(play(p, st, { at: NOW + DAY }).less).toBeUndefined(); // the next day it counts again
    const none = { swings: 0, hits: 0, damageDealt: 0, crits: 0, longestCombo: 0 };
    expect(play(newProg(), emptyStats(), { s: none })).toMatchObject({ less: 'idle', xp: 0 });
    expect(play(newProg(), emptyStats(), { durationS: 5 })).toMatchObject({ less: 'short', xp: 0 });
    expect(play(newProg(), emptyStats(), { left: true })).toMatchObject({ less: 'left', xp: 0 });
  });
  it('bots pay less, and only so much a day; quests still count', () => {
    const p = newProg(), st = emptyStats();
    let bots = 0;
    for (let i = 0; i < 60; i++) bots += play(p, st, { people: false, bot: 1 }).coins.find((c) => c.why === 'Victory')?.n ?? 0;
    expect(bots).toBe(LIMITS.botCoins);
    expect(p.day.xp).toBe(LIMITS.botXp);
    expect(p.quests.filter((q) => q.done).length).toBeGreaterThan(0);
    expect((st.dailies ?? 0) + (st.weeklies ?? 0)).toBe(p.quests.filter((q) => q.done).length);
  });
  it('changed rules pay nothing by themselves, but the event, the boss and the ladder do, once', () => {
    const p = newProg(), st = emptyStats();
    expect(coinsOf(play(p, st, {}, { counts: false }))).toBe(0);
    const first = play(p, st, { people: false, bot: 1, event: true }, { counts: false }), second = play(p, st, { people: false, bot: 1, event: true }, { counts: false });
    expect(first.coins.map((c) => c.why)).toEqual(expect.arrayContaining(["Today's event", "Today's event won"]));
    expect(second.coins.some((c) => c.why.startsWith("Today's event"))).toBe(false);
    expect(st.events).toBe(1);
    expect(play(p, st, { people: false, bot: 3, boss: true }, { counts: false }).boss).toBe(true);
    expect(play(p, st, { people: false, bot: 3, boss: true }, { counts: false }).boss).toBeUndefined();
    expect(play(p, st, { people: false, bot: 3, boss: true, at: NOW + WEEK }, { counts: false }).boss).toBe(true);
    expect(st.bosses).toBe(2);
    expect(play(p, st, { people: false, bot: 0, rung: 2 }).rung).toBeUndefined(); // not my rung yet
    expect(play(p, st, { people: false, bot: 0, rung: 1 }).rung).toBe(1);
    expect(play(p, st, { people: false, bot: 0, rung: 1 }).rung).toBeUndefined();
    expect(st.rung).toBe(1);
  });
  it('a new highest tier pays and counts for its items; a lost one does not', () => {
    const p = newProg(), st = emptyStats();
    const rank = { ladder: 'sword' as const, won: true, by: 12, before: { tier: 3, f: 0.9 }, after: { tier: 4, f: 0.1 }, up: true, peak: true };
    const g = play(p, st, { ranked: true }, { rank });
    expect(g.coins.find((c) => c.why === 'Tier LT3')!.n).toBe(EARN.tier.coins + 4 * EARN.tier.more);
    expect(st.tier).toBe(5);
    expect(st.rankWins).toBe(1);
    expect(goalRows(progressOf(st)).filter((r) => r.stat === 'tier' && r.f >= 1).length).toBe(5);
    play(p, st, { ranked: true, won: false }, { rank: { ...rank, won: false, up: false, peak: false } });
    expect(st.tier).toBe(5);
    // Team Fight has its own tier, which is not one of the kits'.
    play(p, st, { mode: 'team2', ranked: true }, { rank: { ...rank, ladder: 'team', after: { tier: 9, f: 1 } } });
    expect(st.tier).toBe(5);
  });
  it('achievements and season steps pay once, and the row starts over with a new theme', () => {
    const p = newProg(), st = { ...emptyStats(), wins: 10, played: 12 };
    const g = play(p, st);
    expect(g.goals).toEqual(expect.arrayContaining(['wins:1', 'wins:5', 'wins:10']));
    expect(play(p, st).goals.filter((x) => x.startsWith('wins:'))).toEqual([]);
    p.tp = 5000;
    const all = play(p, st);
    expect(all.items).toEqual(THEMES[0]!.steps.flatMap((s) => ('item' in s ? [s.item] : [])).slice(-all.items.length));
    expect(p.steps).toBe(10);
    play(p, st, { at: seasonStart(5) + DAY });
    expect(p.steps).toBeLessThan(3);
    expect(p.season).toBe(5);
  });
  it('spending never goes below nothing', () => {
    const p = { ...newProg(), coins: 100 };
    expect(spend(p, 120)).toBe(false);
    expect(spend(p, 100)).toBe(true);
    expect(p.coins).toBe(0);
  });
  it('a month of evenings reaches the end of the season row, with bots too', () => {
    const p = newProg(), st = emptyStats(), r = rng(3);
    for (let d = 0; d < 28; d++) {
      if (d % 7 > 3) continue; // four days a week
      for (let i = 0; i < 9; i++) play(p, st, { at: SEASON_ONE + d * DAY + i * 1000, people: i % 3 === 0, bot: i % 3 ? 2 : null, won: r() < 0.55, map: ['moonfall', 'kickoff', 'playroom', 'pinball'][i % 4]!, kit: ['sword', 'uhc', 'pot'][i % 3]!, mode: i === 7 ? 'team2' : i === 8 ? 'last' : 'duel', event: i === 5 });
    }
    expect(p.steps).toBeGreaterThanOrEqual(8);
  });
});

describe('events (section 34)', () => {
  it('are playable as they are: a kit, an arena and rules the server would take', () => {
    for (const e of DAY_EVENTS) {
      const r = eventRules(e);
      expect(cleanRules(r), e.id).toEqual(r);
      expect(customMaps('duel'), e.id).toContain(e.map);
      expect(e.kit === 'custom' ? !!r.own : e.kit in KITS, e.id).toBe(true);
    }
    expect(new Set(DAY_EVENTS.map((e) => e.id)).size).toBe(DAY_EVENTS.length);
    expect(eventAt(NOW).id).not.toBe(eventAt(NOW + DAY).id);
    const days = Array.from({ length: 4 }, (_, i) => dayModeAt(NOW + i * DAY));
    expect(new Set(days).size).toBe(4);
    expect((['team2', 'ctf', 'last', 'bedfull'] as const).filter((m) => isDayMode(m, NOW)).length).toBe(1);
  });
  it('bosses change every week, wear real things, and are bots with their own names', () => {
    expect(bossAt(NOW).id).not.toBe(bossAt(NOW + WEEK).id);
    for (const b of BOSSES) {
      expect(parseAppearance(b.skin), b.id).toBeTruthy();
      expect(b.gear!.split('.').length, b.id).toBeGreaterThanOrEqual(9);
      expect(cleanGearCode(b.gear, new Set(CATALOG.map((c) => `${c.cat}:${c.id}`))), b.id).toBe(b.gear);
      expect(cleanRules({ own: b.own }).own, b.id).toEqual(b.own);
      expect(customMaps('duel')).toContain(b.map);
      expect(ROSTER.some((x) => x.name === b.name)).toBe(false);
      expect(b.health).toBeGreaterThan(30);
    }
  });
  it('the ladder has every named bot once, easier ones first', () => {
    expect(LADDER.length).toBe(ROSTER.length);
    expect(new Set(LADDER.map((b) => b.id)).size).toBe(ROSTER.length);
    LADDER.forEach((b, i) => i && expect(b.level).toBeGreaterThanOrEqual(LADDER[i - 1]!.level));
    expect(EARN.rung.length).toBe(LADDER.length);
    expect(MODES.duel.firstTo).toBe(3);
  });
});

describe('the boss in a duel', () => {
  it('has more health than the player, its own kit, and heals up to its own full health', () => {
    for (const b of BOSSES) {
      const d = new Duel(mapOf(b.map), [b.yours, 'custom'], 3, cleanRules({ firstTo: 1, own: b.own }));
      d.setFull(1, b.health);
      expect(d.players.map((p) => p.health), b.id).toEqual([20, b.health]);
      expect(d.players[1]!.armor, b.id).toBe(b.own.armor);
      expect(d.players[0]!.inv[0]!.id, b.id).toBe(KITS[b.yours].hotbar[0]![0]);
      expect([d.fullOf(0), d.fullOf(1)]).toEqual([20, b.health]);
    }
  });
});

describe('the shop', () => {
  const at = (season: number) => seasonStart(season) + 1000;
  const one = (key: string) => { const [c, i] = key.split(':'); return cosItem(c as Cat, i!)!; };
  it('sells what has a price, for the same coins every day, and nothing else', () => {
    const goods = forSale(at(1));
    expect(goods.length).toBeGreaterThan(90);
    for (const c of goods) expect(priceNow(c, at(1))).toBe(c.unlock!.price);
    expect(priceNow(cosItem('skin', 's1'), at(1))).toBeNull();
    expect(goods.every((c) => c.unlock!.by === 'coins')).toBe(true);
  });
  it('sells the rewards of a season only once it is over', () => {
    const frost = THEMES[0]!.steps.flatMap((s) => ('item' in s ? [s.item] : [])), clock = THEMES[1]!.steps.flatMap((s) => ('item' in s ? [s.item] : []));
    for (const k of frost) { expect(priceNow(one(k), at(1))).toBeNull(); expect(priceNow(one(k), at(4))).toBeNull(); expect(priceNow(one(k), at(5))).toBeGreaterThan(0); }
    // The ones of a season still to come can not be bought before it.
    for (const k of clock) { expect(priceNow(one(k), at(1))).toBeNull(); expect(priceNow(one(k), at(5))).toBeNull(); expect(priceNow(one(k), at(9))).toBeGreaterThan(0); }
    // When the theme comes back they are earned again.
    for (const k of frost) expect(priceNow(one(k), at(17))).toBeNull();
  });
  it('puts five different kinds of things in the window, other ones the next day', () => {
    const days = Array.from({ length: 30 }, (_, i) => picksOf(at(1) + i * 86_400_000).map((c) => `${c.cat}:${c.id}`));
    for (const d of days) { expect(d).toHaveLength(5); expect(new Set(d.map((k) => k.split(':')[0])).size).toBe(5); }
    expect(picksOf(at(1) + 5_000)).toEqual(picksOf(at(1)));
    expect(new Set(days.map((d) => d.join())).size).toBeGreaterThan(27);
    expect(new Set(days.flat()).size).toBeGreaterThan(40);
  });
});
