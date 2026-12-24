import { describe, expect, it } from 'vitest';
import { CATALOG, NEWEST, isUnlocked } from '../src/cosmetics/catalog.ts';
import { LESSON_GOALS, goalText, kitsFor } from '../src/cosmetics/goals.ts';
import { GOAL_ITEMS, addDuel, earnedFrom, emptyStats, goalProgress, goalRows, newlyEarned, progressOf, type DuelCounts, type UserStats } from '../src/cosmetics/unlocks.ts';
import { PREMADE_IDS, PREMADE_WEAR, defaultAppearance, premadeOf, wearPremade } from '../src/cosmetics/look.ts';
import { ROSTER } from '../src/bot/roster.ts';
import { KITS } from '../src/config/game.ts';
import { ARENAS, MAPS } from '../src/world/maps.ts';

const s = (o: Partial<DuelCounts> = {}): DuelCounts => ({ swings: 20, hits: 10, damageDealt: 60, damageTaken: 20, crits: 2, longestCombo: 3, ...o });

describe('items earned by playing', () => {
  it('a new player has earned nothing, and every free item is open to them', () => {
    const earned = earnedFrom(progressOf(null, null));
    expect(earned.size).toBe(0);
    expect(CATALOG.filter((c) => !c.unlock).every((c) => isUnlocked(c, earned))).toBe(true);
  });

  it('every goal can be reached: its number exists and is not more than there is', () => {
    const max: Partial<Record<string, number>> = { bots: ROSTER.length, maps: Object.keys(MAPS).length, lessons: Object.keys(LESSON_GOALS).length, tutorial: 1 };
    const keys = new Set(Object.keys(progressOf(emptyStats(), {})));
    for (const c of GOAL_ITEMS) {
      const { stat, n } = c.unlock!.need!;
      expect(n, `${c.cat}:${c.id}`).toBeGreaterThan(0);
      if (max[stat] !== undefined) expect(n, `${c.cat}:${c.id}`).toBeLessThanOrEqual(max[stat]!);
      if (stat.startsWith('kit:')) expect(Object.keys(KITS)).toContain(stat.slice(4));
      else expect(keys.has(stat), stat).toBe(true);
      expect(c.unlock!.how).toBe(goalText(stat, n));
    }
    expect(GOAL_ITEMS.length).toBeGreaterThan(70);
    // "All" goals mean all: every named bot, every arena of a duel (the two that sink come on top), every lesson.
    expect(ROSTER.length).toBe(12);
    expect(GOAL_ITEMS.find((c) => c.id === 'traveler')!.unlock!.need!.n).toBe(ARENAS.length);
  });

  it('earns an item exactly when its number is reached', () => {
    const st = { ...emptyStats(), wins: 9, played: 12, bestStreak: 2 };
    expect(earnedFrom(progressOf(st)).has('title:tendown')).toBe(false);
    st.wins = 10;
    const e = earnedFrom(progressOf(st));
    expect(e.has('title:tendown')).toBe(true);
    expect(e.has('namecolor:emerald')).toBe(true);
    expect(e.has('title:rising')).toBe(false);
    const item = CATALOG.find((c) => c.cat === 'title' && c.id === 'rising')!;
    expect(goalProgress(item, progressOf(st))).toEqual({ have: 10, n: 25, f: 0.4 });
    expect(goalProgress(CATALOG.find((c) => c.id === 'wyvern')!, progressOf(st))).toBeNull();
  });

  it('adds up a duel: people, bots by level, sweeps, flawless wins, kits and arenas', () => {
    const st: UserStats = emptyStats();
    addDuel(st, { kit: 'sword', map: 'colosseum', won: true, bot: null, forfeit: false, lost: 0 }, s({ longestCombo: 7, sprintHits: 4, damageTaken: 0 }));
    expect(st).toMatchObject({ comboPeople: 7, sprintHits: 4, sweeps: 1, flawless: 1, kitWins: { sword: 1 }, maps: ['colosseum'] });
    // An Easy bot counts for kits and arenas, not for sweeps, flawless wins or combos against people.
    addDuel(st, { kit: 'sword', map: 'colosseum', won: true, bot: 0, forfeit: false, lost: 0 }, s({ longestCombo: 12, damageTaken: 0 }));
    expect(st).toMatchObject({ comboPeople: 7, sweeps: 1, flawless: 1, kitWins: { sword: 2 }, maps: ['colosseum'] });
    addDuel(st, { kit: 'uhc', map: 'sky_dojo', won: true, bot: 3, forfeit: false, lost: 1 }, s({ arrows: 3 }));
    expect(st).toMatchObject({ expertWins: 1, sweeps: 1, arrows: 3, kitWins: { sword: 2, uhc: 1 }, maps: ['colosseum', 'sky_dojo'] });
    // A win because the other player left is no sweep; a loss adds counts but no win.
    addDuel(st, { kit: 'uhc', map: 'sky_dojo', won: true, bot: null, forfeit: true, lost: 0 }, s({ damageTaken: 0 }));
    addDuel(st, { kit: 'uhc', map: 'sky_dojo', won: false, bot: null, forfeit: false, lost: 3 }, s({ blocked: 5, broken: 2 }));
    expect(st).toMatchObject({ sweeps: 1, flawless: 1, kitWins: { sword: 2, uhc: 2 }, blocked: 5, broken: 2 });
  });

  it('reads lessons, the tutorial and named bots from the settings, and survives nonsense there', () => {
    const all = Object.fromEntries(Object.entries(LESSON_GOALS));
    const p = progressOf(emptyStats(), { lessons: { ...all, tutorial: 95 }, botRecord: Object.fromEntries(ROSTER.map((b) => [b.id, [1, 3]])) });
    expect(p).toMatchObject({ lessons: 14, tutorial: 1, bots: 12 });
    const e = earnedFrom(p);
    for (const k of ['badge:tutorial', 'badge:lessons', 'title:bothunter', 'badge:bots', 'cape:moon']) expect(e.has(k), k).toBe(true);
    expect(progressOf(emptyStats(), { lessons: { 'sword-wtap': LESSON_GOALS['sword-wtap']! - 1 }, botRecord: { bramble: [0, 4], nobody: [9, 0] } })).toMatchObject({ lessons: 0, bots: 0, tutorial: 0 });
    for (const bad of [null, undefined, { lessons: 5, botRecord: 'x' }, { lessons: [1], botRecord: { bramble: 'no' } }]) expect(progressOf(emptyStats(), bad)).toMatchObject({ lessons: 0, bots: 0 });
    expect(progressOf({ wins: 'many' as unknown as number, maps: 'x' as unknown as string[], kitWins: 7 as unknown as Record<string, number> })).toMatchObject({ wins: 0, maps: 0 });
  });
});

describe('telling you what you earned', () => {
  const at = (o: Partial<UserStats>) => progressOf({ ...emptyStats(), ...o });
  const names = (l: { cat: string; id: string }[]) => l.map((c) => `${c.cat}:${c.id}`);

  it('names each item once: right after it is earned, not again', () => {
    const before = at({ wins: 9, played: 9 }), after = at({ wins: 10, played: 10 });
    const got = names(newlyEarned(after, { v: NEWEST, p: before }));
    expect(got).toContain('title:tendown');
    expect(got).not.toContain('title:firstwin');
    expect(newlyEarned(after, { v: NEWEST, p: after })).toEqual([]);
  });
  it('tells a returning player about everything they had already earned, new items after an update included', () => {
    const now = at({ wins: 100, played: 150, bestStreak: 10, rankWins: 30, level: 25, dailies: 5 });
    expect(newlyEarned(now, null).length).toBe(earnedFrom(now).size);
    // Seen before this batch existed: only the batch's items are news.
    const news = newlyEarned(now, { v: NEWEST - 1, p: now });
    expect(news.length).toBeGreaterThan(0);
    expect(news.every((c) => c.since === NEWEST)).toBe(true);
    expect(newlyEarned(at({}), null)).toEqual([]);
  });
  it('lists every goal once with all it earns, the closest first and finished ones last', () => {
    const rows = goalRows(at({ wins: 9, played: 9, crits: 60 }));
    expect(rows.reduce((n, r) => n + r.items.length, 0)).toBe(GOAL_ITEMS.length);
    expect(new Set(rows.map((r) => `${r.stat}:${r.n}`)).size).toBe(rows.length);
    const open = rows.filter((r) => r.f < 1);
    expect(rows.slice(0, open.length)).toEqual(open);
    // Nine wins are nine duels too: both goals of ten are the closest.
    expect(open.slice(0, 2).map((r) => `${r.stat} ${r.have}/${r.n}`).sort()).toEqual(['duels 9/10', 'wins 9/10']);
    for (let i = 1; i < open.length; i++) expect(open[i]!.f).toBeLessThanOrEqual(open[i - 1]!.f);
  });
  it('knows which kits a goal can be worked on with', () => {
    expect(kitsFor('kit:pot')).toEqual(['pot']);
    expect(kitsFor('smashes')).toEqual(['mace_spear']);
    expect(kitsFor('arrows')).toEqual(['axe_shield', 'uhc', 'bow', 'cart']);
    expect(kitsFor('blasts')).toEqual(['crystal', 'fireball', 'cart']);
    expect(kitsFor('blocked')).toEqual(['axe_shield', 'uhc', 'smp', 'cart']);
    expect(kitsFor('broken')).toEqual(['axe_shield', 'uhc', 'smp']);
    expect(kitsFor('wins')).toEqual([]);
  });
});

describe('premade characters', () => {
  it('each is recognised by its look', () => {
    for (const id of PREMADE_IDS) expect(premadeOf(defaultAppearance(id).look)).toBe(id);
    expect(premadeOf({ ...defaultAppearance('s1').look, skin: '000000' })).toBe('');
  });
  it('bring their own hat and take it away again, and leave yours alone', () => {
    const hat = PREMADE_WEAR['s25']!.hat!;
    const miner = wearPremade(defaultAppearance('s1'), 's25');
    expect(miner.hat).toBe(hat);
    expect(wearPremade(miner, 's2').hat).toBe('none');
    const mine = { ...defaultAppearance('s1'), hat: 'cap' as const, hatC: 'ff0000', cape: 'leaf' as const };
    expect(wearPremade(mine, 's2')).toMatchObject({ hat: 'cap', hatC: 'ff0000', cape: 'leaf' });
    // Your own hat over a premade's: it is yours, so it stays.
    expect(wearPremade({ ...miner, hat: 'cap' }, 's2').hat).toBe('cap');
    expect(wearPremade({ ...mine, upload: '0123456789abcdef' }, 's3').upload).toBe('');
  });
});
