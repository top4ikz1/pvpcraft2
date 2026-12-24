/**
 * Ranked play (spec sections 36, 37; docs/stage1/RESEARCH.md section 4 for how MCTiers does it): a tier per kit from LT5
 * up to HT1, driven by a hidden rating, after five placement matches. The points and titles are MCTiers' own, the title
 * steps scaled to our six kits (conflict C15). The rating itself never leaves the server: players see their tier, how
 * far it is to the next one, and by how much a match moved them.
 */
import type { KitId } from '../config/game.ts';

/** The kits of the prompt that are ranked (docs/SPEC_ADDITIONS.md, "More kits"). */
export const RANKED_KITS = ['sword', 'axe_shield', 'mace_spear', 'uhc', 'pot', 'smp'] as const;
export type RankedKit = (typeof RANKED_KITS)[number];
/** What has a tier: each ranked kit, and Team Fight (which is not part of the points). */
export type Ladder = RankedKit | 'team';
export const LADDERS: readonly Ladder[] = [...RANKED_KITS, 'team'];
export const isRankedKit = (k: unknown): k is RankedKit => (RANKED_KITS as readonly unknown[]).includes(k);
export const isLadder = (k: unknown): k is Ladder => (LADDERS as readonly unknown[]).includes(k);
export const rankedKits = (kits: readonly KitId[]): RankedKit[] => RANKED_KITS.filter((k) => kits.includes(k));

export const TIER_NAMES = ['LT5', 'HT5', 'LT4', 'HT4', 'LT3', 'HT3', 'LT2', 'HT2', 'LT1', 'HT1'] as const;
export const TOP_TIER = TIER_NAMES.length - 1;
/** MCTiers' points for each. */
export const TIER_POINTS = [1, 2, 3, 4, 6, 10, 20, 30, 45, 60] as const;
export const TITLES = [
  { name: 'Rookie', at: 0 }, { name: 'Combat Novice', at: 10 }, { name: 'Combat Cadet', at: 15 }, { name: 'Combat Specialist', at: 40 },
  { name: 'Combat Ace', at: 75 }, { name: 'Combat Master', at: 190 }, { name: 'Combat Grandmaster', at: 300 },
] as const;
export const titleOf = (points: number): number => TITLES.reduce((best, t, i) => (points >= t.at ? i : best), 0);

export const RANKS = {
  start: 1000,
  placements: 5,
  /** The best tier the placement matches can give: LT3. */
  placeCap: 4,
  /** From which rating each tier starts. */
  from: [0, 900, 960, 1020, 1090, 1170, 1260, 1360, 1480, 1620],
  /** How much one match can move: in placement, in the first matches after it, and later. */
  k: { place: 96, early: 40, late: 30, earlyUntil: 25 },
  /** Against somebody still in placement, whose rating says little, only half counts. */
  versusNew: 0.5,
  /**
   * A loss costs less than the win gives while you are low, so a small group climbs over the weeks, and more once you
   * are high, so the top stays rare: at `low` or under the first share, at `high` or over the second.
   */
  loss: { low: [1100, 0.86], high: [1450, 1.12] },
  /** After a promotion: this many matches in which you can not drop below the new tier. */
  guard: 3,
  /** The same two players in the same kit: after this many ranked matches in a day no more counts. */
  pairPerDay: 10,
} as const;

/** One player's place on one ladder, as the server keeps it. */
export interface Rating {
  r: number;
  n: number;
  wins: number;
  /** Index into TIER_NAMES; -1 while in placement. */
  tier: number;
  peak: number;
  guard: number;
}
export const newRating = (): Rating => ({ r: RANKS.start, n: 0, wins: 0, tier: -1, peak: -1, guard: 0 });

export const tierAt = (r: number): number => RANKS.from.reduce<number>((best, at, i) => (r >= at ? i : best), 0);
/** The share of a loss that counts at this rating. */
export function lossShare(r: number): number {
  const [[a, x], [b, y]] = [RANKS.loss.low, RANKS.loss.high];
  return r <= a ? x : r >= b ? y : x + ((r - a) / (b - a)) * (y - x);
}
/** The chance the rating gives `a` to beat `b`. */
export const chance = (a: number, b: number): number => 1 / (1 + 10 ** ((b - a) / 400));

/** How far through its tier a rating is, 0 to 1 (the top tier is always full). While in placement: matches played of five. */
export function progressIn(x: Pick<Rating, 'r' | 'n' | 'tier'>): number {
  if (x.tier < 0) return Math.min(1, x.n / RANKS.placements);
  if (x.tier >= TOP_TIER) return 1;
  const lo = x.tier === 0 ? RANKS.from[1] - 120 : RANKS.from[x.tier]!, hi = RANKS.from[x.tier + 1]!;
  return Math.max(0, Math.min(1, (x.r - lo) / (hi - lo)));
}

/** What one ranked match did to one player, as they are told. */
export interface RankMove {
  ladder: Ladder;
  won: boolean;
  /** Rating won or lost, rounded; null while in placement (it says nothing yet). */
  by: number | null;
  before: { tier: number; f: number };
  after: { tier: number; f: number };
  /** Placement matches played, of five. */
  placed?: number;
  up?: boolean;
  down?: boolean;
  /** A tier never reached before on this ladder. */
  peak?: boolean;
  /** It would have dropped, but the new tier is still protected. */
  saved?: boolean;
  /** The same two played too often today: nothing changed. */
  same?: boolean;
}

/** One match: my new rating, and what to tell me. `foe`: the other side's rating (the average of a team). */
export function rate(me: Rating, foe: { r: number; placing: boolean }, won: boolean, ladder: Ladder, same = false): { now: Rating; move: RankMove } {
  const before = { tier: me.tier, f: progressIn(me) };
  if (same) return { now: { ...me }, move: { ladder, won, by: 0, before, after: before, same: true, ...(me.tier < 0 ? { placed: me.n } : {}) } };
  const K = me.n < RANKS.placements ? RANKS.k.place : me.n < RANKS.k.earlyUntil ? RANKS.k.early : RANKS.k.late;
  let by = K * ((won ? 1 : 0) - chance(me.r, foe.r));
  if (foe.placing && me.n >= RANKS.placements) by *= RANKS.versusNew;
  if (!won) by *= lossShare(me.r);
  const now: Rating = { ...me, r: Math.max(400, me.r + by), n: me.n + 1, wins: me.wins + (won ? 1 : 0) };
  const move: RankMove = { ladder, won, by: null, before, after: before };
  if (now.n < RANKS.placements) {
    move.after = { tier: -1, f: progressIn(now) };
    move.placed = now.n;
    return { now, move };
  }
  if (me.tier < 0) {
    // The last placement match: the first tier.
    now.tier = Math.min(RANKS.placeCap, tierAt(now.r));
    now.r = Math.min(now.r, RANKS.from[RANKS.placeCap + 1]! - 1);
    now.guard = RANKS.guard;
    move.placed = RANKS.placements;
  } else {
    move.by = Math.round(now.r - me.r) || (won ? 1 : -1);
    const to = tierAt(now.r);
    if (to > me.tier) {
      now.tier = to;
      now.guard = RANKS.guard;
      move.up = true;
    } else if (to < me.tier) {
      if (me.guard > 0) {
        now.r = RANKS.from[me.tier]!;
        now.guard = me.guard - 1;
        move.saved = true;
      } else {
        now.tier = to;
        move.down = true;
      }
    } else now.guard = Math.max(0, me.guard - 1);
  }
  if (now.tier > me.peak) {
    now.peak = now.tier;
    move.peak = true;
  }
  move.after = { tier: now.tier, f: progressIn(now) };
  return { now, move };
}

// ------------------------------------------------------------------ told to everybody in seven letters
/** Tiers as one short code, a letter per ladder ("3-5---2"): a digit is the tier, "-" means none yet. Lists carry it. */
export const packTiers = (of: (l: Ladder) => number): string => LADDERS.map((l) => (of(l) >= 0 ? String(of(l)) : '-')).join('');
export function tierIn(code: string | undefined, ladder: Ladder): number {
  const c = code?.[LADDERS.indexOf(ladder)];
  return c && c !== '-' ? Number(c) : -1;
}
/** MCTiers' points: each kit gives those of its tier. Pass the best tiers ever. */
export const pointsOf = (code: string | undefined): number => RANKED_KITS.reduce((n, k) => n + (tierIn(code, k) >= 0 ? TIER_POINTS[tierIn(code, k)]! : 0), 0);
/** The best tier in any ranked kit, or -1. */
export const bestTier = (code: string | undefined): number => Math.max(-1, ...RANKED_KITS.map((k) => tierIn(code, k)));
/** The tier that says most about somebody in this fight: that of the kit when it is ranked, else their best. */
export function tierFor(code: string | undefined, kit: string, team = false): number {
  if (team) return tierIn(code, 'team');
  return isRankedKit(kit) ? tierIn(code, kit) : bestTier(code);
}
