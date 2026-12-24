/**
 * Quick Duel queue (sections 16, 19, 20): one click from Home for every kit ticked, a bot offer after 15 s (or at
 * once when nobody else is online, or when "Bot right away" is on), warm-up while waiting, the map vote once a player
 * is found, and the switch to a human who arrives before round 1 of a bot duel. The queue stays on while the player
 * looks at other menus.
 */
import { lobby, queueKits, queueModes, type Matched } from './lobby.ts';
import { closeGroupVote, groupVoted, settleGroupVote, showGroupVote } from '../screens/group-vote.ts';
import { MODES, kitsFor, type ModeId } from '../../../shared/src/config/modes.ts';
import { DUEL_MAPS, mapsFor } from '../../../shared/src/world/maps.ts';
import { nav, toast } from '../core/ui.ts';
import { showVote, opponentVoted, settleVote, closeVote } from '../screens/vote.ts';
import { mapInfo } from '../game/map-info.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { QUEUE } from '../../../shared/src/config/game.ts';
import { note } from '../core/errors.ts';

type Listener = () => void;

/** What the match screen needs to join this match. */
export function gameParams(m: Matched): Record<string, unknown> {
  return {
    mode: 'online', matchId: m.matchId, region: m.regionName, opponent: m.opponent, kit: m.kit, map: m.map, ...(m.rules ? { rules: m.rules, code: m.code ?? '' } : {}),
    ...(m.sides && m.mode ? { table: { mode: m.mode, sides: m.sides, ...(m.pickups ? { pickups: true } : {}) }, players: m.players, you: m.you ?? 0 } : {}),
  };
}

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

  /** What is being looked for (section 19: several ways to play at once, the first that fills wins). */
  get modes(): ModeId[] {
    return lobby.pulled.length ? lobby.pulled : queueModes();
  }
  /** The ticked modes of more than two, which bots can fill up. */
  get big(): ModeId[] {
    return this.modes.filter((m) => m !== 'duel');
  }

  constructor() {
    lobby.onPulled = (modes, by) => {
      toast(`${by} looks for ${modes.map((m) => MODES[m].name).join(' or ')}. You are in.`, 'info');
      if (this.state === 'queued') return this.emit();
      this.since = Date.now();
      this.offerBot = false;
      this.resume();
    };
    lobby.onSolo = (mode) => {
      this.stop();
      this.solo(mode);
    };
    lobby.onGroupVote = (v) => {
      note('group vote start');
      this.voting();
      showGroupVote(v);
      this.emit();
    };
    lobby.onGroupVoted = (id, i, map, kit) => groupVoted(id, i, map, kit);
    lobby.onMatched = (m) => this.matched(m);
    lobby.onVote = (v) => {
      note('vote start');
      this.voting();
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
    // Going into a custom lobby takes you out of the queue; so does your party's leader, or the server with a reason.
    lobby.onUnqueued = (why) => {
      if (why && why !== 'solo') toast(why, 'info');
      if (this.state === 'queued') this.stop();
    };
    // A challenge or a custom duel fell through at the map vote: back to where you were, never into the queue.
    lobby.onVoteOver = (reason) => {
      closeVote();
      closeGroupVote();
      toast(reason, 'info');
      if (this.state === 'vote') this.stop();
    };
    lobby.onError = (e) => {
      closeVote();
      toast(e, 'bad');
      if (this.state === 'vote') this.resume();
    };
  }

  private voting(): void {
    this.state = 'vote';
    this.offerBot = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    sound.play('match-found', 'ui', { vol: 0.9 });
    this.onVote?.();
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
    if (this.modes.includes('duel')) settings.set('lastMode', 'quickduel');
    this.state = 'queued';
    this.since = Date.now();
    this.offerBot = settings.s.fillBotNow || lobby.est === null;
    this.watch();
    note('queue start');
    this.emit();
    return true;
  }

  /** Bots take the free places now: with everybody who waits for this mode, or alone on this computer. */
  fill(mode: ModeId): void {
    if (this.state === 'queued') lobby.fill(mode, settings.s.botLevel);
  }
  /** A match of more than two with bots only. */
  solo(mode: ModeId): void {
    const can = kitsFor(mode), kits = queueKits().filter((k) => can.includes(k)), last = settings.s.lastKit, kit = can.includes(last) && (MODES[mode].goal || kits.includes(last)) ? last : kits[0] ?? 'sword';
    // Another arena than last time.
    const was = settings.s.lastMap, pool = (MODES[mode].goal ? mapsFor(mode) : DUEL_MAPS).filter((m) => m !== was), map = mode === 'last' ? 'random' : pool[Math.floor(Math.random() * pool.length)]!;
    settings.set('lastMap', map === 'random' ? was : map);
    nav.go('game', { mode: 'bot', crowd: mode, level: settings.s.botLevel, kit, map });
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
    const shown = m.players ? settleGroupVote(m) : settleVote(m);
    this.stop();
    if (!m.rules) settings.set('lastMap', m.map);
    if (!shown) sound.play('match-found', 'ui', { vol: 0.9 });
    if (this.onMatch) this.onMatch(m);
    else nav.go('game', gameParams(m));
  }
}

export const queue = new Queue();
