/**
 * Training and fill-in bot (spec sections 19, 34): human-like reaction delay, aim drift, missed swings, strafing,
 * sprint resets at higher levels, crit jumps. It only sees what a player could see, a few ticks late, and its swings
 * go through the same hit check as a player's. Bots always carry the BOT tag in the UI.
 */
import { BOT_LEVELS } from '../config/game.ts';
import { charge, weaponOf, type Duel, type DuelInput } from '../sim/duel.ts';
import { eyeHeight } from '../sim/physics.ts';
import { rng } from '../util/rng.ts';

interface Seen { x: number; y: number; z: number; vx: number; vz: number; alive: boolean }

function wrapDeg(a: number): number {
  a %= 360;
  if (a >= 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

export class Bot {
  private seen: Seen[] = [];
  private yaw = 0;
  private pitch = 0;
  private strafeDir = 1;
  private strafeTimer = 0;
  private wtap = 0;
  private lastHits = 0;
  private threshold = 1;
  private driftYaw = 0;
  private driftPitch = 0;
  private wantCrit = false;
  private readonly r: () => number;
  readonly level: (typeof BOT_LEVELS)[number];

  constructor(readonly me: number, level: number, seed = 1) {
    this.level = BOT_LEVELS[Math.max(0, Math.min(BOT_LEVELS.length - 1, level))]!;
    this.r = rng(seed * 7919 + me);
    this.pickThreshold();
  }

  private pickThreshold(): void {
    this.threshold = Math.min(1, this.level.waitCharge + (this.r() - 0.5) * 0.25);
  }

  think(d: Duel): DuelInput {
    const L = this.level;
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    if (this.seen.length === 0) {
      this.yaw = p.yaw;
      this.pitch = p.pitch;
    }
    this.seen.push({ x: o.x, y: o.y, z: o.z, vx: o.vx, vz: o.vz, alive: o.alive });
    if (this.seen.length > 30) this.seen.shift();
    const view = this.seen[Math.max(0, this.seen.length - 1 - L.reactionTicks)]!;

    // Aim at the remembered position, led a little by its remembered velocity.
    const lead = L.reactionTicks * 0.6;
    const tx = view.x + view.vx * lead, tz = view.z + view.vz * lead;
    const dx = tx - p.x, dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    const dy = view.y + 1.2 - (p.y + eyeHeight(p));
    this.driftYaw = this.driftYaw * 0.85 + (this.r() - 0.5) * L.aimJitterDeg * 0.6;
    this.driftPitch = this.driftPitch * 0.85 + (this.r() - 0.5) * L.aimJitterDeg * 0.3;
    const wantYaw = (-Math.atan2(dx, dz) * 180) / Math.PI + this.driftYaw;
    const wantPitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI + this.driftPitch;
    const turn = (cur: number, want: number) => {
      const diff = wrapDeg(want - cur);
      return cur + Math.max(-L.aimSpeedDeg, Math.min(L.aimSpeedDeg, diff));
    };
    this.yaw = wrapDeg(turn(this.yaw, wantYaw));
    this.pitch = Math.max(-60, Math.min(60, turn(this.pitch, wantPitch)));

    const inp: DuelInput = {
      forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false,
      yaw: this.yaw, pitch: this.pitch, slot: 0, attack: false, target: -1, viewTick: d.tick,
    };
    if (d.locked || !p.alive || !view.alive) return inp;

    // Approach, hold spacing, strafe.
    if (dist > 2.6) {
      inp.forward = 1;
      inp.sprintKey = true;
    } else if (dist < 1.6 && this.r() < 0.5) inp.forward = -1;
    if (dist < 6 && this.r() < L.strafe) {
      if (--this.strafeTimer <= 0) {
        this.strafeDir = this.r() < 0.5 ? -1 : 1;
        this.strafeTimer = 10 + Math.floor(this.r() * 25);
      }
      inp.strafe = this.strafeDir;
    }

    // Sprint reset after a landed hit (W-tap).
    const hits = d.stats[this.me]!.hits;
    if (hits > this.lastHits && this.r() < L.wtap) this.wtap = 2;
    this.lastHits = hits;
    if (this.wtap > 0) {
      this.wtap--;
      inp.forward = 0;
      inp.sprintKey = false;
    }

    // Do not walk off the island: drop any part of the movement (forward, back or sideways) that leads to a drop.
    const r = (this.yaw * Math.PI) / 180;
    const fx = -Math.sin(r), fz = Math.cos(r); // forward
    const sx = Math.cos(r), sz = Math.sin(r); // left (Minecraft's +strafe)
    const groundAt = (x: number, z: number) => {
      for (let y = Math.floor(p.y) - 1; y >= Math.floor(p.y) - 3; y--) if (d.world.solid(Math.floor(x), y, Math.floor(z))) return true;
      return false;
    };
    const look = 1.4;
    if (inp.forward !== 0 && !groundAt(p.x + fx * look * inp.forward, p.z + fz * look * inp.forward)) {
      inp.forward = 0;
      inp.sprintKey = false;
    }
    if (inp.strafe !== 0 && !groundAt(p.x + sx * look * inp.strafe, p.z + sz * look * inp.strafe)) {
      this.strafeDir = -this.strafeDir;
      inp.strafe = 0;
    }
    // Knocked towards an edge: walk back towards the middle of the island and sneak at the lip.
    if (p.onGround && !groundAt(p.x + p.vx * 4, p.z + p.vz * 4)) {
      const cx = d.world.sx / 2 - p.x, cz = d.world.sz / 2 - p.z;
      const back = cx * fx + cz * fz;
      inp.forward = back > 0 ? 1 : -1;
      inp.sneak = !groundAt(p.x + p.vx * 2, p.z + p.vz * 2);
      inp.sprintKey = false;
    }

    // Crit jumps when close and charged.
    const w = weaponOf(d.kit, 0);
    const ch = charge(p, w);
    if (p.onGround && dist < 4 && ch > 0.6 && this.r() < L.crit * 0.25) this.wantCrit = true;
    if (this.wantCrit && p.onGround) {
      inp.jump = true;
      inp.sprintKey = false;
      this.wantCrit = false;
    }

    // Swing when charged enough and the crosshair is on the target; sometimes swing and miss.
    const falling = !p.onGround && p.fallDistance > 0;
    const ready = ch >= this.threshold && (p.onGround || falling || this.r() < 0.3);
    if (ready && dist < 4.2) {
      const onTarget = d.validHit(this.me, 1 - this.me, this.yaw, this.pitch, d.tick, w.reach, 0);
      if (onTarget && this.r() >= L.missChance) {
        inp.attack = true;
        inp.target = 1 - this.me;
        this.pickThreshold();
      } else if (dist < 3.4 && this.r() < L.missChance * 0.5) {
        inp.attack = true;
        this.pickThreshold();
      }
    }
    return inp;
  }
}
