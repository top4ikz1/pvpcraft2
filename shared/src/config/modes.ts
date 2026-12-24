/**
 * The ways to play with other people in one match (spec sections 13, 14, 16, 19): how many, in how many sides, how many
 * rounds, and how the arena shrinks. Every number of these modes is here (section 6: all numbers in the config); what
 * BedWars sells is in bedwars.ts.
 */
import { BED_CLOCK, type BedKind } from './bedwars.ts';
import { CROWD_KITS, KIT_ORDER, type KitId } from './game.ts';

export type ModeId = 'duel' | 'team2' | 'team3' | 'last' | 'ctf' | 'bedquick' | 'bedfull';

/** The kits this mode can be played with: Sumo is one against one only. */
export const kitsFor = (mode: ModeId): KitId[] => (mode === 'duel' ? KIT_ORDER : CROWD_KITS);

/** One step of the shrinking ring: it waits, then closes to `to` (a share of its first radius) over `over` ticks. */
export interface RingStep { wait: number; to: number; over: number }

export interface Mode {
  id: ModeId;
  name: string;
  /** On a tick or a small label. */
  short: string;
  /** One line that says how it goes. */
  rule: string;
  /** Players needed to start, and the most there can be. */
  min: number;
  max: number;
  /** Players on one side; 1 when everybody fights for themselves. In the modes with a goal: how many from the queue. */
  perSide: number;
  /** One long match with a goal instead of rounds (section 13): flags to bring home, or beds to break. */
  goal?: 'flag' | 'bed';
  /** The sizes a custom lobby can pick: teams, and players in each (never more than `max` together). */
  shapes?: { teams: number[]; per: number[] };
  /** Ticks until somebody knocked out is back, and how long the match goes on. */
  back?: number;
  time?: number;
  firstTo: number;
  ring: RingStep[];
  icon: string;
  /** Things to pick up lie on the arena. */
  pickups: boolean;
}

const s = (seconds: number) => Math.round(seconds * 20);
/** Section 14: "after a time limit of 3 minutes the arena shrinks". */
/** BedWars: the ring starts when the beds have been gone a while, and closes for good at the end of the clock. */
const bedRing = (k: BedKind): RingStep[] => {
  const c = BED_CLOCK[k], shut = s(12), hold = s(4);
  return [{ wait: c.ring, to: 0.2, over: c.end - c.ring - shut - hold }, { wait: hold, to: 0, over: shut }];
};
const TEAM_RING: RingStep[] = [{ wait: s(180), to: 0.16, over: s(60) }, { wait: s(12), to: 0, over: s(14) }];

export const MODES: Record<ModeId, Mode> = {
  duel: { id: 'duel', name: 'Quick Duel', short: '1v1', rule: 'One against one, first to 3 rounds', min: 2, max: 2, perSide: 1, firstTo: 3, ring: [], icon: 'swords', pickups: false },
  team2: { id: 'team2', name: 'Team Fight 2v2', short: '2v2', rule: 'Two against two, first to 3 rounds', min: 4, max: 4, perSide: 2, firstTo: 3, ring: TEAM_RING, icon: 'people', pickups: false },
  team3: { id: 'team3', name: 'Team Fight 3v3', short: '3v3', rule: 'Three against three, first to 3 rounds', min: 6, max: 6, perSide: 3, firstTo: 3, ring: TEAM_RING, icon: 'people', pickups: false },
  last: {
    id: 'last', name: 'Last One Standing', short: 'Last One', rule: 'Everybody for themselves while the arena shrinks, first to 2 rounds', min: 4, max: 12, perSide: 1, firstTo: 2,
    ring: [{ wait: s(12), to: 0.22, over: s(50) }, { wait: s(8), to: 0, over: s(12) }], icon: 'crown', pickups: true,
  },
  ctf: {
    id: 'ctf', name: 'Capture the Flag', short: 'Flags', rule: 'Bring the other flag home, first to 3', min: 4, max: 12, perSide: 4, firstTo: 3, ring: [], icon: 'flag', pickups: false,
    goal: 'flag', shapes: { teams: [2], per: [2, 3, 4, 5, 6] }, back: s(5), time: s(480),
  },
  bedquick: {
    id: 'bedquick', name: 'BedWars Quick', short: 'BedWars', rule: 'Break their beds, guard yours, last team standing. About 8 minutes', min: 4, max: 12, perSide: 2, firstTo: 1, ring: bedRing('quick'), icon: 'bed', pickups: false,
    goal: 'bed', shapes: { teams: [2, 3, 4], per: [1, 2, 3, 4] }, back: s(5), time: BED_CLOCK.quick.end,
  },
  bedfull: {
    id: 'bedfull', name: 'BedWars Full', short: 'Full BedWars', rule: 'The big shop: traps, base upgrades, pearls. About 15 minutes', min: 4, max: 12, perSide: 2, firstTo: 1, ring: bedRing('full'), icon: 'bed', pickups: false,
    goal: 'bed', shapes: { teams: [2, 3, 4], per: [1, 2, 3, 4] }, back: s(5), time: BED_CLOCK.full.end,
  },
};
export const MODE_ORDER: ModeId[] = ['duel', 'team2', 'team3', 'last', 'ctf', 'bedquick', 'bedfull'];
export const isMode = (m: unknown): m is ModeId => typeof m === 'string' && m in MODES;
/** Played in teams, with colors: a team of one in BedWars too. */
export const isTeam = (m: ModeId): boolean => MODES[m].perSide > 1;
/** Which BedWars this is, or null. */
export const bedKind = (m: ModeId): BedKind | null => (m === 'bedquick' ? 'quick' : m === 'bedfull' ? 'full' : null);
/** Bots fill Last One Standing up to this many when it starts from the queue. */
export const LAST_FILL = 8;

/** How many teams, and how many in each. */
export interface Shape { teams: number; per: number }
/** The size a match of this mode has from the queue: the goal modes grow when more than eight people wait. */
export function shapeOf(mode: ModeId, people = 0): Shape {
  const m = MODES[mode], teams = m.goal === 'bed' ? 4 : 2;
  return { teams, per: m.goal ? Math.min(Math.floor(m.max / teams), Math.max(m.perSide, Math.ceil(people / teams))) : m.perSide };
}
/** A size picked in a custom lobby, checked: the queue's own when it does not fit the mode. */
export function cleanShape(mode: ModeId, v: unknown): Shape {
  const m = MODES[mode], o = (v && typeof v === 'object' ? v : {}) as Partial<Shape>, own = shapeOf(mode);
  if (!m.shapes) return own;
  const teams = m.shapes.teams.includes(o.teams!) ? o.teams! : own.teams;
  const per = m.shapes.per.includes(o.per!) && o.per! * teams <= m.max && o.per! * teams >= 2 ? o.per! : Math.min(own.per, Math.floor(m.max / teams));
  return { teams, per };
}

/** Which side each player of a match is on, one side after the other. In Last One Standing, and in a duel, everybody is their own side. */
export function sidesOf(mode: ModeId, n: number, teams = shapeOf(mode).teams): number[] {
  const m = MODES[mode], per = m.goal ? Math.max(1, Math.ceil(n / teams)) : m.perSide;
  return Array.from({ length: n }, (_, i) => (per > 1 || m.goal ? Math.min(teams - 1, Math.floor(i / per)) : i));
}

/** Outside the ring: this much health every `every` ticks, armor or not; `last` once it closes completely. */
export const RING = { every: 20, damage: 2, last: 4, warnTicks: 200, edge: 0.3 } as const;

export type PickupKind = 'apple' | 'heal' | 'wind';
/** Things lying on the arena in Last One Standing (section 9: "visible, evenly placed pickups. No random loot chests"). */
export const PICKUPS = { back: s(25), first: s(4), radius: 1.1, heal: 6, wind: 2, apple: 1, order: ['heal', 'apple', 'wind'] as PickupKind[] } as const;

/** Capture the Flag (section 14: the carrier 10% slower, a dropped flag home after 15 s). */
export const FLAGS = {
  home: s(15),
  slow: 0.9,
  /** How near you must be to take or touch a flag, and to score at your own stand. */
  touch: 1.35,
  score: 1.7,
  /** Overtime: the next capture wins, and your own flag does not have to be home. After this long, knockouts decide. */
  overtime: s(120),
  /** Nothing is built this near to a flag's stand or to where somebody comes back. */
  clear: 3,
} as const;

/** Section 21: the MVP comes from a formula everybody can read. */
export const MVP = { damage: 1, kill: 10, assist: 5, cap: 40, ret: 10, bed: 40, final: 10 } as const;
export interface MvpNumbers { damageDealt: number; kills?: number; assists?: number; caps?: number; returns?: number; beds?: number; finals?: number }
export function mvpPoints(x: MvpNumbers): number {
  return Math.round(x.damageDealt * MVP.damage + (x.kills ?? 0) * MVP.kill + (x.assists ?? 0) * MVP.assist
    + (x.caps ?? 0) * MVP.cap + (x.returns ?? 0) * MVP.ret + (x.beds ?? 0) * MVP.bed + (x.finals ?? 0) * MVP.final);
}
/** Helping counts when you did at least this much damage to someone a teammate then knocked out. */
export const ASSIST_DAMAGE = 1.5; // one good hit through real armor (4 until 2026-12-23)

export const TEAM_NAMES = ['Blue', 'Red', 'Green', 'Yellow'] as const;

/**
 * Share blocks out over `teams` sides of `per` so all are as strong as each other; a block stays together unless it is
 * bigger than a side. `people`: how many of a block are no bots; they are shared out too, so four people and four bots do
 * not become people against bots. Returns the members in seat order.
 */
interface Unit<T> { list: T[]; power: number; people?: number }
export function balance<T>(units: Unit<T>[], per: number, teams = 2): T[] {
  const parts = units.flatMap((u): Unit<T>[] => (u.list.length > per ? u.list.map((x) => ({ list: [x], power: u.power / u.list.length, people: (u.people ?? 0) / u.list.length })) : [u]));
  if (teams !== 2 || parts.length > 12) return spread(parts, per, teams);
  let best: T[] | null = null, low = Infinity;
  for (let mask = 0; mask < 1 << parts.length; mask++) {
    const a: T[] = [], b: T[] = [];
    let diff = 0, folk = 0;
    parts.forEach((p, i) => {
      (mask & (1 << i) ? b : a).push(...p.list);
      diff += mask & (1 << i) ? -p.power : p.power;
      folk += (mask & (1 << i) ? -1 : 1) * (p.people ?? 0);
    });
    const cost = Math.abs(diff) + Math.abs(folk) * 0.75;
    if (a.length !== per || b.length !== per || cost >= low - 1e-9) continue;
    low = cost;
    best = [...a, ...b];
  }
  return best ?? parts.flatMap((p) => p.list);
}

/** More than two sides: the biggest and strongest blocks first, each to the weakest side with room for it. */
function spread<T>(parts: Unit<T>[], per: number, teams: number): T[] {
  const sides = Array.from({ length: teams }, () => ({ list: [] as T[], power: 0 }));
  for (const p of [...parts].sort((a, b) => b.list.length - a.list.length || (b.people ?? 0) - (a.people ?? 0) || b.power - a.power)) {
    const to = sides.filter((x) => x.list.length + p.list.length <= per).sort((a, b) => a.power - b.power)[0];
    // No side has room for the whole block: it is split up over the ones that have.
    if (to) {
      to.list.push(...p.list);
      to.power += p.power;
    } else for (const x of p.list) {
      const one = sides.filter((o) => o.list.length < per).sort((a, b) => a.power - b.power)[0]!;
      one.list.push(x);
      one.power += p.power / p.list.length;
    }
  }
  return sides.flatMap((x) => x.list);
}
