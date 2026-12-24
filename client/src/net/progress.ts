/**
 * Coins, level, quests, tiers, seasons and the rankings, as the server has them (server/src/progress.ts). Every screen that
 * shows one of these reads it here and draws again when it changes: after a match, a purchase, a swap, or news from the
 * server. Nothing here decides anything: prices and rewards are checked on the server.
 */
import { api } from '../core/api.ts';
import { account, type User } from '../core/account.ts';
import { lobby } from './lobby.ts';
import type { NewsItem, Person } from '../../../shared/src/social/social.ts';
import type { Gains, Prog } from '../../../shared/src/progress/engine.ts';
import type { Ladder } from '../../../shared/src/progress/ranks.ts';
import type { Quest } from '../../../shared/src/progress/quests.ts';
import { levelOf } from '../../../shared/src/progress/coins.ts';

/** My tier on one ladder: how far through it I am (while in placement: matches played of five). */
export interface TierNow { tier: number; peak: number; f: number; n: number; wins: number; guard: number }
export interface Mine {
  coins: number; made: number; xp: number; season: number; sp: number; tp: number; steps: number; quests: Quest[]; swapped: boolean;
  /** This week's boss is beaten; today's event: 1 played, 2 won. */
  boss: boolean; event: number; rung: number;
  tiers: Partial<Record<Ladder, TierNow>>;
  race: { points: number; place: number };
  note?: Prog['note']; start?: Prog['start'];
}
export interface RankRow extends Person { region: string; t: string; p: string; points: number; lv: number }
export interface RaceRow extends Person { points: number; wins: number; played: number }
export interface Ranks { rows: RankRow[]; order: Record<Ladder, number[]>; season: number; race: RaceRow[]; past: { season: number; top: { nick: string; points: number }[] }[] }

class Progress {
  mine: Mine | null = null;
  ranks: Ranks | null = null;
  problem = '';
  news: NewsItem[] = [];
  private gains = new Map<string, Gains>();
  private listeners = new Set<() => void>();
  private busy: Promise<void> | null = null;
  private asked = 0;
  private got = 0;

  constructor() {
    lobby.hook((m) => {
      if (m['t'] === 'hello') {
        this.news = (m['news'] as NewsItem[] | undefined) ?? [];
        void this.load();
      } else if (m['t'] === 'news') {
        this.news = [...((m['items'] as NewsItem[] | undefined) ?? []), ...this.news].sort((a, b) => b.at - a.at).slice(0, 12);
        this.emit();
      } else if (m['t'] === 'gains') void this.load(String(m['match']));
      else if (m['t'] === 'coins') void this.load('', true);
    });
    account.on((u) => {
      if (u) return;
      Object.assign(this, { mine: null, ranks: null, problem: '', news: [] });
      this.gains.clear();
      this.emit();
    });
  }

  on(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
  private emit(): void {
    for (const f of [...this.listeners]) f();
  }

  get level(): ReturnType<typeof levelOf> {
    return levelOf(this.mine?.xp ?? 0);
  }
  /** What a match gave, once the server has counted it. */
  gainsOf(match: string): Gains | undefined {
    return this.gains.get(match);
  }
  /** A bot duel's answer carries its gains. */
  took(match: string, g: Gains | undefined): void {
    if (g) this.gains.set(match, g);
    void this.load('', true);
  }

  /** `fresh`: something was just counted, so an answer that is already on its way is too old. */
  async load(match = '', fresh = false): Promise<void> {
    if (!account.user) return;
    // Two askers at once share one answer, unless one wants a match's.
    if (this.busy && !match && !fresh) return this.busy;
    const turn = ++this.asked;
    const run = (async () => {
      try {
        const r = await api<{ mine: Mine; gains?: Gains }>('GET', `/api/progress${match ? `?match=${encodeURIComponent(match)}` : ''}`);
        if (r.gains) this.gains.set(match, r.gains);
        // Answers can overtake each other: an older one never replaces a newer one.
        if (turn > this.got) {
          this.got = turn;
          this.set(r.mine);
        } else this.emit();
      } catch (e) {
        this.problem = (e as Error).message;
        this.emit();
      }
    })();
    this.busy = run;
    await run;
    if (this.busy === run) this.busy = null;
  }
  private set(m: Mine): void {
    this.mine = m;
    this.problem = '';
    this.emit();
  }

  async loadRanks(): Promise<Ranks> {
    const r = await api<{ ranks: Ranks }>('GET', '/api/ranks');
    this.ranks = r.ranks;
    this.emit();
    return r.ranks;
  }
  /** Buy an item ("cat:id"). Throws with the server's reason. */
  async buy(item: string): Promise<void> {
    const r = await api<{ coins: number; user: User }>('POST', '/api/progress/buy', { item });
    this.got = ++this.asked;
    if (this.mine) this.mine.coins = r.coins;
    account.set(r.user);
    this.emit();
  }
  async swap(q: Quest): Promise<void> {
    const r = await api<{ mine: Mine }>('POST', '/api/progress/swap', { id: q.id, on: q.on });
    this.got = ++this.asked;
    this.set(r.mine);
  }
  /** The news in `note` and `start` were read. */
  seen(): void {
    if (!this.mine?.note && !this.mine?.start) return;
    delete this.mine.note;
    delete this.mine.start;
    api('POST', '/api/progress/seen', {}).catch(() => undefined);
  }
}

export const progress = new Progress();
