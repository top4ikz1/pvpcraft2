/**
 * Quick Duel queue (sections 16, 19, 20): one click from Home for every kit ticked, a bot offer after 15 s (or at
 * once when nobody else is online, or when "Bot right away" is on), warm-up while waiting, the map vote once a player
 * is found, and the switch to a human who arrives before round 1 of a bot duel. The queue stays on while the player
 * looks at other menus.
 */
import { lobby, type Matched } from './lobby.ts';
import { nav, toast } from '../core/ui.ts';
import { showVote, opponentVoted, settleVote, closeVote } from '../screens/vote.ts';
import { mapInfo } from '../game/map-info.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { QUEUE } from '../../../shared/src/config/game.ts';
import { note } from '../core/errors.ts';

type Listener = () => void;

class Queue {
  /** 'vote': a player was found and the two are voting for a map. */
  state: 'idle' | 'queued' | 'vote' = 'idle';
  since = 0;
  /** The bot offer is showing (15 s without a human). */
  offerBot = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  /** The match screen registers here so a match found during warm-up or a bot duel takes over at once. */
  onMatch: ((m: Matched) => void) | null = null;
  /** The game screen pauses a warm-up or bot duel while the map vote shows. */
  onVote: (() => void) | null = null;

  constructor() {
    lobby.onMatched = (m) => this.matched(m);
    lobby.onVote = (v) => {
      note('vote start');
      this.state = 'vote';
      this.offerBot = false;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      sound.play('match-found', 'ui', { vol: 0.9 });
      this.onVote?.();
      showVote(v);
      this.emit();
    };
    lobby.onVoted = (id, map) => opponentVoted(id, map);
    // The other player left during the vote, or the match could not start: back to looking.
    lobby.onRequeue = (reason) => {
      closeVote();
      toast(reason, 'info');
      this.resume();
    };
    // Going into a custom lobby takes you out of the queue.
    lobby.onUnqueued = () => {
      if (this.state === 'queued') this.stop();
    };
    // A challenge or a custom duel fell through at the map vote: back to where you were, never into the queue.
    lobby.onVoteOver = (reason) => {
      closeVote();
      toast(reason, 'info');
      if (this.state === 'vote') this.stop();
    };
    lobby.onError = (e) => {
      closeVote();
      toast(e, 'bad');
      if (this.state === 'vote') this.resume();
    };
  }

  private resume(): void {
    this.state = 'queued';
    lobby.queued = true;
    this.watch();
    this.emit();
  }

  private watch(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.offerBot && Date.now() - this.since >= QUEUE.botOfferMs) {
        this.offerBot = true;
        sound.ui('open');
      }
      this.emit();
    }, 500);
  }

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(): void {
    for (const f of this.listeners) f();
  }

  get waitedS(): number {
    return this.state === 'queued' ? (Date.now() - this.since) / 1000 : 0;
  }

  /** Start looking for a human. Returns false when the server is not reachable. */
  start(): boolean {
    if (this.state !== 'idle') return true;
    if (!lobby.queue()) return false;
    settings.set('lastMode', 'quickduel');
    this.state = 'queued';
    this.since = Date.now();
    this.offerBot = settings.s.fillBotNow || lobby.est === null;
    this.watch();
    note('queue start');
    this.emit();
    return true;
  }

  /** Leave the queue (not possible during the 10 s map vote). */
  cancel(): void {
    if (this.state !== 'queued') return;
    lobby.cancel();
    this.stop();
  }

  private stop(): void {
    this.state = 'idle';
    this.offerBot = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.emit();
  }

  private matched(m: Matched): void {
    note(`matched ${m.matchId}`);
    // The vote shows its result over the loading duel for a moment and closes by itself.
    const shown = settleVote(m);
    this.stop();
    if (!m.rules) settings.set('lastMap', m.map);
    if (!shown) sound.play('match-found', 'ui', { vol: 0.9 });
    if (this.onMatch) this.onMatch(m);
    else nav.go('game', { mode: 'online', matchId: m.matchId, region: m.regionName, opponent: m.opponent, kit: m.kit, map: m.map, ...(m.rules ? { rules: m.rules, code: m.code ?? '' } : {}) });
  }
}

export const queue = new Queue();
