/**
 * The training dummy of the tutorial and the lessons (spec section 12): the other player, driven by a few plain rules
 * instead of the bot, so each step teaches one thing. Its inputs go through the same controls and checks as a
 * player's: it walks, turns, swings when its charge is full and raises its shield like anyone else.
 */
import type { Duel } from '../sim/duel.ts';
import { charge } from '../sim/control.ts';
import { eyeHeight } from '../sim/physics.ts';
import { IDLE, type DuelInput, type PlayerState } from '../sim/state.ts';
import { weaponStats } from '../config/game.ts';

/**
 * - stand: goes back to its spot and faces you.
 * - drift: comes to about 4 blocks from you and steps from side to side.
 * - attack: walks up and swings the item in `slot` every `gap` ticks, at full charge.
 * - shield: stands on its spot facing you with the shield up (an axe hit knocks it down as usual).
 * - pace: walks back and forth between two points.
 */
export type DummyMode = 'stand' | 'drift' | 'attack' | 'shield' | 'pace';

export interface DummyOrder {
  mode: DummyMode;
  /** Hotbar slot to hold (attack swings with it). */
  slot?: number;
  /** Ticks between swings (attack). */
  gap?: number;
  /** pace: the two ends [x1, z1, x2, z2]. */
  path?: [number, number, number, number];
}

function lookAt(p: PlayerState, tx: number, ty: number, tz: number): [number, number] {
  const dx = tx - p.x, dy = ty - (p.y + eyeHeight(p)), dz = tz - p.z;
  return [(-Math.atan2(dx, dz) * 180) / Math.PI, (-Math.atan2(dy, Math.max(0.05, Math.hypot(dx, dz))) * 180) / Math.PI];
}

/** forward and strafe that walk toward (x, z) for a player looking along `yaw`. */
function walkTo(p: PlayerState, yaw: number, x: number, z: number): { forward: number; strafe: number } {
  const dx = x - p.x, dz = z - p.z;
  const len = Math.hypot(dx, dz) || 1;
  const r = (yaw * Math.PI) / 180;
  // The movement code moves along (-sin r, cos r) for forward and (cos r, sin r) for strafe.
  const f = (dx * -Math.sin(r) + dz * Math.cos(r)) / len;
  const s = (dx * Math.cos(r) + dz * Math.sin(r)) / len;
  const m = Math.max(Math.abs(f), Math.abs(s)) || 1;
  return { forward: Math.round((f / m) * 100) / 100, strafe: Math.round((s / m) * 100) / 100 };
}

export class Dummy {
  /** Where `stand` and `shield` stay. */
  home = { x: 0, z: 0 };
  private t = 0;
  private lastSwing = -999;
  private leg = 0;

  constructor(readonly me: number) {}

  think(d: Duel, order: DummyOrder): DuelInput {
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    this.t++;
    const [yaw, pitch] = lookAt(p, o.x, o.y + 1.1, o.z);
    const inp: DuelInput = { ...IDLE, yaw, pitch, slot: order.slot ?? 0, viewTick: d.tick };
    if (d.locked || !p.alive) return inp;
    const dist = Math.hypot(o.x - p.x, o.z - p.z);
    const fromHome = Math.hypot(this.home.x - p.x, this.home.z - p.z);
    switch (order.mode) {
      case 'stand':
      case 'shield':
        if (fromHome > 0.8) Object.assign(inp, walkTo(p, yaw, this.home.x, this.home.z));
        if (order.mode === 'shield') inp.use = true;
        break;
      case 'drift': {
        if (dist > 4.5) inp.forward = 1;
        else if (dist < 3) inp.forward = -1;
        // Two seconds one way, a moment still, two seconds the other way.
        const phase = Math.floor(this.t / 40) % 4;
        inp.strafe = phase === 0 ? 1 : phase === 2 ? -1 : 0;
        break;
      }
      case 'attack': {
        if (dist > 2.4) inp.forward = 1;
        const w = weaponStats(p.inv[p.slot]?.n ? p.inv[p.slot]!.id : null);
        const gap = order.gap ?? 30;
        if (p.slot === inp.slot && dist <= Math.min(2.9, w.reach) && charge(p, w.cooldownTicks) >= 1 && this.t - this.lastSwing >= gap && o.alive) {
          inp.attack = true;
          inp.target = 1 - this.me;
          this.lastSwing = this.t;
        }
        break;
      }
      case 'pace': {
        const path = order.path ?? [this.home.x - 4, this.home.z, this.home.x + 4, this.home.z];
        const tx = this.leg === 0 ? path[0] : path[2], tz = this.leg === 0 ? path[1] : path[3];
        if (Math.hypot(tx - p.x, tz - p.z) < 0.7) this.leg = 1 - this.leg;
        Object.assign(inp, walkTo(p, yaw, tx, tz));
        break;
      }
    }
    return inp;
  }
}
