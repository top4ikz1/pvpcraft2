/** The logged-in player and the account calls the screens use. */
import type { ModeId } from '../../../shared/src/config/modes.ts';
import { api, setToken, getToken } from './api.ts';
import { settings } from './settings.ts';
import { cosItem, isUnlocked, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { earnedFrom, progressOf, type UserStats } from '../../../shared/src/cosmetics/unlocks.ts';
import type { Progress } from '../../../shared/src/cosmetics/goals.ts';

export type { UserStats };

export interface User {
  id: number;
  username: string;
  nick: string;
  created: number;
  owner: boolean;
  hasQuestions: boolean;
  skin: string;
  stats: UserStats;
  /** Items the owner gave or took back, as "cat:id". */
  items?: { give: string[]; take: string[]; got?: string[] };
  /** Tiers as a short code (progress/ranks.ts), when they have any. */
  t?: string;
  /** Logged in with a one-time password from the owner: a new one must be picked before anything else works. */
  mustChange?: boolean;
}

/** One match in the history. */
export interface HistoryRow {
  id: string; ended: number; kit: string; map: string; opponent: string; bot: boolean; won: boolean;
  /** `mode`: a match of more than two, with `n` players; `score` is then my side's rounds and the best other's. */
  mode?: ModeId; n?: number; kills?: number; left?: boolean;
  /** Matches with a goal: flags brought home, beds broken, and the place my team came in of how many. */
  caps?: number; beds?: number; place?: number; teams?: number;
  score: [number, number]; forfeit: boolean; counts?: boolean; dealt: number; taken: number; accuracy: number; longestCombo: number; durationS: number;
  /** A ranked match: the ladder, by how much it moved me (null in placement), and my tier after it. */
  rank?: { l: string; by: number | null; t: number; f: number };
  /** Today's event, the boss of the week or the bot ladder: its name. */
  event?: string;
}

type Listener = (u: User | null) => void;

/** The last record the server sent, kept in this browser so earned items stay yours while the server is away. */
const RECORD_KEY = 'pvp2.record';
function savedRecord(): Partial<UserStats> | null {
  try {
    const v = JSON.parse(localStorage.getItem(RECORD_KEY) ?? 'null') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Partial<UserStats>) : null;
  } catch {
    return null;
  }
}
function saveRecord(st: UserStats | null): void {
  try {
    if (st) localStorage.setItem(RECORD_KEY, JSON.stringify(st));
    else localStorage.removeItem(RECORD_KEY);
  } catch {
    /* storage blocked: only matters while offline */
  }
}

/** Whose settings this browser holds, so a second player on a shared computer never starts with the first one's. */
const WHO_KEY = 'pvp2.who';
function lastWho(): string {
  try {
    return localStorage.getItem(WHO_KEY) ?? '';
  } catch {
    return '';
  }
}
function keepWho(name: string): void {
  try {
    localStorage.setItem(WHO_KEY, name);
  } catch {
    /* storage blocked: nothing is kept between visits anyway */
  }
}

class Account {
  user: User | null = null;
  /** Why the saved login was refused (a ban), for the log in screen. */
  refused = '';
  private listeners = new Set<Listener>();
  private kept = savedRecord();
  private sums: { st: unknown; le: unknown; br: unknown; it: unknown; progress: Progress; earned: ReadonlySet<string> } | null = null;

  constructor() {
    settings.earned = () => this.earned;
  }

  /** What you have done and the rare items it has earned you (shared/src/cosmetics/unlocks.ts, as the server counts). */
  private count(): { progress: Progress; earned: ReadonlySet<string> } {
    const st = this.user?.stats ?? this.kept, le = settings.s.lessons, br = settings.s.botRecord, it = this.user?.items;
    if (!this.sums || this.sums.st !== st || this.sums.le !== le || this.sums.br !== br || this.sums.it !== it) {
      const progress = progressOf(st, { lessons: le, botRecord: br });
      const earned = earnedFrom(progress);
      for (const k of [...(it?.give ?? []), ...(it?.got ?? [])]) earned.add(k);
      for (const k of it?.take ?? []) earned.delete(k);
      this.sums = { st, le, br, it, progress, earned };
    }
    return this.sums;
  }

  get progress(): Progress {
    return this.count().progress;
  }

  /** The rare items you have earned, as "cat:id". */
  get earned(): ReadonlySet<string> {
    return this.count().earned;
  }

  /** May you wear or use this item: free, or earned? */
  owns(item: CosItem | undefined): boolean {
    return isUnlocked(item, this.earned);
  }

  /** The owner gave this one: there is no goal to show for it. */
  given(item: CosItem | undefined): boolean {
    return !!item && !!this.user?.items?.give.includes(`${item.cat}:${item.id}`);
  }

  has(cat: Cat, id: string): boolean {
    return this.owns(cosItem(cat, id));
  }

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  set(u: User | null): void {
    this.user = u;
    if (u) {
      saveRecord((this.kept = u.stats));
      keepWho(u.username);
    }
    for (const f of this.listeners) f(u);
  }

  get skin(): string {
    return settings.s.skin || this.user?.skin || 's1';
  }

  /** Check a saved login. Returns false when there is none or it ended. Network errors are thrown. */
  async restore(): Promise<boolean> {
    if (!getToken()) return false;
    try {
      const r = await api<{ user: User; settings: Record<string, unknown> }>('GET', '/api/me');
      settings.fromServer(r.settings);
      this.set(r.user);
      return true;
    } catch (e) {
      if ((e as { kind?: string }).kind === 'auth') {
        setToken('');
        return false;
      }
      // Banned: the log in screen says until when and why, instead of "the server can not be reached".
      if ((e as { status?: number }).status === 403) {
        setToken('');
        this.refused = (e as Error).message;
        return false;
      }
      throw e;
    }
  }

  async loggedIn(token: string, user: User): Promise<void> {
    const was = lastWho();
    if (was && was !== user.username) settings.newPerson();
    setToken(token);
    this.set(user);
    try {
      const r = await api<{ user: User; settings: Record<string, unknown> }>('GET', '/api/me');
      settings.fromServer(r.settings);
      this.set(r.user);
    } catch {
      /* the login worked; settings sync again later */
    }
  }

  async refresh(): Promise<void> {
    try {
      const r = await api<{ user: User }>('GET', '/api/me');
      this.set(r.user);
    } catch {
      /* keep what we have */
    }
  }

  async logout(): Promise<void> {
    await settings.flush();
    try {
      await api('POST', '/api/logout', {});
    } catch {
      /* logging out locally is enough */
    }
    this.drop();
  }

  /** Forget the login on this computer without a server call (the server already ended it). */
  drop(): void {
    setToken('');
    saveRecord((this.kept = null));
    this.set(null);
  }
}

export const account = new Account();
