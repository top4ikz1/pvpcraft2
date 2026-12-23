/**
 * A 1v1 duel: two players, rounds to 3, Minecraft 1.9+ combat with every kit (spec sections 5 to 9, 13).
 * The same class runs on the server (authoritative), in the browser (training and bot duels) and in tests.
 * Values and sources: docs/stage3/COMBAT.md.
 */
import {
  APPLE, BODY, BOW, COMBAT, CRYSTAL, DUEL, ITEMS, KITS, MACE, NATURAL_REGEN_TICKS, POTION, SHIELD, SPEAR, WIND,
  weaponStats, type ArmorId, type KitId, type WeaponStats,
} from '../config/game.ts';
import { ARMOR } from '../config/game.ts';
import { Block, isReplaceable, isSolidBlock, type MapDef, type World } from '../world/world.ts';
import { boxAt, eyeHeight, height, knockback, lookVector, type Box } from './physics.ts';
import { inflate, rayBlock, rayBox, type BlockHit } from './ray.ts';
import { arrowDamage, control, disableShield, moveSelf, noIntents, type Intents } from './control.ts';
import { blastAt } from './explosion.ts';
import { waterTick } from './water.ts';
import { blocking, mainItem, spawnPlayer, type DuelInput, type PlayerState } from './state.ts';
import { rng } from '../util/rng.ts';
import { modsOn, newMods, runMod, type Mods, type Tweak } from './mods.ts';
import { NORMAL_RULES, type DuelRules } from '../social/social.ts';

export { IDLE, type DuelInput, type PlayerState, type Stack } from './state.ts';
export { charge } from './control.ts';

export interface Stats {
  swings: number;
  hits: number;
  damageDealt: number;
  damageTaken: number;
  crits: number;
  sprintHits: number;
  combo: number;
  longestCombo: number;
  roundsWon: number;
  blocked: number;
  /** Shields knocked down with an axe, landed mace smashes, arrow hits and crystal hits (for the player's record). */
  broken: number;
  smashes: number;
  arrows: number;
  blasts: number;
}

export interface RoundRecap {
  dealt: number;
  taken: number;
  hits: number;
  killedBy: number; // player index or -1
  cause: DeathCause | '';
  weapon: string;
}

export type DeathCause = 'hit' | 'fall' | 'void' | 'lava' | 'blast';
export type Phase = 'countdown' | 'fight' | 'roundEnd' | 'matchEnd';

export interface Projectile {
  id: number;
  kind: 'arrow' | 'wind';
  owner: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  stuck: boolean;
  dmg: number;
}

/**
 * A Crystal Lite crystal (owner 2026-12-09: "like real crystal but simplified"): it stands on its block until a swing
 * or an arrow from either player, or another crystal's blast, pops it. (x, y, z) is the middle of the block's top.
 */
export interface Crystal {
  id: number;
  owner: number;
  x: number; y: number; z: number;
  /** Ticks since it was set (for the picture). */
  age: number;
}

/** The box a swing or an arrow must reach to pop a crystal. */
export function crystalBox(c: Crystal): Box {
  return { x0: c.x - CRYSTAL.boxHalf, y0: c.y, z0: c.z - CRYSTAL.boxHalf, x1: c.x + CRYSTAL.boxHalf, y1: c.y + CRYSTAL.boxHeight, z1: c.z + CRYSTAL.boxHalf };
}

/**
 * How one hit came to its damage, step by step: sent only while the owner's hit breakdown is on (mods.lab). `charge` 0..1;
 * `charged` the weapon's damage after it; `crit`, `smash` and `spear` what they added; `rules` and `tools` multiply;
 * `late` what the immunity window took off; `armor` the share the armor took; `soak` what golden apple hearts took;
 * `push` how the target's speed changed (blocks a tick); `dist` from the attacker's eye.
 */
export interface HitParts { base: number; charge: number; charged: number; crit: number; smash: number; spear: number; rules: number; late: number; armor: number; capped: boolean; tools: number; soak: number; push: [number, number, number]; dist: number }

export type DuelEvent =
  | { t: 'swing'; p: number }
  | { t: 'hit'; a: number; v: number; dmg: number; crit: boolean; sprint: boolean; sweep: boolean; smash: boolean; ranged: boolean; weapon: string; x: number; y: number; z: number; parts?: HitParts }
  | { t: 'block'; a: number; v: number; disabled: boolean; x: number; y: number; z: number }
  | { t: 'env'; p: number; dmg: number; cause: 'fall' | 'void' | 'lava' | 'blast' }
  | { t: 'heal'; p: number; hp: number; cause: 'apple' | 'potion' | 'regen' }
  | { t: 'use'; p: number; what: 'shoot' | 'wind' | 'potion' | 'eat' | 'place' | 'break' | 'bucket' | 'crystal' | 'stagger'; x: number; y: number; z: number }
  | { t: 'burst'; kind: 'wind' | 'crystal'; x: number; y: number; z: number }
  | { t: 'blocks'; list: [number, number, number, number, number][] }
  | { t: 'death'; p: number; by: number; cause: DeathCause; weapon: string }
  | { t: 'phase'; phase: Phase; round: number; score: [number, number] }
  | { t: 'round'; winner: number; score: [number, number]; recap: [RoundRecap, RoundRecap] }
  | { t: 'end'; winner: number; score: [number, number] };

/** `guard`: the shield was up (Duel.shieldUp); with `yaw`, for a hit on a shield the attacker still saw up. */
interface Pose { x: number; y: number; z: number; sneaking: boolean; alive: boolean; yaw: number; guard: boolean }

const HISTORY = 12;

export function newStats(): Stats {
  return { swings: 0, hits: 0, damageDealt: 0, damageTaken: 0, crits: 0, sprintHits: 0, combo: 0, longestCombo: 0, roundsWon: 0, blocked: 0, broken: 0, smashes: 0, arrows: 0, blasts: 0 };
}
function newRecap(): RoundRecap {
  return { dealt: 0, taken: 0, hits: 0, killedBy: -1, cause: '', weapon: '' };
}

/** The weapon a player holds right now. */
export function weaponOf(p: PlayerState): WeaponStats {
  return weaponStats(mainItem(p));
}

/** Mace smash bonus for a fall of `fall` blocks (W-Mace): +4 a block for 3, +2 for the next 5, +1 after. */
export function smashBonus(fall: number): number {
  let left = fall, bonus = 0;
  for (const [blocks, per] of MACE.smashBands) {
    const take = Math.max(0, Math.min(left, blocks));
    bonus += take * per;
    left -= take;
    if (left <= 0) break;
  }
  return bonus;
}

/** Is the source at (sx, sz) in front of a player here (the front half)? Pitch does not matter (C-Living). */
function faces(t: { x: number; z: number; yaw: number }, sx: number, sz: number): boolean {
  const [lx, , lz] = lookVector(t.yaw, 0);
  const dx = t.x - sx, dz = t.z - sz; // from the source to the defender
  return lx * dx + lz * dz < 0;
}

export class Duel {
  tick = 0;
  phase: Phase = 'countdown';
  phaseTicks: number = DUEL.countdownTicks;
  round = 1;
  score: [number, number] = [0, 0];
  winner = -1;
  readonly players: [PlayerState, PlayerState];
  readonly stats: [Stats, Stats] = [newStats(), newStats()];
  recap: [RoundRecap, RoundRecap] = [newRecap(), newRecap()];
  events: DuelEvent[] = [];
  projectiles: Projectile[] = [];
  crystals: Crystal[] = [];
  /** Counts everything done to each player by others or the world (damage, knockback, blasts, blocked hits): the
   *  server undoes stood-in steps for a late player only if nothing touched them meanwhile (net/feed.ts). */
  readonly touched: [number, number] = [0, 0];
  private nextId = 1;
  /** Ticks each player's own screen is ahead of this duel (0 when it runs on their computer): see step and guards. */
  private lead: [number, number] = [0, 0];
  /** The shield is up on its holder's own screen: its useTicks at the last step, -1 when it is not. Once up it stays up
   *  until lowered, also when the measured `lead` wavers. */
  private upTicks: [number, number] = [-1, -1];
  private history: Pose[][] = [];
  private random: () => number;
  readonly world: World;
  readonly kits: [KitId, KitId];
  /** The owner's tools (section 42), and whether any was used in this duel: then it counts for nobody's record. */
  mods: Mods = newMods();
  modded = false;
  /** The map picked for the next duel (mod menu); a rematch opens there. */
  nextMap = '';
  /** What the last hit lost on the way (hurt), for the breakdown. */
  private cut = { late: 0, armor: 0, capped: false, soak: 0 };

  constructor(readonly map: MapDef, kit: KitId | [KitId, KitId], seed = 1, public rules: DuelRules = NORMAL_RULES) {
    this.world = map.world;
    this.world.seal();
    this.kits = Array.isArray(kit) ? [kit[0], kit[1]] : [kit, kit];
    this.random = rng(seed * 2654435761 + 17);
    this.players = [this.spawnState(0), this.spawnState(1)];
    this.record();
    this.events.push({ t: 'phase', phase: this.phase, round: this.round, score: [...this.score] });
  }

  /** One command from the owner's mod menu. Returns what was done, or null when nothing was. */
  mod(cmd: unknown): string | null {
    const done = runMod(this, cmd);
    if (done) this.modded = true;
    for (let i = 0; done && i < 2; i++) this.touch(i);
    return done;
  }
  get modsOn(): boolean {
    return modsOn(this.mods);
  }
  /** Everything that bends player i's own movement and items (the player's screen predicts with the same). */
  tweak(i: number): Tweak {
    const m = this.mods, w = m.who[i]!;
    return { speed: this.rules.speed * w.speed, jump: w.jump, gravity: this.rules.gravity * m.gravity, fly: w.fly, noclip: w.noclip, endless: w.endless, quick: w.quick, paused: m.paused };
  }
  /** End a player's life at once (mod menu). */
  strike(i: number): void {
    if (this.phase !== 'fight' || !this.players[i]!.alive) return;
    this.players[i]!.health = 0;
    this.kill(i, 'hit', 'Owner');
  }
  restartRound(): void {
    this.resetRound();
    this.setPhase('countdown', DUEL.countdownTicks);
  }
  resetMap(): void {
    const changed = this.world.restore();
    if (changed.length) this.events.push({ t: 'blocks', list: changed.map((i) => [...this.world.coords(i), this.world.data[i]!, 0]) });
  }

  /** The kit of player 0 (duels always use one kit for both sides). */
  get kit(): KitId {
    return this.kits[0];
  }

  private spawnState(i: number): PlayerState {
    return spawnPlayer(this.kits[i]!, this.map.spawns[i]!);
  }

  /** Full reset of health, items, cooldowns, projectiles and the map between rounds (section 13). */
  private resetRound(): void {
    for (let i = 0; i < 2; i++) Object.assign(this.players[i]!, this.spawnState(i));
    this.recap = [newRecap(), newRecap()];
    for (const s of this.stats) s.combo = 0;
    this.projectiles = [];
    this.crystals = [];
    this.resetMap();
  }

  get locked(): boolean {
    return this.phase !== 'fight';
  }

  /** Pose of player i as seen at `tick` (for lag compensation). */
  poseAt(i: number, tick: number): Pose {
    const back = Math.max(0, Math.min(this.history.length - 1, this.tick - tick));
    return this.history[this.history.length - 1 - back]![i]!;
  }

  private record(): void {
    this.history.push(this.players.map((p, i) => ({ x: p.x, y: p.y, z: p.z, sneaking: p.sneaking, alive: p.alive, yaw: p.yaw, guard: this.shieldUp(i) })));
    if (this.history.length > HISTORY) this.history.shift();
  }

  /** Is player i's shield up, on their own screen or here? */
  shieldUp(i: number): boolean {
    const p = this.players[i]!;
    return p.using === 'shield' && (this.upTicks[i]! >= 0 || blocking(p));
  }

  /** How long player i's shield has been coming up on their own screen, for the other player's screen: it draws the
   *  shield as far up as its holder sees it, instead of starting the rise when the news arrives. */
  shieldShown(i: number): number {
    const p = this.players[i]!;
    return this.shieldUp(i) ? Math.max(SHIELD.raiseTicks, p.useTicks) : Math.min(SHIELD.raiseTicks - 1, p.useTicks + this.lead[i]!);
  }

  /**
   * Check a swing against the target as the attacker saw it. Ray from the eye along the look must reach the target's
   * box within the weapon's reach, with no block in front of it. `tolerance` is 0 for the client's own check and
   * COMBAT.reachTolerance on the server. Returns the distance, or -1.
   */
  hitDistance(a: number, v: number, yaw: number, pitch: number, viewTick: number, reach: number, tolerance: number): number {
    const p = this.players[a]!;
    const maxBack = Math.ceil(COMBAT.maxRewindMs / 50);
    const t0 = Math.max(this.tick - maxBack, Math.min(this.tick, Math.floor(viewTick)));
    const [dx, dy, dz] = lookVector(yaw, pitch);
    const ox = p.x, oy = p.y + eyeHeight(p), oz = p.z;
    // Accept the pose at the viewed tick or the next one (the client renders between snapshots).
    for (const t of new Set([t0, Math.min(this.tick, t0 + 1)])) {
      const pose = this.poseAt(v, t);
      if (!pose.alive) continue;
      const box: Box = inflate(boxAt(pose.x, pose.y, pose.z, pose.sneaking ? BODY.sneakHeight : BODY.height), tolerance);
      const d = rayBox(ox, oy, oz, dx, dy, dz, box);
      if (d < 0 || d > reach + tolerance) continue;
      if (rayBlock(this.world, ox, oy, oz, dx, dy, dz, d) < d) continue;
      return d;
    }
    return -1;
  }

  validHit(a: number, v: number, yaw: number, pitch: number, viewTick: number, reach: number, tolerance: number): boolean {
    return this.hitDistance(a, v, yaw, pitch, viewTick, reach, tolerance) >= 0;
  }

  /**
   * Apply damage with Minecraft's hurt rules (immunity window, armor, absorption, the 14 HP cap). Returns damage done
   * and whether it was a fresh hit (knockback and the red flash happen only then).
   */
  private hurt(v: number, raw: number, from: number, useArmor: boolean, cap: number = COMBAT.maxHitDamage): { dealt: number; full: boolean } {
    const t = this.players[v]!;
    if (!t.alive || raw <= 0 || this.mods.who[v]!.god) return { dealt: 0, full: false };
    const byPlayer = from >= 0 && from !== v;
    if (byPlayer) raw *= this.rules.damage;
    if (raw <= 0) return { dealt: 0, full: false };
    this.touch(v);
    if (from >= 0 && from !== v && t.protectedTicks > 0) return { dealt: 0, full: false }; // spawn protection
    let amount: number, full: boolean;
    this.cut = { late: 0, armor: useArmor ? ARMOR[t.armor as ArmorId].reduction : 0, capped: false, soak: 0 };
    if (t.invulnerableTime > COMBAT.immunityTicks) {
      if (raw <= t.lastHurt) return { dealt: 0, full: false };
      amount = raw - t.lastHurt;
      this.cut.late = t.lastHurt;
      t.lastHurt = raw;
      full = false;
    } else {
      t.lastHurt = raw;
      t.invulnerableTime = COMBAT.invulnerableTicks;
      t.hurtTime = COMBAT.hurtTicks;
      amount = raw;
      full = true;
    }
    if (useArmor) amount *= 1 - ARMOR[t.armor as ArmorId].reduction;
    this.cut.capped = amount > Math.min(cap, COMBAT.maxHitDamage);
    amount = Math.min(amount, cap, COMBAT.maxHitDamage);
    if (byPlayer) amount *= this.mods.damage;
    amount = Math.round(amount * 100) / 100;
    // Absorption takes it first (golden apples).
    const soak = Math.min(t.absorption, amount);
    this.cut.soak = soak;
    t.absorption = Math.round((t.absorption - soak) * 100) / 100;
    t.health = Math.max(0, Math.round((t.health - (amount - soak)) * 100) / 100);
    if (from >= 0 && from !== v) {
      t.lastAttacker = from;
      t.lastAttackerTick = this.tick;
    }
    return { dealt: amount, full };
  }

  private heal(i: number, hp: number, cause: 'apple' | 'potion' | 'regen'): void {
    const p = this.players[i]!;
    if (!p.alive || hp <= 0) return;
    const before = p.health;
    p.health = Math.min(BODY.maxHealth, Math.round((p.health + hp) * 100) / 100);
    if (p.health > before) this.events.push({ t: 'heal', p: i, hp: Math.round((p.health - before) * 100) / 100, cause });
  }

  private kill(v: number, cause: DeathCause, weapon: string): void {
    const t = this.players[v]!;
    if (!t.alive) return;
    t.alive = false;
    t.using = 'none';
    const by = t.lastAttacker >= 0 && this.tick - t.lastAttackerTick <= COMBAT.killCreditTicks ? t.lastAttacker : -1;
    this.recap[v]!.killedBy = by;
    this.recap[v]!.cause = cause;
    this.recap[v]!.weapon = weapon;
    this.events.push({ t: 'death', p: v, by, cause, weapon });
  }

  /** Book a landed hit in the stats and the recap. */
  private book(a: number, v: number, dealt: number): void {
    if (a < 0 || a === v) {
      this.stats[v]!.damageTaken += dealt;
      this.recap[v]!.taken += dealt;
      return;
    }
    const sa = this.stats[a]!, sv = this.stats[v]!;
    sa.hits++;
    sa.damageDealt += dealt;
    sv.damageTaken += dealt;
    sa.combo++;
    sa.longestCombo = Math.max(sa.longestCombo, sa.combo);
    sv.combo = 0;
    this.recap[a]!.dealt += dealt;
    this.recap[a]!.hits++;
    this.recap[v]!.taken += dealt;
  }

  step(inputs: [DuelInput | null, DuelInput | null]): void {
    if (this.phase === 'matchEnd') return;
    if (this.mods.paused) {
      // The owner paused the duel: time passes for the connection only.
      this.tick++;
      this.record();
      return;
    }
    const locked = this.locked;
    const idle = (i: number): DuelInput => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: this.players[i]!.yaw, pitch: this.players[i]!.pitch, slot: this.players[i]!.slot, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: this.tick });
    const inp = [inputs[0] ?? idle(0), inputs[1] ?? idle(1)];
    // How far each player's own screen is ahead of the server (their input took a while to get here, and the answer
    // takes a while to get back), from the tick they were looking at when they pressed.
    for (let i = 0; i < 2; i++) this.lead[i] = inp[i]!.viewTick > 0 ? Math.max(0, Math.min(SHIELD.raiseTicks, this.tick - inp[i]!.viewTick - 1)) : 0;

    // 1. Each player's own controls, judged on the state before anyone moves this tick.
    const intents: Intents[] = [noIntents(), noIntents()];
    for (let i = 0; i < 2; i++) {
      const p = this.players[i]!;
      intents[i] = control(this.world, p, inp[i]!, locked, this.tick, (pp) => this.swingReachesCrystal(pp), this.tweak(i));
      if (intents[i]!.swing) {
        this.stats[i]!.swings++;
        this.events.push({ t: 'swing', p: i });
      }
      this.upTicks[i] = p.using === 'shield' && (blocking(p, this.lead[i]) || (this.upTicks[i]! >= 0 && p.useTicks > this.upTicks[i]!)) ? p.useTicks : -1;
    }

    // 2. Melee, applied together so it is fair to both. A crystal in front of the player takes the hit instead.
    const hits: { a: number; v: number; it: Intents; dist: number; w: WeaponStats }[] = [];
    const pops: { a: number; c: Crystal }[] = [];
    for (let a = 0; a < 2; a++) {
      const it = intents[a]!;
      if (!it.swing) continue;
      const w = weaponStats(this.players[a]!.heldId);
      const v = 1 - a;
      let dist = -1;
      if (it.target === v && this.players[v]!.alive) dist = this.hitDistance(a, v, inp[a]!.yaw, inp[a]!.pitch, inp[a]!.viewTick, w.reach, COMBAT.reachTolerance);
      const cr = this.crystalAimed(this.players[a]!, w.reach + COMBAT.reachTolerance);
      if (cr && (dist < 0 || cr.d <= dist)) pops.push({ a, c: cr.c });
      else if (dist >= 0) hits.push({ a, v, it, dist, w });
      else if (it.smash) this.stagger(a);
    }
    for (const h of hits) this.melee(h.a, h.v, h.it, h.dist, h.w, inp[h.a]!);
    for (const { a, c } of pops) this.pop(c, a);

    // 3. Projectiles and crystals already out, then this tick's items (new ones start moving next tick).
    this.flyProjectiles();
    this.tickCrystals();
    for (let i = 0; i < 2; i++) this.useItems(i, intents[i]!);

    // 4. Movement, falls, the void and lava.
    for (let k = 0; k < 2; k++) {
      const p = this.players[k]!;
      if (p.hurtTime > 0) p.hurtTime--;
      if (p.invulnerableTime > 0) p.invulnerableTime--;
      if (p.protectedTicks > 0 && !locked) p.protectedTicks--;
      if (!p.alive) continue;
      const r = moveSelf(this.world, p, inp[k]!, locked, this.tweak(k));
      if (r.fallDamage > 0 && !locked) {
        const { dealt } = this.hurt(k, r.fallDamage, -1, false);
        if (dealt > 0) {
          this.book(-1, k, dealt);
          this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'fall' });
          if (p.health <= 0) this.kill(k, 'fall', 'Fall');
        }
      }
      if (p.fluid === 2 && p.alive && !locked) {
        // Lava burns 4 HP; the immunity window makes that every half second (C-Living).
        const { dealt } = this.hurt(k, COMBAT.lavaDamage, -1, true);
        if (dealt > 0) {
          this.book(-1, k, dealt);
          this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'lava' });
          if (p.health <= 0) this.kill(k, 'lava', 'Lava');
        }
      }
      if (p.y < this.map.voidY && this.mods.who[k]!.god) Object.assign(p, this.map.spawns[k]!, { vx: 0, vy: 0, vz: 0, fallDistance: 0 });
      if (p.y < this.map.voidY && p.alive) {
        if (p.voidTicks % COMBAT.voidDamageEveryTicks === 0) {
          // Void damage ignores armor and the immunity window (Minecraft's out_of_world damage).
          p.health = Math.max(0, p.health - COMBAT.voidDamage);
          this.book(-1, k, COMBAT.voidDamage);
          this.events.push({ t: 'env', p: k, dmg: COMBAT.voidDamage, cause: 'void' });
          if (p.health <= 0) this.kill(k, 'void', 'Void');
        }
        p.voidTicks++;
      }
      // Healing over time: Regeneration from golden apples, and SMP Simple's slow natural regeneration.
      if (!locked && p.alive) {
        if (p.regenTicks > 0) {
          if (p.regenTicks % APPLE.regenEvery === 0) this.heal(k, 1, 'regen');
          p.regenTicks--;
        }
        if (KITS[p.kit].naturalRegen && p.health < BODY.maxHealth) {
          if (++p.natRegen >= NATURAL_REGEN_TICKS) {
            p.natRegen = 0;
            this.heal(k, 1, 'regen');
          }
        } else p.natRegen = 0;
      }
    }

    // 5. Placed water flows one block every 5 ticks.
    if (this.tick % 5 === 0) {
      const changed = waterTick(this.world);
      if (changed.length) this.events.push({ t: 'blocks', list: changed.map((i) => [...this.world.coords(i), this.world.data[i]!, this.world.water[i]!]) });
    }

    // 6. Round flow.
    this.phaseTicks--;
    if (this.phase === 'countdown' && this.phaseTicks <= 0) this.setPhase('fight', 0);
    else if (this.phase === 'fight') {
      const dead = this.players.map((p) => !p.alive);
      if (dead[0] || dead[1]) {
        const winner: number = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;
        if (winner === 0 || winner === 1) {
          this.score[winner]++;
          this.stats[winner].roundsWon++;
        }
        this.events.push({ t: 'round', winner, score: [...this.score], recap: [{ ...this.recap[0] }, { ...this.recap[1] }] });
        this.setPhase('roundEnd', DUEL.roundEndTicks);
      }
    } else if (this.phase === 'roundEnd' && this.phaseTicks <= 0) {
      const done = this.score.findIndex((s) => s >= this.rules.firstTo);
      if (done >= 0) {
        this.winner = done;
        this.setPhase('matchEnd', 0);
        this.events.push({ t: 'end', winner: done, score: [...this.score] });
      } else {
        this.round++;
        this.resetRound();
        this.setPhase('countdown', DUEL.countdownTicks);
      }
    }
    this.tick++;
    this.record();
  }

  /**
   * One extra step for player i between ticks: the server catching up on a player whose inputs came in a burst (after
   * the connection froze for a moment), so none of their steps is thrown away (net/inputs.ts). The same controls, items
   * and movement the tick gives that player, and fall damage; swings, F and the potion key are never in it (the queue
   * moves them to the next tick's input), and the round's timers do not run.
   */
  catchUp(i: number, inp: DuelInput): void {
    if (this.phase === 'matchEnd' || this.mods.paused) return;
    const locked = this.locked;
    const p = this.players[i]!;
    const it = control(this.world, p, { ...inp, attack: false, swap: false, potion: false, target: -1 }, locked, this.tick, (pp) => this.swingReachesCrystal(pp), this.tweak(i));
    this.useItems(i, it);
    if (!p.alive) return;
    const r = moveSelf(this.world, p, inp, locked, this.tweak(i));
    if (r.fallDamage > 0 && !locked) {
      const { dealt } = this.hurt(i, r.fallDamage, -1, false);
      if (dealt > 0) {
        this.book(-1, i, dealt);
        this.events.push({ t: 'env', p: i, dmg: dealt, cause: 'fall' });
        if (p.health <= 0) this.kill(i, 'fall', 'Fall');
      }
    }
  }

  private touch(i: number): void {
    if (i === 0 || i === 1) this.touched[i]++;
  }

  /**
   * Does v's shield stop a hit from a? It does when it is up on either player's screen (owner 2026-12-22: "they or u can
   * still hit them THRU the shield"): on the holder's own, which is ahead of the server (`lead`), or on the attacker's
   * when they swung, which is behind it. A shield an axe has just knocked down does not count as seen up.
   */
  private guards(a: number, v: number, inp: DuelInput): boolean {
    const att = this.players[a]!, tgt = this.players[v]!;
    if (this.shieldUp(v) && faces(tgt, att.x, att.z)) return true;
    if (tgt.shieldCd > 0) return false;
    // They saw the other player as at `viewTick`, but the shield as in the newest tick they had (older game files: both
    // as at `viewTick`).
    const view = Math.floor(inp.viewTick), seen = this.poseAt(v, Math.min(this.tick, view + 1));
    const shield = inp.ahead ? this.poseAt(v, Math.min(this.tick, view + inp.ahead - 1)) : seen;
    return shield.guard && faces(seen, att.x, att.z);
  }

  /** A melee hit that reached its target: shields, damage, crits, smash, knockback (C-Player, C-Living). */
  private melee(a: number, v: number, it: Intents, dist: number, w: WeaponStats, inp: DuelInput): void {
    const att = this.players[a]!, tgt = this.players[v]!;
    const ch = it.charge;
    const strong = ch > COMBAT.strongCharge;
    let raw = w.damage * (COMBAT.chargeBase + ch * ch * COMBAT.chargeScale);
    const noCrit = w.kind === 'spear', charged = raw;
    const sprint = it.sprintHit && !noCrit;
    const crit = !noCrit && strong && it.fall > 0 && it.air && !sprint;
    if (crit) raw *= COMBAT.critMul;
    const critAdd = raw - charged;
    let smash = false;
    if (w.kind === 'mace' && it.smash) {
      smash = true;
      raw += smashBonus(it.fall) * (crit ? COMBAT.critMul : 1);
    }
    if (w.kind === 'mace') raw = Math.min(raw, MACE.maxHit);
    const smashAdd = raw - charged - critAdd;
    if (w.kind === 'spear') {
      if (att.sprintServer && strong) raw *= SPEAR.sprintBonus;
      if (dist < SPEAR.closeRange) raw *= SPEAR.closeMul;
    }
    const spearAdd = raw - charged - critAdd - smashAdd, was = [tgt.vx, tgt.vy, tgt.vz] as const;
    const hx = tgt.x, hy = tgt.y + height(tgt) * 0.6, hz = tgt.z;

    // A raised shield facing the attacker takes the whole hit; an axe disables it (section 6: 3 s).
    if (this.guards(a, v, inp) && tgt.protectedTicks <= 0) {
      const disabled = w.kind === 'axe';
      if (disabled) disableShield(tgt);
      this.touch(v);
      this.stats[v]!.blocked++;
      if (disabled) this.stats[a]!.broken++;
      this.events.push({ t: 'block', a, v, disabled, x: hx, y: hy, z: hz });
      if (smash) this.stagger(a);
      return;
    }
    const { dealt, full } = this.hurt(v, raw, a, true);
    if (dealt <= 0) {
      if (smash) this.stagger(a);
      return;
    }
    const push = this.rules.knockback * this.mods.knockback;
    if (full) knockback(tgt, COMBAT.baseKnockback * push, att.x - tgt.x, att.z - tgt.z);
    if (sprint) {
      const r = (att.yaw * Math.PI) / 180;
      knockback(tgt, COMBAT.sprintKnockback * push, Math.sin(r), -Math.cos(r));
      att.sprintServer = false;
    }
    if (smash) {
      // A landed smash forgives the fall and stops the drop (W-Mace).
      att.fallDistance = 0;
      att.vy = 0;
    }
    // Sweep (C-Player): sword, charged, not a crit or sprint hit, on the ground and nearly standing still.
    const sweep = w.sweep && strong && !crit && !sprint && att.onGround && att.moved * 0.6 < 0.1;
    const s = this.stats[a]!;
    this.book(a, v, dealt);
    if (crit) s.crits++;
    if (sprint) s.sprintHits++;
    if (smash) s.smashes++;
    const parts = this.parts(tgt, was, w.damage, dist, { charge: ch, charged, crit: critAdd, smash: smashAdd, spear: spearAdd });
    this.events.push({ t: 'hit', a, v, dmg: dealt, crit, sprint, sweep, smash, ranged: false, weapon: w.name, x: hx, y: hy, z: hz, ...parts });
    if (tgt.health <= 0) this.kill(v, 'hit', w.name);
  }

  /** The steps of a hit for the owner's breakdown; nothing at all while it is off. */
  private parts(tgt: PlayerState, was: readonly [number, number, number], base: number, dist: number, o: Partial<HitParts> = {}): { parts?: HitParts } {
    if (!this.mods.lab) return {};
    const r = (v: number) => Math.round(v * 1000) / 1000;
    const p: HitParts = {
      base, charge: 1, charged: base, crit: 0, smash: 0, spear: 0, ...o, rules: this.rules.damage, tools: this.mods.damage, ...this.cut,
      push: [tgt.vx - was[0], tgt.vy - was[1], tgt.vz - was[2]], dist,
    };
    for (const k in p) if (typeof p[k as keyof HitParts] === 'number') (p as unknown as Record<string, number>)[k] = r(p[k as keyof HitParts] as number);
    p.push = [r(p.push[0]), r(p.push[1]), r(p.push[2])];
    return { parts: p };
  }

  /** A missed mace smash leaves the attacker off balance (section 6). */
  private stagger(a: number): void {
    const p = this.players[a]!;
    p.stagger = MACE.missStaggerTicks;
    this.events.push({ t: 'use', p: a, what: 'stagger', x: p.x, y: p.y, z: p.z });
  }

  private bodyBlocks(x: number, y: number, z: number): boolean {
    for (const p of this.players) {
      if (!p.alive) continue;
      const b = boxAt(p.x, p.y, p.z, height(p));
      if (b.x1 > x && b.x0 < x + 1 && b.y1 > y && b.y0 < y + 1 && b.z1 > z && b.z0 < z + 1) return true;
    }
    return false;
  }

  private changed(list: number[]): void {
    if (!list.length) return;
    this.events.push({ t: 'blocks', list: list.map((i) => [...this.world.coords(i), this.world.data[i]!, this.world.water[i]!]) });
  }

  /** Blocks, water, wind charges, arrows, potions, apples and crystals (section 8). */
  private useItems(i: number, it: Intents): void {
    const p = this.players[i]!;
    const w = this.world;
    const eye = { x: p.x, y: p.y + eyeHeight(p), z: p.z };
    if (it.broke && w.isPlaced(it.broke.x, it.broke.y, it.broke.z) && isSolidBlock(w.get(it.broke.x, it.broke.y, it.broke.z))) {
      w.set(it.broke.x, it.broke.y, it.broke.z, Block.Air);
      w.placed[w.idx(it.broke.x, it.broke.y, it.broke.z)] = 0;
      this.changed([w.idx(it.broke.x, it.broke.y, it.broke.z)]);
      this.events.push({ t: 'use', p: i, what: 'break', x: it.broke.x + 0.5, y: it.broke.y + 0.5, z: it.broke.z + 0.5 });
    }
    if (it.place) {
      const c = this.target(it.place);
      if (c && !this.bodyBlocks(c.x, c.y, c.z)) {
        const s = p.inv[p.slot]!;
        const hand = s.id === 'planks' && s.n > 0 ? s : p.off.id === 'planks' && p.off.n > 0 ? p.off : null;
        if (hand) {
          if (!this.mods.who[i]!.endless) hand.n--;
          if (hand.n === 0) hand.id = null;
          w.set(c.x, c.y, c.z, Block.Planks);
          w.water[w.idx(c.x, c.y, c.z)] = 0;
          w.placed[w.idx(c.x, c.y, c.z)] = 1;
          this.changed([w.idx(c.x, c.y, c.z)]);
          this.events.push({ t: 'use', p: i, what: 'place', x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 });
        }
      }
    }
    if (it.bucket) {
      const hold = p.inv[p.slot]!.id === 'water_bucket' || p.inv[p.slot]!.id === 'bucket' ? p.inv[p.slot]! : p.off;
      const h = it.bucket;
      if (hold.id === 'water_bucket') {
        const c = this.target(h);
        if (c) {
          w.set(c.x, c.y, c.z, Block.Water);
          w.water[w.idx(c.x, c.y, c.z)] = 8;
          w.placed[w.idx(c.x, c.y, c.z)] = 1;
          hold.id = 'bucket';
          this.changed([w.idx(c.x, c.y, c.z)]);
          this.events.push({ t: 'use', p: i, what: 'bucket', x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 });
        }
      } else if (hold.id === 'bucket' && w.get(h.x, h.y, h.z) === Block.Water && w.isPlaced(h.x, h.y, h.z) && w.waterAt(h.x, h.y, h.z) === 8) {
        w.set(h.x, h.y, h.z, Block.Air);
        w.water[w.idx(h.x, h.y, h.z)] = 0;
        w.placed[w.idx(h.x, h.y, h.z)] = 0;
        hold.id = 'water_bucket';
        this.changed([w.idx(h.x, h.y, h.z)]);
        this.events.push({ t: 'use', p: i, what: 'bucket', x: h.x + 0.5, y: h.y + 0.5, z: h.z + 0.5 });
      }
    }
    if (it.wind) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
      this.projectiles.push({ id: this.nextId++, kind: 'wind', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * WIND.speed, vy: dy * WIND.speed, vz: dz * WIND.speed, age: 0, stuck: false, dmg: WIND.directDamage });
      this.events.push({ t: 'use', p: i, what: 'wind', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.shot > 0) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
      const g = () => (this.random() + this.random() + this.random() - 1.5) * 1.2; // about a unit Gaussian
      const sp = BOW.speed * it.shot;
      let vx = dx + g() * BOW.spread, vy = dy + g() * BOW.spread, vz = dz + g() * BOW.spread;
      const l = Math.hypot(vx, vy, vz);
      vx = (vx / l) * sp + p.vx;
      vy = (vy / l) * sp + (p.onGround ? 0 : p.vy);
      vz = (vz / l) * sp + p.vz;
      this.projectiles.push({ id: this.nextId++, kind: 'arrow', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx, vy, vz, age: 0, stuck: false, dmg: arrowDamage(it.shot) });
      this.events.push({ t: 'use', p: i, what: 'shoot', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.potion) {
      // Thrown at your own feet: everyone within 4 blocks heals, full at the centre (W-Splash).
      for (let k = 0; k < 2; k++) {
        const o = this.players[k]!;
        const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
        if (d < POTION.radius) this.heal(k, Math.round(POTION.heal * (1 - d / POTION.radius) * 100) / 100, 'potion');
      }
      this.events.push({ t: 'use', p: i, what: 'potion', x: p.x, y: p.y + 0.2, z: p.z });
    }
    if (it.ate) {
      p.regenTicks = APPLE.regenTicks;
      p.absorption = Math.max(p.absorption, APPLE.absorption);
      this.events.push({ t: 'use', p: i, what: 'eat', x: p.x, y: p.y + 1.5, z: p.z });
    }
    if (it.crystal) {
      const c = it.crystal;
      const free = !this.bodyBlocks(c.x, c.y + 1, c.z) && !this.bodyBlocks(c.x, c.y + 2, c.z) && !this.crystals.some((k) => Math.floor(k.x) === c.x && Math.floor(k.z) === c.z && Math.floor(k.y) === c.y + 1);
      if (free) {
        // At most CRYSTAL.maxStanding each: a new one takes the place of your oldest (it goes without a blast).
        const mine = this.crystals.filter((k) => k.owner === i);
        if (mine.length >= CRYSTAL.maxStanding) {
          const oldest = mine.reduce((a, b) => (a.id < b.id ? a : b));
          this.crystals = this.crystals.filter((k) => k !== oldest);
        }
        this.crystals.push({ id: this.nextId++, owner: i, x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5, age: 0 });
        this.events.push({ t: 'use', p: i, what: 'crystal', x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 });
      } else {
        // Nothing placed (a player or a crystal is in the way): the crystal is given back.
        p.crystalCd = 0;
        if (p.off.id === 'crystal' || p.off.id === null) p.off = { id: 'crystal', n: p.off.n + 1 };
      }
    }
  }

  /** The cell a block or water goes into: the aimed cell if it can be replaced, else the one in front of the face. */
  private target(h: BlockHit): { x: number; y: number; z: number } | null {
    const w = this.world;
    let x = h.x, y = h.y, z = h.z;
    if (!isReplaceable(w.get(x, y, z)) || (w.get(x, y, z) === Block.Water && !w.isPlaced(x, y, z))) {
      x += h.nx;
      y += h.ny;
      z += h.nz;
    }
    if (!w.inside(x, y, z) || !isReplaceable(w.get(x, y, z))) return null;
    if (w.get(x, y, z) === Block.Water && !w.isPlaced(x, y, z)) return null;
    return { x, y, z };
  }

  private flyProjectiles(): void {
    const keep: Projectile[] = [];
    for (const pr of this.projectiles) {
      pr.age++;
      if (pr.stuck) {
        // Anyone can pick a player's arrow up from the ground (W-Arrow).
        let taken = false;
        for (let k = 0; k < 2 && !taken; k++) {
          const o = this.players[k]!;
          if (!o.alive) continue;
          if (Math.abs(o.x - pr.x) < BOW.pickupRadius && Math.abs(o.z - pr.z) < BOW.pickupRadius && pr.y > o.y - 0.5 && pr.y < o.y + 2.3) {
            o.arrows++;
            taken = true;
          }
        }
        if (!taken && pr.age < 1200) keep.push(pr);
        continue;
      }
      if (pr.kind === 'wind' && pr.age > WIND.lifeTicks) continue;
      const len = Math.hypot(pr.vx, pr.vy, pr.vz);
      if (len < 1e-6) continue;
      const dx = pr.vx / len, dy = pr.vy / len, dz = pr.vz / len;
      // The first thing on this tick's path: a block or a player (boxes inflated by 0.3, as Minecraft does).
      let tHit = rayBlock(this.world, pr.x, pr.y, pr.z, dx, dy, dz, len);
      let who = -1;
      for (let k = 0; k < 2; k++) {
        const o = this.players[k]!;
        if (!o.alive || k === pr.owner) continue;
        const t = rayBox(pr.x, pr.y, pr.z, dx, dy, dz, inflate(boxAt(o.x, o.y, o.z, height(o)), pr.kind === 'arrow' ? BOW.arrowHitInflate : WIND.hitInflate));
        if (t >= 0 && t <= len && t < tHit) {
          tHit = t;
          who = k;
        }
      }
      // An arrow that reaches a crystal first pops it, and is used up.
      let crystal: Crystal | null = null;
      if (pr.kind === 'arrow') {
        for (const c of this.crystals) {
          const t = rayBox(pr.x, pr.y, pr.z, dx, dy, dz, crystalBox(c));
          if (t >= 0 && t <= len && t < tHit) {
            tHit = t;
            crystal = c;
          }
        }
      }
      if (crystal) {
        this.pop(crystal, pr.owner);
        continue;
      }
      if (who >= 0) {
        const hx = pr.x + dx * tHit, hy = pr.y + dy * tHit, hz = pr.z + dz * tHit;
        this.projectileHit(pr, who, hx, hy, hz);
        if (pr.kind === 'wind') this.windBurst(pr.owner, hx - dx * 0.3, hy - dy * 0.3, hz - dz * 0.3);
        continue;
      }
      if (tHit <= len) {
        const back = 0.05;
        pr.x += dx * (tHit - back);
        pr.y += dy * (tHit - back);
        pr.z += dz * (tHit - back);
        if (pr.kind === 'wind') {
          this.windBurst(pr.owner, pr.x, pr.y, pr.z);
          continue;
        }
        pr.stuck = true;
        pr.age = 0;
        keep.push(pr);
        continue;
      }
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.z += pr.vz;
      if (pr.kind === 'arrow') {
        pr.vx *= BOW.arrowDrag;
        pr.vy = pr.vy * BOW.arrowDrag - BOW.arrowGravity;
        pr.vz *= BOW.arrowDrag;
      }
      if (pr.y < this.map.voidY - 20) continue;
      keep.push(pr);
    }
    this.projectiles = keep;
  }

  private apart(i: number, p: PlayerState): number {
    const o = this.players[i];
    return o ? Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) : 0;
  }

  private projectileHit(pr: Projectile, v: number, x: number, y: number, z: number): void {
    const tgt = this.players[v]!;
    const weapon = pr.kind === 'arrow' ? 'Bow' : 'Wind Charge';
    if (this.shieldUp(v) && faces(tgt, x - pr.vx, z - pr.vz)) {
      this.touch(v);
      this.stats[v]!.blocked++;
      this.events.push({ t: 'block', a: pr.owner, v, disabled: false, x, y, z });
      return;
    }
    const was = [tgt.vx, tgt.vy, tgt.vz] as const;
    const { dealt, full } = this.hurt(v, pr.dmg, pr.owner, true);
    if (dealt <= 0) return;
    if (full && pr.kind === 'arrow') knockback(tgt, BOW.arrowKnockback * this.rules.knockback * this.mods.knockback, -pr.vx, -pr.vz);
    this.book(pr.owner, v, dealt);
    if (pr.kind === 'arrow' && pr.owner >= 0 && pr.owner !== v) this.stats[pr.owner]!.arrows++;
    this.events.push({ t: 'hit', a: pr.owner, v, dmg: dealt, crit: false, sprint: false, sweep: false, smash: false, ranged: true, weapon, x, y: tgt.y + height(tgt) * 0.6, z, ...this.parts(tgt, was, pr.dmg, this.apart(pr.owner, tgt)) });
    if (tgt.health <= 0) this.kill(v, 'hit', weapon);
  }

  /** The wind charge's burst: a push from 2.4 blocks away, no damage; falls then count only below it (W-Wind). */
  private windBurst(owner: number, x: number, y: number, z: number): void {
    this.events.push({ t: 'burst', kind: 'wind', x, y, z });
    for (let k = 0; k < 2; k++) {
      const p = this.players[k]!;
      if (!p.alive) continue;
      const b = blastAt(this.world, x, y, z, WIND.power, WIND.knockbackMul, false, p);
      if (!b || b.impact <= 0) continue;
      this.touch(k);
      p.vx += b.push[0];
      p.vy += b.push[1];
      p.vz += b.push[2];
      p.fallDistance = 0;
      p.impulseY = y;
      if (k !== owner && owner >= 0) {
        p.lastAttacker = owner;
        p.lastAttackerTick = this.tick;
      }
    }
  }

  private tickCrystals(): void {
    for (const c of this.crystals) c.age = Math.min(65535, c.age + 1);
  }

  /** A swing now would reach a standing crystal (the same reach the melee step pops it with). */
  swingReachesCrystal(p: PlayerState): boolean {
    return this.crystalAimed(p, weaponStats(mainItem(p)).reach + COMBAT.reachTolerance) !== null;
  }

  /** The nearest standing crystal the player's look reaches within `reach`, with no block in front of it. */
  crystalAimed(p: Pick<PlayerState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'sneaking'>, reach: number): { c: Crystal; d: number } | null {
    if (!this.crystals.length) return null;
    const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
    const ox = p.x, oy = p.y + eyeHeight(p), oz = p.z;
    let best: { c: Crystal; d: number } | null = null;
    for (const c of this.crystals) {
      const d = rayBox(ox, oy, oz, dx, dy, dz, crystalBox(c));
      if (d < 0 || d > reach || (best && d >= best.d)) continue;
      if (rayBlock(this.world, ox, oy, oz, dx, dy, dz, d) < d) continue;
      best = { c, d };
    }
    return best;
  }

  /**
   * A crystal is hit: it goes off at once. `by` is the player whose swing or arrow hit it; the blast is theirs. Any
   * other crystal inside the blast goes off too, as in Minecraft.
   */
  private pop(c: Crystal, by: number): void {
    const i = this.crystals.indexOf(c);
    if (i < 0) return;
    this.crystals.splice(i, 1);
    this.crystalBlast(c, by);
    for (const k of [...this.crystals]) if (Math.hypot(k.x - c.x, k.y - c.y, k.z - c.z) <= CRYSTAL.power * 2) this.pop(k, by);
  }

  /** Crystal Lite's blast: Minecraft's explosion at power 2.5, no block damage, at most CRYSTAL.maxDamage after armor. */
  private crystalBlast(c: Crystal, by: number): void {
    this.events.push({ t: 'burst', kind: 'crystal', x: c.x, y: c.y, z: c.z });
    for (let k = 0; k < 2; k++) {
      const p = this.players[k]!;
      if (!p.alive) continue;
      const b = blastAt(this.world, c.x, c.y, c.z, CRYSTAL.power, 1, true, p);
      if (!b || b.impact <= 0) continue;
      this.touch(k);
      if (this.shieldUp(k) && faces(p, c.x, c.z)) {
        this.stats[k]!.blocked++;
        this.events.push({ t: 'block', a: by, v: k, disabled: false, x: p.x, y: p.y + 1, z: p.z });
      } else {
        const from = k === by ? -1 : by;
        const { dealt } = this.hurt(k, b.damage, from, true, CRYSTAL.maxDamage);
        if (dealt > 0) {
          this.book(from, k, dealt);
          if (from >= 0) this.stats[from]!.blasts++;
          if (from >= 0) this.events.push({ t: 'hit', a: from, v: k, dmg: dealt, crit: false, sprint: false, sweep: false, smash: false, ranged: true, weapon: 'Crystal', x: p.x, y: p.y + 1.1, z: p.z, ...this.parts(p, [p.vx, p.vy, p.vz], b.damage, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)) });
          else this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'blast' });
          if (p.health <= 0) this.kill(k, 'blast', 'Crystal');
        }
      }
      p.vx += b.push[0];
      p.vy += b.push[1];
      p.vz += b.push[2];
    }
  }

  private setPhase(phase: Phase, ticks: number): void {
    this.phase = phase;
    this.phaseTicks = ticks;
    this.events.push({ t: 'phase', phase, round: this.round, score: [...this.score] });
  }

  /** End the match early because a player left (forfeit). */
  forfeit(loser: number): void {
    if (this.phase === 'matchEnd') return;
    this.winner = 1 - loser;
    this.phase = 'matchEnd';
    this.events.push({ t: 'end', winner: this.winner, score: [...this.score] });
  }

  /** Mirror the server: copy a snapshot in and remember the poses (clients and test bots use this). */
  applySnapshot(s: { tick: number; phase: Phase; phaseTicks: number; round: number; score: [number, number]; players: PlayerState[]; projectiles?: Projectile[]; crystals?: Crystal[] }): void {
    this.tick = s.tick;
    this.phase = s.phase;
    this.phaseTicks = s.phaseTicks;
    this.round = s.round;
    this.score = [s.score[0], s.score[1]];
    for (let i = 0; i < 2; i++) if (s.players[i]) Object.assign(this.players[i]!, s.players[i]);
    if (s.projectiles) this.projectiles = s.projectiles;
    if (s.crystals) this.crystals = s.crystals;
    this.record();
  }

  drain(): DuelEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}

/** Item names for the death recap and the HUD. */
export function itemName(id: keyof typeof ITEMS | null): string {
  return id ? ITEMS[id].name : 'Fist';
}
