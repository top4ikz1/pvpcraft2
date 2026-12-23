import type { Accounts } from './accounts.ts';
import type { Lobby } from './lobby.ts';
import type { Match } from './match.ts';

export interface Env {
  ACCOUNTS: DurableObjectNamespace<Accounts>;
  LOBBY: DurableObjectNamespace<Lobby>;
  MATCH: DurableObjectNamespace<Match>;
  /** Comma-separated origins allowed to call the API (the Pages site and local dev). */
  CLIENT_ORIGINS: string;
  /** Maintenance only: set as a secret just for a backup restore, then deleted (docs/DEPLOY.md). Unset = route off. */
  RESTORE_KEY?: string;
  /** The owner's own code (section 42): set by the owner as a Cloudflare secret, never written down anywhere else. */
  OWNER_CODE?: string;
  /** Local testing only (.dev.vars): multiplies the per-address rate limits. */
  RATE_SCALE?: string;
}
