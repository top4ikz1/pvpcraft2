/**
 * Quick Duel queue (sections 19, 20): one click from Home, a bot offer after 15 s (or at once when nobody else is
 * online, or when "Bot right away" is on), warm-up while waiting, and the switch to a human who arrives before
 * round 1 of a bot duel. The queue stays on while the player looks at other menus.
 */
import { lobby, type Matched } from './lobby.ts';
import { nav } from '../core/ui.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { QUEUE } from '../../../shared/src/config/game.ts';
import { note } from '../core/errors.ts';

type Listener = () => void;

class Queue {
  state: 'idle' | 'queued' = 'idle';
  since = 0;
  /** The bot offer is showing (15 s without a human). */
  offerBot = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  /** The match screen registers here so a match found during warm-up or a bot duel takes over at once. */
  onMatch: ((m: Matched) => void) | null = null;

  constructor() {
    lobby.onMatched = (m) => this.matched(m);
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
    if (this.state === 'queued') return true;
    if (!lobby.queue()) return false;
    settings.set('lastMode', 'quickduel');
    this.state = 'queued';
    this.since = Date.now();
    this.offerBot = settings.s.fillBotNow || lobby.est === null;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.offerBot && Date.now() - this.since >= QUEUE.botOfferMs) {
        this.offerBot = true;
        sound.ui('open');
      }
      this.emit();
    }, 500);
    note('queue start');
    this.emit();
    return true;
  }

  cancel(): void {
    if (this.state === 'idle') return;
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
    this.stop();
    sound.play('match-found', 'ui', { vol: 0.9 });
    if (this.onMatch) this.onMatch(m);
    else nav.go('game', { mode: 'online', matchId: m.matchId, region: m.regionName, opponent: m.opponent });
  }
}

export const queue = new Queue();
