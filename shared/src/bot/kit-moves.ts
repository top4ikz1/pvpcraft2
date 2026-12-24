/**
 * How bots play the kits of 2026-12-23 (docs/kits/PLAN.md): throwing the trident and flying with the other one, fireballs
 * at the feet, a TNT cart and the arrow that sets it off, pearls to get close or back onto the island, and Sumo, where
 * the middle of the ring is worth more than a hit. They aim with the same slow hand and wait the same reaction times as
 * everything else a bot does (bot.ts), and nobody uses a thing more often than their level's `items`.
 */
import type { Bot, Seen } from './bot.ts';
import type { Duel } from '../sim/duel.ts';
import { FIREBALL, TRIDENT, type ItemId } from '../config/game.ts';
import { PEARL } from '../config/bedwars.ts';
import { aimBlock } from '../sim/control.ts';
import { eyeHeight } from '../sim/physics.ts';
import type { DuelInput, PlayerState } from '../sim/state.ts';
import { Block, isSolidBlock } from '../world/world.ts';

export type KitMode = 'trident' | 'dash' | 'fireball' | 'cart' | 'tnt' | 'pearl';
export const KIT_MODES: Record<KitMode, string> = { trident: 'Throws the trident', dash: 'Flies at you', fireball: 'Fireball', cart: 'TNT cart', tnt: 'TNT', pearl: 'Pearl' };

interface XYZ { x: number; y: number; z: number }
const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;
const slotOf = (p: PlayerState, id: ItemId): number => p.inv.findIndex((s) => s.id === id && s.n > 0);

export class KitMoves {
  /** The block a cart or TNT goes on; where a pearl should land, and the pitch that gets it there. */
  private at: XYZ | null = null;
  private lob = 0;
  /** Where it last stood, to get back to after a fall off the edge. */
  private safe: XYZ | null = null;
  private falls = 0;
  constructor(private readonly b: Bot) {}

  // ------------------------------------------------------------------ what for, and when

  /** Anything of the kit worth doing now? Then the bot is in that mode. */
  pick(d: Duel, p: PlayerState, view: Seen, dist: number): boolean {
    const { b } = this, I = b.level.items, go = (m: KitMode, chance: number) => {
      if (b.r() >= chance) return false;
      b.setMode(m);
      return true;
    };
    const has = (id: ItemId) => slotOf(p, id) >= 0, up = view.y - p.y;
    if (has('trident') && dist > 4.5 && dist < 26 && go('trident', I * 0.6)) return true;
    if (has('riptide') && p.pearlCd === 0 && p.onGround && dist > 4 && dist < 11 && up < 3 && this.floorTo(d, p, view, 5) && go('dash', I * 0.35)) return true;
    // Also at somebody standing on a tower of wool: it takes the tower away.
    if (has('fireball') && p.windCd === 0 && (dist > 3 || up > 1.8) && dist < 18 && go('fireball', I * (up > 1.8 ? 0.9 : 0.5))) return true;
    if (has('cart') && p.arrows > 0 && slotOf(p, 'bow') >= 0 && view.onGround) {
      // One of its own standing next to them already: shoot it.
      const mine = d.crystals.find((k) => k.cart && k.owner === b.me && Math.hypot(k.x - view.x, k.z - view.z) < 2.6);
      if (mine) this.at = { x: Math.floor(mine.x), y: Math.floor(mine.y) - 1, z: Math.floor(mine.z) };
      if ((mine || (dist > 1.8 && dist < 4.2 && this.spot(d, p, view, dist, 0.9))) && go('cart', I * (mine ? 0.9 : 0.5))) return true;
    }
    if (p.kit === 'fireball' && has('tnt') && dist > 2 && dist < 4 && view.onGround && this.spot(d, p, view, dist, 0.6) && go('tnt', I * 0.12)) return true;
    if (has('pearl') && p.pearlCd === 0 && p.onGround && dist > 11 && dist < 34 && view.onGround && p.health > 7 && b.r() < I * 0.15) {
      this.at = { x: view.x + view.vx * 12, y: view.y, z: view.z + view.vz * 12 };
      if (this.aimLob(p)) return go('pearl', 1);
    }
    return false;
  }

  /** The floor near them for a cart: `past` blocks behind them, seen from here. */
  private spot(d: Duel, p: PlayerState, view: Seen, dist: number, past: number): boolean {
    const ux = (view.x - p.x) / Math.max(0.1, dist), uz = (view.z - p.z) / Math.max(0.1, dist), w = d.world;
    const x = Math.floor(view.x + ux * past), z = Math.floor(view.z + uz * past), y = Math.floor(view.y + 0.01) - 1;
    if (!isSolidBlock(w.get(x, y, z)) || w.get(x, y + 1, z) !== Block.Air) return false;
    this.at = { x, y, z };
    return true;
  }
  /** Is there ground all the way to them and `more` blocks past them? */
  private floorTo(d: Duel, p: PlayerState, view: Seen, more: number): boolean {
    const dx = view.x - p.x, dz = view.z - p.z, len = Math.hypot(dx, dz) || 1;
    for (let k = 1; k <= len + more; k++) if (!this.floor(d, p.x + (dx / len) * k, Math.max(p.y, view.y), p.z + (dz / len) * k, 5)) return false;
    return true;
  }
  private floor(d: Duel, x: number, y: number, z: number, deep: number): boolean {
    for (let k = 0; k <= deep; k++) if (isSolidBlock(d.world.get(Math.floor(x), Math.floor(y) - k, Math.floor(z)))) return true;
    return false;
  }
  /** The pitch with which a pearl from here lands nearest to `at`; false when none comes close. */
  private aimLob(p: PlayerState): boolean {
    const t = this.at!, far = Math.hypot(t.x - p.x, t.z - p.z);
    let best = 2.5;
    for (let pitch = -62; pitch <= 12; pitch += 3) {
      const r = (pitch * Math.PI) / 180;
      let h = 0, y = p.y + eyeHeight(p), vh = Math.cos(r) * PEARL.speed, vy = -Math.sin(r) * PEARL.speed;
      for (let k = 0; k < 110 && !(vy < 0 && y <= t.y); k++) {
        h += vh;
        y += vy;
        vh *= PEARL.drag;
        vy = vy * PEARL.drag - PEARL.gravity;
      }
      const off = Math.abs(h - far) + Math.max(0, t.y - y - 1);
      if (off < best) { best = off; this.lob = pitch; }
    }
    return best < 2.5;
  }

  // ------------------------------------------------------------------ doing it

  private look(p: PlayerState, inp: DuelInput, x: number, y: number, z: number, speed: number): number {
    const ex = p.x, ey = p.y + eyeHeight(p), ez = p.z;
    const yaw = (-Math.atan2(x - ex, z - ez) * 180) / Math.PI, pitch = (-Math.atan2(y - ey, Math.max(0.05, Math.hypot(x - ex, z - ez))) * 180) / Math.PI;
    return this.turn(inp, yaw, pitch, speed);
  }
  /** Turn there; how many degrees it is off now. */
  private turn(inp: DuelInput, yaw: number, pitch: number, speed: number): number {
    const { b } = this;
    b.track(yaw, pitch, speed);
    inp.yaw = b.yaw;
    inp.pitch = b.pitch;
    return Math.max(Math.abs(wrap(yaw - b.yaw)), Math.abs(pitch - b.pitch));
  }

  run(m: KitMode, d: Duel, p: PlayerState, inp: DuelInput, view: Seen, dist: number, side: number): DuelInput {
    const { b } = this, L = b.level, id: ItemId = m === 'dash' ? 'riptide' : m, slot = slotOf(p, id), over = (): DuelInput => { b.setMode('fight'); return { ...inp, slot: p.slot }; };
    if (m === 'cart') return this.cart(d, p, inp, view, over);
    if (slot < 0 || b.modeTicks > (m === 'trident' ? 45 : 26)) return over();
    inp.slot = slot;
    const held = p.slot === slot && p.useDelay === 0;
    if (m === 'trident') {
      const flight = dist / TRIDENT.speed, lead = flight * (0.4 + 0.6 * L.predict), drop = 0.5 * TRIDENT.gravity * flight * flight;
      const off = this.look(p, inp, view.x + view.vx * lead, view.y + 1.05 + drop, view.z + view.vz * lead, 1);
      const drawn = p.using === 'trident' ? p.useTicks : 0;
      if (drawn >= TRIDENT.holdTicks + 1 && (off < 3 || drawn > 24)) b.setMode('fight'); // lets go
      else inp.use = p.slot === slot;
      inp.strafe = side;
      if (dist < 6) inp.forward = -1;
    } else if (m === 'dash') {
      if (p.pearlCd > 0) return over();
      if (this.look(p, inp, view.x, view.y + 1.2, view.z, 1.4) < 6 && held) { inp.use = true; b.setMode('fight'); }
    } else if (m === 'fireball') {
      if (p.windCd > 0) return over();
      const lead = (dist / FIREBALL.speed) * (0.4 + 0.6 * L.predict), high = view.y - p.y > 1.8;
      const off = this.look(p, inp, view.x + view.vx * lead, view.y + (high ? -0.4 : view.onGround ? 0.2 : 0.9), view.z + view.vz * lead, 1.3);
      if (off < 5 && held) { inp.use = true; b.setMode('fight'); }
      inp.forward = dist > 7 ? 1 : 0;
      inp.strafe = side;
    } else if (m === 'tnt') {
      if (this.onTo(d, p, inp) && held) {
        inp.use = true;
        b.easeUntil = b.t + 26; // and away from it
        b.setMode('fight');
      }
    } else if (m === 'pearl') {
      const t = this.at!;
      if (p.pearlCd > 0) return over();
      if (this.turn(inp, (-Math.atan2(t.x - p.x, t.z - p.z) * 180) / Math.PI, this.lob, 1.4) < 3 && held) { inp.use = true; b.setMode('fight'); }
    }
    b.edgeGuard(d, p, inp);
    return inp;
  }

  /** Looking at the top of the block picked, near enough to set something on it. */
  private onTo(d: Duel, p: PlayerState, inp: DuelInput): boolean {
    const c = this.at!;
    this.look(p, inp, c.x + 0.5, c.y + 1, c.z + 0.5, 1.4);
    const hit = aimBlock(d.world, { ...p, yaw: this.b.yaw, pitch: this.b.pitch }, (x, y, z) => isSolidBlock(d.world.get(x, y, z)));
    return !!hit && hit.x === c.x && hit.y === c.y && hit.z === c.z && hit.ny === 1;
  }

  /** Set a cart by them, step back, and put an arrow into it while they are still there. */
  private cart(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, over: () => DuelInput): DuelInput {
    const { b } = this, c = this.at, mine = c && d.crystals.find((k) => k.cart && k.owner === b.me && Math.floor(k.x) === c.x && Math.floor(k.z) === c.z);
    if (!c || b.modeTicks > 75) return over();
    if (!mine) {
      const slot = slotOf(p, 'cart');
      if (slot < 0 || b.modeTicks > 26) return over();
      inp.slot = slot;
      if (this.onTo(d, p, inp) && p.slot === slot && p.useDelay === 0) inp.use = true;
      b.edgeGuard(d, p, inp);
      return inp;
    }
    const bow = slotOf(p, 'bow'), own = Math.hypot(mine.x - p.x, mine.z - p.z), theirs = Math.hypot(mine.x - view.x, mine.z - view.z);
    if (bow < 0 || p.arrows <= 0 || theirs > 5) return over();
    inp.slot = bow;
    const off = this.look(p, inp, mine.x, mine.y + 0.55, mine.z, 1.4), drawn = p.using === 'bow' ? p.useTicks : 0;
    if (own < 4) inp.forward = -1;
    inp.use = p.slot === bow && !(drawn >= 10 && off < 5 && theirs < 3.2 && (own > 3.2 || (own > 2.4 && drawn > 24)));
    if (p.using === 'bow' && !inp.use) b.setMode('fight');
    b.edgeGuard(d, p, inp);
    return inp;
  }

  // ------------------------------------------------------------------ off the edge

  /** Nothing but air below: a pearl or the riptide trident back to where it last stood, once it has noticed. */
  save(d: Duel, p: PlayerState, inp: DuelInput): DuelInput | null {
    const { b } = this;
    if (p.onGround) {
      this.safe = { x: p.x, y: p.y, z: p.z };
      this.falls = 0;
      return null;
    }
    const slot = [slotOf(p, 'pearl'), slotOf(p, 'riptide')].find((s) => s >= 0) ?? -1;
    if (!this.safe || slot < 0 || p.pearlCd > 0 || p.vy > -0.25 || p.y > this.safe.y - 1 || this.floor(d, p.x, p.y, p.z, 14)) return null;
    // Some falls it is too slow, or does not think of it.
    if (!this.falls) this.falls = b.r() < b.level.items * 0.8 ? 1 : -1;
    if (this.falls < 0) return null;
    const cx = d.world.sx / 2 - this.safe.x, cz = d.world.sz / 2 - this.safe.z, l = Math.hypot(cx, cz) || 1;
    this.at = { x: this.safe.x + (cx / l) * 1.5, y: this.safe.y, z: this.safe.z + (cz / l) * 1.5 };
    inp.slot = slot;
    const pearl = p.inv[slot]!.id === 'pearl';
    if (pearl && !this.aimLob(p)) return null;
    const yaw = (-Math.atan2(this.at.x - p.x, this.at.z - p.z) * 180) / Math.PI;
    const off = this.turn(inp, yaw, pearl ? this.lob : -68, 1.8);
    if (off < 7 && p.slot === slot && p.useDelay === 0) inp.use = true;
    return inp;
  }

  // ------------------------------------------------------------------ Sumo

  /** Sumo: keep the middle, and get round whoever has it; in the air back towards the ring. */
  sumo(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, dist: number): void {
    const cx = d.world.sx / 2 - p.x, cz = d.world.sz / 2 - p.z, mine = Math.hypot(cx, cz), theirs = Math.hypot(d.world.sx / 2 - view.x, d.world.sz / 2 - view.z);
    const r = (inp.yaw * Math.PI) / 180, ahead = (-Math.sin(r) * cx + Math.cos(r) * cz) / Math.max(0.1, mine), left = (Math.cos(r) * cx + Math.sin(r) * cz) / Math.max(0.1, mine);
    if (!p.onGround ? mine > 3 : mine > 6.4) {
      // Thrown towards the edge, or standing on it: nothing matters but getting back in.
      if (this.b.level.items < 0.5 && this.b.r() < 0.4) return;
      inp.forward = ahead > 0.25 ? 1 : ahead < -0.25 ? -1 : 0;
      inp.strafe = left > 0.25 ? 1 : left < -0.25 ? -1 : 0;
      inp.sprintKey = inp.forward > 0;
      inp.jump = false;
    } else if (mine > theirs + 0.6 && mine > 2.5 && dist < 5) {
      inp.strafe = left > 0 ? 1 : -1;
    }
  }
}

/** The bow kit keeps its distance and shoots; the sword is for when that did not work. */
export const keepsAway = (p: PlayerState): boolean => p.kit === 'bow';
