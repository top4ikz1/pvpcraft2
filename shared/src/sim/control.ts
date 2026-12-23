/**
 * What one player's own controls do in a tick, before anything touches the other player: hotbar and F, raising the
 * shield, drawing the bow, eating, aiming items at blocks, swinging, breaking a placed block, and then moving.
 * The server runs it inside Duel.step; the browser runs the same code to predict its own player online, so both
 * agree on timers, slowdowns and counts. What it decides about the world (a hit, a placed block, a thrown charge) is
 * returned as intents; only the duel applies those.
 */
import {
  APPLE, BLOCKS, BOW, COMBAT, CRYSTAL, ITEMS, MACE, POTION, SHIELD, SPEAR, WIND, mineSpeed, weaponStats,
  type ItemId,
} from '../config/game.ts';
import { Block, isPlant, isSolidBlock, type World } from '../world/world.ts';
import { eyeHeight, lookVector, moveWithCollision, stepMovement, type StepResult } from './physics.ts';
import { NO_TWEAK, type Tweak } from './mods.ts';
import { rayCell, type BlockHit } from './ray.ts';
import { countOf, mainItem, offItem, takeOne, type DuelInput, type PlayerState } from './state.ts';

export interface Intents {
  /** A swing happened (arm animation, sound). */
  swing: boolean;
  /** The swing claims a hit on this player index (checked by the duel), or -1. */
  target: number;
  /** Charge at the moment of the swing (before it resets). */
  charge: number;
  /** The swing was a mace smash attempt (falling 1.5 blocks or more). */
  smash: boolean;
  /** The swing could knock back as a sprint hit (as the server knows the sprint). */
  sprintHit: boolean;
  /** Fall distance and ground state at the swing (for crits). */
  fall: number;
  air: boolean;
  /** A placed block finished breaking. */
  broke: BlockHit | null;
  /** Bow released with this power (0 = no arrow). */
  shot: number;
  /** Right mouse aimed a block or water at a face. */
  place: BlockHit | null;
  bucket: BlockHit | null;
  crystal: BlockHit | null;
  wind: boolean;
  potion: boolean;
  /** Finished eating a golden apple. */
  ate: boolean;
}

export function noIntents(): Intents {
  return {
    swing: false, target: -1, charge: 0, smash: false, sprintHit: false, fall: 0, air: false, broke: null, shot: 0,
    place: null, bucket: null, crystal: null, wind: false, potion: false, ate: false,
  };
}

/** Attack strength 0..1 (Player.getAttackStrengthScale with the usual half-tick offset). */
export function charge(p: PlayerState, cooldownTicks: number): number {
  return Math.max(0, Math.min(1, (p.attackTicker + 0.5) / cooldownTicks));
}

/** Bow power from draw ticks (C-Bow): u = t / 20, (u^2 + 2u) / 3, at most 1. */
export function bowPower(ticks: number): number {
  const u = ticks / BOW.fullDrawTicks;
  return Math.min(1, (u * u + u * 2) / 3);
}

/** Section 6: 3 to 8 damage by draw. */
export function arrowDamage(power: number): number {
  const t = Math.max(0, Math.min(1, (power - BOW.minPower) / (1 - BOW.minPower)));
  return Math.round((BOW.minDamage + (BOW.maxDamage - BOW.minDamage) * t) * 100) / 100;
}

/** The block (or placed water) a player aims at within block reach. */
export function aimBlock(w: World, p: PlayerState, pred: (x: number, y: number, z: number) => boolean): BlockHit | null {
  const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
  return rayCell(w, p.x, p.y + eyeHeight(p), p.z, dx, dy, dz, COMBAT.blockReach, pred);
}

const solidAt = (w: World) => (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z));

function stopUsing(p: PlayerState): void {
  p.using = 'none';
  p.useTicks = 0;
  p.useOff = false;
}

/**
 * The player's own controls for one tick (no movement yet). `tick` is the duel tick (for the arm animation).
 * Inputs are already in p.yaw / p.pitch order: the look is taken from the input.
 */
/** `aimsAtCrystal` says whether the player's look reaches a standing crystal (a swing at it is not a swing at air). */
export function control(w: World, p: PlayerState, inp: DuelInput, locked: boolean, tick: number, aimsAtCrystal: (p: PlayerState) => boolean = () => false, tw: Tweak = NO_TWEAK): Intents {
  // The owner's tools: no waiting between uses, and items that never run out (what a use takes is put back).
  if (tw.quick) Object.assign(p, { useDelay: 0, missTime: 0, shieldCd: 0, windCd: 0, potionCd: 0, crystalCd: 0, stagger: 0, mineDelay: 0, attackTicker: 100 });
  if (!tw.endless) return play(w, p, inp, locked || tw.paused, tick, aimsAtCrystal);
  const had = [...p.inv, p.off].map((s) => ({ s, id: s.id, n: s.n })), arrows = p.arrows;
  const out = play(w, p, inp, locked || tw.paused, tick, aimsAtCrystal);
  for (const { s, id, n } of had) if (id && s.n < n) Object.assign(s, { id, n });
  p.arrows = Math.max(p.arrows, arrows);
  return out;
}

function play(w: World, p: PlayerState, inp: DuelInput, locked: boolean, tick: number, aimsAtCrystal: (p: PlayerState) => boolean): Intents {
  const out = noIntents();
  // The attack timer counts every tick; a swing or an item change sets it back to 0 (Player.tick).
  p.attackTicker++;
  for (const k of ['useDelay', 'missTime', 'shieldCd', 'windCd', 'potionCd', 'crystalCd', 'stagger', 'mineDelay'] as const) {
    if (p[k] > 0) p[k]--;
  }
  p.yaw = inp.yaw;
  p.pitch = Math.max(-90, Math.min(90, inp.pitch));

  // Hotbar and F (allowed during the countdown, as in Minecraft's pre-round freeze).
  const slot = Math.max(0, Math.min(5, inp.slot | 0));
  if (slot !== p.slot) {
    p.slot = slot;
    if (p.using !== 'none' && !p.useOff) stopUsing(p);
  }
  if (inp.swap && p.alive) {
    const a = p.inv[p.slot]!;
    p.inv[p.slot] = p.off;
    p.off = a;
    if (p.using !== 'none') stopUsing(p);
  }
  const main = mainItem(p);
  if (main !== p.heldId) {
    // Switching to another item resets the charge (C-Player).
    p.attackTicker = 0;
    p.heldId = main;
  }
  if (!p.alive || locked) {
    stopUsing(p);
    p.mineProg = 0;
    return out;
  }

  // ---- right mouse: use or block (main hand first, then the off-hand, as Minecraft does)
  if (p.using !== 'none') {
    const still = p.useOff ? offItem(p) : main;
    const kind = still ? ITEMS[still].use : 'none';
    if (!inp.use || kind !== p.using || (p.using === 'shield' && p.shieldCd > 0)) {
      if (p.using === 'bow' && kind === 'bow' && !inp.use) {
        const power = bowPower(p.useTicks);
        if (power >= BOW.minPower && p.arrows > 0) {
          p.arrows--;
          out.shot = power;
          p.protectedTicks = 0;
        }
      }
      stopUsing(p);
    } else {
      p.useTicks++;
      if (p.using === 'eat' && p.useTicks >= APPLE.eatTicks) {
        if (takeOne(p, 'golden_apple')) out.ate = true;
        stopUsing(p);
      }
    }
  } else if (inp.use && p.useDelay === 0 && p.stagger === 0) {
    tryUse(w, p, out);
  }

  // The potion key throws one at your feet from any slot (section 7, C6).
  if (inp.potion && p.potionCd === 0 && p.stagger === 0 && countOf(p, 'healing_potion') > 0) {
    takeOne(p, 'healing_potion');
    p.potionCd = POTION.cooldownTicks;
    out.potion = true;
  }

  // ---- left mouse: swing
  const ws = weaponStats(main);
  if (inp.attack && p.using === 'none' && p.missTime === 0 && p.stagger === 0) {
    const ch = charge(p, ws.cooldownTicks);
    const spearTooEarly = ws.kind === 'spear' && SPEAR.needsFullCharge && ch < 1;
    if (!spearTooEarly) {
      out.swing = true;
      out.charge = ch;
      out.target = inp.target;
      out.fall = p.fallDistance;
      out.air = !p.onGround && p.fluid === 0;
      out.smash = ws.kind === 'mace' && p.fallDistance >= MACE.smashMinFall;
      out.sprintHit = ch > COMBAT.strongCharge && p.sprintServer && ws.kind !== 'spear';
      p.swingTick = tick;
      p.protectedTicks = 0; // spawn protection ends the moment you attack (section 13)
      if (inp.target >= 0) {
        p.attackTicker = 0;
        if (out.sprintHit) {
          // The attacker's own side of a sprint hit (C-Player): slow down and stop sprinting. The server's record of
          // the sprint ends only if the hit lands (the duel does that).
          p.vx *= COMBAT.attackerSlowOnKnockbackHit;
          p.vz *= COMBAT.attackerSlowOnKnockbackHit;
          p.sprinting = false;
        }
      } else if (aimsAtCrystal(p)) {
        p.attackTicker = 0; // hitting a crystal uses up the charge, as hitting a player does (Minecraft)
      } else if (!aimBlock(w, p, solidAt(w))) {
        // A swing at air (C-MC): the charge resets and no swing for 10 ticks.
        p.attackTicker = 0;
        p.missTime = COMBAT.missTicks;
      }
    }
  }

  // ---- left mouse held on a block a player placed: break it (W-Break)
  const aim = inp.attackHeld && p.using === 'none' && p.stagger === 0 && p.mineDelay === 0 ? aimBlock(w, p, solidAt(w)) : null;
  if (aim && w.isPlaced(aim.x, aim.y, aim.z)) {
    if (aim.x !== p.mineX || aim.y !== p.mineY || aim.z !== p.mineZ) {
      p.mineX = aim.x;
      p.mineY = aim.y;
      p.mineZ = aim.z;
      p.mineProg = 0;
    }
    p.mineProg += mineSpeed(main) / BLOCKS.hardness / BLOCKS.harvestDiv;
    if ((tick - p.swingTick) >= 5) p.swingTick = tick;
    if (p.mineProg >= 1 - 1e-9) {
      out.broke = aim;
      p.mineProg = 0;
      p.mineX = p.mineY = p.mineZ = -1;
      p.mineDelay = BLOCKS.nextBlockDelay;
    }
  } else {
    p.mineProg = 0;
    p.mineX = p.mineY = p.mineZ = -1;
  }
  return out;
}

/** Right mouse with nothing in use: start using, or fire a one-shot item. */
function tryUse(w: World, p: PlayerState, out: Intents): void {
  for (const off of [false, true]) {
    const id: ItemId | null = off ? offItem(p) : mainItem(p);
    if (!id) continue;
    const kind = ITEMS[id].use;
    switch (kind) {
      case 'shield':
        if (p.shieldCd > 0) return;
        p.using = 'shield';
        p.useOff = off;
        p.useTicks = 0;
        return;
      case 'bow':
        if (p.arrows <= 0) return;
        p.using = 'bow';
        p.useOff = off;
        p.useTicks = 0;
        return;
      case 'eat':
        p.using = 'eat';
        p.useOff = off;
        p.useTicks = 0;
        p.useDelay = COMBAT.useRepeatTicks;
        return;
      case 'place': {
        const hit = aimBlock(w, p, solidAtOrWater(w));
        if (!hit) continue; // nothing aimed at: the off-hand gets a turn (Minecraft passes)
        out.place = hit;
        p.useDelay = COMBAT.useRepeatTicks;
        return;
      }
      case 'bucket': {
        const full = id === 'water_bucket';
        const hit = full ? aimBlock(w, p, solidAtOrWater(w)) : aimBlock(w, p, placedSource(w));
        if (!hit) continue;
        out.bucket = hit;
        p.useDelay = COMBAT.useRepeatTicks;
        return;
      }
      case 'throw':
        if (p.windCd > 0) return;
        if (!takeOne(p, 'wind_charge')) return;
        p.windCd = WIND.cooldownTicks;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        out.wind = true;
        return;
      case 'crystal': {
        if (p.crystalCd > 0) return;
        // Any block, any face (owner 2026-12-15): the crystal stands on top of the aimed block when there is room
        // above it; aimed at a wall, it stands on the floor in front of that wall. Grass and flowers are not in the way.
        const hit = aimBlock(w, p, solidAt(w));
        if (!hit) return;
        const open = (b: number) => b === Block.Air || isPlant(b);
        const room = (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z)) && open(w.get(x, y + 1, z)) && open(w.get(x, y + 2, z));
        let at: BlockHit | null = room(hit.x, hit.y, hit.z) ? hit : null;
        if (!at && hit.ny === 0) {
          const fx = hit.x + hit.nx, fz = hit.z + hit.nz;
          for (const fy of [hit.y - 1, hit.y - 2]) {
            if (room(fx, fy, fz)) {
              at = { ...hit, x: fx, y: fy, z: fz, nx: 0, ny: 1, nz: 0 };
              break;
            }
          }
        }
        if (!at || !takeOne(p, 'crystal')) return;
        out.crystal = at;
        p.crystalCd = CRYSTAL.cooldownTicks;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        return;
      }
      case 'potion':
        if (p.potionCd > 0 || !takeOne(p, 'healing_potion')) return;
        p.potionCd = POTION.cooldownTicks;
        p.useDelay = COMBAT.useRepeatTicks;
        out.potion = true;
        return;
      default:
        break; // a weapon: the off-hand gets a turn
    }
  }
}

function solidAtOrWater(w: World) {
  return (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z));
}
function placedSource(w: World) {
  return (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z)) || (w.get(x, y, z) === Block.Water && w.isPlaced(x, y, z) && w.waterAt(x, y, z) === 8);
}

/** Movement after the controls, with the slowdowns they cause, and the sprint packet rule. */
export function moveSelf(w: World, p: PlayerState, inp: DuelInput, locked: boolean, tw: Tweak = NO_TWEAK): StepResult {
  if (tw.paused) return { fallDamage: 0, jumped: false, splashed: false };
  if (tw.fly || tw.noclip) return fly(w, p, inp, tw);
  const mul = p.using !== 'none' ? 0.2 : p.stagger > 0 ? MACE.missMoveMul : 1;
  const x0 = p.x, z0 = p.z;
  const r = stepMovement(w, p, inp, locked, { inputMul: mul, speed: tw.speed, jump: tw.jump, gravity: tw.gravity });
  p.moved = Math.hypot(p.x - x0, p.z - z0);
  // The server only hears about a sprint when it starts or stops on the player's side (C-Client): that is why a
  // sprint reset needs W-tapping or S-tapping, and why holding the sprint key alone does not reset it.
  if (p.sprinting !== p.sprintSent) {
    p.sprintSent = p.sprinting;
    p.sprintServer = p.sprinting;
  }
  return r;
}

/** Flying (owner's tool): Space up, sneak down, sprint faster; with noclip straight through blocks. */
function fly(w: World, p: PlayerState, inp: DuelInput, tw: Tweak): StepResult {
  const r = (p.yaw * Math.PI) / 180, sn = Math.sin(r), cs = Math.cos(r), l = Math.max(1, Math.hypot(inp.forward, inp.strafe));
  const sp = 0.5 * tw.speed * (inp.sprintKey ? 1.9 : 1), f = (inp.forward / l) * sp, s = (inp.strafe / l) * sp;
  const up = ((inp.jump ? 1 : 0) - (inp.sneak ? 1 : 0)) * 0.42 * tw.speed;
  p.vx += (s * cs - f * sn - p.vx) * 0.4;
  p.vz += (f * cs + s * sn - p.vz) * 0.4;
  p.vy += (up - p.vy) * 0.5;
  Object.assign(p, { sneaking: false, onGround: false, sprinting: inp.sprintKey && inp.forward > 0 });
  const x0 = p.x, z0 = p.z;
  if (tw.noclip) {
    p.x += p.vx;
    p.y += p.vy;
    p.z += p.vz;
  } else moveWithCollision(w, p, p.vx, p.vy, p.vz);
  p.x = Math.max(-16, Math.min(w.sx + 16, p.x));
  p.y = Math.max(-8, Math.min(w.sy + 60, p.y));
  p.z = Math.max(-16, Math.min(w.sz + 16, p.z));
  Object.assign(p, { fallDistance: 0, impulseY: NaN, fluid: 0, hCollision: false, moved: Math.hypot(p.x - x0, p.z - z0), sprintServer: p.sprinting, sprintSent: p.sprinting });
  return { fallDamage: 0, jumped: false, splashed: false };
}

/** Shield disabled by an axe (section 6: 3 s). */
export function disableShield(p: PlayerState): void {
  p.shieldCd = SHIELD.axeDisableTicks;
  if (p.using === 'shield') stopUsing(p);
}
