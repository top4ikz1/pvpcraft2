/**
 * The bot as it was on 2026-12-05 (before the human-like rework), frozen here only as a yardstick for
 * tools/bots/measure.ts. The owner found it too hard, even on Easy, and not like a real player. Not used by the game.
 */
import { BOW, CRYSTAL, ITEMS, weaponStats, type ItemId } from '../../shared/src/config/game.ts';
import type { Duel } from '../../shared/src/sim/duel.ts';
import { aimBlock, charge } from '../../shared/src/sim/control.ts';
import { eyeHeight } from '../../shared/src/sim/physics.ts';
import { blocking, countOf, IDLE, type DuelInput, type PlayerState } from '../../shared/src/sim/state.ts';
import { Block, isSolidBlock } from '../../shared/src/world/world.ts';
import { rng } from '../../shared/src/util/rng.ts';

const BOT_LEVELS = [
  { name: 'Easy', reactionTicks: 7, aimJitterDeg: 9, aimSpeedDeg: 9, waitCharge: 0.55, strafe: 0.3, wtap: 0, crit: 0, missChance: 0.35, block: 0.15, items: 0.3 },
  { name: 'Normal', reactionTicks: 5, aimJitterDeg: 5, aimSpeedDeg: 14, waitCharge: 0.8, strafe: 0.55, wtap: 0.2, crit: 0.1, missChance: 0.2, block: 0.35, items: 0.6 },
  { name: 'Hard', reactionTicks: 4, aimJitterDeg: 3, aimSpeedDeg: 20, waitCharge: 0.92, strafe: 0.75, wtap: 0.6, crit: 0.3, missChance: 0.1, block: 0.55, items: 0.85 },
  { name: 'Expert', reactionTicks: 3, aimJitterDeg: 2, aimSpeedDeg: 26, waitCharge: 0.95, strafe: 0.9, wtap: 0.9, crit: 0.45, missChance: 0.05, block: 0.7, items: 1 },
] as const;

interface Seen { x: number; y: number; z: number; vx: number; vz: number; alive: boolean; blocking: boolean; onGround: boolean }

type Mode = 'fight' | 'bow' | 'eat' | 'launch' | 'crystal' | 'wind';

function wrapDeg(a: number): number {
  a %= 360;
  if (a >= 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

/** Yaw and pitch (degrees, Minecraft convention) from an eye to a point. */
function lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): [number, number] {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez;
  return [(-Math.atan2(dx, dz) * 180) / Math.PI, (-Math.atan2(dy, Math.max(0.05, Math.hypot(dx, dz))) * 180) / Math.PI];
}

function slotOf(p: PlayerState, test: (id: ItemId) => boolean): number {
  for (let i = 0; i < p.inv.length; i++) {
    const s = p.inv[i]!;
    if (s.id && s.n > 0 && test(s.id)) return i;
  }
  return -1;
}

const isWeapon = (kind: string) => (id: ItemId) => ITEMS[id].weapon === kind;

export class OldBot {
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
  private mode: Mode = 'fight';
  private modeTicks = 0;
  private shieldTicks = 0;
  private crystalAt: { x: number; y: number; z: number } | null = null;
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

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeTicks = 0;
  }

  /** Turn toward a look at the level's aim speed. */
  private turn(wantYaw: number, wantPitch: number, fast = 1): void {
    const sp = this.level.aimSpeedDeg * fast;
    const dy = wrapDeg(wantYaw - this.yaw);
    this.yaw = wrapDeg(this.yaw + Math.max(-sp, Math.min(sp, dy)));
    const dp = wantPitch - this.pitch;
    this.pitch = Math.max(-90, Math.min(90, this.pitch + Math.max(-sp, Math.min(sp, dp))));
  }

  think(d: Duel): DuelInput {
    const L = this.level;
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    if (this.seen.length === 0) {
      this.yaw = p.yaw;
      this.pitch = p.pitch;
    }
    this.seen.push({ x: o.x, y: o.y, z: o.z, vx: o.vx, vz: o.vz, alive: o.alive, blocking: blocking(o), onGround: o.onGround });
    if (this.seen.length > 30) this.seen.shift();
    const view = this.seen[Math.max(0, this.seen.length - 1 - L.reactionTicks)]!;
    const inp: DuelInput = { ...IDLE, yaw: this.yaw, pitch: this.pitch, slot: p.slot, viewTick: d.tick };
    if (d.locked || !p.alive || !view.alive) {
      this.setMode('fight');
      this.shieldTicks = 0;
      return inp;
    }
    this.modeTicks++;
    const eyeY = p.y + eyeHeight(p);

    // Aim at the remembered position, led a little by its remembered velocity.
    const lead = L.reactionTicks * 0.6;
    const tx = view.x + view.vx * lead, tz = view.z + view.vz * lead;
    const dist = Math.hypot(tx - p.x, tz - p.z);
    this.driftYaw = this.driftYaw * 0.85 + (this.r() - 0.5) * L.aimJitterDeg * 0.6;
    this.driftPitch = this.driftPitch * 0.85 + (this.r() - 0.5) * L.aimJitterDeg * 0.3;
    const [aimYaw, aimPitch] = lookAt(p.x, eyeY, p.z, tx, view.y + 1.2, tz);

    // ---- a crystal about to go off: get away from it, or face it with the shield up when it is too late to run
    const danger = d.crystals.find((c) => c.t < CRYSTAL.warnTicks - L.reactionTicks && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < 9);
    if (danger) {
      const hasShield = p.off.id === 'shield' && p.shieldCd === 0;
      if (hasShield && danger.t <= 8 && this.r() < L.block * 2) {
        const [cy, cp] = lookAt(p.x, eyeY, p.z, danger.x, danger.y, danger.z);
        this.turn(cy, cp, 2);
        inp.use = true;
      } else {
        const away = (Math.atan2(-(p.x - danger.x), p.z - danger.z) * 180) / Math.PI;
        this.turn(away, 0, 2);
        inp.forward = 1;
        inp.sprintKey = true;
        inp.jump = p.hCollision;
      }
      this.setMode('fight');
      this.edgeGuard(d, p, inp);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      return inp;
    }

    // ---- pick what to do next
    if (this.mode === 'fight') this.pickMode(d, p, o, view, dist);

    let out: DuelInput;
    switch (this.mode) {
      case 'eat': out = this.eat(d, p, inp, aimYaw, aimPitch, dist); break;
      case 'bow': out = this.bow(d, p, inp, view, dist); break;
      case 'launch': out = this.launch(d, p, inp, aimYaw, aimPitch, dist); break;
      case 'crystal': out = this.crystal(d, p, inp, aimYaw, aimPitch); break;
      case 'wind': out = this.wind(d, p, inp, view); break;
      default: out = this.fight(d, p, inp, view, aimYaw, aimPitch, dist);
    }
    this.climb(d, p, out);
    return out;
  }

  /**
   * Walking into a block: jump up it when it is one block high, as a player would (Vine Court's middle platform);
   * slide along a taller wall or pillar instead of pushing into it.
   */
  private climb(d: Duel, p: PlayerState, inp: DuelInput): void {
    if (!p.hCollision || !p.onGround || inp.sneak || (inp.forward === 0 && inp.strafe === 0)) return;
    const r = (inp.yaw * Math.PI) / 180;
    const dx = -Math.sin(r) * inp.forward + Math.cos(r) * inp.strafe, dz = Math.cos(r) * inp.forward + Math.sin(r) * inp.strafe;
    const len = Math.hypot(dx, dz) || 1;
    const x = Math.floor(p.x + (dx / len) * 0.7), z = Math.floor(p.z + (dz / len) * 0.7), y = Math.floor(p.y + 0.01);
    const solid = (yy: number) => isSolidBlock(d.world.get(x, yy, z));
    if (solid(y) && !solid(y + 1) && !solid(y + 2)) inp.jump = true;
    else if (solid(y) && inp.strafe === 0) inp.strafe = this.strafeDir;
  }

  private pickMode(d: Duel, p: PlayerState, o: PlayerState, view: Seen, dist: number): void {
    const L = this.level;
    const apples = countOf(p, 'golden_apple');
    if (apples > 0 && p.health <= 10 && p.regenTicks === 0 && (dist > 5 || p.health <= 6) && this.r() < L.items * 0.12) {
      this.setMode('eat');
      return;
    }
    if (p.arrows > 0 && slotOf(p, (id) => id === 'bow') >= 0 && dist > 9 && dist < 28 && this.r() < L.items * 0.06) {
      this.setMode('bow');
      return;
    }
    const hasMace = slotOf(p, isWeapon('mace')) >= 0;
    const winds = countOf(p, 'wind_charge');
    if (hasMace && winds > 0 && p.windCd === 0 && p.onGround && dist > 1.5 && dist < 5.5 && this.r() < L.items * 0.05) {
      this.setMode('launch');
      return;
    }
    if (!hasMace && winds > 0 && p.windCd === 0 && dist > 4 && dist < 9 && this.r() < L.items * 0.02) {
      this.setMode('wind');
      return;
    }
    if (p.off.id === 'crystal' && p.crystalCd === 0 && view.onGround && dist > 1.5 && dist < 3.4 && this.r() < L.items * 0.08) {
      // Put it just behind the opponent: they are closer to it than the bot is.
      const ux = (o.x - p.x) / Math.max(0.1, dist), uz = (o.z - p.z) / Math.max(0.1, dist);
      const cx = Math.floor(o.x + ux * 1.2), cz = Math.floor(o.z + uz * 1.2), cy = Math.floor(o.y) - 1;
      const w = d.world;
      if (isSolidBlock(w.get(cx, cy, cz)) && w.get(cx, cy + 1, cz) === Block.Air && w.get(cx, cy + 2, cz) === Block.Air) {
        this.crystalAt = { x: cx, y: cy, z: cz };
        this.setMode('crystal');
      }
    }
  }

  /** Main-hand melee weapon for now: the axe against a raised shield, else the sword, spear or mace. */
  private meleeSlot(p: PlayerState, view: Seen): number {
    const axe = slotOf(p, isWeapon('axe'));
    if (view.blocking && axe >= 0) return axe;
    for (const k of ['sword', 'spear', 'axe', 'mace']) {
      const s = slotOf(p, isWeapon(k));
      if (s >= 0) return s;
    }
    return p.slot;
  }

  private fight(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, aimYaw: number, aimPitch: number, dist: number): DuelInput {
    const L = this.level;
    this.turn(aimYaw + this.driftYaw, aimPitch + this.driftPitch);
    inp.yaw = this.yaw;
    inp.pitch = Math.max(-60, Math.min(60, this.pitch));
    this.pitch = inp.pitch;
    inp.slot = this.meleeSlot(p, view);
    const w = weaponStats(p.inv[inp.slot]?.id ?? null);
    const spear = w.kind === 'spear';

    // Potions: thrown at your feet with the potion key.
    if (countOf(p, 'healing_potion') > 0 && p.potionCd === 0 && p.health <= 12 && this.r() < L.items * 0.3) inp.potion = true;

    // Approach, hold spacing (the spear wants to stay 2 to 3.5 blocks out), strafe.
    const far = spear ? 3.3 : 2.6, near = spear ? 2.2 : 1.6;
    if (dist > far) {
      inp.forward = 1;
      inp.sprintKey = true;
    } else if (dist < near && (spear || this.r() < 0.5)) inp.forward = -1;
    if (dist < 6 && this.r() < L.strafe) {
      if (--this.strafeTimer <= 0) {
        this.strafeDir = this.r() < 0.5 ? -1 : 1;
        this.strafeTimer = 10 + Math.floor(this.r() * 25);
      }
      inp.strafe = this.strafeDir;
    }

    // Sprint reset after a landed hit (W-tap): let go of forward for two ticks.
    const hits = d.stats[this.me]!.hits;
    if (hits > this.lastHits && this.r() < L.wtap) this.wtap = 2;
    this.lastHits = hits;
    if (this.wtap > 0) {
      this.wtap--;
      inp.forward = 0;
      inp.sprintKey = false;
    }

    const ch = inp.slot === p.slot ? charge(p, w.cooldownTicks) : 0;

    // Shield: up while waiting for the charge when the opponent is close, down when ready to swing.
    const shield = p.off.id === 'shield' && p.shieldCd === 0;
    if (shield && this.shieldTicks <= 0 && dist < 3.8 && ch < 0.5 && this.r() < L.block * 0.12) this.shieldTicks = 6 + Math.floor(this.r() * 10);
    if (this.shieldTicks > 0) {
      this.shieldTicks--;
      if (ch >= this.threshold || !shield) this.shieldTicks = 0;
      else {
        inp.use = true;
        inp.sprintKey = false;
      }
    }

    this.edgeGuard(d, p, inp);

    // Crit jumps when close and charged (never with the spear: it cannot crit).
    if (!spear && p.onGround && dist < 4 && ch > 0.6 && this.r() < L.crit * 0.25) this.wantCrit = true;
    if (this.wantCrit && p.onGround && !inp.use) {
      inp.jump = true;
      inp.sprintKey = false;
      this.wantCrit = false;
    }

    // Swing when charged enough and the crosshair is on the target; sometimes swing and miss.
    if (inp.use || inp.slot !== p.slot) return inp;
    const falling = !p.onGround && p.fallDistance > 0;
    const need = spear ? 1 : view.blocking ? 0.3 : this.threshold;
    const ready = ch >= need && (p.onGround || falling || this.r() < 0.3);
    if (ready && dist < w.reach + 1.2) {
      const onTarget = d.validHit(this.me, 1 - this.me, inp.yaw, inp.pitch, d.tick, w.reach, 0);
      if (onTarget && this.r() >= L.missChance) {
        inp.attack = true;
        inp.target = 1 - this.me;
        this.pickThreshold();
      } else if (!spear && dist < 3.4 && this.r() < L.missChance * 0.5) {
        inp.attack = true;
        this.pickThreshold();
      }
    }
    return inp;
  }

  /** Do not walk off the island or into lava: drop any part of the movement that leads to a drop. */
  private edgeGuard(d: Duel, p: PlayerState, inp: DuelInput): void {
    const r = (this.yaw * Math.PI) / 180;
    const fx = -Math.sin(r), fz = Math.cos(r); // forward
    const sx = Math.cos(r), sz = Math.sin(r); // left (Minecraft's +strafe)
    const groundAt = (x: number, z: number) => {
      for (let y = Math.floor(p.y) - 1; y >= Math.floor(p.y) - 3; y--) {
        const b = d.world.get(Math.floor(x), y, Math.floor(z));
        if (b === Block.Lava) return false;
        if (isSolidBlock(b) || b === Block.Water) return true;
      }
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
    // Knocked towards an edge: walk back towards the middle of the map and sneak at the lip.
    if (p.onGround && !groundAt(p.x + p.vx * 4, p.z + p.vz * 4)) {
      const cx = d.world.sx / 2 - p.x, cz = d.world.sz / 2 - p.z;
      const back = cx * fx + cz * fz;
      inp.forward = back > 0 ? 1 : -1;
      inp.sneak = !groundAt(p.x + p.vx * 2, p.z + p.vz * 2);
      inp.sprintKey = false;
    }
  }

  /** Golden apple: hold right mouse with the apple out for 1.6 s, backing off. */
  private eat(d: Duel, p: PlayerState, inp: DuelInput, aimYaw: number, aimPitch: number, dist: number): DuelInput {
    const slot = slotOf(p, (id) => id === 'golden_apple');
    if (slot < 0 || this.modeTicks > 50 || (dist < 2.5 && p.health > 6)) {
      this.setMode('fight');
      return { ...inp, slot: p.slot };
    }
    this.turn(aimYaw, aimPitch);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    inp.use = p.slot === slot;
    inp.forward = -1;
    this.edgeGuard(d, p, inp);
    if (p.using === 'none' && this.modeTicks > 3 && p.slot === slot && p.useDelay === 0 && p.regenTicks > 0) this.setMode('fight');
    return inp;
  }

  /** Bow: draw for a full second, aiming above the target for the drop, then let go. */
  private bow(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, dist: number): DuelInput {
    const slot = slotOf(p, (id) => id === 'bow');
    if (slot < 0 || p.arrows <= 0 || dist < 6 || this.modeTicks > 60) {
      this.setMode('fight');
      return { ...inp, slot: p.slot };
    }
    const flight = dist / BOW.speed;
    const drop = 0.5 * BOW.arrowGravity * flight * flight * 1.15;
    const [y, pt] = lookAt(p.x, p.y + eyeHeight(p), p.z, view.x + view.vx * flight, view.y + 1.1 + drop, view.z + view.vz * flight);
    this.turn(y + this.driftYaw * 0.5, pt + this.driftPitch * 0.5);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    if (p.slot !== slot) return inp;
    const drawn = p.using === 'bow' ? p.useTicks : 0;
    inp.use = !(p.using === 'bow' && drawn >= 20);
    if (p.using === 'bow' && drawn >= 20) this.setMode('fight');
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /** Wind charge at your feet with a jump, then the mace on the way down (section 6: smash). */
  private launch(d: Duel, p: PlayerState, inp: DuelInput, aimYaw: number, aimPitch: number, dist: number): DuelInput {
    const mace = slotOf(p, isWeapon('mace'));
    if (mace < 0 || this.modeTicks > 70) {
      this.setMode('fight');
      return inp;
    }
    inp.slot = mace;
    if (this.modeTicks < 40 && p.onGround && p.windCd === 0 && countOf(p, 'wind_charge') > 0) {
      // Look down, then throw and jump together.
      this.turn(aimYaw, 90, 3);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      if (this.pitch >= 75 && p.slot === mace) {
        inp.use = true;
        inp.jump = true;
      }
      return inp;
    }
    if (p.onGround && this.modeTicks > 8 && p.windCd < 5) {
      this.setMode('fight');
      return inp;
    }
    // In the air: drift toward the target and smash when falling close enough.
    this.turn(aimYaw, aimPitch, 2);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.forward = dist > 1.2 ? 1 : 0;
    inp.sprintKey = inp.forward > 0;
    const w = weaponStats('mace');
    if (p.slot === mace && !p.onGround && p.vy < 0 && p.fallDistance >= 1.5 && d.validHit(this.me, 1 - this.me, inp.yaw, inp.pitch, d.tick, w.reach, 0)) {
      inp.attack = true;
      inp.target = 1 - this.me;
      this.setMode('fight');
    }
    return inp;
  }

  /** A wind charge thrown at the opponent's feet: a push and 1 damage on a direct hit. */
  private wind(d: Duel, p: PlayerState, inp: DuelInput, view: Seen): DuelInput {
    const slot = slotOf(p, (id) => id === 'wind_charge');
    if (slot < 0 || p.windCd > 0 || this.modeTicks > 25) {
      this.setMode('fight');
      return inp;
    }
    const [y, pt] = lookAt(p.x, p.y + eyeHeight(p), p.z, view.x, view.y + 0.3, view.z);
    this.turn(y, pt, 1.5);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    if (p.slot === slot && Math.abs(wrapDeg(y - this.yaw)) < 6 && Math.abs(pt - this.pitch) < 6) inp.use = true;
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /** Crystal Lite: aim at the top of the chosen block and place it from the off-hand, then run (the danger check). */
  private crystal(d: Duel, p: PlayerState, inp: DuelInput, aimYaw: number, aimPitch: number): DuelInput {
    const c = this.crystalAt;
    if (!c || p.crystalCd > 0 || this.modeTicks > 20) {
      this.setMode('fight');
      this.turn(aimYaw, aimPitch);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      return inp;
    }
    const [y, pt] = lookAt(p.x, p.y + eyeHeight(p), p.z, c.x + 0.5, c.y + 1, c.z + 0.5);
    this.turn(y, pt, 1.5);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    const probe = { ...p, yaw: this.yaw, pitch: this.pitch };
    const hit = aimBlock(d.world, probe, (x, yy, z) => isSolidBlock(d.world.get(x, yy, z)));
    if (hit && hit.x === c.x && hit.y === c.y && hit.z === c.z && hit.ny === 1 && p.useDelay === 0) inp.use = true;
    return inp;
  }
}
