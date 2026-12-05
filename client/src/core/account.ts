/** The logged-in player and the account calls the screens use. */
import { api, setToken, getToken } from './api.ts';
import { settings } from './settings.ts';

export interface UserStats {
  played: number; wins: number; losses: number; botPlayed: number; botWins: number; streak: number; bestStreak: number;
  damageDealt: number; damageTaken: number; hits: number; swings: number; crits: number; longestCombo: number;
}

export interface User {
  id: number;
  username: string;
  nick: string;
  created: number;
  owner: boolean;
  hasQuestions: boolean;
  skin: string;
  stats: UserStats;
}

export interface HistoryRow {
  id: string; ended: number; kit: string; map: string; opponent: string; bot: boolean; won: boolean;
  score: [number, number]; forfeit: boolean; dealt: number; taken: number; accuracy: number; longestCombo: number; durationS: number;
}

type Listener = (u: User | null) => void;

class Account {
  user: User | null = null;
  private listeners = new Set<Listener>();

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  set(u: User | null): void {
    this.user = u;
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
      throw e;
    }
  }

  async loggedIn(token: string, user: User): Promise<void> {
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
    setToken('');
    this.set(null);
  }

  /** Forget the login on this computer without a server call (the server already ended it). */
  drop(): void {
    setToken('');
    this.set(null);
  }
}

export const account = new Account();
