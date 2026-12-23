/**
 * The ways to play with other people in one match (spec sections 13, 14, 16, 19): how many, in how many sides, how many
 * rounds, and how the arena shrinks. Every number of these modes is here (section 6: all numbers in the config).
 */
export type ModeId = 'duel' | 'team2' | 'team3' | 'last';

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
  /** Players on one side; 1 when everybody fights for themselves. */
  perSide: number;
  firstTo: number;
  ring: RingStep[];
  icon: string;
  /** Things to pick up lie on the arena. */
  pickups: boolean;
}

const s = (seconds: number) => Math.round(seconds * 20);
/** Section 14: "after a time limit of 3 minutes the arena shrinks". */
const TEAM_RING: RingStep[] = [{ wait: s(180), to: 0.16, over: s(60) }, { wait: s(12), to: 0, over: s(14) }];

export const MODES: Record<ModeId, Mode> = {
  duel: { id: 'duel', name: 'Quick Duel', short: '1v1', rule: 'One against one, first to 3 rounds', min: 2, max: 2, perSide: 1, firstTo: 3, ring: [], icon: 'swords', pickups: false },
  team2: { id: 'team2', name: 'Team Fight 2v2', short: '2v2', rule: 'Two against two, first to 3 rounds', min: 4, max: 4, perSide: 2, firstTo: 3, ring: TEAM_RING, icon: 'people', pickups: false },
  team3: { id: 'team3', name: 'Team Fight 3v3', short: '3v3', rule: 'Three against three, first to 3 rounds', min: 6, max: 6, perSide: 3, firstTo: 3, ring: TEAM_RING, icon: 'people', pickups: false },
  last: {
    id: 'last', name: 'Last One Standing', short: 'Last One', rule: 'Everybody for themselves while the arena shrinks, first to 2 rounds', min: 4, max: 12, perSide: 1, firstTo: 2,
    ring: [{ wait: s(12), to: 0.22, over: s(50) }, { wait: s(8), to: 0, over: s(12) }], icon: 'crown', pickups: true,
  },
};
export const MODE_ORDER: ModeId[] = ['duel', 'team2', 'team3', 'last'];
export const isMode = (m: unknown): m is ModeId => typeof m === 'string' && m in MODES;
export const isTeam = (m: ModeId): boolean => MODES[m].perSide > 1;
/** Bots fill Last One Standing up to this many when it starts from the queue. */
export const LAST_FILL = 8;

/** Which side each player of a match is on. In Last One Standing, and in a duel, everybody is their own side. */
export function sidesOf(mode: ModeId, n: number): number[] {
  const per = MODES[mode].perSide;
  return Array.from({ length: n }, (_, i) => (per > 1 ? Math.min(1, Math.floor(i / per)) : i));
}

/** Outside the ring: this much health every `every` ticks, armor or not; `last` once it closes completely. */
export const RING = { every: 20, damage: 2, last: 4, warnTicks: 200, edge: 0.3 } as const;

export type PickupKind = 'apple' | 'heal' | 'wind';
/** Things lying on the arena in Last One Standing (section 9: "visible, evenly placed pickups. No random loot chests"). */
export const PICKUPS = { back: s(25), first: s(4), radius: 1.1, heal: 6, wind: 2, apple: 1, order: ['heal', 'apple', 'wind'] as PickupKind[] } as const;

/** Section 21: the MVP comes from a formula everybody can read. */
export const MVP = { damage: 1, kill: 10, assist: 5 } as const;
export function mvpPoints(x: { damageDealt: number; kills?: number; assists?: number }): number {
  return Math.round(x.damageDealt * MVP.damage + (x.kills ?? 0) * MVP.kill + (x.assists ?? 0) * MVP.assist);
}
/** Helping counts when you did at least this much damage to someone a teammate then knocked out. */
export const ASSIST_DAMAGE = 4;

export const TEAM_NAMES = ['Blue', 'Red'] as const;

/**
 * Share blocks out over two sides of `per` so both are as strong as possible; a block stays together unless it is bigger
 * than a side. Returns the members in seat order.
 */
export function balance<T>(units: { list: T[]; power: number }[], per: number): T[] {
  const parts = units.flatMap((u) => (u.list.length > per ? u.list.map((x) => ({ list: [x], power: u.power / u.list.length })) : [u]));
  let best: T[] | null = null, low = Infinity;
  for (let mask = 0; mask < 1 << parts.length; mask++) {
    const a: T[] = [], b: T[] = [];
    let diff = 0;
    parts.forEach((p, i) => {
      (mask & (1 << i) ? b : a).push(...p.list);
      diff += mask & (1 << i) ? -p.power : p.power;
    });
    if (a.length !== per || b.length !== per || Math.abs(diff) >= low - 1e-9) continue;
    low = Math.abs(diff);
    best = [...a, ...b];
  }
  return best ?? parts.flatMap((p) => p.list);
}
