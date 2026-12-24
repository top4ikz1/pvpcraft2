/**
 * Every gameplay number lives here (spec section 6: "Put ALL numbers in one config file").
 * Minecraft Java Edition values (1.9+ combat) are listed with their sources in docs/stage3/COMBAT.md; the comments
 * below name the row. The weapon table is the spec's (section 6) and the kit details are section 8's, as the owner
 * confirmed them (docs/stage3/PLAN.md); both deliberately differ from Minecraft for balance.
 */

/** 12 since 2026-12-23: long matches with a goal (flags, beds), their items, coming back, up to four teams (stage 7).
 * 11 since 2026-12-23: matches of more than two, with sides, the closing ring and pickups (stage 6).
 * 10 since 2026-12-23: eleven arenas gone, eleven new ones with new blocks.
 * 9 since 2026-12-23: chat, parties, custom lobbies, watching, custom rules and the owner's tools (stage 5).
 * 7 since 2026-12-15: snapshots mark stood-in steps (net/feed.ts) and Ping/Pong carry both players' pings.
 * 6: Cinder Knoll, Glacier Flats and Frostforge rebuilt as one climate each (an older page has the old blocks, so it
 * is told to reload). 5: the six open arenas and the hit-to-pop crystal. */
export const PROTOCOL_VERSION = 13;

export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/** Player body (Minecraft Player dimensions). COMBAT.md: Movement. */
export const BODY = {
  width: 0.6,
  height: 1.8,
  sneakHeight: 1.5,
  eye: 1.62,
  sneakEye: 1.27,
  stepHeight: 0.6,
  maxHealth: 20,
} as const;

/** Per-tick movement (Minecraft LivingEntity.travel / Player.aiStep). COMBAT.md: Movement. */
export const MOVE = {
  walkSpeed: 0.1, // movement_speed attribute
  sprintMul: 1.3, // sprinting modifier +30%
  sneakMul: 0.3, // sneaking speed
  useItemMul: 0.2, // input while using an item (shield, bow, eating)
  inputScale: 0.98, // forward/strafe impulse
  blockSlip: 0.6, // default block friction
  iceSlip: 0.98, // ice
  airFriction: 0.91,
  airAccel: 0.02,
  airAccelSprint: 0.026,
  gravity: 0.08,
  verticalDrag: 0.98,
  jumpVelocity: 0.42,
  sprintJumpBoost: 0.2,
  jumpDelayTicks: 10, // noJumpDelay after a jump while holding Space
  doubleTapTicks: 7, // sprintTriggerTime window for double-tap W
  sprintImpulse: 0.8, // forward input needed to start or keep a sprint
  tinyVelocity: 0.003, // velocities below this snap to 0
  sneakEdgeStep: 0.05, // edge-sneak back-off step
  // In water and lava (1.9 EntityLivingBase): drag, push, sinking, swim-up.
  waterDrag: 0.8,
  lavaDrag: 0.5,
  fluidAccel: 0.02,
  fluidGravity: 0.02,
  fluidSwimUp: 0.04,
} as const;

/** Combat rules shared by every weapon (section 5, 6). COMBAT.md: Swings, crits and knockback. */
export const COMBAT = {
  chargeBase: 0.2, // damage x (0.2 + 0.8 x charge^2)
  chargeScale: 0.8,
  strongCharge: 0.9, // crit and sprint-knockback need charge > 0.9
  critMul: 1.5,
  /** Hard rule: no single hit takes a full-health player below 6 HP (conflict C4). */
  maxHitDamage: 14,
  immunityTicks: 10, // Minecraft invulnerableTime 20, half of it blocks equal/lower hits
  invulnerableTicks: 20,
  hurtTicks: 10, // red flash / tilt length
  baseKnockback: 0.4,
  sprintKnockback: 0.5,
  attackerSlowOnKnockbackHit: 0.6,
  sweepDamage: 1,
  sweepRadius: 1,
  /** A swing at air: no new swing for this long (Minecraft missTime). */
  missTicks: 10,
  /** Server tolerance for reach checks with lag compensation (blocks). */
  reachTolerance: 0.25,
  /** Furthest back the server rewinds targets for a hit (section 41: limited lag compensation). */
  maxRewindMs: 300, // 2026-12-15: 200 was too short for 80-100 ms ping plus a jittery link (hits seen on screen missed)
  fallSafeDistance: 3,
  voidDamage: 4,
  voidDamageEveryTicks: 10,
  lavaDamage: 4,
  /** Last-attacker credit window for void and fall kills. */
  killCreditTicks: 200,
  /** Block reach for placing, breaking and aiming items at blocks (block_interaction_range). */
  blockReach: 4.5,
  /** Right mouse repeats every 4 ticks while held (rightClickDelay). */
  useRepeatTicks: 4,
} as const;

// ------------------------------------------------------------------------------------------------ items

export type WeaponKind = 'sword' | 'axe' | 'spear' | 'mace' | 'trident' | 'stick' | 'fist';

export interface WeaponStats {
  name: string;
  kind: WeaponKind;
  damage: number;
  cooldownTicks: number;
  reach: number;
  sweep: boolean;
  /** Mining speed on planks (Minecraft tool speed; 1 = hand). */
  mine: number;
}

/** Section 6 table. Cooldowns: 0.6 s = 12 ticks, 1.0 s = 20, 0.8 s = 16, 1.1 s = 22. */
export const WEAPON_STATS: Record<Exclude<WeaponKind, 'fist'>, Omit<WeaponStats, 'name' | 'mine'>> = {
  sword: { kind: 'sword', damage: 7, cooldownTicks: 12, reach: 3, sweep: true },
  axe: { kind: 'axe', damage: 9, cooldownTicks: 20, reach: 3, sweep: false },
  spear: { kind: 'spear', damage: 6, cooldownTicks: 16, reach: 3.75, sweep: false },
  mace: { kind: 'mace', damage: 5, cooldownTicks: 22, reach: 3, sweep: false },
  // The kits of 2026-12-23: Minecraft's trident is slow and heavy; the knockback stick only pushes (SUMO).
  trident: { kind: 'trident', damage: 8, cooldownTicks: 20, reach: 3, sweep: false },
  stick: { kind: 'stick', damage: 1, cooldownTicks: 9, reach: 3, sweep: false },
};

/** Fist and any item that is not a weapon: Minecraft's empty hand (1 damage, attack speed 4). */
export const FIST: WeaponStats = { name: 'Fist', kind: 'fist', damage: 1, cooldownTicks: 5, reach: 3, sweep: false, mine: 1 };

/** Spear rules (section 6, COMBAT.md: Spear). */
export const SPEAR = {
  sprintBonus: 1.15,
  /** "Weaker up close": under Minecraft's 2-block minimum spear reach the hit does half damage. */
  closeRange: 2,
  closeMul: 0.5,
  /** Minecraft's spear jab only works at full charge. */
  needsFullCharge: true,
} as const;

/** Mace (section 6, COMBAT.md: Mace). */
export const MACE = {
  smashMinFall: 1.5,
  /** Bonus damage per block fallen: [blocks, per block] bands. */
  smashBands: [[3, 4], [5, 2], [Infinity, 1]] as [number, number][],
  /** "Fall smash, total hit capped at 12" (section 6). */
  maxHit: 12,
  /** A missed smash leaves you off balance (section 6: "must leave the attacker punishable"). */
  missStaggerTicks: 20,
  missMoveMul: 0.4,
  /** Others within this radius are pushed away and up a little (matches of more than two; W-Mace). */
  shockRadius: 2.5,
  shockPush: 0.7,
  shockUp: 0.4,
} as const;

/** Shield (COMBAT.md: Shield rows). */
export const SHIELD = {
  raiseTicks: 5,
  /** Section 6: an axe disables a shield for 3 s (Minecraft: 5 s). */
  axeDisableTicks: 60,
} as const;

/** Bow (C-Bow, W-Arrow; damage from section 6). */
export const BOW = {
  fullDrawTicks: 20,
  minPower: 0.1,
  speed: 3,
  spread: 0.0172275,
  minDamage: 3,
  maxDamage: 8,
  arrowGravity: 0.05,
  arrowDrag: 0.99,
  arrowHitInflate: 0.3,
  arrowKnockback: 0.4,
  pickupRadius: 1,
} as const;

/** Wind charge (W-Wind, W-Expl). */
export const WIND = {
  cooldownTicks: 10,
  speed: 1.5,
  directDamage: 1,
  power: 1.2, // reach 2 x power = 2.4 blocks
  knockbackMul: 1.22,
  lifeTicks: 100,
  hitInflate: 0.3,
} as const;

/** Golden apple (W-Apple, W-Regen). */
export const APPLE = {
  eatTicks: 32,
  regenTicks: 100,
  regenEvery: 25, // Regeneration II
  absorption: 4,
} as const;

/** Healing potion (section 8: 6 HP, 3 s cooldown; splash falloff from W-Splash). */
export const POTION = {
  heal: 6,
  cooldownTicks: 60,
  radius: 4,
} as const;

/** SMP Simple's "slow Minecraft-like regeneration": 1 HP every 4 s (W-Hunger). */
export const NATURAL_REGEN_TICKS = 80;

/** Crystal Lite (owner's answers 2026-12-05; blast from W-Expl, W-Crystal). */
export const CRYSTAL = {
  /**
   * No reload (owner 2026-12-15: "place your crystal everywhere, like an actual crystal, no reload, but balanced"):
   * a crystal can be set again after the normal right-click repeat (0.2 s). Balanced instead by the count, two
   * standing at once and a smaller blast (below).
   */
  cooldownTicks: 0,
  /** Crystals at the start of every round; each one set uses one up, and they come back one by one (KITS.crystal). */
  perRound: 10,
  /** Standing crystals each player can have; one more takes the place of their oldest (it goes without a blast). */
  maxStanding: 2,
  /** One blast hurts at most this much (after armor): three are needed for a kill from full health, not two. */
  maxDamage: 9,
  /**
   * Radius 5 (owner 2026-12-09, "pop costs you a little"): after iron armor the full 14 (the cap of every hit) at 1 to
   * 2 blocks, 8.6 at 3, 4.2 at 4, nothing from 5. Everyone close is hurt, whoever popped it too.
   */
  power: 2.5,
  /** The box a swing or an arrow must reach: Minecraft's end crystal, 2 x 2 x 2 standing on its block. */
  boxHalf: 1,
  boxHeight: 2,
} as const;

/** The kits of 2026-12-23 (docs/kits/PLAN.md). */
export const TRIDENT = {
  /** Drawn back this long before it can fly (Minecraft: 10). */
  holdTicks: 10,
  speed: 2.5,
  damage: 8,
  gravity: 0.05,
  drag: 0.99,
  knockback: 0.4,
  /** Loyalty: after it hit something, or this long in the air, it turns round and flies back, through anything. */
  stayTicks: 8,
  airTicks: 40,
  backSpeed: 1.5,
  catchRadius: 1.6,
} as const;
export const RIPTIDE = {
  /** How fast it throws you where you look, at least this much of it upwards from the ground. */
  speed: 1.75,
  lift: 0.42,
  cooldownTicks: 100,
  /** While it carries you, whoever is this close is rammed, once. */
  ramTicks: 14,
  ramRadius: 0.55,
  ramDamage: 5,
  ramPush: 0.7,
} as const;
export const FIREBALL = {
  speed: 1.15,
  cooldownTicks: 12,
  lifeTicks: 80,
  directDamage: 1.5,
  power: 2.1,
  /** One blast hurts at most this much, and its thrower only this share: it is there to fly with. */
  maxDamage: 4,
  own: 0.3,
  push: 1.5,
  /** Placed blocks this near go. */
  soft: 2.2,
} as const;
/** The TNT cart: an arrow or another blast sets it off; a hit with the hand takes it away without one. */
export const CART = { power: 3, maxDamage: 11, maxStanding: 2, boxHalf: 0.5, boxHeight: 0.85 } as const;
/** The totem of undying, held in either hand: instead of dying you stand there with this, once. */
export const TOTEM = { health: 6, absorption: 8, regenTicks: 100 } as const;
/** Sumo: hits push and hurt nobody. After `calm` ticks every push gets stronger (`grow` more each second, up to `most`), so
 *  that no round goes on for ever between two who both hold the middle. */
export const SUMO = { base: 0.55, sprint: 0.55, calm: 400, grow: 0.05, most: 3 } as const;

/** Blocks and water (W-Break, W-Planks, W-Water). */
export const BLOCKS = {
  hardness: 2, // oak planks
  harvestDiv: 30,
  nextBlockDelay: 6,
  waterTickEvery: 5,
  waterReach: 7,
} as const;

export type ItemId =
  | 'diamond_sword' | 'netherite_sword' | 'diamond_axe' | 'netherite_axe' | 'diamond_spear' | 'mace'
  | 'shield' | 'bow' | 'golden_apple' | 'healing_potion' | 'planks' | 'water_bucket' | 'bucket' | 'wind_charge'
  | 'crystal'
  // First only in BedWars (section 15): swords in steps, building blocks, the pearl and TNT.
  | 'wood_sword' | 'stone_sword' | 'iron_sword' | 'wool' | 'tough' | 'pearl' | 'tnt'
  // The kits of 2026-12-23.
  | 'totem' | 'trident' | 'riptide' | 'fireball' | 'cart' | 'stick';

export type UseKind = 'none' | 'shield' | 'bow' | 'eat' | 'place' | 'bucket' | 'throw' | 'potion' | 'crystal' | 'pearl' | 'tnt' | 'trident' | 'riptide' | 'fireball' | 'cart';

export interface ItemDef {
  name: string;
  /** Sprite under /assets/items/. */
  sprite: string;
  weapon: WeaponKind | null;
  use: UseKind;
  stack: number;
  /** Its own damage, when it is not the weapon's (the first steps of a BedWars sword). */
  dmg?: number;
}

const W = (name: string, sprite: string, weapon: WeaponKind, dmg?: number): ItemDef => ({ name, sprite, weapon, use: 'none', stack: 1, ...(dmg ? { dmg } : {}) });

export const ITEMS: Record<ItemId, ItemDef> = {
  diamond_sword: W('Diamond Sword', 'sword', 'sword'),
  netherite_sword: W('Netherite Sword', 'sword-netherite', 'sword'),
  diamond_axe: W('Diamond Axe', 'axe', 'axe'),
  netherite_axe: W('Netherite Axe', 'axe-netherite', 'axe'),
  diamond_spear: W('Diamond Spear', 'spear', 'spear'),
  mace: W('Mace', 'mace', 'mace'),
  shield: { name: 'Shield', sprite: 'shield', weapon: null, use: 'shield', stack: 1 },
  bow: { name: 'Bow', sprite: 'bow', weapon: null, use: 'bow', stack: 1 },
  golden_apple: { name: 'Golden Apple', sprite: 'golden-apple', weapon: null, use: 'eat', stack: 64 },
  healing_potion: { name: 'Healing Potion', sprite: 'healing-potion', weapon: null, use: 'potion', stack: 64 },
  planks: { name: 'Oak Planks', sprite: 'planks', weapon: null, use: 'place', stack: 64 },
  water_bucket: { name: 'Water Bucket', sprite: 'water-bucket', weapon: null, use: 'bucket', stack: 1 },
  bucket: { name: 'Bucket', sprite: 'bucket', weapon: null, use: 'bucket', stack: 1 },
  wind_charge: { name: 'Wind Charge', sprite: 'wind-charge', weapon: null, use: 'throw', stack: 64 },
  crystal: { name: 'Crystal', sprite: 'crystal', weapon: null, use: 'crystal', stack: 64 },
  wood_sword: W('Wooden Sword', 'sword-wood', 'sword', 4),
  stone_sword: W('Stone Sword', 'sword-stone', 'sword', 5),
  iron_sword: W('Iron Sword', 'sword-iron', 'sword', 6),
  wool: { name: 'Wool', sprite: 'wool', weapon: null, use: 'place', stack: 64 },
  tough: { name: 'Stone Bricks', sprite: 'tough', weapon: null, use: 'place', stack: 64 },
  pearl: { name: 'Ender Pearl', sprite: 'pearl', weapon: null, use: 'pearl', stack: 16 },
  tnt: { name: 'TNT', sprite: 'tnt', weapon: null, use: 'tnt', stack: 16 },
  totem: { name: 'Totem of Undying', sprite: 'totem', weapon: null, use: 'none', stack: 1 },
  trident: { ...W('Trident', 'trident', 'trident'), use: 'trident' },
  riptide: { ...W('Riptide Trident', 'riptide', 'trident'), use: 'riptide' },
  fireball: { name: 'Fireball', sprite: 'fireball', weapon: null, use: 'fireball', stack: 16 },
  cart: { name: 'TNT Cart', sprite: 'cart', weapon: null, use: 'cart', stack: 16 },
  stick: W('Knockback Stick', 'stick', 'stick'),
};

/** Item ids by number, for the network (index 0 = empty). Never reorder: append only. */
export const ITEM_LIST: (ItemId | null)[] = [
  null, 'diamond_sword', 'netherite_sword', 'diamond_axe', 'netherite_axe', 'diamond_spear', 'mace', 'shield', 'bow',
  'golden_apple', 'healing_potion', 'planks', 'water_bucket', 'bucket', 'wind_charge', 'crystal',
  'wood_sword', 'stone_sword', 'iron_sword', 'wool', 'tough', 'pearl', 'tnt', 'totem', 'trident', 'riptide', 'fireball', 'cart', 'stick',
];

/** Mining speed of a held item on planks (W-Break, W-Axe): diamond axe 8, netherite axe 9, anything else 1. */
export function mineSpeed(id: ItemId | null): number {
  return id === 'diamond_axe' ? 8 : id === 'netherite_axe' ? 9 : 1;
}

export function weaponStats(id: ItemId | null): WeaponStats {
  const def = id ? ITEMS[id] : null;
  if (!def || !def.weapon || def.weapon === 'fist') return FIST;
  return { name: def.name, ...WEAPON_STATS[def.weapon], mine: mineSpeed(id), ...(def.dmg ? { damage: def.dmg } : {}) };
}

// ------------------------------------------------------------------------------------------------ armor and kits

export type ArmorId = 'iron' | 'medium' | 'netherite' | 'cloth' | 'chain' | 'diamond';
/** Section 8 (iron, medium) and the owner's NethOP Lite answer (netherite, 2026-12-05). */
export const ARMOR: Record<ArmorId, { name: string; reduction: number; speedMul: number; knockbackResist: number }> = {
  iron: { name: 'Iron armor', reduction: 0.2, speedMul: 1, knockbackResist: 0 },
  medium: { name: 'Medium armor', reduction: 0.16, speedMul: 1.05, knockbackResist: 0 },
  netherite: { name: 'Netherite armor', reduction: 0.24, speedMul: 1, knockbackResist: 0.4 },
  // BedWars, in steps.
  cloth: { name: 'Cloth armor', reduction: 0.06, speedMul: 1, knockbackResist: 0 },
  chain: { name: 'Chain armor', reduction: 0.13, speedMul: 1, knockbackResist: 0 },
  diamond: { name: 'Diamond armor', reduction: 0.27, speedMul: 1, knockbackResist: 0 },
};
/** Armor by number, for the network. Append only. */
export const ARMOR_LIST: ArmorId[] = ['iron', 'medium', 'netherite', 'cloth', 'chain', 'diamond'];

/** 'bed' is what everybody starts with in BedWars; it is not a kit to pick (KIT_ORDER). */
export type KitId = 'sword' | 'axe_shield' | 'mace_spear' | 'uhc' | 'pot' | 'smp' | 'crystal' | 'nethop' | 'speed' | 'sumo' | 'bow' | 'trident' | 'fireball' | 'cart' | 'bed';
export type Healing = 'none' | 'apples' | 'potions' | 'apples_regen' | 'apples_potions';

export interface Kit {
  id: KitId;
  name: string;
  short: string;
  /** 6 slots max (section 7). [item, count] */
  hotbar: ([ItemId, number] | null)[];
  offhand: [ItemId, number] | null;
  arrows: number;
  armor: ArmorId;
  healing: Healing;
  naturalRegen: boolean;
  /** Casual only: no tier, never ranked (sections 7, 36). */
  casual: boolean;
  /** The healing rule shown on the kit preview (section 9). */
  rule: string;
  /** Main ui icon. */
  icon: string;
  /** Things that come back by themselves: one every so many ticks, up to `max` ('arrow': for the bow). */
  refill?: { id: ItemId | 'arrow'; every: number; max: number }[];
  /** Faster legs and higher jumps, as from potions that never run out. */
  speed?: number;
  jump?: number;
  /** Sumo: hits only push, and only one against one, on arenas made for it. */
  push?: boolean;
}

export const KITS: Record<KitId, Kit> = {
  sword: {
    id: 'sword', name: 'Sword', short: 'Sword', icon: 'sword',
    hotbar: [['diamond_sword', 1], null, null, null, null, null], offhand: null, arrows: 0,
    armor: 'iron', healing: 'none', naturalRegen: false, casual: false,
    rule: 'Diamond sword and iron armor. No healing during a round.',
  },
  axe_shield: {
    id: 'axe_shield', name: 'Axe and Shield', short: 'Axe', icon: 'axe',
    hotbar: [['diamond_axe', 1], ['diamond_sword', 1], null, null, null, null], offhand: ['shield', 1], arrows: 0,
    armor: 'iron', healing: 'none', naturalRegen: false, casual: false,
    rule: 'Axe, sword, shield in the off-hand, iron armor. No healing during a round.',
  },
  mace_spear: {
    id: 'mace_spear', name: 'Mace', short: 'Mace', icon: 'mace',
    hotbar: [['diamond_spear', 1], ['mace', 1], ['pearl', 2], null, null, null], offhand: ['wind_charge', 6], arrows: 0,
    armor: 'medium', healing: 'none', naturalRegen: false, casual: false, refill: [{ id: 'wind_charge', every: 100, max: 6 }],
    rule: 'Mace, spear, 2 ender pearls, and 6 wind charges that come back one by one: fly up, smash down, again. Medium armor, no healing.',
  },
  uhc: {
    id: 'uhc', name: 'UHC', short: 'UHC', icon: 'bow',
    hotbar: [['diamond_sword', 1], ['diamond_axe', 1], ['bow', 1], ['golden_apple', 3], ['planks', 32], ['water_bucket', 1]],
    offhand: ['shield', 1], arrows: 8,
    armor: 'iron', healing: 'apples', naturalRegen: false, casual: false,
    rule: 'Healing from golden apples only. No natural regeneration.',
  },
  pot: {
    id: 'pot', name: 'Pot', short: 'Pot', icon: 'potion', speed: 1.15,
    hotbar: [['diamond_sword', 1], ['healing_potion', 7], null, null, null, null], offhand: null, arrows: 0,
    armor: 'iron', healing: 'potions', naturalRegen: false, casual: false,
    rule: 'Speed, and 7 healing potions of 6 HP. One key throws one at your feet; 3 s between potions.',
  },
  smp: {
    id: 'smp', name: 'SMP', short: 'SMP', icon: 'apple',
    hotbar: [['netherite_sword', 1], ['netherite_axe', 1], ['golden_apple', 3], ['wind_charge', 3], ['pearl', 2], null],
    offhand: ['shield', 1], arrows: 0,
    armor: 'netherite', healing: 'apples_regen', naturalRegen: true, casual: false,
    rule: 'Sword, axe and shield, 3 golden apples, wind charges and 2 ender pearls. Slow natural regeneration: 1 HP every 4 s.',
  },
  crystal: {
    id: 'crystal', name: 'Crystal', short: 'Crystal', icon: 'crystal',
    hotbar: [['netherite_sword', 1], ['crystal', 10], ['pearl', 3], ['golden_apple', 3], null, null], offhand: ['totem', 1], arrows: 0,
    armor: 'netherite', healing: 'apples', naturalRegen: false, casual: true, refill: [{ id: 'crystal', every: 60, max: 10 }],
    rule: 'Hold the crystals: right mouse sets one on any block, left mouse makes it explode. It hurts everyone close, you too. Pearls, golden apples, and a totem that saves you once.',
  },
  nethop: {
    id: 'nethop', name: 'Netherite', short: 'Netherite', icon: 'netherite',
    hotbar: [['netherite_sword', 1], ['golden_apple', 3], ['healing_potion', 6], null, null, null], offhand: ['totem', 1], arrows: 0,
    armor: 'netherite', healing: 'apples_potions', naturalRegen: false, casual: true,
    rule: 'Netherite, 3 golden apples, 6 healing potions, and a totem in your other hand that saves you once.',
  },
  speed: {
    id: 'speed', name: 'Speed', short: 'Speed', icon: 'bolt', speed: 1.4, jump: 1.16,
    hotbar: [['diamond_sword', 1], ['golden_apple', 1], null, null, null, null], offhand: null, arrows: 0,
    armor: 'iron', healing: 'apples', naturalRegen: false, casual: true,
    rule: 'Diamond sword, 40% faster legs and higher jumps. One golden apple.',
  },
  sumo: {
    id: 'sumo', name: 'Sumo', short: 'Sumo', icon: 'hand', push: true,
    hotbar: [['stick', 1], null, null, null, null, null], offhand: null, arrows: 0,
    armor: 'cloth', healing: 'none', naturalRegen: false, casual: true,
    rule: 'A knockback stick on a small round arena. Nothing hurts: push them off before they push you. After 20 s every push gets stronger.',
  },
  bow: {
    id: 'bow', name: 'Bow', short: 'Bow', icon: 'bow',
    hotbar: [['bow', 1], ['stone_sword', 1], ['wind_charge', 3], null, null, null], offhand: null, arrows: 12,
    armor: 'medium', healing: 'none', naturalRegen: false, casual: true, refill: [{ id: 'arrow', every: 30, max: 12 }, { id: 'wind_charge', every: 140, max: 3 }],
    rule: 'A bow whose arrows come back, a stone sword for when they reach you, and wind charges to get away.',
  },
  trident: {
    id: 'trident', name: 'Trident', short: 'Trident', icon: 'send',
    hotbar: [['trident', 1], ['riptide', 1], ['golden_apple', 1], null, null, null], offhand: null, arrows: 0,
    armor: 'iron', healing: 'apples', naturalRegen: false, casual: true,
    rule: 'Hold right mouse and let go: the trident flies, hits, and comes back to you. The blue one throws you instead, and rams whoever is in the way.',
  },
  fireball: {
    id: 'fireball', name: 'Fireball', short: 'Fireball', icon: 'fire',
    hotbar: [['diamond_sword', 1], ['fireball', 3], ['wool', 32], ['tnt', 2], null, null], offhand: null, arrows: 0,
    armor: 'iron', healing: 'none', naturalRegen: false, casual: true, refill: [{ id: 'fireball', every: 70, max: 3 }, { id: 'tnt', every: 240, max: 2 }],
    rule: 'Fireballs blow them away, or you into the air when you throw one at your feet. Wool to build with, TNT to take it down.',
  },
  cart: {
    id: 'cart', name: 'Cart', short: 'Cart', icon: 'target',
    hotbar: [['diamond_sword', 1], ['bow', 1], ['cart', 4], ['golden_apple', 2], null, null], offhand: ['shield', 1], arrows: 10,
    armor: 'iron', healing: 'apples', naturalRegen: false, casual: true, refill: [{ id: 'cart', every: 100, max: 4 }, { id: 'arrow', every: 60, max: 10 }],
    rule: 'Set a TNT cart next to them and shoot it with your bow. A hit with the hand takes a cart away without a blast.',
  },
  bed: {
    id: 'bed', name: 'BedWars', short: 'Beds', icon: 'block',
    hotbar: [['wood_sword', 1], null, null, null, null, null], offhand: null, arrows: 0,
    armor: 'cloth', healing: 'apples_regen', naturalRegen: true, casual: true,
    rule: 'Wooden sword and cloth armor. Buy the rest: money comes by itself. Slow natural regeneration: 1 HP every 4 s.',
  },
};

/** As every list shows them: two rows of seven, the classic ones first. */
export const KIT_ORDER: KitId[] = ['sword', 'axe_shield', 'mace_spear', 'uhc', 'pot', 'smp', 'nethop', 'crystal', 'speed', 'sumo', 'bow', 'trident', 'fireball', 'cart'];
/** The ones for matches of more than two: Sumo is one against one. */
export const CROWD_KITS: KitId[] = KIT_ORDER.filter((k) => !KITS[k].push);

/** Every kit by number, for the network. Append only. */
export const KIT_LIST: KitId[] = ['sword', 'axe_shield', 'mace_spear', 'uhc', 'pot', 'smp', 'crystal', 'nethop', 'bed', 'speed', 'sumo', 'bow', 'trident', 'fireball', 'cart'];

/** A kit a player can pick. */
export function isKit(k: unknown): k is KitId {
  return (KIT_ORDER as unknown[]).includes(k);
}
/** Any kit a match can be played with, BedWars' own too. */
export const anyKit = (k: unknown): k is KitId => (KIT_LIST as unknown[]).includes(k);

/** Round flow (section 13). */
export const DUEL = {
  roundsToWin: 3,
  countdownTicks: 100, // 5 s, movement locked
  roundEndTicks: 60, // round result banner
  matchEndTicks: 20,
  /** Spawn protection ends the moment you attack (section 13), or after this long. */
  spawnProtectTicks: 60,
  voidY: -24,
} as const;

/** Online (section 41). */
export const NET = {
  inputBatchTicks: 2, // 10 messages a second while playing
  idleBatchTicks: 4, // 5 a second while standing still
  interpMinMs: 70,
  interpMaxMs: 200,
  reconnectGraceMs: 30_000,
  matchIdleShutdownMs: 60_000,
  pingEveryMs: 2000,
  maxInputsQueued: 40, // 2 s: a burst after a freeze is caught up, not dropped (net/inputs.ts)
  snapshotEveryTicks: 1,
} as const;

/** Matchmaking (sections 16, 19, 20). */
export const QUEUE = {
  botOfferMs: 15_000,
  switchWindowMs: 5_000,
  /** Quick Duel map vote (section 16's 10 s timer, random when nobody votes; a vote since 2026-12-21). */
  voteMs: 10_000,
} as const;

/** Bots (sections 19, 34): 4 skill levels. */
/**
 * The four bot levels (sections 19 and 34: "human-like reaction delay and aim"). Reworked 2026-12-07: the owner found
 * even Easy too hard, as if it had no delay, and not like a real player (tools/bots/measure.ts measures all of this).
 *
 * - reactMs, reactSdMs: reaction time to something new (you step into reach, raise a shield, start eating), mean and
 *   spread, from when it happens to when the bot acts. People: about 200 ms (very quick) to 450 ms (a new player).
 * - seeTicks: how late the bot sees where you are (ticks of 50 ms); predict: how much it leads a moving target (0..1).
 * - thinkTicks: ticks between its decisions (where to walk, which way to strafe); a person does not change their
 *   mind 20 times a second.
 * - aimGain, aimMomentum, aimMaxDeg: how the crosshair follows its target (share of the gap closed a tick, how much
 *   speed it keeps, so quick turns overshoot a little, and the fastest turn a tick). aimErrDeg: how far its aim
 *   wanders off the target; tremorDeg: small shake; hitKickDeg: how far a hit taken knocks its aim off.
 * - waitCharge, chargeSd: the charge it waits for before a swing (mean, spread); spam: chance a tick of clicking early.
 * - reachSlack: how much it misjudges reach (swings from too far and misses).
 * - sprintUse, hop: chance it sprints in, or hops in (a new player's habit); strafe, strafeHold: chance it strafes
 *   and for how long (ticks) before changing; wtap: sprint resets after a swing; crit: jumping for crits.
 * - block, items: how readily it uses the shield and its items; healAt: health at which it backs off to heal.
 * - hesitate: chance a decision is a short pause; recoverTicks: how long a hit taken throws it off.
 */
export const BOT_LEVELS = [
  {
    name: 'Easy', reactMs: 480, reactSdMs: 90, seeTicks: 5, predict: 0.15, thinkTicks: 8,
    aimGain: 0.2, aimMomentum: 0.35, aimMaxDeg: 11, aimErrDeg: 8, tremorDeg: 1.4, hitKickDeg: 14,
    waitCharge: 0.6, chargeSd: 0.18, spam: 0.04, reachSlack: 0.6,
    sprintUse: 0.55, hop: 0.25, strafe: 0.12, strafeHold: [24, 50], wtap: 0, crit: 0,
    block: 0.1, items: 0.35, healAt: 5, hesitate: 0.14, recoverTicks: 10,
  },
  {
    name: 'Normal', reactMs: 360, reactSdMs: 75, seeTicks: 4, predict: 0.35, thinkTicks: 6,
    aimGain: 0.28, aimMomentum: 0.3, aimMaxDeg: 15, aimErrDeg: 6.5, tremorDeg: 1, hitKickDeg: 9,
    waitCharge: 0.72, chargeSd: 0.14, spam: 0.02, reachSlack: 0.3,
    sprintUse: 0.75, hop: 0.08, strafe: 0.35, strafeHold: [16, 36], wtap: 0.15, crit: 0.1,
    block: 0.3, items: 0.6, healAt: 7, hesitate: 0.04, recoverTicks: 7,
  },
  {
    name: 'Hard', reactMs: 285, reactSdMs: 50, seeTicks: 3, predict: 0.5, thinkTicks: 5,
    aimGain: 0.38, aimMomentum: 0.25, aimMaxDeg: 21, aimErrDeg: 4.4, tremorDeg: 0.7, hitKickDeg: 6,
    waitCharge: 0.87, chargeSd: 0.07, spam: 0, reachSlack: 0.15,
    sprintUse: 1, hop: 0, strafe: 0.65, strafeHold: [10, 28], wtap: 0.6, crit: 0.3,
    block: 0.5, items: 0.85, healAt: 8, hesitate: 0.015, recoverTicks: 5,
  },
  {
    name: 'Expert', reactMs: 205, reactSdMs: 40, seeTicks: 3, predict: 0.85, thinkTicks: 4,
    aimGain: 0.46, aimMomentum: 0.22, aimMaxDeg: 27, aimErrDeg: 2.6, tremorDeg: 0.5, hitKickDeg: 4,
    waitCharge: 0.95, chargeSd: 0.05, spam: 0, reachSlack: 0.08,
    sprintUse: 1, hop: 0, strafe: 0.8, strafeHold: [7, 22], wtap: 0.85, crit: 0.45,
    block: 0.65, items: 1, healAt: 9, hesitate: 0, recoverTicks: 4,
  },
] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
