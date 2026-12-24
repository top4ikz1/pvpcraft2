/**
 * Capture the Flag (spec sections 13, 14): bring the other team's flag to your own stand. Whoever carries it is slower,
 * can not use wind charges and is shown to everybody; a dropped flag goes home after 15 s or when its own team touches it;
 * your own flag has to be at home to score. Everybody plays their own kit and can take another one for the next time.
 */
import { FLAGS, MODES, kitsFor, mvpPoints } from '../config/modes.ts';
import { isKit, type KitId } from '../config/game.ts';
import { isSolidBlock } from '../world/world.ts';
import { Goal, type Act, type FlagState, type GoalView } from './goal.ts';
import type { Duel } from './duel.ts';

export class Flags extends Goal {
  flags: FlagState[];
  /** The kit each player asked for: they have it when they come back. */
  want: (KitId | null)[];
  constructor(d: Duel) {
    super(d);
    this.flags = this.bases.map((_, side) => this.atHome(side));
    this.want = d.sides.map(() => null);
  }
  stand(side: number): { x: number; y: number; z: number } {
    return this.bases[side]!.flag ?? this.bases[side]!.spawns[0]!;
  }
  private atHome(side: number): FlagState {
    const s = this.stand(side);
    return { at: -1, x: s.x, y: s.y, z: s.z, wait: 0 };
  }
  /** Whose flag this player carries, or -1. */
  carries(i: number): number {
    return this.flags.findIndex((f) => f.at === i);
  }
  private goHome(side: number): void {
    this.flags[side] = this.atHome(side);
  }

  protected run(): void {
    const { d } = this;
    this.flags.forEach((f, side) => {
      if (f.at === -2 && --f.wait <= 0) {
        this.goHome(side);
        d.events.push({ t: 'flag', side, what: 'home', p: -1 });
      }
    });
    d.players.forEach((p, i) => {
      if (!p.alive) return;
      const mine = d.sides[i]!;
      this.flags.forEach((f, side) => {
        if (f.at >= 0 || Math.hypot(p.x - f.x, p.z - f.z) > FLAGS.touch || Math.abs(p.y - f.y) > 1.7) return;
        if (side === mine) {
          if (f.at !== -2) return;
          this.goHome(side);
          d.stats[i]!.returns++;
          d.events.push({ t: 'flag', side, what: 'returned', p: i });
        } else if (this.carries(i) < 0) {
          Object.assign(f, { at: i, wait: 0 });
          p.protectedTicks = 0;
          d.events.push({ t: 'flag', side, what: 'taken', p: i });
        }
      });
      const has = this.carries(i);
      if (has < 0) return;
      Object.assign(this.flags[has]!, { x: p.x, y: p.y, z: p.z });
      const home = this.stand(mine);
      if (Math.hypot(p.x - home.x, p.z - home.z) > FLAGS.score || Math.abs(p.y - home.y) > 2 || (this.flags[mine]!.at !== -1 && !this.late)) return;
      this.goHome(has);
      d.score[mine]!++;
      d.stats[i]!.caps++;
      d.events.push({ t: 'flag', side: has, what: 'captured', p: i });
    });
  }

  died(v: number): boolean {
    const { d } = this, has = this.carries(v), p = d.players[v]!;
    this.back[v] = MODES[d.mode].back!;
    if (has < 0) return false;
    // It falls to the ground under them; with none there (off the arena) it goes home.
    const x = Math.floor(p.x), z = Math.floor(p.z);
    let y = Math.floor(p.y + 0.01);
    for (let k = 0; k < 16 && !isSolidBlock(d.world.get(x, y - 1, z)); k++) y--;
    if (!isSolidBlock(d.world.get(x, y - 1, z))) {
      this.goHome(has);
      d.events.push({ t: 'flag', side: has, what: 'home', p: v });
      return false;
    }
    this.flags[has] = { at: -2, x: p.x, y, z: p.z, wait: FLAGS.home };
    d.events.push({ t: 'flag', side: has, what: 'dropped', p: v });
    return false;
  }
  override outfit(i: number): void {
    const k = this.want[i];
    if (!k) return;
    this.want[i] = null;
    this.d.dress(i, k);
  }

  override timeUp(): void {
    if (this.late) return;
    const s = this.d.score, top = Math.max(...s);
    if (s.filter((v) => v === top).length < 2) return;
    this.hurry();
  }
  over(): number | null {
    const { d } = this, s = d.score, top = Math.max(...s);
    const one = s.filter((v) => v === top).length === 1 ? s.indexOf(top) : -1;
    if (one >= 0 && (top >= d.rules.firstTo || this.late || d.phaseTicks <= 0)) return one;
    if (d.phaseTicks > 0) return null;
    // Overtime ran out too: the team that did more, knockouts first.
    const sum = (f: (i: number) => number) => s.map((_, side) => d.sides.reduce((n, x, i) => n + (x === side ? f(i) : 0), 0));
    for (const n of [sum((i) => d.stats[i]!.kills), sum((i) => mvpPoints(d.stats[i]!))]) if (n[0] !== n[1]) return n[0]! > n[1]! ? 0 : 1;
    return -1;
  }

  override speed(i: number): number {
    return this.carries(i) >= 0 ? FLAGS.slow : 1;
  }
  override noWind(i: number): boolean {
    return this.carries(i) >= 0;
  }
  mayBuild(x: number, y: number, z: number): boolean {
    const near = (o: { x: number; y: number; z: number }) => Math.hypot(x + 0.5 - o.x, z + 0.5 - o.z) < FLAGS.clear && Math.abs(y - o.y) < 5;
    return !this.bases.some((b, side) => near(this.stand(side)) || b.spawns.some(near));
  }
  act(i: number, a: Act): string {
    if (this.d.rules.own) return 'Everybody has the same kit here.';
    if (a.do !== 'kit' || !isKit(a.kit) || !kitsFor('ctf').includes(a.kit)) return 'That is not a kit.';
    this.want[i] = a.kit === this.d.kits[i] ? null : a.kit;
    // Before the fight, and while waiting to come back, there is nothing to wait for.
    if (this.d.phase === 'countdown') this.outfit(i);
    return '';
  }
  again(): string {
    this.flags = this.flags.map((_, side) => this.atHome(side));
    this.d.events.push({ t: 'flag', side: 0, what: 'home', p: -1 }, { t: 'flag', side: 1, what: 'home', p: -1 });
    return 'put the flags back';
  }
  hurry(): void {
    if (this.late) return;
    this.late = true;
    this.d.wind(FLAGS.overtime);
    this.d.events.push({ t: 'late' });
  }
  override reset(): void {
    super.reset();
    this.flags = this.flags.map((_, side) => this.atHome(side));
  }
  override view(to: number): GoalView {
    return { ...super.view(to), flags: this.flags.map((f) => ({ ...f })) };
  }
  override apply(v: GoalView): void {
    super.apply(v);
    v.flags?.forEach((f, i) => { this.flags[i] = f; });
  }
}
