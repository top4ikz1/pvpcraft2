/**
 * Daily and weekly quests (spec sections 36, 40): playing and winning, skill, teams and friends, trying other modes. Three
 * a day and three a week, one of each kind, picked from the player's number and the date, so the server and the browser agree
 * without asking each other. Unfinished ones wait: daily quests three days, weekly ones two weeks.
 */
import { KITS, KIT_ORDER, type KitId } from '../config/game.ts';
import { MODES, type ModeId } from '../config/modes.ts';
import { rng } from '../util/rng.ts';

/** What one finished match was for one player: quests and rewards read only this. */
export interface Facts {
  at: number;
  mode: ModeId;
  kit: string;
  map: string;
  won: boolean;
  /** Left before the end. */
  left: boolean;
  /** Everybody in it was a person. */
  people: boolean;
  /** The bot's level in a bot duel, else null. */
  bot: number | null;
  ranked: boolean;
  /** Rounds the other side won. */
  lost: number;
  durationS: number;
  /** A friend played too, with me or against me. */
  friend: boolean;
  /** Played as today's event, against the week's boss, or for this rung of the bot ladder (1 to 12). */
  event?: boolean;
  boss?: boolean;
  rung?: number;
  s: { swings: number; hits: number; damageDealt: number; crits: number; longestCombo: number; sprintHits?: number; blocked?: number; broken?: number; smashes?: number; arrows?: number; blasts?: number; kills?: number; caps?: number; returns?: number; beds?: number };
}

type Kind = 'play' | 'skill' | 'more';
interface Def {
  id: string;
  kind: Kind;
  icon: string;
  /** How many: a day, a week (0: not offered there). */
  d: number;
  w: number;
  say: (n: number) => string;
  /** What a match adds. */
  add?: (f: Facts) => number;
  /** The best single match counts instead of the sum. */
  best?: (f: Facts) => number;
  /** Counts different ones: arenas, kits, modes. */
  each?: (f: Facts) => string;
  /** Needs other people: never more than one a day. */
  people?: boolean;
  /** Where to go for it: a way to play on Home, or a tab of Events. */
  go: string;
}
const one = (b: boolean) => (b ? 1 : 0), big = (f: Facts) => f.mode !== 'duel';
const s = (n: number, a: string, b = `${a}s`) => (n === 1 ? a : b);

export const QUESTS: Def[] = [
  { id: 'play', kind: 'play', icon: 'swords', d: 3, w: 20, say: (n) => `Play ${n} matches`, add: () => 1, go: 'quick' },
  { id: 'win', kind: 'play', icon: 'trophy', d: 2, w: 10, say: (n) => `Win ${n} matches`, add: (f) => one(f.won), go: 'quick' },
  { id: 'arenas', kind: 'play', icon: 'picture', d: 3, w: 8, say: (n) => `Play on ${n} different arenas`, each: (f) => f.map, go: 'bot' },
  { id: 'kits', kind: 'play', icon: 'chest', d: 3, w: 6, say: (n) => `Play with ${n} different kits`, each: (f) => (f.kit === 'bed' || f.kit === 'custom' ? '' : f.kit), go: 'bot' },
  { id: 'people', kind: 'play', icon: 'people', d: 2, w: 8, say: (n) => `Play ${n} matches against people`, add: (f) => one(f.people), people: true, go: 'quick' },
  { id: 'ranked', kind: 'play', icon: 'crown', d: 2, w: 8, say: (n) => `Play ${n} ranked matches`, add: (f) => one(f.ranked), people: true, go: 'quick' },
  { id: 'rankwin', kind: 'play', icon: 'crown', d: 1, w: 4, say: (n) => (n === 1 ? 'Win a ranked match' : `Win ${n} ranked matches`), add: (f) => one(f.ranked && f.won), people: true, go: 'quick' },

  { id: 'hits', kind: 'skill', icon: 'target', d: 40, w: 300, say: (n) => `Land ${n} hits`, add: (f) => f.s.hits, go: 'bot' },
  { id: 'crits', kind: 'skill', icon: 'crit', d: 8, w: 60, say: (n) => `Land ${n} critical hits`, add: (f) => f.s.crits, go: 'bot' },
  { id: 'sprint', kind: 'skill', icon: 'run', d: 12, w: 90, say: (n) => `Land ${n} sprint hits`, add: (f) => f.s.sprintHits ?? 0, go: 'bot' },
  { id: 'combo', kind: 'skill', icon: 'combo', d: 4, w: 7, say: (n) => `Land a ${n}-hit combo`, best: (f) => f.s.longestCombo, go: 'bot' },
  { id: 'damage', kind: 'skill', icon: 'damage', d: 150, w: 1200, say: (n) => `Deal ${n} damage`, add: (f) => f.s.damageDealt, go: 'bot' },
  { id: 'blocked', kind: 'skill', icon: 'i:shield', d: 8, w: 50, say: (n) => `Block ${n} hits with a shield`, add: (f) => f.s.blocked ?? 0, go: 'bot' },
  { id: 'broken', kind: 'skill', icon: 'i:axe', d: 2, w: 15, say: (n) => `Knock down ${n} shields with an axe`, add: (f) => f.s.broken ?? 0, go: 'bot' },
  { id: 'smashes', kind: 'skill', icon: 'i:mace', d: 3, w: 20, say: (n) => `Land ${n} mace smashes`, add: (f) => f.s.smashes ?? 0, go: 'bot' },
  { id: 'arrows', kind: 'skill', icon: 'i:bow', d: 8, w: 50, say: (n) => `Hit with ${n} arrows`, add: (f) => f.s.arrows ?? 0, go: 'bot' },
  { id: 'hard', kind: 'skill', icon: 'bot', d: 1, w: 6, say: (n) => (n === 1 ? 'Beat a Hard or Expert bot' : `Beat Hard or Expert bots ${n} times`), add: (f) => one(f.won && f.mode === 'duel' && (f.bot ?? 0) >= 2), go: 'bot' },
  { id: 'clean', kind: 'skill', icon: 'star', d: 1, w: 5, say: (n) => (n === 1 ? 'Win a duel without losing a round' : `Win ${n} duels without losing a round`), add: (f) => one(f.won && f.mode === 'duel' && f.lost === 0), go: 'bot' },

  { id: 'team', kind: 'more', icon: 'people', d: 1, w: 5, say: (n) => `Play ${n} Team ${s(n, 'Fight')}`, add: (f) => one(f.mode === 'team2' || f.mode === 'team3'), go: 'team' },
  { id: 'last', kind: 'more', icon: 'crown', d: 1, w: 4, say: (n) => (n === 1 ? 'Play Last One Standing' : `Play Last One Standing ${n} times`), add: (f) => one(f.mode === 'last'), go: 'last' },
  { id: 'flags', kind: 'more', icon: 'flag', d: 1, w: 4, say: (n) => `Bring home ${n} ${s(n, 'flag')}`, add: (f) => f.s.caps ?? 0, go: 'ctf' },
  { id: 'beds', kind: 'more', icon: 'bed', d: 1, w: 4, say: (n) => `Break ${n} ${s(n, 'bed')} in BedWars`, add: (f) => f.s.beds ?? 0, go: 'bed' },
  { id: 'kos', kind: 'more', icon: 'fire', d: 6, w: 40, say: (n) => `Knock out ${n} players in bigger matches`, add: (f) => (big(f) ? f.s.kills ?? 0 : 0), go: 'last' },
  { id: 'event', kind: 'more', icon: 'calendar', d: 1, w: 4, say: (n) => (n === 1 ? "Play today's event" : `Play the event of the day ${n} times`), add: (f) => one(!!f.event), go: 'events' },
  { id: 'rung', kind: 'more', icon: 'stairs', d: 1, w: 3, say: (n) => (n === 1 ? 'Fight on the bot ladder' : `Fight on the bot ladder ${n} times`), add: (f) => one(!!f.rung), go: 'events' },
  { id: 'friend', kind: 'more', icon: 'friendly', d: 1, w: 6, say: (n) => (n === 1 ? 'Play a match with a friend' : `Play ${n} matches with friends`), add: (f) => one(f.friend), people: true, go: 'friends' },
  { id: 'modes', kind: 'more', icon: 'dice', d: 2, w: 4, say: (n) => `Play ${n} different modes`, each: (f) => MODES[f.mode].icon, go: 'team' },
  // One per kit: "Win a Trident duel".
  ...KIT_ORDER.map((k): Def => ({ id: `kit:${k}`, kind: 'play', icon: `k:${k}`, d: 1, w: 0, say: () => `Win a ${KITS[k as KitId].name} duel`, add: (f) => one(f.won && f.mode === 'duel' && f.kit === k), go: `bot:${k}` })),
];
const BY_ID = new Map(QUESTS.map((q) => [q.id, q]));
export const questDef = (id: string): Def | undefined => BY_ID.get(id);

/** A quest a player has: `on` is the day it came (or the season, for a weekly one). `seen`: the different ones so far. */
export interface Quest { id: string; week: boolean; on: number; n: number; have: number; seen?: string[]; done?: boolean }

export const KEEP = { days: 3, weeks: 2, perDay: 3, perWeek: 3 } as const;
const KINDS: Kind[] = ['play', 'skill', 'more'];

/** The three quests of a day (or of a week) for a player; `not`: ones they have open already. */
export function drawQuests(uid: number, on: number, week: boolean, not: readonly string[] = []): Quest[] {
  const r = rng((uid * 7349 + on * 101 + (week ? 50_021 : 0)) >>> 0), out: Quest[] = [];
  let folk = 0;
  for (let i = 0; i < 4; i++) r();
  for (const kind of KINDS) {
    const all = QUESTS.filter((q) => q.kind === kind && (week ? q.w : q.d) > 0 && !not.includes(q.id) && !(q.people && folk > 0));
    // The fourteen "win with this kit" count as three among the others, or they would push everything else out.
    const bag = all.flatMap((q) => (q.id.startsWith('kit:') ? [{ q, v: 3 / KIT_ORDER.length }] : [{ q, v: 1 }]));
    let at = r() * bag.reduce((n, x) => n + x.v, 0);
    const got = (bag.find((x) => (at -= x.v) < 0) ?? bag[bag.length - 1])?.q;
    if (!got) continue;
    if (got.people) folk++;
    out.push({ id: got.id, week, on, n: week ? got.w : got.d, have: 0 });
  }
  return out;
}

/** Another quest of the same kind in place of this one. */
export function swapQuest(uid: number, q: Quest, open: readonly Quest[]): Quest | null {
  const kind = questDef(q.id)?.kind, r = rng((uid * 31 + q.on * 977 + 7) >>> 0);
  const pool = QUESTS.filter((x) => x.kind === kind && x.d > 0 && !x.people && !open.some((o) => o.id === x.id));
  r();
  const got = pool[Math.floor(r() * pool.length)];
  return got ? { id: got.id, week: false, on: q.on, n: got.d, have: 0 } : null;
}

/** Count a match toward a quest. Returns whether it moved. */
export function countQuest(q: Quest, f: Facts): boolean {
  const d = questDef(q.id);
  if (!d || q.done) return false;
  const was = q.have;
  if (d.each) {
    const key = d.each(f);
    if (key && !(q.seen ??= []).includes(key)) q.seen.push(key);
    q.have = q.seen?.length ?? 0;
  } else if (d.best) q.have = Math.max(q.have, d.best(f));
  else q.have += Math.max(0, d.add?.(f) ?? 0);
  q.have = Math.min(q.n, Math.round(q.have * 10) / 10);
  if (q.have >= q.n) q.done = true;
  return q.have > was;
}
export const questText = (q: Pick<Quest, 'id' | 'n'>): string => questDef(q.id)?.say(q.n) ?? 'A quest';
