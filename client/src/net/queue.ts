/**
 * Quick Duel queue (sections 16, 19, 20): one click from Home for every kit ticked, a bot offer after 15 s (or at
 * once when nobody else is online, or when "Bot right away" is on), warm-up while waiting, the map ban once a player
 * is found, and the switch to a human who arrives before round 1 of a bot duel. The queue stays on while the player
 * looks at other menus.
 */
import { lobby, type Matched } from './lobby.ts';
import { nav, toast } from '../core/ui.ts';
import { showBan, opponentChose, closeBan } from '../screens/ban.ts';
import { mapInfo } from '../game/map-info.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { QUEUE } from '../../../shared/src/config/game.ts';
import { note } from '../core/errors.ts';

type Listener = () => void;

class Queue {
  /** 'ban': a player was found and the two are banning maps. */
  state: 'idle' | 'queued' | 'ban' = 'idle';
  since = 0;
  /** The bot offer is showing (15 s without a human). */
  offerBot = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  /** The match screen registers here so a match found during warm-up or a bot duel takes over at once. */
  onMatch: ((m: Matched) => void) | null = null;
  /** The game screen pauses a warm-up or bot duel while the map ban shows. */
  onBan: (() => void) | null = null;

  constructor() {
    lobby.onMatched = (m) => this.matched(m);
    lobby.onBan = (b) => {
      note('ban start');
      this.state = 'ban';
      this.offerBot = false;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      sound.play('match-found', 'ui', { vol: 0.9 });
      this.onBan?.();
      showBan(b);
      this.emit();
    };
    lobby.onBanned = (id) => opponentChose(id);
    // The other player left during the ban, or the match could not start: back to looking.
    lobby.onRequeue = (reason) => {
      closeBan();
      toast(reason, 'info');
      this.resume();
    };
    lobby.onError = (e) => {
      closeBan();
      toast(e, 'bad');
      if (this.state === 'ban') this.resume();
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

  /** Leave the queue (not possible during the 10 s map ban). */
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
    const banned = this.state === 'ban';
    closeBan();
    this.stop();
    settings.set('lastMap', m.map);
    if (!banned) sound.play('match-found', 'ui', { vol: 0.9 });
    if (m.bans) {
      const say = (b: string | null) => (b ? mapInfo(b).name : 'nothing');
      toast(`${mapInfo(m.map).name}. You banned ${say(m.bans[0])}, they banned ${say(m.bans[1])}.`, 'info', 3000);
    }
    if (this.onMatch) this.onMatch(m);
    else nav.go('game', { mode: 'online', matchId: m.matchId, region: m.regionName, opponent: m.opponent, kit: m.kit, map: m.map });
  }
}

export const queue = new Queue();
