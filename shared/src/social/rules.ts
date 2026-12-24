/**
 * The rules of a match of your own (sections 16, 28, 30; owner 2026-12-23: "for custom lobbies make it so u can choose,
 * pick, ANYTHING out of the whole game everything custom"): every number and switch of the fight, and a kit built from any
 * item in the game. Whatever comes over the network goes through cleanRules, so nothing outside these limits ever counts.
 */
import { ITEMS, ITEM_LIST, SLOTS, type ItemId, type Kit } from '../config/game.ts';
import { NO_ARMOR, armorName, cleanArmor, type ArmorCode } from '../config/armor.ts';
import { MODES, type ModeId } from '../config/modes.ts';

export type Slot = [ItemId, number] | null;
/** A kit somebody built: what is in the hotbar, the off-hand and on the body, and how they move with it. */
export interface OwnKit {
  name: string;
  /** Its picture in lists: an item. */
  icon: ItemId;
  hotbar: Slot[];
  off: Slot;
  arrows: number;
  armor: ArmorCode;
}

export interface DuelRules {
  /** Rounds to win (flags in Capture the Flag). */
  firstTo: number;
  /** Full health, in HP (a heart is 2). */
  health: number;
  damage: number;
  knockback: number;
  /** How long the charge of a weapon takes: 1 as in Minecraft, 0 no waiting at all. */
  wait: number;
  reach: number;
  gravity: number;
  speed: number;
  jump: number;
  /** Health that comes back by itself: -1 as the kit has it, else HP every 4 seconds. */
  heal: number;
  /** Minutes until the arena shrinks: -1 as the mode has it, 0 never. */
  shrink: number;
  fall: boolean;
  crits: boolean;
  /** Hits only push, and the edge is the end (Sumo). */
  push: boolean;
  endless: boolean;
  quick: boolean;
  friendly: boolean;
  /** Apples, health and wind charges lie on the arena, the same for everybody. */
  pickups: boolean;
  /** What can be broken: what players placed, the whole arena, or nothing (and nothing can be placed). */
  build: 'placed' | 'all' | 'none';
  /** The sky: as each player likes it, or this for everybody. */
  sky: 'own' | 'day' | 'sunset' | 'night';
  /** The kit is one of their own. */
  own?: OwnKit;
}
export type NumRule = 'firstTo' | 'health' | 'damage' | 'knockback' | 'wait' | 'reach' | 'gravity' | 'speed' | 'jump' | 'heal' | 'shrink';
export type SwitchRule = 'fall' | 'crits' | 'push' | 'endless' | 'quick' | 'friendly' | 'pickups';

export const NORMAL_RULES: DuelRules = {
  firstTo: 3, health: 20, damage: 1, knockback: 1, wait: 1, reach: 1, gravity: 1, speed: 1, jump: 1, heal: -1, shrink: -1,
  fall: true, crits: true, push: false, endless: false, quick: false, friendly: false, pickups: false, build: 'placed', sky: 'own',
};
/** The least, the most and the step of every number. */
export const RULE_RANGE: Record<NumRule, readonly [number, number, number]> = {
  firstTo: [1, 10, 1], health: [2, 100, 2], damage: [0, 5, 0.25], knockback: [0, 5, 0.25], wait: [0, 2, 0.1], reach: [0.5, 2, 0.1], gravity: [0.1, 3, 0.1], speed: [0.25, 3, 0.05],
  jump: [0.5, 3, 0.1], heal: [-1, 20, 1], shrink: [-1, 10, 1],
};
export const BUILD_RULES = ['placed', 'all', 'none'] as const;
export const SKY_RULES = ['own', 'day', 'sunset', 'night'] as const;
const NUMS = Object.keys(RULE_RANGE) as NumRule[], SWITCHES: SwitchRule[] = ['fall', 'crits', 'push', 'endless', 'quick', 'friendly', 'pickups'];

const cleanSlot = (v: unknown): Slot => {
  if (!Array.isArray(v) || !ITEM_LIST.includes(v[0] as ItemId) || !v[0]) return null;
  const id = v[0] as ItemId, n = Math.floor(Number(v[1]) || 1);
  return [id, Math.max(1, Math.min(ITEMS[id].stack > 1 ? 99 : 1, n))];
};
export const KIT_NAME_MAX = 18;
export const cleanKitName = (v: unknown): string => [...String(v ?? '').replace(/[^\p{L}\p{N} '!?.+-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, KIT_NAME_MAX).join('') || 'My kit';
export function cleanOwnKit(v: unknown): OwnKit | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>, bar = Array.isArray(o['hotbar']) ? o['hotbar'] : [];
  const hotbar = Array.from({ length: SLOTS }, (_, i) => cleanSlot(bar[i])), off = cleanSlot(o['off']), first = hotbar.find((s) => !!s) ?? off;
  return {
    name: cleanKitName(o['name']), icon: ITEM_LIST.includes(o['icon'] as ItemId) && o['icon'] ? (o['icon'] as ItemId) : first?.[0] ?? 'diamond_sword',
    hotbar, off, arrows: Math.max(0, Math.min(200, Math.floor(Number(o['arrows']) || 0))), armor: cleanArmor(o['armor'] ?? NO_ARMOR),
  };
}
/** The kit of these rules as the simulation takes it. */
export function asKit(o: OwnKit): Kit {
  const eats = [...o.hotbar, o.off].some((s) => s && (s[0] === 'golden_apple' || s[0] === 'god_apple')), pots = [...o.hotbar, o.off].some((s) => s?.[0] === 'healing_potion');
  return {
    id: 'custom', name: o.name, short: o.name, icon: 'chest', hotbar: o.hotbar, offhand: o.off, arrows: o.arrows, armor: o.armor,
    healing: eats && pots ? 'apples_potions' : eats ? 'apples' : pots ? 'potions' : 'none', naturalRegen: false, casual: true, rule: `${armorName(o.armor)}. A kit somebody built.`,
  };
}

export function cleanRules(r: unknown): DuelRules {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>, out = { ...NORMAL_RULES };
  for (const k of NUMS) {
    const [lo, hi, step] = RULE_RANGE[k], v = o[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(lo, Math.min(hi, Math.round(Math.round((v - lo) / step) * step * 100 + lo * 100) / 100));
  }
  for (const k of SWITCHES) if (typeof o[k] === 'boolean') out[k] = o[k];
  if ((BUILD_RULES as readonly unknown[]).includes(o['build'])) out.build = o['build'] as DuelRules['build'];
  if ((SKY_RULES as readonly unknown[]).includes(o['sky'])) out.sky = o['sky'] as DuelRules['sky'];
  const own = cleanOwnKit(o['own']);
  if (own) out.own = own;
  return out;
}
/** Which rules are not the normal ones (rounds and the sky do not change the fight itself). */
export const changedRules = (r: DuelRules): (keyof DuelRules)[] => (Object.keys(NORMAL_RULES) as (keyof DuelRules)[]).filter((k) => k !== 'firstTo' && k !== 'sky' && k !== 'pickups' && r[k] !== NORMAL_RULES[k]);
/** The fight itself is changed (not just the number of rounds). */
export const changedFight = (r: DuelRules): boolean => !!r.own || r.pickups || changedRules(r).length > 0;
/** Only a normal match, to as many rounds as its mode has or more, counts for records, unlocks and later ratings. */
export const countsFor = (r: DuelRules, mode: ModeId = 'duel'): boolean => r.firstTo >= MODES[mode].firstTo && !r.own && !changedRules(r).length && (!r.pickups || !!MODES[mode].goal);
