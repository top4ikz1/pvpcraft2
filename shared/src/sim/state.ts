/**
 * A player's full state in a duel, and the inputs that drive it. Shared by the server, the browser (training, bot
 * duels and prediction online) and the tests.
 */
import { BODY, DUEL, ITEMS, KITS, MOVE, SHIELD, SLOTS, type ItemId, type Kit, type KitId, type UseKind } from '../config/game.ts';
import type { Mover, MoveInput } from './physics.ts';

export interface DuelInput extends MoveInput {
  slot: number;
  /** Left click pressed this tick. */
  attack: boolean;
  /** Left mouse held (breaking a placed block). */
  attackHeld: boolean;
  /** Right mouse held (use or block). */
  use: boolean;
  /** F pressed this tick: swap the held item and the off-hand. */
  swap: boolean;
  /** The potion key pressed this tick (C6: throws a potion at your feet). */
  potion: boolean;
  /** Player index the client's crosshair was on when it swung, or -1 for a swing at air. */
  target: number;
  /** Server tick the client was showing when it swung (for lag compensation). */
  viewTick: number;
  /** The newest server tick the client had, as ticks past `viewTick` plus 1 (0 or none: not told). A shield is shown
   *  from the newest tick, without the wait that keeps the other player's walk smooth. */
  ahead?: number;
  /** The bridging button is held (BedWars, section 13): blocks go under your feet as you walk, and you can not fall. */
  bridge?: boolean;
}

export const IDLE: DuelInput = {
  forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, pitch: 0,
  slot: 0, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: 0,
};

export interface Stack {
  id: ItemId | null;
  n: number;
}

export interface PlayerState extends Mover {
  kit: KitId;
  health: number;
  alive: boolean;
  attackTicker: number; // ticks since the last swing or item switch
  hurtTime: number;
  invulnerableTime: number;
  lastHurt: number;
  slot: number;
  lastAttacker: number;
  lastAttackerTick: number;
  voidTicks: number;
  swingTick: number; // tick of the last swing, for the arm animation
  /** Spawn protection left, in ticks (section 13): hits do nothing until it runs out or this player attacks. */
  protectedTicks: number;
  // ---- items
  inv: Stack[];
  off: Stack;
  arrows: number;
  /** The main-hand item last tick; a different item resets the charge (Minecraft). */
  heldId: ItemId | null;
  /** What the player is using right now (shield up, bow drawn, eating). */
  using: UseKind;
  useOff: boolean;
  useTicks: number;
  /** Right mouse repeat delay (4 ticks). */
  useDelay: number;
  /** After a swing at air, no swing for 10 ticks. */
  missTime: number;
  shieldCd: number;
  windCd: number;
  potionCd: number;
  crystalCd: number;
  /** Pearls and the riptide trident. */
  pearlCd: number;
  // ---- healing
  absorption: number;
  regenTicks: number;
  /** Speed and strength potions: ticks left. */
  speedTicks: number;
  powerTicks: number;
  natRegen: number;
  // ---- sprint as the server knows it (sprint resets, docs/stage3/COMBAT.md)
  sprintServer: boolean;
  sprintSent: boolean;
  /** Off balance after a missed mace smash. */
  stagger: number;
  // ---- breaking a placed block
  mineX: number;
  mineY: number;
  mineZ: number;
  mineProg: number;
  mineDelay: number;
  /** Horizontal distance moved last tick (the sword sweep needs a near standstill). */
  moved: number;
}

/** `k`: the kit itself, when it is one somebody built (kit 'custom'). */
export function kitStacks(kit: KitId, k: Kit = KITS[kit]): { inv: Stack[]; off: Stack; arrows: number } {
  const inv: Stack[] = [];
  for (let i = 0; i < SLOTS; i++) {
    const s = k.hotbar[i];
    inv.push(s ? { id: s[0], n: s[1] } : { id: null, n: 0 });
  }
  return { inv, off: k.offhand ? { id: k.offhand[0], n: k.offhand[1] } : { id: null, n: 0 }, arrows: k.arrows };
}

export function spawnPlayer(kit: KitId, s: { x: number; y: number; z: number; yaw: number }, k: Kit = KITS[kit], health: number = BODY.maxHealth): PlayerState {
  const items = kitStacks(kit, k);
  return {
    x: s.x, y: s.y, z: s.z, vx: 0, vy: -MOVE.gravity * MOVE.verticalDrag, vz: 0, yaw: s.yaw, pitch: 0,
    onGround: true, sneaking: false, sprinting: false, hCollision: false, fallDistance: 0,
    jumpDelay: 0, sprintTrigger: 0, prevForward: false, armor: k.armor, fluid: 0, impulseY: NaN,
    kit, health, alive: true, attackTicker: 100, hurtTime: 0, invulnerableTime: 0, lastHurt: 0,
    slot: 0, lastAttacker: -1, lastAttackerTick: -9999, voidTicks: 0, swingTick: -100, protectedTicks: DUEL.spawnProtectTicks,
    inv: items.inv, off: items.off, arrows: items.arrows, heldId: items.inv[0]!.id,
    using: 'none', useOff: false, useTicks: 0, useDelay: 0, missTime: 0,
    shieldCd: 0, windCd: 0, potionCd: 0, crystalCd: 0, pearlCd: 0,
    absorption: 0, regenTicks: 0, speedTicks: 0, powerTicks: 0, natRegen: 0,
    sprintServer: false, sprintSent: false, stagger: 0,
    mineX: -1, mineY: -1, mineZ: -1, mineProg: 0, mineDelay: 0, moved: 0,
  };
}

export function clonePlayer(p: PlayerState): PlayerState {
  return { ...p, inv: p.inv.map((s) => ({ ...s })), off: { ...p.off } };
}

export function mainItem(p: PlayerState): ItemId | null {
  const s = p.inv[p.slot];
  return s && s.n > 0 ? s.id : null;
}

export function offItem(p: PlayerState): ItemId | null {
  return p.off.n > 0 ? p.off.id : null;
}

/** Is the shield up and blocking (5 ticks after raising, Minecraft)? `lead`: ticks it has been up longer on the player's
 *  own screen than here (the server hears about it late). */
export function blocking(p: PlayerState, lead = 0): boolean {
  return p.using === 'shield' && p.useTicks + lead >= SHIELD.raiseTicks;
}

/** The hand that holds the item in use. */
export function usedItem(p: PlayerState): ItemId | null {
  return p.useOff ? offItem(p) : mainItem(p);
}

/** Count of an item across the hotbar and the off-hand. */
export function countOf(p: PlayerState, id: ItemId): number {
  let n = p.off.id === id ? p.off.n : 0;
  for (const s of p.inv) if (s.id === id) n += s.n;
  return n;
}

/** Take one of an item (hotbar first, then the off-hand). Returns false when there is none. */
export function takeOne(p: PlayerState, id: ItemId): boolean {
  for (const s of [...p.inv, p.off]) {
    if (s.id === id && s.n > 0) {
      s.n--;
      if (s.n === 0 && ITEMS[id].stack > 1) s.id = null;
      return true;
    }
  }
  return false;
}
