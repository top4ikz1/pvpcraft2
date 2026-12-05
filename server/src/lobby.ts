/**
 * Lobby Durable Object: one shared list of who is online and what they are doing, the Quick Duel queue, the
 * "a human is ready, switch?" offer, the activity feed and the daily usage counter (spec sections 19, 20, 34, 41).
 * It uses hibernating WebSockets, so people sitting in menus cost nothing while nothing changes.
 */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env.ts';
import type { PublicUser } from './accounts.ts';

export interface LobbyUser {
  uid: number;
  username: string;
  nick: string;
  skin: string;
  state: 'menu' | 'queue' | 'bot' | 'match' | 'warmup' | 'training';
  kit: string;
  since: number;
  switchable: boolean;
  cont: string;
  lon: number;
}

export interface FeedItem {
  at: number;
  kind: 'duel';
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

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS feed (at INTEGER NOT NULL, item TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, requests REAL NOT NULL, gbs REAL NOT NULL, matches INTEGER NOT NULL, match_seconds REAL NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS waits (at INTEGER NOT NULL, ms INTEGER NOT NULL)');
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
    const user = JSON.parse(req.headers.get('X-User') ?? 'null') as PublicUser | null;
    if (!user) return new Response('Unauthorized', { status: 401 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [`u${user.id}`]);
    const att: LobbyUser = {
      uid: user.id, username: user.username, nick: user.nick, skin: user.skin, state: 'menu', kit: 'sword', since: Date.now(), switchable: false,
      cont: req.headers.get('X-Cont') ?? '', lon: Number(req.headers.get('X-Lon') ?? 0),
    };
    server.serializeAttachment(att);
    const region = regionFor(att.cont, att.lon);
    server.send(JSON.stringify({ t: 'hello', you: att, region, regionName: REGION_NAMES[region], feed: this.feed(), online: this.online(), waiting: this.waiting(), est: this.estimate() }));
    this.broadcast();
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

  private sockets(): { ws: WebSocket; a: LobbyUser }[] {
    const out: { ws: WebSocket; a: LobbyUser }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.att(ws);
      if (a && ws.readyState === WebSocket.OPEN) out.push({ ws, a });
    }
    return out;
  }

  /** One entry per person (several tabs count once). Bots are never listed: they are not online humans. */
  private online(): Pick<LobbyUser, 'username' | 'nick' | 'skin' | 'state' | 'kit' | 'since'>[] {
    const seen = new Map<number, LobbyUser>();
    for (const { a } of this.sockets()) {
      const prev = seen.get(a.uid);
      if (!prev || (prev.state === 'menu' && a.state !== 'menu')) seen.set(a.uid, a);
    }
    return [...seen.values()].map((a) => ({ username: a.username, nick: a.nick, skin: a.skin, state: a.state, kit: a.kit, since: a.since }));
  }

  private waiting(): Record<string, number> {
    const w: Record<string, number> = { sword: 0 };
    for (const { a } of this.sockets()) if (a.state === 'queue') w[a.kit] = (w[a.kit] ?? 0) + 1;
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

  private feed(): FeedItem[] {
    return this.sql.exec<{ item: string }>('SELECT item FROM feed ORDER BY at DESC LIMIT 20').toArray().map((r) => JSON.parse(r.item) as FeedItem);
  }

  private broadcast(): void {
    const msg = JSON.stringify({ t: 'presence', online: this.online(), waiting: this.waiting(), est: this.estimate() });
    for (const { ws } of this.sockets()) ws.send(msg);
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
    let m: { t?: string; kit?: string; s?: string; on?: boolean; accept?: boolean };
    try {
      m = JSON.parse(raw) as typeof m;
    } catch {
      return;
    }
    const a = this.att(ws);
    if (!a) return;
    switch (m.t) {
      case 'queue': {
        a.state = 'queue';
        a.kit = m.kit === 'sword' ? 'sword' : 'sword';
        a.since = Date.now();
        a.switchable = false;
        this.setAtt(ws, a);
        await this.tryMatch(ws, a);
        break;
      }
      case 'cancel':
        if (a.state === 'queue') {
          a.state = 'menu';
          a.since = Date.now();
          this.setAtt(ws, a);
        }
        break;
      case 'state': {
        const s = m.s as LobbyUser['state'];
        if (['menu', 'bot', 'match', 'warmup', 'training'].includes(s)) {
          // Warm-up keeps your place in the queue (section 20).
          if (!(s === 'warmup' && a.state === 'queue')) {
            a.state = s;
            a.since = Date.now();
          }
          if (s !== 'bot') a.switchable = false;
          this.setAtt(ws, a);
        }
        break;
      }
      case 'switchable':
        a.switchable = !!m.on && a.state === 'bot';
        this.setAtt(ws, a);
        if (a.switchable) {
          const other = this.sockets().find((s) => s.a.state === 'queue' && s.a.uid !== a.uid && s.a.kit === a.kit);
          if (other) this.offer(ws, other.ws);
        }
        break;
      case 'switch': {
        const o = this.offers.get(ws);
        this.offers.delete(ws);
        if (!o || o.expires < Date.now()) break;
        const b = this.att(o.from);
        if (m.accept && b && b.state === 'queue') await this.makeMatch([o.from, ws]);
        break;
      }
      default:
        return;
    }
    this.broadcast();
  }

  private offer(botPlayer: WebSocket, queued: WebSocket): void {
    const q = this.att(queued);
    if (!q) return;
    this.offers.set(botPlayer, { from: queued, expires: Date.now() + 6000 });
    botPlayer.send(JSON.stringify({ t: 'offer', nick: q.nick, username: q.username, skin: q.skin }));
  }

  private async tryMatch(ws: WebSocket, a: LobbyUser): Promise<void> {
    const other = this.sockets()
      .filter((s) => s.ws !== ws && s.a.state === 'queue' && s.a.uid !== a.uid && s.a.kit === a.kit)
      .sort((x, y) => x.a.since - y.a.since)[0];
    if (other) {
      await this.makeMatch([other.ws, ws]);
      return;
    }
    // Someone playing a bot whose round 1 has not started can switch to this human (section 20).
    const sw = this.sockets().find((s) => s.a.switchable && s.a.uid !== a.uid && s.a.kit === a.kit);
    if (sw) this.offer(sw.ws, ws);
  }

  private async makeMatch(pair: [WebSocket, WebSocket]): Promise<void> {
    const [aw, bw] = pair;
    const a = this.att(aw), b = this.att(bw);
    if (!a || !b) return;
    const id = crypto.randomUUID();
    const region = regionFor(a.cont, a.lon);
    const stub = this.env.MATCH.get(this.env.MATCH.idFromName(id), { locationHint: region as DurableObjectLocationHint });
    const now = Date.now();
    for (const x of [a, b]) {
      if (x.state === 'queue') this.sql.exec('INSERT INTO waits (at, ms) VALUES (?, ?)', now, now - x.since);
    }
    this.sql.exec('DELETE FROM waits WHERE at < ?', now - 86_400_000);
    try {
      await stub.init({
        id, kit: a.kit, map: 'cloudstep', region,
        players: [{ uid: a.uid, username: a.username, nick: a.nick, skin: a.skin }, { uid: b.uid, username: b.username, nick: b.nick, skin: b.skin }],
      });
    } catch (e) {
      const msg = JSON.stringify({ t: 'error', error: 'Could not start the match. You are still in the queue.' });
      aw.send(msg);
      bw.send(msg);
      console.log('match init failed', String(e));
      return;
    }
    for (const [ws, me, opp] of [[aw, a, b], [bw, b, a]] as const) {
      me.state = 'match';
      me.since = now;
      me.switchable = false;
      this.setAtt(ws, me);
      ws.send(JSON.stringify({ t: 'matched', matchId: id, kit: me.kit, map: 'cloudstep', region, regionName: REGION_NAMES[region], opponent: { username: opp.username, nick: opp.nick, skin: opp.skin } }));
    }
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch {
      /* already closed */
    }
    this.offers.delete(ws);
    this.flood.delete(ws);
    if (this.pendingRequests > 0) {
      this.addUsage({ requests: this.pendingRequests });
      this.pendingRequests = 0;
    }
    this.broadcast();
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.offers.delete(ws);
    this.flood.delete(ws);
    this.broadcast();
  }

  // ------------------------------------------------------------ called by matches and the Worker

  addFeed(item: FeedItem): void {
    this.countSelf(1);
    this.sql.exec('INSERT INTO feed (at, item) VALUES (?, ?)', item.at, JSON.stringify(item));
    this.sql.exec('DELETE FROM feed WHERE at < (SELECT MIN(at) FROM (SELECT at FROM feed ORDER BY at DESC LIMIT 20))');
    const msg = JSON.stringify({ t: 'feed', item });
    for (const { ws } of this.sockets()) ws.send(msg);
  }

  /** A match ended: everyone in it goes back to the menu state. */
  matchOver(uids: number[]): void {
    for (const { ws, a } of this.sockets()) {
      if (uids.includes(a.uid) && a.state === 'match') {
        a.state = 'menu';
        a.since = Date.now();
        this.setAtt(ws, a);
      }
    }
    this.broadcast();
  }
}
