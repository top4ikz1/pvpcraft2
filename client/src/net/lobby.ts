/**
 * The lobby connection: who is online and what they do, the Quick Duel queue with the kits ticked, the map vote, the
 * "a human is ready" switch offer, the activity feed, region and ping (sections 16, 19, 20, 34). It reconnects by
 * itself with a growing pause and says when the server cannot be reached (section 4: offer offline bots).
 */
import { socketUrl } from '../core/api.ts';
import { setStatus } from '../core/ui.ts';
import { note } from '../core/errors.ts';
import { settings } from '../core/settings.ts';
import { MODE_ORDER } from '../../../shared/src/config/modes.ts';
import { KIT_ORDER, type KitId } from '../../../shared/src/config/game.ts';
import { rankedKits } from '../../../shared/src/progress/ranks.ts';
import type { VoteHow } from '../../../shared/src/world/maps.ts';
import type { DuelRules, LiveMatch, RoomLine } from '../../../shared/src/social/social.ts';
import type { ModeId } from '../../../shared/src/config/modes.ts';

export interface OnlineEntry { username: string; nick: string; skin: string; nc?: string; state: string; kit: string; since: number; mode?: ModeId; modes?: ModeId[]; t?: string; /** Kits they look for, and whether for ranked duels. */ kits?: KitId[]; ranked?: boolean }
/** `mode`: a match of more than two; the names are then the sides'. */
export interface FeedItem { at: number; kind: 'duel'; mode?: ModeId; winner: { nick: string; bot: boolean }; loser: { nick: string; bot: boolean }; score: [number, number]; kit: string }
/** `rules` and `code`: a challenge or a duel in a custom lobby. `how` then also says 'picked' or 'random' (no vote). */
export interface Matched { matchId: string; kit: string; map: string; how?: VoteHow | 'picked' | 'random'; rules?: DuelRules; code?: string; votes?: [string | null, string | null]; region: string; regionName: string; opponent: { username: string; nick: string; skin: string; t?: string };
  /** It moves tiers. */
  ranked?: boolean;
  /** A match of more than two: everybody in seat order, and which one is you. */
  mode?: ModeId; sides?: number[]; players?: Seat[]; you?: number; kitHow?: string }
export interface Seat { username: string; nick: string; skin: string; gear?: string; bot?: boolean; t?: string }
/** The vote before a match of more than two (sections 14 and 16): one of three arenas and one of three kits. */
export interface GroupVote { /** Your own kit so far, in the modes where everybody picks their own (Capture the Flag). */ kit?: KitId; id: string; mode: ModeId; maps: string[]; kits: KitId[]; ms: number; players: Seat[]; sides: number[]; you: number; rules?: DuelRules; code?: string; ranked?: boolean }
export interface Offer { nick: string; username: string; skin: string; ranked?: boolean }
/** Two players found each other: each votes for a map (section 16, a vote since 2026-12-21). */
export interface VoteStart { id: string; kit: KitId; maps: string[]; ms: number; last: string; opponent: { username: string; nick: string; skin: string; t?: string }; rules?: DuelRules; ranked?: boolean }

/** The kits this player queues for: the ticked ones, in the usual order, never none. Ranked: only those that have tiers. */
export function queueKits(ranked = false): KitId[] {
  const ticked = KIT_ORDER.filter((k) => settings.s.queueKits.includes(k));
  if (ranked) {
    const list = rankedKits(ticked.length ? ticked : [settings.s.lastKit]);
    return list.length ? list : ['sword'];
  }
  return ticked.length ? ticked : [settings.s.lastKit];
}
/** Quick Duel is among what is looked for, and it is set to ranked. */
export const wantsRanked = (): boolean => settings.s.ranked && queueModes().includes('duel');
/** The ways to play people on Home (a card each), and the modes behind each card. */
export type PeopleMode = 'quick' | 'team' | 'last' | 'ctf' | 'bed';
export const PEOPLE_MODES: PeopleMode[] = ['quick', 'team', 'last', 'ctf', 'bed'];
export const isPeopleMode = (m: string): m is PeopleMode => (PEOPLE_MODES as string[]).includes(m);
export function modesOf(m: PeopleMode): ModeId[] {
  return m === 'team' ? settings.s.teamSizes : m === 'bed' ? settings.s.bedKinds : m === 'quick' ? ['duel'] : [m];
}
/** The card a mode belongs to. */
export const cardOf = (m: ModeId): PeopleMode => (m === 'duel' ? 'quick' : m === 'team2' || m === 'team3' ? 'team' : m === 'bedquick' || m === 'bedfull' ? 'bed' : m);
/** The ways to play this player looks for: the one picked on Home and the others ticked there (section 19). */
export function queueModes(): ModeId[] {
  const { homeMode, alsoModes } = settings.s, pick = isPeopleMode(homeMode) ? homeMode : 'quick', all = new Set([...modesOf(pick), ...alsoModes.flatMap(modesOf)]);
  return MODE_ORDER.filter((m) => all.has(m));
}

/** What everybody sees at this moment: who is online, who waits, the public custom lobbies and the duels going on. */
interface Now { online: OnlineEntry[]; waiting: Record<string, number>; est: number | null; rooms: RoomLine[]; live: LiveMatch[] }
type Msg =
  | { t: 'hello'; region: string; regionName: string; feed: FeedItem[] } & Now
  | { t: 'presence' } & Now
  | { t: 'kicked'; reason: string; ban: boolean }
  | { t: 'unqueued'; why?: string }
  /** Your party's leader started looking, and you go along. */
  | { t: 'pulled'; modes: ModeId[]; by: string }
  /** "Fill with bots" with nobody else waiting: the match runs on this computer. */
  | { t: 'solo'; mode: ModeId }
  | { t: 'gvote' } & GroupVote
  | { t: 'gvoted'; id: string; i: number; map: string | null; kit: KitId | null }
  | { t: 'voteover'; reason: string }
  | { t: 'feed'; item: FeedItem }
  | { t: 'matched' } & Matched
  | { t: 'offer' } & Offer
  | { t: 'vote' } & VoteStart
  | { t: 'voted'; id: string; map: string | null }
  | { t: 'requeue'; reason: string }
  | { t: 'error'; error: string };

type Listener = () => void;

class Lobby {
  online: OnlineEntry[] = [];
  feed: FeedItem[] = [];
  waiting: Record<string, number> = {};
  est: number | null = null;
  rooms: RoomLine[] = [];
  live: LiveMatch[] = [];
  region = '';
  connected = false;
  /** Why the last connection failed, for the screens to show. */
  problem = '';
  /** On its way for the first time: no need to say anything is wrong yet. */
  get connecting(): boolean {
    return this.wanted && !this.connected && !this.problem;
  }
  private ws: WebSocket | null = null;
  private wanted = false;
  /** The connection being made right now. Three screens asking at the start made three of them, and every message came
   * three times (found 2026-12-23): only the newest one counts. */
  private opening = 0;
  private turn = 0;
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pingSent = 0;
  private listeners = new Set<Listener>();
  onMatched: ((m: Matched) => void) | null = null;
  onOffer: ((o: Offer) => void) | null = null;
  onError: ((e: string) => void) | null = null;
  onVote: ((v: VoteStart) => void) | null = null;
  onVoted: ((id: string, map: string | null) => void) | null = null;
  onRequeue: ((reason: string) => void) | null = null;
  /** Taken out of the queue by the server (you went into a custom lobby). */
  onUnqueued: ((why: string) => void) | null = null;
  onPulled: ((modes: ModeId[], by: string) => void) | null = null;
  onSolo: ((mode: ModeId) => void) | null = null;
  onGroupVote: ((v: GroupVote) => void) | null = null;
  onGroupVoted: ((id: string, i: number, map: string | null, kit: KitId | null) => void) | null = null;
  /** A challenge's map vote ended without a duel. */
  onVoteOver: ((reason: string) => void) | null = null;
  /** The owner disconnected this player, or banned them. */
  onKicked: ((reason: string, ban: boolean) => void) | null = null;
  private hooks = new Set<(m: Record<string, unknown>) => void>();
  queued = false;

  /** Every message as it came, before the screens draw: friends, chat, parties and lobbies (net/social.ts) read here. */
  hook(f: (m: Record<string, unknown>) => void): void {
    this.hooks.add(f);
  }

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(): void {
    for (const f of this.listeners) f();
  }

  connect(): void {
    this.wanted = true;
    setStatus({ connecting: this.connecting });
    if (this.ws || this.opening) return;
    void this.open();
  }

  disconnect(): void {
    this.wanted = false;
    this.opening = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.ws?.close(1000, 'bye');
    this.ws = null;
    this.setConnected(false);
  }

  /** Reconnect now (after a skin or nickname change, so others see it). */
  refresh(): void {
    if (!this.wanted) return;
    this.ws?.close(1000, 'refresh');
    this.ws = null;
    void this.open();
  }

  private async open(): Promise<void> {
    const me = (this.opening = ++this.turn);
    let url: string;
    try {
      url = await socketUrl('/ws/lobby');
    } catch (e) {
      if (this.opening !== me) return;
      this.opening = 0;
      this.problem = (e as Error).message;
      this.scheduleRetry();
      return;
    }
    if (this.opening !== me || !this.wanted) return;
    this.opening = 0;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onmessage = (ev) => {
      if (this.ws !== ws || typeof ev.data !== 'string') return;
      if (ev.data === 'pong') {
        setStatus({ ping: Math.round(performance.now() - this.pingSent) });
        return;
      }
      let m: Msg;
      try {
        m = JSON.parse(ev.data) as Msg;
      } catch {
        return;
      }
      this.handle(m);
    };
    ws.onopen = () => {
      if (this.ws !== ws) return ws.close(1000, 'old');
      this.retry = 0;
      this.problem = '';
      this.setConnected(true);
      this.ping();
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.ping(), 15_000);
      // Re-join the queue after a reconnect.
      if (this.queued && !this.pulled.length) this.sendQueue();
      else if (this.queued) {
        // I was waiting as part of a party; the party went on without me.
        this.queued = false;
        this.pulled = [];
        this.onUnqueued?.('You lost the connection and are out of the queue.');
      }
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.setConnected(false);
      if (ev.code === 4001) {
        this.problem = ev.reason || 'A new version is out. Reload the page.';
        this.wanted = false;
        this.emit();
        return;
      }
      if (ev.code === 4403) {
        // The owner sent this player away: it stays closed until they press Retry or come back.
        this.wanted = false;
        this.problem ||= 'The owner disconnected you.';
        this.emit();
        return;
      }
      if (ev.code === 4401) this.problem = 'Please log in again.';
      else this.problem = "Can't reach the game server. Training against bots still works.";
      note(`lobby closed ${ev.code}`);
      this.scheduleRetry();
    };
  }

  private scheduleRetry(): void {
    this.setConnected(false);
    if (!this.wanted) return;
    this.retry++;
    const wait = Math.min(30_000, 1000 * 2 ** Math.min(5, this.retry - 1));
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.wanted && !this.ws && !this.opening) void this.open();
    }, wait);
    this.emit();
  }

  private setConnected(on: boolean): void {
    this.connected = on;
    setStatus({ online: on, connecting: this.connecting, region: this.region });
    this.emit();
  }

  private ping(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.pingSent = performance.now();
    this.ws.send('ping'); // answered by the server without waking it (free)
  }

  private now(m: Now): void {
    this.online = m.online;
    this.waiting = m.waiting;
    this.est = m.est;
    this.rooms = m.rooms ?? [];
    this.live = m.live ?? [];
  }

  private handle(m: Msg): void {
    switch (m.t) {
      case 'hello':
        this.region = m.regionName;
        this.feed = m.feed;
        this.now(m);
        setStatus({ region: m.regionName, online: true });
        break;
      case 'presence':
        this.now(m);
        break;
      case 'kicked':
        this.problem = m.reason;
        this.onKicked?.(m.reason, m.ban);
        break;
      case 'unqueued':
        this.queued = false;
        this.onUnqueued?.(m.why ?? '');
        break;
      case 'pulled':
        this.pulled = m.modes;
        this.onPulled?.(m.modes, m.by);
        break;
      case 'solo':
        this.onSolo?.(m.mode);
        break;
      case 'gvote':
        this.onGroupVote?.(m);
        break;
      case 'gvoted':
        this.onGroupVoted?.(m.id, m.i, m.map, m.kit);
        break;
      case 'voteover':
        this.queued = false;
        this.onVoteOver?.(m.reason);
        break;
      case 'feed':
        this.feed = [m.item, ...this.feed].slice(0, 20);
        break;
      case 'matched':
        this.queued = false;
        this.onMatched?.(m);
        break;
      case 'offer':
        this.onOffer?.(m);
        break;
      case 'vote':
        this.onVote?.(m);
        break;
      case 'voted':
        this.onVoted?.(m.id, m.map);
        break;
      case 'requeue':
        this.queued = true;
        this.onRequeue?.(m.reason);
        break;
      case 'error':
        this.onError?.(m.error);
        break;
    }
    for (const f of this.hooks) f(m as unknown as Record<string, unknown>);
    this.emit();
  }

  send(m: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  private sendQueue(): boolean {
    // The kits of a duel; bigger matches take all that are ticked, so without a duel nothing is left out.
    const ranked = wantsRanked();
    return this.send({ t: 'queue', kits: queueKits(ranked), modes: queueModes(), last: settings.s.lastMap, ...(ranked ? { ranked } : {}) });
  }

  /** What the party's leader looks for while I go along with them; empty when I look myself. */
  pulled: ModeId[] = [];
  queue(): boolean {
    this.pulled = [];
    this.queued = this.sendQueue();
    return this.queued;
  }

  /** Vote for a map, or for any (null). */
  vote(id: string, map: string | null): void {
    this.send({ t: 'vote', id, map });
  }

  /** Everybody waiting for this mode starts now, with bots in the free places. */
  fill(mode: ModeId, level: number): void {
    this.send({ t: 'fill', mode, level });
  }
  /** My vote for an arena and a kit (null: any). */
  castGroup(id: string, map: string | null, kit: KitId | null): void {
    this.send({ t: 'gcast', id, map, kit });
  }

  cancel(): void {
    this.queued = false;
    this.send({ t: 'cancel' });
  }

  /** What this player is doing, for the others. `id`: the duel being watched. `keep`: the duel is over, and its chat
   *  stays open on the result screen. */
  state(s: 'menu' | 'bot' | 'match' | 'warmup' | 'training' | 'watch', id?: string, keep = false, mode?: ModeId): void {
    this.send({ t: 'state', s, ...(id ? { id } : {}), ...(keep ? { keep } : {}), ...(mode ? { mode } : {}) });
  }

  /** The duel this player is in, if others may see it. */
  duelOf(username: string): LiveMatch | undefined {
    return this.live.find((l) => l.players.some((p) => p.username === username));
  }

  /** Open (or close) a bot duel in this kit to a human who queues for it (section 20). */
  switchable(on: boolean, kit?: KitId): void {
    this.send({ t: 'switchable', on, kit });
  }

  answerOffer(accept: boolean): void {
    this.send({ t: 'switch', accept });
  }
}

export const lobby = new Lobby();
