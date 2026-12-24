/**
 * Tiers, coins, levels, quests, seasons and the shop on the server (spec sections 36, 37, 40, 42). Part of the Accounts object:
 * it works on the same database. What everything is worth is decided in shared/src/progress; this file loads, saves and
 * answers. Ratings never leave it: the browser gets tiers, how far it is to the next one, and by how much a match moved.
 */
import type { MatchRecord, PublicUser, R, UserRow } from './accounts.ts';
import type { Host } from './social.ts';
import { ownedItems } from './owner.ts';
import { cosItem, type Cat } from '../../shared/src/cosmetics/catalog.ts';
import { progressOf, type ProgressSettings, type UserStats } from '../../shared/src/cosmetics/unlocks.ts';
import { AGAIN, collect, newProg, roll, settle, spend, swap, type Gains, type Prog } from '../../shared/src/progress/engine.ts';
import { levelOf } from '../../shared/src/progress/coins.ts';
import type { Facts } from '../../shared/src/progress/quests.ts';
import { LADDERS, RANKS, TIER_NAMES, isLadder, newRating, packTiers, pointsOf, progressIn, rate, type Ladder, type RankMove, type Rating } from '../../shared/src/progress/ranks.ts';
import { priceNow } from '../../shared/src/progress/shop.ts';
import { RACE, dayAt, seasonAt, themeOf, themeOfItem } from '../../shared/src/progress/season.ts';
import { bossAt } from '../../shared/src/progress/events.ts';
import type { NewsItem, Person } from '../../shared/src/social/social.ts';

const bad = (error: string, status = 400): { ok: false; status: number; error: string } => ({ ok: false, status, error });
type Body = Record<string, unknown>;
/** An answer with whatever fields the screen asked for. */
type Out = R<Record<string, unknown>>;

/** A row of the rankings. `t` and `p`: tiers now and at their best (ranks.ts packTiers). */
export interface RankRow extends Person { region: string; t: string; p: string; points: number; lv: number }
export interface RaceRow extends Person { points: number; wins: number; played: number }
export interface Ranks {
  rows: RankRow[];
  /** For every ladder: the rows on it, the strongest first. */
  order: Record<Ladder, number[]>;
  season: number;
  race: RaceRow[];
  /** Who won the last weeks. */
  past: { season: number; top: { nick: string; points: number }[] }[];
}

export class Progression {
  private ranksAt = 0;
  private ranks: Ranks | null = null;
  constructor(private h: Host) {}
  private get sql(): SqlStorage {
    return this.h.sql;
  }

  // ---------------------------------------------------------------- loading and saving

  load(uid: number): Prog {
    const r = this.sql.exec<{ data: string }>('SELECT data FROM progress WHERE user_id = ?', uid).toArray()[0];
    return r ? { ...newProg(), ...(JSON.parse(r.data) as Prog) } : newProg();
  }
  private save(uid: number, p: Prog): void {
    this.sql.exec('INSERT INTO progress (user_id, coins, xp, data) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET coins = excluded.coins, xp = excluded.xp, data = excluded.data', uid, p.coins, p.xp, JSON.stringify(p));
  }
  levelFor(uid: number): number {
    return levelOf(this.sql.exec<{ xp: number }>('SELECT xp FROM progress WHERE user_id = ?', uid).toArray()[0]?.xp ?? 0).level;
  }
  ratings(uid: number): Partial<Record<Ladder, Rating>> {
    const out: Partial<Record<Ladder, Rating>> = {};
    for (const x of this.sql.exec<{ ladder: string; rating: number; n: number; wins: number; tier: number; peak: number; guard: number }>('SELECT * FROM ratings WHERE user_id = ?', uid)) {
      if (isLadder(x.ladder)) out[x.ladder] = { r: x.rating, n: x.n, wins: x.wins, tier: x.tier, peak: x.peak, guard: x.guard };
    }
    return out;
  }
  private saveRating(uid: number, ladder: Ladder, x: Rating): void {
    this.sql.exec(
      `INSERT INTO ratings (user_id, ladder, rating, n, wins, tier, peak, guard, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, ladder) DO UPDATE SET rating = excluded.rating, n = excluded.n, wins = excluded.wins, tier = excluded.tier, peak = excluded.peak, guard = excluded.guard, at = excluded.at`,
      uid, ladder, x.r, x.n, x.wins, x.tier, x.peak, x.guard, Date.now());
    this.ranksAt = 0;
  }
  /** Tiers as every list shows them; undefined for somebody who has none. */
  tiers(uid: number): string | undefined {
    const r = this.ratings(uid), code = packTiers((l) => r[l]?.tier ?? -1);
    return /\d/.test(code) ? code : undefined;
  }

  private goals(u: UserRow, st: UserStats): () => ReturnType<typeof progressOf> {
    let s: ProgressSettings = {};
    try {
      s = JSON.parse(u.settings) as ProgressSettings;
    } catch { /* the record alone */ }
    return () => progressOf(st, s);
  }
  /** Items that came with the season's row are theirs; one they had already pays coins instead. */
  private hand(u: UserRow, p: Prog, g: Gains): void {
    if (!g.items.length) return;
    const o = ownedItems(u.items);
    g.items = g.items.filter((k) => {
      if (!o.got.includes(k) && !o.give.includes(k)) return o.got.push(k) > 0;
      p.coins += AGAIN;
      p.made += AGAIN;
      g.coins.push({ why: 'You have that item already', n: AGAIN });
      return false;
    });
    this.sql.exec('UPDATE users SET items = ? WHERE id = ?', JSON.stringify(o), u.id);
    u.items = JSON.stringify(o);
  }
  private saveStats(uid: number, st: UserStats): void {
    this.sql.exec('UPDATE users SET stats = ? WHERE id = ?', JSON.stringify(st), uid);
  }
  private race(uid: number, season: number, sp: number, f?: Facts): void {
    if (!sp && !f) return;
    this.sql.exec(
      `INSERT INTO season (season, user_id, points, wins, played) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(season, user_id) DO UPDATE SET points = points + excluded.points, wins = wins + excluded.wins, played = played + excluded.played`,
      season, uid, sp, f?.people && f.won ? 1 : 0, f?.people ? 1 : 0);
  }

  // ---------------------------------------------------------------- a match ended

  /**
   * Ranked: new ratings for everybody in it, before anything else is counted. Only people, only normal rules, only the
   * ladders there are. Somebody who left a Team Fight loses alone: a bot played on, and matches with bots move nobody else.
   */
  rank(m: MatchRecord): Map<number, RankMove> {
    const out = new Map<number, RankMove>(), team = m.mode === 'team2' || m.mode === 'team3';
    const ladder = team ? 'team' : m.kit;
    if (!m.ranked || m.modded || !isLadder(ladder) || m.players.some((p) => p.bot || p.uid <= 0)) return out;
    const sides = m.sides ?? [0, 1], n = Math.max(...sides) + 1;
    if (n !== 2 || m.winner < 0) return out;
    const now = m.players.map((p) => this.ratings(p.uid)[ladder] ?? newRating());
    const foe = (side: number) => {
      const them = now.filter((_, i) => sides[i] !== side);
      return { r: them.reduce((s, x) => s + x.r, 0) / them.length, placing: them.some((x) => x.n < RANKS.placements) };
    };
    const left = m.players.some((p) => p.left);
    m.players.forEach((p, i) => {
      if (team && left && !p.left) return;
      const won = m.winner === sides[i] && !p.left, prog = this.load(p.uid);
      roll(prog, p.uid, Date.now());
      let same = false;
      if (!team) {
        const key = `r:${ladder}:${m.players[1 - i]!.uid}`, k = (prog.day.pair[key] = (prog.day.pair[key] ?? 0) + 1);
        same = k > RANKS.pairPerDay;
        this.save(p.uid, prog);
      }
      const { now: next, move } = rate(now[i]!, foe(sides[i]!), won, ladder, same);
      if (!same) this.saveRating(p.uid, ladder, next);
      out.set(p.uid, move);
    });
    return out;
  }

  /** Everything a match gives one player. `st` is their record with this match in it; it is saved here. */
  match(u: UserRow, st: UserStats, f: Facts, id: string, o: { counts: boolean; foe: string; rank?: RankMove }): Gains {
    const p = this.load(u.id), first = p.season;
    const g = settle(p, st, f, { uid: u.id, ...o });
    collect(p, st, f.at, this.goals(u, st), g);
    this.hand(u, p, g);
    if (first !== p.season || g.sp || f.people) this.race(u.id, p.season, g.sp, o.counts ? f : undefined);
    this.save(u.id, p);
    this.saveStats(u.id, st);
    this.sql.exec('INSERT OR REPLACE INTO gains (user_id, match_id, at, data) VALUES (?, ?, ?, ?)', u.id, id, f.at, JSON.stringify(g));
    this.tell(u, g, f);
    return g;
  }

  /** What everybody hears about: a new highest tier, five in a row, the boss, the top of the ladder. */
  private tell(u: UserRow, g: Gains, f: Facts): void {
    const who = { username: u.username, nick: u.nick }, at = Date.now(), news: NewsItem[] = [];
    if (g.rank?.up || (g.rank?.peak && !g.rank.down)) news.push({ kind: 'tier', at, who, ladder: g.rank.ladder, tier: g.rank.after.tier });
    if (g.boss) news.push({ kind: 'boss', at, who, name: bossAt(f.at).name });
    if (g.rung && g.rung >= 6 && g.rung % 3 === 0) news.push({ kind: 'rung', at, who, n: g.rung });
    const st = JSON.parse(this.h.userById(u.id)?.stats ?? '{}') as Partial<UserStats>;
    if (f.people && f.won && f.mode === 'duel' && (st.streak ?? 0) >= 5 && (st.streak ?? 0) % 5 === 0) news.push({ kind: 'streak', at, who, n: st.streak! });
    if (news.length) this.h.later(this.lobby().addNews(news));
  }
  private lobby() {
    return this.h.env.LOBBY.getByName('main');
  }

  // ---------------------------------------------------------------- asked by the browser

  run(me: PublicUser, action: string, b: Body): Out {
    const w = this.h.limited(`progress:${me.id}`, 120, 60_000);
    if (w) return this.h.tooMany(w);
    const u = this.h.userById(me.id)!;
    switch (action) {
      case 'mine': return this.mine(u, String(b['match'] ?? ''));
      case 'ranks': return { ok: true, ranks: this.board(), me: u.username };
      case 'stats': return { ok: true, rows: this.rows(u.id) };
      case 'swap': {
        const p = this.load(u.id), now = Date.now();
        roll(p, u.id, now);
        const no = swap(p, u.id, String(b['id'] ?? ''), Number(b['on']) || 0, now);
        this.save(u.id, p);
        return no ? bad(no, 409) : this.mine(u, '');
      }
      case 'buy': return this.buy(u, String(b['item'] ?? ''));
      case 'seen': {
        const p = this.load(u.id);
        delete p.note;
        delete p.start;
        this.save(u.id, p);
        return { ok: true };
      }
      default: return bad('Not found.', 404);
    }
  }

  /** My coins, level, quests, season and tiers; with `match`, what that match gave me. */
  private mine(u: UserRow, match: string): Out {
    const now = Date.now(), p = this.load(u.id), st = JSON.parse(u.stats) as UserStats, was = JSON.stringify(p), fresh = p.v === 1 && p.season === 0;
    this.closeSeasons(now);
    if (!fresh) Object.assign(p, this.load(u.id));
    roll(p, u.id, now);
    // Achievements reached without a match (lessons, the tutorial), and once everything done before stage 8.
    const g = collect(p, st, now, this.goals(u, st));
    this.hand(u, p, g);
    if (g.sp) this.race(u.id, p.season, g.sp);
    if (fresh && p.coins) p.start = { coins: p.coins, goals: g.goals.length };
    if (g.goals.length) this.saveStats(u.id, st);
    if (JSON.stringify(p) !== was) this.save(u.id, p);
    if (g.items.length || g.goals.length) this.h.push(u.id);
    const r = this.ratings(u.id), of: Record<string, object> = {};
    for (const l of LADDERS) {
      const x = r[l];
      if (x) of[l] = { tier: x.tier, peak: x.peak, f: progressIn(x), n: x.n, wins: x.wins, guard: x.guard };
    }
    const place = this.sql.exec<{ points: number }>('SELECT points FROM season WHERE season = ? AND user_id = ?', p.season, u.id).toArray()[0]?.points ?? 0;
    const got = match ? this.sql.exec<{ data: string }>('SELECT data FROM gains WHERE user_id = ? AND match_id = ?', u.id, match).toArray()[0] : undefined;
    return {
      ok: true,
      mine: {
        coins: p.coins, made: p.made, xp: p.xp, season: p.season, sp: p.sp, tp: p.tp, steps: p.steps, quests: p.quests, swapped: p.swap === dayAt(now), boss: p.boss === p.season, event: p.day.event,
        rung: st.rung ?? 0, tiers: of, race: { points: place, place: place ? this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM season WHERE season = ? AND points > ?', p.season, place).one().n + 1 : 0 },
        ...(p.note ? { note: p.note } : {}), ...(p.start ? { start: p.start } : {}),
      },
      ...(got ? { gains: JSON.parse(got.data) as Gains } : {}),
    };
  }

  private buy(u: UserRow, key: string): Out {
    const [cat, id] = key.split(':'), item = cosItem(cat as Cat, id ?? ''), now = Date.now(), price = priceNow(item, now), at = themeOfItem(key);
    if (item && price === null && at) return bad(at.theme === themeOf(seasonAt(now)) ? `Play for it: it is step ${at.step + 1} of this season.` : 'That comes with a later season.', 409);
    if (!item || price === null) return bad('That is not for sale.');
    const o = ownedItems(u.items);
    if ((o.got.includes(key) || o.give.includes(key)) && !o.take.includes(key)) return bad('You have that already.', 409);
    const p = this.load(u.id);
    if (!spend(p, price)) return bad(`You need ${price - p.coins} more coins.`, 409);
    o.got = [...new Set([...o.got, key])];
    o.take = o.take.filter((k) => k !== key);
    this.save(u.id, p);
    this.sql.exec('UPDATE users SET items = ? WHERE id = ?', JSON.stringify(o), u.id);
    this.sql.exec('INSERT INTO coin_log (at, user_id, n, why) VALUES (?, ?, ?, ?)', now, u.id, -price, key);
    this.h.push(u.id);
    return { ok: true, coins: p.coins, user: this.h.pub(this.h.userById(u.id)!) };
  }

  // ---------------------------------------------------------------- rankings

  /** The rankings, made at most every five seconds (many people may look at once). */
  board(): Ranks {
    const now = Date.now();
    this.closeSeasons(now);
    if (this.ranks && now - this.ranksAt < 5000 && this.ranks.season === seasonAt(now)) return this.ranks;
    const by = new Map<number, Partial<Record<Ladder, Rating>>>();
    for (const x of this.sql.exec<{ user_id: number; ladder: string; rating: number; n: number; wins: number; tier: number; peak: number; guard: number }>('SELECT * FROM ratings WHERE peak >= 0 ORDER BY at DESC LIMIT 4000')) {
      if (!isLadder(x.ladder)) continue;
      if (!by.has(x.user_id)) by.set(x.user_id, {});
      by.get(x.user_id)![x.ladder] = { r: x.rating, n: x.n, wins: x.wins, tier: x.tier, peak: x.peak, guard: x.guard };
    }
    const all: { row: RankRow; r: Partial<Record<Ladder, Rating>> }[] = [];
    for (const [uid, r] of by) {
      const u = this.h.userById(uid);
      if (!u || u.banned_until > now) continue;
      const p = packTiers((l) => r[l]?.peak ?? -1);
      all.push({ r, row: { ...this.h.person(u), region: regionOf(u), t: packTiers((l) => r[l]?.tier ?? -1), p, points: pointsOf(p), lv: this.levelFor(uid) } });
    }
    const sum = (x: (typeof all)[number]) => LADDERS.reduce((s, l) => s + (l !== 'team' && x.r[l] ? x.r[l]!.r : 0), 0);
    all.sort((a, b) => b.row.points - a.row.points || sum(b) - sum(a));
    const top = all.slice(0, 300);
    const order = Object.fromEntries(LADDERS.map((l) => [l, top.map((x, i) => ({ i, x: x.r[l] })).filter((x) => x.x && x.x.tier >= 0).sort((a, b) => b.x!.tier - a.x!.tier || b.x!.r - a.x!.r).map((x) => x.i)])) as Record<Ladder, number[]>;
    const season = seasonAt(now);
    this.ranks = { rows: top.map((x) => x.row), order, season, race: this.raceOf(season, 100), past: this.past(season) };
    this.ranksAt = now;
    return this.ranks;
  }
  private raceOf(season: number, n: number): RaceRow[] {
    return this.sql.exec<{ user_id: number; points: number; wins: number; played: number }>('SELECT user_id, points, wins, played FROM season WHERE season = ? AND points > 0 ORDER BY points DESC, wins DESC LIMIT ?', season, n).toArray().flatMap((r) => {
      const u = this.h.userById(r.user_id);
      return u && u.banned_until < Date.now() ? [{ ...this.h.person(u), points: r.points, wins: r.wins, played: r.played }] : [];
    });
  }
  private past(season: number): Ranks['past'] {
    return [1, 2, 3, 4].flatMap((k) => (season - k >= 1 ? [{ season: season - k, top: this.raceOf(season - k, 3).map((r) => ({ nick: r.nick, points: r.points })) }] : [])).filter((x) => x.top.length);
  }

  /** Weeks that ended since somebody last looked: the first three and everybody who took part properly get their coins. */
  closeSeasons(now: number): void {
    const season = seasonAt(now), row = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'season'").toArray()[0], last = row ? Number(row.v) : season;
    if (row && last >= season) return;
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('season', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", String(season));
    for (let s = Math.max(1, last); s < season; s++) {
      const all = this.sql.exec<{ user_id: number; points: number }>('SELECT user_id, points FROM season WHERE season = ? AND points > 0 ORDER BY points DESC, wins DESC', s).toArray();
      all.forEach((r, i) => {
        const coins = i < 3 && r.points >= RACE.least ? RACE.coins[i]! : r.points >= RACE.least ? RACE.rest : 0;
        if (!coins) return;
        const p = this.load(r.user_id);
        p.coins += coins;
        p.made += coins;
        p.note = { season: s, place: i + 1, of: all.length, coins, points: r.points };
        this.save(r.user_id, p);
        if (i === 0) {
          const u = this.h.userById(r.user_id);
          if (u) this.h.later(this.lobby().addNews([{ kind: 'season', at: now, who: { username: u.username, nick: u.nick }, n: s, points: r.points }]));
        }
      });
    }
  }

  // ---------------------------------------------------------------- my matches for the graphs (section 38)

  /** One short row per match, the newest last: when, kit, mode, bots, won, dealt, taken, accuracy, combo, crits, blocks, tier. */
  private rows(uid: number): (string | number)[][] {
    const out: (string | number)[][] = [];
    for (const r of this.sql.exec<{ row: string }>('SELECT row FROM user_matches WHERE user_id = ? ORDER BY ended DESC LIMIT 1500', uid)) {
      const m = JSON.parse(r.row) as { ended: number; kit: string; mode?: string; bot: boolean; won: boolean; dealt: number; taken: number; accuracy: number; longestCombo: number; crits?: number; blocked?: number; counts?: boolean; rank?: { l: string; t: number; f: number } };
      if (m.counts === false) continue;
      out.push([m.ended, m.kit, m.mode ?? 'duel', m.bot ? 1 : 0, m.won ? 1 : 0, m.dealt, m.taken, m.accuracy, m.longestCombo, m.crits ?? -1, m.blocked ?? -1, m.rank && m.rank.t >= 0 ? Math.round((m.rank.t + m.rank.f) * 100) / 100 : -1]);
    }
    return out.reverse();
  }

  // ---------------------------------------------------------------- the owner's (section 42)

  coins(uid: number, n: number): number {
    const p = this.load(uid);
    roll(p, uid, Date.now());
    p.coins = Math.max(0, Math.min(10_000_000, p.coins + n));
    this.save(uid, p);
    this.sql.exec('INSERT INTO coin_log (at, user_id, n, why) VALUES (?, ?, ?, ?)', Date.now(), uid, n, 'owner');
    return p.coins;
  }
  /** Put somebody on a tier (its lower half), or back to placement with -1. A tier set by hand is their best too, when higher. */
  setTier(uid: number, ladder: Ladder, tier: number): void {
    if (tier < 0) this.sql.exec('DELETE FROM ratings WHERE user_id = ? AND ladder = ?', uid, ladder);
    else {
      const x = this.ratings(uid)[ladder] ?? newRating();
      this.saveRating(uid, ladder, { ...x, r: tier === 0 ? 840 : RANKS.from[tier]! + 15, n: Math.max(x.n, RANKS.placements), tier, peak: Math.max(x.peak, tier), guard: RANKS.guard });
    }
    this.ranksAt = 0;
    // The items of a tier hang on the record: it keeps the best one ever.
    const u = this.h.userById(uid);
    if (!u) return;
    const st = JSON.parse(u.stats) as UserStats, r = this.ratings(uid);
    st.tier = Math.max(0, ...LADDERS.filter((l) => l !== 'team').map((l) => (r[l]?.peak ?? -1) + 1));
    this.saveStats(uid, st);
  }
  /** For the owner's list: coins, level and tiers of a player. */
  card(uid: number): object {
    const p = this.load(uid), r = this.ratings(uid);
    return { coins: p.coins, made: p.made, level: levelOf(p.xp).level, tiers: Object.fromEntries(LADDERS.map((l) => [l, r[l] ? { tier: r[l]!.tier, name: r[l]!.tier >= 0 ? TIER_NAMES[r[l]!.tier] : '', n: r[l]!.n } : null])) };
  }

  forget(uid: number): void {
    for (const t of ['ratings', 'progress', 'season', 'gains', 'coin_log']) this.sql.exec(`DELETE FROM ${t} WHERE user_id = ?`, uid);
    this.ranksAt = 0;
  }
  tidy(now: number): void {
    this.closeSeasons(now);
    this.sql.exec('DELETE FROM gains WHERE at < ?', now - 2 * 86_400_000);
    this.sql.exec('DELETE FROM coin_log WHERE at < ?', now - 30 * 86_400_000);
  }
}

/** The part of the world shown beside a name, unless they hide it (Settings, Friends and privacy). */
export function regionOf(u: Pick<UserRow, 'region' | 'settings'>): string {
  try {
    if ((JSON.parse(u.settings) as { pvRegion?: unknown }).pvRegion === false) return '';
  } catch { /* shown */ }
  return u.region;
}
