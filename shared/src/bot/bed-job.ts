/**
 * How bots play BedWars Lite (spec sections 13 to 15, 19, 34). Every team has somebody who stays home first, covers the bed
 * and guards it; the others go for the nearest bed, or for the gems in the middle. They shop at home with the money they
 * have, bridge the gaps with the same button players have, clear the blocks round a bed and break it. Once a bed is gone,
 * its team has to be hunted; once their own is gone, nobody stays home any more. In sudden death everybody goes to the
 * middle before the ring does.
 */
import type { Bot } from './bot.ts';
import type { Job } from './flag-job.ts';
import type { Duel } from '../sim/duel.ts';
import { blocksIn } from '../sim/duel.ts';
import { countOf, type DuelInput, type PlayerState } from '../sim/state.ts';
import { eyeHeight, lookVector } from '../sim/physics.ts';
import { aimBlock } from '../sim/control.ts';
import type { Beds } from '../sim/beds.ts';
import { ITEMS, type ItemId } from '../config/game.ts';
import type { WareId } from '../config/bedwars.ts';
import { Block, isReplaceable, isSolidBlock } from '../world/world.ts';
import { islesOf, type Isles, type Link } from './isles.ts';
import { findPath, groundCell, type Cell } from './nav.ts';

type Role = 'home' | 'rush' | 'gems';
const near2 = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

export class BedJob implements Job {
  what = '';
  private role: Role | null = null;
  private cross: Link | null = null;
  private crossAt = 0;
  private target = -1;
  private chosen = -999;
  private shopAt = 0;
  private back = 0;
  /** Covering the bed got nowhere: not again before this. */
  private coverFrom = 0;
  private coverNow = { left: 0, at: 0 };
  private stuck = { x: 0, z: 0, at: 0, free: 0 };
  private post = { x: 0, z: 0, until: 0 };
  private readonly careful: boolean;
  constructor(private readonly b: Bot) {
    this.careful = b.r() < b.level.items;
  }

  rest(d: Duel): void {
    this.cross = null;
    // Swords and armor can be bought while waiting to come back.
    if (d.goal!.back[this.b.me]! > 0 && this.b.t % 20 === 0) this.shop(d, d.players[this.b.me]!);
    if (d.phase === 'countdown' && d.phaseTicks === 60 - this.b.me) this.isles(d);
  }
  private isles(d: Duel): Isles {
    return islesOf(d.world, d.goal!.bases[0]!.spawns[0]!.y);
  }

  /** The first bot of a team stays home at the start; the second goes for a bed, the third for gems. A bot alone does all. */
  private pick(d: Duel): Role {
    const mine = d.sides[this.b.me], crew = this.b.crew.filter((x) => d.sides[x.me] === mine), team = d.sides.filter((s) => s === mine).length;
    const calm = (x: Bot) => (x.style.blockMul > 2 ? 0 : x.style.press >= 1 ? 2 : 1), at = [...crew].sort((x, y) => calm(x) - calm(y) || x.me - y.me).indexOf(this.b);
    // Beside a person: the bot looks after the bed.
    return team === 1 ? (this.b.r() < 0.5 ? 'rush' : 'gems') : at === 0 ? 'home' : team === 2 ? (this.b.r() < 0.5 ? 'rush' : 'gems') : (['home', 'rush', 'gems', 'rush'] as const)[at % 4]!;
  }

  foe(d: Duel, i: number): number {
    const g = d.goal as Beds, mine = d.sides[this.b.me]!, o = d.players[i]!, m = g.middle(mine);
    if (near2(o, m.x, m.z) < 15 && Math.abs(o.y - m.y) < 8) return -14;
    return this.role === 'home' ? 14 : 0;
  }

  go(d: Duel, p: PlayerState, inp: DuelInput, dist: number): DuelInput | null {
    const out = this.next(d, p, inp, dist);
    // On a bridge it holds the bridging button, as anybody would who does not want to fall.
    if (out && !out.jump && !this.leaping && !this.stepDown(d, p) && [-0.3, 0.3].some((a) => [-0.3, 0.3].some((c) => d.world.isPlaced(Math.floor(p.x + a), Math.floor(p.y - 0.5), Math.floor(p.z + c))))) out.bridge = true;
    this.leaping = false;
    return out;
  }
  private leaping = false;
  /** It stands at a gem spot until the next one comes. */
  private waits = false;

  private next(d: Duel, p: PlayerState, inp: DuelInput, dist: number): DuelInput | null {
    const { b } = this, g = d.goal as Beds, mine = d.sides[b.me]!, home = g.middle(mine), isles = this.isles(d);
    this.role ??= this.pick(d);
    if (this.unstick(p, inp)) {
      const dug = b.t < this.digUntil ? this.dig(d, p, inp) : null;
      if (!dug) {
        inp.jump = p.onGround && this.step(d, p);
        b.edgeGuard(d, p, inp);
      }
      return dug ?? inp;
    }
    if (dist < 12 && !b.sees(d, b.foe)) dist = Math.max(dist, 12); // behind something: not a fight yet
    const time = d.tick, atHome = g.near(b.me, mine);
    if (atHome && b.t >= this.shopAt) {
      // One thing at a time, as fast as fingers go.
      this.shopAt = b.t + (this.shop(d, p) ? 9 + Math.floor(b.r() * 10) : 24);
    }
    const wool = this.blocks(p), o = b.foe >= 0 ? d.players[b.foe]! : null;
    const guests = o?.alive && near2(o, home.x, home.z) < 15 && Math.abs(o.y - home.y) < 8;

    // On a bridge: finish it, unless somebody is right there.
    if (this.cross) {
      const go = this.over(d, p, inp, isles, dist);
      if (go !== undefined) return go;
    }
    if (dist < 5 && !this.breaking(d, p)) {
      this.what = 'Fighting';
      return null;
    }
    if (this.back > b.t) return this.away(d, p, inp);
    // The ring comes: into the middle, in good time.
    if (d.ring && (g.late || d.ring.wait < 500) && (d.inside(p) < 14 || g.late)) {
      const c = { x: d.world.sx / 2, z: d.world.sz / 2 - 6 };
      this.what = 'To the middle';
      if (near2(p, c.x, d.world.sz / 2) > 11 || dist === Infinity) return this.reach(d, p, inp, isles, c.x, home.y, c.z) ?? this.wander(d, p, inp, 8);
      return null; // whoever is left: at them
    }
    if (this.role === 'home') {
      const young = time < (g.kind === 'full' ? 4200 : 1500) + (this.careful ? 900 : 0);
      if (guests && dist < 20) {
        this.what = 'Guarding the bed';
        return null;
      }
      if (g.beds[mine] && atHome) {
        const c = this.cover(d, p, inp);
        if (c) return c;
      }
      if (g.beds[mine] && young) {
        this.what = 'Guarding the bed';
        return atHome ? this.wander(d, p, inp, 6) : this.reach(d, p, inp, isles, home.x, home.y, home.z);
      }
      if (!young || !g.beds[mine]) this.role = 'rush';
    }
    // Everybody covers the bed a little before they leave, when they have blocks to spare.
    const t = this.aimAt(d, isles, p), need = atHome && t >= 0 ? this.needs(d, isles, mine, t) : 0;
    this.want = Math.min(60, need + 6);
    if (g.beds[mine] && atHome && wool > need + 14 && this.careful) {
      const c = this.cover(d, p, inp);
      if (c) return c;
    }
    if (this.role === 'gems') {
      const w = g.purse[b.me]!, next = g.price(b.me, 'sword'), arm = g.price(b.me, 'armor');
      const rich = [next, arm].some((x) => x?.[0] === 'gem' && w.gem >= x[1]) || w.gem >= 5;
      if (rich && !atHome) {
        this.what = 'Home with the gems';
        return this.reach(d, p, inp, isles, home.x, home.y, home.z);
      }
      const spots = d.map.gems!.map((s, i) => ({ s, v: near2(p, s.x, s.z) + g.gems[i]! / 5 })).sort((x, y) => x.v - y.v);
      if (spots[0] && !rich && !(atHome && wool < Math.min(need, 26)) && time < (g.kind === 'full' ? 9000 : 5200)) {
        this.what = 'Collecting gems';
        const s = spots[0].s;
        this.waits = near2(p, s.x, s.z) < 1.6;
        return near2(p, s.x, s.z) < 0.9 ? this.look(d, p, inp) : this.reach(d, p, inp, isles, s.x, s.y, s.z);
      }
    }
    // Not without blocks: a while at home first.
    if (atHome && wool < need) {
      this.what = 'Saving for blocks';
      return this.wander(d, p, inp, 5);
    }
    // The long game: nobody sets out with the wooden sword and in cloth.
    if (g.kind === 'full' && atHome && !guests && time < 3600 && (g.purse[b.me]!.sword < 1 || g.purse[b.me]!.armor < 1)) {
      this.what = 'Getting ready';
      return this.wander(d, p, inp, 6);
    }
    if (t < 0) return dist < 60 ? null : this.wander(d, p, inp, 6);
    const goal = g.middle(t), bed = g.bases[t]!.bed!;
    if (g.beds[t]) {
      this.what = 'Going for a bed';
      if (Math.abs(p.y - bed.y) < 3 && near2(p, goal.x, goal.z) < 4) return this.smash(d, p, inp, t);
      return this.reach(d, p, inp, isles, goal.x, goal.y, goal.z);
    }
    // Their bed is gone: whoever is left of them.
    this.what = 'Hunting';
    const left = d.players.flatMap((q, i) => (q.alive && d.sides[i] === t ? [q] : [])).sort((x, y) => near2(p, x.x, x.z) - near2(p, y.x, y.z))[0];
    if (!left) return this.reach(d, p, inp, isles, goal.x, goal.y, goal.z) ?? this.wander(d, p, inp, 6);
    if (near2(p, left.x, left.z) < 9) return null;
    return this.reach(d, p, inp, isles, left.x, left.y, left.z);
  }

  // ---------------------------------------------------------------- the shop
  private blocks(p: PlayerState): number {
    return countOf(p, 'wool') + countOf(p, 'tough');
  }
  /** Buys the next thing it needs and can pay. True when it bought something. */
  private shop(d: Duel, p: PlayerState): boolean {
    const g = d.goal as Beds, { b } = this, me = b.me, ok = (id: WareId) => !g.whyNot(me, id), w = g.purse[me]!;
    if (!g.canShop(me)) return false;
    const wool = this.blocks(p), list: WareId[] = [];
    if (wool < (this.role === 'home' ? 16 : this.want)) list.push('wool');
    list.push('sword', 'armor');
    if (countOf(p, 'golden_apple') < 1 && w.sword > 0) list.push('apple');
    if (w.sword > 0 && w.armor > 0) {
      if (b.level.reactMs < 400 && !w.bow && b.style.press < 1) list.push('bow');
      if (w.bow && p.arrows < 4) list.push('arrows');
      if (countOf(p, 'tnt') < 1 && this.role !== 'home') list.push('tnt');
      if (g.kind === 'full') list.push('money', 'sharp', 'guard', 'heal', ...(this.role === 'home' ? (['slow', 'alarm'] as const) : []), 'potion');
      list.push('wool');
    }
    // Saves for the next sword or armor instead of spending the same money on small things.
    const saving = (['sword', 'armor'] as const).map((id) => g.price(me, id)).find((x) => x && x[0] === 'gold');
    for (const id of list) {
      const price = g.price(me, id);
      if (!price || !ok(id) || (id === 'wool' && wool >= 60)) continue;
      if (saving && price[0] === 'gold' && id !== 'sword' && id !== 'armor' && w.gold - price[1] < saving[1] - 2 && b.r() < b.level.items) continue;
      return d.act(me, { do: 'buy', id }) === '';
    }
    return false;
  }

  // ---------------------------------------------------------------- getting there
  /** The nearest enemy bed, counted as it has to be walked and built; the choice stays for a while. */
  private aimAt(d: Duel, isles: Isles, p: PlayerState): number {
    const g = d.goal as Beds, mine = d.sides[this.b.me]!;
    if (this.target >= 0 && g.inIt(this.target) && this.b.t - this.chosen < 700) return this.target;
    const from = this.isle(isles, p);
    let best = -1, low = Infinity;
    g.bases.forEach((_, s) => {
      if (s === mine || !g.inIt(s)) return;
      const m = g.middle(s), way = from < 0 ? null : isles.way(d.world, from, isles.at(m.x, m.z), d.tick);
      const v = (way ? way.reduce((n, l) => n + l.gap * 1.5 + 14, 0) : 200) + near2(p, m.x, m.z) * 0.3 + (g.beds[s] ? 0 : 15) + this.b.r() * 26;
      if (v < low) { low = v; best = s; }
    });
    this.chosen = this.b.t;
    return (this.target = best);
  }
  private isle(isles: Isles, p: PlayerState): number {
    return isles.near(p.x, p.z, 1.6)?.i ?? -1;
  }
  /** How many blocks the way to a side's bed still takes. */
  private needs(d: Duel, isles: Isles, side: number, to: number): number {
    const g = d.goal as Beds, m = g.middle(side), t = g.middle(to), way = isles.way(d.world, isles.at(m.x, m.z), isles.at(t.x, t.z), d.tick);
    return Math.min(60, (way ?? []).reduce((n, l) => n + (this.pathOver(d, l) ? 0 : Math.ceil(l.gap * 1.1)), 0));
  }
  /** Blocks it wants in hand before it leaves. */
  private want = 40;
  private pathOver(d: Duel, l: Link): boolean {
    const n = Math.ceil(l.gap);
    for (let k = 1; k < n; k++) if (!isSolidBlock(d.world.get(Math.round(l.a[0] + ((l.b[0] - l.a[0]) * k) / n), l.a[1] - 1, Math.round(l.a[2] + ((l.b[2] - l.a[2]) * k) / n)))) return false;
    return true;
  }

  /** Towards a place, over as many islands as it takes. */
  private reach(d: Duel, p: PlayerState, inp: DuelInput, isles: Isles, x: number, y: number, z: number): DuelInput | null {
    const { b } = this, from = this.isle(isles, p), to = isles.at(x, z);
    if (from < 0) {
      // On somebody's bridge, or on top of something: to the nearest island, building if it must.
      const l = isles.near(p.x, p.z, 26), a = groundCell(d.world, p.x, p.y, p.z);
      if (!l || (a && findPath(d.world, a, l.c, 1200))) return this.walk(d, p, inp, l ? l.c[0] + 0.5 : x, l ? l.c[1] : y, l ? l.c[2] + 0.5 : z);
      this.cross = { a: a ?? [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)], b: l.c, from: -1, to: l.i, gap: l.d };
      this.crossAt = b.t;
      return this.over(d, p, inp, isles, Infinity) ?? inp;
    }
    if (from === to || to < 0) return this.walk(d, p, inp, x, y, z);
    const l = isles.way(d.world, from, to, d.tick)?.[0];
    if (!l) return this.walk(d, p, inp, x, y, z);
    if (near2(p, l.a[0] + 0.5, l.a[2] + 0.5) > 1.3) return this.walk(d, p, inp, l.a[0] + 0.5, l.a[1], l.a[2] + 0.5);
    if (this.blocks(p) < 2 && !this.pathOver(d, l)) return this.poor(d, p, inp, isles);
    this.cross = l;
    this.crossAt = b.t;
    return this.over(d, p, inp, isles, Infinity) ?? inp;
  }
  /** No blocks and no way home: with its bed standing it jumps, and is back at home after five seconds. */
  private leap(d: Duel, p: PlayerState, inp: DuelInput, isles: Isles): DuelInput | null {
    const { b } = this, g = d.goal as Beds, i = this.isle(isles, p), l = isles.links.filter((x) => x.from === i).sort((x, y) => near2(p, x.a[0], x.a[2]) - near2(p, y.a[0], y.a[2]))[0];
    if (!g.beds[d.sides[b.me]!] || g.late) return null;
    this.what = 'Jumping: no way home';
    this.leaping = true;
    if (l && near2(p, l.a[0] + 0.5, l.a[2] + 0.5) > 1.2) return this.walk(d, p, inp, l.a[0] + 0.5, l.a[1], l.a[2] + 0.5);
    b.track(l ? (Math.atan2(-(l.b[0] + 0.5 - p.x), l.b[2] + 0.5 - p.z) * 180) / Math.PI : b.yaw, 20, 1.1);
    return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: 1, strafe: l ? 0 : 1, sprintKey: true });
  }
  /** No blocks left and a gap ahead: home for more, or fight whoever is here. */
  private poor(d: Duel, p: PlayerState, inp: DuelInput, isles: Isles): DuelInput | null {
    const g = d.goal as Beds, m = g.middle(d.sides[this.b.me]!), way = isles.way(d.world, this.isle(isles, p), isles.at(m.x, m.z), d.tick);
    this.what = 'Out of blocks';
    if (g.near(this.b.me, d.sides[this.b.me]!)) return this.wander(d, p, inp, 5);
    if (!way || !way.every((l) => this.pathOver(d, l))) return this.leap(d, p, inp, isles) ?? this.wander(d, p, inp, 5);
    const l = way[0];
    if (!l || near2(p, l.a[0] + 0.5, l.a[2] + 0.5) > 1.3) return this.walk(d, p, inp, l ? l.a[0] + 0.5 : m.x, m.y, l ? l.a[2] + 0.5 : m.z);
    this.cross = l;
    this.crossAt = this.b.t;
    return this.over(d, p, inp, isles, Infinity) ?? inp;
  }
  /** Over a gap with the bridging button. undefined: it is over (or gave up). */
  private over(d: Duel, p: PlayerState, inp: DuelInput, isles: Isles, dist: number): DuelInput | null | undefined {
    const { b } = this, l = this.cross!, x = l.b[0] + 0.5, z = l.b[2] + 0.5;
    if (this.isle(isles, p) === l.to || near2(p, x, z) < 0.8 || b.t - this.crossAt > 420 || p.y < l.b[1] - 4) {
      this.cross = null;
      return undefined;
    }
    this.what = 'Bridging';
    if (dist < 3.6) return null;
    if (this.blocks(p) < 1 && !this.pathOver(d, l) && b.t - this.crossAt > 30 && Math.hypot(p.vx, p.vz) < 0.02) {
      // Stranded on half a bridge: over the side, and home for more; without a bed, back to where it came from.
      if ((d.goal as Beds).beds[d.sides[b.me]!]) {
        this.leaping = true;
        this.what = 'Jumping: no way home';
        return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: 1, sprintKey: true });
      }
      this.cross = l.from >= 0 ? { a: l.b, b: l.a, from: l.to, to: l.from, gap: l.gap } : null;
      return undefined;
    }
    b.track((Math.atan2(-(x - p.x), z - p.z) * 180) / Math.PI, 30, 1.1);
    const off = Math.abs(((Math.atan2(-(x - p.x), z - p.z) * 180) / Math.PI - b.yaw + 540) % 360 - 180);
    Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: off < 30 ? 1 : 0, strafe: 0, bridge: true, sprintKey: false, slot: p.slot });
    // Somebody built one higher: a hop up. A step down: the button would hold it back.
    if (p.onGround && this.step(d, p)) Object.assign(inp, { jump: true, bridge: false });
    else if (this.stepDown(d, p)) inp.bridge = false;
    return inp;
  }

  /** Along a path it keeps for a while; when there is none, straight at the place, over or through what is in the way. */
  private path: { to: Cell; cells: Cell[] | null; until: number } | null = null;
  private walk(d: Duel, p: PlayerState, inp: DuelInput, x: number, y: number, z: number): DuelInput {
    const { b } = this, w = d.world, to: Cell = [Math.floor(x), Math.floor(y), Math.floor(z)], old = this.path;
    if (!old || b.t > old.until || old.to[0] !== to[0] || old.to[2] !== to[2]) {
      const a = groundCell(w, p.x, p.y, p.z), cells = a && (findPath(w, a, to, 2200) ?? (p.y > y + 3 ? findPath(w, a, to, 2200, 9) : null));
      this.path = { to, cells, until: b.t + (cells ? 40 : 25) };
    }
    const cells = this.path!.cells;
    if (cells && cells.length > 2) {
      const go = b.steer(d, p, inp, cells);
      if (go) return go;
      this.path!.until = Math.min(this.path!.until, b.t + 4);
    }
    const far = near2(p, x, z);
    b.track((Math.atan2(-(x - p.x), z - p.z) * 180) / Math.PI, 12, 1.2);
    Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: far > 0.35 ? 1 : 0, sprintKey: far > 4 });
    if (p.onGround && this.step(d, p)) inp.jump = true;
    b.edgeGuard(d, p, inp);
    return inp;
  }

  /** One block up right in front, with room over it (the edge of an island stops you too, but is nothing to jump at). */
  private step(d: Duel, p: PlayerState): boolean {
    const r = (this.b.yaw * Math.PI) / 180, x = Math.floor(p.x - Math.sin(r) * 0.55), z = Math.floor(p.z + Math.cos(r) * 0.55), y = Math.floor(p.y + 0.01), solid = (h: number) => isSolidBlock(d.world.get(x, h, z));
    return solid(y) && !solid(y + 1) && !solid(y + 2);
  }
  /** Floor one to three blocks lower right in front. */
  private stepDown(d: Duel, p: PlayerState): boolean {
    const r = (this.b.yaw * Math.PI) / 180, x = Math.floor(p.x - Math.sin(r) * 0.7), z = Math.floor(p.z + Math.cos(r) * 0.7), y = Math.floor(p.y + 0.01), solid = (h: number) => isSolidBlock(d.world.get(x, h, z));
    return !solid(y) && !solid(y - 1) && [2, 3, 4].some((k) => solid(y - k));
  }
  /** Blocks somebody put in the way: the one in front of the eyes or the feet, broken by hand. */
  private digUntil = 0;
  private dig(d: Duel, p: PlayerState, inp: DuelInput): DuelInput | null {
    const { b } = this, r = (b.yaw * Math.PI) / 180, w = d.world, x = Math.floor(p.x - Math.sin(r) * 0.9), z = Math.floor(p.z + Math.cos(r) * 0.9), y = Math.floor(p.y + 0.01), g = d.goal as Beds;
    const at = [y + 1, y].find((h) => g.digs(b.me, x, h, z) > 0);
    if (at === undefined) return null;
    const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z;
    b.track((Math.atan2(-dx, dz) * 180) / Math.PI, (-Math.atan2(at + 0.5 - p.y - eyeHeight(p), Math.max(0.2, Math.hypot(dx, dz))) * 180) / Math.PI, 1.4);
    this.what = 'Clearing the way';
    void w;
    return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, attackHeld: true, forward: 0, strafe: 0, jump: false });
  }

  // ---------------------------------------------------------------- beds
  private breaking(d: Duel, p: PlayerState): boolean {
    return p.mineProg > 0.55 && !!d;
  }
  /** Right at an enemy bed: clear what is in the way, then the bed. */
  private smash(d: Duel, p: PlayerState, inp: DuelInput, side: number): DuelInput {
    const { b } = this, g = d.goal as Beds, bed = g.bases[side]!.bed!, eye = p.y + eyeHeight(p);
    this.what = 'Breaking a bed';
    const parts = [[bed.x, bed.z], [bed.x + bed.dx, bed.z + bed.dz]].map(([x, z]) => ({ x: x! + 0.5, z: z! + 0.5 })).sort((m, n) => near2(p, m.x, m.z) - near2(p, n.x, n.z)), t = parts[0]!;
    const far = near2(p, t.x, t.z), yaw = (Math.atan2(-(t.x - p.x), t.z - p.z) * 180) / Math.PI, pitch = (-Math.atan2(bed.y + 0.5 - eye, Math.max(0.1, far)) * 180) / Math.PI;
    b.track(yaw, pitch, 1.4);
    Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, attackHeld: true });
    const hit = aimBlock(d.world, { ...p, yaw: b.yaw, pitch: b.pitch }, (x, y, z) => isSolidBlock(d.world.get(x, y, z)));
    if (!hit || far > 3.2) inp.forward = 1;
    else if (!g.digs(b.me, hit.x, hit.y, hit.z)) inp.strafe = b.t % 60 < 30 ? 1 : -1; // the arena itself is in the way
    else if (d.world.get(hit.x, hit.y, hit.z) !== Block.Bed) {
      // Covered: TNT when it has some, then away from it.
      const s = this.slot(p, 'tnt');
      if (s >= 0) {
        inp.slot = s;
        if (p.slot === s && p.useDelay === 0) {
          inp.use = true;
          this.back = b.t + 44;
        }
        inp.attackHeld = false;
      }
    }
    b.edgeGuard(d, p, inp);
    return inp;
  }
  /** Away from TNT it has set. */
  private away(d: Duel, p: PlayerState, inp: DuelInput): DuelInput {
    const { b } = this, t = d.projectiles.find((q) => q.kind === 'tnt') ?? { x: p.x, z: p.z - 1 };
    b.track((Math.atan2(-(t.x - p.x), t.z - p.z) * 180) / Math.PI, 5, 1.2);
    Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: near2(p, t.x, t.z) < 6.5 ? -1 : 0, strafe: b.r() < 0.1 ? 1 : 0 });
    b.edgeGuard(d, p, inp);
    return inp;
  }
  private slot(p: PlayerState, id: ItemId): number {
    return p.inv.findIndex((s) => s.id === id && s.n > 0);
  }

  /** Puts blocks round and on its own bed, one after the other. null: nothing to do, or no blocks. */
  private cover(d: Duel, p: PlayerState, inp: DuelInput): DuelInput | null {
    const g = d.goal as Beds, { b } = this, bed = g.bases[d.sides[b.me]!]!.bed!, w = d.world, s = p.inv.findIndex((x) => x.n > 0 && !!x.id && ITEMS[x.id].use === 'place');
    if (s < 0 || !blocksIn(p, true) || b.t < this.coverFrom) return null;
    const cells: Cell[] = [], parts: Cell[] = [[bed.x, bed.y, bed.z], [bed.x + bed.dx, bed.y, bed.z + bed.dz]];
    for (const [x, y, z] of parts) {
      cells.push([x, y + 1, z]);
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!parts.some((q) => q[0] === x + a && q[2] === z + c)) cells.push([x + a, y, z + c]);
    }
    const open = cells.filter(([x, y, z]) => isReplaceable(w.get(x, y, z)) && isSolidBlock(w.get(x, y - 1, z)) && g.mayBuild(x, y, z)), eye = p.y + eyeHeight(p);
    if (!open.length) return null;
    if (open.length !== this.coverNow.left) this.coverNow = { left: open.length, at: b.t };
    else if (b.t - this.coverNow.at > 90) {
      this.coverFrom = b.t + 500; // somebody stands there, or it can not be reached: later
      return null;
    }
    this.what = 'Covering the bed';
    const m = g.middle(d.sides[b.me]!);
    // The nearest one whose ground can be seen from here and nobody stands in.
    const sees = (c: Cell) => {
      const tx = c[0] + 0.5, ty = c[1], tz = c[2] + 0.5, h = Math.hypot(tx - p.x, tz - p.z), yaw = (Math.atan2(-(tx - p.x), tz - p.z) * 180) / Math.PI, pitch = (-Math.atan2(ty - eye, h) * 180) / Math.PI;
      const hit = aimBlock(w, { ...p, yaw, pitch }, (x, y, z) => isSolidBlock(w.get(x, y, z)));
      return hit && hit.x === c[0] && hit.y === c[1] - 1 && hit.z === c[2] && hit.ny === 1 && Math.max(Math.abs(tx - p.x), Math.abs(tz - p.z)) > 0.85 ? { yaw, pitch } : null;
    };
    for (const c of open.sort((x, y) => near2(p, x[0] + 0.5, x[2] + 0.5) - near2(p, y[0] + 0.5, y[2] + 0.5))) {
      const at = sees(c);
      if (!at) continue;
      b.track(at.yaw, at.pitch, 1.3);
      Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, slot: s });
      const [lx, ly, lz] = lookVector(b.yaw, b.pitch), [vx, vy, vz] = lookVector(at.yaw, at.pitch);
      if (p.slot === s && lx * vx + ly * vy + lz * vz > 0.998 && p.useDelay === 0) inp.use = true;
      return inp;
    }
    // Round to the other side.
    const c = open[0]!, dx = c[0] + 0.5 - m.x, dz = c[2] + 0.5 - m.z, l = Math.hypot(dx, dz) || 1;
    return this.walk(d, p, inp, c[0] + 0.5 + (dx / l) * 2.4, bed.y, c[2] + 0.5 + (dz / l) * 2.4);
  }

  // ---------------------------------------------------------------- waiting about
  private wander(d: Duel, p: PlayerState, inp: DuelInput, r: number): DuelInput {
    const { b } = this;
    if (b.t > this.post.until) {
      const isles = this.isles(d), at = this.isle(isles, p);
      let c: Cell | null = null;
      for (let k = 0; k < 6 && !c; k++) {
        const n = isles.near(p.x + (b.r() - 0.5) * r * 2, p.z + (b.r() - 0.5) * r * 2, 1.5);
        if (n && n.i === at && near2(p, n.c[0] + 0.5, n.c[2] + 0.5) > 1.8) c = n.c;
      }
      this.post = { x: c ? c[0] + 0.5 : p.x, z: c ? c[2] + 0.5 : p.z, until: b.t + 40 + Math.floor(b.r() * 50) };
    }
    return near2(p, this.post.x, this.post.z) > 1.4 && this.post.until - b.t > 20 ? this.walk(d, p, inp, this.post.x, p.y, this.post.z) : this.look(d, p, inp);
  }
  private look(d: Duel, p: PlayerState, inp: DuelInput): DuelInput {
    const { b } = this;
    b.track((Math.atan2(-(d.world.sx / 2 - p.x), d.world.sz / 2 - p.z) * 180) / Math.PI + Math.sin(b.t * 0.04 + b.me) * 70, 4, 0.5);
    return Object.assign(inp, { yaw: b.yaw, pitch: b.pitch });
  }
  private unstick(p: PlayerState, inp: DuelInput): boolean {
    const { b } = this, s = this.stuck;
    if (b.t < s.free) {
      Object.assign(inp, { yaw: b.yaw, pitch: b.pitch, forward: s.free % 3 ? 1 : -1, strafe: s.free % 2 ? 1 : -1, jump: true });
      return true;
    }
    if (b.t - s.at < 40) return false;
    const moved = near2(p, s.x, s.z), walks = ['Going for a bed', 'Hunting', 'To the middle', 'Home with the gems', 'Bridging', 'Jumping: no way home', 'Clearing the way'].includes(this.what) || (this.what === 'Collecting gems' && !this.waits);
    Object.assign(s, { x: p.x, z: p.z, at: b.t });
    if (!walks || moved > 0.7) return false;
    // First clear what somebody built; the next time a hop and a step aside, and another way.
    if (b.t > this.digUntil + 60) {
      this.digUntil = b.t + 46;
      s.free = b.t + 46;
    } else {
      s.free = b.t + 6 + Math.floor(b.r() * 6);
      this.cross = null;
      this.path = null;
    }
    return false;
  }
}
