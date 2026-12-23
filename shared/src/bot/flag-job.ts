/**
 * How bots play Capture the Flag (spec sections 14, 19, 34: "fully fun with bots"). Every team has somebody who guards and
 * the rest who go for the other flag, each by a side of the arena they like. What happens changes what they do: whoever
 * has the flag runs home; when their own flag is gone they hunt whoever has it; a dropped flag is fetched or touched by
 * whoever is nearest; a mate with the flag gets company. They fight whoever stands in their way, but do not chase people
 * all over the arena. They know only what everybody is told: where a carried flag is, and what they see near them.
 */
import type { Bot } from './bot.ts';
import type { Duel } from '../sim/duel.ts';
import { countOf, type DuelInput, type PlayerState } from '../sim/state.ts';
import { Flags } from '../sim/flags.ts';
import type { World } from '../world/world.ts';
import { ashore, fieldTo, followField, groundCell, onField, type Field } from './nav.ts';

export interface Job {
  /** What to do now instead of fighting, or null to fight. `dist`: how far the player it watches is. */
  go(d: Duel, p: PlayerState, inp: DuelInput, dist: number): DuelInput | null;
  /** How much less (more) it wants to fight this player, in blocks of distance. */
  foe(d: Duel, i: number): number;
  /** While it can not move: the countdown, or waiting to come back. */
  rest(d: Duel): void;
  /** In a few words, for the owner's menu. */
  readonly what: string;
}

type Role = 'attack' | 'guard' | 'roam';
/** The ways to each flag, by lane, for all bots of one match. */
const FIELDS = new WeakMap<World, Map<string, Field>>();

export class FlagJob implements Job {
  what = '';
  private role: Role | null = null;
  private readonly lane: -1 | 0 | 1;
  private post = { x: 0, z: 0, until: 0 };
  private stuck = { x: 0, z: 0, at: 0, free: 0 };
  /** Fighting on the way: since when, and until when it lets go and runs on. */
  private busy = 0;
  private past = 0;
  constructor(private readonly b: Bot) {
    this.lane = ([0, -1, 1] as const)[Math.floor(b.r() * 3)]!;
  }

  private field(d: Duel, side: number, lane: -1 | 0 | 1 = this.lane): Field | null {
    const f = (d.goal as Flags).stand(side), all = FIELDS.get(d.world) ?? new Map<string, Field>(), key = `${side} ${lane}`;
    FIELDS.set(d.world, all);
    if (!all.has(key)) all.set(key, fieldTo(d.world, [Math.floor(f.x), f.y, Math.floor(f.z)], lane));
    return all.get(key)!;
  }
  rest(d: Duel): void {
    // The countdown is a good moment to learn the ways, one a tick.
    if (d.phase !== 'countdown') return;
    const mine = d.sides[this.b.me]!, n = (d.phaseTicks + this.b.me * 3) % 12;
    if (n === 0) this.field(d, 1 - mine);
    if (n === 6) this.field(d, mine);
  }

  /** One of three or more guards (a patient bot if there is one), two of five or more; everybody else attacks. */
  private pick(d: Duel): Role {
    const mine = d.sides[this.b.me], crew = this.b.crew.filter((x) => d.sides[x.me] === mine), all = d.sides.filter((s) => s === mine).length;
    const calm = (x: Bot) => (x.style.blockMul > 2 ? 0 : x.style.press >= 1 ? 2 : 1), order = [...crew].sort((x, y) => calm(x) - calm(y) || y.me - x.me), at = order.indexOf(this.b);
    const guards = all >= 6 ? 2 : all >= 3 ? 1 : 0;
    // Somebody has to attack: with one bot beside people, it does.
    if (at >= 0 && at < Math.min(guards, crew.length - (crew.length < all ? 0 : 1))) return 'guard';
    return at === order.length - 1 && all >= 4 && crew.length >= 3 ? 'roam' : 'attack';
  }

  foe(d: Duel, i: number): number {
    const g = d.goal as Flags, mine = d.sides[this.b.me]!, has = g.flags[mine]!.at === i;
    if (has) return this.role === 'attack' ? -10 : -40;
    if (this.role !== 'guard') return 0;
    const s = g.stand(mine), o = d.players[i]!;
    return Math.hypot(o.x - s.x, o.z - s.z) < 14 ? -12 : 12;
  }

  go(d: Duel, p: PlayerState, inp: DuelInput, dist: number): DuelInput | null {
    const { b } = this, g = d.goal as Flags, me = b.me, mine = d.sides[me]!, theirs = 1 - mine;
    this.role ??= this.pick(d);
    const own = g.flags[mine]!, other = g.flags[theirs]!, home = g.stand(mine), far = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z);
    if (this.unstick(p, inp)) return inp;
    // Somebody in the way: fight, but not for ever (a guard and whoever hunts the carrier stay on it).
    const hunts = b.foe >= 0 && own.at === b.foe, near = dist < 5.5 && b.sees(d, b.foe);
    if (near && b.t > this.past) {
      if (!this.busy) this.busy = b.t;
      // In a big crowd there is always somebody: attackers get through sooner.
      if (b.t - this.busy > (d.players.length > 8 ? 45 : 90) && this.role !== 'guard' && !hunts) {
        this.busy = 0;
        this.past = b.t + (d.players.length > 8 ? 110 : 80);
      }
    } else if (!near) this.busy = 0;
    // Close to their flag nothing else counts but somebody right in front.
    const last = this.role === 'attack' && other.at === -1 && far(g.stand(theirs)) < 16;
    const fights = near && b.t > this.past && !(last && dist > 2.4);

    if (other.at === me) {
      this.what = 'Bringing the flag home';
      const safe = own.at === -1 || g.late;
      // Right at its heels, or in front of it: a few blows, then on.
      if (dist < 2.4 && b.t % 50 < 22 && p.health > 6) return null;
      if (safe || far(home) > 9) return this.along(d, p, inp, mine);
      if (dist < 6) return null;
      return this.wander(d, p, inp, home, 6);
    }
    // A flag on the ground: the nearest of the team goes, if it is not at the other end of the world.
    const first = (o: { x: number; z: number }) => !d.players.some((q, i) => i !== me && q.alive && d.sides[i] === mine && Math.hypot(q.x - o.x, q.z - o.z) < far(o) - 1);
    if (own.at === -2 && (first(own) || far(own) < 10) && far(own) < 60 && !(dist < 2.6)) {
      this.what = 'Getting our flag back';
      return b.goTo(d, p, inp, own.x, own.y, own.z);
    }
    if (other.at === -2 && first(other) && far(other) < 60 && !(dist < 2.6)) {
      this.what = 'Picking the flag up';
      return b.goTo(d, p, inp, other.x, other.y, other.z);
    }
    // Low and nobody near: eat first.
    if (p.health <= b.level.healAt + 2 && dist > 7 && countOf(p, 'golden_apple') > 0 && p.regenTicks === 0) {
      b.setMode('eat');
      return null;
    }
    if (hunts && (this.role !== 'attack' || dist < 26 || other.at >= 0)) {
      this.what = 'Hunting the carrier';
      return null;
    }
    if (this.role === 'guard') {
      this.what = 'Guarding the flag';
      const o = b.foe >= 0 ? d.players[b.foe]! : null;
      if (o?.alive && (dist < 7 || Math.hypot(o.x - home.x, o.z - home.z) < 17)) return null;
      return far(home) > 13 ? this.along(d, p, inp, mine) : this.wander(d, p, inp, home, 7);
    }
    if (fights) {
      this.what = 'Fighting on the way';
      return null;
    }
    // Company for a mate who carries the flag.
    const mate = other.at >= 0 ? d.players[other.at]! : null;
    if (mate && far(mate) < 34) {
      this.what = 'With the carrier';
      if (dist < 9) return null;
      return far(mate) > 5 ? b.goTo(d, p, inp, mate.x, mate.y, mate.z) : this.along(d, p, inp, mine);
    }
    if (this.role === 'roam' && dist < 13 && b.t > this.past) {
      this.what = 'Holding the middle';
      return null;
    }
    this.what = 'Going for their flag';
    if (other.at >= 0) return this.along(d, p, inp, mine);
    return this.along(d, p, inp, theirs);
  }

  /** Along the ways to a side's flag. */
  private along(d: Duel, p: PlayerState, inp: DuelInput, side: number): DuelInput {
    const { b } = this, s = (d.goal as Flags).stand(side), a = groundCell(d.world, p.x, p.y, p.z, 14);
    const f = this.field(d, side), r = f && a ? followField(f, a, 7) : null;
    if (r && r.length > 1) {
      const go = b.steer(d, p, inp, r);
      if (go) return go;
    }
    // In deep water: swim to the bank.
    const out = p.fluid === 1 && f ? ashore(f, p.x, p.y, p.z) : null;
    if (out) return swim(b, p, inp, out[0] + 0.5, out[2] + 0.5);
    return b.goTo(d, p, inp, s.x, s.y, s.z);
  }
  /** Walking about round a place, with short stops, looking at the other side. */
  private wander(d: Duel, p: PlayerState, inp: DuelInput, at: { x: number; y: number; z: number }, r: number): DuelInput {
    const { b } = this;
    if (b.t > this.post.until) {
      // Somewhere that can be walked to: not into the well or behind a wall.
      const f = this.field(d, d.sides[b.me]!)!;
      let x = at.x, z = at.z;
      for (let n = 0; n < 6; n++) {
        const a = b.r() * Math.PI * 2, k = r * (0.6 + b.r() * 0.4), c = groundCell(d.world, at.x + Math.cos(a) * k, at.y + 0.5, at.z + Math.sin(a) * k, 3);
        if (!c || !onField(f, c)) continue;
        [x, z] = [c[0] + 0.5, c[2] + 0.5];
        break;
      }
      this.post = { x, z, until: b.t + 45 + Math.floor(b.r() * 45) };
    }
    if (Math.hypot(this.post.x - p.x, this.post.z - p.z) > 1.5 && this.post.until - b.t > 25) return b.goTo(d, p, inp, this.post.x, at.y, this.post.z);
    b.track((Math.atan2(-(d.world.sx / 2 - p.x), d.world.sz / 2 - p.z) * 180) / Math.PI + Math.sin(b.t * 0.05) * 40, 3, 0.5);
    return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch });
  }
  /** Held up by something for a second: a hop and a step to the side. */
  private unstick(p: PlayerState, inp: DuelInput): boolean {
    const { b } = this, s = this.stuck;
    if (b.t < s.free) {
      Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: s.free % 3 ? 1 : -1, strafe: s.free % 2 ? 1 : -1, jump: true });
      return true;
    }
    if (b.t - s.at < 24) return false;
    const moved = Math.hypot(p.x - s.x, p.z - s.z), walked = this.what !== 'Guarding the flag' && this.what !== 'Fighting on the way' && this.what !== 'Hunting the carrier' && this.what !== '';
    Object.assign(s, { x: p.x, z: p.z, at: b.t });
    if (walked && moved < 0.8) s.free = b.t + 7 + Math.floor(b.r() * 6);
    return false;
  }
}

/** Straight at a place on the bank, head above the water. */
export function swim(b: Bot, p: PlayerState, inp: DuelInput, x: number, z: number): DuelInput {
  b.track((Math.atan2(-(x - p.x), z - p.z) * 180) / Math.PI, -5, 1.2);
  return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: 1, jump: true });
}
