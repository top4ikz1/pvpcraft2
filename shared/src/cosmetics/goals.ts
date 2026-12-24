/**
 * Goals that earn rare items by playing (spec section 22: rare items name exactly how to earn them; owner 2026-12-10:
 * "more things that u can unlock"). Each goal is one number from a player's own record reaching a target. The server
 * keeps the record and decides what counts; the browser reads the same numbers to show how far along you are.
 */
import { ITEMS, KITS, KIT_ORDER, type ItemId, type KitId } from '../config/game.ts';

export type StatKey =
  | 'duels' | 'wins' | 'played' | 'streak' | 'botwins' | 'expert' | 'bots' | 'hits' | 'crits' | 'damage' | 'combo' | 'combop'
  | 'sprint' | 'blocked' | 'broken' | 'smashes' | 'arrows' | 'blasts' | 'sweeps' | 'flawless' | 'maps' | 'lessons' | 'tutorial'
  | `kit:${KitId}`;

export interface Need {
  stat: StatKey;
  n: number;
}

/** Every number the goals read, by key. Missing means 0. */
export type Progress = Partial<Record<StatKey, number>>;

/** Score each lesson asks for (section 12); the lessons themselves are in client/src/game/coach.ts. */
export const LESSON_GOALS: Record<string, number> = {
  'sword-wtap': 6, 'axe-break': 4, 'mace-smash': 3, 'uhc-bow': 4, 'pot-timing': 24, 'smp-round': 8, 'crystal-blast': 3, 'nethop-hard': 1,
  'speed-chase': 10, 'sumo-round': 1, 'bow-range': 5, 'trident-throw': 4, 'fireball-aim': 4, 'cart-boom': 3,
};

/** The kits a goal can be worked on with, or [] when any kit will do. */
export function kitsFor(stat: StatKey): KitId[] {
  if (stat.startsWith('kit:')) return [stat.slice(4) as KitId];
  const has = (ok: (id: ItemId) => boolean) => KIT_ORDER.filter((k) => [...KITS[k].hotbar, KITS[k].offhand].some((s) => s && ok(s[0])));
  switch (stat) {
    case 'smashes': return has((id) => id === 'mace');
    case 'arrows': return has((id) => id === 'bow');
    case 'blasts': return has((id) => id === 'crystal' || id === 'fireball' || id === 'cart');
    case 'broken': return has((id) => ITEMS[id].weapon === 'axe');
    case 'blocked': return has((id) => id === 'shield');
    default: return [];
  }
}

const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** The goal in words, shown on the item. */
export function goalText(stat: StatKey, n: number): string {
  if (stat.startsWith('kit:')) return `Win ${num(n)} ${KITS[stat.slice(4) as KitId].name} duels. Bots count.`;
  switch (stat as Exclude<StatKey, `kit:${KitId}`>) {
    case 'duels': return `Play ${num(n)} duels. Bots count.`;
    case 'wins': return n === 1 ? 'Win a duel against a person.' : `Win ${num(n)} duels against people.`;
    case 'played': return `Play ${num(n)} duels against people.`;
    case 'streak': return `Win ${num(n)} duels in a row against people.`;
    case 'botwins': return n === 1 ? 'Beat a bot in a duel.' : `Win ${num(n)} bot duels.`;
    case 'expert': return n === 1 ? 'Beat an Expert bot.' : `Beat Expert bots ${num(n)} times.`;
    case 'bots': return n >= 12 ? 'Beat every named bot once.' : `Beat ${num(n)} different named bots.`;
    case 'hits': return `Land ${num(n)} hits.`;
    case 'crits': return `Land ${num(n)} critical hits.`;
    case 'damage': return `Deal ${num(n)} damage in total.`;
    case 'combo': return `Land a ${num(n)}-hit combo.`;
    case 'combop': return `Land a ${num(n)}-hit combo against a person.`;
    case 'sprint': return `Land ${num(n)} sprint hits.`;
    case 'blocked': return `Block ${num(n)} hits with a shield.`;
    case 'broken': return `Knock down ${num(n)} shields with an axe.`;
    case 'smashes': return `Land ${num(n)} mace smashes.`;
    case 'arrows': return `Hit with ${num(n)} arrows.`;
    case 'blasts': return `Hit with ${num(n)} blasts: crystals, fireballs, TNT carts.`;
    case 'sweeps': return n === 1 ? 'Win a duel without losing a round. Hard and Expert bots count.' : `Win ${num(n)} duels without losing a round. Hard and Expert bots count.`;
    case 'flawless': return n === 1 ? 'Win a duel without taking damage. Hard and Expert bots count.' : `Win ${num(n)} duels without taking damage. Hard and Expert bots count.`;
    case 'maps': return `Play on ${num(n)} different arenas.`;
    case 'lessons': return n >= Object.keys(LESSON_GOALS).length ? 'Meet the goal of every lesson.' : n === 1 ? 'Meet the goal of a lesson.' : `Meet the goal of ${num(n)} lessons.`;
    case 'tutorial': return 'Finish the tutorial.';
  }
}
