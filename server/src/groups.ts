/**
 * Finding a match for more than two (spec sections 14, 16, 19, 20): Team Fight, Last One Standing, Capture the Flag and
 * BedWars. In Capture the Flag the kit is everybody's own choice instead of a vote; BedWars has none. A player ticks
 * several ways to play and the first that fills starts; a party is one block and stays on one side. When enough people
 * wait, or somebody presses "Fill with bots", the players of a match are set, teams are made as even as they can be, and
 * everybody votes for one of three arenas and one of three kits for 10 s. It works on the Lobby object and keeps a vote
 * in its storage, so nothing is lost when the object sleeps.
 */
import type { Lobby, LobbyUser, Side } from './lobby.ts';
import { regionFor } from './lobby.ts';
import type { MatchConfig } from './match.ts';
import { QUEUE, type KitId } from '../../shared/src/config/game.ts';
import { LAST_FILL, MODES, MODE_ORDER, balance, isMode, isTeam, kitsFor, shapeOf, sidesOf, type ModeId } from '../../shared/src/config/modes.ts';
import { groupMaps, mostVotes } from '../../shared/src/world/maps.ts';
import { pickBots, rosterBot } from '../../shared/src/bot/roster.ts';
import { rng } from '../../shared/src/util/rng.ts';
import type { DuelRules } from '../../shared/src/social/social.ts';
import type { UserStats } from '../../shared/src/cosmetics/unlocks.ts';
import { bestTier, tierIn } from '../../shared/src/progress/ranks.ts';

type Player = MatchConfig['players'][number];
/** One block in the queue: a player, or a party that stays together. */
interface Unit { uids: number[]; since: number; power: number }
export interface GroupVote {
  id: string;
  mode: ModeId;
  /** In seat order, one side after the other; bots have a uid below 0. */
  players: Player[];
  sides: number[];
  maps: string[];
  kits: KitId[];
  votes: Record<string, { map: string | null; kit: KitId | null }>;
  deadline: number;
  region: string;
  waits: number[];
  custom?: { code: string; rules: DuelRules };
}

/**
 * How strong a player is on the scale of the bot levels (0 Easy to 3 Expert), to make teams even (section 14: "balance teams
 * by rating"): their Team Fight tier, else the best one in a kit, else their record.
 */
export function powerOf(s: Pick<UserStats, 'played' | 'wins'> | undefined, t?: string): number {
  const tier = tierIn(t, 'team') >= 0 ? tierIn(t, 'team') : bestTier(t);
  if (tier >= 0) return 0.4 + (tier / 9) * 2.6;
  const played = s?.played ?? 0, wins = s?.wins ?? 0;
  return 1 + 2 * ((wins + 2) / (played + 4) - 0.5) + Math.min(1, played / 60) * 0.5;
}

export class Groups {
  private votes = new Map<string, GroupVote>();
  constructor(private lobby: Lobby, private store: DurableObjectStorage) {}

  /** Everybody waiting for this mode, the longest first, as blocks. */
  private units(mode: ModeId): Unit[] {
    const by = new Map<string, Unit>();
    for (const { a } of this.lobby.sockets()) {
      if (a.state !== 'queue' || !a.modes?.includes(mode)) continue;
      const u = by.get(a.grp || String(a.uid));
      if (!u) by.set(a.grp || String(a.uid), { uids: [a.uid], since: a.since, power: a.power ?? 1 });
      else if (!u.uids.includes(a.uid)) {
        u.uids.push(a.uid);
        u.since = Math.min(u.since, a.since);
        u.power += a.power ?? 1;
      }
    }
    return [...by.values()].sort((x, y) => x.since - y.since);
  }
  private blocked(a: Unit, b: Unit): boolean {
    return a.uids.some((x) => b.uids.some((y) => this.lobby.apart(x, y)));
  }
  /** The blocks that can play together now, `first` always among them. */
  private table(mode: ModeId, first?: number): Unit[] {
    const m = MODES[mode], all = this.units(mode), out: Unit[] = [], start = all.find((u) => first !== undefined && u.uids.includes(first));
    for (const u of start ? [start, ...all.filter((x) => x !== start)] : all) {
      if (out.reduce((n, x) => n + x.uids.length, u.uids.length) > m.max || out.some((x) => this.blocked(x, u))) continue;
      out.push(u);
    }
    return out;
  }

  /** Start every mode that is full (section 19: "the first to fill wins"). */
  async tryStart(): Promise<void> {
    for (const mode of MODE_ORDER) {
      if (mode === 'duel') continue;
      const units = this.table(mode), n = units.reduce((k, u) => k + u.uids.length, 0);
      if (n >= MODES[mode].min) await this.begin(mode, units, 1);
    }
  }

  /** "Fill with bots" (section 19): everybody waiting for this mode starts now. Alone, the match runs in the browser. */
  async fill(a: LobbyUser, mode: ModeId, level: number): Promise<void> {
    if (a.state !== 'queue' || mode === 'duel' || !a.modes?.includes(mode)) return;
    const units = this.table(mode, a.uid);
    if (units.reduce((k, u) => k + u.uids.length, 0) < 2) {
      this.lobby.unqueue(a.uid, 'solo');
      this.lobby.toUser(a.uid, { t: 'solo', mode });
      return;
    }
    await this.begin(mode, units, level);
  }

  private player(a: LobbyUser): Player {
    return { uid: a.uid, username: a.username, nick: a.nick, skin: a.skin, gear: a.gear, emotes: a.emotes, ...(a.t ? { t: a.t } : {}) };
  }
  /** `n` bots for these seats, none twice. */
  bots(n: number, level: number, taken: string[] = []): (Player & { power: number })[] {
    return pickBots(n, level, Math.floor(Math.random() * 1e6), taken).map((b, i) => ({ uid: -1 - i - taken.length, username: '', nick: b.name, skin: b.skin, gear: b.gear ?? '', bot: b.id, power: b.level }));
  }

  private async begin(mode: ModeId, units: Unit[], level: number): Promise<void> {
    const m = MODES[mode], uids = units.flatMap((u) => u.uids);
    const sides = uids.map((u) => this.lobby.seat(u)).filter((s): s is Side => !!s);
    const shape = shapeOf(mode, sides.length), size = m.goal ? shape.teams * shape.per : isTeam(mode) ? m.max : Math.max(m.min, LAST_FILL, sides.length);
    const bots = this.bots(size - sides.length, level);
    const blocks = [
      ...units.map((u) => ({ list: u.uids.flatMap((x) => sides.filter((s) => s.a.uid === x).map((s) => this.player(s.a))), power: u.power, people: u.uids.length })),
      ...bots.map(({ power, ...b }) => ({ list: [b as Player], power })),
    ];
    const players = isTeam(mode) ? balance(blocks, shape.per, shape.teams) : blocks.flatMap((b) => b.list);
    if (m.goal) return this.vote(mode, sides, players, groupMaps(mode, [], Math.random), m.goal === 'flag' ? [...kitsFor(mode)] : ['bed']);
    // The kits offered: those the players ticked, the most wanted first, then others.
    const want = new Map<KitId, number>();
    for (const s of sides) for (const k of s.a.kits ?? []) want.set(k, (want.get(k) ?? 0) + 1);
    const r = rng(Math.floor(Math.random() * 1e9)), score = (k: KitId) => (want.get(k) ?? 0) * 10 + r();
    const kits = kitsFor(mode).map((k) => ({ k, v: score(k) })).sort((x, y) => y.v - x.v).slice(0, 3).map((x) => x.k);
    await this.vote(mode, sides, players, groupMaps(mode, sides.map((s) => s.a.last ?? ''), r), kits);
  }

  /** Open the vote for these players. */
  async vote(mode: ModeId, sides: Side[], players: Player[], maps: string[], kits: KitId[], custom?: GroupVote['custom'], teams?: number): Promise<void> {
    const now = Date.now(), id = crypto.randomUUID(), first = sides[0]!.a;
    const v: GroupVote = {
      id, mode, players, sides: sidesOf(mode, players.length, teams), maps, kits, votes: {},
      deadline: now + QUEUE.voteMs, region: regionFor(first.cont, first.lon), waits: custom ? [] : sides.map((s) => now - s.a.since), ...(custom ? { custom } : {}),
    };
    this.votes.set(id, v);
    await this.store.put(`group:${id}`, v);
    await this.lobby.wake(v.deadline);
    const shown = players.map((p) => ({ username: p.username, nick: p.nick, skin: p.skin, gear: p.gear, bot: !!p.bot, ...(p.t ? { t: p.t } : {}) }));
    for (const s of sides) {
      Object.assign(s.a, { state: 'vote', pend: id, kit: this.own(v, s.a), since: now, switchable: false, mode });
      this.lobby.keep(s);
      s.ws.send(JSON.stringify({ t: 'gvote', id, mode, maps, kits, ms: QUEUE.voteMs, players: shown, sides: v.sides, ...(MODES[mode].goal ? { kit: this.own(v, s.a) } : {}), you: players.findIndex((p) => p.uid === s.a.uid), ...(this.counts(v, players) ? { ranked: true } : {}), ...(custom ? { rules: custom.rules, code: custom.code } : {}) }));
    }
  }

  /** A Team Fight from the queue is ranked when every place is a person (section 36, conflict C13). */
  private counts(v: Pick<GroupVote, 'mode' | 'custom'>, players: Player[]): boolean {
    return (v.mode === 'team2' || v.mode === 'team3') && !v.custom && players.every((p) => p.uid > 0);
  }
  /** The kit this player has when they say nothing: in Capture the Flag the first one they ticked. */
  private own(v: GroupVote, a: LobbyUser): KitId {
    return MODES[v.mode].goal === 'flag' && v.kits.length > 1 ? a.kits?.find((k) => v.kits.includes(k)) ?? 'sword' : v.kits[0]!;
  }
  private async load(id: string): Promise<GroupVote | null> {
    const v = this.votes.get(id) ?? (await this.store.get<GroupVote>(`group:${id}`)) ?? null;
    if (v) this.votes.set(id, v);
    return v;
  }
  /** The players of a vote who are still here. */
  private here(v: GroupVote): Side[] {
    return v.players.flatMap((p) => (p.uid > 0 ? this.lobby.sockets().filter((s) => s.a.uid === p.uid && s.a.pend === v.id).slice(0, 1) : []));
  }

  /** One player's choice of arena and kit; null means any. Everybody sees it, and it can be changed until all have voted. */
  async cast(a: LobbyUser, id: string, map: unknown, kit: unknown): Promise<void> {
    const v = await this.load(id);
    const i = v?.players.findIndex((p) => p.uid === a.uid) ?? -1;
    if (!v || i < 0) return;
    v.votes[a.uid] = { map: v.maps.includes(map as string) ? (map as string) : null, kit: v.kits.includes(kit as KitId) ? (kit as KitId) : null };
    await this.store.put(`group:${id}`, v);
    const here = this.here(v);
    for (const s of here) s.ws.send(JSON.stringify({ t: 'gvoted', id, i, ...v.votes[a.uid] }));
    const full = (x: { map: string | null; kit: KitId | null } | undefined) => !!x && (!!x.map || v.maps.length < 2) && (!!x.kit || v.kits.length < 2 || !!MODES[v.mode].goal);
    if (here.every((s) => full(v.votes[s.a.uid]))) await this.settle(v);
  }

  /** Votes whose time is up; returns when the next one is due. */
  async due(now: number): Promise<number> {
    let next = Infinity;
    for (const x of (await this.store.list<GroupVote>({ prefix: 'group:' })).values()) {
      const v = this.votes.get(x.id) ?? x;
      this.votes.set(v.id, v);
      if (v.deadline <= now + 50) await this.settle(v);
      else next = Math.min(next, v.deadline);
    }
    return next;
  }

  private async settle(v: GroupVote): Promise<void> {
    if (!this.votes.delete(v.id)) return;
    await this.store.delete(`group:${v.id}`);
    const here = this.here(v);
    if (!here.length) return;
    const cast = here.map((s) => v.votes[s.a.uid]);
    const map = mostVotes(cast.map((c) => c?.map ?? null), v.maps, Math.random), kit = mostVotes(cast.map((c) => c?.kit ?? null), v.kits, Math.random);
    // Someone who left during the vote: a bot takes the place, so nobody else has to look again.
    const spare = this.bots(v.players.length, 1, v.players.flatMap((p) => p.bot ?? []));
    const players = v.players.map((p) => {
      if (p.uid < 0 || here.some((s) => s.a.uid === p.uid)) return p;
      const { power: _, ...b } = spare.shift()!;
      return b as Player;
    });
    // Capture the Flag: everybody their own kit, a bot its favourite.
    const own = MODES[v.mode].goal !== 'flag' ? null : v.kits.length < 2 ? players.map(() => v.kits[0]!) : players.map((p) => { const s = here.find((x) => x.a.uid === p.uid); return s ? v.votes[p.uid]?.kit ?? this.own(v, s.a) : rosterBot(p.bot ?? '')?.kit ?? 'sword'; });
    this.lobby.waited(v.waits);
    if (await this.lobby.launch(here, { kit: kit.pick as KitId, map: map.pick, region: v.region, players, mode: v.mode, sides: v.sides, how: map.how, kitHow: kit.how, custom: v.custom, ranked: this.counts(v, players), ...(own ? { kits: own } : {}) })) return;
    for (const s of here) {
      Object.assign(s.a, { state: 'menu', pend: '' });
      this.lobby.keep(s);
      s.ws.send(JSON.stringify({ t: 'voteover', reason: 'Could not start the match. Try again.' }));
    }
  }
}

/** The ways to play a player may tick, checked: never none. */
export function cleanModes(v: unknown): ModeId[] {
  const list = Array.isArray(v) ? MODE_ORDER.filter((m) => v.includes(m) && isMode(m)) : [];
  return list.length ? list : ['duel'];
}
