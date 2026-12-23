/**
 * The lobby connection: who is online and what they do, the Quick Duel queue with the kits ticked, the map vote, the
 * "a human is ready" switch offer, the activity feed, region and ping (sections 16, 19, 20, 34). It reconnects by
 * itself with a growing pause and says when the server cannot be reached (section 4: offer offline bots).
 */
import { socketUrl } from '../core/api.ts';
import { setStatus } from '../core/ui.ts';
import { note } from '../core/errors.ts';
import { settings } from '../core/settings.ts';
import { KIT_ORDER, type KitId } from '../../../shared/src/config/game.ts';
import type { VoteHow } from '../../../shared/src/world/maps.ts';

export interface OnlineEntry { username: string; nick: string; skin: string; state: string; kit: string; since: number }
export interface FeedItem { at: number; kind: 'duel'; winner: { nick: string; bot: boolean }; loser: { nick: string; bot: boolean }; score: [number, number]; kit: string }
export interface Matched { matchId: string; kit: string; map: string; how?: VoteHow; votes?: [string | null, string | null]; region: string; regionName: string; opponent: { username: string; nick: string; skin: string } }
export interface Offer { nick: string; username: string; skin: string }
/** Two players found each other: each votes for a map (section 16, a vote since 2026-12-21). */
export interface VoteStart { id: string; kit: KitId; maps: string[]; ms: number; last: string; opponent: { username: string; nick: string; skin: string } }

/** The kits this player queues for: the ticked ones, in the usual order, never none. */
export function queueKits(): KitId[] {
  const ticked = KIT_ORDER.filter((k) => settings.s.queueKits.includes(k));
  return ticked.length ? ticked : [settings.s.lastKit];
}

type Msg =
  | { t: 'hello'; region: string; regionName: string; feed: FeedItem[]; online: OnlineEntry[]; waiting: Record<string, number>; est: number | null }
  | { t: 'presence'; online: OnlineEntry[]; waiting: Record<string, number>; est: number | null }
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
  queued = false;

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
    if (this.ws) return;
    void this.open();
  }

  disconnect(): void {
    this.wanted = false;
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
    let url: string;
    try {
      url = await socketUrl('/ws/lobby');
    } catch (e) {
      this.problem = (e as Error).message;
      this.scheduleRetry();
      return;
    }
    if (!this.wanted) return;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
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
      this.retry = 0;
      this.problem = '';
      this.setConnected(true);
      this.ping();
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.ping(), 15_000);
      // Re-join the queue after a reconnect.
      if (this.queued) this.sendQueue();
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
    this.retryTimer = setTimeout(() => void this.open(), wait);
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

  private handle(m: Msg): void {
    switch (m.t) {
      case 'hello':
        this.region = m.regionName;
        this.feed = m.feed;
        this.online = m.online;
        this.waiting = m.waiting;
        this.est = m.est;
        setStatus({ region: m.regionName, online: true });
        break;
      case 'presence':
        this.online = m.online;
        this.waiting = m.waiting;
        this.est = m.est;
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
    this.emit();
  }

  send(m: Record<string, unknown>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  private sendQueue(): boolean {
    return this.send({ t: 'queue', kits: queueKits(), last: settings.s.lastMap });
  }

  queue(): boolean {
    this.queued = this.sendQueue();
    return this.queued;
  }

  /** Vote for a map, or for any (null). */
  vote(id: string, map: string | null): void {
    this.send({ t: 'vote', id, map });
  }

  cancel(): void {
    this.queued = false;
    this.send({ t: 'cancel' });
  }

  state(s: 'menu' | 'bot' | 'match' | 'warmup' | 'training'): void {
    this.send({ t: 'state', s });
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
