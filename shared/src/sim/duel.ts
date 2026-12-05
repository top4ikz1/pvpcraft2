/**
 * A 1v1 duel: two players, rounds to 3, Minecraft 1.9+ combat (spec sections 5, 6, 13).
 * The same class runs on the server (authoritative), in the browser (training and bot duels) and in tests.
 */
import { BODY, COMBAT, DUEL, FIST, KITS, ARMOR, MOVE, WEAPONS, type KitId, type WeaponStats } from '../config/game.ts';
import type { MapDef, World } from '../world/world.ts';
import { boxAt, eyeHeight, height, knockback, lookVector, stepMovement, type Box, type MoveInput, type Mover } from './physics.ts';
import { inflate, rayBlock, rayBox } from './ray.ts';

export interface DuelInput extends MoveInput {
  slot: number;
  /** Swing this tick (left click). */
  attack: boolean;
  /** Player index the client's crosshair was on when it swung, or -1 for a swing at air. */
  target: number;
  /** Server tick the client was showing when it swung (for lag compensation). */
  viewTick: number;
}

export const IDLE: DuelInput = {
  forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, pitch: 0,
  slot: 0, attack: false, target: -1, viewTick: 0,
};

export interface PlayerState extends Mover {
  health: number;
  alive: boolean;
  attackTicker: number; // ticks since the last swing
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
}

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
}

export interface RoundRecap {
  dealt: number;
  taken: number;
  hits: number;
  killedBy: number; // player index or -1
  cause: 'hit' | 'fall' | 'void' | '';
  weapon: string;
}

export type Phase = 'countdown' | 'fight' | 'roundEnd' | 'matchEnd';

export type DuelEvent =
  | { t: 'swing'; p: number }
  | { t: 'hit'; a: number; v: number; dmg: number; crit: boolean; sprint: boolean; x: number; y: number; z: number }
  | { t: 'env'; p: number; dmg: number; cause: 'fall' | 'void' }
  | { t: 'death'; p: number; by: number; cause: 'hit' | 'fall' | 'void'; weapon: string }
  | { t: 'phase'; phase: Phase; round: number; score: [number, number] }
  | { t: 'round'; winner: number; score: [number, number]; recap: [RoundRecap, RoundRecap] }
  | { t: 'end'; winner: number; score: [number, number] };

interface Pose { x: number; y: number; z: number; sneaking: boolean; alive: boolean }

const HISTORY = 12;

export function newStats(): Stats {
  return { swings: 0, hits: 0, damageDealt: 0, damageTaken: 0, crits: 0, sprintHits: 0, combo: 0, longestCombo: 0, roundsWon: 0 };
}
function newRecap(): RoundRecap {
  return { dealt: 0, taken: 0, hits: 0, killedBy: -1, cause: '', weapon: '' };
}

export function weaponOf(kit: KitId, slot: number): WeaponStats {
  const id = KITS[kit].hotbar[slot];
  return id ? WEAPONS[id] : FIST;
}

/** Attack strength 0..1 (Player.getAttackStrengthScale with the usual half-tick offset). */
export function charge(p: PlayerState, w: WeaponStats): number {
  return Math.max(0, Math.min(1, (p.attackTicker + 0.5) / w.cooldownTicks));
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
  private history: Pose[][] = [];
  readonly world: World;

  constructor(readonly map: MapDef, readonly kit: KitId) {
    this.world = map.world;
    this.players = [this.spawnState(0), this.spawnState(1)];
    this.record();
    this.events.push({ t: 'phase', phase: this.phase, round: this.round, score: [...this.score] });
  }

  private spawnState(i: number): PlayerState {
    const s = this.map.spawns[i]!;
    return {
      x: s.x, y: s.y, z: s.z, vx: 0, vy: -MOVE.gravity * MOVE.verticalDrag, vz: 0, yaw: s.yaw, pitch: 0,
      onGround: true, sneaking: false, sprinting: false, hCollision: false, fallDistance: 0,
      jumpDelay: 0, sprintTrigger: 0, prevForward: false, armor: KITS[this.kit].armor,
      health: BODY.maxHealth, alive: true, attackTicker: 100, hurtTime: 0, invulnerableTime: 0, lastHurt: 0,
      slot: 0, lastAttacker: -1, lastAttackerTick: -9999, voidTicks: 0, swingTick: -100, protectedTicks: DUEL.spawnProtectTicks,
    };
  }

  /** Full reset of health, items, cooldowns and positions between rounds (section 13). */
  private resetRound(): void {
    for (let i = 0; i < 2; i++) Object.assign(this.players[i]!, this.spawnState(i));
    this.recap = [newRecap(), newRecap()];
    for (const s of this.stats) s.combo = 0;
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
    this.history.push(this.players.map((p) => ({ x: p.x, y: p.y, z: p.z, sneaking: p.sneaking, alive: p.alive })));
    if (this.history.length > HISTORY) this.history.shift();
  }

  /**
   * Check a swing against the target as the attacker saw it. Ray from the eye along the look must reach the target's
   * box within the weapon's reach, with no block in front of it. `tolerance` is 0 for the client's own check and
   * COMBAT.reachTolerance on the server.
   */
  validHit(a: number, v: number, yaw: number, pitch: number, viewTick: number, reach: number, tolerance: number): boolean {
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
      return true;
    }
    return false;
  }

  /** Apply damage with Minecraft's hurt rules (immunity window, armor, the 14 HP cap). Returns damage done. */
  private hurt(v: number, raw: number, from: number, useArmor: boolean): { dealt: number; full: boolean } {
    const t = this.players[v]!;
    if (!t.alive || raw <= 0) return { dealt: 0, full: false };
    let amount: number, full: boolean;
    if (t.invulnerableTime > COMBAT.immunityTicks) {
      if (raw <= t.lastHurt) return { dealt: 0, full: false };
      amount = raw - t.lastHurt;
      t.lastHurt = raw;
      full = false;
    } else {
      t.lastHurt = raw;
      t.invulnerableTime = COMBAT.invulnerableTicks;
      t.hurtTime = COMBAT.hurtTicks;
      amount = raw;
      full = true;
    }
    if (useArmor) amount *= 1 - ARMOR[t.armor].reduction;
    amount = Math.min(amount, COMBAT.maxHitDamage);
    amount = Math.round(amount * 100) / 100;
    t.health = Math.max(0, t.health - amount);
    if (from >= 0) {
      t.lastAttacker = from;
      t.lastAttackerTick = this.tick;
    }
    return { dealt: amount, full };
  }

  private kill(v: number, cause: 'hit' | 'fall' | 'void', weapon: string): void {
    const t = this.players[v]!;
    if (!t.alive) return;
    t.alive = false;
    const by = t.lastAttacker >= 0 && this.tick - t.lastAttackerTick <= COMBAT.killCreditTicks ? t.lastAttacker : -1;
    this.recap[v]!.killedBy = by;
    this.recap[v]!.cause = cause;
    this.recap[v]!.weapon = weapon;
    this.events.push({ t: 'death', p: v, by, cause, weapon });
  }

  step(inputs: [DuelInput | null, DuelInput | null]): void {
    if (this.phase === 'matchEnd') return;
    const locked = this.locked;
    const inp = [inputs[0] ?? { ...IDLE, yaw: this.players[0].yaw }, inputs[1] ?? { ...IDLE, yaw: this.players[1].yaw }];

    // 1. Swings and hits, judged on the state before anyone moves this tick, then applied together (fair to both).
    const hits: { a: number; v: number; raw: number; crit: boolean; sprint: boolean; weapon: string; yaw: number }[] = [];
    for (let a = 0; a < 2; a++) {
      const p = this.players[a]!, i = inp[a]!;
      p.slot = Math.max(0, Math.min(5, i.slot | 0));
      if (!i.attack || !p.alive || locked) continue;
      p.protectedTicks = 0; // spawn protection ends the moment you attack (section 13)
      const w = weaponOf(this.kit, p.slot);
      const ch = charge(p, w);
      p.attackTicker = 0;
      p.swingTick = this.tick;
      this.stats[a]!.swings++;
      this.events.push({ t: 'swing', p: a });
      const v = 1 - a;
      if (i.target !== v || !this.players[v]!.alive) continue;
      if (!this.validHit(a, v, i.yaw, i.pitch, i.viewTick, w.reach, COMBAT.reachTolerance)) continue;
      let raw = w.damage * (COMBAT.chargeBase + ch * ch * COMBAT.chargeScale);
      const strong = ch > COMBAT.strongCharge;
      const sprint = p.sprinting && strong;
      const crit = strong && p.fallDistance > 0 && !p.onGround && !p.sprinting;
      if (crit) raw *= COMBAT.critMul;
      hits.push({ a, v, raw, crit, sprint, weapon: w.name, yaw: i.yaw });
    }
    for (const h of hits) {
      const att = this.players[h.a]!, tgt = this.players[h.v]!;
      if (tgt.protectedTicks > 0) continue; // still spawn-protected: the hit does nothing
      const { dealt, full } = this.hurt(h.v, h.raw, h.a, true);
      if (dealt <= 0) continue;
      if (full) knockback(tgt, COMBAT.baseKnockback, att.x - tgt.x, att.z - tgt.z);
      if (h.sprint) {
        const r = (h.yaw * Math.PI) / 180;
        knockback(tgt, COMBAT.sprintKnockback, Math.sin(r), -Math.cos(r));
        att.vx *= COMBAT.attackerSlowOnKnockbackHit;
        att.vz *= COMBAT.attackerSlowOnKnockbackHit;
        att.sprinting = false;
      }
      const sa = this.stats[h.a]!, sv = this.stats[h.v]!;
      sa.hits++;
      sa.damageDealt += dealt;
      sv.damageTaken += dealt;
      if (h.crit) sa.crits++;
      if (h.sprint) sa.sprintHits++;
      sa.combo++;
      sa.longestCombo = Math.max(sa.longestCombo, sa.combo);
      sv.combo = 0;
      this.recap[h.a]!.dealt += dealt;
      this.recap[h.a]!.hits++;
      this.recap[h.v]!.taken += dealt;
      this.events.push({ t: 'hit', a: h.a, v: h.v, dmg: dealt, crit: h.crit, sprint: h.sprint, x: tgt.x, y: tgt.y + height(tgt) * 0.6, z: tgt.z });
      if (tgt.health <= 0) this.kill(h.v, 'hit', h.weapon);
    }

    // 2. Movement, falls and the void.
    for (let k = 0; k < 2; k++) {
      const p = this.players[k]!;
      p.attackTicker++;
      if (p.hurtTime > 0) p.hurtTime--;
      if (p.invulnerableTime > 0) p.invulnerableTime--;
      if (p.protectedTicks > 0 && !locked) p.protectedTicks--;
      if (!p.alive) continue;
      const r = stepMovement(this.world, p, inp[k]!, locked);
      if (r.fallDamage > 0 && !locked) {
        const { dealt } = this.hurt(k, r.fallDamage, -1, false);
        if (dealt > 0) {
          this.stats[k]!.damageTaken += dealt;
          this.recap[k]!.taken += dealt;
          this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'fall' });
          if (p.health <= 0) this.kill(k, 'fall', 'Fall');
        }
      }
      if (p.y < DUEL.voidY && p.alive) {
        if (p.voidTicks % 10 === 0) {
          // Void damage ignores armor and the immunity window (Minecraft's out_of_world damage).
          p.health = Math.max(0, p.health - 4);
          this.stats[k]!.damageTaken += 4;
          this.recap[k]!.taken += 4;
          this.events.push({ t: 'env', p: k, dmg: 4, cause: 'void' });
          if (p.health <= 0) this.kill(k, 'void', 'Void');
        }
        p.voidTicks++;
      }
    }

    // 3. Round flow.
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
      const done = this.score.findIndex((s) => s >= DUEL.roundsToWin);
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
  applySnapshot(s: { tick: number; phase: Phase; phaseTicks: number; round: number; score: [number, number]; players: PlayerState[] }): void {
    this.tick = s.tick;
    this.phase = s.phase;
    this.phaseTicks = s.phaseTicks;
    this.round = s.round;
    this.score = [s.score[0], s.score[1]];
    for (let i = 0; i < 2; i++) if (s.players[i]) Object.assign(this.players[i]!, s.players[i]);
    this.record();
  }

  drain(): DuelEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
