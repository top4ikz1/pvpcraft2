/**
 * The social half of the Lobby object: chat and its history, private messages, parties, custom lobbies, challenges and
 * the list of live duels (spec sections 16, 19, 28 to 30, 41, 43). It works on the Lobby's own database, so nothing is
 * lost when the object sleeps. Who may reach whom comes from Accounts (Relations) and is checked here for every message.
 */
import type { Lobby, LobbyUser } from './lobby.ts';
import type { MatchConfig } from './match.ts';
import { untilText } from './owner.ts';
import { MODES, isTeam, type ModeId } from '../../shared/src/config/modes.ts';
import {
  CHANNELS, CHAT, CODE_LETTERS, OPEN, SOCIAL, botSeat, cleanChat, cleanSetup, seatsOf, type Channel, type ChatMsg, type DuelRules, type DuelSetup, type Invite, type InviteKind,
  type LiveMatch, type PartyView, type Person, type Relations, type RoomLine, type RoomView, type Talk, type Who,
} from '../../shared/src/social/social.ts';

const DAY = 86_400_000;
export interface Someone { uid: number; person: Person; rel: Relations }
interface Party { id: string; lead: number; uids: number[]; off: Record<string, number> }
interface Room { code: string; open: boolean; host: number; setup: DuelSetup; /** A player, a bot ("bot:<level>", social.ts botSeat) or nobody. */ seats: (number | string | null)[]; uids: number[]; ready: number[]; off: Record<string, number>; playing: string | null; last: string; out: number[] }
interface Stored { from: Person; text: string; re?: ChatMsg['re']; owner?: boolean; to?: number[]; w?: boolean; team?: boolean }
/** `uids`: in seat order; a bot is a number below 0 and stands in `bots`. */
interface Live { id: string; kit: string; /** A kit somebody built: its name and picture. */ own?: { name: string; icon: string }; map: string; mode?: ModeId; sides?: number[]; bots?: Record<string, Person>; uids: number[]; score: number[]; since: number; watchers: number; custom: boolean; ranked?: boolean; watch: Who; code: string }
type Msg = Record<string, unknown>;

const NO_REL: Relations = { friends: [], blocks: [], mutes: [], privacy: OPEN, hush: 0, owner: false };

export class Hall {
  private known = new Map<number, Someone>();
  private said = new Map<number, number[]>();
  private asked = new Map<number, number[]>();

  constructor(private lobby: Lobby, private sql: SqlStorage) {
    for (const q of [
      'CREATE TABLE IF NOT EXISTS people (uid INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE, data TEXT NOT NULL)',
      'CREATE INDEX IF NOT EXISTS people_name ON people(username)',
      'CREATE TABLE IF NOT EXISTS chat (id INTEGER PRIMARY KEY AUTOINCREMENT, ch TEXT NOT NULL, room TEXT NOT NULL, uid INTEGER NOT NULL, other INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, msg TEXT NOT NULL)',
      'CREATE INDEX IF NOT EXISTS chat_room ON chat(room, id)',
      'CREATE INDEX IF NOT EXISTS chat_uid ON chat(uid)',
      'CREATE INDEX IF NOT EXISTS chat_other ON chat(other)',
      'CREATE TABLE IF NOT EXISTS reads (uid INTEGER NOT NULL, room TEXT NOT NULL, id INTEGER NOT NULL, PRIMARY KEY (uid, room))',
      'CREATE TABLE IF NOT EXISTS parties (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, data TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS places (uid INTEGER PRIMARY KEY, party TEXT NOT NULL DEFAULT \'\', room TEXT NOT NULL DEFAULT \'\')',
      'CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, kind TEXT NOT NULL, from_uid INTEGER NOT NULL, to_uid INTEGER NOT NULL, data TEXT NOT NULL, until INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS live (id TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)',
    ]) this.sql.exec(q);
  }

  // ---------------------------------------------------------------- who is who

  remember(p: Someone): void {
    this.known.set(p.uid, p);
    this.sql.exec('INSERT INTO people (uid, username, data) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET username = excluded.username, data = excluded.data', p.uid, p.person.username, JSON.stringify(p));
  }
  private who(uid: number): Someone | null {
    const k = this.known.get(uid);
    if (k) return k;
    const r = this.sql.exec<{ data: string }>('SELECT data FROM people WHERE uid = ?', uid).toArray()[0];
    if (!r) return null;
    const p = JSON.parse(r.data) as Someone;
    this.known.set(uid, p);
    return p;
  }
  rel(uid: number): Relations {
    return this.who(uid)?.rel ?? NO_REL;
  }
  person(uid: number): Person {
    return this.who(uid)?.person ?? { username: '?', nick: 'Player', skin: 's1' };
  }
  /** A player by username; someone who was never here is asked from Accounts. */
  private async find(username: unknown): Promise<Someone | null> {
    const name = String(username ?? '').slice(0, 20);
    if (!name) return null;
    const r = this.sql.exec<{ uid: number }>('SELECT uid FROM people WHERE username = ?', name).toArray()[0];
    if (r) return this.who(r.uid);
    const p = await this.lobby.accounts().relationsOf(name);
    if (p) this.remember(p);
    return p;
  }

  blocked(a: number, b: number): boolean {
    return this.rel(a).blocks.includes(b) || this.rel(b).blocks.includes(a);
  }
  private unseen(reader: number, writer: number): boolean {
    return reader !== writer && (this.blocked(reader, writer) || this.rel(reader).mutes.includes(writer));
  }
  /** May `from` message, invite or watch `to`? The owner always may (section 42: spectating, admin). */
  may(from: number, to: number, what: 'messages' | 'invites' | 'watch'): boolean {
    if (from === to || this.rel(from).owner) return true;
    if (this.blocked(from, to)) return false;
    const r = this.rel(to), w = r.privacy[what];
    return w === 'all' || (w === 'friends' && r.friends.includes(from));
  }

  private send(uid: number, m: Msg): number {
    return this.lobby.toUser(uid, m);
  }
  private oops(uid: number, error: string): void {
    this.send(uid, { t: 'oops', error });
  }

  // ---------------------------------------------------------------- arriving and leaving

  /** What a player gets when their game connects. */
  welcome(uid: number): Msg {
    const pl = this.place(uid), party = this.party(pl.party), room = this.room(pl.room);
    for (const x of [party, room]) if (x && x.off[uid]) delete x.off[uid];
    if (party) this.saveParty(party);
    if (room) this.saveRoom(room);
    return { chat: this.history(uid, 'lobby', 'lobby', 0).rows, talks: this.talks(uid), party: party ? this.partyView(party) : null, room: room ? this.roomView(room) : null, invites: this.invitesTo(uid) };
  }

  /** The last window of a player closed: they keep their place in a party and a lobby for a minute. */
  gone(uid: number): void {
    const pl = this.place(uid), now = Date.now();
    const party = this.party(pl.party), room = this.room(pl.room);
    if (party) {
      party.off[uid] = now;
      this.saveParty(party);
    }
    if (room) {
      room.off[uid] = now;
      if (!room.playing) room.ready = room.ready.filter((x) => x !== uid);
      this.saveRoom(room);
    }
    if (party || room) this.lobby.wake(now + SOCIAL.awayKeepMs + 500);
    for (const r of this.sql.exec<{ id: string; to_uid: number }>("SELECT id, to_uid FROM invites WHERE from_uid = ? AND kind = 'challenge'", uid).toArray()) this.dropInvite(r.id, r.to_uid);
  }

  /** Run from the Lobby's alarm; returns when it is needed again. */
  tidy(now: number): number {
    const old = (off: Record<string, number>) => Object.entries(off).filter(([, at]) => now - at >= SOCIAL.awayKeepMs).map(([u]) => Number(u));
    let next = Infinity;
    for (const r of this.sql.exec<{ data: string }>('SELECT data FROM parties').toArray()) {
      const p = JSON.parse(r.data) as Party;
      for (const u of old(p.off)) this.leaveParty(u);
      const left = this.party(p.id);
      if (left) for (const at of Object.values(left.off)) next = Math.min(next, at + SOCIAL.awayKeepMs + 500);
    }
    for (const r of this.sql.exec<{ data: string }>('SELECT data FROM rooms').toArray()) {
      const p = JSON.parse(r.data) as Room;
      if (p.playing) next = Math.min(next, now + SOCIAL.awayKeepMs);
      else for (const u of old(p.off)) this.leaveRoom(u);
      const left = this.room(p.code);
      if (left && !left.playing) for (const at of Object.values(left.off)) next = Math.min(next, at + SOCIAL.awayKeepMs + 500);
    }
    this.sql.exec('DELETE FROM invites WHERE until < ?', now);
    this.sql.exec('DELETE FROM live WHERE at < ?', now - DAY / 12); // a duel that never reported its end
    // Section 43: chat is kept 30 days; the chat of a party, a custom lobby or a duel for one day.
    this.sql.exec('DELETE FROM chat WHERE at < ?', now - CHAT.keepDays * DAY);
    this.sql.exec("DELETE FROM chat WHERE ch IN ('party', 'room', 'match') AND at < ?", now - DAY);
    return next;
  }

  /** A deleted account: everything they wrote and every place they held goes. */
  forget(uid: number): void {
    this.leaveParty(uid);
    this.leaveRoom(uid);
    this.sql.exec('DELETE FROM chat WHERE uid = ? OR other = ?', uid, uid);
    this.sql.exec('DELETE FROM reads WHERE uid = ?', uid);
    this.sql.exec('DELETE FROM invites WHERE from_uid = ? OR to_uid = ?', uid, uid);
    this.sql.exec('DELETE FROM people WHERE uid = ?', uid);
    this.known.delete(uid);
  }

  // ---------------------------------------------------------------- messages from the game

  /** Returns true when the message was one of these. */
  async on(ws: WebSocket, a: LobbyUser, m: Msg): Promise<boolean> {
    switch (m['t']) {
      case 'say': await this.say(a, m); return true;
      case 'history': await this.sendHistory(ws, a, m); return true;
      case 'read': await this.read(a, m); return true;
      case 'party': await this.partyDo(a.uid, m); return true;
      case 'room': await this.roomDo(a.uid, m); return true;
      case 'invite': await this.invite(a.uid, m); return true;
      case 'answer': await this.answer(a.uid, String(m['id'] ?? ''), m['yes'] === true); return true;
      case 'uninvite': this.uninvite(a.uid, String(m['id'] ?? '')); return true;
      default: return false;
    }
  }

  // ---------------------------------------------------------------- chat (sections 29, 41)

  private dmRoom(a: number, b: number): string {
    return `dm:${Math.min(a, b)}:${Math.max(a, b)}`;
  }
  /** The chat this player means: its key and who hears it, or why not. */
  private async channel(a: LobbyUser, ch: Channel, to: unknown, team = false): Promise<{ room: string; other: number; uids: number[] | null } | string> {
    switch (ch) {
      case 'lobby': return { room: 'lobby', other: 0, uids: null };
      case 'party': {
        const p = this.party(this.place(a.uid).party);
        return p ? { room: `party:${p.id}`, other: 0, uids: p.uids } : 'You are not in a party.';
      }
      case 'room': {
        const r = this.room(this.place(a.uid).room);
        return r ? { room: `room:${r.code}`, other: 0, uids: r.uids } : 'You are not in a custom lobby.';
      }
      case 'match': {
        const id = a.match || a.watch;
        if (!id) return 'You are not in a duel.';
        // While the duel runs, what watchers write reaches only other watchers, so nobody can coach a player.
        const l = this.live(id), players = l?.uids ?? [], watching = !!a.watch && !players.includes(a.uid), mine = l?.sides?.[players.indexOf(a.uid)];
        if (team && !watching && mine !== undefined && l?.mode && isTeam(l.mode)) return { room: `match:${id}`, other: 0, uids: players.filter((u, i) => u > 0 && l.sides![i] === mine) };
        const uids = this.lobby.sockets().filter((s) => s.a.match === id || s.a.watch === id).map((s) => s.a.uid);
        return { room: `match:${id}`, other: 0, uids: watching ? uids.filter((u) => !players.includes(u)) : uids };
      }
      case 'dm': {
        const o = await this.find(to);
        if (!o || o.uid === a.uid) return 'There is no player with that name.';
        return { room: this.dmRoom(a.uid, o.uid), other: o.uid, uids: [a.uid, o.uid] };
      }
    }
  }

  private async say(a: LobbyUser, m: Msg): Promise<void> {
    const text = cleanChat(m['text']), ch = m['ch'] as Channel, now = Date.now(), me = this.rel(a.uid);
    if (!text || !CHANNELS.includes(ch)) return;
    if (me.hush > now) return this.oops(a.uid, `The owner muted you ${untilText(me.hush)}.`);
    const times = (this.said.get(a.uid) ?? []).filter((t) => now - t < CHAT.windowMs);
    if (times.length >= CHAT.burst) {
      this.send(a.uid, { t: 'slow', ms: times[0]! + CHAT.windowMs - now });
      return;
    }
    const team = ch === 'match' && m['team'] === true, c = await this.channel(a, ch, m['to'], team);
    if (typeof c === 'string') return this.oops(a.uid, c);
    if (ch === 'dm') {
      if (me.blocks.includes(c.other)) return this.oops(a.uid, `You blocked ${this.person(c.other).nick}. Unblock them to write.`);
      if (!this.may(a.uid, c.other, 'messages')) return this.oops(a.uid, `${this.person(c.other).nick} does not take messages from you right now.`);
    }
    this.said.set(a.uid, [...times, now]);
    const s: Stored = { from: this.person(a.uid), text };
    if (me.owner) s.owner = true;
    if (team) s.team = true;
    if (c.uids && ch !== 'dm') s.to = c.uids;
    const re = Number(m['re']) || 0;
    if (re) {
      const q = this.sql.exec<{ msg: string }>('SELECT msg FROM chat WHERE id = ? AND room = ?', re, c.room).toArray()[0];
      if (q) {
        const o = JSON.parse(q.msg) as Stored;
        s.re = { id: re, nick: o.from.nick, text: [...o.text].slice(0, 80).join('') };
      }
    }
    const id = this.sql.exec<{ id: number }>('INSERT INTO chat (ch, room, uid, other, at, msg) VALUES (?, ?, ?, ?, ?, ?) RETURNING id', ch, c.room, a.uid, c.other, now, JSON.stringify(s)).one().id;
    for (const { ws, a: r } of this.lobby.sockets()) {
      if ((c.uids && !c.uids.includes(r.uid)) || this.unseen(r.uid, a.uid)) continue;
      ws.send(JSON.stringify({ t: 'chat', m: this.shown({ id, ch, at: now, uid: a.uid, other: c.other, msg: s }, r.uid) }));
    }
  }

  private shown(r: { id: number; ch: string; at: number; uid: number; other: number; msg: Stored }, reader: number): ChatMsg {
    const with_ = r.ch === 'dm' ? this.person(r.uid === reader ? r.other : r.uid).username : undefined;
    return { id: r.id, ch: r.ch as Channel, from: r.msg.from, text: r.msg.text, at: r.at, ...(with_ ? { with: with_ } : {}), ...(r.msg.re ? { re: r.msg.re } : {}), ...(r.msg.owner ? { owner: true } : {}), ...(r.msg.team ? { team: true } : {}) };
  }

  /** A page of a chat, oldest first, without people the reader blocked or muted. */
  private history(reader: number, ch: Channel, room: string, before: number): { rows: ChatMsg[]; more: boolean } {
    const rows = this.sql.exec<{ id: number; ch: string; uid: number; other: number; at: number; msg: string }>(
      'SELECT id, ch, uid, other, at, msg FROM chat WHERE room = ? AND id < ? ORDER BY id DESC LIMIT ?', room, before || Number.MAX_SAFE_INTEGER, CHAT.page + 1).toArray();
    const out = rows.slice(0, CHAT.page).map((r) => ({ ...r, msg: JSON.parse(r.msg) as Stored }))
      .filter((r) => !this.unseen(reader, r.uid) && !(ch === 'match' && r.msg.to && !r.msg.to.includes(reader)));
    return { rows: out.reverse().map((r) => this.shown(r, reader)), more: rows.length > CHAT.page };
  }
  private async sendHistory(ws: WebSocket, a: LobbyUser, m: Msg): Promise<void> {
    const ch = m['ch'] as Channel;
    if (!CHANNELS.includes(ch)) return;
    const c = await this.channel(a, ch, m['with']);
    const h = typeof c === 'string' ? { rows: [], more: false } : this.history(a.uid, ch, c.room, Number(m['before']) || 0);
    ws.send(JSON.stringify({ t: 'history', ch, with: ch === 'dm' ? String(m['with'] ?? '') : undefined, before: Number(m['before']) || 0, ...h }));
  }

  /** Your private conversations, newest first. */
  private talks(uid: number): Talk[] {
    return this.sql.exec<{ room: string; last: number }>("SELECT room, MAX(id) AS last FROM chat WHERE ch = 'dm' AND (uid = ? OR other = ?) GROUP BY room ORDER BY last DESC LIMIT 40", uid, uid).toArray().flatMap((r) => {
      const l = this.sql.exec<{ id: number; ch: string; uid: number; other: number; at: number; msg: string }>('SELECT id, ch, uid, other, at, msg FROM chat WHERE id = ?', r.last).one();
      const other = l.uid === uid ? l.other : l.uid;
      if (this.unseen(uid, other) || !this.who(other)) return [];
      const read = this.sql.exec<{ id: number }>('SELECT id FROM reads WHERE uid = ? AND room = ?', uid, r.room).toArray()[0]?.id ?? 0;
      const unread = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM chat WHERE room = ? AND id > ? AND uid != ?', r.room, read, uid).one().n;
      return [{ with: this.person(other), last: this.shown({ ...l, msg: JSON.parse(l.msg) as Stored }, uid), unread }];
    });
  }
  private async read(a: LobbyUser, m: Msg): Promise<void> {
    const o = await this.find(m['with']);
    if (!o) return;
    const room = this.dmRoom(a.uid, o.uid);
    const last = this.sql.exec<{ id: number | null }>('SELECT MAX(id) AS id FROM chat WHERE room = ?', room).one().id ?? 0;
    this.sql.exec('INSERT INTO reads (uid, room, id) VALUES (?, ?, ?) ON CONFLICT(uid, room) DO UPDATE SET id = excluded.id', a.uid, room, last);
  }

  /** A message as it was written, for a report, if the reporter really got to see it. */
  proof(uid: number, id: number): { uid: number; ch: string; text: string } | null {
    const r = this.sql.exec<{ ch: string; uid: number; other: number; msg: string }>('SELECT ch, uid, other, msg FROM chat WHERE id = ?', id).toArray()[0];
    if (!r) return null;
    const s = JSON.parse(r.msg) as Stored;
    const saw = r.ch === 'lobby' || r.uid === uid || r.other === uid || !!s.to?.includes(uid);
    return saw ? { uid: r.uid, ch: r.ch, text: s.text } : null;
  }
  /** The owner takes a message down: it disappears for everybody at once. */
  remove(id: number): { name: string; ch: string; text: string } | null {
    const r = this.sql.exec<{ ch: string; msg: string }>('SELECT ch, msg FROM chat WHERE id = ?', id).toArray()[0];
    if (!r) return null;
    this.sql.exec('DELETE FROM chat WHERE id = ?', id);
    this.lobby.toAll({ t: 'gone', id });
    const s = JSON.parse(r.msg) as Stored;
    return { name: s.from.username, ch: r.ch, text: s.text };
  }

  // ---------------------------------------------------------------- places: one party and one lobby each

  private place(uid: number): { party: string; room: string } {
    return this.sql.exec<{ party: string; room: string }>('SELECT party, room FROM places WHERE uid = ?', uid).toArray()[0] ?? { party: '', room: '' };
  }
  private setPlace(uid: number, k: 'party' | 'room', v: string): void {
    this.sql.exec(`INSERT INTO places (uid, ${k}) VALUES (?, ?) ON CONFLICT(uid) DO UPDATE SET ${k} = excluded.${k}`, uid, v);
  }

  // ---------------------------------------------------------------- parties (section 19: up to 6)

  private party(id: string): Party | null {
    const r = id ? this.sql.exec<{ data: string }>('SELECT data FROM parties WHERE id = ?', id).toArray()[0] : undefined;
    return r ? (JSON.parse(r.data) as Party) : null;
  }
  private saveParty(p: Party): void {
    if (!p.uids.length) this.sql.exec('DELETE FROM parties WHERE id = ?', p.id);
    else this.sql.exec('INSERT OR REPLACE INTO parties (id, data) VALUES (?, ?)', p.id, JSON.stringify(p));
    const view = p.uids.length ? this.partyView(p) : null;
    for (const u of p.uids) this.send(u, { t: 'party', party: view });
  }
  private partyView(p: Party): PartyView {
    return { id: p.id, leader: this.person(p.lead).username, members: p.uids.map((u) => ({ ...this.person(u), gear: this.gear(u), online: !p.off[u] })) };
  }
  /** Who goes along when this player looks for a match of more than two: their whole party, if they lead it. */
  crewOf(uid: number): { id: string; uids: number[] } | string {
    const p = this.party(this.place(uid).party), on = p?.uids.filter((u) => !p.off[u] && this.lobby.online(u) && (u === uid || !this.lobby.busy(u))) ?? [];
    if (!p || on.length < 2) return { id: '', uids: [uid] };
    return p.lead === uid ? { id: p.id, uids: on } : `Only ${this.person(p.lead).nick}, who leads your party, can start this. You can still play a duel by yourself.`;
  }
  /** What someone online wears, so their character stands in a party or a lobby as it does in a duel. */
  private gear(uid: number): string {
    return this.lobby.sockets().find((s) => s.a.uid === uid)?.a.gear ?? '';
  }
  leaveParty(uid: number, why = ''): void {
    const p = this.party(this.place(uid).party);
    if (!p) return;
    p.uids = p.uids.filter((u) => u !== uid);
    delete p.off[uid];
    if (p.lead === uid) p.lead = p.uids.find((u) => !p.off[u]) ?? p.uids[0] ?? 0;
    this.setPlace(uid, 'party', '');
    this.send(uid, { t: 'party', party: null, why });
    this.saveParty(p);
  }
  private async partyDo(uid: number, m: Msg): Promise<void> {
    const p = this.party(this.place(uid).party);
    if (!p) return this.oops(uid, 'You are not in a party.');
    if (m['do'] === 'leave') return this.leaveParty(uid);
    if (p.lead !== uid) return this.oops(uid, 'Only the party leader can do that.');
    if (m['do'] === 'lobby') return this.partyLobby(uid, p);
    const o = await this.find(m['who']);
    if (!o || !p.uids.includes(o.uid) || o.uid === uid) return this.oops(uid, 'They are not in your party any more.');
    if (m['do'] === 'kick') this.leaveParty(o.uid, 'You were taken out of the party.');
    if (m['do'] === 'lead') {
      p.lead = o.uid;
      this.saveParty(p);
    }
  }
  /** Bring the whole party into a custom lobby: members in the menus come along, the others get an invite. */
  private async partyLobby(uid: number, p: Party): Promise<void> {
    let r = this.room(this.place(uid).room);
    if (!r) {
      this.create(uid, false, {});
      r = this.room(this.place(uid).room)!;
    }
    for (const u of p.uids) {
      if (u === uid || r.uids.includes(u) || p.off[u]) continue;
      const free = this.lobby.sockets().some((s) => s.a.uid === u && s.a.state === 'menu') && !this.place(u).room;
      if (free) this.enter(u, r.code);
      else this.post('room', uid, u, { code: r.code });
      r = this.room(r.code)!;
    }
  }

  // ---------------------------------------------------------------- custom lobbies (sections 16, 19, 28)

  private room(code: string): Room | null {
    const r = code ? this.sql.exec<{ data: string }>('SELECT data FROM rooms WHERE id = ?', code).toArray()[0] : undefined;
    return r ? (JSON.parse(r.data) as Room) : null;
  }
  private saveRoom(r: Room): void {
    if (!r.uids.length) this.sql.exec('DELETE FROM rooms WHERE id = ?', r.code);
    else this.sql.exec('INSERT OR REPLACE INTO rooms (id, data) VALUES (?, ?)', r.code, JSON.stringify(r));
    const view = r.uids.length ? this.roomView(r) : null;
    for (const u of r.uids) this.send(u, { t: 'room', room: view });
  }
  private roomView(r: Room): RoomView {
    const name = (u: number | string | null) => (typeof u === 'number' ? this.person(u).username : u);
    return {
      code: r.code, open: r.open, host: this.person(r.host).username, setup: r.setup, seats: r.seats.map(name), playing: r.playing,
      members: r.uids.map((u) => ({ ...this.person(u), gear: this.gear(u), ready: r.ready.includes(u), online: !r.off[u] })),
    };
  }
  /** Public lobbies, for everybody's list. */
  publicRooms(): RoomLine[] {
    return this.sql.exec<{ data: string }>('SELECT data FROM rooms').toArray().map((x) => JSON.parse(x.data) as Room).filter((r) => r.open)
      .map((r) => ({ code: r.code, host: this.person(r.host), kit: r.setup.kit, map: r.setup.map, rules: r.setup.rules, ...(r.setup.mode ? { mode: r.setup.mode } : {}), ...(r.setup.shape ? { shape: r.setup.shape } : {}), players: r.uids.length, seatsFree: r.seats.filter((s) => s === null).length, playing: !!r.playing }));
  }

  private create(uid: number, open: boolean, setup: unknown): void {
    this.leaveRoom(uid);
    let code = '';
    do code = [...crypto.getRandomValues(new Uint8Array(SOCIAL.codeLen))].map((x) => CODE_LETTERS[x % CODE_LETTERS.length]).join('');
    while (this.room(code));
    this.setPlace(uid, 'room', code);
    this.saveRoom({ code, open, host: uid, setup: this.setup(setup), seats: this.fit([uid], this.setup(setup)), uids: [uid], ready: [], off: {}, playing: null, last: '', out: [] });
  }

  private setup(v: unknown): DuelSetup {
    return cleanSetup(v);
  }
  /** The seats for this mode: whoever sat keeps a place while there are any, players before bots. */
  private fit(seats: Room['seats'], setup: DuelSetup): Room['seats'] {
    const n = seatsOf(setup), out: Room['seats'] = Array(n).fill(null) as null[];
    const kept = [...seats.filter((s) => typeof s === 'number'), ...seats.filter((s) => typeof s === 'string')].slice(0, n);
    seats.forEach((s, i) => { if (s !== null && i < n && kept.includes(s)) { out[i] = s; kept.splice(kept.indexOf(s), 1); } });
    for (const s of kept) out[out.indexOf(null)] = s;
    return out;
  }

  /** Go into a lobby; returns why not, or ''. */
  private enter(uid: number, code: string): string {
    const r = this.room(code);
    if (!r) return 'No lobby has that code. It may have closed.';
    if (r.uids.includes(uid)) {
      this.send(uid, { t: 'room', room: this.roomView(r) });
      return '';
    }
    if (r.out.includes(uid) || this.blocked(uid, r.host)) return 'You can not join that lobby.';
    if (r.uids.length >= SOCIAL.roomSize) return `That lobby is full (${SOCIAL.roomSize} players).`;
    if (this.lobby.busy(uid)) return 'Finish your duel first.';
    this.leaveRoom(uid);
    this.lobby.unqueue(uid);
    r.uids.push(uid);
    const free = r.playing ? -1 : r.seats.indexOf(null);
    if (free >= 0) r.seats[free] = uid;
    this.setPlace(uid, 'room', code);
    this.saveRoom(r);
    return '';
  }

  leaveRoom(uid: number, why = ''): void {
    const r = this.room(this.place(uid).room);
    if (!r) return;
    r.uids = r.uids.filter((u) => u !== uid);
    r.ready = r.ready.filter((u) => u !== uid);
    r.seats = r.seats.map((s) => (s === uid ? null : s));
    delete r.off[uid];
    if (r.host === uid) r.host = r.uids.find((u) => !r.off[u]) ?? r.uids[0] ?? 0;
    this.setPlace(uid, 'room', '');
    this.send(uid, { t: 'room', room: null, why });
    this.saveRoom(r);
  }

  private async roomDo(uid: number, m: Msg): Promise<void> {
    const what = m['do'];
    if (what === 'create') {
      if (this.lobby.busy(uid)) return this.oops(uid, 'Finish your duel first.');
      this.lobby.unqueue(uid);
      return this.create(uid, m['open'] === true, m['setup']);
    }
    if (what === 'join') {
      const no = this.many(uid) || this.enter(uid, String(m['code'] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12));
      if (no) this.oops(uid, no);
      return;
    }
    const r = this.room(this.place(uid).room);
    if (!r) return this.oops(uid, 'You are not in a custom lobby.');
    if (what === 'leave') return this.leaveRoom(uid);
    if (r.playing) return this.oops(uid, 'Wait until the duel is over.');
    const seat = r.seats.indexOf(uid);
    if (what === 'ready') {
      if (seat < 0) return;
      r.ready = r.ready.filter((u) => u !== uid);
      if (m['on'] === true) r.ready.push(uid);
      return this.saveRoom(r);
    }
    if (what === 'seat') {
      const i = Number.isInteger(m['i']) && (m['i'] as number) >= 0 && (m['i'] as number) < r.seats.length ? (m['i'] as number) : -1;
      if (i >= 0 && r.seats[i] !== null && typeof r.seats[i] !== 'string') return this.oops(uid, 'Someone sits there already.');
      if (seat >= 0) r.seats[seat] = null;
      if (i >= 0) r.seats[i] = uid; // a bot makes room
      r.ready = r.ready.filter((u) => u !== uid);
      return this.saveRoom(r);
    }
    if (r.host !== uid) return this.oops(uid, 'Only the host can do that.');
    switch (what) {
      case 'setup':
        r.setup = this.setup(m['setup']);
        r.seats = this.fit(r.seats, r.setup);
        r.ready = []; // everybody agrees to the new rules again
        return this.saveRoom(r);
      case 'open':
        r.open = m['on'] === true;
        return this.saveRoom(r);
      case 'swap':
        r.seats = [...r.seats.slice(r.seats.length / 2), ...r.seats.slice(0, r.seats.length / 2)];
        return this.saveRoom(r);
      case 'bot': { // a bot in a free seat, another level for one, or (level below 0) out of it
        const i = Number(m['i']), lv = Math.round(Number(m['level']));
        if (!(i in r.seats) || typeof r.seats[i] === 'number' || !Number.isFinite(lv)) return;
        r.seats[i] = lv < 0 ? null : `bot:${Math.min(3, lv)}`;
        return this.saveRoom(r);
      }
      case 'fill': { // bots in every free seat; in last one standing up to eight players
        const lv = Math.max(0, Math.min(3, Math.round(Number(m['level'] ?? 1)) || 0)), to = r.setup.mode === 'last' ? 8 : r.seats.length;
        for (let i = 0; i < r.seats.length && r.seats.filter((s) => s !== null).length < to; i++) r.seats[i] ??= `bot:${lv}`;
        return this.saveRoom(r);
      }
      case 'start': return this.startRoom(r);
      case 'kick': case 'host': case 'sit': {
        const o = await this.find(m['who']);
        if (!o || !r.uids.includes(o.uid)) return this.oops(uid, 'They are not in the lobby any more.');
        if (what === 'kick' && o.uid !== uid) {
          r.out.push(o.uid);
          this.saveRoom(r);
          return this.leaveRoom(o.uid, 'The host took you out of the lobby.');
        }
        if (what === 'host') r.host = o.uid;
        if (what === 'sit') { // the host puts someone in a free seat, or on the watchers' bench
          const at = r.seats.indexOf(o.uid), free = r.seats.indexOf(null);
          if (at >= 0) r.seats[at] = null;
          else if (free >= 0) r.seats[free] = o.uid;
          else return this.oops(uid, 'Every seat is taken.');
          r.ready = r.ready.filter((u) => u !== o.uid);
        }
        return this.saveRoom(r);
      }
      default:
    }
  }

  private async startRoom(r: Room): Promise<void> {
    const mode = r.setup.mode ?? 'duel', taken = r.seats.filter((s): s is number | string => s !== null), people = taken.filter((s) => typeof s === 'number');
    if (mode === 'last' ? taken.length < MODES.last.min : taken.length < r.seats.length) return this.oops(r.host, mode === 'last' ? `At least ${MODES.last.min} players are needed. Bots count.` : 'Every seat must be taken. Bots count.');
    if (!people.length) return this.oops(r.host, 'At least one person has to play.');
    const wait = people.find((u) => u !== r.host && !r.ready.includes(u));
    if (wait !== undefined) return this.oops(r.host, `${this.person(wait).nick} is not ready yet.`);
    const from = { code: r.code, last: r.last };
    const no = mode === 'duel' && people.length === 2 ? await this.lobby.duel([people[0]!, people[1]!], r.setup, from) : await this.lobby.crowd(taken.map((s) => (typeof s === 'number' ? s : { bot: botSeat(s) })), r.setup, from);
    if (no) this.oops(r.host, no);
  }

  // ---------------------------------------------------------------- invites and challenges (sections 19, 30)

  private many(uid: number): string {
    const now = Date.now(), t = (this.asked.get(uid) ?? []).filter((x) => now - x < 60_000);
    if (t.length >= 12) return 'That was a lot at once. Wait a minute.';
    this.asked.set(uid, [...t, now]);
    return '';
  }

  private post(kind: InviteKind, from: number, to: number, data: { code?: string; party?: string; setup?: DuelSetup }): Invite {
    for (const r of this.sql.exec<{ id: string }>('SELECT id FROM invites WHERE kind = ? AND from_uid = ? AND to_uid = ?', kind, from, to).toArray()) this.dropInvite(r.id, to);
    const until = Date.now() + (kind === 'challenge' ? SOCIAL.challengeMs : SOCIAL.inviteMs), id = crypto.randomUUID();
    this.sql.exec('INSERT INTO invites (id, kind, from_uid, to_uid, data, until) VALUES (?, ?, ?, ?, ?, ?)', id, kind, from, to, JSON.stringify(data), until);
    const inv: Invite = { id, kind, from: this.person(from), until, ...(data.setup ? { setup: data.setup } : {}), ...(data.code ? { code: data.code } : {}) };
    this.send(to, { t: 'invite', invite: inv });
    return inv;
  }
  private dropInvite(id: string, to: number): void {
    this.sql.exec('DELETE FROM invites WHERE id = ?', id);
    this.send(to, { t: 'uninvited', id });
  }
  private invitesTo(uid: number): Invite[] {
    return this.sql.exec<{ id: string; kind: string; from_uid: number; data: string; until: number }>('SELECT * FROM invites WHERE to_uid = ? AND until > ?', uid, Date.now()).toArray().map((r) => {
      const d = JSON.parse(r.data) as { code?: string; setup?: DuelSetup };
      return { id: r.id, kind: r.kind as InviteKind, from: this.person(r.from_uid), until: r.until, ...(d.setup ? { setup: d.setup } : {}), ...(d.code ? { code: d.code } : {}) };
    });
  }

  private async invite(uid: number, m: Msg): Promise<void> {
    const kind = m['kind'] as InviteKind, o = await this.find(m['to']);
    if (!o || o.uid === uid) return this.oops(uid, 'There is no player with that name.');
    const nick = o.person.nick;
    if (this.rel(uid).blocks.includes(o.uid)) return this.oops(uid, `You blocked ${nick}. Unblock them first.`);
    if (!this.lobby.online(o.uid) || (o.rel.privacy.hidden && !this.may(uid, o.uid, 'invites'))) return this.oops(uid, `${nick} is not online.`);
    if (!this.may(uid, o.uid, 'invites')) return this.oops(uid, `${nick} takes no invites from you right now.`);
    const no = this.many(uid);
    if (no) return this.oops(uid, no);
    if (kind === 'party') {
      let p = this.party(this.place(uid).party);
      if (p?.uids.includes(o.uid)) return this.oops(uid, `${nick} is in your party already.`);
      if (p && p.uids.length >= SOCIAL.partySize) return this.oops(uid, `Your party is full (${SOCIAL.partySize} players).`);
      if (!p) {
        p = { id: crypto.randomUUID().slice(0, 8), lead: uid, uids: [uid], off: {} };
        this.setPlace(uid, 'party', p.id);
        this.saveParty(p);
      }
      this.post('party', uid, o.uid, { party: p.id });
    } else if (kind === 'room') {
      const r = this.room(this.place(uid).room);
      if (!r) return this.oops(uid, 'You are not in a custom lobby.');
      if (r.uids.includes(o.uid)) return this.oops(uid, `${nick} is in the lobby already.`);
      if (r.host === uid && r.out.includes(o.uid)) {
        r.out = r.out.filter((x) => x !== o.uid);
        this.saveRoom(r);
      }
      this.post('room', uid, o.uid, { code: r.code });
    } else if (kind === 'challenge') {
      if (this.lobby.busy(o.uid)) return this.oops(uid, `${nick} is in a duel. Try again in a moment.`);
      if (this.lobby.busy(uid)) return this.oops(uid, 'Finish your duel first.');
      const inv = this.post('challenge', uid, o.uid, { setup: this.setup({ ...(m['setup'] as object | undefined), mode: 'duel' }) });
      this.send(uid, { t: 'challenging', id: inv.id, who: o.person, until: inv.until, setup: inv.setup });
      return;
    } else return;
    this.send(uid, { t: 'note', kind: 'sent', what: kind, who: o.person });
  }

  private async answer(uid: number, id: string, yes: boolean): Promise<void> {
    const r = this.sql.exec<{ kind: string; from_uid: number; to_uid: number; data: string; until: number }>('SELECT * FROM invites WHERE id = ?', id).toArray()[0];
    if (!r || r.to_uid !== uid || r.until < Date.now()) return yes ? this.oops(uid, 'That invite has run out.') : undefined;
    this.sql.exec('DELETE FROM invites WHERE id = ?', id);
    const d = JSON.parse(r.data) as { code?: string; party?: string; setup?: DuelSetup }, me = this.person(uid);
    if (!yes) {
      this.send(r.from_uid, { t: 'note', kind: 'declined', what: r.kind, who: me, id });
      return;
    }
    if (r.kind === 'party') {
      const p = this.party(d.party ?? '');
      if (!p) return this.oops(uid, 'That party is over.');
      if (p.uids.includes(uid)) return;
      if (p.uids.length >= SOCIAL.partySize) return this.oops(uid, 'That party is full now.');
      this.leaveParty(uid);
      p.uids.push(uid);
      this.setPlace(uid, 'party', p.id);
      this.saveParty(p);
      this.send(r.from_uid, { t: 'note', kind: 'joined', what: 'party', who: me });
    } else if (r.kind === 'room') {
      const no = this.enter(uid, d.code ?? '');
      if (no) this.oops(uid, no);
      else this.send(r.from_uid, { t: 'note', kind: 'joined', what: 'room', who: me });
    } else {
      const no = await this.lobby.duel([r.from_uid, uid], d.setup!, { code: '', last: '' });
      if (no) for (const u of [uid, r.from_uid]) this.send(u, { t: 'oops', error: no, id });
      else this.send(r.from_uid, { t: 'note', kind: 'accepted', what: 'challenge', who: me, id });
    }
  }
  private uninvite(uid: number, id: string): void {
    const r = this.sql.exec<{ from_uid: number; to_uid: number }>('SELECT from_uid, to_uid FROM invites WHERE id = ?', id).toArray()[0];
    if (r?.from_uid === uid) this.dropInvite(id, r.to_uid);
  }

  // ---------------------------------------------------------------- live duels (sections 19, 34, 42)

  live(id: string): Live | null {
    const r = this.sql.exec<{ data: string }>('SELECT data FROM live WHERE id = ?', id).toArray()[0];
    return r ? (JSON.parse(r.data) as Live) : null;
  }
  liveOf(uid: number): Live | null {
    return this.sql.exec<{ data: string }>('SELECT data FROM live').toArray().map((r) => JSON.parse(r.data) as Live).find((l) => l.uids.includes(uid)) ?? null;
  }
  started(c: MatchConfig, rules: DuelRules, custom: boolean): void {
    const uids = c.players.map((p) => p.uid), strict: Who[] = uids.filter((u) => u > 0).map((u) => this.rel(u).privacy.watch);
    const bots = Object.fromEntries(c.players.filter((p) => p.uid < 0).map((p) => [p.uid, { username: '', nick: p.nick, skin: p.skin ?? 's1', gear: p.gear ?? '' }]));
    const watch: Who = strict.includes('none') ? 'none' : strict.includes('friends') ? 'friends' : 'all';
    const l: Live = { id: c.id, kit: c.kit, ...(rules.own ? { own: { name: rules.own.name, icon: rules.own.icon } } : {}), map: c.map, ...(c.sides ? { mode: c.mode, sides: c.sides, bots } : {}), uids, score: Array<number>(c.sides ? Math.max(...c.sides) + 1 : 2).fill(0), since: Date.now(), watchers: 0, custom, ...(c.ranked ? { ranked: true } : {}), watch, code: c.code ?? '' };
    this.sql.exec('INSERT OR REPLACE INTO live (id, data, at) VALUES (?, ?, ?)', c.id, JSON.stringify(l), l.since);
    const r = this.room(c.code ?? '');
    if (r) {
      r.playing = c.id;
      r.last = c.map;
      this.saveRoom(r);
      this.lobby.wake(Date.now() + SOCIAL.awayKeepMs);
    }
  }
  score(id: string, score: number[], watchers: number): void {
    const l = this.live(id);
    if (!l) return;
    this.sql.exec('UPDATE live SET data = ? WHERE id = ?', JSON.stringify({ ...l, score, watchers }), id);
  }
  /** A bot plays on for someone who left (`p`), or they are back (null): the live list says who is really in it. */
  standIn(id: string, i: number, uid: number, p: Person | null): void {
    const l = this.live(id);
    if (!l) return;
    const bot = -100 - i;
    l.uids[i] = p ? bot : uid;
    l.bots = { ...l.bots, ...(p ? { [bot]: p } : {}) };
    this.sql.exec('UPDATE live SET data = ? WHERE id = ?', JSON.stringify(l), id);
  }
  over(id: string): void {
    const l = this.live(id);
    this.sql.exec('DELETE FROM live WHERE id = ?', id);
    const r = this.room(l?.code ?? '');
    if (r && r.playing === id) {
      r.playing = null;
      r.ready = [];
      this.saveRoom(r);
    }
  }
  /** Asked by the Match for everyone who wants to watch: '' or why not. People in the same custom lobby always may. */
  mayWatch(uid: number, id: string): string {
    const l = this.live(id);
    if (!l) return 'That duel is over.';
    if (this.rel(uid).owner || this.room(l.code)?.uids.includes(uid)) return '';
    return l.uids.every((u) => u < 0 || this.may(uid, u, 'watch')) ? '' : 'This duel is not open to watch for you.';
  }
  /** The live list; a duel with someone who appears offline is not in it, except for the owner. */
  lives(all: boolean): LiveMatch[] {
    return this.sql.exec<{ data: string }>('SELECT data FROM live ORDER BY at DESC LIMIT 30').toArray().map((r) => JSON.parse(r.data) as Live)
      .filter((l) => all || !l.uids.some((u) => u > 0 && this.rel(u).privacy.hidden))
      .map((l) => ({ id: l.id, kit: l.kit, ...(l.own ? { own: l.own } : {}), map: l.map, ...(l.sides ? { mode: l.mode, sides: l.sides } : {}), players: l.uids.map((u) => (u < 0 ? { bot: true, ...l.bots![u]! } : this.person(u))), score: l.score, since: l.since, watchers: l.watchers, custom: l.custom, ...(l.ranked ? { ranked: true } : {}), watch: l.watch }));
  }
}
