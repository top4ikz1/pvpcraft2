/**
 * Everything the social screens show (spec sections 19, 25, 28 to 31, 41): the friends list and this week's table, the
 * chats, private conversations, my party, my custom lobby, invites, announcements and events. The lobby socket keeps it
 * up to date; the screens only draw it. Who may do what is decided on the server.
 */
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { toast } from '../core/ui.ts';
import { lobby, type OnlineEntry } from './lobby.ts';
import type {
  Board, Channel, ChatMsg, DuelSetup, Friend, Invite, InviteKind, LiveMatch, PartyView, Person, PlayerCard, ReportReason, RoomView, SocialList, Talk, WeekRow,
} from '../../../shared/src/social/social.ts';

export interface Chat { rows: ChatMsg[]; more: boolean; /** The newest page is here. */ loaded: boolean; asked: number }
/** My challenge that waits for an answer. */
export interface Challenging { id: string; who: Person; until: number; setup: DuelSetup }

type Raw = Record<string, unknown>;
/** Something the corner cards, sounds or screens react to once. */
export type SocialEvent =
  | { t: 'chat'; m: ChatMsg; mine: boolean }
  | { t: 'request'; from: Person }
  | { t: 'accepted'; from: Person }
  | { t: 'invite'; invite: Invite }
  | { t: 'uninvited'; id: string }
  | { t: 'challenging'; c: Challenging }
  | { t: 'answered' }
  | { t: 'online'; who: Friend }
  | { t: 'gift'; item: string; name: string }
  | { t: 'look'; key: string }
  | { t: 'board'; fresh: Board }
  | { t: 'room'; now: RoomView | null; was: RoomView | null }
  | { t: 'party'; now: PartyView | null; was: PartyView | null };

/** The key of one chat: a channel, or a private conversation. */
export const chatKey = (ch: Channel, with_ = ''): string => (ch === 'dm' ? `dm:${with_.toLowerCase()}` : ch);
const EMPTY: Board = { announcements: [], events: [] };
const WHAT: Record<InviteKind, string> = { party: 'your party', room: 'your lobby', challenge: 'your duel' };

class Social {
  list: SocialList | null = null;
  week: WeekRow[] = [];
  /** Why the friends list could not be loaded. */
  problem = '';
  loading = false;
  talks: Talk[] = [];
  party: PartyView | null = null;
  room: RoomView | null = null;
  invites: Invite[] = [];
  board: Board = EMPTY;
  challenging: Challenging | null = null;
  /** No more messages until this moment (the spam limit). */
  slowUntil = 0;
  /** New messages in the party, lobby and duel chats since they were last looked at. */
  fresh: Record<string, number> = {};
  /** The chats on screen right now: what arrives there counts as read. */
  private looking: string[] = [];
  private chats = new Map<string, Chat>();
  private listeners = new Set<() => void>();
  private events = new Set<(e: SocialEvent) => void>();
  private queued = false;
  /** Friends online at the last look, and when the others left. */
  private here = new Set<string>();
  private left = new Map<string, number>();
  private greeted = false;
  private reload: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    lobby.hook((m) => this.take(m));
    account.on((u) => {
      if (u) return;
      Object.assign(this, { list: null, week: [], problem: '', talks: [], party: null, room: null, invites: [], board: EMPTY, challenging: null, fresh: {}, looking: [], greeted: false });
      this.chats.clear();
      this.here.clear();
      this.left.clear();
      this.emit();
    });
  }

  on(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
  /** Things that happen once: a message, an invite, a friend coming online. */
  when(f: (e: SocialEvent) => void): () => void {
    this.events.add(f);
    return () => this.events.delete(f);
  }
  private emit(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      for (const f of [...this.listeners]) f();
    });
  }
  private tell(e: SocialEvent): void {
    for (const f of [...this.events]) f(e);
  }

  // ---------------------------------------------------------------- the friends list

  async load(): Promise<void> {
    if (!account.user) return;
    this.loading = true;
    this.emit();
    try {
      const r = await api<{ list: SocialList; week: WeekRow[] }>('GET', '/api/social');
      this.list = r.list;
      this.week = r.week;
      this.problem = '';
      this.greet();
    } catch (e) {
      this.problem = (e as Error).message;
    }
    this.loading = false;
    this.emit();
  }
  /** Load again in a moment: several changes at once are one request. */
  private soon(): void {
    if (this.reload) clearTimeout(this.reload);
    this.reload = setTimeout(() => {
      this.reload = null;
      void this.load();
    }, 250);
  }

  friend(username: string): Friend | undefined {
    return this.list?.friends.find((f) => f.username === username);
  }
  blocked(username: string): boolean {
    return !!this.list?.blocked.some((p) => p.username === username);
  }
  muted(username: string): boolean {
    return !!this.list?.muted.some((p) => p.username === username);
  }
  entry(username: string): OnlineEntry | undefined {
    return lobby.online.find((o) => o.username === username);
  }
  /** Requests and invites waiting for an answer. */
  get waiting(): number {
    return (this.list?.incoming.length ?? 0) + this.openInvites().length;
  }
  openInvites(): Invite[] {
    const now = Date.now();
    return this.invites.filter((i) => i.until > now);
  }
  get unread(): number {
    return this.talks.reduce((n, t) => n + t.unread, 0);
  }

  /**
   * One change to who I know: request, accept, decline, cancel, remove, block, unblock, mute, unmute. Shows its own
   * error and returns whether it worked.
   */
  async act(action: string, body: { username?: string; code?: string }, done = ''): Promise<boolean> {
    try {
      const r = await api<{ done?: string; nick?: string }>('POST', `/api/social/${action}`, body);
      const nick = r.nick ?? body.username ?? 'They';
      const say = done || (action === 'request' ? (r.done === 'friends' ? `${nick} is your friend now.` : `Friend request sent to ${nick}.`) : action === 'accept' ? `${nick} is your friend now.` : '');
      if (say) toast(say.replace('{nick}', nick), 'good');
      if (action === 'block' || action === 'mute') this.hush(body.username ?? '');
      await this.load();
      return true;
    } catch (e) {
      toast((e as Error).message, 'bad');
      return false;
    }
  }
  /** Someone I just blocked or muted: what they wrote goes from my screen at once. */
  private hush(username: string): void {
    for (const c of this.chats.values()) c.rows = c.rows.filter((m) => m.from.username !== username);
    this.talks = this.talks.filter((t) => t.with.username !== username);
  }
  async card(username: string): Promise<PlayerCard> {
    return (await api<{ card: PlayerCard }>('POST', '/api/social/card', { username })).card;
  }
  async report(username: string, reason: ReportReason, note: string, message = 0): Promise<void> {
    await api('POST', '/api/social/report', { username, reason, note, message });
  }
  async newCode(): Promise<void> {
    const r = await api<{ code: string }>('POST', '/api/social/code', {});
    if (this.list) this.list.code = r.code;
    this.emit();
  }

  // ---------------------------------------------------------------- chat

  chat(key: string): Chat {
    let c = this.chats.get(key);
    if (!c) this.chats.set(key, (c = { rows: [], more: false, loaded: false, asked: 0 }));
    return c;
  }
  /** This chat is on screen: it gets its history and counts as read, until the returned function is called. */
  look(ch: Channel, with_ = ''): () => void {
    const key = chatKey(ch, with_);
    this.looking.push(key);
    this.tell({ t: 'look', key });
    if (!this.chat(key).loaded) this.ask(ch, with_);
    this.read(ch, with_);
    return () => {
      const i = this.looking.indexOf(key);
      if (i >= 0) this.looking.splice(i, 1);
    };
  }
  private read(ch: Channel, with_: string): void {
    const key = chatKey(ch, with_);
    if (this.fresh[key]) {
      delete this.fresh[key];
      this.emit();
    }
    if (ch !== 'dm') return;
    const t = this.talks.find((x) => chatKey('dm', x.with.username) === key);
    if (!t?.unread) return;
    t.unread = 0;
    lobby.send({ t: 'read', with: with_ });
    this.emit();
  }
  /** Ask for the newest page, or the one before what is here. */
  ask(ch: Channel, with_ = ''): void {
    const c = this.chat(chatKey(ch, with_));
    if (Date.now() - c.asked < 1500) return;
    c.asked = Date.now();
    if (!lobby.send({ t: 'history', ch, with: with_ || undefined, before: c.loaded ? c.rows[0]?.id ?? 0 : 0 })) c.asked = 0;
  }
  say(ch: Channel, text: string, o: { to?: string; re?: number; team?: boolean } = {}): boolean {
    if (Date.now() < this.slowUntil) return false;
    if (lobby.send({ t: 'say', ch, text, to: o.to, re: o.re, ...(o.team ? { team: true } : {}) })) return true;
    toast("You are not connected right now. Your message was not sent.", 'bad');
    return false;
  }
  /** The duel chat starts empty with each duel. */
  clearMatchChat(): void {
    this.chats.delete('match');
    delete this.fresh['match'];
    this.emit();
  }

  // ---------------------------------------------------------------- party, lobby, invites

  private send(m: Raw): boolean {
    if (lobby.send(m)) return true;
    toast("You are not connected to the game server right now.", 'bad');
    return false;
  }
  partyDo(what: 'leave' | 'lobby' | 'kick' | 'lead', who?: string): void {
    this.send({ t: 'party', do: what, who });
  }
  roomDo(what: string, more: Raw = {}): boolean {
    return this.send({ t: 'room', do: what, ...more });
  }
  invite(kind: InviteKind, to: string, setup?: DuelSetup): boolean {
    return this.send({ t: 'invite', kind, to, setup });
  }
  answer(id: string, yes: boolean): void {
    this.invites = this.invites.filter((i) => i.id !== id);
    this.send({ t: 'answer', id, yes });
    this.tell({ t: 'uninvited', id });
    this.emit();
  }
  takeBack(): void {
    if (!this.challenging) return;
    this.send({ t: 'uninvite', id: this.challenging.id });
    this.challenging = null;
    this.tell({ t: 'answered' });
    this.emit();
  }
  /** The duel someone is in, if there is one to watch. */
  duelOf(username: string): LiveMatch | undefined {
    return lobby.duelOf(username);
  }

  // ---------------------------------------------------------------- what the server says

  private take(m: Raw): void {
    switch (m['t']) {
      case 'hello': {
        this.chats.clear();
        this.chats.set('lobby', { rows: (m['chat'] as ChatMsg[] | undefined) ?? [], more: ((m['chat'] as ChatMsg[] | undefined)?.length ?? 0) >= 30, loaded: true, asked: 0 });
        this.talks = (m['talks'] as Talk[] | undefined) ?? [];
        this.party = (m['party'] as PartyView | null | undefined) ?? null;
        const was = this.room;
        this.room = (m['room'] as RoomView | null | undefined) ?? null;
        this.invites = (m['invites'] as Invite[] | undefined) ?? [];
        this.takeBoard(m['board'] as Board | undefined);
        this.challenging = null;
        for (const i of this.invites) this.tell({ t: 'invite', invite: i });
        if (!!was !== !!this.room) this.tell({ t: 'room', now: this.room, was });
        this.greeted = false;
        void this.load();
        break;
      }
      case 'presence': this.greet(); break;
      case 'chat': this.heard(m['m'] as ChatMsg); break;
      case 'history': {
        const ch = m['ch'] as Channel, c = this.chat(chatKey(ch, String(m['with'] ?? '')));
        const rows = (m['rows'] as ChatMsg[]) ?? [], known = new Set(rows.map((r) => r.id));
        c.rows = m['before'] ? [...rows, ...c.rows.filter((r) => !known.has(r.id))] : [...rows, ...c.rows.filter((r) => !known.has(r.id) && r.id > (rows.at(-1)?.id ?? 0))];
        c.more = m['more'] === true;
        c.loaded = true;
        c.asked = 0;
        break;
      }
      case 'gone': for (const c of this.chats.values()) c.rows = c.rows.filter((r) => r.id !== m['id']); break;
      case 'slow': this.slowUntil = Date.now() + (Number(m['ms']) || 3000); break;
      case 'oops':
        toast(String(m['error']), 'bad');
        if (m['id'] && this.challenging?.id === m['id']) {
          this.challenging = null;
          this.tell({ t: 'answered' });
        }
        break;
      case 'party': {
        const was = this.party;
        this.party = (m['party'] as PartyView | null) ?? null;
        if (m['why']) toast(String(m['why']), 'info');
        if (!this.party) this.chats.delete('party');
        this.tell({ t: 'party', now: this.party, was });
        break;
      }
      case 'room': {
        const was = this.room;
        this.room = (m['room'] as RoomView | null) ?? null;
        if (m['why']) toast(String(m['why']), 'info');
        if (this.room?.code !== was?.code) this.chats.delete('room');
        this.tell({ t: 'room', now: this.room, was });
        break;
      }
      case 'invite': {
        const i = m['invite'] as Invite;
        this.invites = [...this.invites.filter((x) => x.id !== i.id && !(x.kind === i.kind && x.from.username === i.from.username)), i];
        this.tell({ t: 'invite', invite: i });
        setTimeout(() => this.emit(), Math.max(0, i.until - Date.now()) + 50);
        break;
      }
      case 'uninvited':
        this.invites = this.invites.filter((x) => x.id !== m['id']);
        this.tell({ t: 'uninvited', id: String(m['id']) });
        break;
      case 'challenging':
        this.challenging = { id: String(m['id']), who: m['who'] as Person, until: Number(m['until']), setup: m['setup'] as DuelSetup };
        this.tell({ t: 'challenging', c: this.challenging });
        setTimeout((c: Challenging) => {
          if (this.challenging?.id !== c.id) return;
          this.challenging = null;
          toast(`${c.who.nick} did not answer.`, 'info');
          this.tell({ t: 'answered' });
          this.emit();
        }, Math.max(0, this.challenging.until - Date.now()) + 300, this.challenging);
        break;
      case 'note': this.note(m); break;
      case 'matched': case 'vote':
        // A duel starts: every open challenge of mine is settled.
        if (this.challenging) {
          this.challenging = null;
          this.tell({ t: 'answered' });
        }
        break;
      case 'social':
        if (m['why'] === 'request') this.tell({ t: 'request', from: m['from'] as Person });
        if (m['why'] === 'accepted') this.tell({ t: 'accepted', from: m['from'] as Person });
        this.soon();
        break;
      case 'gift':
        void account.refresh();
        this.tell({ t: 'gift', item: String(m['item']), name: String(m['name']) });
        break;
      case 'taken': void account.refresh().then(() => settings.onlyEarned()); break;
      case 'board': this.takeBoard(m['board'] as Board, true); break;
      default: return;
    }
    this.emit();
  }

  private note(m: Raw): void {
    const who = m['who'] as Person, what = m['what'] as InviteKind;
    switch (m['kind']) {
      case 'sent': toast(`Invite sent to ${who.nick}.`, 'good'); break;
      case 'joined': toast(`${who.nick} joined ${WHAT[what]}.`, 'good'); break;
      case 'declined': toast(what === 'challenge' ? `${who.nick} can not duel right now.` : `${who.nick} said no to ${WHAT[what]}.`, 'info'); break;
      default:
    }
    if (what === 'challenge' && this.challenging && this.challenging.id === m['id']) {
      this.challenging = null;
      this.tell({ t: 'answered' });
    }
  }

  private heard(m: ChatMsg): void {
    const key = chatKey(m.ch, m.with), mine = m.from.username === account.user?.username;
    const c = this.chat(key);
    if (!c.rows.some((r) => r.id === m.id)) c.rows = [...c.rows, m].slice(-400);
    if (m.ch === 'dm') {
      const old = this.talks.find((t) => chatKey('dm', t.with.username) === key);
      const with_ = mine ? old?.with ?? this.known(m.with ?? '') : m.from;
      const open = this.looking.includes(key) && !document.hidden;
      this.talks = [{ with: with_, last: m, unread: mine || open ? 0 : (old?.unread ?? 0) + 1 }, ...this.talks.filter((t) => t !== old)];
      if (open && !mine) lobby.send({ t: 'read', with: m.with });
    } else if (!mine && !this.looking.includes(key)) this.fresh[key] = (this.fresh[key] ?? 0) + 1;
    this.tell({ t: 'chat', m, mine });
  }
  /** What is known about a player by name: from the friends, the people online, or just the name. */
  known(username: string): Person {
    return this.friend(username) ?? this.entry(username) ?? this.talks.find((t) => t.with.username === username)?.with ?? { username, nick: username, skin: 's1' };
  }

  private takeBoard(b: Board | undefined, live = false): void {
    if (!b) return;
    const had = new Set([...this.board.announcements.map((a) => `a${a.id}`), ...this.board.events.map((e) => `e${e.id}`)]);
    this.board = b;
    this.tell({ t: 'board', fresh: { announcements: b.announcements.filter((a) => !had.has(`a${a.id}`)), events: live ? b.events.filter((e) => !had.has(`e${e.id}`)) : b.events } });
  }

  /** Friends who came online since the last look. Someone who was here two minutes ago only had a bad connection. */
  private greet(): void {
    if (!this.list) return;
    const now = Date.now(), first = !this.greeted;
    this.greeted = true;
    for (const f of this.list.friends) {
      const on = !!this.entry(f.username), was = this.here.has(f.username);
      if (on && !was) {
        this.here.add(f.username);
        if (!first && now - (this.left.get(f.username) ?? 0) > 120_000) this.tell({ t: 'online', who: f });
      } else if (!on && was) {
        this.here.delete(f.username);
        this.left.set(f.username, now);
      }
    }
  }
}

export const social = new Social();
