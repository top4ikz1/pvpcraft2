/**
 * Coins and levels (spec sections 36, 37, 40): what everything pays and costs, in one place, and shown in the game. Coins
 * are earned by playing and buy looks only. A visit of about ten minutes (five to eight duels and a quest or two) is worth
 * a common item.
 */
export const EARN = {
  /** Coins, experience and season points for one match: won and not won. */
  people: { win: { coins: 20, xp: 100, sp: 20 }, loss: { coins: 12, xp: 60, sp: 12 } },
  bots: { win: { coins: 9, xp: 45, sp: 8 }, loss: { coins: 5, xp: 25, sp: 4 } },
  /** On top for a ranked match. */
  ranked: { coins: 5, xp: 20, sp: 5 },
  /** Longer matches: Team Fight and Last One Standing, Capture the Flag and BedWars. */
  big: 1.4, goal: 2.4,
  /** The mode of the day pays double coins. */
  modeOfDay: 2,
  daily: { coins: 40, xp: 60, sp: 25 },
  weekly: { coins: 150, xp: 250, sp: 90 },
  /** The first time a day you play the event, and the first time you win it. */
  event: { play: { coins: 20, xp: 40, sp: 10 }, win: { coins: 45, xp: 60, sp: 20 } },
  /** The first win over the week's boss. */
  boss: { coins: 250, xp: 300, sp: 80 },
  /** A tier reached for the first time on a ladder: this much, and this much more for every tier below it. */
  tier: { coins: 60, more: 20, xp: 150, sp: 30 },
  level: { coins: 30, fifth: 100 },
  /** The steps of an achievement, one after another. */
  goal1: [25, 40, 60, 90, 130, 180],
  rung: [30, 30, 40, 50, 60, 70, 90, 100, 120, 150, 180, 250],
} as const;

export const LIMITS = {
  /** From bots in one day. Quests, events and the ladder come on top. */
  botCoins: 120, botXp: 700, botSp: 90,
  /** Matches against the same person in one day: full pay, then half, then none. */
  pairFull: 8, pairHalf: 16,
  /** Shorter than this pays nothing (seconds). */
  short: 15,
} as const;

/** Experience from level n to n + 1. */
export const xpFor = (n: number): number => Math.min(1400, 180 + (n - 1) * 40);
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (left >= xpFor(level)) left -= xpFor(level++);
  return { level, into: left, need: xpFor(level) };
}
export const levelCoins = (n: number): number => (n % 5 === 0 ? EARN.level.fifth : EARN.level.coins);

/** How rare an item that costs coins is, by its price. */
export const RARITY = [
  { id: 'common', name: 'Common', upTo: 150, color: '9fb0c8' }, { id: 'rare', name: 'Rare', upTo: 350, color: '4c9dff' },
  { id: 'epic', name: 'Epic', upTo: 800, color: 'b46bff' }, { id: 'legend', name: 'Legendary', upTo: Infinity, color: 'ffb52e' },
] as const;
export type RarityId = (typeof RARITY)[number]['id'];
export const rarityOf = (price: number): (typeof RARITY)[number] => RARITY.find((r) => price <= r.upTo)!;
