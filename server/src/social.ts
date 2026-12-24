/**
 * Friends, requests, blocks, mutes, privacy, reports, head-to-head records and the weekly friends table (spec sections
 * 28 to 30, 41). Part of the Accounts object: it works on the same database. Every change that decides who may reach
 * whom is sent on to the Lobby, which passes on chat, invites and challenges.
 */
import type { Env } from './env.ts';
import type { PublicUser, R, UserRow } from './accounts.ts';
import {
  CODE_LETTERS, REPORT_REASONS, SOCIAL, cleanChat, privacyOf, type Person, type PlayerCard, type Relations, type ReportReason, type SocialList, type WeekRow,
} from '../../shared/src/social/social.ts';

/** What this part needs from the Accounts object. */
export interface Host {
  sql: SqlStorage;
  env: Env;
  later(p: Promise<unknown>): void;
  userByName(name: string): UserRow | undefined;
  userById(id: number): UserRow | undefined;
  person(u: UserRow): Person;
  pub(u: UserRow): PublicUser;
  limited(key: string, max: number, windowMs: number): number;
  tooMany(retryS: number): { ok: false; status: number; error: string; retryS: number };
  log(userId: number | null, kind: string, detail: string): void;
  /** Tell the Lobby about somebody's new name, look, tiers or relations. */
  push(...ids: number[]): void;
}

const bad = (error: string, status = 400): { ok: false; status: number; error: string } => ({ ok: false, status, error });
const NOBODY = bad('There is no player with that name.', 404);
/** The same words whether they blocked you or take no requests, so a block is never given away. */
const CLOSED = bad('This player takes no friend requests right now.', 403);

/** Monday 00:00 UTC: the weekly table starts over then. */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.getTime();
}

type Body = Record<string, unknown>;
/** An answer with whatever fields the screen asked for. */
type Out = R<Record<string, unknown>>;

export class Social {
  constructor(private h: Host, private place: (uid: number) => Partial<PlayerCard>) {
    this.fillRivals();
  }
  private get sql(): SqlStorage {
    return this.h.sql;
  }

  private ids(q: string, id: number): number[] {
    return this.sql.exec<{ id: number }>(q, id).toArray().map((r) => r.id);
  }
  private has(table: 'friends' | 'blocks' | 'mutes', a: number, b: number): boolean {
    return this.sql.exec(`SELECT 1 FROM ${table} WHERE user_id = ? AND other_id = ?`, a, b).toArray().length > 0;
  }

  /** Who may reach this player, for the Lobby. */
  relations(u: UserRow): Relations {
    return {
      friends: this.ids('SELECT other_id AS id FROM friends WHERE user_id = ?', u.id),
      blocks: this.ids('SELECT other_id AS id FROM blocks WHERE user_id = ?', u.id),
      mutes: this.ids('SELECT other_id AS id FROM mutes WHERE user_id = ?', u.id),
      privacy: privacyOf(JSON.parse(u.settings) as Record<string, unknown>),
      hush: u.hush_until, owner: u.owner === 1,
    };
  }
  /** Tell the Lobby about changed relations. */
  push(...ids: number[]): void {
    const list = ids.map((id) => this.h.userById(id)).filter((u): u is UserRow => !!u).map((u) => {
      const p = this.h.pub(u);
      return { uid: u.id, person: this.h.person(u), rel: this.relations(u), gear: p.gear, emotes: p.emotes };
    });
    if (list.length) this.h.later(this.lobby().setPeople(list));
  }
  private lobby() {
    return this.h.env.LOBBY.getByName('main');
  }
  /** A note to a player's open game: their lists changed, and why. */
  private tell(uid: number, why: 'request' | 'accepted' | 'gone', from: UserRow): void {
    this.h.later(this.lobby().tell(uid, { t: 'social', why, from: this.h.person(from) }));
  }

  run(me: PublicUser, action: string, b: Body): Out | Promise<Out> {
    const w = this.h.limited(`social:${me.id}`, 120, 60_000);
    if (w) return this.h.tooMany(w);
    const name = String(b['username'] ?? '').trim();
    switch (action) {
      case 'list': return { ok: true, list: this.list(me.id), week: this.week(me.id) };
      case 'card': return this.card(me, name);
      case 'request': return this.request(me, name, String(b['code'] ?? ''));
      case 'accept': case 'decline': case 'cancel': case 'remove': case 'block': case 'unblock': case 'mute': case 'unmute': {
        const o = this.h.userByName(name);
        if (!o) return NOBODY;
        if (o.id === me.id) return bad('That is you.');
        return this.change(me, o, action);
      }
      case 'code': {
        this.sql.exec('UPDATE users SET friend_code = ? WHERE id = ?', this.freshCode(), me.id);
        return { ok: true, code: this.codeOf(me.id) };
      }
      case 'report': return this.report(me, name, b);
      default: return bad('Not found.', 404);
    }
  }

  // ---------------------------------------------------------------- friend codes

  private freshCode(): string {
    for (;;) {
      const r = crypto.getRandomValues(new Uint8Array(8));
      const c = [...r].map((x) => CODE_LETTERS[x % CODE_LETTERS.length]).join('');
      if (!this.sql.exec('SELECT 1 FROM users WHERE friend_code = ?', c).toArray().length) return c;
    }
  }
  private codeOf(id: number): string {
    let c = this.sql.exec<{ c: string }>('SELECT friend_code AS c FROM users WHERE id = ?', id).one().c;
    if (!c) {
      c = this.freshCode();
      this.sql.exec('UPDATE users SET friend_code = ? WHERE id = ?', c, id);
    }
    return `${c.slice(0, 4)}-${c.slice(4)}`;
  }

  // ---------------------------------------------------------------- lists

  private people(q: string, id: number): (Person & { at: number })[] {
    const out: (Person & { at: number })[] = [];
    for (const r of this.sql.exec<{ id: number; at: number }>(q, id).toArray()) {
      const u = this.h.userById(r.id);
      if (u) out.push({ ...this.h.person(u), at: r.at });
    }
    return out;
  }

  list(id: number): SocialList {
    return {
      code: this.codeOf(id),
      friends: this.people('SELECT other_id AS id, since AS at FROM friends WHERE user_id = ? ORDER BY since', id).map(({ at, ...p }) => ({ ...p, since: at, ...this.rival(id, this.h.userByName(p.username)!.id) })),
      incoming: this.people('SELECT from_id AS id, at FROM friend_requests WHERE to_id = ? ORDER BY at DESC', id),
      outgoing: this.people('SELECT to_id AS id, at FROM friend_requests WHERE from_id = ? ORDER BY at DESC', id),
      blocked: this.people('SELECT other_id AS id, at FROM blocks WHERE user_id = ? ORDER BY at DESC', id),
      muted: this.people('SELECT other_id AS id, at FROM mutes WHERE user_id = ? ORDER BY at DESC', id),
    };
  }

  /** This week's duels against people: you and your friends, most wins first (section 30). */
  private week(id: number): WeekRow[] {
    const from = weekStart();
    return [id, ...this.ids('SELECT other_id AS id FROM friends WHERE user_id = ?', id)].flatMap((x) => {
      const u = this.h.userById(x);
      if (!u) return [];
      let won = 0, played = 0;
      for (const r of this.sql.exec<{ row: string }>('SELECT row FROM user_matches WHERE user_id = ? AND ended >= ?', x, from)) {
        const m = JSON.parse(r.row) as { bot: boolean; won: boolean; counts?: boolean; mode?: string };
        if (m.bot || m.mode || m.counts === false) continue; // duels against people
        played++;
        if (m.won) won++;
      }
      return [{ ...this.h.person(u), me: x === id, won, played }];
    }).sort((a, b) => b.won - a.won || a.played - b.played || a.nick.localeCompare(b.nick));
  }

  private card(me: PublicUser, name: string): R<{ card: PlayerCard }> {
    const u = this.h.userByName(name);
    if (!u) return NOBODY;
    const p = this.h.pub(u), s = p.stats;
    return {
      ok: true,
      card: {
        username: u.username, nick: u.nick, skin: p.skin, gear: p.gear, created: u.created, owner: p.owner,
        friend: this.has('friends', me.id, u.id), blocked: this.has('blocks', me.id, u.id), muted: this.has('mutes', me.id, u.id),
        requested: this.asked(me.id, u.id), asked: this.asked(u.id, me.id),
        stats: { wins: s.wins, played: s.played, bestStreak: s.bestStreak, longestCombo: s.longestCombo, accuracy: s.swings ? Math.round((s.hits / s.swings) * 100) : 0 },
        ...this.rival(me.id, u.id),
        ...this.place(u.id),
      },
    };
  }

  // ---------------------------------------------------------------- requests, friends, blocks, mutes

  private asked(from: number, to: number): boolean {
    return this.sql.exec('SELECT 1 FROM friend_requests WHERE from_id = ? AND to_id = ?', from, to).toArray().length > 0;
  }
  private count(table: 'friends' | 'blocks' | 'mutes', id: number): number {
    return this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`, id).one().n;
  }

  private request(me: PublicUser, name: string, code: string): Out {
    let c = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const w = this.h.limited(`friend:${me.id}`, 30, 3_600_000);
    if (w) return this.h.tooMany(w);
    let u = c ? this.sql.exec<UserRow>('SELECT * FROM users WHERE friend_code = ? AND deleted = 0', c).toArray()[0] : undefined;
    // What looks like a code may be a name in capitals: then both come along.
    if (!u && name && (u = this.h.userByName(name) ?? undefined)) c = '';
    if (!u) return c ? bad('No player has that friend code.', 404) : NOBODY;
    if (u.id === me.id) return bad(c ? 'That is your own friend code.' : 'That is you.');
    if (this.has('friends', me.id, u.id)) return bad(`${u.nick} is your friend already.`, 409);
    if (this.has('blocks', me.id, u.id)) return bad(`You blocked ${u.nick}. Unblock them first.`, 409);
    if (this.asked(u.id, me.id)) return this.befriend(me, u);
    if (this.asked(me.id, u.id)) return bad(`You asked ${u.nick} already.`, 409);
    // Someone's own friend code opens the door even when they take no requests by name; a block never opens.
    if (this.has('blocks', u.id, me.id) || (!c && privacyOf(JSON.parse(u.settings) as Record<string, unknown>).requests === 'none')) return CLOSED;
    if (this.count('friends', me.id) >= SOCIAL.maxFriends) return bad(`Your list is full (${SOCIAL.maxFriends} friends).`, 409);
    if (this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friend_requests WHERE from_id = ?', me.id).one().n >= SOCIAL.maxRequests) return bad('Too many open requests. Take some back first.', 409);
    this.sql.exec('INSERT INTO friend_requests (from_id, to_id, at) VALUES (?, ?, ?)', me.id, u.id, Date.now());
    this.tell(u.id, 'request', this.h.userById(me.id)!);
    return { ok: true, done: 'asked', nick: u.nick };
  }

  private befriend(me: PublicUser, u: UserRow): Out {
    if (this.count('friends', me.id) >= SOCIAL.maxFriends) return bad(`Your list is full (${SOCIAL.maxFriends} friends).`, 409);
    if (this.count('friends', u.id) >= SOCIAL.maxFriends) return bad(`${u.nick}'s list is full.`, 409);
    const now = Date.now();
    for (const [a, b] of [[me.id, u.id], [u.id, me.id]] as const) {
      this.sql.exec('INSERT OR IGNORE INTO friends (user_id, other_id, since) VALUES (?, ?, ?)', a, b, now);
      this.sql.exec('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?', a, b);
    }
    this.push(me.id, u.id);
    this.tell(u.id, 'accepted', this.h.userById(me.id)!);
    return { ok: true, done: 'friends', nick: u.nick };
  }

  private change(me: PublicUser, o: UserRow, action: string): Out {
    const mine = this.h.userById(me.id)!;
    const both = (q: string) => {
      this.sql.exec(q, me.id, o.id);
      this.sql.exec(q, o.id, me.id);
    };
    switch (action) {
      case 'accept':
        if (!this.asked(o.id, me.id)) return bad('That request is gone.', 404);
        return this.befriend(me, o);
      case 'decline': // quietly: the other player is not told
        this.sql.exec('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?', o.id, me.id);
        break;
      case 'cancel':
        this.sql.exec('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?', me.id, o.id);
        this.tell(o.id, 'gone', mine);
        break;
      case 'remove':
        both('DELETE FROM friends WHERE user_id = ? AND other_id = ?');
        this.push(me.id, o.id);
        this.tell(o.id, 'gone', mine);
        break;
      case 'block':
        if (this.count('blocks', me.id) >= 500) return bad('Your block list is full.', 409);
        this.sql.exec('INSERT OR IGNORE INTO blocks (user_id, other_id, at) VALUES (?, ?, ?)', me.id, o.id, Date.now());
        both('DELETE FROM friends WHERE user_id = ? AND other_id = ?');
        both('DELETE FROM friend_requests WHERE from_id = ? AND to_id = ?');
        this.push(me.id, o.id);
        this.tell(o.id, 'gone', mine);
        break;
      case 'mute':
        if (this.count('mutes', me.id) >= 500) return bad('Your mute list is full.', 409);
        this.sql.exec('INSERT OR IGNORE INTO mutes (user_id, other_id, at) VALUES (?, ?, ?)', me.id, o.id, Date.now());
        this.push(me.id);
        break;
      default: // unblock, unmute
        this.sql.exec(`DELETE FROM ${action === 'unblock' ? 'blocks' : 'mutes'} WHERE user_id = ? AND other_id = ?`, me.id, o.id);
        this.push(me.id);
    }
    return { ok: true, done: action, nick: o.nick };
  }

  // ---------------------------------------------------------------- reports (section 41: report everywhere)

  private async report(me: PublicUser, name: string, b: Body): Promise<Out> {
    const reason = String(b['reason'] ?? '') as ReportReason;
    if (!REPORT_REASONS.includes(reason)) return bad('Pick a reason.');
    const w = this.h.limited(`report:${me.id}`, 30, 3_600_000);
    if (w) return this.h.tooMany(w);
    // A reported message is looked up in the Lobby: what is stored is what was really written, not what the reporter sent.
    let about = this.h.userByName(name), proof = '';
    const msg = Number(b['message']) || 0;
    if (msg) {
      const m = await this.lobby().chatFor(me.id, msg);
      if (!m) return bad('That message is gone already.', 404);
      about = this.h.userById(m.uid) ?? about;
      proof = `${m.ch}: ${m.text}`;
    }
    if (!about) return NOBODY;
    if (about.id === me.id) return bad('That is you.');
    const note = cleanChat(b['note']);
    // The same player, reason and message once a day is enough.
    const same = this.sql.exec('SELECT 1 FROM reports WHERE by_id = ? AND about_id = ? AND reason = ? AND proof = ? AND at > ?', me.id, about.id, reason, proof, Date.now() - 86_400_000).toArray().length;
    if (!same) this.sql.exec('INSERT INTO reports (by_id, about_id, reason, note, proof, msg, at) VALUES (?, ?, ?, ?, ?, ?, ?)', me.id, about.id, reason, note, proof, msg, Date.now());
    return { ok: true, done: 'reported', nick: about.nick };
  }

  // ---------------------------------------------------------------- head to head (section 30)

  /** Me against another player: wins, losses, the running streak (negative: theirs) and the kit played most. */
  rival(a: number, b: number): { won: number; lost: number; streak: number; kit: string } {
    const r = this.sql.exec<{ won: number; lost: number; streak: number; kits: string }>('SELECT won, lost, streak, kits FROM rivals WHERE user_id = ? AND other_id = ?', a, b).toArray()[0];
    if (!r) return { won: 0, lost: 0, streak: 0, kit: '' };
    const kits = Object.entries(JSON.parse(r.kits) as Record<string, number>).sort((x, y) => y[1] - x[1]);
    return { won: r.won, lost: r.lost, streak: r.streak, kit: kits[0]?.[0] ?? '' };
  }

  /** Book a duel between two people. */
  addRival(winner: number, loser: number, kit: string): void {
    for (const [a, b, won] of [[winner, loser, true], [loser, winner, false]] as const) {
      const r = this.sql.exec<{ won: number; lost: number; streak: number; kits: string }>('SELECT won, lost, streak, kits FROM rivals WHERE user_id = ? AND other_id = ?', a, b).toArray()[0] ?? { won: 0, lost: 0, streak: 0, kits: '{}' };
      const kits = JSON.parse(r.kits) as Record<string, number>;
      kits[kit] = (kits[kit] ?? 0) + 1;
      const streak = won ? Math.max(1, r.streak + 1) : Math.min(-1, r.streak - 1);
      this.sql.exec('INSERT OR REPLACE INTO rivals (user_id, other_id, won, lost, streak, kits) VALUES (?, ?, ?, ?, ?, ?)', a, b, r.won + (won ? 1 : 0), r.lost + (won ? 0 : 1), streak, JSON.stringify(kits));
    }
  }

  /** Once: the duels played before this table existed count too. */
  private fillRivals(): void {
    if (this.sql.exec("SELECT 1 FROM meta WHERE k = 'rivals'").toArray().length) return;
    for (const r of this.sql.exec<{ data: string }>('SELECT data FROM matches ORDER BY ended').toArray()) {
      const m = JSON.parse(r.data) as { kit: string; winner: number; players: { uid: number; bot: boolean }[] };
      if (m.players.length !== 2) continue;
      const [x, y] = m.players;
      if (!x || !y || x.bot || y.bot || (m.winner !== 0 && m.winner !== 1)) continue;
      this.addRival(m.players[m.winner]!.uid, m.players[1 - m.winner]!.uid, m.kit);
    }
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('rivals', '1')");
  }

  /** Deleting an account: every link to and from it goes, and the Lobby forgets it. */
  forget(id: number): void {
    const near = this.ids('SELECT other_id AS id FROM friends WHERE user_id = ?', id);
    for (const t of ['friends', 'blocks', 'mutes', 'rivals']) this.sql.exec(`DELETE FROM ${t} WHERE user_id = ? OR other_id = ?`, id, id);
    this.sql.exec('DELETE FROM friend_requests WHERE from_id = ? OR to_id = ?', id, id);
    this.sql.exec('DELETE FROM reports WHERE by_id = ?', id);
    this.push(...near);
    this.h.later(this.lobby().forget(id));
  }
}
