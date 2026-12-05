/**
 * Every gameplay number lives here (spec section 6: "Put ALL numbers in one config file").
 * Movement and combat values are Minecraft Java Edition's (1.9+ combat); sources are in docs/stage2/NUMBERS.md.
 * The weapon table is the spec's (section 6), which deliberately differs from Minecraft for balance.
 */

export const PROTOCOL_VERSION = 3;

export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/** Player body (Minecraft Player dimensions). */
export const BODY = {
  width: 0.6,
  height: 1.8,
  sneakHeight: 1.5,
  eye: 1.62,
  sneakEye: 1.27,
  stepHeight: 0.6,
  maxHealth: 20,
} as const;

/** Per-tick movement (Minecraft LivingEntity.travel / Player.aiStep). */
export const MOVE = {
  walkSpeed: 0.1, // movement_speed attribute
  sprintMul: 1.3, // sprinting modifier +30%
  sneakMul: 0.3, // sneaking speed
  inputScale: 0.98, // forward/strafe impulse
  blockSlip: 0.6, // default block friction
  airFriction: 0.91,
  airAccel: 0.02,
  airAccelSprint: 0.026,
  gravity: 0.08,
  verticalDrag: 0.98,
  jumpVelocity: 0.42,
  sprintJumpBoost: 0.2,
  jumpDelayTicks: 10, // noJumpDelay after a jump while holding Space
  doubleTapTicks: 7, // sprintTriggerTime window for double-tap W
  tinyVelocity: 0.003, // velocities below this snap to 0
  sneakEdgeStep: 0.05, // edge-sneak back-off step
} as const;

/** Combat rules shared by every weapon (section 5, 6). */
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
  /** Server tolerance for reach checks with lag compensation (blocks). */
  reachTolerance: 0.25,
  /** Furthest back the server rewinds targets for a hit (section 41: limited lag compensation). */
  maxRewindMs: 200,
  fallSafeDistance: 3,
  voidDamage: 4,
  voidDamageEveryTicks: 10,
  /** Last-attacker credit window for void and fall kills. */
  killCreditTicks: 200,
} as const;

export type WeaponId = 'diamond_sword';

export interface WeaponStats {
  name: string;
  damage: number;
  cooldownTicks: number;
  reach: number;
  sweep: boolean;
}

/** Section 6 table. Cooldown 0.6 s = 12 ticks. */
export const WEAPONS: Record<WeaponId, WeaponStats> = {
  diamond_sword: { name: 'Diamond Sword', damage: 7, cooldownTicks: 12, reach: 3, sweep: true },
};

/** Fist: Minecraft's empty hand (1 damage, attack speed 4). */
export const FIST: WeaponStats = { name: 'Fist', damage: 1, cooldownTicks: 5, reach: 3, sweep: false };

export type ArmorId = 'iron';
/** Section 8 default, confirmed by the owner 2026-12-04: iron blocks a flat 20%. */
export const ARMOR: Record<ArmorId, { name: string; reduction: number; speedMul: number }> = {
  iron: { name: 'Iron armor', reduction: 0.2, speedMul: 1 },
};

export type KitId = 'sword';
export interface Kit {
  id: KitId;
  name: string;
  hotbar: (WeaponId | null)[]; // 6 slots max (section 7)
  armor: ArmorId;
  healing: 'none';
  rule: string;
}

export const KITS: Record<KitId, Kit> = {
  sword: {
    id: 'sword',
    name: 'Sword',
    hotbar: ['diamond_sword', null, null, null, null, null],
    armor: 'iron',
    healing: 'none',
    rule: 'Diamond sword and iron armor. No healing during a round.',
  },
};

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
  interpDelayMs: 100,
  reconnectGraceMs: 30_000,
  matchIdleShutdownMs: 60_000,
  pingEveryMs: 2000,
  maxInputsQueued: 8,
  snapshotEveryTicks: 1,
} as const;

/** Matchmaking (sections 19, 20). */
export const QUEUE = {
  botOfferMs: 15_000,
  switchWindowMs: 5_000,
} as const;

/** Bots (sections 19, 34): 4 skill levels. */
export const BOT_LEVELS = [
  { name: 'Easy', reactionTicks: 7, aimJitterDeg: 9, aimSpeedDeg: 9, waitCharge: 0.55, strafe: 0.3, wtap: 0, crit: 0, missChance: 0.35 },
  { name: 'Normal', reactionTicks: 5, aimJitterDeg: 5, aimSpeedDeg: 14, waitCharge: 0.8, strafe: 0.55, wtap: 0.2, crit: 0.1, missChance: 0.2 },
  { name: 'Hard', reactionTicks: 4, aimJitterDeg: 3, aimSpeedDeg: 20, waitCharge: 0.92, strafe: 0.75, wtap: 0.6, crit: 0.3, missChance: 0.1 },
  { name: 'Expert', reactionTicks: 3, aimJitterDeg: 2, aimSpeedDeg: 26, waitCharge: 0.95, strafe: 0.9, wtap: 0.9, crit: 0.45, missChance: 0.05 },
] as const;
