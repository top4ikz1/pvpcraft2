/**
 * What a long match has instead of rounds (spec section 13): a goal, and coming back after being knocked out. Flags
 * (flags.ts) and beds (beds.ts) both build on this. The duel runs it on the server and in the browser; online the browser
 * keeps its copy in step from what the server sends with every tick (GoalView).
 */
import type { Duel } from './duel.ts';
import { spawnPlayer } from './state.ts';
import type { Base, MapDef, Spawn } from '../world/world.ts';

/** A flag: at home (-1), lying somewhere (-2) with `wait` ticks until it goes home, or carried by this player. */
export interface FlagState { at: number; x: number; y: number; z: number; wait: number }
/** What a team has bought for its base, in steps; the traps only the team itself is told about. */
export interface TeamUp { money: number; sharp: number; guard: number; heal: number; alarm: number; slow: number }
/** One player's money and what they keep. */
export interface Purse { iron: number; gold: number; gem: number; sword: number; armor: number; bow: boolean; /** Ticks a slow trap still holds them. */ slow: number }

/** Everything the screen needs to know about the goal. The purse of nobody but the reader is in it. */
export interface GoalView {
  /** Ticks until each player is back; 0: in play, -1: out for good. */
  back: number[];
  /** Overtime, or sudden death. */
  late: boolean;
  flags?: FlagState[];
  beds?: boolean[];
  gems?: number[];
  team?: TeamUp[];
  purse?: (Purse | null)[];
}

/** A wish from a player: another kit for next time, or something from the shop. */
export type Act = { do: 'kit'; kit: string } | { do: 'buy'; id: string };

/** The bases the sides of this match use: two teams stand opposite each other on an arena for four. */
export function basesFor(map: MapDef, teams: number): Base[] {
  const all = map.bases ?? map.spawns.map((s) => ({ spawns: [s], flag: { x: s.x, y: s.y, z: s.z } }));
  return (teams === 2 && all.length === 4 ? [0, 2] : Array.from({ length: teams }, (_, i) => i)).map((i) => all[i % all.length]!);
}

export abstract class Goal {
  back: number[];
  late = false;
  readonly bases: Base[];
  constructor(protected readonly d: Duel) {
    this.back = d.sides.map(() => 0);
    this.bases = basesFor(d.map, Math.max(...d.sides) + 1);
  }

  /** Which place among their own team this player has (0 is the first). */
  private seat(i: number): number {
    return this.d.sides.slice(0, i).filter((s) => s === this.d.sides[i]).length;
  }
  /** Where everybody starts. */
  start(i: number): Spawn {
    const at = this.bases[this.d.sides[i]!]!.spawns;
    return at[this.seat(i) % at.length]!;
  }
  /** Where they come back: of their own places the one furthest from every enemy (section 17: no spawn traps). */
  private place(i: number): Spawn {
    const { d } = this, foes = d.players.filter((o, k) => o.alive && d.foes(i, k)), at = this.bases[d.sides[i]!]!.spawns, first = this.seat(i);
    let best = at[first % at.length]!, far = -1;
    at.forEach((_, k) => {
      const s = at[(k + first) % at.length]!, near = Math.min(...foes.map((o) => Math.hypot(o.x - s.x, o.z - s.z)), 12);
      if (near > far + 0.5) { far = near; best = s; }
    });
    return best;
  }

  /** Every tick of the fight, after everybody has moved. */
  tick(): void {
    for (let i = 0; i < this.back.length; i++) if (this.back[i]! > 0 && --this.back[i]! === 0) this.comeBack(i);
    this.run();
  }
  comeBack(i: number): void {
    this.back[i] = 0;
    const s = this.place(i);
    Object.assign(this.d.players[i]!, spawnPlayer(this.d.kits[i]!, s));
    this.outfit(i);
    this.d.returned(i, s);
  }
  /** The owner's tool: flags or beds as at the start, the match goes on. Returns what was done. */
  abstract again(): string;
  /** The owner's tool: overtime or sudden death now. */
  abstract hurry(): void;
  /** Everything as at the start of the match (the owner's "Restart"). */
  reset(): void {
    this.back.fill(0);
    this.late = false;
  }

  protected abstract run(): void;
  /** What they have in hand when they start or come back, beyond their kit. */
  outfit(_i: number): void {}
  /** Somebody was knocked out. Returns true when it was for good. */
  abstract died(v: number, by: number): boolean;
  /** The side that has won, -1 for a draw, or null while it goes on. */
  abstract over(): number | null;
  /** The duel's clock ran out; it can wind it up again. */
  timeUp(): void {}
  /** How the goal bends this player's movement and items. */
  speed(_i: number): number { return 1; }
  noWind(_i: number): boolean { return false; }
  /** Extra damage from, and extra protection for, this player's team. */
  sharp(_i: number): number { return 0; }
  guard(_i: number): number { return 0; }
  /** May something be built in this cell? */
  abstract mayBuild(x: number, y: number, z: number): boolean;
  /** Carry out a wish. Returns '' when done, else why not. */
  abstract act(i: number, a: Act): string;
  /** What player `to` may know (-1: somebody watching). */
  view(_to: number): GoalView {
    return { back: [...this.back], late: this.late };
  }
  /** Take over what the server says. */
  apply(v: GoalView): void {
    v.back.forEach((b, i) => { this.back[i] = b; });
    this.late = v.late;
  }
}
