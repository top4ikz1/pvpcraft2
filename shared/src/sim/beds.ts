/**
 * BedWars Lite (spec sections 13, 14, 15): money that comes by itself, a shop with one click, beds that bring you back
 * while they stand, traps and base upgrades, gems in the middle, and sudden death. All prices and times are in
 * config/bedwars.ts. Only blocks that players placed can be broken; the arena itself stays.
 */
import { ARMORS, BEDS, BED_CLOCK, GEMS, GEM_RADIUS, HEAL_BASE, INCOME, LIKES, MONEY, MONEY_NAMES, SWORDS, TEAM, TRAPS, wareOf, type BedKind, type Money, type WareId } from '../config/bedwars.ts';
import { ITEMS, type ItemId } from '../config/game.ts';
import { MODES, bedKind } from '../config/modes.ts';
import { Block } from '../world/world.ts';
import { Goal, type Act, type GoalView, type Purse, type TeamUp } from './goal.ts';
import type { Duel } from './duel.ts';
import type { PlayerState, Stack } from './state.ts';

/** Each team's wool, in the order of the sides. */
export const TEAM_WOOL = [Block.WoolBlue, Block.WoolRed, Block.WoolGreen, Block.WoolYellow] as const;

const purse = (): Purse => ({ iron: 0, gold: 0, gem: 0, sword: 0, armor: 0, bow: false, slow: 0 });
const team = (): TeamUp => ({ money: 0, sharp: 0, guard: 0, heal: 0, alarm: 0, slow: 0 });

export class Beds extends Goal {
  readonly kind: BedKind;
  /** Does each side's bed still stand? */
  beds: boolean[];
  gems: number[];
  team: TeamUp[];
  purse: Purse[];
  /** Sides that are out, the first one first. */
  fell: number[] = [];
  /** Fractions of money on the way, by side. */
  private due: { iron: number; gold: number }[];
  constructor(d: Duel) {
    super(d);
    this.kind = bedKind(d.mode) ?? 'quick';
    this.beds = this.bases.map(() => true);
    this.gems = (d.map.gems ?? []).map(() => GEMS[this.kind].first);
    this.team = this.bases.map(team);
    this.purse = d.sides.map(purse);
    this.due = this.bases.map(() => ({ iron: 0, gold: 0 }));
    // The beds are part of the arena from the start: a restart puts them back with the rest of it.
    this.bases.forEach((b) => { if (b.bed) for (const [x, y, z] of this.cells(b.bed)) d.world.set(x, y, z, Block.Bed); });
  }

  private cells(b: { x: number; y: number; z: number; dx: number; dz: number }): [number, number, number][] {
    return [[b.x, b.y, b.z], [b.x + b.dx, b.y, b.z + b.dz]];
  }
  /** Whose bed is in this cell, or -1. */
  bedAt(x: number, y: number, z: number): number {
    return this.bases.findIndex((b) => b.bed && this.cells(b.bed).some((c) => c[0] === x && c[1] === y && c[2] === z));
  }
  /** The middle of a side's base. */
  middle(side: number): { x: number; y: number; z: number } {
    const b = this.bases[side]!, s = b.bed ?? b.spawns[0]!;
    return { x: s.x + 0.5, y: s.y, z: s.z + 0.5 };
  }
  near(i: number, side: number, r: number = BEDS.base): boolean {
    const p = this.d.players[i]!, m = this.middle(side);
    return Math.hypot(p.x - m.x, p.z - m.z) < r && Math.abs(p.y - m.y) < 9;
  }
  /** Is anybody of this side still in the match? */
  inIt(side: number): boolean {
    return this.d.sides.some((s, i) => s === side && this.back[i] !== -1 && (this.d.players[i]!.alive || this.back[i]! > 0));
  }

  protected run(): void {
    const { d } = this, time = MODES[d.mode].time! - d.phaseTicks;
    // Money, the same for everybody of a team, wherever they are.
    this.due.forEach((u, side) => {
      const k = INCOME.faster[this.team[side]!.money] ?? 1;
      for (const m of ['iron', 'gold'] as const) {
        u[m] += k;
        if (u[m] < INCOME[m]) continue;
        u[m] -= INCOME[m];
        d.sides.forEach((s, i) => { if (s === side) this.pay(i, m, 1); });
      }
    });
    this.gems.forEach((w, k) => {
      if (w > 0) return void this.gems[k]!--;
      const g = d.map.gems![k]!;
      const who = d.players.map((p, i) => ({ i, far: p.alive && Math.abs(p.y - g.y) < 2 ? Math.hypot(p.x - g.x, p.z - g.z) : 99 })).sort((a, b) => a.far - b.far)[0]!;
      if (who.far > GEM_RADIUS) return;
      this.pay(who.i, 'gem', 1);
      this.gems[k] = GEMS[this.kind].every;
      d.events.push({ t: 'gem', p: who.i, x: g.x, y: g.y, z: g.z });
    });
    d.players.forEach((p, i) => {
      const w = this.purse[i]!, side = d.sides[i]!;
      if (w.slow > 0) w.slow--;
      if (!p.alive) return;
      if (this.team[side]!.heal && d.tick % HEAL_BASE.every === 0 && this.near(i, side)) d.mend(i, HEAL_BASE.hp);
      if (d.tick % 5 || p.protectedTicks > 0) return;
      this.team.forEach((u, s) => {
        if (s === side || (!u.alarm && !u.slow) || !this.near(i, s, BEDS.base - 2)) return;
        if (u.slow) {
          u.slow = 0;
          w.slow = TRAPS.slow.ticks;
          d.events.push({ t: 'trap', side: s, kind: 'slow', p: i });
        } else {
          u.alarm = 0;
          d.events.push({ t: 'trap', side: s, kind: 'alarm', p: i });
        }
      });
    });
    if (!this.late && time >= BED_CLOCK[this.kind].sudden) {
      this.late = true;
      this.beds.forEach((up, s) => { if (up) this.take(s); });
      d.events.push({ t: 'late' });
    }
    this.bases.forEach((_, s) => { if (!this.fell.includes(s) && !this.inIt(s)) this.fell.push(s); });
  }
  private pay(i: number, m: Money, n: number): void {
    const w = this.purse[i]!;
    w[m] = Math.max(0, Math.min(INCOME.max[m], w[m] + n));
  }
  private take(side: number): void {
    const b = this.bases[side]!.bed;
    this.beds[side] = false;
    if (b) this.d.setBlocks(this.cells(b).map(([x, y, z]) => [x, y, z, Block.Air]));
  }
  /** Somebody broke this bed: nobody of that team comes back any more (whoever already waits still does). */
  broken(side: number, by: number): void {
    if (!this.beds[side]) return;
    this.take(side);
    if (by >= 0) this.d.stats[by]!.beds++;
    this.d.events.push({ t: 'bed', side, by });
  }
  /** Ticks to break what is in this cell, 0 when this player can not. */
  digs(i: number, x: number, y: number, z: number): number {
    const { world: w } = this.d, b = w.get(x, y, z);
    if (b === Block.Bed) {
      const side = this.bedAt(x, y, z);
      return side >= 0 && side !== this.d.sides[i] && this.beds[side] ? BEDS.breakTicks : 0;
    }
    return !w.isPlaced(x, y, z) ? 0 : b === Block.StoneBricks ? BEDS.tough : BEDS.wool;
  }

  died(v: number, by: number): boolean {
    const side = this.d.sides[v]!, last = !this.beds[side];
    this.back[v] = last ? -1 : MODES[this.d.mode].back!;
    this.purse[v]!.slow = 0;
    if (last && by >= 0) this.d.stats[by]!.finals++;
    return last;
  }
  override outfit(i: number): void {
    const p = this.d.players[i]!, w = this.purse[i]!;
    p.armor = ARMORS[this.kind][w.armor]!.id;
    p.inv[0] = { id: SWORDS[this.kind][w.sword]!.id, n: 1 };
    p.heldId = p.inv[0]!.id;
    if (w.bow) p.inv[LIKES.bow!] = { id: 'bow', n: 1 };
  }
  over(): number | null {
    const left = this.bases.map((_, s) => s).filter((s) => this.inIt(s));
    if (left.length > 1) return null;
    // Two teams that fell in the same moment: the one that did more.
    const won = left[0] ?? [...this.fell].slice(-2).sort((a, b) => this.did(b) - this.did(a))[0] ?? -1;
    if (won >= 0) this.d.score[won] = 1;
    return won;
  }
  private did(side: number): number {
    return this.d.sides.reduce((n, s, i) => n + (s === side ? this.d.stats[i]!.beds * 5 + this.d.stats[i]!.kills : 0), 0);
  }

  override speed(i: number): number {
    return this.purse[i]!.slow > 0 ? TRAPS.slow.speed : 1;
  }
  override sharp(i: number): number {
    return this.team[this.d.sides[i]!]!.sharp * TEAM.sharp;
  }
  override guard(i: number): number {
    return this.team[this.d.sides[i]!]!.guard * TEAM.guard;
  }
  mayBuild(x: number, y: number, z: number): boolean {
    const w = this.d.world, ground = this.bases[0]!.spawns[0]!.y;
    if (x < 1 || z < 1 || x > w.sx - 2 || z > w.sz - 2 || y < ground - BEDS.down || y > ground + BEDS.up) return false;
    const on = (o: { x: number; y: number; z: number }, r: number) => Math.hypot(x + 0.5 - o.x, z + 0.5 - o.z) < r && y >= o.y - 0.1 && y < o.y + 2.5;
    return !this.bases.some((b) => b.spawns.some((s) => on(s, 0.9))) && !(this.d.map.gems ?? []).some((g) => on(g, 1.2));
  }

  // ---------------------------------------------------------------- the shop
  /** The price of the next one, or null when there is none left to buy. */
  price(i: number, id: WareId): [Money, number] | null {
    const w = this.purse[i]!, u = this.team[this.d.sides[i]!]!;
    if (id === 'sword') return SWORDS[this.kind][w.sword + 1]?.price ?? null;
    if (id === 'armor') return ARMORS[this.kind][w.armor + 1]?.price ?? null;
    const list = wareOf(id)?.price ?? [];
    if (id === 'bow') return w.bow ? null : list[0]!;
    if (id === 'alarm' || id === 'slow') return u[id] ? null : list[0]!;
    if (id === 'money' || id === 'sharp' || id === 'guard' || id === 'heal') return list[u[id]] ?? null;
    return list[0] ?? null;
  }
  canShop(i: number): boolean {
    return this.d.phase === 'fight' && (this.back[i]! > 0 || (this.d.players[i]!.alive && this.near(i, this.d.sides[i]!)));
  }
  /** Why this can not be bought now; '' when it can. */
  whyNot(i: number, id: WareId): string {
    const ware = wareOf(id);
    if (!ware || (this.kind === 'quick' && !ware.quick)) return 'Not in this shop.';
    if (this.back[i] === -1) return 'You are out.';
    const price = this.price(i, id);
    if (!price) return id === 'alarm' || id === 'slow' ? 'It is set already.' : 'You have the best already.';
    if (!this.canShop(i)) return 'Go back to your base to buy.';
    if (this.back[i]! > 0 && (ware.give || id === 'arrows')) return 'Buy this when you are back.';
    const w = this.purse[i]!, short = price[1] - w[price[0]];
    if (short > 0) return `${short} more ${MONEY_NAMES[price[0]].toLowerCase()}`;
    if (id === 'arrows') return !w.bow ? 'Buy a bow first.' : this.d.players[i]!.arrows >= 32 ? 'You can not carry more.' : '';
    if (ware.give && !this.slotFor(this.d.players[i]!, ...ware.give)) return 'No free slot.';
    return '';
  }
  private slotFor(p: PlayerState, id: ItemId, n: number): Stack | null {
    const all = [...p.inv, p.off], same = all.find((s) => s.id === id && s.n > 0);
    if (same) return same.n + n <= ITEMS[id].stack ? same : null;
    const free = (s: Stack | undefined) => (s && (!s.id || s.n <= 0) ? s : undefined);
    return free(p.inv[LIKES[id] ?? 1]) ?? p.inv.slice(1).find(free) ?? free(p.off) ?? null;
  }
  act(i: number, a: Act): string {
    if (a.do !== 'buy') return 'There are no kits here.';
    const id = a.id as WareId, no = this.whyNot(i, id);
    if (no) return no;
    const { d } = this, w = this.purse[i]!, p = d.players[i]!, side = d.sides[i]!, u = this.team[side]!, ware = wareOf(id)!, [m, n] = this.price(i, id)!;
    this.pay(i, m, -n);
    if (id === 'sword') w.sword++;
    else if (id === 'armor') w.armor++;
    else if (id === 'arrows') d.hand(i, (q) => { q.arrows += 6; });
    else if (id === 'alarm' || id === 'slow') u[id] = 1;
    else if (id === 'money' || id === 'sharp' || id === 'guard' || id === 'heal') u[id]++;
    if (id === 'bow') w.bow = true;
    const { sword, armor } = w;
    if (p.alive) d.hand(i, (q) => {
      if (id === 'sword') this.reach(q, SWORDS[this.kind][sword - 1]!.id, SWORDS[this.kind][sword]!.id);
      if (id === 'armor') q.armor = ARMORS[this.kind][armor]!.id;
      if (id === 'bow') q.arrows += 6;
      const s = ware.give && this.slotFor(q, ...ware.give);
      if (s) Object.assign(s, { id: ware.give![0], n: (s.id === ware.give![0] ? Math.max(0, s.n) : 0) + ware.give![1] });
    });
    // Only their own team hears of it.
    d.events.push({ t: 'bought', p: i, id, only: side });
    return '';
  }
  /** The better sword takes the place of the old one, wherever they keep it. */
  private reach(p: PlayerState, old: ItemId, now: ItemId): void {
    const s = [...p.inv, p.off].find((x) => x.id === old);
    if (s) Object.assign(s, { id: now, n: 1 });
    else p.inv[0] = { id: now, n: 1 };
  }
  /** The owner's tool: this much more of everything. */
  gift(i: number, n: number): void {
    for (const m of MONEY) this.pay(i, m, n);
  }

  again(): string {
    this.bases.forEach((b, s) => {
      if (!b.bed || this.late) return;
      this.d.setBlocks(this.cells(b.bed).map(([x, y, z]) => [x, y, z, Block.Bed]));
      this.beds[s] = true;
      this.d.sides.forEach((side, i) => { if (side === s && this.back[i] === -1) this.back[i] = 20; });
    });
    this.fell = this.fell.filter((s) => !this.inIt(s));
    return 'put the beds back';
  }
  hurry(): void {
    const { d } = this, on = d.phaseTicks - (MODES[d.mode].time! - BED_CLOCK[this.kind].sudden);
    if (on <= 0) return;
    d.wind(d.phaseTicks - on);
    if (d.ring) d.ring.wait = Math.max(0, d.ring.wait - on);
  }
  override reset(): void {
    super.reset();
    this.beds = this.beds.map(() => true);
    this.gems = this.gems.map(() => GEMS[this.kind].first);
    this.team = this.team.map(team);
    this.purse = this.purse.map(purse);
    this.due = this.due.map(() => ({ iron: 0, gold: 0 }));
    this.fell = [];
  }
  override view(to: number): GoalView {
    const mine = this.d.sides[to];
    return {
      ...super.view(to), beds: [...this.beds], gems: [...this.gems],
      team: this.team.map((u, s) => (s === mine ? { ...u } : { ...u, alarm: 0, slow: 0 })), purse: this.purse.map((p, i) => (i === to ? { ...p } : null)),
    };
  }
  override apply(v: GoalView): void {
    super.apply(v);
    if (v.beds) this.beds = [...v.beds];
    if (v.gems) this.gems = [...v.gems];
    v.team?.forEach((u, s) => { this.team[s] = u; });
    v.purse?.forEach((p, i) => { if (p) this.purse[i] = p; });
  }
}
