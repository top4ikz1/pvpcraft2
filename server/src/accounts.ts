/**
 * Accounts Durable Object (SQLite): users, password hashes, sessions, recovery codes, security questions, settings,
 * match history (spec sections 29, 40, 43). One instance holds everything; password hashing runs here because a
 * Durable Object may use 30 s of CPU per request while a plain Worker gets 10 ms on the free plan.
 */
import { DurableObject } from 'cloudflare:workers';
import {
  checkPassword, checkUsername, cleanNick, MIN_ANSWER, RECOVERY_CODE_COUNT, SECURITY_QUESTIONS,
} from '../../shared/src/account/rules.ts';
import { normalizeAnswer, normalizeCode, pbkdf2, randomToken, recoveryCode, sameString, sha256 } from './crypto.ts';
import type { Env } from './env.ts';
import { BOT_LEVELS, anyKit, isKit } from '../../shared/src/config/game.ts';
import { HOME_MAP, MAPS } from '../../shared/src/world/maps.ts';
import { cleanGearCode, cleanSkinCode } from '../../shared/src/cosmetics/gear.ts';
import {
  RECORD_VERSION, addDuel, earnedFrom, emptyStats, progressOf, type DuelCounts, type ProgressSettings, type UserStats,
} from '../../shared/src/cosmetics/unlocks.ts';
import { ROSTER } from '../../shared/src/bot/roster.ts';
import { encodeAppearance, parseAppearance } from '../../shared/src/cosmetics/look.ts';
import { baseIsOpaque } from '../../shared/src/cosmetics/skin.ts';
import { readSkinPng, writeSkinPng } from './png.ts';
import { PIC_MAX_BYTES, cleanJpeg } from './jpeg.ts';

import { Social } from './social.ts';
import { Owner, ownedItems, untilText } from './owner.ts';
import { Progression, regionOf } from './progress.ts';
import { pointsOf, packTiers } from '../../shared/src/progress/ranks.ts';
import { LADDER, bossAt, bossById, eventAt, eventRules } from '../../shared/src/progress/events.ts';
import type { RankMove } from '../../shared/src/progress/ranks.ts';
import type { Gains } from '../../shared/src/progress/engine.ts';
import type { Facts } from '../../shared/src/progress/quests.ts';
import { cleanRules } from '../../shared/src/social/rules.ts';
import { MODES, isMode, sidesOf, type ModeId } from '../../shared/src/config/modes.ts';
import { countsFor, nameColorOf, privacyOf, type Board, type DuelRules, type Person, type Relations } from '../../shared/src/social/social.ts';

export type R<T> = ({ ok: true } & T) | { ok: false; status: number; error: string; retryS?: number };

const SKINS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];
/**
 * The look a player picked (a premade id or a parts look with cape, hat, accessory and maybe an uploaded skin), checked:
 * rare items they have not earned are removed, and an uploaded skin that does not exist or was removed is dropped.
 * Until they pick, one of the first eight looks chosen from their id.
 */
export function skinOf(id: number, settings: string, earned: ReadonlySet<string>, uploadOk: (id: string) => boolean = () => true): string {
  const fallback = SKINS[id % SKINS.length]!;
  let s: unknown;
  try {
    s = (JSON.parse(settings) as { skin?: unknown }).skin;
  } catch { /* fall through */ }
  if (typeof s !== 'string' || !s) return fallback;
  const code = cleanSkinCode(s, fallback, earned);
  const a = parseAppearance(code);
  if (a?.upload && !uploadOk(a.upload)) return encodeAppearance({ ...a, upload: '' });
  return code;
}

/** The cosmetics other players see besides the look (weapon look, trail, kill effect and so on), checked. */
export function gearOfSettings(settings: string, earned: ReadonlySet<string>): string {
  try {
    return cleanGearCode((JSON.parse(settings) as { gear?: unknown }).gear, earned);
  } catch {
    return cleanGearCode('');
  }
}

/**
 * The rare items a player has: earned with their record and the lessons, tutorial and named bots in their settings,
 * plus what the owner gave them, minus what the owner took away.
 */
export function earnedOf(stats: Partial<UserStats>, settings: string, items = ''): Set<string> {
  let s: ProgressSettings = {};
  try {
    s = JSON.parse(settings) as ProgressSettings;
  } catch { /* the record alone */ }
  const out = earnedFrom(progressOf(stats, s));
  if (items) {
    const o = ownedItems(items);
    for (const k of [...o.give, ...o.got]) out.add(k);
    for (const k of o.take) out.delete(k);
  }
  return out;
}

export interface PublicUser {
  id: number;
  username: string;
  nick: string;
  created: number;
  owner: boolean;
  hasQuestions: boolean;
  /** Look code (shared/src/cosmetics/look.ts), checked by skinOf. */
  skin: string;
  /** Gear code (shared/src/cosmetics/gear.ts), checked. */
  gear: string;
  /** Rare emotes this player has earned (a match passes on only free ones and these). */
  emotes: string[];
  /** Items the owner gave them or took away (category:id). */
  items: { give: string[]; take: string[]; got: string[] };
  /** Tiers as a short code (progress/ranks.ts), when they have any. */
  t?: string;
  /** They logged in with a one-time password and must choose their own now (section 40). */
  mustChange?: boolean;
  stats: UserStats;
}

export interface HistoryRow {
  id: string;
  ended: number;
  kit: string;
  map: string;
  opponent: string;
  bot: boolean;
  won: boolean;
  score: [number, number];
  forfeit: boolean;
  dealt: number;
  taken: number;
  accuracy: number;
  longestCombo: number;
  durationS: number;
  /** false: a duel with changed rules or the owner's tools, which counts for nobody's record. */
  counts?: boolean;
  /** A match of more than two: which mode, how many played, knockouts. `score` is then yours and the best other's. */
  mode?: ModeId;
  n?: number;
  kills?: number;
  /** Matches with a goal: flags brought home, beds broken, and which place your team came in of how many. */
  caps?: number;
  beds?: number;
  place?: number;
  teams?: number;
  /** You left before the end. */
  left?: boolean;
  crits?: number;
  blocked?: number;
  /** A ranked match: the ladder, by how much it moved you (null in placement), your tier after it and how far through it. */
  rank?: { l: string; by: number | null; t: number; f: number };
  /** Today's event, the boss of the week or the bot ladder: its name. */
  event?: string;
}

export interface MatchRecord {
  id: string;
  kit: string;
  map: string;
  players: { uid: number; name: string; bot: boolean; left?: boolean }[];
  /** The side that won, and rounds by side. In a duel a side is a player. */
  winner: number;
  score: number[];
  mode?: ModeId;
  sides?: number[];
  forfeit: boolean;
  durationS: number;
  stats: (DuelCounts & { kills?: number; deaths?: number; assists?: number; caps?: number; returns?: number; beds?: number; finals?: number })[];
  /** Which place each side came in (matches with a goal). */
  places?: number[];
  /** The bot's level, 0 to 3 (since 2026-12-22). */
  botLevel?: number;
  /** A custom duel's own rules, and whether the owner's tools were used in it. */
  rules?: DuelRules;
  modded?: boolean;
  /** Everybody came to play ranked. */
  ranked?: boolean;
  /** Played against a bot as today's event, the boss of the week, or this rung of the ladder. */
  special?: { kind: 'daily' | 'boss' | 'ladder'; name: string; rung?: number };
}

/** The level of a bot in a saved duel from before levels were saved: named bots by name, others say it in theirs. */
function levelByName(name: string): number {
  const named = ROSTER.find((b) => b.name === name);
  return named ? named.level : Math.max(0, BOT_LEVELS.findIndex((l) => `${l.name} bot` === name));
}

/** The same fight: sky and rounds aside, every rule and the kit that came with them. */
function sameRules(a: DuelRules, b: DuelRules): boolean {
  const f = (r: DuelRules) => JSON.stringify({ ...cleanRules(r), sky: 'own', firstTo: 0 });
  return f(a) === f(b);
}

const DAY = 86_400_000;
const SESSION_IDLE_MS = 90 * DAY;
const TICKET_MS = 60_000;

/**
 * Migrations run in order, once each, inside one transaction. They only ever add tables or columns, so an update can
 * never wipe progress (section 43). Never edit or reorder an applied migration; append a new one.
 */
const MIGRATIONS: string[] = [
  `CREATE TABLE users (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     username TEXT NOT NULL UNIQUE COLLATE NOCASE,
     nick TEXT NOT NULL,
     pw_hash TEXT NOT NULL,
     pw_salt TEXT NOT NULL,
     created INTEGER NOT NULL,
     settings TEXT NOT NULL DEFAULT '{}',
     q1 TEXT, a1 TEXT, q2 TEXT, a2 TEXT, q_salt TEXT,
     owner INTEGER NOT NULL DEFAULT 0,
     deleted INTEGER NOT NULL DEFAULT 0,
     stats TEXT NOT NULL DEFAULT '{}'
   );
   CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, device TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL);
   CREATE INDEX sessions_user ON sessions(user_id);
   CREATE TABLE recovery (user_id INTEGER NOT NULL, code_hash TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX recovery_user ON recovery(user_id);
   CREATE TABLE tickets (ticket TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
   CREATE TABLE attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);
   CREATE TABLE matches (id TEXT PRIMARY KEY, ended INTEGER NOT NULL, kit TEXT NOT NULL, map TEXT NOT NULL, data TEXT NOT NULL);
   CREATE TABLE user_matches (user_id INTEGER NOT NULL, match_id TEXT NOT NULL, ended INTEGER NOT NULL, row TEXT NOT NULL);
   CREATE INDEX user_matches_user ON user_matches(user_id, ended);
   CREATE TABLE log (at INTEGER NOT NULL, user_id INTEGER, kind TEXT NOT NULL, detail TEXT NOT NULL);`,
  // Stage 4: uploaded and drawn skins (section 22), with reports and the owner's removal.
  `CREATE TABLE skins (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, png BLOB NOT NULL, slim INTEGER NOT NULL, created INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX skins_user ON skins(user_id, created);
   CREATE TABLE skin_reports (skin_id TEXT NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (skin_id, user_id));`,
  // 2026-12-17: the ideas board (section 34, "feedback and bug button"; the owner: "make it so everybody can see it").
  `CREATE TABLE feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
   CREATE INDEX feedback_created ON feedback(created);
   CREATE TABLE feedback_reports (feedback_id INTEGER NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (feedback_id, user_id));`,
  // 2026-12-22: pictures on the ideas board (the owner there: "make it so we can add pictures on the ideas board").
  // pics_ok: the owner looked at reported pictures and shows them again.
  `CREATE TABLE feedback_pics (id TEXT PRIMARY KEY, feedback_id INTEGER NOT NULL, user_id INTEGER NOT NULL, n INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, size INTEGER NOT NULL, created INTEGER NOT NULL, jpg BLOB NOT NULL);
   CREATE INDEX feedback_pics_post ON feedback_pics(feedback_id, n);
   CREATE INDEX feedback_pics_user ON feedback_pics(user_id, created);
   ALTER TABLE feedback ADD COLUMN pics_ok INTEGER NOT NULL DEFAULT 0;`,
  // Stage 5: friends, blocks, mutes, reports, head-to-head records, and the owner's bans, mutes, one-time passwords,
  // given items, announcements and events (sections 28 to 30, 40 to 42).
  `ALTER TABLE users ADD COLUMN friend_code TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE users ADD COLUMN ban_reason TEXT NOT NULL DEFAULT '';
   ALTER TABLE users ADD COLUMN hush_until INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE users ADD COLUMN temp_until INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE users ADD COLUMN items TEXT NOT NULL DEFAULT '';
   CREATE TABLE friends (user_id INTEGER NOT NULL, other_id INTEGER NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (user_id, other_id));
   CREATE TABLE friend_requests (from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (from_id, to_id));
   CREATE INDEX friend_requests_to ON friend_requests(to_id);
   CREATE TABLE blocks (user_id INTEGER NOT NULL, other_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, other_id));
   CREATE TABLE mutes (user_id INTEGER NOT NULL, other_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, other_id));
   CREATE TABLE rivals (user_id INTEGER NOT NULL, other_id INTEGER NOT NULL, won INTEGER NOT NULL, lost INTEGER NOT NULL, streak INTEGER NOT NULL, kits TEXT NOT NULL, PRIMARY KEY (user_id, other_id));
   CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, by_id INTEGER NOT NULL, about_id INTEGER NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL, proof TEXT NOT NULL, msg INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, result TEXT NOT NULL DEFAULT '');
   CREATE INDEX reports_about ON reports(about_id, done);
   CREATE TABLE announcements (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL);
   CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, text TEXT NOT NULL, icon TEXT NOT NULL, kit TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER NOT NULL);`,
  // Stage 8: tiers, coins, levels, quests, seasons (sections 36, 37). `region`: the part of the world, two letters.
  `ALTER TABLE users ADD COLUMN region TEXT NOT NULL DEFAULT '';
   CREATE TABLE ratings (user_id INTEGER NOT NULL, ladder TEXT NOT NULL, rating REAL NOT NULL, n INTEGER NOT NULL, wins INTEGER NOT NULL, tier INTEGER NOT NULL, peak INTEGER NOT NULL, guard INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, ladder));
   CREATE TABLE progress (user_id INTEGER PRIMARY KEY, coins INTEGER NOT NULL, xp INTEGER NOT NULL, data TEXT NOT NULL);
   CREATE TABLE season (season INTEGER NOT NULL, user_id INTEGER NOT NULL, points INTEGER NOT NULL, wins INTEGER NOT NULL, played INTEGER NOT NULL, PRIMARY KEY (season, user_id));
   CREATE INDEX season_points ON season(season, points);
   CREATE TABLE gains (user_id INTEGER NOT NULL, match_id TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, match_id));
   CREATE TABLE coin_log (at INTEGER NOT NULL, user_id INTEGER NOT NULL, n INTEGER NOT NULL, why TEXT NOT NULL);`,
];

export type FeedbackKind = 'idea' | 'bug' | 'other';
export interface FeedbackPic { id: string; w: number; h: number }
export interface FeedbackPost { id: number; kind: FeedbackKind; text: string; at: number; username: string; nick: string; skin: string; mine: boolean; pics: FeedbackPic[]; /** Reported by several players: hidden until the owner looks. */ picsHidden?: boolean; reports?: number }
const FEEDBACK_MAX = 500;
const PICS_PER_POST = 3;
const PICS_PER_DAY = 12;
/** Reports by different players that hide a post's pictures for everybody but the owner. */
const PICS_HIDE_AT = 3;
/**
 * All board pictures together. The free plan stores 1 GB per object, and this object also holds every account: a full
 * one could not save anything any more, so pictures stop long before that.
 */
const PICS_TOTAL = 200_000_000;

export type UserRow = {
  id: number; username: string; nick: string; pw_hash: string; pw_salt: string; created: number; settings: string;
  q1: string | null; a1: string | null; q2: string | null; a2: string | null; q_salt: string | null; owner: number; deleted: number; stats: string;
  friend_code: string; banned_until: number; ban_reason: string; hush_until: number; temp_until: number; items: string; region: string;
};

export class Accounts extends DurableObject<Env> {
  private sql: SqlStorage;
  private calls = 0;
  private social!: Social;
  private boss!: Owner;
  private progress!: Progression;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.migrate();
      const host = {
        sql: this.sql, env, later: (p: Promise<unknown>) => ctx.waitUntil(p.catch((e: unknown) => console.log('to the lobby failed', String(e)))),
        userByName: (n: string) => this.userByName(n), userById: (id: number) => this.userById(id), person: (u: UserRow) => this.person(u), pub: (u: UserRow) => this.pub(u),
        limited: (k: string, max: number, ms: number) => this.limited(k, max, ms), tooMany: (s: number) => this.tooMany(s), log: (id: number | null, k: string, d: string) => this.log(id, k, d),
        push: (...ids: number[]) => this.social.push(...ids),
      };
      this.progress = new Progression(host);
      this.social = new Social(host, (uid) => this.standing(uid));
      this.boss = new Owner(host, this.social, this.progress);
      await this.ensureAlarm();
    });
  }

  private migrate(): void {
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    const row = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'schema'").toArray()[0];
    let version = row ? Number(row.v) : 0;
    while (version < MIGRATIONS.length) {
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(MIGRATIONS[version]!);
        version++;
        this.sql.exec("INSERT INTO meta (k, v) VALUES ('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", String(version));
      });
    }
  }

  // ---------------------------------------------------------------- helpers

  /** Count requests to this object; every 25 the total goes to the Lobby's daily usage counter. */
  private tally(): void {
    if (++this.calls < 25) return;
    const n = this.calls + 1;
    this.calls = 0;
    this.ctx.waitUntil(this.env.LOBBY.getByName('main').addUsage({ requests: n }).catch(() => undefined));
  }

  /** Fixed-window rate limit. Returns seconds to wait, or 0 if allowed. Counts the attempt. */
  private limited(key: string, max: number, windowMs: number): number {
    const now = Date.now();
    const r = this.sql.exec<{ count: number; window_start: number }>('SELECT count, window_start FROM attempts WHERE key = ?', key).toArray()[0];
    if (!r || now - r.window_start > windowMs) {
      this.sql.exec('INSERT INTO attempts (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start', key, now);
      return 0;
    }
    if (r.count >= max) return Math.ceil((r.window_start + windowMs - now) / 1000);
    this.sql.exec('UPDATE attempts SET count = count + 1 WHERE key = ?', key);
    return 0;
  }
  /**
   * Limits per network address are generous because a whole class can share one school address. Local testing
   * raises them further with RATE_SCALE in .dev.vars (never set in production).
   */
  private ipScale(): number {
    return Math.max(1, Number(this.env.RATE_SCALE ?? 1) || 1);
  }
  private clearLimit(key: string): void {
    this.sql.exec('DELETE FROM attempts WHERE key = ?', key);
  }
  private tooMany(retryS: number): { ok: false; status: number; error: string; retryS: number } {
    return { ok: false, status: 429, error: `Too many tries. Wait ${retryS > 90 ? `${Math.ceil(retryS / 60)} minutes` : `${retryS} seconds`} and try again.`, retryS };
  }
  private log(userId: number | null, kind: string, detail: string): void {
    this.sql.exec('INSERT INTO log (at, user_id, kind, detail) VALUES (?, ?, ?, ?)', Date.now(), userId, kind, detail);
  }

  private userByName(username: string): UserRow | undefined {
    return this.sql.exec<UserRow>('SELECT * FROM users WHERE username = ? AND deleted = 0', username).toArray()[0];
  }
  private userById(id: number): UserRow | undefined {
    return this.sql.exec<UserRow>('SELECT * FROM users WHERE id = ? AND deleted = 0', id).toArray()[0];
  }
  private pub(u: UserRow): PublicUser {
    const stats = this.record(u), earned = earnedOf(stats, u.settings, u.items);
    return {
      id: u.id, username: u.username, nick: u.nick, created: u.created, owner: u.owner === 1,
      hasQuestions: !!u.q1, skin: skinOf(u.id, u.settings, earned, (sid) => this.skinLive(sid)), gear: gearOfSettings(u.settings, earned), stats,
      emotes: [...earned].filter((k) => k.startsWith('emote:')).map((k) => k.slice(6)),
      items: ownedItems(u.items), ...(u.temp_until ? { mustChange: true } : {}), ...this.tiersOf(u.id),
    };
  }
  private tiersOf(uid: number): { t?: string } {
    const t = this.progress.tiers(uid);
    return t ? { t } : {};
  }
  /** Tiers, points, place, level and part of the world, for a player's card. */
  private standing(uid: number): { t?: string; p?: string; points: number; place: number; lv: number; region: string } {
    const r = this.progress.ratings(uid), p = packTiers((l) => r[l]?.peak ?? -1), points = pointsOf(p), rows = this.progress.board().rows;
    return { ...this.tiersOf(uid), p, points, place: points ? rows.filter((x) => x.points > points).length + 1 : 0, lv: this.progress.levelFor(uid), region: regionOf(this.userById(uid)!) };
  }
  /** A player as the lists show them. */
  private person(u: UserRow): Person {
    const earned = earnedOf(JSON.parse(u.stats) as Partial<UserStats>, u.settings, u.items);
    const nc = nameColorOf(gearOfSettings(u.settings, earned));
    return { username: u.username, nick: u.nick, skin: skinOf(u.id, u.settings, earned, (sid) => this.skinLive(sid)), ...(nc ? { nc } : {}), ...this.tiersOf(u.id) };
  }
  /** Why this account may not play right now, or null. */
  private barred(u: UserRow): { ok: false; status: number; error: string } | null {
    if (u.banned_until > Date.now()) return { ok: false, status: 403, error: `You are banned ${untilText(u.banned_until)}. Reason: ${u.ban_reason}` };
    return null;
  }

  /**
   * A player's record. One from before the new counts (version 2) is filled in once from their saved duels, so what
   * they already did counts toward the items it earns.
   */
  private record(u: Pick<UserRow, 'id' | 'stats'>): UserStats {
    const st: UserStats = { ...emptyStats(), ...(JSON.parse(u.stats) as Partial<UserStats>) };
    if (st.v >= RECORD_VERSION) return st;
    const fresh = emptyStats();
    for (const k of ['comboPeople', 'sprintHits', 'blocked', 'broken', 'smashes', 'arrows', 'blasts', 'sweeps', 'flawless', 'expertWins', 'kitWins', 'maps'] as const) (st as unknown as Record<string, unknown>)[k] = fresh[k];
    const rows = this.sql.exec<{ data: string }>('SELECT m.data AS data FROM user_matches um JOIN matches m ON m.id = um.match_id WHERE um.user_id = ? ORDER BY um.ended', u.id).toArray();
    for (const r of rows) {
      const m = JSON.parse(r.data) as MatchRecord;
      const i = m.players.findIndex((p) => !p.bot && p.uid === u.id), s = m.stats[i];
      if (i < 0 || !s) continue;
      const o = m.players[1 - i]!;
      addDuel(st, { kit: m.kit, map: m.map, won: m.winner === i, bot: o.bot ? m.botLevel ?? levelByName(o.name) : null, forfeit: m.forfeit, lost: m.score[1 - i] ?? 0 }, s);
    }
    st.v = RECORD_VERSION;
    this.sql.exec('UPDATE users SET stats = ? WHERE id = ?', JSON.stringify(st), u.id);
    return st;
  }

  private async newSession(userId: number, device: string): Promise<string> {
    const token = randomToken();
    const now = Date.now();
    this.sql.exec('INSERT INTO sessions (token_hash, user_id, device, created, last_seen) VALUES (?, ?, ?, ?, ?)', await sha256(token), userId, device.slice(0, 80) || 'Browser', now, now);
    return token;
  }

  private async newRecoveryCodes(userId: number): Promise<string[]> {
    this.sql.exec('DELETE FROM recovery WHERE user_id = ?', userId);
    const codes: string[] = [];
    for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
      const c = recoveryCode();
      codes.push(c);
      this.sql.exec('INSERT INTO recovery (user_id, code_hash) VALUES (?, ?)', userId, await sha256(normalizeCode(c)));
    }
    return codes;
  }

  /** Session token → user. Updates last-seen at most once a minute. `any`: also with a one-time password in use. */
  async auth(token: string, any = false): Promise<R<{ user: PublicUser; sessionHash: string }>> {
    if (!token || token.length > 100) return { ok: false, status: 401, error: 'Please log in.' };
    const h = await sha256(token);
    const s = this.sql.exec<{ user_id: number; last_seen: number }>('SELECT user_id, last_seen FROM sessions WHERE token_hash = ?', h).toArray()[0];
    if (!s || Date.now() - s.last_seen > SESSION_IDLE_MS) {
      if (s) this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', h);
      return { ok: false, status: 401, error: 'Your login has ended. Please log in again.' };
    }
    const u = this.userById(s.user_id);
    if (!u) return { ok: false, status: 401, error: 'Please log in.' };
    const no = this.barred(u);
    if (no) return no;
    if (u.temp_until && !any) return { ok: false, status: 403, error: 'Choose your own password first.' };
    if (Date.now() - s.last_seen > 60_000) this.sql.exec('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', Date.now(), h);
    return { ok: true, user: this.pub(u), sessionHash: h };
  }

  // ---------------------------------------------------------------- register and log in

  async register(username: string, password: string, device: string, ip: string): Promise<R<{ token: string; user: PublicUser; recoveryCodes: string[] }>> {
    this.tally();
    username = String(username ?? '').trim();
    password = String(password ?? '');
    const bad = checkUsername(username) ?? checkPassword(password, username);
    if (bad) return { ok: false, status: 400, error: bad };
    const wait = this.limited(`reg:${ip}`, 30 * this.ipScale(), 3_600_000);
    if (wait) return this.tooMany(wait);
    if (this.sql.exec('SELECT 1 FROM users WHERE username = ?', username).toArray().length)
      return { ok: false, status: 409, error: 'That username is taken. Try another.' };
    const salt = randomToken(16);
    const hash = await pbkdf2(password, salt);
    // Owner rights are bound in stage 5 with the owner code (a Cloudflare secret); every account starts as a player.
    this.sql.exec('INSERT INTO users (username, nick, pw_hash, pw_salt, created) VALUES (?, ?, ?, ?, ?)', username, username, hash, salt, Date.now());
    const u = this.userByName(username)!;
    const codes = await this.newRecoveryCodes(u.id);
    const token = await this.newSession(u.id, device);
    this.log(u.id, 'register', '');
    return { ok: true, token, user: this.pub(u), recoveryCodes: codes };
  }

  async login(username: string, password: string, device: string, ip: string): Promise<R<{ token: string; user: PublicUser }>> {
    this.tally();
    username = String(username ?? '').trim();
    password = String(password ?? '');
    if (!username || !password) return { ok: false, status: 400, error: 'Enter your username and password.' };
    const w1 = this.limited(`login-ip:${ip}`, 120 * this.ipScale(), 900_000);
    if (w1) return this.tooMany(w1);
    const key = `login:${username.toLowerCase()}`;
    const r = this.sql.exec<{ count: number; window_start: number }>('SELECT count, window_start FROM attempts WHERE key = ?', key).toArray()[0];
    if (r && Date.now() - r.window_start < 900_000 && r.count >= 6) return this.tooMany(Math.ceil((r.window_start + 900_000 - Date.now()) / 1000));
    const u = this.userByName(username);
    const hash = await pbkdf2(password, u?.pw_salt ?? 'no-such-user-salt');
    if (!u || !sameString(hash, u.pw_hash)) {
      this.limited(key, 6, 900_000);
      return { ok: false, status: 401, error: 'Wrong username or password.' };
    }
    this.clearLimit(key);
    const no = this.barred(u);
    if (no) return no;
    if (u.temp_until && u.temp_until < Date.now()) return { ok: false, status: 401, error: 'That one-time password has run out. Ask the owner for a new one, or use a recovery code.' };
    const token = await this.newSession(u.id, device);
    this.log(u.id, 'login', device.slice(0, 80));
    return { ok: true, token, user: this.pub(u) };
  }

  async logout(token: string): Promise<R<object>> {
    this.tally();
    this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', await sha256(token));
    return { ok: true };
  }

  async me(token: string): Promise<R<{ user: PublicUser; settings: Record<string, unknown> }>> {
    this.tally();
    const a = await this.auth(token, true);
    if (!a.ok) return a;
    const u = this.userById(a.user.id)!;
    return { ok: true, user: a.user, settings: JSON.parse(u.settings) as Record<string, unknown> };
  }

  async saveSettings(token: string, settings: unknown): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const s = JSON.stringify(settings ?? {});
    if (s.length > 16_000) return { ok: false, status: 413, error: 'Settings are too large.' };
    const w = this.limited(`settings:${a.user.id}`, 60, 60_000);
    if (w) return this.tooMany(w);
    const before = this.userById(a.user.id)!;
    this.sql.exec('UPDATE users SET settings = ? WHERE id = ?', s, a.user.id);
    const after = this.userById(a.user.id)!;
    // Others see a new look at once, and new privacy choices count at once.
    if (JSON.stringify([this.person(before), privacyOf(JSON.parse(before.settings) as Record<string, unknown>)]) !== JSON.stringify([this.person(after), privacyOf(JSON.parse(s) as Record<string, unknown>)])) this.social.push(a.user.id);
    return { ok: true };
  }

  async setNick(token: string, nick: string): Promise<R<{ user: PublicUser }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const n = cleanNick(String(nick ?? ''));
    if (!n) return { ok: false, status: 400, error: 'Nickname: 1 to 20 characters.' };
    const w = this.limited(`nick:${a.user.id}`, 10, 3_600_000);
    if (w) return this.tooMany(w);
    this.sql.exec('UPDATE users SET nick = ? WHERE id = ?', n, a.user.id);
    this.log(a.user.id, 'nick', n);
    this.social.push(a.user.id);
    return { ok: true, user: this.pub(this.userById(a.user.id)!) };
  }

  async changePassword(token: string, oldPw: string, newPw: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token, true);
    if (!a.ok) return a;
    const u = this.userById(a.user.id)!;
    const w = this.limited(`pw:${u.id}`, 6, 900_000);
    if (w) return this.tooMany(w);
    if (!sameString(await pbkdf2(String(oldPw ?? ''), u.pw_salt), u.pw_hash)) return { ok: false, status: 401, error: 'Your current password is wrong.' };
    const bad = checkPassword(String(newPw ?? ''), u.username);
    if (bad) return { ok: false, status: 400, error: bad };
    const salt = randomToken(16);
    this.sql.exec('UPDATE users SET pw_hash = ?, pw_salt = ?, temp_until = 0 WHERE id = ?', await pbkdf2(newPw, salt), salt, u.id);
    this.sql.exec('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', u.id, a.sessionHash);
    this.log(u.id, 'password', 'changed');
    return { ok: true };
  }

  // ---------------------------------------------------------------- devices

  async devices(token: string): Promise<R<{ devices: { id: string; name: string; created: number; lastSeen: number; current: boolean }[] }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const rows = this.sql.exec<{ token_hash: string; device: string; created: number; last_seen: number }>('SELECT token_hash, device, created, last_seen FROM sessions WHERE user_id = ? ORDER BY last_seen DESC', a.user.id).toArray();
    return {
      ok: true,
      devices: rows.map((r) => ({ id: r.token_hash.slice(0, 16), name: r.device, created: r.created, lastSeen: r.last_seen, current: r.token_hash === a.sessionHash })),
    };
  }

  async logoutDevice(token: string, id: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const rows = this.sql.exec<{ token_hash: string }>('SELECT token_hash FROM sessions WHERE user_id = ?', a.user.id).toArray();
    const hit = rows.find((r) => r.token_hash.slice(0, 16) === String(id));
    if (!hit) return { ok: false, status: 404, error: 'That device is already logged out.' };
    this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', hit.token_hash);
    return { ok: true };
  }

  async logoutOthers(token: string): Promise<R<{ count: number }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const n = this.sql.exec('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', a.user.id, a.sessionHash).rowsWritten;
    return { ok: true, count: n };
  }

  // ------------------------------------------------------------ backups (section 43)
  // Cloudflare keeps 30 days of this database's history (point-in-time recovery of SQLite-backed Durable Objects).
  // ---------------------------------------------------------------- uploaded and drawn skins (section 22)

  /** An uploaded skin that exists and was not removed. */
  skinLive(id: string): boolean {
    if (!/^[0-9a-f]{16}$/.test(id)) return false;
    return !!this.sql.exec('SELECT 1 FROM skins WHERE id = ? AND removed = 0', id).toArray()[0];
  }

  /**
   * Store a 64x64 skin. The server reads every pixel: wrong size or format is refused, a see-through body is refused
   * (nobody may be harder to see), and only a clean copy of the pixels is kept. The id comes from the pixels, so the
   * same skin uploaded twice is one file.
   */
  async uploadSkin(token: string, b64: string, slim: boolean): Promise<R<{ id: string }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const w = this.limited(`skin:${a.user.id}`, 20, 3_600_000);
    if (w) return this.tooMany(w);
    if (typeof b64 !== 'string' || b64.length > 22_000 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return { ok: false, status: 400, error: 'The skin file must be a small PNG (under 16 kB).' };
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    } catch {
      return { ok: false, status: 400, error: 'That is not a PNG picture.' };
    }
    const r = await readSkinPng(bytes);
    if (!r.ok) return { ok: false, status: 400, error: r.error };
    if (!baseIsOpaque(new Uint8ClampedArray(r.px.buffer, r.px.byteOffset, r.px.byteLength), slim)) {
      return { ok: false, status: 400, error: 'Every pixel of the head, body, arms and legs must be solid, so nobody is see-through.' };
    }
    const png = await writeSkinPng(r.px);
    const hash = await crypto.subtle.digest('SHA-256', png);
    const id = [...new Uint8Array(hash)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
    const had = this.sql.exec<{ removed: number }>('SELECT removed FROM skins WHERE id = ?', id).toArray()[0];
    if (had?.removed) return { ok: false, status: 403, error: 'This skin was removed by the owner and cannot be used.' };
    if (!had) {
      this.sql.exec('INSERT INTO skins (id, user_id, png, slim, created) VALUES (?, ?, ?, ?, ?)', id, a.user.id, png, slim ? 1 : 0, Date.now());
      // Keep each player's 30 newest uploads; older ones nobody is wearing are deleted.
      const old = this.sql.exec<{ id: string }>('SELECT id FROM skins WHERE user_id = ? AND removed = 0 ORDER BY created DESC LIMIT -1 OFFSET 30', a.user.id).toArray();
      for (const o of old) this.sql.exec('DELETE FROM skins WHERE id = ?', o.id);
      this.log(a.user.id, 'skin', id);
    }
    return { ok: true, id };
  }

  /** The stored PNG, or null when it does not exist or was removed. */
  skinPng(id: string): ArrayBuffer | null {
    if (!/^[0-9a-f]{16}$/.test(id)) return null;
    const r = this.sql.exec<{ png: ArrayBuffer }>('SELECT png FROM skins WHERE id = ? AND removed = 0', id).toArray()[0];
    return r ? r.png : null;
  }

  /** Report a custom skin (section 22: allow report and hide); one report per player per skin. */
  async reportSkin(token: string, id: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (!this.skinLive(id)) return { ok: false, status: 404, error: 'That skin is not in use any more.' };
    const w = this.limited(`report:${a.user.id}`, 30, 3_600_000);
    if (w) return this.tooMany(w);
    this.sql.exec('INSERT OR IGNORE INTO skin_reports (skin_id, user_id, at) VALUES (?, ?, ?)', id, a.user.id, Date.now());
    return { ok: true };
  }

  // ---------------------------------------------------------------- the ideas board (everybody can read it)

  /** The newest 100 posts on the ideas board, newest first. Every player sees the same list. */
  async feedbackList(token: string): Promise<R<{ posts: FeedbackPost[] }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const rows = this.sql.exec<{ id: number; kind: string; text: string; created: number; uid: number; pics_ok: number; username: string; nick: string; settings: string; stats: string; items: string; reports: number }>(
      `SELECT f.id AS id, f.pics_ok AS pics_ok, f.kind AS kind, f.text AS text, f.created AS created, f.user_id AS uid, u.username AS username, u.nick AS nick, u.settings AS settings, u.stats AS stats, u.items AS items,
              (SELECT COUNT(*) FROM feedback_reports r WHERE r.feedback_id = f.id) AS reports
         FROM feedback f JOIN users u ON u.id = f.user_id
        WHERE f.removed = 0 AND u.deleted = 0 ORDER BY f.created DESC LIMIT 100`).toArray();
    const pics = new Map<number, FeedbackPic[]>();
    if (rows.length) {
      for (const p of this.sql.exec<{ id: string; post: number; w: number; h: number }>('SELECT id, feedback_id AS post, w, h FROM feedback_pics WHERE feedback_id >= ? ORDER BY feedback_id, n', Math.min(...rows.map((r) => r.id)))) {
        pics.set(p.post, [...(pics.get(p.post) ?? []), { id: p.id, w: p.w, h: p.h }]);
      }
    }
    const hide = (r: { id: number; pics_ok: number; reports: number }) => pics.has(r.id) && !r.pics_ok && Number(r.reports) >= PICS_HIDE_AT;
    return {
      ok: true,
      posts: rows.map((r) => ({
        pics: hide(r) && !a.user.owner ? [] : pics.get(r.id) ?? [], ...(hide(r) ? { picsHidden: true } : {}),
        id: r.id, kind: (r.kind === 'bug' || r.kind === 'other' ? r.kind : 'idea') as FeedbackKind, text: r.text, at: r.created,
        username: r.username, nick: r.nick, skin: skinOf(r.uid, r.settings, earnedOf(JSON.parse(r.stats) as Partial<UserStats>, r.settings, r.items), (sid) => this.skinLive(sid)), mine: r.uid === a.user.id,
        // Only the owner sees how often a post was reported (section 41: reports go to the owner).
        ...(a.user.owner ? { reports: Number(r.reports) } : {}),
      })),
    };
  }

  /**
   * Post an idea, a bug or a message, with up to three pictures. Plain text only (the page shows it as text, never as
   * code); 5 posts an hour, 12 pictures a day. Pictures are checked and written anew by jpeg.ts.
   */
  async feedbackPost(token: string, kind: string, text: string, pics: unknown): Promise<R<{ id: number }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (kind !== 'idea' && kind !== 'bug' && kind !== 'other') return { ok: false, status: 400, error: 'Pick idea, bug or message.' };
    const t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (t.length < 3) return { ok: false, status: 400, error: 'Write a few words first.' };
    if (t.length > FEEDBACK_MAX) return { ok: false, status: 400, error: `Keep it under ${FEEDBACK_MAX} letters.` };
    const list = Array.isArray(pics) ? pics : [];
    if (list.length > PICS_PER_POST) return { ok: false, status: 400, error: `Up to ${PICS_PER_POST} pictures in one post.` };
    const clean: { jpg: Uint8Array; w: number; h: number }[] = [];
    for (const p of list) {
      if (typeof p !== 'string' || p.length > PIC_MAX_BYTES * 1.4 || !/^[A-Za-z0-9+/]+=*$/.test(p)) return { ok: false, status: 400, error: 'That is not a picture the board can show.' };
      const r = cleanJpeg(Uint8Array.from(atob(p), (c) => c.charCodeAt(0)));
      if (!r.ok) return { ok: false, status: 400, error: r.error };
      clean.push(r);
    }
    const now = Date.now();
    if (clean.length) {
      const today = Number(this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM feedback_pics WHERE user_id = ? AND created > ?', a.user.id, now - DAY).one().n);
      if (today + clean.length > PICS_PER_DAY) return { ok: false, status: 429, error: `You can post ${PICS_PER_DAY} pictures a day. Send this one tomorrow, or post without a picture.` };
      const all = Number(this.sql.exec<{ n: number | null }>('SELECT SUM(size) AS n FROM feedback_pics').one().n ?? 0);
      if (all + clean.reduce((n, p) => n + p.jpg.length, 0) > PICS_TOTAL) return { ok: false, status: 507, error: 'The board has no room for more pictures right now. You can still post without one.' };
    }
    const w = this.limited(`fb:${a.user.id}`, 5, 3_600_000);
    if (w) return this.tooMany(w);
    let id = 0;
    this.ctx.storage.transactionSync(() => {
      id = Number(this.sql.exec<{ id: number }>('INSERT INTO feedback (user_id, kind, text, created) VALUES (?, ?, ?, ?) RETURNING id', a.user.id, kind, t, now).one().id);
      clean.forEach((p, n) => this.sql.exec('INSERT INTO feedback_pics (id, feedback_id, user_id, n, w, h, size, created, jpg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', randomToken(18), id, a.user.id, n, p.w, p.h, p.jpg.length, now, p.jpg));
    });
    this.log(a.user.id, 'feedback', String(id));
    return { ok: true, id };
  }

  /** A board picture's bytes, or null once it is gone. Its name is long and random; only the board tells it. */
  async feedbackPic(id: string): Promise<ArrayBuffer | null> {
    this.tally();
    return this.sql.exec<{ jpg: ArrayBuffer }>('SELECT jpg FROM feedback_pics WHERE id = ?', id).toArray()[0]?.jpg ?? null;
  }

  /** Owner: the reported pictures of a post are fine; show them to everybody again, for good. */
  async feedbackPicsOk(token: string, id: number): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (!a.user.owner) return { ok: false, status: 403, error: 'Only the owner can do this.' };
    this.sql.exec('UPDATE feedback SET pics_ok = 1 WHERE id = ?', Number(id) || 0);
    this.log(a.user.id, 'feedback-pics-ok', String(id));
    return { ok: true };
  }

  /** Take down your own post (the owner can take down any). */
  async feedbackDelete(token: string, id: number): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const r = this.sql.exec<{ user_id: number }>('SELECT user_id FROM feedback WHERE id = ? AND removed = 0', Number(id) || 0).toArray()[0];
    if (!r) return { ok: false, status: 404, error: 'That post is gone already.' };
    if (r.user_id !== a.user.id && !a.user.owner) return { ok: false, status: 403, error: 'You can only take down your own posts.' };
    this.sql.exec('UPDATE feedback SET removed = 1 WHERE id = ?', Number(id));
    this.sql.exec('DELETE FROM feedback_pics WHERE feedback_id = ?', Number(id)); // the pictures are really gone
    this.log(a.user.id, 'feedback-remove', String(id));
    return { ok: true };
  }

  /** Report a post (section 41: report everywhere); one report per player per post, kept for the owner. */
  async feedbackReport(token: string, id: number): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const r = this.sql.exec<{ user_id: number }>('SELECT user_id FROM feedback WHERE id = ? AND removed = 0', Number(id) || 0).toArray()[0];
    if (!r) return { ok: false, status: 404, error: 'That post is gone already.' };
    const w = this.limited(`report:${a.user.id}`, 30, 3_600_000);
    if (w) return this.tooMany(w);
    this.sql.exec('INSERT OR IGNORE INTO feedback_reports (feedback_id, user_id, at) VALUES (?, ?, ?)', Number(id), a.user.id, Date.now());
    return { ok: true };
  }

  /** Owner: reported skins, most reports first. */
  async ownerSkins(token: string): Promise<R<{ skins: { id: string; reports: number; by: string; last: number }[] }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (!a.user.owner) return { ok: false, status: 403, error: 'Only the owner can see this.' };
    const rows = this.sql.exec<{ id: string; reports: number; last: number; username: string }>(
      `SELECT s.id AS id, COUNT(r.user_id) AS reports, MAX(r.at) AS last, u.username AS username
         FROM skin_reports r JOIN skins s ON s.id = r.skin_id JOIN users u ON u.id = s.user_id
        WHERE s.removed = 0 GROUP BY s.id ORDER BY reports DESC, last DESC LIMIT 100`).toArray();
    return { ok: true, skins: rows.map((r) => ({ id: r.id, reports: r.reports, by: r.username, last: r.last })) };
  }

  /** Owner: remove a skin everywhere (section 22: give the owner a removal tool). Wearers see their parts look. */
  async ownerRemoveSkin(token: string, id: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (!a.user.owner) return { ok: false, status: 403, error: 'Only the owner can do this.' };
    if (!/^[0-9a-f]{16}$/.test(id)) return { ok: false, status: 400, error: 'Unknown skin.' };
    this.sql.exec('UPDATE skins SET removed = 1, png = ? WHERE id = ?', new Uint8Array(0), id);
    this.sql.exec('DELETE FROM skin_reports WHERE skin_id = ?', id);
    this.log(a.user.id, 'skin-removed', id);
    return { ok: true };
  }

  // These two are reached only through the maintenance route, which is off unless RESTORE_KEY is set (docs/DEPLOY.md).

  /** A bookmark for this moment: write it down before a risky change to come back to exactly here. */
  async bookmarkNow(): Promise<R<{ bookmark: string }>> {
    return { ok: true, bookmark: await this.ctx.storage.getCurrentBookmark() };
  }

  /** Put the whole database back to a time in the last 30 days (or a bookmark). The answer's `undo` reverses it. */
  async restoreTo(at: number | null, bookmark: string | null): Promise<R<{ restoredTo: string; undo: string }>> {
    let target: string;
    try {
      target = bookmark ?? (await this.ctx.storage.getBookmarkForTime(at ?? Date.now()));
    } catch (e) {
      return { ok: false, status: 400, error: `There is no backup for that time (the last 30 days only): ${String(e)}` };
    }
    const undo = await this.ctx.storage.onNextSessionRestoreBookmark(target);
    // The restore happens when the object restarts: restart just after this answer is sent.
    setTimeout(() => this.ctx.abort('restore from backup'), 100);
    return { ok: true, restoredTo: target, undo };
  }

  async deleteAccount(token: string, password: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const u = this.userById(a.user.id)!;
    const w = this.limited(`del:${u.id}`, 5, 900_000);
    if (w) return this.tooMany(w);
    if (!sameString(await pbkdf2(String(password ?? ''), u.pw_salt), u.pw_hash)) return { ok: false, status: 401, error: 'Wrong password.' };
    // Keep nothing personal: the username is freed, settings, questions and sessions are removed.
    this.sql.exec("UPDATE users SET deleted = 1, username = ?, nick = 'Deleted player', pw_hash = '', settings = '{}', q1 = NULL, a1 = NULL, q2 = NULL, a2 = NULL WHERE id = ?", `deleted_${u.id}_${randomToken(6)}`, u.id);
    this.sql.exec('DELETE FROM sessions WHERE user_id = ?', u.id);
    this.sql.exec('DELETE FROM recovery WHERE user_id = ?', u.id);
    this.sql.exec('DELETE FROM user_matches WHERE user_id = ?', u.id);
    // Their Ideas board posts and pictures, the reports on them, and the reports they made.
    this.sql.exec('DELETE FROM feedback_reports WHERE user_id = ? OR feedback_id IN (SELECT id FROM feedback WHERE user_id = ?)', u.id, u.id);
    this.sql.exec('DELETE FROM feedback_pics WHERE user_id = ?', u.id);
    this.sql.exec('DELETE FROM feedback WHERE user_id = ?', u.id);
    this.sql.exec("UPDATE users SET owner = 0, friend_code = '', items = '' WHERE id = ?", u.id);
    this.social.forget(u.id);
    this.progress.forget(u.id);
    this.log(u.id, 'delete', '');
    return { ok: true };
  }

  // ---------------------------------------------------------------- recovery

  async newCodes(token: string, password: string): Promise<R<{ recoveryCodes: string[] }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const u = this.userById(a.user.id)!;
    const w = this.limited(`codes:${u.id}`, 5, 900_000);
    if (w) return this.tooMany(w);
    if (!sameString(await pbkdf2(String(password ?? ''), u.pw_salt), u.pw_hash)) return { ok: false, status: 401, error: 'Wrong password.' };
    this.log(u.id, 'recovery-codes', 'new set');
    return { ok: true, recoveryCodes: await this.newRecoveryCodes(u.id) };
  }

  async codesLeft(token: string): Promise<R<{ left: number }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM recovery WHERE user_id = ? AND used = 0', a.user.id).one().n;
    return { ok: true, left: n };
  }

  async setQuestions(token: string, password: string, qs: { q: number; a: string }[]): Promise<R<{ user: PublicUser }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const u = this.userById(a.user.id)!;
    const w = this.limited(`setq:${u.id}`, 5, 900_000);
    if (w) return this.tooMany(w);
    if (!sameString(await pbkdf2(String(password ?? ''), u.pw_salt), u.pw_hash)) return { ok: false, status: 401, error: 'Wrong password.' };
    if (!Array.isArray(qs) || qs.length !== 2) return { ok: false, status: 400, error: 'Pick two questions.' };
    const [x, y] = qs as [{ q: number; a: string }, { q: number; a: string }];
    if (x.q === y.q || !SECURITY_QUESTIONS[x.q] || !SECURITY_QUESTIONS[y.q]) return { ok: false, status: 400, error: 'Pick two different questions.' };
    const ax = normalizeAnswer(String(x.a ?? '')), ay = normalizeAnswer(String(y.a ?? ''));
    if (ax.length < MIN_ANSWER || ay.length < MIN_ANSWER) return { ok: false, status: 400, error: `Each answer needs at least ${MIN_ANSWER} letters or numbers.` };
    if (ax === ay) return { ok: false, status: 400, error: 'Use two different answers.' };
    const salt = randomToken(16);
    this.sql.exec('UPDATE users SET q1 = ?, a1 = ?, q2 = ?, a2 = ?, q_salt = ? WHERE id = ?', String(x.q), await pbkdf2(ax, salt + ':1'), String(y.q), await pbkdf2(ay, salt + ':2'), salt, u.id);
    this.log(u.id, 'security-questions', 'set');
    return { ok: true, user: this.pub(this.userById(u.id)!) };
  }

  async recoverWithCode(username: string, code: string, newPw: string, device: string, ip: string): Promise<R<{ token: string; user: PublicUser; codesLeft: number }>> {
    this.tally();
    username = String(username ?? '').trim();
    const w1 = this.limited(`rec-ip:${ip}`, 30 * this.ipScale(), 3_600_000);
    if (w1) return this.tooMany(w1);
    const w2 = this.limited(`rec:${username.toLowerCase()}`, 6, 3_600_000);
    if (w2) return this.tooMany(w2);
    const u = this.userByName(username);
    const h = await sha256(normalizeCode(String(code ?? '')));
    const row = u ? this.sql.exec<{ rowid: number }>('SELECT rowid FROM recovery WHERE user_id = ? AND code_hash = ? AND used = 0', u.id, h).toArray()[0] : undefined;
    if (!u || !row) return { ok: false, status: 401, error: 'That code does not match this username, or it was already used.' };
    const bad = checkPassword(String(newPw ?? ''), u.username);
    if (bad) return { ok: false, status: 400, error: bad };
    this.sql.exec('UPDATE recovery SET used = 1 WHERE rowid = ?', row.rowid);
    const salt = randomToken(16);
    this.sql.exec('UPDATE users SET pw_hash = ?, pw_salt = ?, temp_until = 0 WHERE id = ?', await pbkdf2(newPw, salt), salt, u.id);
    this.sql.exec('DELETE FROM sessions WHERE user_id = ?', u.id);
    this.clearLimit(`rec:${username.toLowerCase()}`);
    this.log(u.id, 'recover', 'recovery code');
    const left = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM recovery WHERE user_id = ? AND used = 0', u.id).one().n;
    return { ok: true, token: await this.newSession(u.id, device), user: this.pub(this.userById(u.id)!), codesLeft: left };
  }

  async questionsFor(username: string, ip: string): Promise<R<{ questions: [number, number] }>> {
    this.tally();
    const w = this.limited(`q-ip:${ip}`, 60 * this.ipScale(), 3_600_000);
    if (w) return this.tooMany(w);
    const u = this.userByName(String(username ?? '').trim());
    if (!u || !u.q1 || !u.q2) return { ok: false, status: 404, error: 'This account has no security questions. Use a recovery code instead.' };
    return { ok: true, questions: [Number(u.q1), Number(u.q2)] };
  }

  async recoverWithQuestions(username: string, answers: string[], newPw: string, device: string, ip: string): Promise<R<{ token: string; user: PublicUser }>> {
    this.tally();
    username = String(username ?? '').trim();
    const w1 = this.limited(`recq-ip:${ip}`, 30 * this.ipScale(), 3_600_000);
    if (w1) return this.tooMany(w1);
    const w2 = this.limited(`recq:${username.toLowerCase()}`, 5, 3_600_000);
    if (w2) return this.tooMany(w2);
    const u = this.userByName(username);
    if (!u || !u.q_salt || !u.a1 || !u.a2) return { ok: false, status: 401, error: 'Those answers do not match.' };
    const [a1, a2] = Array.isArray(answers) ? answers : [];
    const ok1 = sameString(await pbkdf2(normalizeAnswer(String(a1 ?? '')), u.q_salt + ':1'), u.a1);
    const ok2 = sameString(await pbkdf2(normalizeAnswer(String(a2 ?? '')), u.q_salt + ':2'), u.a2);
    if (!ok1 || !ok2) return { ok: false, status: 401, error: 'Those answers do not match.' };
    const bad = checkPassword(String(newPw ?? ''), u.username);
    if (bad) return { ok: false, status: 400, error: bad };
    const salt = randomToken(16);
    this.sql.exec('UPDATE users SET pw_hash = ?, pw_salt = ?, temp_until = 0 WHERE id = ?', await pbkdf2(newPw, salt), salt, u.id);
    this.sql.exec('DELETE FROM sessions WHERE user_id = ?', u.id);
    this.clearLimit(`recq:${username.toLowerCase()}`);
    this.log(u.id, 'recover', 'security questions');
    return { ok: true, token: await this.newSession(u.id, device), user: this.pub(this.userById(u.id)!) };
  }

  // ---------------------------------------------------------------- sockets and matches

  /** Short single-use ticket for opening a WebSocket, so the login token never goes in a URL. */
  async ticket(token: string): Promise<R<{ ticket: string }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const t = randomToken(18);
    this.sql.exec('DELETE FROM tickets WHERE expires < ?', Date.now());
    this.sql.exec('INSERT INTO tickets (ticket, user_id, expires) VALUES (?, ?, ?)', t, a.user.id, Date.now() + TICKET_MS);
    return { ok: true, ticket: t };
  }

  /** Coins, quests, tiers, rankings, the shop (server/src/progress.ts). */
  async progressDo(token: string, action: string, b: Record<string, unknown>): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    return this.progress.run(a.user, action, b);
  }
  /** Friends, blocks, reports (server/src/social.ts). */
  async socialDo(token: string, action: string, b: Record<string, unknown>): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    return this.social.run(a.user, action, b);
  }
  /** The owner's tools (server/src/owner.ts): checked here and again there, for every action. */
  async ownerDo(token: string, action: string, b: Record<string, unknown>, ip: string): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    if (action === 'claim') return this.boss.claim(a.user, String(b['code'] ?? ''), ip);
    if (!a.user.owner) return { ok: false, status: 403, error: 'Only the owner can do this.' };
    return this.boss.run(a.user, action, b);
  }
  /** Called by a Match: the owner used a tool in it. */
  async modUsed(uid: number, detail: string): Promise<void> {
    if (this.userById(uid)?.owner) this.boss.mod(uid, detail);
  }
  /** Called by the Lobby for someone it has not seen yet. */
  async relationsOf(username: string): Promise<{ uid: number; person: Person; rel: Relations } | null> {
    this.tally();
    const u = this.userByName(username);
    return u ? { uid: u.id, person: this.person(u), rel: this.social.relations(u) } : null;
  }
  async boardNow(): Promise<Board> {
    return this.boss.board();
  }

  /** `region`: the continent Cloudflare sees the connection come from, two letters; shown beside names in the rankings. */
  async redeem(ticket: string, region = ''): Promise<R<{ user: PublicUser; rel: Relations }>> {
    this.tally();
    const r = this.sql.exec<{ user_id: number; expires: number }>('SELECT user_id, expires FROM tickets WHERE ticket = ?', String(ticket ?? '')).toArray()[0];
    if (!r || r.expires < Date.now()) return { ok: false, status: 401, error: 'Please log in again.' };
    this.sql.exec('DELETE FROM tickets WHERE ticket = ?', ticket);
    const u = this.userById(r.user_id);
    if (!u) return { ok: false, status: 401, error: 'Please log in again.' };
    const no = this.barred(u);
    if (no) return no;
    if (/^[A-Z]{2}$/.test(region) && region !== u.region) this.sql.exec('UPDATE users SET region = ? WHERE id = ?', region, u.id);
    return { ok: true, user: this.pub(u), rel: this.social.relations(u) };
  }

  /** Called by a Match when it ends (and by the browser for its own bot duels via botResult). */
  async recordMatch(m: MatchRecord): Promise<Record<number, string>> {
    this.tally();
    if (this.sql.exec('SELECT 1 FROM matches WHERE id = ?', m.id).toArray().length) return {};
    const now = Date.now();
    this.sql.exec('INSERT INTO matches (id, ended, kit, map, data) VALUES (?, ?, ?, ?, ?)', m.id, now, m.kit, m.map, JSON.stringify(m));
    const anyBot = m.players.some((p) => p.bot);
    // Changed rules or the owner's tools: the duel is in the history, but counts for nobody's record (sections 30, 42).
    const counts = !m.modded && (!m.rules || countsFor(m.rules, m.mode));
    const moves = counts ? this.progress.rank(m) : new Map<number, RankMove>();
    if (m.sides && m.mode && m.mode !== 'duel') this.recordCrowd(m, now, counts, moves);
    else this.recordDuel(m, now, counts, moves);
    const people = m.players.filter((p) => !p.bot && p.uid > 0).map((p) => p.uid);
    // New tiers show in everybody's lists, and the game of each player fetches what the match gave.
    if (moves.size) this.social.push(...moves.keys());
    if (!anyBot || m.sides) for (const uid of people) this.ctx.waitUntil(this.env.LOBBY.getByName('main').tell(uid, { t: 'gains', match: m.id }).catch(() => undefined));
    return Object.fromEntries(people.map((uid) => [uid, this.progress.tiers(uid) ?? '']));
  }

  /** What quests and rewards read from a match, for the player in this seat. */
  private factsOf(m: MatchRecord, i: number, now: number): Facts {
    const s = m.stats[i]!, sides = m.sides ?? m.players.map((_, k) => k), side = sides[i]!, me = m.players[i]!, duel = !m.mode || m.mode === 'duel', bot = duel ? m.players[1 - i]! : null;
    const others = m.players.filter((p, k) => k !== i && !p.bot && p.uid > 0).map((p) => p.uid);
    const friend = others.length > 0 && this.sql.exec(`SELECT 1 FROM friends WHERE user_id = ? AND other_id IN (${others.map(() => '?').join(', ')})`, me.uid, ...others).toArray().length > 0;
    return {
      at: now, mode: m.mode ?? 'duel', kit: m.kit, map: m.map, won: m.winner === side && !me.left, left: duel ? m.forfeit && m.winner !== side : !!me.left, people: m.players.every((p) => !p.bot),
      bot: bot?.bot ? m.botLevel ?? levelByName(bot.name) : null, ranked: !!m.ranked && !m.modded, lost: Math.max(0, ...m.score.filter((_, k) => k !== side)), durationS: m.durationS, friend,
      ...(m.special?.kind === 'daily' || (m.rules && !m.modded && sameRules(m.rules, eventRules(eventAt(now)))) ? { event: true } : {}), ...(m.special?.kind === 'boss' ? { boss: true } : {}), ...(m.special?.rung ? { rung: m.special.rung } : {}),
      s,
    };
  }
  private rankOf(r: RankMove | undefined): { rank?: HistoryRow['rank'] } {
    return r ? { rank: { l: r.ladder, by: r.by, t: r.after.tier, f: Math.round(r.after.f * 100) / 100 } } : {};
  }

  private recordDuel(m: MatchRecord, now: number, counts: boolean, moves: Map<number, RankMove>): void {
    const anyBot = m.players.some((p) => p.bot);
    if (counts && !anyBot && (m.winner === 0 || m.winner === 1)) this.social.addRival(m.players[m.winner]!.uid, m.players[1 - m.winner]!.uid, m.kit);
    m.players.forEach((p, i) => {
      if (p.bot || p.uid <= 0) return;
      const u = this.userById(p.uid);
      if (!u) return;
      const o = m.players[1 - i]!;
      const s = m.stats[i]!;
      const won = m.winner === i;
      // An old record is filled in from the duels saved so far, before this one is added to them.
      const st = this.record(u);
      const row: HistoryRow = {
        id: m.id, ended: now, kit: m.kit, map: m.map, opponent: o.name, bot: o.bot, won,
        score: i === 0 ? [m.score[0]!, m.score[1]!] : [m.score[1]!, m.score[0]!], forfeit: m.forfeit,
        dealt: Math.round(s.damageDealt * 10) / 10, taken: Math.round(s.damageTaken * 10) / 10,
        accuracy: s.swings ? Math.round((s.hits / s.swings) * 100) : 0, longestCombo: s.longestCombo, durationS: m.durationS, crits: s.crits, blocked: s.blocked ?? 0,
        ...(counts ? {} : { counts: false }), ...this.rankOf(moves.get(u.id)), ...(m.special ? { event: m.special.name } : {}),
      };
      this.sql.exec('INSERT INTO user_matches (user_id, match_id, ended, row) VALUES (?, ?, ?, ?)', u.id, m.id, now, JSON.stringify(row));
      const f = this.factsOf(m, i, now), more = { counts, foe: o.bot ? '' : String(o.uid), rank: moves.get(u.id) };
      if (!counts) return void this.progress.match(u, st, f, m.id, more);
      if (anyBot) {
        st.botPlayed++;
        if (won) st.botWins++;
      } else {
        st.played++;
        if (won) {
          st.wins++;
          st.streak = Math.max(1, st.streak + 1);
        } else {
          st.losses++;
          st.streak = 0;
        }
        st.bestStreak = Math.max(st.bestStreak, st.streak);
      }
      this.tallyHits(st, s);
      addDuel(st, { kit: m.kit, map: m.map, won, bot: o.bot ? m.botLevel ?? levelByName(o.name) : null, forfeit: m.forfeit, lost: m.score[1 - i] ?? 0 }, s);
      this.progress.match(u, st, f, m.id, more);
    });
  }

  /** A team fight or last one standing: in everybody's history, counted per mode; the hits count toward the goals. */
  private recordCrowd(m: MatchRecord, now: number, counts: boolean, moves: Map<number, RankMove>): void {
    const mode = m.mode!, sides = m.sides!, anyBot = m.players.some((p) => p.bot);
    m.players.forEach((p, i) => {
      const u = p.bot || p.uid <= 0 ? null : this.userById(p.uid);
      if (!u) return;
      const s = m.stats[i]!, side = sides[i]!, won = m.winner === side && !p.left, against = m.players.filter((_, j) => sides[j] !== side);
      const row: HistoryRow = {
        id: m.id, ended: now, kit: m.kit, map: m.map, mode, n: m.players.length, kills: s.kills ?? 0,
        ...(MODES[mode].goal === 'flag' ? { caps: s.caps ?? 0 } : {}), ...(MODES[mode].goal === 'bed' ? { beds: s.beds ?? 0, place: m.places?.[side] ?? (won ? 1 : 2), teams: Math.max(...sides) + 1 } : {}),
        opponent: MODES[mode].perSide > 1 ? against.map((o) => o.name).join(', ').slice(0, 80) : `${against.length} others`, bot: anyBot, won,
        score: [m.score[side] ?? 0, Math.max(0, ...m.score.filter((_, k) => k !== side))], forfeit: !!p.left,
        dealt: Math.round(s.damageDealt * 10) / 10, taken: Math.round(s.damageTaken * 10) / 10,
        accuracy: s.swings ? Math.round((s.hits / s.swings) * 100) : 0, longestCombo: s.longestCombo, durationS: m.durationS, crits: s.crits, blocked: s.blocked ?? 0,
        ...(p.left ? { left: true } : {}), ...(counts ? {} : { counts: false }), ...this.rankOf(moves.get(u.id)),
      };
      this.sql.exec('INSERT INTO user_matches (user_id, match_id, ended, row) VALUES (?, ?, ?, ?)', u.id, m.id, now, JSON.stringify(row));
      const st = this.record(u), [played, wins] = st.modes?.[mode] ?? [0, 0], f = this.factsOf(m, i, now), more = { counts, foe: '', rank: moves.get(u.id) };
      if (!counts) return void this.progress.match(u, st, f, m.id, more);
      st.modes = { ...st.modes, [mode]: [played + 1, wins + (won ? 1 : 0)] };
      this.tallyHits(st, s);
      addDuel(st, { kit: m.kit, map: m.map, won, bot: anyBot ? 1 : null, forfeit: false, lost: 0, crowd: true }, s);
      this.progress.match(u, st, f, m.id, more);
    });
  }
  private tallyHits(st: UserStats, s: DuelCounts): void {
    st.damageDealt = Math.round((st.damageDealt + s.damageDealt) * 10) / 10;
    st.damageTaken = Math.round((st.damageTaken + s.damageTaken) * 10) / 10;
    st.hits += s.hits;
    st.swings += s.swings;
    st.crits += s.crits;
    st.longestCombo = Math.max(st.longestCombo, s.longestCombo);
  }

  /** A duel against an in-browser bot, reported by the browser. Bot results never change anything ranked. */
  async botResult(token: string, r: { id: string; level: number; botName: string; kit?: string; map?: string; won: boolean; score: number[]; stats: MatchRecord['stats'][number]; durationS: number; mode?: string; names?: string[]; winner?: number; teams?: number; places?: number[]; special?: { kind?: string; id?: string; rung?: number } }): Promise<R<object>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const w = this.limited(`bot:${a.user.id}`, 40, 3_600_000);
    if (w) return this.tooMany(w);
    const s = r?.stats;
    if (!s || typeof r.id !== 'string' || r.id.length > 40) return { ok: false, status: 400, error: 'Bad result.' };
    const clamp = (v: unknown, hi: number) => Math.max(0, Math.min(hi, Number(v) || 0));
    // A match with a goal goes on for up to a quarter of an hour.
    const most = isMode(r.mode) && MODES[r.mode].goal ? 6000 : 500;
    const stats = {
      swings: clamp(s.swings, 5000), hits: clamp(s.hits, 5000), damageDealt: clamp(s.damageDealt, most), damageTaken: clamp(s.damageTaken, most), crits: clamp(s.crits, 5000), longestCombo: clamp(s.longestCombo, 500),
      sprintHits: clamp(s.sprintHits, 500), blocked: clamp(s.blocked, 500), broken: clamp(s.broken, 100), smashes: clamp(s.smashes, 100), arrows: clamp(s.arrows, 200), blasts: clamp(s.blasts, 100),
    };
    const mode = isMode(r.mode) ? r.mode : 'duel';
    if (mode !== 'duel') {
      // A team fight or last one standing with bots only: you are always the first in the list.
      const names = (Array.isArray(r.names) ? r.names : []).slice(0, MODES[mode].max - 1).map((n) => String(n).slice(0, 24)), goal = !!MODES[mode].goal, sides = sidesOf(mode, names.length + 1, goal ? Math.round(Math.max(2, clamp(r.teams, 4))) : undefined);
      if (names.length + 1 < (goal ? 2 : MODES[mode].min)) return { ok: false, status: 400, error: 'Bad result.' };
      const none = { swings: 0, hits: 0, damageDealt: 0, damageTaken: 0, crits: 0, longestCombo: 0 };
      await this.recordMatch({
        id: `bot-${a.user.id}-${r.id}`, kit: anyKit(r.kit) ? r.kit : 'sword', map: typeof r.map === 'string' && r.map in MAPS ? r.map : HOME_MAP, mode, sides,
        ...(goal ? { places: Array.from({ length: Math.max(...sides) + 1 }, (_, i) => Math.round(clamp(r.places?.[i], 4)) || 1) } : {}),
        players: [{ uid: a.user.id, name: a.user.nick, bot: false }, ...names.map((name) => ({ uid: 0, name, bot: true }))],
        winner: r.won ? 0 : Math.round(clamp(r.winner, Math.max(...sides))) || 1, score: Array.from({ length: Math.max(...sides) + 1 }, (_, i) => Math.round(clamp(r.score?.[i], 5))), forfeit: false, durationS: clamp(r.durationS, 3600),
        stats: [{ ...stats, kills: clamp(s.kills, 200), deaths: clamp(s.deaths, 200), assists: clamp(s.assists, 200), caps: clamp(s.caps, 5), returns: clamp(s.returns, 100), beds: clamp(s.beds, 3), finals: clamp(s.finals, 12) }, ...names.map(() => none)],
      });
      return { ok: true, ...this.gained(a.user.id, `bot-${a.user.id}-${r.id}`) };
    }
    // Today's event (or the one that was on when it began), the boss of the week, or a rung of the bot ladder.
    const now = Date.now(), sp = r.special, rung = Math.round(clamp(sp?.rung, LADDER.length)), foe = LADDER[rung - 1];
    let special: MatchRecord['special'], rules: DuelRules | undefined;
    if (sp?.kind === 'daily') {
      const e = [eventAt(now), eventAt(now - 1_800_000)].find((x) => x.id === sp.id);
      if (!e) return { ok: false, status: 409, error: 'That event is over.' };
      special = { kind: 'daily', name: e.name };
      rules = eventRules(e);
    } else if (sp?.kind === 'boss') {
      const b = [bossAt(now), bossAt(now - 1_800_000)].find((x) => x.id === sp.id) && bossById(sp.id);
      if (!b) return { ok: false, status: 409, error: 'That boss has left.' };
      special = { kind: 'boss', name: b.name };
      rules = cleanRules({ firstTo: 1, own: b.own });
    } else if (sp?.kind === 'ladder') {
      if (!foe || r.botName !== foe.name || r.kit !== foe.kit) return { ok: false, status: 400, error: 'Bad result.' };
      special = { kind: 'ladder', name: `Bot ladder, rung ${rung}`, rung };
    }
    const sc: [number, number] = [clamp(r.score?.[0], 5), clamp(r.score?.[1], 5)];
    await this.recordMatch({
      ...(special ? { special } : {}), ...(rules ? { rules } : {}),
      id: `bot-${a.user.id}-${r.id}`, kit: isKit(r.kit) || r.kit === 'custom' ? r.kit : 'sword', map: typeof r.map === 'string' && r.map in MAPS ? r.map : HOME_MAP,
      players: [{ uid: a.user.id, name: a.user.nick, bot: false }, { uid: 0, name: String(r.botName).slice(0, 24), bot: true }],
      winner: r.won ? 0 : 1, score: sc, forfeit: false, durationS: clamp(r.durationS, 3600), botLevel: Math.round(clamp(r.level, 3)),
      stats: [stats, { swings: 0, hits: 0, damageDealt: stats.damageTaken, damageTaken: stats.damageDealt, crits: 0, longestCombo: 0 }],
    });
    return { ok: true, ...this.gained(a.user.id, `bot-${a.user.id}-${r.id}`) };
  }

  /** What this match gave them, with their record and coins after it. */
  private gained(uid: number, match: string): { gains?: Gains } {
    const r = this.sql.exec<{ data: string }>('SELECT data FROM gains WHERE user_id = ? AND match_id = ?', uid, match).toArray()[0];
    return r ? { gains: JSON.parse(r.data) as Gains } : {};
  }

  async history(token: string): Promise<R<{ rows: HistoryRow[] }>> {
    this.tally();
    const a = await this.auth(token);
    if (!a.ok) return a;
    const rows = this.sql.exec<{ row: string }>('SELECT row FROM user_matches WHERE user_id = ? ORDER BY ended DESC LIMIT 50', a.user.id).toArray();
    return { ok: true, rows: rows.map((r) => JSON.parse(r.row) as HistoryRow) };
  }

  /** Delete logs and spent records older than 30 days (section 43). Called by the daily alarm. */
  async cleanup(): Promise<void> {
    const cut = Date.now() - 30 * DAY;
    this.progress.tidy(Date.now());
    this.sql.exec('DELETE FROM log WHERE at < ?', cut);
    this.sql.exec('DELETE FROM tickets WHERE expires < ?', Date.now());
    this.sql.exec('DELETE FROM attempts WHERE window_start < ?', Date.now() - DAY);
    this.sql.exec('DELETE FROM sessions WHERE last_seen < ?', Date.now() - SESSION_IDLE_MS);
    this.sql.exec('DELETE FROM reports WHERE done > 0 AND done < ?', cut);
    this.sql.exec('DELETE FROM announcements WHERE until < ?', cut);
    this.sql.exec('DELETE FROM events WHERE ends < ?', cut);
  }

  override async alarm(): Promise<void> {
    await this.cleanup();
    await this.ctx.storage.setAlarm(Date.now() + DAY);
  }

  async ensureAlarm(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + DAY);
  }
}
