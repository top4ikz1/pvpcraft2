/**
 * The owner's tools (spec sections 40 to 42): players, bans, mutes, one-time passwords, items, reports, announcements,
 * events, numbers and the action log. Only ever reached through Accounts.owner(), which checks on the server that the
 * account has owner rights; every action here is written to the log.
 */
import type { R, UserRow } from './accounts.ts';
import type { Host, Social } from './social.ts';
import { earnedOf } from './accounts.ts';
import { pbkdf2, randomToken, sameString, sha256 } from './crypto.ts';
import type { PublicUser } from './accounts.ts';
import type { Progression } from './progress.ts';
import { TIER_NAMES, isLadder } from '../../shared/src/progress/ranks.ts';
import { cosItem, type Cat } from '../../shared/src/cosmetics/catalog.ts';
import { KIT_ORDER } from '../../shared/src/config/game.ts';
import { BAN_HOURS, EVENT_ICONS, cleanChat, type Announcement, type Board, type GameEvent } from '../../shared/src/social/social.ts';

type Body = Record<string, unknown>;
/** An answer with whatever fields the screen asked for. */
type Out = R<Record<string, unknown>>;
const bad = (error: string, status = 400): { ok: false; status: number; error: string } => ({ ok: false, status, error });
const HOUR = 3_600_000;
/** "For good" as a time. */
export const FOREVER = 8_640_000_000_000;
/** A one-time password works for a day. */
export const TEMP_MS = 24 * HOUR;

/** `give` and `take`: by the owner. `got`: bought with coins, or a step of a season. */
export interface OwnedItems { give: string[]; take: string[]; got: string[] }
export function ownedItems(json: string): OwnedItems {
  try {
    const o = JSON.parse(json) as Partial<OwnedItems>;
    return { give: Array.isArray(o.give) ? o.give : [], take: Array.isArray(o.take) ? o.take : [], got: Array.isArray(o.got) ? o.got : [] };
  } catch {
    return { give: [], take: [], got: [] };
  }
}

/** "until 24 Dec 2026, 14:00 UTC" or "for good". */
export function untilText(t: number): string {
  if (t >= FOREVER) return 'for good';
  const d = new Date(t).toUTCString(); // "Thu, 24 Dec 2026 14:00:00 GMT"
  return `until ${d.slice(5, 16)}, ${d.slice(17, 22)} UTC`;
}

export class Owner {
  constructor(private h: Host, private social: Social, private progress: Progression) {}
  private get sql(): SqlStorage {
    return this.h.sql;
  }
  private lobby() {
    return this.h.env.LOBBY.getByName('main');
  }

  /**
   * The owner code (section 42): a Cloudflare secret the owner sets themselves. It is compared here, never stored or
   * logged in clear, and only a few tries are allowed. The first account to enter it gets owner rights; the same code
   * can never be used by a second account. Setting a new secret lets the owner move their rights to another account.
   */
  async claim(me: PublicUser, code: string, ip: string): Promise<R<{ owner: true }>> {
    const w = this.h.limited(`owner:${me.id}`, 5, HOUR) || this.h.limited(`owner-ip:${ip}`, 10, HOUR) || this.h.limited('owner-all', 40, HOUR);
    if (w) return this.h.tooMany(w);
    const secret = this.h.env.OWNER_CODE ?? '';
    const [given, want] = await Promise.all([sha256(`owner:${code.trim()}`), sha256(`owner:${secret}`)]);
    if (secret.length < 8 || !sameString(given, want)) {
      this.h.log(me.id, 'owner-code-wrong', '');
      return bad('That is not the owner code.', 403);
    }
    const used = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'owner_code'").toArray()[0]?.v ?? '';
    if (used) {
      const [hash, id] = used.split(' ');
      if (hash === want && Number(id) !== me.id) {
        this.h.log(me.id, 'owner-code-used', '');
        return bad('That code was used already. Set a new one to move the owner rights.', 403);
      }
    }
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('owner_code', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", `${want} ${me.id}`);
    const before = this.sql.exec<{ id: number }>('SELECT id FROM users WHERE owner = 1').toArray().map((r) => r.id);
    this.sql.exec('UPDATE users SET owner = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE owner = 1 OR id = ?', me.id, me.id);
    this.log(me, 'claim', 'owner rights');
    this.social.push(me.id, ...before);
    return { ok: true, owner: true };
  }

  private log(me: PublicUser, what: string, detail: string): void {
    this.h.log(me.id, `owner-${what}`, detail.slice(0, 400));
  }

  async run(me: PublicUser, action: string, b: Body): Promise<Out> {
    if (!me.owner) return bad('Only the owner can do this.', 403);
    const s = (k: string) => String(b[k] ?? '').trim();
    const needs = ['player', 'ban', 'unban', 'kick', 'mute', 'unmute', 'password', 'give', 'take', 'coins', 'tier'];
    let u: UserRow | undefined;
    if (needs.includes(action)) {
      u = this.h.userByName(s('username'));
      if (!u) return bad('There is no player with that name.', 404);
      if (u.id === me.id && ['ban', 'kick', 'mute', 'password'].includes(action)) return bad('That is you.');
    }
    switch (action) {
      case 'players': return { ok: true, players: this.players(s('q'), s('show'), Array.isArray(b['names']) ? b['names'].map(String).slice(0, 60) : null) };
      case 'player': return { ok: true, player: this.player(u!) };
      case 'ban': case 'mute': {
        const hours = Number(b['hours']);
        if (!(BAN_HOURS as readonly number[]).includes(hours)) return bad('Pick how long.');
        const until = hours === 0 ? FOREVER : Date.now() + hours * HOUR, reason = cleanChat(b['reason']);
        if (action === 'ban') {
          if (!reason) return bad('Write why. The player reads it.');
          this.sql.exec('UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?', until, reason, u!.id);
          this.h.later(this.lobby().kick(u!.id, `You are banned ${untilText(until)}. Reason: ${reason}`, true));
        } else {
          this.sql.exec('UPDATE users SET hush_until = ? WHERE id = ?', until, u!.id);
          this.social.push(u!.id);
        }
        this.log(me, action, `${u!.username} ${untilText(until)}${reason ? `: ${reason}` : ''}`);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      }
      case 'unban':
        this.sql.exec("UPDATE users SET banned_until = 0, ban_reason = '' WHERE id = ?", u!.id);
        this.log(me, action, u!.username);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      case 'unmute':
        this.sql.exec('UPDATE users SET hush_until = 0 WHERE id = ?', u!.id);
        this.social.push(u!.id);
        this.log(me, action, u!.username);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      case 'kick': {
        const reason = cleanChat(b['reason']);
        const there = await this.lobby().kick(u!.id, `The owner disconnected you.${reason ? ` Reason: ${reason}` : ''}`, false);
        this.log(me, action, `${u!.username}${reason ? `: ${reason}` : ''}`);
        return there ? { ok: true } : bad(`${u!.nick} is not online.`, 409);
      }
      case 'password': {
        // One-time password (section 40): works for a day, ends every login, and must be changed right after logging in.
        const pw = `${randomToken(6).replace(/[^A-Za-z0-9]/g, 'x').slice(0, 6)}-${randomToken(6).replace(/[^A-Za-z0-9]/g, 'y').slice(0, 6)}`, salt = randomToken(16);
        this.sql.exec('UPDATE users SET pw_hash = ?, pw_salt = ?, temp_until = ? WHERE id = ?', await pbkdf2(pw, salt), salt, Date.now() + TEMP_MS, u!.id);
        this.sql.exec('DELETE FROM sessions WHERE user_id = ?', u!.id);
        this.h.later(this.lobby().kick(u!.id, 'The owner gave you a one-time password. Log in with it.', false));
        this.log(me, action, `${u!.username} got a one-time password`);
        return { ok: true, password: pw };
      }
      case 'give': case 'take': {
        const key = s('item'), [cat, id] = key.split(':');
        const item = cosItem(cat as Cat, id ?? '');
        if (!item?.unlock) return bad('Pick an item players have to earn.');
        const o = ownedItems(u!.items);
        const from = action === 'give' ? 'take' : 'give', to = action === 'give' ? 'give' : 'take';
        o[from] = o[from].filter((k) => k !== key);
        const earned = earnedOf(JSON.parse(u!.stats) as object, u!.settings, JSON.stringify({ got: o.got }));
        // Giving back an item they had earned, or taking back one that was only given, needs no entry of its own.
        if (action === 'give' ? !earned.has(key) : earned.has(key)) o[to] = [...new Set([...o[to], key])].slice(0, 500);
        this.sql.exec('UPDATE users SET items = ? WHERE id = ?', JSON.stringify(o), u!.id);
        this.social.push(u!.id);
        this.h.later(this.lobby().tell(u!.id, { t: action === 'give' ? 'gift' : 'taken', item: key, name: item.name, cat }));
        this.log(me, action, `${key} ${action === 'give' ? 'to' : 'from'} ${u!.username}`);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      }
      case 'coins': {
        const n = Math.round(Number(b['n']) || 0);
        if (!n || Math.abs(n) > 1_000_000) return bad('Write how many coins, up to a million. With a minus they are taken away.');
        const now = this.progress.coins(u!.id, n);
        this.h.later(this.lobby().tell(u!.id, { t: 'coins', n, coins: now }));
        this.log(me, action, `${n > 0 ? '+' : ''}${n} coins for ${u!.username} (now ${now})`);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      }
      case 'tier': {
        const ladder = s('ladder'), tier = Math.round(Number(b['tier'] ?? -1));
        if (!isLadder(ladder) || !(tier >= -1 && tier < TIER_NAMES.length)) return bad('Pick a kit and a tier.');
        this.progress.setTier(u!.id, ladder, tier);
        this.social.push(u!.id);
        this.h.later(this.lobby().tell(u!.id, { t: 'coins', n: 0 }));
        this.log(me, action, `${u!.username}: ${ladder} ${tier < 0 ? 'back to placement' : TIER_NAMES[tier]}`);
        return { ok: true, player: this.player(this.h.userById(u!.id)!) };
      }
      case 'reports': return { ok: true, reports: this.reports(b['done'] === true), skins: this.skins() };
      case 'report-done': {
        const r = this.sql.exec<{ id: number }>('SELECT id FROM reports WHERE id = ?', Number(b['id']) || 0).toArray()[0];
        if (!r) return bad('That report is gone.', 404);
        this.sql.exec('UPDATE reports SET done = ?, result = ? WHERE id = ?', Date.now(), cleanChat(b['result']), r.id);
        this.log(me, action, `report ${r.id}${s('result') ? `: ${cleanChat(b['result'])}` : ''}`);
        return { ok: true };
      }
      case 'message-remove': {
        const gone = await this.lobby().chatRemove(Number(b['id']) || 0);
        if (!gone) return bad('That message is gone already.', 404);
        this.log(me, action, `${gone.name} in ${gone.ch}: ${gone.text}`);
        return { ok: true };
      }
      case 'announce': {
        const text = cleanChat(b['text']), hours = Math.max(1, Math.min(720, Number(b['hours']) || 24));
        if (text.length < 3) return bad('Write the announcement first.');
        this.sql.exec('INSERT INTO announcements (text, at, until) VALUES (?, ?, ?)', text, Date.now(), Date.now() + hours * HOUR);
        this.log(me, action, text);
        return this.sendBoard();
      }
      case 'announce-remove':
        this.sql.exec('DELETE FROM announcements WHERE id = ?', Number(b['id']) || 0);
        this.log(me, action, String(Number(b['id']) || 0));
        return this.sendBoard();
      case 'event': {
        const title = cleanChat(b['title']).slice(0, 40), text = cleanChat(b['text']), starts = Number(b['starts']) || 0, ends = Number(b['ends']) || 0;
        const icon = EVENT_ICONS.includes(s('icon')) ? s('icon') : 'star', kit = (KIT_ORDER as string[]).includes(s('kit')) ? s('kit') : '';
        if (title.length < 3) return bad('Give the event a name.');
        if (!(ends > starts) || ends < Date.now() || ends - starts > 60 * 24 * HOUR) return bad('Check the start and the end: the end comes after the start, at most 60 days later.');
        this.sql.exec('INSERT INTO events (title, text, icon, kit, starts, ends) VALUES (?, ?, ?, ?, ?, ?)', title, text, icon, kit, starts, ends);
        this.log(me, action, title);
        return this.sendBoard();
      }
      case 'event-remove':
        this.sql.exec('DELETE FROM events WHERE id = ?', Number(b['id']) || 0);
        this.log(me, action, String(Number(b['id']) || 0));
        return this.sendBoard();
      case 'board': return { ok: true, board: this.board() };
      case 'numbers': return { ok: true, numbers: this.numbers(), server: await this.lobby().status() };
      case 'log': return { ok: true, log: this.actions(Number(b['before']) || Date.now() + 1) };
      default: return bad('Not found.', 404);
    }
  }

  // ---------------------------------------------------------------- what the lists show

  /** Players whose name has `q` in it, last seen first: all, the reported ones, the banned and muted ones, or just these names. */
  private players(q: string, show: string, names: string[] | null): object[] {
    const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`, now = Date.now();
    const only = show === 'banned' ? `AND (banned_until > ${now} OR hush_until > ${now})`
      : show === 'reported' ? 'AND EXISTS (SELECT 1 FROM reports WHERE about_id = users.id AND done = 0)'
        : names ? `AND username IN (${names.map(() => '?').join(', ')})` : '';
    const rows = this.sql.exec<UserRow>(
      `SELECT * FROM users WHERE deleted = 0 AND (username LIKE ? ESCAPE '\\' OR nick LIKE ? ESCAPE '\\') ${only}
        ORDER BY (SELECT MAX(last_seen) FROM sessions WHERE user_id = users.id) DESC LIMIT 60`, like, like, ...(names && only.includes('IN (') ? names : [])).toArray();
    return rows.map((u) => this.line(u));
  }
  private line(u: UserRow): object {
    const now = Date.now(), n = (q: string) => Number(this.sql.exec<{ n: number | null }>(q, u.id).one().n ?? 0);
    return {
      ...this.h.person(u), created: u.created, owner: u.owner === 1, seen: n('SELECT MAX(last_seen) AS n FROM sessions WHERE user_id = ?'),
      banned: u.banned_until > now ? u.banned_until : 0, reason: u.banned_until > now ? u.ban_reason : '', hush: u.hush_until > now ? u.hush_until : 0,
      reports: n('SELECT COUNT(*) AS n FROM reports WHERE about_id = ? AND done = 0'),
    };
  }
  private player(u: UserRow): object {
    const p = this.h.pub(u), o = ownedItems(u.items);
    return {
      ...this.line(u), wins: p.stats.wins, played: p.stats.played, botPlayed: p.stats.botPlayed, given: o.give, taken: o.take,
      temp: u.temp_until > Date.now(), progress: this.progress.card(u.id),
      earned: [...earnedOf(p.stats, u.settings)],
      log: this.sql.exec<{ at: number; kind: string }>("SELECT at, kind FROM log WHERE user_id = ? AND kind IN ('register', 'login', 'password', 'recover', 'recovery-codes', 'nick') ORDER BY at DESC LIMIT 12", u.id).toArray(),
    };
  }

  private reports(done: boolean): object[] {
    const rows = this.sql.exec<{ id: number; by_id: number; about_id: number; reason: string; note: string; proof: string; msg: number; at: number; done: number; result: string }>(
      `SELECT * FROM reports WHERE done ${done ? '>' : '='} 0 ORDER BY at DESC LIMIT 100`).toArray();
    return rows.flatMap((r) => {
      const about = this.h.userById(r.about_id), by = this.h.userById(r.by_id);
      return about ? [{ id: r.id, about: this.line(about), by: by?.username ?? 'deleted', reason: r.reason, note: r.note, proof: r.proof, message: r.msg, at: r.at, done: r.done, result: r.result }] : [];
    });
  }

  private skins(): object[] {
    return this.sql.exec<{ id: string; reports: number; last: number; username: string }>(
      `SELECT s.id AS id, COUNT(r.user_id) AS reports, MAX(r.at) AS last, u.username AS username
         FROM skin_reports r JOIN skins s ON s.id = r.skin_id JOIN users u ON u.id = s.user_id
        WHERE s.removed = 0 GROUP BY s.id ORDER BY reports DESC, last DESC LIMIT 100`).toArray().map((r) => ({ id: r.id, reports: r.reports, by: r.username, last: r.last }));
  }

  /** Announcements and events that are not over, for everybody (the Lobby keeps a copy and sends it out). */
  board(): Board {
    const now = Date.now();
    return {
      announcements: this.sql.exec('SELECT id, text, at, until FROM announcements WHERE until > ? ORDER BY at DESC LIMIT 5', now).toArray() as unknown as Announcement[],
      events: this.sql.exec('SELECT id, title, text, icon, kit, starts, ends FROM events WHERE ends > ? ORDER BY starts LIMIT 20', now).toArray() as unknown as GameEvent[],
    };
  }
  private async sendBoard(): Promise<R<{ board: Board }>> {
    const board = this.board();
    await this.lobby().setBoard(board);
    return { ok: true, board };
  }

  private numbers(): object {
    const day = Date.now() - 24 * HOUR, week = Date.now() - 168 * HOUR;
    const n = (q: string, ...a: (string | number)[]) => Number(this.sql.exec<{ n: number }>(q, ...a).one().n);
    return {
      players: n('SELECT COUNT(*) AS n FROM users WHERE deleted = 0'), newWeek: n('SELECT COUNT(*) AS n FROM users WHERE deleted = 0 AND created > ?', week),
      activeDay: n('SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE last_seen > ?', day), activeWeek: n('SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE last_seen > ?', week),
      duels: n("SELECT COUNT(*) AS n FROM matches WHERE id NOT LIKE 'bot-%'"), duelsWeek: n("SELECT COUNT(*) AS n FROM matches WHERE id NOT LIKE 'bot-%' AND ended > ?", week),
      botDuels: n("SELECT COUNT(*) AS n FROM matches WHERE id LIKE 'bot-%'"), openReports: n('SELECT COUNT(*) AS n FROM reports WHERE done = 0'),
      posts: n('SELECT COUNT(*) AS n FROM feedback WHERE removed = 0'), bytes: this.sql.databaseSize,
    };
  }

  private actions(before: number): object[] {
    return this.sql.exec<{ at: number; kind: string; detail: string; username: string | null }>(
      `SELECT l.at AS at, l.kind AS kind, l.detail AS detail, u.username AS username FROM log l LEFT JOIN users u ON u.id = l.user_id
        WHERE l.at < ? AND (l.kind LIKE 'owner-%' OR l.kind IN ('skin-removed', 'feedback-remove', 'feedback-pics-ok')) ORDER BY l.at DESC LIMIT 60`, before).toArray();
  }

  /** Mod menu tools used in an online duel are written to the log too (docs/SPEC_ADDITIONS.md). */
  mod(uid: number, detail: string): void {
    this.h.log(uid, 'owner-mod', detail.slice(0, 400));
  }
}
