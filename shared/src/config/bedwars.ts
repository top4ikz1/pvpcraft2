/**
 * BedWars Lite (spec sections 13, 14, 15): money, prices, upgrades, traps, beds and the clock, all of it here ("Put every
 * price and upgrade in the config file and tune with tests"). Quick has a tiny shop of eight things; Full has every ware,
 * swords and armor in more steps, traps and base upgrades. Everybody has the same prices and the same income.
 */
import type { ArmorCode } from './armor.ts';
import type { ItemId } from './game.ts';

const s = (seconds: number) => Math.round(seconds * 20);

export type Money = 'iron' | 'gold' | 'gem';
export const MONEY: Money[] = ['iron', 'gold', 'gem'];
export const MONEY_NAMES: Record<Money, string> = { iron: 'Iron', gold: 'Gold', gem: 'Gems' };
export type BedKind = 'quick' | 'full';

/** Money comes by itself to everybody, wherever they are (section 13: "Auto-collected currency"). */
export const INCOME = {
  /** Section 14: "iron every 1.5 s and gold every 8 s". */
  iron: s(1.5),
  gold: s(8),
  /** The base upgrade "Faster money": times as much, by step. */
  faster: [1, 1.5, 2],
  /** At the most this much of each: spending it is the game. */
  max: { iron: 250, gold: 99, gem: 50 } as Record<Money, number>,
} as const;

/** Gems lie in the middle (section 14: "rarer gems at the center"): the first ones come after `first`, then every `every`. */
export const GEMS: Record<BedKind, { first: number; every: number }> = {
  quick: { first: s(25), every: s(18) },
  full: { first: s(40), every: s(22) },
};
export const GEM_RADIUS = 1.4;

export const BEDS = {
  /** Holding the left mouse button on a bed this long breaks it. */
  breakTicks: s(1.2),
  /** Everybody comes back this long after being knocked out (section 14), while their bed stands. */
  back: s(5),
  /** This near to where your team starts you can shop, and traps and the healing base work. */
  base: 13,
  /** Placed blocks, in ticks to break, with any item in hand. */
  wool: s(0.8),
  tough: s(2.4),
  /** Nothing is built higher above, or lower below, the ground everybody starts on. */
  up: 14,
  down: 8,
} as const;

/** The clock: beds go at `sudden`; the ring starts at `ring` and is closed at `end` (section 13: about 8 and 15 minutes). */
export const BED_CLOCK: Record<BedKind, { sudden: number; ring: number; end: number }> = {
  quick: { sudden: s(360), ring: s(405), end: s(480) },
  full: { sudden: s(720), ring: s(780), end: s(900) },
};

export const TNT = {
  fuse: s(2),
  power: 2.6,
  /** One blast hurts at most this much after armor (the hard rule of section 6 allows 14). */
  maxDamage: 10,
  /** How much stronger it throws than it hurts. */
  push: 1.5,
  /** Placed blocks inside this radius go; tough ones only right next to it. Beds and the arena itself stay. */
  soft: 3.3,
  hard: 1.7,
} as const;

export const PEARL = { speed: 1.5, gravity: 0.03, drag: 0.99, damage: 2, cooldown: s(3), life: s(12) } as const;

/** Traps lie at your own base and go off once, for the first enemy who comes near. */
export const TRAPS = { slow: { ticks: s(4), speed: 0.65 }, alarm: { ticks: s(6) } } as const;

/** "Healing base": this much health, this often, at your own base. */
export const HEAL_BASE = { hp: 1, every: s(1.5) } as const;

/** Swords and armor go in steps; each kind of game has its own ladder. The first of each is what you start with. */
export const SWORDS: Record<BedKind, { id: ItemId; price?: [Money, number] }[]> = {
  quick: [{ id: 'wood_sword' }, { id: 'iron_sword', price: ['gold', 4] }, { id: 'diamond_sword', price: ['gem', 3] }],
  full: [{ id: 'wood_sword' }, { id: 'stone_sword', price: ['iron', 20] }, { id: 'iron_sword', price: ['gold', 6] }, { id: 'diamond_sword', price: ['gem', 4] }],
};
/** Leather in the team's color on top always; better leggings and boots under it. */
export const ARMORS: Record<BedKind, { id: ArmorCode; name: string; price?: [Money, number] }[]> = {
  quick: [{ id: 'llll', name: 'Leather Armor' }, { id: 'llii', name: 'Iron Armor', price: ['gold', 6] }, { id: 'lldd', name: 'Diamond Armor', price: ['gem', 4] }],
  full: [{ id: 'llll', name: 'Leather Armor' }, { id: 'llcc', name: 'Chainmail Armor', price: ['iron', 30] }, { id: 'llii', name: 'Iron Armor', price: ['gold', 9] }, { id: 'lldd', name: 'Diamond Armor', price: ['gem', 6] }],
};

export type WareId = 'wool' | 'sword' | 'armor' | 'bow' | 'arrows' | 'apple' | 'wind' | 'tnt' | 'tough' | 'potion' | 'pearl' | 'alarm' | 'slow' | 'money' | 'sharp' | 'guard' | 'heal';
export type WareGroup = 'gear' | 'trap' | 'base';
export interface Ware {
  id: WareId;
  name: string;
  /** What it does, in one short line. */
  what: string;
  group: WareGroup;
  /** One price, or one for every step (sword and armor take theirs from the ladders above). */
  price: [Money, number][];
  /** What lands in your hotbar. */
  give?: [ItemId, number];
  /** Also in the tiny shop of Quick. */
  quick: boolean;
}

export const WARES: Ware[] = [
  { id: 'wool', name: 'Blocks', what: '16 wool, to bridge and to cover your bed', group: 'gear', price: [['iron', 8]], give: ['wool', 16], quick: true },
  { id: 'sword', name: 'Better sword', what: 'You keep it when you are knocked out', group: 'gear', price: [], quick: true },
  { id: 'armor', name: 'Better armor', what: 'You keep it when you are knocked out', group: 'gear', price: [], quick: true },
  { id: 'bow', name: 'Bow', what: 'With 6 arrows. You keep the bow', group: 'gear', price: [['gold', 5]], give: ['bow', 1], quick: true },
  { id: 'arrows', name: 'Arrows', what: '6 arrows', group: 'gear', price: [['gold', 2]], quick: true },
  { id: 'apple', name: 'Golden Apple', what: 'Heals, and 2 extra hearts', group: 'gear', price: [['gold', 3]], give: ['golden_apple', 1], quick: true },
  { id: 'wind', name: 'Wind Charges', what: '2 of them: jump high, or push', group: 'gear', price: [['iron', 24]], give: ['wind_charge', 2], quick: true },
  { id: 'tnt', name: 'TNT', what: 'Goes off after 2 s. Blows blocks away, never beds', group: 'gear', price: [['gold', 4]], give: ['tnt', 1], quick: true },
  { id: 'tough', name: 'Stone Bricks', what: '8 blocks that take three times as long to break', group: 'gear', price: [['iron', 30]], give: ['tough', 8], quick: false },
  { id: 'potion', name: 'Healing Potion', what: '3 hearts at once', group: 'gear', price: [['gold', 3]], give: ['healing_potion', 1], quick: false },
  { id: 'pearl', name: 'Ender Pearl', what: 'Throw it: you land where it lands', group: 'gear', price: [['gem', 3]], give: ['pearl', 1], quick: false },
  { id: 'alarm', name: 'Alarm', what: 'Rings for your team when somebody comes to your base', group: 'trap', price: [['gem', 1]], quick: false },
  { id: 'slow', name: 'Slow trap', what: 'The first enemy at your base walks slowly for 4 s', group: 'trap', price: [['gem', 2]], quick: false },
  { id: 'money', name: 'Faster money', what: 'Iron and gold come faster for your team', group: 'base', price: [['gem', 3], ['gem', 5]], quick: false },
  { id: 'sharp', name: 'Sharper swords', what: '1 more damage for your whole team', group: 'base', price: [['gem', 6]], quick: false },
  { id: 'guard', name: 'Stronger armor', what: 'Your whole team takes 5% less', group: 'base', price: [['gem', 5]], quick: false },
  { id: 'heal', name: 'Healing base', what: 'Your team heals at your own base', group: 'base', price: [['gem', 3]], quick: false },
];
export const wareOf = (id: unknown): Ware | undefined => WARES.find((w) => w.id === id);
export const waresOf = (kind: BedKind): Ware[] => WARES.filter((w) => kind === 'full' || w.quick);
export const GROUP_NAMES: Record<WareGroup, string> = { gear: 'For you', trap: 'Traps', base: 'For your team' };
/** The first row of the shop until you star your own. */
export const SHOP_FAVS: WareId[] = ['wool', 'sword', 'armor', 'apple', 'bow', 'tnt'];
/** What "Sharper swords" and "Stronger armor" add. */
export const TEAM = { sharp: 1, guard: 0.05 } as const;

/** Which place in the hotbar a ware likes best (0 is the sword); another free one when that is taken. */
export const LIKES: Partial<Record<ItemId, number>> = { wool: 1, bow: 2, golden_apple: 3, tnt: 4, wind_charge: 5, tough: 5, pearl: 5, healing_potion: 5 };
