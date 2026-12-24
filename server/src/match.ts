/**
 * Match Durable Object: one per match, placed near the players, running the authoritative 20-tick loop
 * (spec section 41). Clients send inputs only; the server simulates, checks reach and cooldowns, and sends
 * snapshots. A player who drops has 30 s to come back. After that a duel is forfeited; in a team fight or last one
 * standing a bot plays on in their place, so the others can finish, and the match ends when no player is left. The room
 * shuts down a minute after the match ends (rematch window) or as soon as everyone has left.
 */
import { DurableObject } from 'cloudflare:workers';
import { NET, TICK_MS, anyKit, type KitId } from '../../shared/src/config/game.ts';
import { mapOf } from '../../shared/src/world/maps.ts';
import { Duel, IDLE, type DuelInput, type DuelEvent } from '../../shared/src/sim/duel.ts';
import {
  C2S, EMOTE_GAP_MS, S2C, Reader, Writer, jsonMsg, readInputs, readJson, writeSnap,
  type EmoteMsg, type InfoMsg, type MatchResult, type ModsMsg, type Welcome,
} from '../../shared/src/net/protocol.ts';
import type { RingView } from '../../shared/src/sim/ring.ts';
import { NORMAL_RULES, REACTIONS, REACTION_GAP_MS, type DuelRules, type Person } from '../../shared/src/social/social.ts';
import { MODES, type ModeId } from '../../shared/src/config/modes.ts';
import { Bot } from '../../shared/src/bot/bot.ts';
import { pickBots, rosterBot } from '../../shared/src/bot/roster.ts';
import type { Act } from '../../shared/src/sim/goal.ts';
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
  /** The players in seat order (one side after the other). `bot`: a named bot (bot/roster.ts); its uid is below 0. */
  players: { uid: number; username: string; nick: string; skin?: string; gear?: string; emotes?: string[]; bot?: string; /** Their tiers (progress/ranks.ts). */ t?: string }[];
  /** A match of more than two: which mode, and the side of each player. Left out for a duel. */
  mode?: ModeId;
  sides?: number[];
  /** Capture the Flag: everybody plays their own kit (by seat). */
  kits?: KitId[];
  /** A challenge or custom lobby duel: its rules, and the lobby's code ('' for a challenge). */
  rules?: DuelRules;
  code?: string;
  /** It moves tiers (sections 36, 40). */
  ranked?: boolean;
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
  /** This player's ping as their computer measured it (sent with each Ping, shown to the others). */
  ping: number;
  /** A bot plays here: from the start, or in place of someone who left (`standin`). */
  bot: Bot | null;
  standin: boolean;
  /** Out for good in BedWars, and gone: nobody has to play on for them. */
  done: boolean;
}

const NO_SHOW_MS = 20_000;
/** In a match of more than two: how long the others wait for someone whose game never connects. */
const LATE_MS = 12_000;
/** After the first press on Rematch in such a match, the others have this long to join in. */
const REMATCH_MS = 12_000;

export class Match extends DurableObject<Env> {
  private cfg: MatchConfig | null = null;
  private duel: Duel | null = null;
  private slots: Slot[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTick = 0;
  private startedAt = 0;
  private ended = false;
  private incoming = 0;
  private votes: boolean[] = [];
  private result: MatchResult | null = null;
  /** The rematch is made already. */
  private moved = false;
  /** The owner's nickname once they used a tool here. */
  private modBy = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.cfg = (await ctx.storage.get<MatchConfig>('cfg')) ?? null;
      this.result = (await ctx.storage.get<MatchResult>('result')) ?? null;
      this.votes = (await ctx.storage.get<boolean[]>('votes')) ?? [];
      this.ended = this.result !== null;
    });
  }

  private newSlot(i: number): Slot {
    return { ws: null, feed: new Feed(i, { ...IDLE }), droppedAt: null, msgs: 0, msgWindow: 0, lastEmote: 0, lastReact: 0, ping: 0, bot: null, standin: false, done: false };
  }
  /** More than two: a team fight or last one standing. */
  private get crowd(): boolean {
    return !!this.cfg?.mode && this.cfg.mode !== 'duel';
  }
  /** Is a person playing here right now (not a bot, and connected)? */
  private here(i: number): boolean {
    return !this.slots[i]!.bot && !!this.slots[i]!.ws;
  }
  private toPlayers(msg: ArrayBuffer, but = -1): void {
    for (let i = 0; i < this.slots.length; i++) if (i !== but) this.sendTo(i, msg);
  }

  /** Called by the Lobby (or by a finished match for a rematch) before anyone connects. */
  async init(cfg: MatchConfig): Promise<void> {
    this.cfg = cfg;
    await this.ctx.storage.put('cfg', cfg);
    await this.ctx.storage.setAlarm(Date.now() + (this.crowd ? LATE_MS : NO_SHOW_MS));
  }

  private ensureDuel(): Duel {
    if (!this.duel) {
      const cfg = this.cfg!;
      const mode = cfg.mode ?? 'duel';
      this.duel = new Duel(mapOf(cfg.map), cfg.kits?.map((k) => (anyKit(k) ? k : 'sword')) ?? (anyKit(cfg.kit) ? cfg.kit : 'sword'), 1, cfg.rules ?? { ...NORMAL_RULES, firstTo: MODES[mode].firstTo as DuelRules['firstTo'] }, cfg.sides ? { mode, sides: [...cfg.sides] } : {});
      this.duel.drain();
      this.slots = cfg.players.map((p, i) => {
        const s = this.newSlot(i);
        s.feed.q.last = { ...IDLE, yaw: this.duel!.players[i]!.yaw };
        if (p.bot) s.bot = this.newBot(i, p.bot);
        return s;
      });
      this.crew();
    }
    return this.duel;
  }
  private newBot(i: number, id: string): Bot {
    const b = rosterBot(id);
    return new Bot(i, b?.level ?? 1, (Date.now() & 0xffff) + i * 97, b?.style ?? 'plain');
  }
  /** Bots of one team share out the other side (bot.ts pickFoe). */
  private crew(): void {
    const all = this.slots.flatMap((s) => (s.bot ? [s.bot] : []));
    for (const b of all) b.crew = all;
  }
  /** Someone left a match of more than two for good: a named bot, tagged as one, plays on for them. */
  private standIn(i: number): void {
    const s = this.slots[i]!, cfg = this.cfg!;
    if (s.bot || s.done || this.ended) return;
    if (this.duel!.goal?.back[i] === -1) {
      // Out of a BedWars match already: they may go, and it still counts as they played it.
      s.done = true;
      s.droppedAt = null;
      const p = cfg.players[i]!;
      this.standNews(i, { username: '', nick: p.nick, skin: p.skin ?? 's1', gear: p.gear ?? '', bot: false } as Person);
      this.emptyNow(i);
      return;
    }
    const b = pickBots(1, 1, Date.now() + i, cfg.players.flatMap((p) => p.bot ?? []))[0]!;
    s.standin = true;
    s.droppedAt = null;
    s.bot = this.newBot(i, b.id);
    this.crew();
    this.stand.set(i, { nick: b.name, skin: b.skin, gear: b.gear ?? '' });
    const msg = jsonMsg(S2C.Info, { kind: 'standin', p: i, who: this.stand.get(i)! } satisfies InfoMsg);
    this.toPlayers(msg);
    this.toWatchers(msg);
    this.standNews(i, { username: '', nick: b.name, skin: b.skin, gear: b.gear ?? '' });
    this.emptyNow(i);
  }
  /** Nobody but bots (and people who are out and gone) is left: it ends here. */
  private emptyNow(i: number): void {
    if (this.slots.some((x) => !x.bot && !x.done)) return;
    this.duel!.forfeit(i);
    this.finish(true);
  }
  /** The live list shows the bot in that place (or the player again). */
  private standNews(i: number, p: Person | null): void {
    this.ctx.waitUntil(this.env.LOBBY.getByName('main').matchStandIn(this.cfg!.id, i, this.cfg!.players[i]!.uid, p).catch(() => undefined));
  }
  /** Who plays on for whom, by seat. */
  private stand = new Map<number, { nick: string; skin: string; gear: string }>();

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
    if (slot.done) this.standNews(idx, null);
    slot.done = false;
    if (slot.standin) { // back after all: the bot that played on for them makes room
      slot.bot = null;
      slot.standin = false;
      this.stand.delete(idx);
      this.crew();
      this.standNews(idx, null);
    }
    server.send(jsonMsg(S2C.Welcome, this.welcome(idx)));
    if (this.result) server.send(jsonMsg(S2C.Info, { kind: 'result', result: this.result, votes: this.votes } satisfies InfoMsg));
    // Tell the others this one is here: after a drop, and also on the first join, so the player who joined
    // first does not keep thinking the opponent is away for the whole match.
    const back = jsonMsg(S2C.Info, { kind: 'opponentBack', p: idx } satisfies InfoMsg);
    this.toPlayers(back, idx);
    this.toWatchers(back);
    if (!this.timer && !this.ended && this.slots.every((s) => s.ws || s.bot)) this.start();
    return new Response(null, { status: 101, webSocket: client });
  }

  private welcome(idx: number): Welcome {
    const cfg = this.cfg!, duel = this.duel!;
    return {
      you: idx, matchId: cfg.id, map: cfg.map, kits: [...duel.kits], world: duel.changes(), tick: duel.tick, region: REGION_NAMES[cfg.region] ?? cfg.region,
      ...(cfg.sides ? { mode: cfg.mode ?? 'duel', sides: duel.sides, ring: duel.ring?.view ?? null } : {}),
      players: cfg.players.map((p, i) => {
        const s = this.slots[i]!, now = this.stand.get(i);
        return { name: now ? '' : p.username, nick: now?.nick ?? p.nick, skin: now?.skin ?? p.skin ?? 's1', gear: now?.gear ?? p.gear ?? '', bot: !!s.bot, connected: !!s.ws || !!s.bot || i === idx, ...(p.t && !now ? { t: p.t } : {}) };
      }),
      ...(cfg.ranked ? { ranked: true } : {}), ...(cfg.rules ? { rules: cfg.rules, code: cfg.code ?? '' } : {}), mods: this.modsNow(), watchers: this.watchers().length, phase: duel.phase, score: [...duel.score],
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
    this.toPlayers(msg);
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
    this.toPlayers(msg);
    this.toWatchers(msg);
    if (done === 'swapped the teams') this.toAllWelcome();
    const names = this.crowd ? `${MODES[this.cfg!.mode!].name} with ${this.cfg!.players.filter((p) => !p.bot).map((p) => p.username).join(', ')}` : this.cfg!.players.map((p) => p.username).join(' vs ');
    this.ctx.waitUntil(this.env.ACCOUNTS.getByName('main').modUsed(uid, `${done} in ${names}`).catch(() => undefined));
  }
  /** The sides changed: everybody gets told anew who is with whom. */
  private toAllWelcome(): void {
    this.slots.forEach((_, i) => this.sendTo(i, jsonMsg(S2C.Welcome, this.welcome(i))));
    this.toWatchers(jsonMsg(S2C.Welcome, this.welcome(-1)));
  }
  /** The owner disconnected or banned this player: the duel is lost for them. */
  async kick(uid: number): Promise<void> {
    const i = this.cfg?.players.findIndex((p) => p.uid === uid) ?? -1;
    if (i >= 0 && this.duel && !this.ended) this.quit(i);
    for (const w of this.ctx.getWebSockets(`u${uid}`)) w.close(4403, 'Disconnected by the owner');
  }

  /** This player is gone for good. */
  private quit(i: number): void {
    if (this.crowd) return this.standIn(i);
    this.duel!.forfeit(i);
    this.finish(true);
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
    for (let i = 0; i < this.slots.length && !this.ended; i++) {
      const d = this.slots[i]!.droppedAt;
      if (d !== null && now - d > NET.reconnectGraceMs) this.quit(i);
    }
  }

  private tickOnce(): void {
    const duel = this.duel!;
    const inputs: DuelInput[] = [];
    for (let i = 0; i < this.slots.length; i++) {
      // One input per player per tick from the jitter buffer: bursts are caught up as extra steps, late inputs are
      // stood in for and undone when they arrive (net/feed.ts).
      const s = this.slots[i]!;
      inputs[i] = s.bot ? s.bot.think(duel) : s.feed.next(duel, !!s.ws, { ...IDLE, yaw: duel.players[i]!.yaw, pitch: duel.players[i]!.pitch });
    }
    duel.step(inputs);
    const events: DuelEvent[] = duel.drain();
    // What a team buys for its base only that team is told.
    const open = events.filter((e) => e.t !== 'bought'), news = open.length ? jsonMsg(S2C.Events, open) : null, own = events.filter((e) => e.t === 'bought');
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!;
      if (!s.ws) continue;
      this.sendTo(i, this.snap(i, s.feed.q.ack, s.feed.provisional));
      if (news) this.sendTo(i, news);
      const mine = own.length ? own.filter((e) => e.only === duel.sides[i]) : own;
      if (mine.length) this.sendTo(i, jsonMsg(S2C.Events, mine));
    }
    if (this.ctx.getWebSockets('w').length) {
      this.toWatchers(this.snap(-1, 0));
      if (news) this.toWatchers(news);
    }
    if (duel.phase === 'matchEnd') this.finish(false);
    else if (events.some((e) => e.t === 'round' || e.t === 'bed' || (e.t === 'flag' && e.what === 'captured'))) this.report();
  }

  /** The state for player `to` (-1: someone watching). The others' shields go out as far up as their holders see them
   *  (Duel.shieldShown). In a match of more than two, a player gets only what can be seen of the others. */
  private snap(to: number, ack: number, provisional = false): ArrayBuffer {
    const d = this.duel!;
    const players = d.players.map((p, i) => (i !== to && p.using === 'shield' ? { ...p, useTicks: d.shieldShown(i) } : p));
    return writeSnap({ tick: d.tick, phase: d.phase, phaseTicks: d.phaseTicks, round: d.round, score: d.score, ack, provisional, players, projectiles: d.projectiles, crystals: d.crystals, ...this.lying(), ...(d.goal ? { goal: d.goal.view(to) } : {}) }, this.crowd && to >= 0 ? to : undefined);
  }

  /** The ring and the pickups, in the modes that have them. */
  private lying(): { ring?: RingView; there?: number } {
    const d = this.duel!;
    return { ...(d.ring ? { ring: d.ring.view } : {}), ...(d.pickups.length ? { there: d.pickups.reduce((m, k, i) => (k.wait === 0 ? m | (1 << i) : m), 0) } : {}) };
  }

  private finish(forfeit: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.stopLoop();
    const duel = this.duel!;
    // A forfeit happens between ticks: send its end event and a last snapshot before the loop is gone.
    const events: DuelEvent[] = duel.drain();
    if (events.length) {
      for (let i = 0; i < this.slots.length; i++) {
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
      winner: duel.winner, score: [...duel.score], forfeit, ...(duel.goal ? { places: duel.places() } : {}),
      stats: duel.stats.map((s) => ({ swings: s.swings, hits: s.hits, damageDealt: s.damageDealt, damageTaken: s.damageTaken, crits: s.crits, sprintHits: s.sprintHits, longestCombo: s.longestCombo, roundsWon: s.roundsWon, blocked: s.blocked, broken: s.broken, smashes: s.smashes, arrows: s.arrows, blasts: s.blasts, ...(this.crowd ? { kills: s.kills, deaths: s.deaths, assists: s.assists } : {}), ...(duel.goal ? { caps: s.caps, returns: s.returns, beds: s.beds, finals: s.finals } : {}) })),
      durationS,
    };
    this.result = result;
    this.votes = this.slots.map((s) => !!s.bot); // bots are always in for another one
    const msg = jsonMsg(S2C.Info, { kind: 'result', result, votes: this.votes } satisfies InfoMsg);
    this.toPlayers(msg);
    this.toWatchers(msg);
    this.ctx.waitUntil(this.afterMatch(result, cfg, durationS, duel.modded));
  }

  private async afterMatch(result: MatchResult, cfg: MatchConfig, durationS: number, modded: boolean): Promise<void> {
    await this.ctx.storage.put('result', result);
    await this.ctx.storage.put('votes', this.votes);
    await this.ctx.storage.setAlarm(Date.now() + NET.matchIdleShutdownMs);
    const accounts = this.env.ACCOUNTS.getByName('main');
    const lobby = this.env.LOBBY.getByName('main');
    try {
      const tiers = await accounts.recordMatch({
        ...(cfg.ranked ? { ranked: true } : {}),
        id: cfg.id, kit: cfg.kit, map: cfg.map, players: cfg.players.map((p, i) => ({ uid: Math.max(0, p.uid), name: p.nick, bot: !!p.bot, ...(this.slots[i]?.standin ? { left: true } : {}) })),
        ...(cfg.sides ? { mode: cfg.mode, sides: this.duel!.sides } : {}),
        winner: result.winner, score: result.score, ...(result.places ? { places: result.places } : {}), forfeit: result.forfeit, durationS, stats: result.stats, ...(cfg.rules ? { rules: cfg.rules } : {}), modded,
      });
      // A rematch shows the tiers as they are now.
      if (this.cfg) this.cfg = { ...this.cfg, players: this.cfg.players.map((p) => (tiers[p.uid] ? { ...p, t: tiers[p.uid]! } : p)) };
      const w = result.winner;
      if (this.crowd && w >= 0 && !modded) {
        const names = (side: number) => cfg.players.filter((_, i) => this.duel!.sides[i] === side).map((p) => p.nick), one = cfg.mode === 'last';
        await lobby.addFeed({
          at: Date.now(), kind: 'duel', mode: cfg.mode!, kit: cfg.kit, score: one || cfg.sides!.includes(2) ? [result.score[w]!, 0] : [result.score[w]!, result.score[1 - w]!],
          winner: { nick: names(w).join(', '), bot: cfg.players.every((p, i) => !!p.bot || this.duel!.sides[i] !== w) },
          loser: { nick: one ? `${cfg.players.length - 1} others` : cfg.sides!.includes(2) ? `${Math.max(...cfg.sides!)} other teams` : names(1 - w).join(', '), bot: false },
        });
      } else if ((w === 0 || w === 1) && !modded) {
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
      if (first === C2S.Ping && data.byteLength >= 9) ws.send(new Writer(16).u8(S2C.Pong).f64(new Reader(data).skip().f64()).u32(this.duel?.tick ?? 0).u8(0).done());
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
        // Everybody's ping, by seat; 0 for bots and people who are away.
        const w = new Writer(48).u8(S2C.Pong).f64(t).u32(this.duel?.tick ?? 0).u8(this.slots.length);
        for (const o of this.slots) w.u16(o.ws ? o.ping : 0);
        ws.send(w.done());
        break;
      }
      case C2S.Leave:
        if (!this.ended && this.duel) this.quit(idx);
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
        const msg = jsonMsg(S2C.Emote, { p: idx, id } satisfies EmoteMsg);
        this.toPlayers(msg, idx);
        this.toWatchers(msg);
        break;
      }
      case C2S.Act: {
        // Another kit for next time, or one thing from the shop; the duel checks place, money and room.
        if (!this.duel || this.ended) return;
        try {
          const a = readJson<Act>(r);
          if (a && typeof a === 'object') this.duel.act(idx, a);
        } catch {
          return;
        }
        break;
      }
      case C2S.React: {
        // GG and quick reactions (section 21), during the duel and after it: fixed words, so nothing else can be sent.
        if (now - s.lastReact < REACTION_GAP_MS) return;
        const id = REACTIONS[r.left ? r.u8() : -1]?.id;
        if (!id) return;
        s.lastReact = now;
        const msg = jsonMsg(S2C.React, { p: idx, id } satisfies EmoteMsg);
        this.toPlayers(msg, idx);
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
    if (i < 0 || i >= (this.cfg?.players.length ?? 0)) return -1;
    if (!this.slots[i]) this.ensureDuel();
    if (this.slots[i]!.ws !== ws) this.slots[i]!.ws = this.slots[i]!.ws ?? ws;
    return this.slots[i]!.ws === ws ? i : -1;
  }

  /**
   * Rematch (section 20): a fresh match, and everyone moves over. A duel needs both. In a match of more than two, the
   * others have REMATCH_MS after the first press; whoever has not joined by then, or left, is replaced by a bot.
   */
  private async vote(idx: number): Promise<void> {
    if (!this.result || !this.cfg) return;
    this.votes[idx] = true;
    await this.ctx.storage.put('votes', this.votes);
    const info = jsonMsg(S2C.Info, { kind: 'rematch', votes: this.votes } satisfies InfoMsg);
    this.toPlayers(info);
    this.toWatchers(info);
    const waiting = this.slots.some((s, i) => !this.votes[i] && (!this.crowd || !!s.ws));
    if (!waiting) return this.again();
    if (this.crowd) this.soon ??= setTimeout(() => void this.again(), REMATCH_MS);
  }
  private soon: ReturnType<typeof setTimeout> | null = null;
  private async again(): Promise<void> {
    if (this.soon) clearTimeout(this.soon);
    if (!this.cfg || this.moved) return;
    this.moved = true;
    const id = crypto.randomUUID(), cfg = this.cfg;
    const inn = cfg.players.filter((p, i) => !p.bot && this.votes[i] && this.here(i));
    const spare = pickBots(cfg.players.length, 1, Date.now(), cfg.players.flatMap((p) => p.bot ?? []));
    const players = this.crowd ? cfg.players.map((p, i) => {
      if (p.bot || inn.includes(p)) return p;
      const b = spare.shift()!;
      return { uid: -1 - i, username: '', nick: b.name, skin: b.skin, gear: b.gear ?? '', bot: b.id };
    }) : cfg.players;
    // A map the owner picked for the next match (mod menu), or the same one again.
    const kits = cfg.kits && this.duel ? players.map((p, i) => (p.bot ? rosterBot(p.bot)?.kit : undefined) ?? this.duel!.kits[i] ?? cfg.kit) : cfg.kits;
    const next: MatchConfig = { ...cfg, id, players, ...(kits ? { kits } : {}), map: (await this.ctx.storage.get<string>('nextMap')) ?? cfg.map };
    const stub = this.env.MATCH.get(this.env.MATCH.idFromName(id), { locationHint: cfg.region as DurableObjectLocationHint });
    await stub.init(next);
    await this.env.LOBBY.getByName('main').matchStarted(next).catch(() => undefined);
    const go = jsonMsg(S2C.Info, { kind: 'rematch', votes: this.votes, next: id } satisfies InfoMsg);
    cfg.players.forEach((p, i) => { if (!this.crowd || inn.includes(p)) this.sendTo(i, go); });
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
    s.feed.reset();
    if (s.bot || s.done) return; // left for good: a bot has their place already, or nobody needs to
    if (this.duel?.goal?.back[i] === -1) return this.standIn(i);
    s.droppedAt = Date.now();
    const gone = jsonMsg(S2C.Info, { kind: 'opponentLeft', p: i, graceS: NET.reconnectGraceMs / 1000 } satisfies InfoMsg);
    this.toPlayers(gone, i);
    this.toWatchers(gone);
    if (!this.timer && this.slots.every((x) => !x.ws)) {
      // Nobody connected and the match never started.
      this.ctx.waitUntil(this.shutdown());
    }
  }

  /** No-show before the start, or the end of the rematch window: close everything and forget the room. */
  override async alarm(): Promise<void> {
    if (!this.cfg) return;
    if (!this.ended && !this.timer && this.crowd && this.slots.some((s) => s.ws)) {
      // Someone's game never connected: the others start, with a bot in that place.
      this.slots.forEach((s, i) => { if (!s.ws && !s.bot) this.standIn(i); });
      this.start();
    } else if (!this.ended && !this.timer) {
      const msg = jsonMsg(S2C.Info, { kind: 'closing' } satisfies InfoMsg);
      this.toPlayers(msg);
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

