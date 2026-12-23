/**
 * Match Durable Object: one per duel, placed near the players, running the authoritative 20-tick loop
 * (spec section 41). Clients send inputs only; the server simulates, checks reach and cooldowns, and sends
 * snapshots. A player who drops has 30 s to come back; after that the match is forfeited. The room shuts down a
 * minute after the match ends (rematch window) or as soon as everyone has left.
 */
import { DurableObject } from 'cloudflare:workers';
import { NET, TICK_MS, isKit, type KitId } from '../../shared/src/config/game.ts';
import { MAPS, cloudstep } from '../../shared/src/world/maps.ts';
import { Duel, IDLE, type DuelInput, type DuelEvent } from '../../shared/src/sim/duel.ts';
import {
  C2S, EMOTE_GAP_MS, S2C, Reader, Writer, jsonMsg, readInputs, readJson, writeSnap,
  type EmoteMsg, type InfoMsg, type MatchResult, type ModsMsg, type Welcome,
} from '../../shared/src/net/protocol.ts';
import { NORMAL_RULES, REACTIONS, REACTION_GAP_MS, type DuelRules } from '../../shared/src/social/social.ts';
import { cosItem, isUnlocked } from '../../shared/src/cosmetics/catalog.ts';
import { Feed } from '../../shared/src/net/feed.ts';
import type { Env } from './env.ts';
import type { PublicUser } from './accounts.ts';
import { REGION_NAMES } from './lobby.ts';

export interface MatchConfig {
  id: string;
  kit: KitId;
  map: string;
  region: string;
  players: { uid: number; username: string; nick: string; skin?: string; gear?: string; emotes?: string[] }[];
  /** A challenge or custom lobby duel: its rules, and the lobby's code ('' for a challenge). */
  rules?: DuelRules;
  code?: string;
}

/** At most this many people watch one duel (their snapshots cost the room time). */
const MAX_WATCHERS = 16;

interface Slot {
  ws: WebSocket | null;
  /** The player's inputs: a jitter buffer that never drops a step (net/feed.ts, net/inputs.ts). */
  feed: Feed;
  droppedAt: number | null;
  msgs: number;
  msgWindow: number;
  /** When this player last emoted (emotes are passed on at most one per EMOTE_GAP_MS). */
  lastEmote: number;
  lastReact: number;
  /** This player's ping as their computer measured it (sent with each Ping, shown to the other player). */
  ping: number;
}

const NO_SHOW_MS = 20_000;

export class Match extends DurableObject<Env> {
  private cfg: MatchConfig | null = null;
  private duel: Duel | null = null;
  private slots: Slot[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTick = 0;
  private startedAt = 0;
  private ended = false;
  private incoming = 0;
  private votes: [boolean, boolean] = [false, false];
  private result: MatchResult | null = null;
  /** The owner's nickname once they used a tool here. */
  private modBy = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.cfg = (await ctx.storage.get<MatchConfig>('cfg')) ?? null;
      this.result = (await ctx.storage.get<MatchResult>('result')) ?? null;
      this.votes = (await ctx.storage.get<[boolean, boolean]>('votes')) ?? [false, false];
      this.ended = this.result !== null;
    });
  }

  private newSlot(i: number): Slot {
    return { ws: null, feed: new Feed(i, { ...IDLE }), droppedAt: null, msgs: 0, msgWindow: 0, lastEmote: 0, lastReact: 0, ping: 0 };
  }

  /** Called by the Lobby (or by a finished match for a rematch) before anyone connects. */
  async init(cfg: MatchConfig): Promise<void> {
    this.cfg = cfg;
    await this.ctx.storage.put('cfg', cfg);
    await this.ctx.storage.setAlarm(Date.now() + NO_SHOW_MS);
  }

  private ensureDuel(): Duel {
    if (!this.duel) {
      const cfg = this.cfg!;
      this.duel = new Duel((MAPS[cfg.map] ?? cloudstep)(), isKit(cfg.kit) ? cfg.kit : 'sword', 1, cfg.rules ?? NORMAL_RULES);
      this.duel.drain();
      this.slots = [this.newSlot(0), this.newSlot(1)];
      for (let i = 0; i < 2; i++) this.slots[i]!.feed.q.last = { ...IDLE, yaw: this.duel.players[i]!.yaw };
    }
    return this.duel;
  }

  override async fetch(req: Request): Promise<Response> {
    this.incoming++;
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const user = JSON.parse(decodeURIComponent(req.headers.get('X-User') ?? 'null')) as PublicUser | null;
    const cfg = this.cfg;
    if (!user || !cfg) return new Response('This match does not exist any more.', { status: 404 });
    const idx = cfg.players.findIndex((p) => p.uid === user.id);
    if (idx < 0) return this.watch(user);
    if (this.ended && !this.result) return new Response('This match has ended.', { status: 410 });
    const duel = this.ensureDuel();
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [`p${idx}`, `u${user.id}`, ...(user.owner ? ['o'] : [])]);
    const slot = this.slots[idx]!;
    if (slot.ws && slot.ws !== server) {
      try {
        slot.ws.close(4000, 'Opened in another tab');
      } catch {
        /* gone */
      }
    }
    slot.ws = server;
    slot.feed.reset();
    slot.droppedAt = null;
    server.send(jsonMsg(S2C.Welcome, this.welcome(idx)));
    if (this.result) server.send(jsonMsg(S2C.Info, { kind: 'result', result: this.result, votes: this.votes } satisfies InfoMsg));
    // Tell the other player this one is here: after a drop, and also on the first join, so the player who joined
    // first does not keep thinking the opponent is away for the whole match.
    this.sendTo(1 - idx, jsonMsg(S2C.Info, { kind: 'opponentBack' } satisfies InfoMsg));
    this.toWatchers(jsonMsg(S2C.Info, { kind: 'opponentBack', p: idx } satisfies InfoMsg));
    if (!this.timer && !this.ended && this.slots.every((s) => s.ws)) this.start();
    return new Response(null, { status: 101, webSocket: client });
  }

  private welcome(idx: number): Welcome {
    const cfg = this.cfg!, duel = this.duel!;
    return {
      you: idx, matchId: cfg.id, map: cfg.map, kits: [...duel.kits], world: duel.world.diff(), tick: duel.tick, region: REGION_NAMES[cfg.region] ?? cfg.region,
      players: cfg.players.map((p, i) => ({ name: p.username, nick: p.nick, skin: p.skin ?? 's1', gear: p.gear ?? '', bot: false, connected: !!this.slots[i]!.ws || i === idx })),
      ...(cfg.rules ? { rules: cfg.rules, code: cfg.code ?? '' } : {}), mods: this.modsNow(), watchers: this.watchers().length, phase: duel.phase, score: [...duel.score],
    };
  }

  // ---------------------------------------------------------------- watching (sections 19, 34, 42)

  private watchers(): WebSocket[] {
    return this.ctx.getWebSockets('w').filter((w) => w.readyState === WebSocket.OPEN);
  }
  private toWatchers(msg: ArrayBuffer): void {
    for (const w of this.watchers()) {
      try {
        w.send(msg);
      } catch {
        /* gone */
      }
    }
  }
  /** Someone who is not in the duel: the Lobby knows whether they may see it (privacy, blocks, custom lobby, owner). */
  private async watch(user: PublicUser): Promise<Response> {
    if (this.ended) return this.refuse('That duel is over.');
    const no = await this.env.LOBBY.getByName('main').mayWatch(user.id, this.cfg!.id);
    if (no) return this.refuse(no);
    for (const w of this.ctx.getWebSockets(`u${user.id}`)) w.close(4000, 'Opened in another tab');
    if (this.watchers().length >= MAX_WATCHERS && !user.owner) return this.refuse(`${MAX_WATCHERS} people are watching this duel already.`);
    this.ensureDuel();
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['w', `u${user.id}`, ...(user.owner ? ['o'] : [])]);
    pair[1].send(jsonMsg(S2C.Welcome, this.welcome(-1)));
    this.countWatchers();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  /** A page cannot read why a connection was turned down, so it is opened and closed again with the reason. */
  private refuse(why: string): Response {
    const pair = new WebSocketPair();
    pair[1].accept();
    pair[1].close(4403, why);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  /** Both players see how many are watching (section 34), and so does the live list. */
  private countWatchers(): void {
    const n = this.watchers().length, msg = jsonMsg(S2C.Info, { kind: 'watchers', n } satisfies InfoMsg);
    for (let i = 0; i < 2; i++) this.sendTo(i, msg);
    this.toWatchers(msg);
    if (!this.ended) this.report(n);
  }
  private report(n = this.watchers().length): void {
    this.ctx.waitUntil(this.env.LOBBY.getByName('main').matchScore(this.cfg!.id, [...this.duel!.score], n).catch(() => undefined));
  }

  // ---------------------------------------------------------------- the owner's tools (section 42)

  private modsNow(): ModsMsg {
    return { mods: this.duel!.mods, used: this.duel!.modded, by: this.modBy };
  }
  /** Only from a connection whose account is the owner's; everybody in the duel is told, and it is written to the log. */
  private mod(ws: WebSocket, r: Reader): void {
    const tags = this.ctx.getTags(ws);
    if (!tags.includes('o') || !this.duel || this.ended) return;
    let done: string | null = null;
    try {
      done = this.duel.mod(readJson(r));
    } catch {
      return;
    }
    if (!done) return;
    if (this.duel.nextMap) this.ctx.waitUntil(this.ctx.storage.put('nextMap', this.duel.nextMap));
    const uid = Number(tags.find((t) => t.startsWith('u'))!.slice(1));
    this.modBy ||= this.cfg!.players.find((p) => p.uid === uid)?.nick ?? 'The owner';
    const msg = jsonMsg(S2C.Mods, this.modsNow());
    for (let i = 0; i < 2; i++) this.sendTo(i, msg);
    this.toWatchers(msg);
    const names = this.cfg!.players.map((p) => p.username).join(' vs ');
    this.ctx.waitUntil(this.env.ACCOUNTS.getByName('main').modUsed(uid, `${done} in ${names}`).catch(() => undefined));
  }
  /** The owner disconnected or banned this player: the duel is lost for them. */
  async kick(uid: number): Promise<void> {
    const i = this.cfg?.players.findIndex((p) => p.uid === uid) ?? -1;
    if (i >= 0 && this.duel && !this.ended) {
      this.duel.forfeit(i);
      this.finish(true);
    }
    for (const w of this.ctx.getWebSockets(`u${uid}`)) w.close(4403, 'Disconnected by the owner');
  }

  private start(): void {
    this.startedAt = Date.now();
    this.nextTick = Date.now() + TICK_MS;
    this.timer = setInterval(() => this.loop(), TICK_MS / 2);
  }

  private stopLoop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private sendTo(i: number, msg: ArrayBuffer): void {
    const ws = this.slots[i]?.ws;
    if (!ws) return;
    try {
      ws.send(msg);
    } catch {
      /* the close handler deals with it */
    }
  }

  private loop(): void {
    const now = Date.now();
    let n = 0;
    while (this.nextTick <= now && n < 4 && !this.ended) {
      this.tickOnce();
      this.nextTick += TICK_MS;
      n++;
    }
    if (now - this.nextTick > 500) this.nextTick = now;
    // Reconnect grace (section 41: 30 s).
    for (let i = 0; i < 2 && !this.ended; i++) {
      const d = this.slots[i]!.droppedAt;
      if (d !== null && now - d > NET.reconnectGraceMs) {
        this.duel!.forfeit(i);
        this.finish(true);
      }
    }
  }

  private tickOnce(): void {
    const duel = this.duel!;
    const inputs: [DuelInput, DuelInput] = [IDLE, IDLE];
    for (let i = 0; i < 2; i++) {
      // One input per player per tick from the jitter buffer: bursts are caught up as extra steps, late inputs are
      // stood in for and undone when they arrive (net/feed.ts).
      const s = this.slots[i]!;
      inputs[i] = s.feed.next(duel, !!s.ws, { ...IDLE, yaw: duel.players[i]!.yaw, pitch: duel.players[i]!.pitch });
    }
    duel.step(inputs);
    const events: DuelEvent[] = duel.drain();
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i]!;
      if (!s.ws) continue;
      this.sendTo(i, this.snap(i, s.feed.q.ack, s.feed.provisional));
      if (events.length) this.sendTo(i, jsonMsg(S2C.Events, events));
    }
    if (this.ctx.getWebSockets('w').length) {
      this.toWatchers(this.snap(-1, 0));
      if (events.length) this.toWatchers(jsonMsg(S2C.Events, events));
    }
    if (duel.phase === 'matchEnd') this.finish(false);
    else if (events.some((e) => e.t === 'round')) this.report();
  }

  /** The state for player `to` (-1: someone watching). The other player's shield goes out as far up as its holder sees it (Duel.shieldShown). */
  private snap(to: number, ack: number, provisional = false): ArrayBuffer {
    const d = this.duel!;
    const players = d.players.map((p, i) => (i !== to && p.using === 'shield' ? { ...p, useTicks: d.shieldShown(i) } : p));
    return writeSnap({ tick: d.tick, phase: d.phase, phaseTicks: d.phaseTicks, round: d.round, score: d.score, ack, provisional, players, projectiles: d.projectiles, crystals: d.crystals });
  }

  private finish(forfeit: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.stopLoop();
    const duel = this.duel!;
    // A forfeit happens between ticks: send its end event and a last snapshot before the loop is gone.
    const events: DuelEvent[] = duel.drain();
    if (events.length) {
      for (let i = 0; i < 2; i++) {
        const s = this.slots[i]!;
        if (!s.ws) continue;
        this.sendTo(i, this.snap(i, s.feed.q.ack));
        this.sendTo(i, jsonMsg(S2C.Events, events));
      }
      this.toWatchers(this.snap(-1, 0));
      this.toWatchers(jsonMsg(S2C.Events, events));
    }
    const cfg = this.cfg!;
    const durationS = Math.round((Date.now() - this.startedAt) / 1000);
    const result: MatchResult = {
      winner: duel.winner, score: [...duel.score], forfeit,
      stats: duel.stats.map((s) => ({ swings: s.swings, hits: s.hits, damageDealt: s.damageDealt, damageTaken: s.damageTaken, crits: s.crits, sprintHits: s.sprintHits, longestCombo: s.longestCombo, roundsWon: s.roundsWon, blocked: s.blocked, broken: s.broken, smashes: s.smashes, arrows: s.arrows, blasts: s.blasts })),
      durationS,
    };
    this.result = result;
    const msg = jsonMsg(S2C.Info, { kind: 'result', result, votes: this.votes } satisfies InfoMsg);
    for (let i = 0; i < 2; i++) this.sendTo(i, msg);
    this.toWatchers(msg);
    this.ctx.waitUntil(this.afterMatch(result, cfg, durationS, duel.modded));
  }

  private async afterMatch(result: MatchResult, cfg: MatchConfig, durationS: number, modded: boolean): Promise<void> {
    await this.ctx.storage.put('result', result);
    await this.ctx.storage.setAlarm(Date.now() + NET.matchIdleShutdownMs);
    const accounts = this.env.ACCOUNTS.getByName('main');
    const lobby = this.env.LOBBY.getByName('main');
    try {
      await accounts.recordMatch({
        id: cfg.id, kit: cfg.kit, map: cfg.map, players: cfg.players.map((p) => ({ uid: p.uid, name: p.nick, bot: false })),
        winner: result.winner, score: result.score, forfeit: result.forfeit, durationS, stats: result.stats, ...(cfg.rules ? { rules: cfg.rules } : {}), modded,
      });
      const w = result.winner;
      if ((w === 0 || w === 1) && !modded) {
        await lobby.addFeed({
          at: Date.now(), kind: 'duel', kit: cfg.kit, score: [result.score[w]!, result.score[1 - w]!],
          winner: { nick: cfg.players[w]!.nick, bot: false }, loser: { nick: cfg.players[1 - w]!.nick, bot: false },
        });
      }
      // Usage: incoming messages count 20 to 1; a running match object is billed at 128 MB.
      await lobby.addUsage({ requests: this.incoming / 20 + 4, gbs: durationS * 0.128, matches: 1, matchSeconds: durationS });
      await lobby.matchOver(cfg.id, cfg.players.map((p) => p.uid));
    } catch (e) {
      console.log('after-match report failed', String(e));
    }
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    this.incoming++;
    if (typeof data === 'string' || data.byteLength < 1 || data.byteLength > 2048) return;
    const first = new Uint8Array(data)[0];
    if (first === C2S.Mod) return this.mod(ws, new Reader(data).skip());
    const idx = this.indexOf(ws);
    if (idx < 0) {
      // Someone watching: only their connection check is answered. Nothing they send reaches the duel.
      if (first === C2S.Ping && data.byteLength >= 9) ws.send(new Writer(16).u8(S2C.Pong).f64(new Reader(data).skip().f64()).u32(this.duel?.tick ?? 0).u16(0).done());
      return;
    }
    const s = this.slots[idx]!;
    // Rate limit: inputs arrive about 10 times a second; anything far beyond that is dropped, floods are closed.
    const now = Date.now();
    if (now - s.msgWindow > 1000) {
      s.msgWindow = now;
      s.msgs = 0;
    }
    if (++s.msgs > 60) {
      if (s.msgs > 200) ws.close(4008, 'Too many messages');
      return;
    }
    const r = new Reader(data);
    const type = r.u8();
    switch (type) {
      case C2S.Inputs: {
        if (this.ended) return;
        s.feed.q.push(readInputs(r), NET.maxInputsQueued);
        break;
      }
      case C2S.Ping: {
        const t = r.f64();
        if (r.left >= 2) s.ping = Math.min(5000, r.u16());
        const other = this.slots[1 - idx];
        ws.send(new Writer(16).u8(S2C.Pong).f64(t).u32(this.duel?.tick ?? 0).u16(other?.ws ? other.ping : 0).done());
        break;
      }
      case C2S.Leave:
        if (!this.ended && this.duel) {
          this.duel.forfeit(idx);
          this.finish(true);
        }
        break;
      case C2S.Rematch:
        await this.vote(idx);
        break;
      case C2S.Emote: {
        // Drawing only (section 21): the duel never sees it. Known emotes that are unlocked, one per EMOTE_GAP_MS.
        if (!this.duel || now - s.lastEmote < EMOTE_GAP_MS) return;
        let id = '';
        try {
          id = String(readJson<{ id?: unknown }>(r).id ?? '');
        } catch {
          return;
        }
        if (!isUnlocked(cosItem('emote', id), new Set((this.cfg?.players[idx]?.emotes ?? []).map((e) => `emote:${e}`)))) return;
        s.lastEmote = now;
        this.sendTo(1 - idx, jsonMsg(S2C.Emote, { p: idx, id } satisfies EmoteMsg));
        this.toWatchers(jsonMsg(S2C.Emote, { p: idx, id } satisfies EmoteMsg));
        break;
      }
      case C2S.React: {
        // GG and quick reactions (section 21), during the duel and after it: fixed words, so nothing else can be sent.
        if (now - s.lastReact < REACTION_GAP_MS) return;
        const id = REACTIONS[r.left ? r.u8() : -1]?.id;
        if (!id) return;
        s.lastReact = now;
        const msg = jsonMsg(S2C.React, { p: idx, id } satisfies EmoteMsg);
        this.sendTo(1 - idx, msg);
        this.toWatchers(msg);
        break;
      }
      default:
        break;
    }
  }

  private indexOf(ws: WebSocket): number {
    const tags = this.ctx.getTags(ws);
    const t = tags.find((x) => x.startsWith('p'));
    const i = t ? Number(t.slice(1)) : -1;
    if (i < 0 || i > 1) return -1;
    if (!this.slots[i]) this.ensureDuel();
    if (this.slots[i]!.ws !== ws) this.slots[i]!.ws = this.slots[i]!.ws ?? ws;
    return this.slots[i]!.ws === ws ? i : -1;
  }

  /** Both players press Rematch: a fresh match for the same two, and everyone moves over (section 20). */
  private async vote(idx: number): Promise<void> {
    if (!this.result || !this.cfg) return;
    this.votes[idx] = true;
    await this.ctx.storage.put('votes', this.votes);
    const info = jsonMsg(S2C.Info, { kind: 'rematch', votes: this.votes } satisfies InfoMsg);
    for (let i = 0; i < 2; i++) this.sendTo(i, info);
    this.toWatchers(info);
    if (!this.votes[0] || !this.votes[1]) return;
    const id = crypto.randomUUID();
    // A map the owner picked for the next duel (mod menu), or the same one again.
    const next: MatchConfig = { ...this.cfg, id, map: (await this.ctx.storage.get<string>('nextMap')) ?? this.cfg.map };
    const stub = this.env.MATCH.get(this.env.MATCH.idFromName(id), { locationHint: this.cfg.region as DurableObjectLocationHint });
    await stub.init(next);
    await this.env.LOBBY.getByName('main').matchStarted(next).catch(() => undefined);
    const go = jsonMsg(S2C.Info, { kind: 'rematch', votes: this.votes, next: id } satisfies InfoMsg);
    for (let i = 0; i < 2; i++) this.sendTo(i, go);
    this.toWatchers(go);
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
      else ws.close();
    } catch {
      /* already closed */
    }
    this.dropped(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.dropped(ws);
  }

  private dropped(ws: WebSocket): void {
    const tags = this.ctx.getTags(ws);
    if (tags.includes('w')) {
      if (this.cfg && this.duel) this.countWatchers();
      return;
    }
    const i = Number((tags.find((t) => t.startsWith('p')) ?? 'p-1').slice(1));
    const s = this.slots[i];
    if (!s || s.ws !== ws) return;
    s.ws = null;
    if (this.ended) {
      if (this.slots.every((x) => !x.ws)) this.ctx.waitUntil(this.shutdown());
      return;
    }
    s.droppedAt = Date.now();
    s.feed.reset();
    this.sendTo(1 - i, jsonMsg(S2C.Info, { kind: 'opponentLeft', graceS: NET.reconnectGraceMs / 1000 } satisfies InfoMsg));
    this.toWatchers(jsonMsg(S2C.Info, { kind: 'opponentLeft', p: i, graceS: NET.reconnectGraceMs / 1000 } satisfies InfoMsg));
    if (!this.timer && this.slots.every((x) => !x.ws)) {
      // Nobody connected and the match never started.
      this.ctx.waitUntil(this.shutdown());
    }
  }

  /** No-show before the start, or the end of the rematch window: close everything and forget the room. */
  override async alarm(): Promise<void> {
    if (!this.cfg) return;
    if (!this.ended && !this.timer) {
      const msg = jsonMsg(S2C.Info, { kind: 'closing' } satisfies InfoMsg);
      for (let i = 0; i < 2; i++) this.sendTo(i, msg);
      this.toWatchers(msg);
      const lobby = this.env.LOBBY.getByName('main');
      try {
        await lobby.matchOver(this.cfg.id, this.cfg.players.map((p) => p.uid));
      } catch {
        /* lobby busy */
      }
    }
    if (this.timer) {
      await this.ctx.storage.setAlarm(Date.now() + NET.matchIdleShutdownMs);
      return;
    }
    await this.shutdown();
  }

  private async shutdown(): Promise<void> {
    this.stopLoop();
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, 'Match closed');
      } catch {
        /* gone */
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.cfg = null;
  }
}

