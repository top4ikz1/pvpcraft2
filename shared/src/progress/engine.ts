/**
 * What a finished match, a login or the change of a week does to a player's progress (spec sections 36, 37, 40): coins,
 * experience, season points, quests, achievements, the season's row and the bot ladder. Plain functions on plain data, so a
 * test can run weeks of play in a moment; the server (server/src/progress.ts) only loads and saves.
 */
import { EARN, LIMITS, levelCoins, levelOf } from './coins.ts';
import { isDayMode } from './events.ts';
import { KEEP, countQuest, drawQuests, questText, swapQuest, type Facts, type Quest } from './quests.ts';
import { TIER_NAMES, type RankMove } from './ranks.ts';
import { dayAt, seasonAt, themeOf, turnOf } from './season.ts';
import { MODES } from '../config/modes.ts';
import { goalRows, type UserStats } from '../cosmetics/unlocks.ts';
import type { Progress } from '../cosmetics/goals.ts';

/** A player's progress as it is stored. */
export interface Prog {
  v: 1;
  coins: number;
  /** Every coin ever earned. */
  made: number;
  xp: number;
  /** Season points: of this week, and of this theme (its turn). */
  season: number;
  sp: number;
  turn: number;
  tp: number;
  /** Steps of the theme's row already paid. */
  steps: number;
  quests: Quest[];
  /** The last day and season quests were handed out for. */
  drawn: { day: number; week: number };
  /** The day of the last swap. */
  swap: number;
  /** Achievements already paid, as "stat:n". */
  paid: string[];
  /** Today: what bots paid so far, and matches against each person. */
  day: { on: number; coins: number; xp: number; sp: number; pair: Record<string, number>; event: number };
  /** The season the week's boss was last beaten in. */
  boss: number;
  /** News to tell when the player next looks: a week's race that ended. */
  note?: { season: number; place: number; of: number; coins: number; points: number };
}

export const newProg = (): Prog => ({
  v: 1, coins: 0, made: 0, xp: 0, season: 0, sp: 0, turn: -1, tp: 0, steps: 0, quests: [], drawn: { day: 0, week: 0 }, swap: 0, paid: [],
  day: { on: 0, coins: 0, xp: 0, sp: 0, pair: {}, event: 0 }, boss: 0,
});

/** The parts of a record that only this file moves (UserStats, optional there). */
export type Counts = Pick<UserStats, 'dailies' | 'weeklies' | 'tier' | 'rankWins' | 'rung' | 'bosses' | 'events' | 'level'>;

export interface CoinLine { why: string; n: number }
/** What a match gave, for the result screen. */
export interface Gains {
  coins: CoinLine[];
  xp: number;
  sp: number;
  /** Experience before and after, all of it: the bar runs from one to the other. */
  xpWas: number;
  xpNow: number;
  quests: { id: string; week: boolean; n: number; was: number; have: number; done: boolean }[];
  /** Achievements finished, as "stat:n", and items that came with the season's row. */
  goals: string[];
  items: string[];
  rank?: RankMove;
  /** Why it paid less or nothing: too many against the same person, today's limit from bots, idle, or too short. */
  less?: 'pair' | 'bots' | 'idle' | 'short' | 'left';
  rung?: number;
  boss?: boolean;
}
const none = (p: Prog): Gains => ({ coins: [], xp: 0, sp: 0, xpWas: p.xp, xpNow: p.xp, quests: [], goals: [], items: [] });
export const coinsOf = (g: Pick<Gains, 'coins'>): number => g.coins.reduce((n, c) => n + c.n, 0);

function pay(p: Prog, g: Gains, why: string, n: number): void {
  const v = Math.round(n);
  if (v <= 0) return;
  p.coins += v;
  p.made += v;
  const line = g.coins.find((c) => c.why === why);
  if (line) line.n += v;
  else g.coins.push({ why, n: v });
}
/** Experience, with what the levels reached pay. */
function learn(p: Prog, st: Counts, g: Gains, n: number): void {
  const v = Math.round(n), was = levelOf(p.xp).level;
  p.xp += v;
  g.xp += v;
  g.xpNow = p.xp;
  const now = levelOf(p.xp).level;
  for (let l = was + 1; l <= now; l++) pay(p, g, `Level ${l}`, levelCoins(l));
  st.level = now;
}
function points(p: Prog, g: Gains, n: number): void {
  const v = Math.round(n);
  p.sp += v;
  p.tp += v;
  g.sp += v;
}

/**
 * Bring a player's progress to this moment: a new week, a new theme, new quests, and quests that waited too long. Returns the
 * season that ended for them with points in it, if one did (the server settles its race).
 */
export function roll(p: Prog, uid: number, now: number, joined = 0): void {
  const season = seasonAt(now), day = dayAt(now), turn = turnOf(season);
  if (p.season !== season) {
    p.season = season;
    p.sp = 0;
  }
  if (p.turn !== turn) {
    p.turn = turn;
    p.tp = 0;
    p.steps = 0;
  }
  if (p.day.on !== day) p.day = { on: day, coins: 0, xp: 0, sp: 0, pair: {}, event: 0 };
  p.quests = p.quests.filter((q) => (q.week ? season - q.on < KEEP.weeks : day - q.on < KEEP.days));
  // The days nobody looked are handed out too, as far back as quests are kept, but never from before they joined.
  for (let d = Math.max(p.drawn.day + 1, day - KEEP.days + 1, dayAt(joined || now)); d <= day; d++) p.quests.push(...drawQuests(uid, d, false, p.quests.map((q) => q.id)));
  for (let w = Math.max(p.drawn.week + 1, season - KEEP.weeks + 1, seasonAt(joined || now)); w <= season; w++) p.quests.push(...drawQuests(uid, w, true, p.quests.filter((q) => q.week).map((q) => q.id)));
  p.drawn = { day, week: season };
}

/** Finished quests, achievements and steps of the season's row pay out. `progress`: every number the goals look at. */
export function collect(p: Prog, st: Counts, now: number, progress: () => Progress, g: Gains = none(p)): Gains {
  // Paying can finish something else (a level, or the goal "finish 20 daily quests"), so it goes round until nothing is left.
  for (let again = true; again;) {
    again = false;
    for (const r of goalRows(progress())) {
      const key = `${r.stat}:${r.n}`;
      if (r.f < 1 || p.paid.includes(key)) continue;
      p.paid.push(key);
      g.goals.push(key);
      const step = p.paid.filter((x) => x.startsWith(`${r.stat}:`)).length - 1;
      pay(p, g, 'Achievements', EARN.goal1[Math.min(EARN.goal1.length - 1, step)]!);
      again = true;
    }
    const steps = themeOf(seasonAt(now)).steps;
    while (p.steps < steps.length && p.tp >= steps[p.steps]!.at) {
      const s = steps[p.steps++]!;
      if ('item' in s) g.items.push(s.item);
      else pay(p, g, `${themeOf(seasonAt(now)).name} season`, s.coins);
    }
  }
  return g;
}

/** A season item somebody has already (the theme came round again) pays coins instead. */
export const AGAIN = 120;

function finish(p: Prog, st: Counts, q: Quest, g: Gains): void {
  const e = q.week ? EARN.weekly : EARN.daily;
  if (q.week) st.weeklies = (st.weeklies ?? 0) + 1;
  else st.dailies = (st.dailies ?? 0) + 1;
  pay(p, g, q.week ? 'Weekly quest' : 'Daily quest', e.coins);
  learn(p, st, g, e.xp);
  points(p, g, e.sp);
}

/** Did they take part at all? */
const idle = (f: Facts): boolean => f.s.swings < 3 && f.s.damageDealt === 0 && !(f.s.arrows || f.s.blasts || f.s.caps || f.s.returns || f.s.beds);

/**
 * One finished match for one player. `counts`: normal rules and no owner's tools (else only the day's event, the boss and
 * their quests move). `foe`: who they played, for the limit against the same person. `rank`: what it did to their tier.
 */
export function settle(p: Prog, st: Counts, f: Facts, o: { uid: number; counts: boolean; foe: string; rank?: RankMove }): Gains {
  roll(p, o.uid, f.at);
  const g = none(p), special = !!(f.event || f.boss || f.rung);
  if (o.rank) {
    g.rank = o.rank;
    if (o.rank.won) st.rankWins = (st.rankWins ?? 0) + 1;
    if (o.rank.peak && o.rank.after.tier >= 0) {
      const t = o.rank.after.tier;
      if (o.rank.ladder !== 'team') st.tier = Math.max(st.tier ?? 0, t + 1);
      pay(p, g, `Tier ${TIER_NAMES[t]}`, EARN.tier.coins + EARN.tier.more * t);
      learn(p, st, g, EARN.tier.xp);
      points(p, g, EARN.tier.sp);
    }
  }
  if (!o.counts && !special) return g;
  if (f.left) g.less = 'left';
  else if (idle(f)) g.less = 'idle';
  else if (f.durationS < LIMITS.short) g.less = 'short';
  if (g.less) return g;

  // The match itself.
  const e = f.people ? (f.won ? EARN.people.win : EARN.people.loss) : f.won ? EARN.bots.win : EARN.bots.loss;
  let k = MODES[f.mode].goal ? EARN.goal : f.mode !== 'duel' ? EARN.big : 1;
  if (f.people && o.foe) {
    const n = (p.day.pair[o.foe] = (p.day.pair[o.foe] ?? 0) + 1);
    if (n > LIMITS.pairFull) {
      g.less = 'pair';
      k *= n > LIMITS.pairHalf ? 0 : 0.5;
    }
  }
  let coins = e.coins * k * (isDayMode(f.mode, f.at) ? EARN.modeOfDay : 1), xp = e.xp * k, sp = e.sp * k;
  if (f.ranked && k > 0) {
    coins += EARN.ranked.coins;
    xp += EARN.ranked.xp;
    sp += EARN.ranked.sp;
  }
  if (!f.people) {
    const d = p.day, cut = (want: number, had: number, most: number) => Math.max(0, Math.min(Math.round(want), most - had));
    const c = cut(coins, d.coins, LIMITS.botCoins);
    if (c < Math.round(coins)) g.less = 'bots';
    [coins, xp, sp] = [c, cut(xp, d.xp, LIMITS.botXp), cut(sp, d.sp, LIMITS.botSp)];
    d.coins += coins;
    d.xp += xp;
    d.sp += sp;
  }
  pay(p, g, f.won ? 'Victory' : 'Played', coins);
  learn(p, st, g, xp);
  points(p, g, sp);

  // Today's event: once for playing it, once for winning it. The boss once a week, a rung of the ladder once.
  if (f.event) {
    const was = p.day.event;
    if (was < 1) {
      p.day.event = 1;
      st.events = (st.events ?? 0) + 1;
      pay(p, g, "Today's event", EARN.event.play.coins);
      learn(p, st, g, EARN.event.play.xp);
      points(p, g, EARN.event.play.sp);
    }
    if (f.won && was < 2) {
      p.day.event = 2;
      pay(p, g, "Today's event won", EARN.event.win.coins);
      learn(p, st, g, EARN.event.win.xp);
      points(p, g, EARN.event.win.sp);
    }
  }
  if (f.boss && f.won && p.boss !== seasonAt(f.at)) {
    p.boss = seasonAt(f.at);
    st.bosses = (st.bosses ?? 0) + 1;
    g.boss = true;
    pay(p, g, 'Boss beaten', EARN.boss.coins);
    learn(p, st, g, EARN.boss.xp);
    points(p, g, EARN.boss.sp);
  }
  if (f.rung && f.won && f.rung === (st.rung ?? 0) + 1) {
    st.rung = f.rung;
    g.rung = f.rung;
    pay(p, g, `Bot ladder, rung ${f.rung}`, EARN.rung[Math.min(EARN.rung.length - 1, f.rung - 1)]!);
  }

  for (const q of p.quests) {
    const was = q.have;
    if (!countQuest(q, f)) continue;
    g.quests.push({ id: q.id, week: q.week, n: q.n, was, have: q.have, done: !!q.done });
    if (q.done) finish(p, st, q, g);
  }
  return g;
}

/** Swap a daily quest for another of its kind, once a day. Returns why not, or ''. */
export function swap(p: Prog, uid: number, id: string, on: number, now: number): string {
  const i = p.quests.findIndex((q) => !q.week && q.id === id && q.on === on);
  if (i < 0) return 'That quest is gone.';
  if (p.quests[i]!.done) return 'That quest is done already.';
  if (p.swap === dayAt(now)) return 'One swap a day. The next one is tomorrow.';
  const next = swapQuest(uid, p.quests[i]!, p.quests);
  if (!next) return 'There is no other quest to swap it for.';
  p.quests[i] = next;
  p.swap = dayAt(now);
  return '';
}

/** Spend coins. False when there are not enough. */
export function spend(p: Prog, n: number): boolean {
  if (p.coins < n) return false;
  p.coins -= n;
  return true;
}

export { questText };
