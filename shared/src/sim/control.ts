/**
 * What one player's own controls do in a tick, before anything touches the other player: hotbar and F, raising the
 * shield, drawing the bow, eating, aiming items at blocks, swinging, breaking a placed block, and then moving.
 * The server runs it inside Duel.step; the browser runs the same code to predict its own player online, so both
 * agree on timers, slowdowns and counts. What it decides about the world (a hit, a placed block, a thrown charge) is
 * returned as intents; only the duel applies those.
 */
import {
  APPLE, BLOCKS, BODY, BOW, COMBAT, CRYSTAL, DRINK, FIREBALL, ITEMS, MACE, POTION, RIPTIDE, SHIELD, SLOTS, TRIDENT, SPEAR, WEB, WIND, mineSpeed, weaponStats,
  type ItemId,
} from '../config/game.ts';
import { PEARL } from '../config/bedwars.ts';
import { Block, isAimable, isPlant, isReplaceable, isSolidBlock, type World } from '../world/world.ts';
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
  /** Threw an ender pearl; set TNT down at this face. */
  pearl: boolean;
  tnt: BlockHit | null;
  /** Let the trident fly; threw a fireball; the riptide trident threw me; set a TNT cart on this block. */
  throws: boolean;
  fireball: boolean;
  dash: boolean;
  cart: BlockHit | null;
  /** `place` came from the bridging button: any blocks they carry will do. */
  bridged: boolean;
  potion: boolean;
  /** Finished eating or drinking this. */
  ate: ItemId | null;
  /** Threw a snowball. */
  snowball: boolean;
}

export function noIntents(): Intents {
  return {
    swing: false, target: -1, charge: 0, smash: false, sprintHit: false, fall: 0, air: false, broke: null, shot: 0,
    place: null, bucket: null, crystal: null, wind: false, pearl: false, tnt: null, throws: false, fireball: false, dash: false, cart: null, bridged: false, potion: false, ate: null, snowball: false,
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

const solidAt = (w: World) => (x: number, y: number, z: number) => isAimable(w.get(x, y, z));
/** Ticks to eat or drink it. */
export const eatTicks = (id: ItemId | null): number => (id === 'speed_potion' || id === 'strength_potion' ? DRINK.ticks : APPLE.eatTicks);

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
  if (tw.quick) Object.assign(p, { useDelay: 0, missTime: 0, shieldCd: 0, windCd: 0, potionCd: 0, crystalCd: 0, pearlCd: 0, stagger: 0, mineDelay: 0, attackTicker: 100 });
  if (!tw.endless) return play(w, p, inp, locked || tw.paused, tick, aimsAtCrystal, tw);
  const had = [...p.inv, p.off].map((s) => ({ s, id: s.id, n: s.n })), arrows = p.arrows;
  const out = play(w, p, inp, locked || tw.paused, tick, aimsAtCrystal, tw);
  for (const { s, id, n } of had) if (id && s.n < n) Object.assign(s, { id, n });
  p.arrows = Math.max(p.arrows, arrows);
  return out;
}

function play(w: World, p: PlayerState, inp: DuelInput, locked: boolean, tick: number, aimsAtCrystal: (p: PlayerState) => boolean, tw: Tweak): Intents {
  const out = noIntents();
  // The attack timer counts every tick; a swing or an item change sets it back to 0 (Player.tick).
  p.attackTicker++;
  for (const k of ['useDelay', 'missTime', 'shieldCd', 'windCd', 'potionCd', 'crystalCd', 'pearlCd', 'stagger', 'mineDelay', 'speedTicks', 'powerTicks'] as const) {
    if (p[k] > 0) p[k]--;
  }
  p.yaw = inp.yaw;
  p.pitch = Math.max(-90, Math.min(90, inp.pitch));

  // Hotbar and F (allowed during the countdown, as in Minecraft's pre-round freeze).
  const slot = Math.max(0, Math.min(SLOTS - 1, inp.slot | 0));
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
      if (p.using === 'trident' && kind === 'trident' && !inp.use && p.useTicks >= TRIDENT.holdTicks && takeOne(p, 'trident')) {
        out.throws = true;
        p.protectedTicks = 0;
      }
      stopUsing(p);
    } else {
      p.useTicks++;
      if (p.using === 'eat' && still && p.useTicks >= eatTicks(still)) {
        if (takeOne(p, still)) out.ate = still;
        stopUsing(p);
      }
    }
  } else if (inp.use && p.useDelay === 0 && p.stagger === 0) {
    tryUse(w, p, out, tw);
  }
  // The bridging button (BedWars): the next cell to stand on, in the direction they walk.
  if (tw.bridge && inp.bridge && !out.place && p.using === 'none' && p.useDelay === 0) {
    const c = bridgeCell(w, p, inp);
    if (c && [...p.inv, p.off].some((s) => s.n > 0 && s.id && ITEMS[s.id].use === 'place')) {
      out.place = { ...c, nx: 0, ny: 1, nz: 0, t: 0 };
      out.bridged = true;
      p.useDelay = 3;
    }
  }

  // The potion key throws one at your feet from any slot (section 7, C6).
  if (inp.potion && p.potionCd === 0 && p.stagger === 0 && countOf(p, 'healing_potion') > 0) {
    takeOne(p, 'healing_potion');
    p.potionCd = POTION.cooldownTicks;
    out.potion = true;
  }

  // ---- left mouse: swing
  const own = weaponStats(main), ws = { ...own, cooldownTicks: own.cooldownTicks * (tw.wait ?? 1) };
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
  const digs = !aim || tw.build === 'none' ? 0 : w.get(aim.x, aim.y, aim.z) === Block.Web ? WEB.breakTicks : tw.digs ? tw.digs(aim.x, aim.y, aim.z) : tw.build === 'all' || w.isPlaced(aim.x, aim.y, aim.z) ? (BLOCKS.hardness * BLOCKS.harvestDiv) / mineSpeed(main) : 0;
  if (aim && digs) {
    if (aim.x !== p.mineX || aim.y !== p.mineY || aim.z !== p.mineZ) {
      p.mineX = aim.x;
      p.mineY = aim.y;
      p.mineZ = aim.z;
      p.mineProg = 0;
    }
    p.mineProg += 1 / digs;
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
function tryUse(w: World, p: PlayerState, out: Intents, tw: Tweak): void {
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
        if (tw.build === 'none') continue;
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
        if (p.windCd > 0 || tw.noWind) return;
        if (!takeOne(p, 'wind_charge')) return;
        p.windCd = WIND.cooldownTicks;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        out.wind = true;
        return;
      case 'trident':
        p.using = 'trident';
        p.useOff = off;
        p.useTicks = 0;
        return;
      case 'riptide': {
        // Thrown where you look, as by Riptide; the fall counts only below here, as after a wind charge.
        if (p.pearlCd > 0) return;
        const [dx, dy, dz] = lookVector(p.yaw, p.pitch), s = RIPTIDE.speed * tw.speed;
        Object.assign(p, { vx: p.vx * 0.3 + dx * s, vy: Math.max(p.onGround ? RIPTIDE.lift : -9, dy * s), vz: p.vz * 0.3 + dz * s, onGround: false, fallDistance: 0, impulseY: p.y + BODY.stepHeight, pearlCd: RIPTIDE.cooldownTicks, protectedTicks: 0 });
        p.useDelay = COMBAT.useRepeatTicks;
        out.dash = true;
        return;
      }
      case 'fireball':
        if (p.windCd > 0 || !takeOne(p, 'fireball')) return;
        p.windCd = FIREBALL.cooldownTicks;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        out.fireball = true;
        return;
      case 'cart': {
        const at = stands(w, p, 1);
        if (!at || !takeOne(p, 'cart')) return;
        out.cart = at;
        p.useDelay = COMBAT.useRepeatTicks * 2;
        p.protectedTicks = 0;
        return;
      }
      case 'snowball':
        if (!takeOne(p, 'snowball')) return;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        out.snowball = true;
        return;
      case 'pearl':
        if (p.pearlCd > 0 || !takeOne(p, 'pearl')) return;
        p.pearlCd = PEARL.cooldown;
        p.useDelay = COMBAT.useRepeatTicks;
        p.protectedTicks = 0;
        out.pearl = true;
        return;
      case 'tnt': {
        const hit = aimBlock(w, p, solidAtOrWater(w));
        if (!hit) continue;
        out.tnt = hit;
        p.useDelay = COMBAT.useRepeatTicks * 2;
        p.protectedTicks = 0;
        return;
      }
      case 'crystal': {
        if (p.crystalCd > 0) return;
        // Any block, any face (owner 2026-12-15): the crystal stands on top of the aimed block when there is room
        // above it; aimed at a wall, it stands on the floor in front of that wall. Grass and flowers are not in the way.
        const at = stands(w, p, 2);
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

/** The block a crystal or a cart stands on: the one aimed at, or the floor in front of a wall aimed at. `high`: cells free above it. */
function stands(w: World, p: PlayerState, high: number): BlockHit | null {
  const hit = aimBlock(w, p, solidAt(w));
  if (!hit) return null;
  const open = (b: number) => b === Block.Air || isPlant(b);
  const room = (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z)) && open(w.get(x, y + 1, z)) && (high < 2 || open(w.get(x, y + 2, z)));
  if (room(hit.x, hit.y, hit.z)) return hit;
  if (hit.ny !== 0) return null;
  const fx = hit.x + hit.nx, fz = hit.z + hit.nz;
  for (const fy of [hit.y - 1, hit.y - 2]) if (room(fx, fy, fz)) return { ...hit, x: fx, y: fy, z: fz, nx: 0, ny: 1, nz: 0 };
  return null;
}

function solidAtOrWater(w: World) {
  return (x: number, y: number, z: number) => isAimable(w.get(x, y, z));
}
function placedSource(w: World) {
  return (x: number, y: number, z: number) => isSolidBlock(w.get(x, y, z)) || (w.get(x, y, z) === Block.Water && w.isPlaced(x, y, z) && w.waterAt(x, y, z) === 8);
}

/**
 * Where the bridging button puts the next block: the first gap in the floor ahead, up to two blocks away (so a slow
 * connection does not stop you at the edge), next to a block that is there. Without walking: under your own feet. In a
 * jump: right under you, so jumping on the spot builds a tower.
 */
export function bridgeCell(w: World, p: PlayerState, inp: DuelInput): { x: number; y: number; z: number } | null {
  const open = (x: number, y: number, z: number) => w.inside(x, y, z) && isReplaceable(w.get(x, y, z));
  const held = (x: number, y: number, z: number) => [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]].some(([a, b, c]) => isSolidBlock(w.get(x + a!, y + b!, z + c!)));
  const X = Math.floor(p.x), Z = Math.floor(p.z), y = Math.floor(p.y + 0.001) - 1;
  if (!p.onGround) {
    // On the way up, once there is room for a block between the feet and what is under them.
    const under = Math.floor(p.y - 1 + 0.001);
    return p.y - under >= 1 && isSolidBlock(w.get(X, under - 1, Z)) && open(X, under, Z) ? { x: X, y: under, z: Z } : null;
  }
  const r = (inp.yaw * Math.PI) / 180, sn = Math.sin(r), cs = Math.cos(r), l = Math.hypot(inp.forward, inp.strafe);
  const dx = l ? (inp.strafe * cs - inp.forward * sn) / l : 0, dz = l ? (inp.forward * cs + inp.strafe * sn) / l : 0;
  for (let d = 0; d <= (l ? 1.9 : 0); d += 0.3) {
    const x = Math.floor(p.x + dx * d), z = Math.floor(p.z + dz * d);
    if (!open(x, y, z)) continue;
    if (held(x, y, z)) return { x, y, z };
    // Walking across the corner between two blocks: the one beside it first.
    const px = Math.floor(p.x + dx * (d - 0.3)), pz = Math.floor(p.z + dz * (d - 0.3));
    for (const [a, b] of Math.abs(dx) > Math.abs(dz) ? [[x, pz], [px, z]] : [[px, z], [x, pz]]) if (open(a!, y, b!) && held(a!, y, b!)) return { x: a!, y, z: b! };
    return null;
  }
  return null;
}

/** Movement after the controls, with the slowdowns they cause, and the sprint packet rule. */
export function moveSelf(w: World, p: PlayerState, inp: DuelInput, locked: boolean, tw: Tweak = NO_TWEAK): StepResult {
  if (tw.paused) return { fallDamage: 0, jumped: false, splashed: false };
  if (tw.fly || tw.noclip) return fly(w, p, inp, tw);
  const mul = p.using !== 'none' ? 0.2 : p.stagger > 0 ? MACE.missMoveMul : 1;
  const x0 = p.x, z0 = p.z;
  const bridging = !!tw.bridge && !!inp.bridge;
  // Bridging is walking: a run would leave the last block before the next one lies there.
  const r: StepResult = stepMovement(w, p, bridging ? { ...inp, sprintKey: false } : inp, locked, { inputMul: mul, speed: tw.speed, jump: tw.jump, gravity: tw.gravity, edge: bridging });
  if (!locked && !tw.noPads && p.onGround && w.pads.size) r.launched = launch(w, p);
  p.moved = Math.hypot(p.x - x0, p.z - z0);
  // The server only hears about a sprint when it starts or stops on the player's side (C-Client): that is why a
  // sprint reset needs W-tapping or S-tapping, and why holding the sprint key alone does not reset it.
  if (p.sprinting !== p.sprintSent) {
    p.sprintSent = p.sprinting;
    p.sprintServer = p.sprinting;
  }
  return r;
}

/**
 * Jump pads and wind spots (section 9: "fun, readable and never annoying"): stepping on one throws you off with its own
 * speed, always the same way, and like after a wind charge the fall counts only below the place it threw you from.
 */
function launch(w: World, p: PlayerState): boolean {
  const v = w.pads.get(w.idx(Math.floor(p.x), Math.floor(p.y - 0.5), Math.floor(p.z)));
  if (!v || p.sneaking) return false;
  Object.assign(p, { vx: v[0], vy: v[1], vz: v[2], onGround: false, fallDistance: 0, impulseY: p.y + BODY.stepHeight, jumpDelay: 0 });
  return true;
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
