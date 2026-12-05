import type { Accounts } from './accounts.ts';
import type { Lobby } from './lobby.ts';
import type { Match } from './match.ts';

export interface Env {
  ACCOUNTS: DurableObjectNamespace<Accounts>;
  LOBBY: DurableObjectNamespace<Lobby>;
  MATCH: DurableObjectNamespace<Match>;
  /** Comma-separated origins allowed to call the API (the Pages site and local dev). */
  CLIENT_ORIGINS: string;
  /** Local testing only (.dev.vars): multiplies the per-address rate limits. */
  RATE_SCALE?: string;
}
