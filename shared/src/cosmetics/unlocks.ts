/**
 * Which rare items a player has earned, worked out from their record: the numbers the server keeps after every duel,
 * plus the tutorial, lessons and named bots kept with their settings. The server uses this to check what other players
 * see; the browser uses the same function for the locks, the progress bars and the unlock animation, so both always
 * agree. Nothing extra is stored: the record is the proof.
 */
import { CATALOG, type CosItem } from './catalog.ts';
import { LESSON_GOALS, type Progress, type StatKey } from './goals.ts';
import { ROSTER } from '../bot/roster.ts';

/** A player's record. Every field only grows (except the current streak). */
export interface UserStats {
  played: number;
  wins: number;
  losses: number;
  botPlayed: number;
  botWins: number;
  streak: number;
  bestStreak: number;
  damageDealt: number;
  damageTaken: number;
  hits: number;
  swings: number;
  crits: number;
  /** Longest combo in any duel, and against a person. */
  longestCombo: number;
  comboPeople: number;
  sprintHits: number;
  /** Hits blocked with a shield, shields knocked down with an axe, mace smashes, arrow hits, crystal hits. */
  blocked: number;
  broken: number;
  smashes: number;
  arrows: number;
  blasts: number;
  /** Duels won without losing a round, and without taking damage (people, Hard and Expert bots). */
  sweeps: number;
  flawless: number;
  expertWins: number;
  /** Duels won per kit (bots count). */
  kitWins: Record<string, number>;
  /** Arenas played on. */
  maps: string[];
  /** Matches of more than two (stage 6), per mode: played and won, with bots or without. They are not duels. */
  modes?: Record<string, [number, number]>;
  /** Stage 8 (progress/engine.ts): quests finished, the best tier in any kit (1 LT5 to 10 HT1), ranked matches won, the rung
   *  reached on the bot ladder, bosses beaten, days the event was played, and the level. */
  dailies?: number;
  weeklies?: number;
  tier?: number;
  rankWins?: number;
  rung?: number;
  bosses?: number;
  events?: number;
  level?: number;
  /** Version of the record: older ones are filled in once from the saved duels. */
  v: number;
}

export const RECORD_VERSION = 2;

export function emptyStats(): UserStats {
  return {
    played: 0, wins: 0, losses: 0, botPlayed: 0, botWins: 0, streak: 0, bestStreak: 0, damageDealt: 0, damageTaken: 0, hits: 0, swings: 0, crits: 0,
    longestCombo: 0, comboPeople: 0, sprintHits: 0, blocked: 0, broken: 0, smashes: 0, arrows: 0, blasts: 0, sweeps: 0, flawless: 0, expertWins: 0,
    kitWins: {}, maps: [], v: 0,
  };
}

const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** What a finished duel adds to a record. Counts missing from an old record or an old version of the game are 0. */
export interface DuelCounts {
  swings: number; hits: number; damageDealt: number; damageTaken: number; crits: number; longestCombo: number;
  sprintHits?: number; blocked?: number; broken?: number; smashes?: number; arrows?: number; blasts?: number;
}

export interface DuelFacts {
  kit: string;
  map: string;
  won: boolean;
  /** The bot's level (0 Easy to 3 Expert), or null against a person. */
  bot: number | null;
  forfeit: boolean;
  /** Rounds the other player won. */
  lost: number;
  /** A team fight or last one standing: the hits count, but it is not a duel won or lost. */
  crowd?: boolean;
}

/** The parts of a record that came with version 2, added up for one duel. `broken`: shields this player knocked down. */
export function addDuel(st: UserStats, f: DuelFacts, s: DuelCounts): void {
  const fair = f.bot === null || f.bot >= 2;
  if (f.bot === null) st.comboPeople = Math.max(st.comboPeople, int(s.longestCombo));
  st.sprintHits += int(s.sprintHits);
  st.blocked += int(s.blocked);
  st.broken += int(s.broken);
  st.smashes += int(s.smashes);
  st.arrows += int(s.arrows);
  st.blasts += int(s.blasts);
  if (!st.maps.includes(f.map)) st.maps = [...st.maps, f.map];
  if (!f.won || f.crowd) return;
  st.kitWins = { ...st.kitWins, [f.kit]: (st.kitWins[f.kit] ?? 0) + 1 };
  if (f.bot === 3) st.expertWins++;
  if (fair && !f.forfeit && f.lost === 0) st.sweeps++;
  if (fair && !f.forfeit && s.damageTaken === 0) st.flawless++;
}

/** The parts of the settings the goals read. */
export interface ProgressSettings {
  /** Lesson id to best score; "tutorial" to the best time. */
  lessons?: unknown;
  /** Named bot id to [wins, losses]. */
  botRecord?: unknown;
}

const won = (modes: UserStats['modes'], m: string) => int(modes?.[m]?.[1]);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Every number the goals look at. */
export function progressOf(stats: Partial<UserStats> | null | undefined, settings?: ProgressSettings | null): Progress {
  const s = { ...emptyStats(), ...(stats ?? {}) };
  const lessons = obj(settings?.lessons), bots = obj(settings?.botRecord);
  const p: Progress = {
    duels: int(s.played) + int(s.botPlayed), wins: int(s.wins), played: int(s.played), streak: int(s.bestStreak), botwins: int(s.botWins), expert: int(s.expertWins),
    hits: int(s.hits), crits: int(s.crits), damage: int(s.damageDealt), combo: int(s.longestCombo), combop: int(s.comboPeople), sprint: int(s.sprintHits),
    blocked: int(s.blocked), broken: int(s.broken), smashes: int(s.smashes), arrows: int(s.arrows), blasts: int(s.blasts), sweeps: int(s.sweeps), flawless: int(s.flawless),
    maps: Array.isArray(s.maps) ? new Set(s.maps).size : 0,
    bots: ROSTER.filter((b) => Array.isArray(bots[b.id]) && int((bots[b.id] as unknown[])[0]) > 0).length,
    lessons: Object.entries(LESSON_GOALS).filter(([id, goal]) => typeof lessons[id] === 'number' && (lessons[id] as number) >= goal).length,
    tutorial: typeof lessons['tutorial'] === 'number' ? 1 : 0,
    dailies: int(s.dailies), weeklies: int(s.weeklies), tier: int(s.tier), rankwins: int(s.rankWins), rung: int(s.rung), bosses: int(s.bosses), events: int(s.events), level: Math.max(1, int(s.level)),
    teamwins: won(s.modes, 'team2') + won(s.modes, 'team3'), lastwins: won(s.modes, 'last'), flagwins: won(s.modes, 'ctf'), bedwins: won(s.modes, 'bedquick') + won(s.modes, 'bedfull'),
  };
  for (const [kit, n] of Object.entries(obj(s.kitWins))) p[`kit:${kit}` as StatKey] = int(n);
  return p;
}

/** The items with a goal, in catalog order. */
export const GOAL_ITEMS: CosItem[] = CATALOG.filter((c) => c.unlock?.need);

/** The rare items earned with this progress, as "cat:id". */
export function earnedFrom(p: Progress): Set<string> {
  const out = new Set<string>();
  for (const c of GOAL_ITEMS) {
    const need = c.unlock!.need!;
    if ((p[need.stat] ?? 0) >= need.n) out.add(`${c.cat}:${c.id}`);
  }
  return out;
}

/** What you have already been told about: your numbers at that moment, and the newest batch of items then. */
export interface UnlockSeen {
  v: number;
  p: Progress;
}

/** The items earned since then, in catalog order. With nothing told yet, everything you have earned is new. */
export function newlyEarned(now: Progress, seen: UnlockSeen | null): CosItem[] {
  const have = earnedFrom(now), before = seen ? earnedFrom(seen.p) : null;
  return GOAL_ITEMS.filter((c) => {
    const key = `${c.cat}:${c.id}`;
    return have.has(key) && !(seen && before!.has(key) && (c.since ?? 1) <= seen.v);
  });
}

/** One goal and everything it earns. */
export interface GoalRow {
  stat: StatKey;
  n: number;
  how: string;
  items: CosItem[];
  have: number;
  f: number;
}

/** Goals from what comes by itself to what takes skill: a new player sees the ones to start with first. */
const EASE: string[] = [
  'tutorial', 'botwins', 'duels', 'lessons', 'hits', 'crits', 'combo', 'maps', 'sprint', 'kit', 'bots', 'wins', 'played', 'damage', 'arrows', 'blocked', 'broken', 'smashes', 'blasts',
  'dailies', 'events', 'level', 'rung', 'teamwins', 'lastwins', 'flagwins', 'bedwins', 'weeklies', 'streak', 'combop', 'expert', 'bosses', 'tier', 'rankwins', 'sweeps', 'flawless',
];
const ease = (s: StatKey) => EASE.indexOf(s.startsWith('kit:') ? 'kit' : s);

/** Every goal with its rewards, the closest first; finished ones after the open ones. */
export function goalRows(p: Progress): GoalRow[] {
  const rows = new Map<string, GoalRow>();
  for (const c of GOAL_ITEMS) {
    const { stat, n } = c.unlock!.need!;
    const key = `${stat}:${n}`;
    const row = rows.get(key);
    if (row) row.items.push(c);
    else {
      const have = Math.min(n, p[stat] ?? 0);
      rows.set(key, { stat, n, how: c.unlock!.how, items: [c], have, f: have / n });
    }
  }
  // A goal at zero comes after one that was started; among equals the easier one, then the smaller one.
  return [...rows.values()].sort((a, b) => Number(a.f >= 1) - Number(b.f >= 1) || b.f - a.f || ease(a.stat) - ease(b.stat) || a.n - b.n);
}

/** How far along an item's goal is, or null when it has none (free, or a tier or quest reward). */
export function goalProgress(item: CosItem, p: Progress): { have: number; n: number; f: number } | null {
  const need = item.unlock?.need;
  if (!need) return null;
  const have = Math.min(need.n, p[need.stat] ?? 0);
  return { have, n: need.n, f: need.n ? have / need.n : 1 };
}
