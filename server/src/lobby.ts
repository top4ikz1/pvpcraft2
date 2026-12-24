/**
 * Lobby Durable Object: one shared list of who is online and what they are doing, the Quick Duel queue, the
 * "a human is ready, switch?" offer, the activity feed and the daily usage counter (spec sections 19, 20, 34, 41).
 * Chat, parties, custom lobbies, challenges and the live list are in hall.ts, on the same object.
 * It uses hibernating WebSockets, so people sitting in menus cost nothing while nothing changes.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';
import type { PublicUser } from './accounts.ts';
import { KIT_ORDER, QUEUE, isKit, type KitId } from '../../shared/src/config/game.ts';
import { MAPS, groupMaps, mapsFor, voteMap } from '../../shared/src/world/maps.ts';
import { NORMAL_RULES, nameColorOf, type Board, type DuelRules, type DuelSetup, type NewsItem, type Person, type Relations } from '../../shared/src/social/social.ts';
import { Hall, type Someone } from './hall.ts';
import { Groups, cleanModes, powerOf } from './groups.ts';
import { MODES, isMode, kitsFor, sidesOf, type ModeId } from '../../shared/src/config/modes.ts';
import { isRankedKit, rankedKits, tierIn } from '../../shared/src/progress/ranks.ts';
import { rosterBot } from '../../shared/src/bot/roster.ts';
import type { MatchConfig } from './match.ts';

export interface LobbyUser {
  uid: number;
  username: string;
  nick: string;
  skin: string;
  gear: string;
  /** Rare emotes they have earned. */
  emotes?: string[];
  state: 'menu' | 'queue' | 'vote' | 'bot' | 'match' | 'warmup' | 'training' | 'watch';
  /** The ways to play ticked for the queue (section 19), the party they wait with, and how strong they are (groups.ts). */
  modes?: ModeId[];
  grp?: string;
  power?: number;
  /** What they are playing now. */
  mode?: ModeId;
  /** The duel they are in, or the one they are watching. */
  match?: string;
  watch?: string;
  /** Looks for ranked duels (sections 36, 37), and their tiers as a short code. */
  ranked?: boolean;
  t?: string;
  /** The kit shown to others (the first ticked kit while queued). */
  kit: string;
  /** Kits ticked for the queue (section 20: one or more). */
  kits: KitId[];
  /** The map of this player's last duel (section 16: no immediate repeats). */
  last: string;
  /** Map vote in progress (id). */
  pend: string;
  since: number;
  switchable: boolean;
  cont: string;
  lon: number;
}

export interface FeedItem {
  at: number;
  kind: 'duel';
  /** A match of more than two; the names are then the sides' (server/src/match.ts). */
  mode?: ModeId;
  winner: { nick: string; bot: boolean };
  loser: { nick: string; bot: boolean };
  score: [number, number];
  kit: string;
}

export interface Usage {
  day: string;
  requests: number;
  gbs: number;
  matches: number;
  matchSeconds: number;
}

/** A Quick Duel map vote in progress (section 16, a vote since 2026-12-21): each player may vote for one map within 10 s. */
interface Pending {
  id: string;
  kit: KitId;
  uids: [number, number];
  /** The map each voted for; null: any map. */
  votes: [string | null, string | null];
  done: [boolean, boolean];
  last: [string, string];
  deadline: number;
  region: string;
  players: { uid: number; username: string; nick: string; skin: string; gear: string; emotes?: string[]; t?: string }[];
  waits: number[];
  ranked?: boolean;
  /** A challenge or a duel in a custom lobby (its code, or ''), with its own rules. */
  custom?: { code: string; rules: DuelRules };
}
export interface Side { ws: WebSocket; a: LobbyUser }

const DAY = 86_400_000;
const FREE_REQUESTS = 100_000;
const FREE_GBS = 13_000;
const MATCH_GB = 0.128;

/** Durable Object location hints near the player (section 41: place match rooms near the players). */
export function regionFor(cont: string, lon: number): string {
  switch (cont) {
    case 'NA': return lon < -100 ? 'wnam' : 'enam';
    case 'SA': return 'sam';
    case 'EU': return lon < 15 ? 'weur' : 'eeur';
    case 'AS': return lon < 60 ? 'me' : 'apac';
    case 'OC': return 'oc';
    case 'AF': return 'afr';
    default: return 'weur';
  }
}

export const REGION_NAMES: Record<string, string> = {
  wnam: 'North America West', enam: 'North America East', sam: 'South America', weur: 'Europe West',
  eeur: 'Europe East', me: 'Middle East', apac: 'Asia Pacific', oc: 'Oceania', afr: 'Africa',
};

/** Does this player wait for a duel (and not only for a bigger match)? */
const duels = (a: LobbyUser): boolean => !a.modes || a.modes.includes('duel');

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export class Lobby extends DurableObject<Env> {
  private sql: SqlStorage;
  private pendingRequests = 0;
  private offers = new Map<WebSocket, { from: WebSocket; expires: number }>();
  private waits: number[] = [];
  /** Messages per connection in the current second (section 41: everything rate-limited). */
  private flood = new Map<WebSocket, { at: number; n: number }>();
  private hall: Hall;
  private groups: Groups;
  private alarms: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS feed (at INTEGER NOT NULL, item TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS news (at INTEGER NOT NULL, item TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, requests REAL NOT NULL, gbs REAL NOT NULL, matches INTEGER NOT NULL, match_seconds REAL NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS waits (at INTEGER NOT NULL, ms INTEGER NOT NULL)');
    this.hall = new Hall(this, this.sql);
    this.groups = new Groups(this, ctx.storage);
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ------------------------------------------------------------ usage

  addUsage(u: { requests?: number; gbs?: number; matches?: number; matchSeconds?: number }): void {
    this.sql.exec(
      `INSERT INTO usage (day, requests, gbs, matches, match_seconds) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET requests = requests + excluded.requests, gbs = gbs + excluded.gbs,
       matches = matches + excluded.matches, match_seconds = match_seconds + excluded.match_seconds`,
      today(), u.requests ?? 0, u.gbs ?? 0, u.matches ?? 0, u.matchSeconds ?? 0,
    );
  }

  private countSelf(n: number): void {
    this.pendingRequests += n;
    if (this.pendingRequests >= 2) {
      this.addUsage({ requests: this.pendingRequests });
      this.pendingRequests = 0;
    }
  }

  /** Today's measured use and how many more hours of play that leaves (section 41: show estimated play hours). */
  status(): { usage: Usage; limits: { requests: number; gbs: number }; perMatchHour: { requests: number; gbs: number }; hoursLeft: number | null; resetAt: number } {
    this.countSelf(1);
    const r = this.sql.exec<{ day: string; requests: number; gbs: number; matches: number; match_seconds: number }>('SELECT * FROM usage WHERE day = ?', today()).toArray()[0];
    const usage: Usage = r ? { day: r.day, requests: r.requests, gbs: r.gbs, matches: r.matches, matchSeconds: r.match_seconds } : { day: today(), requests: 0, gbs: 0, matches: 0, matchSeconds: 0 };
    // Per match-hour: measured if there is enough play today, otherwise the design estimate (2 players x 10 messages/s).
    const hours = usage.matchSeconds / 3600;
    const perMatchHour = hours > 0.05
      ? { requests: usage.requests / hours, gbs: usage.gbs / hours }
      : { requests: (2 * 10 * 3600) / 20 + 60, gbs: MATCH_GB * 3600 };
    const left = Math.min((FREE_REQUESTS - usage.requests) / perMatchHour.requests, (FREE_GBS - usage.gbs) / perMatchHour.gbs);
    const reset = new Date();
    reset.setUTCHours(24, 0, 0, 0);
    return { usage, limits: { requests: FREE_REQUESTS, gbs: FREE_GBS }, perMatchHour, hoursLeft: Math.max(0, Math.round(left * 10) / 10), resetAt: reset.getTime() };
  }

  // ------------------------------------------------------------ sockets

  override async fetch(req: Request): Promise<Response> {
    this.countSelf(1);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const user = JSON.parse(decodeURIComponent(req.headers.get('X-User') ?? 'null')) as PublicUser | null;
    const rel = JSON.parse(req.headers.get('X-Rel') ?? 'null') as Relations | null;
    if (!user || !rel) return new Response('Unauthorized', { status: 401 });
    const nc = nameColorOf(user.gear);
    this.hall.remember({ uid: user.id, person: { username: user.username, nick: user.nick, skin: user.skin, ...(nc ? { nc } : {}), ...(user.t ? { t: user.t } : {}) }, rel });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [`u${user.id}`]);
    const att: LobbyUser = {
      uid: user.id, username: user.username, nick: user.nick, skin: user.skin, gear: user.gear, emotes: user.emotes, state: 'menu', kit: 'sword', kits: ['sword'], last: '', pend: '', since: Date.now(), switchable: false, power: powerOf(user.stats, user.t), ...(user.t ? { t: user.t } : {}),
      cont: req.headers.get('X-Cont') ?? '', lon: Number(req.headers.get('X-Lon') ?? 0),
    };
    server.serializeAttachment(att);
    const region = regionFor(att.cont, att.lon);
    server.send(JSON.stringify({ t: 'hello', you: att, region, regionName: REGION_NAMES[region], feed: this.feed(), news: this.news(), ...this.now(rel.owner), ...this.hall.welcome(user.id), board: await this.board() }));
    this.broadcast();
    void this.wake(Date.now() + DAY);
    return new Response(null, { status: 101, webSocket: client });
  }

  private att(ws: WebSocket): LobbyUser | null {
    try {
      return ws.deserializeAttachment() as LobbyUser | null;
    } catch {
      return null;
    }
  }
  private setAtt(ws: WebSocket, a: LobbyUser): void {
    ws.serializeAttachment(a);
  }

  sockets(): Side[] {
    const out: Side[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.att(ws);
      if (a && ws.readyState === WebSocket.OPEN) out.push({ ws, a });
    }
    return out;
  }

  accounts() {
    return this.env.ACCOUNTS.getByName('main');
  }
  /** Send to every window a player has open; how many got it. */
  toUser(uid: number, m: object): number {
    const text = JSON.stringify(m), to = this.sockets().filter((s) => s.a.uid === uid);
    for (const { ws } of to) ws.send(text);
    return to.length;
  }
  toAll(m: object): void {
    const text = JSON.stringify(m);
    for (const { ws } of this.sockets()) ws.send(text);
  }
  online(uid: number): boolean {
    return this.sockets().some((s) => s.a.uid === uid);
  }
  /** In a duel or picking its map. */
  busy(uid: number): boolean {
    return this.sockets().some((s) => s.a.uid === uid && (s.a.state === 'match' || s.a.state === 'vote'));
  }
  /** Out of the queue, with the whole party when they wait as one. */
  unqueue(uid: number, why = ''): void {
    const grp = this.sockets().find((s) => s.a.uid === uid && s.a.state === 'queue')?.a.grp;
    for (const { ws, a } of this.sockets()) {
      if ((a.uid !== uid && !(grp && a.grp === grp)) || a.state !== 'queue') continue;
      a.state = 'menu';
      a.grp = '';
      a.since = Date.now();
      this.setAtt(ws, a);
      ws.send(JSON.stringify({ t: 'unqueued', ...(why ? { why } : {}) }));
    }
  }
  /** For groups.ts: the window someone plays in, saving what changed, who can not meet, and how long people waited. */
  seat(uid: number): Side | null {
    return this.sockets().find((s) => s.a.uid === uid && s.a.state === 'queue') ?? this.main(uid);
  }
  keep(s: Side): void {
    this.setAtt(s.ws, s.a);
  }
  apart(a: number, b: number): boolean {
    return this.hall.blocked(a, b);
  }
  waited(list: number[]): void {
    for (const ms of list) if (ms >= 0) this.sql.exec('INSERT INTO waits (at, ms) VALUES (?, ?)', Date.now(), ms);
  }
  /** Make sure the object wakes up at this time at the latest. */
  wake(at: number): Promise<void> {
    return (this.alarms = this.alarms.then(async () => {
      const cur = await this.ctx.storage.getAlarm();
      if (cur === null || cur > at) await this.ctx.storage.setAlarm(at);
    }));
  }
  private async board(): Promise<Board> {
    const b = await this.ctx.storage.get<Board>('board');
    if (b) return b;
    const fresh = await this.accounts().boardNow();
    await this.ctx.storage.put('board', fresh);
    return fresh;
  }

  /** What everybody sees at this moment. The owner also sees people who appear offline. */
  private now(owner: boolean): object {
    return { online: this.present(owner), waiting: this.waiting(), est: this.estimate(), rooms: this.hall.publicRooms(), live: this.hall.lives(owner) };
  }

  /** One entry per person (several tabs count once). Bots are never listed: they are not online humans. */
  private present(owner: boolean): (Person & Pick<LobbyUser, 'state' | 'kit' | 'since' | 'mode' | 'modes' | 'ranked'> & { kits?: KitId[] })[] {
    const seen = new Map<number, LobbyUser>();
    for (const { a } of this.sockets()) {
      if (!owner && this.hall.rel(a.uid).privacy.hidden) continue;
      const prev = seen.get(a.uid);
      if (!prev || (prev.state === 'menu' && a.state !== 'menu')) seen.set(a.uid, a);
    }
    return [...seen.values()].map((a) => ({ ...this.hall.person(a.uid), state: a.state, kit: a.kit, since: a.since, ...(a.mode && a.mode !== 'duel' && ['match', 'vote', 'watch', 'bot'].includes(a.state) ? { mode: a.mode } : {}), ...(a.state === 'queue' && a.modes ? { modes: a.modes } : {}), ...(a.state === 'queue' ? { kits: a.kits, ...(a.ranked ? { ranked: true } : {}) } : {}) }));
  }

  /** Players waiting per kit for a duel, and per mode of more than two (someone who ticked several counts for each). */
  private waiting(): Record<string, number> {
    const w: Record<string, number> = {};
    for (const k of KIT_ORDER) w[k] = 0;
    for (const { a } of this.sockets()) if (a.state === 'queue') for (const k of [...(duels(a) ? a.kits ?? [a.kit] : []), ...(a.modes ?? []).filter((m) => m !== 'duel')]) w[k] = (w[k] ?? 0) + 1;
    return w;
  }

  /** Estimated wait in seconds, or null when nobody else is around (then a bot is offered at once). */
  private estimate(): number | null {
    const rows = this.sql.exec<{ ms: number }>('SELECT ms FROM waits ORDER BY at DESC LIMIT 15').toArray().map((r) => r.ms);
    const humans = new Set(this.sockets().map((s) => s.a.uid)).size;
    if (humans <= 1) return null;
    if (!rows.length) return 15;
    rows.sort((a, b) => a - b);
    return Math.max(1, Math.round(rows[Math.floor(rows.length / 2)]! / 1000));
  }

  private news(): NewsItem[] {
    return this.sql.exec<{ item: string }>('SELECT item FROM news ORDER BY at DESC LIMIT 12').toArray().map((r) => JSON.parse(r.item) as NewsItem);
  }
  private feed(): FeedItem[] {
    return this.sql.exec<{ item: string }>('SELECT item FROM feed ORDER BY at DESC LIMIT 20').toArray().map((r) => JSON.parse(r.item) as FeedItem);
  }

  private broadcast(): void {
    let all = '', boss = '';
    for (const { ws, a } of this.sockets()) {
      const owner = this.hall.rel(a.uid).owner;
      ws.send(owner ? (boss ||= JSON.stringify({ t: 'presence', ...this.now(true) })) : (all ||= JSON.stringify({ t: 'presence', ...this.now(false) })));
    }
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    this.countSelf(1 / 20);
    if (typeof raw !== 'string' || raw.length > 2000) return;
    // A player sends a few messages a second at most (queue, cancel, ping); beyond 20 they are dropped, and a
    // flood closes the connection.
    const now = Date.now();
    let f = this.flood.get(ws);
    if (!f || now - f.at > 1000) this.flood.set(ws, (f = { at: now, n: 0 }));
    if (++f.n > 20) {
      if (f.n > 60) ws.close(4008, 'Too many messages');
      return;
    }
    let m: { t?: string; kit?: string; kits?: unknown; last?: string; s?: string; on?: boolean; accept?: boolean; keep?: boolean; id?: string; map?: string | null; modes?: unknown; mode?: unknown; level?: number; ranked?: boolean };
    try {
      m = JSON.parse(raw) as typeof m;
    } catch {
      return;
    }
    const a = this.att(ws);
    if (!a) return;
    if (await this.hall.on(ws, a, m as Record<string, unknown>)) {
      if (m.t !== 'say' && m.t !== 'history' && m.t !== 'read') this.broadcast();
      return;
    }
    switch (m.t) {
      case 'queue': {
        const list = Array.isArray(m.kits) ? m.kits : [m.kit];
        // Ranked: only the kits that have tiers.
        const wants = KIT_ORDER.filter((k) => list.includes(k)), kits: KitId[] = m.ranked === true ? rankedKits(wants) : wants;
        if (!kits.length) kits.push('sword');
        // Changing the kits ticked while waiting keeps your place (section 20). During a map vote it changes nothing.
        if (a.state === 'vote') break;
        this.hall.leaveRoom(a.uid);
        if (a.state !== 'queue') a.since = Date.now();
        a.state = 'queue';
        a.ranked = m.ranked === true;
        a.kits = kits;
        a.kit = kits[0]!;
        a.last = typeof m.last === 'string' && m.last in MAPS ? m.last : a.last ?? '';
        a.switchable = false;
        a.modes = cleanModes(m.modes);
        a.grp = '';
        const big = a.modes.filter((x) => x !== 'duel');
        if (big.length) {
          const p = this.hall.crewOf(a.uid);
          if (typeof p === 'string') {
            a.state = 'menu';
            this.setAtt(ws, a);
            ws.send(JSON.stringify({ t: 'unqueued', why: p }));
            break;
          }
          if (p.uids.length > 1) {
            // The leader takes the whole party along; a duel is for one, so it falls away.
            const fit = big.filter((x) => p.uids.length <= MODES[x].max);
            if (!fit.length) {
              a.state = 'menu';
              this.setAtt(ws, a);
              ws.send(JSON.stringify({ t: 'unqueued', why: `Your party of ${p.uids.length} is too big for that.` }));
              break;
            }
            a.modes = fit;
            a.grp = p.id;
            for (const u of p.uids) {
              const s = u === a.uid ? null : this.main(u);
              if (!s || !['menu', 'queue', 'warmup'].includes(s.a.state)) continue;
              this.hall.leaveRoom(u);
              Object.assign(s.a, { state: 'queue', modes: fit, grp: p.id, since: a.since, kits: s.a.kits?.length ? s.a.kits : kits, switchable: false });
              this.setAtt(s.ws, s.a);
              s.ws.send(JSON.stringify({ t: 'pulled', modes: fit, by: a.nick }));
            }
          }
        }
        this.setAtt(ws, a);
        if (duels(a)) await this.tryMatch(ws, a);
        if (this.att(ws)?.state === 'queue') await this.groups.tryStart();
        break;
      }
      case 'fill':
        if (isMode(m.mode)) await this.groups.fill(a, m.mode, Math.max(0, Math.min(3, Math.round(Number(m.level ?? 1)) || 0)));
        break;
      case 'gcast':
        await this.groups.cast(a, String(m.id ?? ''), m.map, m.kit);
        break;
      case 'cancel':
        if (a.state === 'queue') this.unqueue(a.uid);
        break;
      case 'state': {
        const s = m.s as LobbyUser['state'];
        if (['menu', 'bot', 'match', 'warmup', 'training', 'watch'].includes(s)) {
          // On the result screen (keep) the duel's chat stays open, until one of the two leaves it.
          a.match = s === 'match' ? (this.hall.liveOf(a.uid)?.id ?? '') : s === 'menu' && m.keep === true ? a.match : '';
          a.watch = s === 'watch' && this.hall.live(String(m.id ?? '')) ? String(m.id) : '';
          // Warm-up keeps your place in the queue (section 20).
          if (!(s === 'warmup' && a.state === 'queue')) {
            a.state = s;
            a.since = Date.now();
          }
          if (s !== 'bot') a.switchable = false;
          a.mode = s === 'bot' && isMode(m.mode) ? m.mode : s === 'watch' ? this.hall.live(a.watch)?.mode : s === 'match' ? a.mode : undefined;
          this.setAtt(ws, a);
        }
        break;
      }
      case 'switchable':
        a.switchable = !!m.on && a.state === 'bot';
        // The bot duel's kit: a human who queues for it can take the bot's place.
        if (a.switchable && typeof m.kit === 'string' && (KIT_ORDER as string[]).includes(m.kit)) a.kit = m.kit as KitId;
        this.setAtt(ws, a);
        if (a.switchable) {
          const other = this.sockets().find((s) => s.a.state === 'queue' && duels(s.a) && s.a.uid !== a.uid && !this.hall.blocked(a.uid, s.a.uid) && (s.a.kits ?? [s.a.kit]).includes(a.kit as KitId));
          if (other) this.offer(ws, other.ws);
        }
        break;
      case 'switch': {
        const o = this.offers.get(ws);
        this.offers.delete(ws);
        if (!o || o.expires < Date.now()) break;
        const b = this.att(o.from);
        if (m.accept && b && b.state === 'queue') await this.startVote([o.from, ws], a.kit as KitId, undefined, !!b.ranked);
        break;
      }
      case 'vote':
        await this.vote(a, String(m.id ?? ''), typeof m.map === 'string' ? m.map : null);
        break;
      default:
        return;
    }
    this.broadcast();
  }

  private offer(botPlayer: WebSocket, queued: WebSocket): void {
    const q = this.att(queued);
    if (!q) return;
    this.offers.set(botPlayer, { from: queued, expires: Date.now() + 6000 });
    botPlayer.send(JSON.stringify({ t: 'offer', nick: q.nick, username: q.username, skin: q.skin, ...(q.ranked ? { ranked: true } : {}) }));
  }

  private async tryMatch(ws: WebSocket, a: LobbyUser): Promise<void> {
    const mine = a.kits ?? [a.kit as KitId];
    const other = this.sockets()
      .filter((s) => s.ws !== ws && s.a.state === 'queue' && !!s.a.ranked === !!a.ranked && duels(s.a) && s.a.uid !== a.uid && !this.hall.blocked(a.uid, s.a.uid) && (s.a.kits ?? [s.a.kit]).some((k) => mine.includes(k as KitId)))
      // Ranked: whoever is nearest to my tier. Otherwise whoever waits the longest.
      .sort((x, y) => (a.ranked ? this.apartBy(a, x.a, mine) - this.apartBy(a, y.a, mine) : 0) || x.a.since - y.a.since)[0];
    if (other) {
      // The kit both ticked; if several, the one the player who waited longer listed first.
      const theirs = other.a.kits ?? [other.a.kit as KitId];
      const kit = theirs.find((k) => mine.includes(k)) ?? 'sword';
      await this.startVote([other.ws, ws], kit, undefined, !!a.ranked);
      return;
    }
    // Someone playing a bot whose round 1 has not started can switch to this human (section 20).
    const sw = this.sockets().find((s) => s.a.switchable && s.a.uid !== a.uid && !this.hall.blocked(a.uid, s.a.uid) && mine.includes(s.a.kit as KitId));
    if (sw) this.offer(sw.ws, ws);
  }

  /** How many tiers two players are from each other, in the kit they would play. Somebody still in placement counts as LT4. */
  private apartBy(a: LobbyUser, b: LobbyUser, mine: KitId[]): number {
    const kit = (b.kits ?? []).find((k) => mine.includes(k)), at = (t: string | undefined) => { const v = isRankedKit(kit) ? tierIn(t, kit) : -1; return v < 0 ? 2 : v; };
    return Math.abs(at(a.t) - at(b.t));
  }

  // ------------------------------------------------------------ map vote (section 16)

  private pending = new Map<string, Pending>();

  private async loadPending(id: string): Promise<Pending | null> {
    const p = this.pending.get(id) ?? (await this.ctx.storage.get<Pending>(`vote:${id}`)) ?? null;
    if (p) this.pending.set(id, p);
    return p;
  }

  private socketsOf(uid: number, pend: string): { ws: WebSocket; a: LobbyUser }[] {
    return this.sockets().filter((s) => s.a.uid === uid && s.a.pend === pend);
  }

  /** Two players found each other: each may vote for one map within 10 s. */
  private async startVote(pair: [WebSocket, WebSocket], kit: KitId, custom?: Pending['custom'], ranked = false): Promise<void> {
    const [aw, bw] = pair;
    const a = this.att(aw), b = this.att(bw);
    if (!a || !b) return;
    const now = Date.now();
    const id = crypto.randomUUID();
    const p: Pending = {
      id, kit, uids: [a.uid, b.uid], votes: [null, null], done: [false, false], last: [a.last ?? '', b.last ?? ''],
      deadline: now + QUEUE.voteMs, region: regionFor(a.cont, a.lon),
      players: [a, b].map((x) => ({ uid: x.uid, username: x.username, nick: x.nick, skin: x.skin, gear: x.gear, emotes: x.emotes, ...(x.t ? { t: x.t } : {}) })),
      waits: [a, b].map((x) => (x.state === 'queue' && !custom ? now - x.since : -1)), ...(custom ? { custom } : {}), ...(ranked && !custom && isRankedKit(kit) ? { ranked: true } : {}),
    };
    this.pending.set(id, p);
    await this.ctx.storage.put(`vote:${id}`, p);
    await this.wake(p.deadline);
    for (const [ws, me, opp] of [[aw, a, b], [bw, b, a]] as const) {
      me.state = 'vote';
      me.pend = id;
      me.kit = kit;
      me.since = now;
      me.switchable = false;
      this.setAtt(ws, me);
      ws.send(JSON.stringify({
        t: 'vote', id, kit, maps: mapsFor('duel', kit), ms: QUEUE.voteMs, last: me.last ?? '',
        opponent: { username: opp.username, nick: opp.nick, skin: opp.skin, gear: opp.gear, ...(opp.t ? { t: opp.t } : {}) }, ...(custom ? { rules: custom.rules } : {}), ...(p.ranked ? { ranked: true } : {}),
      }));
    }
  }

  /**
   * A vote: a map id, or null for any map. The other player sees it, so they can agree; it can be changed until they
   * have voted too, and then the match starts at once.
   */
  private async vote(a: LobbyUser, id: string, map: string | null): Promise<void> {
    const p = await this.loadPending(id);
    if (!p) return;
    const i = p.uids.indexOf(a.uid);
    if (i < 0) return;
    p.votes[i] = map && mapsFor('duel', p.kit).includes(map) ? map : null;
    p.done[i] = true;
    await this.ctx.storage.put(`vote:${id}`, p);
    for (const s of this.socketsOf(p.uids[1 - i]!, id)) s.ws.send(JSON.stringify({ t: 'voted', id, map: p.votes[i] }));
    if (p.done[0] && p.done[1]) await this.resolveVote(p);
  }

  private async resolveVote(p: Pending): Promise<void> {
    if (!this.pending.has(p.id)) return;
    this.pending.delete(p.id);
    await this.ctx.storage.delete(`vote:${p.id}`);
    const { map, how } = voteMap(p.votes, p.last, Math.random, mapsFor('duel', p.kit));
    const sides = p.uids.map((uid) => this.socketsOf(uid, p.id)[0] ?? null);
    // Someone left during the vote: the other goes back to the queue.
    if (!sides[0] || !sides[1]) {
      for (const s of sides) {
        if (!s) continue;
        if (p.custom) {
          s.a.state = 'menu';
          s.a.pend = '';
          this.setAtt(s.ws, s.a);
          s.ws.send(JSON.stringify({ t: 'voteover', reason: 'Your opponent left during the map vote.' }));
          continue;
        }
        s.a.state = 'queue';
        s.a.pend = '';
        this.setAtt(s.ws, s.a);
        s.ws.send(JSON.stringify({ t: 'requeue', reason: 'Your opponent left during the map vote. You are back in the queue.' }));
        await this.tryMatch(s.ws, s.a);
      }
      this.broadcast();
      return;
    }
    const now = Date.now();
    for (const ms of p.waits) if (ms >= 0) this.sql.exec('INSERT INTO waits (at, ms) VALUES (?, ?)', now, ms);
    this.sql.exec('DELETE FROM waits WHERE at < ?', now - DAY);
    if (await this.launch([sides[0], sides[1]], { kit: p.kit, map, region: p.region, players: p.players, votes: p.votes, how, custom: p.custom, ranked: p.ranked })) return;
    for (const s of sides) {
      s!.a.state = p.custom ? 'menu' : 'queue';
      s!.a.pend = '';
      this.setAtt(s!.ws, s!.a);
      s!.ws.send(JSON.stringify(p.custom ? { t: 'voteover', reason: 'Could not start the duel. Try again.' } : { t: 'error', error: 'Could not start the match. You are still in the queue.' }));
    }
  }

  /** Make the room for a match and send its players there. `sides`: the people in it (bots have no window). */
  async launch(sides: Side[], p: { kit: KitId; map: string; region: string; players: MatchConfig['players']; votes?: (string | null)[]; how: string; kitHow?: string; mode?: ModeId; sides?: number[]; kits?: KitId[]; custom?: Pending['custom']; ranked?: boolean }): Promise<boolean> {
    const id = crypto.randomUUID(), now = Date.now();
    const cfg: MatchConfig = { id, kit: p.kit, map: p.map, region: p.region, players: p.players, ...(p.sides ? { mode: p.mode ?? 'duel', sides: p.sides } : {}), ...(p.kits ? { kits: p.kits } : {}), ...(p.custom ? { rules: p.custom.rules, code: p.custom.code } : {}), ...(p.ranked ? { ranked: true } : {}) };
    try {
      await this.env.MATCH.get(this.env.MATCH.idFromName(id), { locationHint: p.region as DurableObjectLocationHint }).init(cfg);
    } catch (e) {
      console.log('match init failed', String(e));
      return false;
    }
    this.hall.started(cfg, p.custom?.rules ?? NORMAL_RULES, !!p.custom);
    const shown = p.players.map((x) => ({ username: x.username, nick: x.nick, skin: x.skin, gear: x.gear, bot: !!x.bot, ...(x.t ? { t: x.t } : {}) }));
    for (const me of sides) {
      const i = p.players.findIndex((x) => x.uid === me.a.uid), opp = shown[i === 0 ? 1 : 0]!;
      me.a.state = 'match';
      me.a.grp = '';
      me.a.mode = p.mode;
      me.a.match = id;
      me.a.watch = '';
      me.a.pend = '';
      me.a.last = p.map;
      me.a.since = now;
      this.setAtt(me.ws, me.a);
      me.ws.send(JSON.stringify({
        t: 'matched', matchId: id, kit: p.kits?.[i] ?? p.kit, map: p.map, how: p.how, ...(p.votes ? { votes: [p.votes[i], p.votes[1 - i]] } : {}), region: p.region, regionName: REGION_NAMES[p.region],
        opponent: opp, ...(p.sides ? { mode: p.mode, sides: p.sides, players: shown, you: i, kitHow: p.kitHow } : {}), ...(p.ranked ? { ranked: true } : {}), ...(p.custom ? { rules: p.custom.rules, code: p.custom.code } : {}),
      }));
    }
    this.broadcast();
    return true;
  }

  /** The window a player is most free in. */
  private main(uid: number): Side | null {
    const all = this.sockets().filter((s) => s.a.uid === uid);
    return all.find((s) => s.a.state === 'menu' || s.a.state === 'queue') ?? all[0] ?? null;
  }

  /** A challenge or a duel in a custom lobby (sections 16, 28, 30): '' when it is on, or why not. */
  async duel(uids: [number, number], setup: DuelSetup, from: { code: string; last: string }): Promise<string> {
    if (uids.some((u) => this.busy(u))) return 'One of you is in another duel.';
    const a = this.main(uids[0]), b = this.main(uids[1]);
    if (!a || !b) return 'Your opponent is not online any more.';
    const custom = { code: from.code, rules: setup.rules };
    if (setup.map === 'vote') {
      await this.startVote([a.ws, b.ws], setup.kit, custom);
      return '';
    }
    const map = setup.map === 'random' ? voteMap([null, null], [from.last || a.a.last, from.last || b.a.last], Math.random).map : setup.map;
    const player = ({ a: x }: Side) => ({ uid: x.uid, username: x.username, nick: x.nick, skin: x.skin, gear: x.gear, emotes: x.emotes, ...(x.t ? { t: x.t } : {}) });
    a.a.kit = b.a.kit = setup.kit;
    const ok = await this.launch([a, b], { kit: setup.kit, map, region: regionFor(a.a.cont, a.a.lon), players: [player(a), player(b)], votes: [null, null], how: setup.map === 'random' ? 'random' : 'picked', custom });
    return ok ? '' : 'Could not start the duel. Try again.';
  }

  /**
   * A match of a custom lobby with more than two seats, or with bots in it (section 16): `seats` in order, a uid or a bot's
   * level. '' when it is on, or why not.
   */
  async crowd(seats: (number | { bot: number })[], setup: DuelSetup, from: { code: string; last: string }): Promise<string> {
    const mode = setup.mode ?? 'duel', people = seats.filter((s): s is number => typeof s === 'number');
    if (people.some((u) => this.busy(u))) return 'Someone is in another match.';
    const sides = people.map((u) => this.main(u));
    if (sides.some((s) => !s)) return 'Someone is not online any more.';
    const taken: string[] = [];
    const players = seats.map((s) => {
      if (typeof s === 'number') {
        const x = sides.find((o) => o!.a.uid === s)!.a;
        return { uid: x.uid, username: x.username, nick: x.nick, skin: x.skin, gear: x.gear, emotes: x.emotes, ...(x.t ? { t: x.t } : {}) };
      }
      const { power: _, ...b } = this.groups.bots(1, s.bot, taken)[0]!;
      taken.push(b.bot!);
      return b;
    });
    const custom = { code: from.code, rules: setup.rules }, maps = mapsFor(mode, setup.kit), goal = MODES[mode].goal, teams = setup.shape?.teams, kit: KitId = goal === 'bed' ? 'bed' : setup.kit;
    if (setup.map === 'vote') {
      await this.groups.vote(mode, sides as Side[], players, groupMaps(mode, [from.last], Math.random), goal === 'flag' && kit !== 'custom' ? [...kitsFor(mode)] : [kit], custom, teams);
      return '';
    }
    const fresh = maps.filter((m) => m !== from.last || maps.length < 2), map = setup.map === 'random' ? fresh[Math.floor(Math.random() * fresh.length)]! : setup.map;
    // Capture the Flag: everybody the kit they had last, a bot its favourite; it can be changed during the countdown.
    const kits = goal === 'flag' ? players.map((p) => { if (kit === 'custom') return kit; const k = p.uid > 0 ? sides.find((s) => s!.a.uid === p.uid)!.a.kits?.[0] : rosterBot(p.bot ?? '')?.kit; return k && kitsFor(mode).includes(k) ? k : 'sword'; }) : null;
    for (const s of sides) s!.a.kit = kit;
    const a = sides[0]!.a;
    const ok = await this.launch(sides as Side[], { kit, map, region: regionFor(a.cont, a.lon), players, mode, sides: sidesOf(mode, players.length, teams), ...(kits ? { kits } : {}), how: setup.map === 'random' ? 'random' : 'picked', custom });
    return ok ? '' : 'Could not start the match. Try again.';
  }

  /** Vote timers that ran out: no vote counts as "any map" (section 16: default random). */
  override async alarm(): Promise<void> {
    const now = Date.now();
    const again = this.hall.tidy(now);
    const all = await this.ctx.storage.list<Pending>({ prefix: 'vote:' });
    let next = Math.min(again, now + DAY, await this.groups.due(now));
    for (const p of all.values()) {
      this.pending.set(p.id, this.pending.get(p.id) ?? p);
      if (p.deadline <= now + 50) await this.resolveVote(this.pending.get(p.id)!);
      else next = Math.min(next, p.deadline);
    }
    await this.wake(next);
    if (again < Infinity) this.broadcast();
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch {
      /* already closed */
    }
    this.left(ws);
    if (this.pendingRequests > 0) {
      this.addUsage({ requests: this.pendingRequests });
      this.pendingRequests = 0;
    }
    this.broadcast();
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.left(ws);
    this.broadcast();
  }
  private left(ws: WebSocket): void {
    this.offers.delete(ws);
    this.flood.delete(ws);
    const a = this.att(ws);
    if (a && !this.sockets().some((s) => s.ws !== ws && s.a.uid === a.uid)) this.hall.gone(a.uid);
  }

  // ------------------------------------------------------------ called by matches and the Worker

  addFeed(item: FeedItem): void {
    this.countSelf(1);
    this.sql.exec('INSERT INTO feed (at, item) VALUES (?, ?)', item.at, JSON.stringify(item));
    this.sql.exec('DELETE FROM feed WHERE at < (SELECT MIN(at) FROM (SELECT at FROM feed ORDER BY at DESC LIMIT 20))');
    const msg = JSON.stringify({ t: 'feed', item });
    for (const { ws } of this.sockets()) ws.send(msg);
  }

  /** Tiers reached, streaks, the boss, a week's winner: the news on Home (section 34). */
  addNews(items: NewsItem[]): void {
    this.countSelf(1);
    for (const item of items) this.sql.exec('INSERT INTO news (at, item) VALUES (?, ?)', item.at, JSON.stringify(item));
    this.sql.exec('DELETE FROM news WHERE at < (SELECT MIN(at) FROM (SELECT at FROM news ORDER BY at DESC LIMIT 12))');
    this.toAll({ t: 'news', items });
  }

  /** A match ended: everyone in it goes back to the menu state. They can still write to each other until they leave. */
  matchOver(id: string, uids: number[]): void {
    this.countSelf(1);
    this.hall.over(id);
    for (const { ws, a } of this.sockets()) {
      // Someone who left this one early may be in another match by now.
      if (uids.includes(a.uid) && a.state === 'match' && (!a.match || a.match === id)) {
        a.state = 'menu';
        a.since = Date.now();
        this.setAtt(ws, a);
      }
    }
    this.broadcast();
  }
  /** Both pressed Rematch: the same two in a new room. */
  matchStarted(cfg: MatchConfig): void {
    this.countSelf(1);
    this.hall.started(cfg, cfg.rules ?? NORMAL_RULES, !!cfg.rules);
    for (const { ws, a } of this.sockets()) {
      if (!cfg.players.some((p) => p.uid === a.uid)) continue;
      a.state = 'match';
      a.mode = cfg.mode;
      a.match = cfg.id;
      a.since = Date.now();
      this.setAtt(ws, a);
    }
    this.broadcast();
  }
  matchStandIn(id: string, i: number, uid: number, p: Person | null): void {
    this.countSelf(1);
    this.hall.standIn(id, i, uid, p);
    this.broadcast();
  }
  matchScore(id: string, score: number[], watchers: number): void {
    this.countSelf(1);
    this.hall.score(id, score, watchers);
    this.broadcast();
  }
  mayWatch(uid: number, id: string): string {
    this.countSelf(1);
    return this.hall.mayWatch(uid, id);
  }

  /** From Accounts: changed names, looks, friends, blocks or privacy choices. */
  setPeople(list: (Someone & { gear: string; emotes: string[] })[]): void {
    this.countSelf(1);
    for (const p of list) {
      this.hall.remember({ uid: p.uid, person: p.person, rel: p.rel });
      for (const { ws, a } of this.sockets()) {
        if (a.uid !== p.uid) continue;
        this.setAtt(ws, { ...a, nick: p.person.nick, skin: p.person.skin, gear: p.gear, emotes: p.emotes, ...(p.person.t ? { t: p.person.t } : {}) });
      }
    }
    this.broadcast();
  }
  tell(uid: number, m: object): void {
    this.countSelf(1);
    this.toUser(uid, m);
  }
  forget(uid: number): void {
    this.hall.forget(uid);
    this.broadcast();
  }
  chatFor(uid: number, id: number): { uid: number; ch: string; text: string } | null {
    return this.hall.proof(uid, id);
  }
  chatRemove(id: number): { name: string; ch: string; text: string } | null {
    return this.hall.remove(id);
  }
  async setBoard(b: Board): Promise<void> {
    await this.ctx.storage.put('board', b);
    this.toAll({ t: 'board', board: b });
  }
  /** The owner disconnects someone, or banned them: every window closes with the reason, and a duel they are in is lost. */
  async kick(uid: number, reason: string, ban: boolean): Promise<boolean> {
    const mine = this.sockets().filter((s) => s.a.uid === uid), l = this.hall.liveOf(uid);
    if (l) await this.env.MATCH.get(this.env.MATCH.idFromName(l.id)).kick(uid).catch((e: unknown) => console.log('kick from match failed', String(e)));
    if (ban) {
      this.hall.leaveParty(uid);
      this.hall.leaveRoom(uid);
    }
    for (const { ws } of mine) {
      ws.send(JSON.stringify({ t: 'kicked', reason, ban }));
      ws.close(4403, 'Disconnected by the owner');
    }
    return mine.length > 0 || !!l;
  }
}
