/**
 * The owner's tools inside a duel (spec section 42 and the list in docs/SPEC_ADDITIONS.md): what is switched on, and the
 * commands that change it. The same code runs on the server, which only takes commands from the owner's own connection,
 * and in the browser for training and bot duels. A duel in which any of them was used counts for nobody's record.
 */
import { BODY, ITEMS, isKit, type ItemId, type KitId } from '../config/game.ts';
import type { DuelRules } from '../social/rules.ts';
import { kitsFor } from '../config/modes.ts';
import { Block } from '../world/world.ts';
import { DUEL_MAPS, mapsFor } from '../world/maps.ts';
import { boxAt, noCollision } from './physics.ts';
import { kitStacks } from './state.ts';
import { Beds } from './beds.ts';
import type { Duel } from './duel.ts';

/** What bends a player's own movement and items: a custom duel's rules and the owner's tools together. */
export interface Tweak { speed: number; jump: number; gravity: number; fly: boolean; noclip: boolean; endless: boolean; quick: boolean; paused: boolean;
  /** Matches with a goal: no wind charges (carrying a flag), no jump pads (the owner's switch), the bridging button, and
   *  what can be broken here, in ticks (0: nothing). */
  noWind?: boolean; noPads?: boolean; bridge?: boolean; digs?: (x: number, y: number, z: number) => number;
  /** Rules of a match of their own: how long a charge takes, and what can be built and broken. */
  wait?: number; build?: DuelRules['build'] }
export const NO_TWEAK: Tweak = { speed: 1, jump: 1, gravity: 1, fly: false, noclip: false, endless: false, quick: false, paused: false };

export interface PlayerMods { speed: number; jump: number; fly: boolean; noclip: boolean; god: boolean; endless: boolean; quick: boolean }
/** `lab`: every hit carries how its damage came about (HitParts). */
export interface Mods { damage: number; knockback: number; gravity: number; paused: boolean; lab: boolean; /** Jump pads and wind spots work. */ pads: boolean; who: PlayerMods[] }

export const RANGES = { damage: [0, 10], knockback: [0, 10], gravity: [0, 4], speed: [0.1, 8], jump: [0.1, 6] } as const;
const NUMBERS = ['speed', 'jump'] as const, SWITCHES = ['fly', 'noclip', 'god', 'endless', 'quick'] as const;

export function newMods(n = 2): Mods {
  const one = (): PlayerMods => ({ speed: 1, jump: 1, fly: false, noclip: false, god: false, endless: false, quick: false });
  return { damage: 1, knockback: 1, gravity: 1, paused: false, lab: false, pads: true, who: Array.from({ length: n }, one) };
}
/** Is anything switched on right now? */
export function modsOn(m: Mods): boolean {
  return JSON.stringify(m) !== JSON.stringify(newMods(m.who.length));
}

/** A player's number, or everybody. */
export type ModWho = number | 'all';
type Who = ModWho;
export type ModCmd =
  | { do: 'set'; key: 'damage' | 'knockback' | 'gravity'; v: number }
  | { do: 'set'; key: 'paused' | 'lab' | 'pads'; v: boolean }
  | { do: 'set'; key: (typeof NUMBERS)[number]; who: Who; v: number }
  | { do: 'set'; key: (typeof SWITCHES)[number]; who: Who; v: boolean }
  | { do: 'off' }
  | { do: 'heal' | 'refill' | 'kill'; who: Who }
  | { do: 'kit'; who: Who; kit: KitId }
  | { do: 'item'; who: Who; item: ItemId; n?: number }
  | { do: 'tp'; who: Who; x: number; y: number; z: number }
  /** The side that gets it, or -1. */
  | { do: 'round'; winner: number }
  | { do: 'restart' }
  | { do: 'score'; score: number[] }
  | { do: 'block'; x: number; y: number; z: number; b: number }
  | { do: 'fill'; a: [number, number, number]; z: [number, number, number]; b: number }
  | { do: 'map' | 'clear' | 'swap' }
  /** The ring: start closing now, go straight to its end, or wait `n` seconds longer; the two teams trade places. */
  | { do: 'shrink' | 'sudden' | 'teams' | 'pickups' }
  | { do: 'time'; n: number }
  /** Flags and beds as at the start; money for BedWars. */
  | { do: 'goals' }
  | { do: 'money'; who: Who; n: number }
  /** The map the next duel between these two opens on. */
  | { do: 'next'; map: string }
  /** Something only the owner's own screen shows (hitboxes, free camera...): it marks the duel all the same. */
  | { do: 'view'; tool: string };

const BLOCKS_MAX = Math.max(...(Object.values(Block) as unknown[]).filter((v): v is number => typeof v === 'number'));
/** At most this many cells in one fill: a bigger one would be a message too large to send. */
export const FILL_MAX = 4096;

/**
 * Carry out one command. Returns what was done, in plain words for the action log, or null when the command makes no
 * sense (it then changes nothing).
 */
export function runMod(d: Duel, raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as ModCmd & Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
  const who = (c as { who?: unknown }).who, n = d.players.length;
  const ids = who === 'all' ? Array.from({ length: n }, (_, i) => i) : Number.isInteger(who) && (who as number) >= 0 && (who as number) < n ? [who as number] : [];
  const names = ids.length > 1 ? (n === 2 ? 'both players' : 'all players') : ids.length ? `player ${ids[0]! + 1}` : '';
  const m = d.mods;
  switch (c.do) {
    case 'set': {
      const k = c.key;
      if (k === 'damage' || k === 'knockback' || k === 'gravity') {
        const v = num(c.v, RANGES[k][0], RANGES[k][1]);
        if (v === null) return null;
        m[k] = v;
        return `${k} x${v}`;
      }
      if (k === 'paused') {
        m.paused = c.v === true;
        return m.paused ? 'paused the duel' : 'resumed the duel';
      }
      if (k === 'pads') {
        m.pads = c.v === true;
        return `jump pads and wind spots ${m.pads ? 'on' : 'off'}`;
      }
      if (k === 'lab') {
        m.lab = c.v === true;
        return `hit breakdown ${m.lab ? 'on' : 'off'}`;
      }
      if (!ids.length) return null;
      if ((NUMBERS as readonly string[]).includes(k)) {
        const key = k as (typeof NUMBERS)[number], v = num(c.v, RANGES[key][0], RANGES[key][1]);
        if (v === null) return null;
        for (const i of ids) m.who[i]![key] = v;
        return `${key} x${v} for ${names}`;
      }
      if ((SWITCHES as readonly string[]).includes(k)) {
        const key = k as (typeof SWITCHES)[number], v = c.v === true;
        for (const i of ids) {
          m.who[i]![key] = v;
          if (key === 'noclip' && !v) unstick(d, i);
        }
        return `${key} ${v ? 'on' : 'off'} for ${names}`;
      }
      return null;
    }
    case 'off':
      d.mods = newMods(n);
      m.who.forEach((w, i) => { if (w.noclip) unstick(d, i); });
      return 'all tools off';
    case 'heal':
      for (const i of ids) {
        const p = d.players[i]!;
        if (p.alive) p.health = d.fullOf(i);
      }
      return ids.length ? `healed ${names}` : null;
    case 'refill':
      for (const i of ids) {
        const p = d.players[i]!;
        Object.assign(p, kitStacks(p.kit), { shieldCd: 0, windCd: 0, potionCd: 0, crystalCd: 0, pearlCd: 0, stagger: 0, missTime: 0, attackTicker: 100 });
      }
      return ids.length ? `refilled ${names}` : null;
    case 'kill':
      for (const i of ids) d.strike(i);
      return ids.length ? `ended the life of ${names}` : null;
    case 'kit':
      if (!isKit(c.kit) || !kitsFor(d.mode).includes(c.kit) || !ids.length) return null;
      for (const i of ids) d.dress(i, c.kit);
      return `kit ${c.kit} for ${names}`;
    case 'item': {
      const it = c.item;
      if (!ids.length || !(it in ITEMS)) return null;
      const n = Math.round(num(c.n ?? ITEMS[it].stack, 1, 64) ?? 1);
      for (const i of ids) {
        const p = d.players[i]!, free = p.inv.findIndex((s) => s.id === it || !s.id || s.n <= 0);
        p.inv[free >= 0 ? free : p.slot] = { id: it, n };
      }
      return `gave ${it} to ${names}`;
    }
    case 'tp': {
      const w = d.world, x = num(c.x, -8, w.sx + 8), y = num(c.y, 0, w.sy + 40), z = num(c.z, -8, w.sz + 8);
      if (x === null || y === null || z === null || !ids.length) return null;
      for (const i of ids) {
        Object.assign(d.players[i]!, { x, y, z, vx: 0, vy: 0, vz: 0, fallDistance: 0, onGround: false });
        if (!m.who[i]!.noclip) unstick(d, i);
      }
      return `moved ${names} to ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
    }
    case 'round':
      if (d.phase !== 'fight' || !Number.isInteger(c.winner) || c.winner < -1 || c.winner >= d.score.length) return null;
      if (d.goal) d.decide(c.winner);
      else d.sides.forEach((s, i) => { if (c.winner !== s) d.strike(i); });
      return c.winner < 0 ? 'ended the round as a draw' : `gave the round to ${d.score.length < n ? 'team' : 'player'} ${c.winner + 1}`;
    case 'restart':
      if (d.phase === 'matchEnd') return null;
      d.restartRound();
      return 'restarted the round';
    case 'score': {
      const top = d.rules.firstTo - 1, list = d.score.map((_, i) => num(c.score?.[i], 0, top));
      if (list.includes(null) || d.phase === 'matchEnd') return null;
      d.score = list.map((v) => Math.round(v!)) as typeof d.score;
      d.events.push({ t: 'phase', phase: d.phase, round: d.round, score: [...d.score] });
      return `set the score to ${d.score.join('-')}`;
    }
    case 'block':
      return edit(d, [c.x, c.y, c.z], [c.x, c.y, c.z], c.b) ? `block ${c.b} at ${c.x}, ${c.y}, ${c.z}` : null;
    case 'fill': {
      const n = Array.isArray(c.a) && Array.isArray(c.z) ? edit(d, c.a, c.z, c.b) : 0;
      return n ? `filled ${n} cells with block ${c.b}` : null;
    }
    case 'map':
      d.resetMap();
      return 'put the map back';
    case 'swap': {
      // Everybody stands where the next one stood: with two players they trade places.
      const at = d.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      d.players.forEach((p, i) => Object.assign(p, at[(i + 1) % n], { vx: 0, vy: 0, vz: 0, fallDistance: 0, onGround: false }));
      return n === 2 ? 'swapped both players' : 'moved everybody one place on';
    }
    case 'goals':
      return d.goal?.again() ?? null;
    case 'money': {
      const n = num(c.n, 1, 99);
      if (n === null || !ids.length || !(d.goal instanceof Beds)) return null;
      for (const i of ids) d.goal.gift(i, Math.round(n));
      return `${Math.round(n)} iron, gold and gems for ${names}`;
    }
    case 'shrink': case 'sudden': case 'time': {
      if (d.goal) return c.do === 'shrink' ? null : d.clock(c.do === 'sudden' ? 0 : num(c.n, 1, 600) ?? 0);
      if (!d.ring) return null;
      const secs = num(c.do === 'time' ? c.n : 0, 1, 600);
      if (c.do === 'time') {
        if (secs === null) return null;
        d.ring.more(Math.round(secs * 20));
        return `gave the arena ${Math.round(secs)} s more`;
      }
      if (c.do === 'shrink') d.ring.hurry();
      else d.ring.end();
      return c.do === 'shrink' ? 'let the arena shrink now' : 'sudden death';
    }
    case 'pickups':
      if (!d.pickups.length) return null;
      for (const k of d.pickups) if (k.wait > 0) k.wait = 0;
      return 'put every pickup back';
    case 'teams':
      if (d.score.length !== 2 || n < 4) return null;
      d.sides.forEach((s, i) => { d.sides[i] = 1 - s; });
      d.score.reverse();
      return 'swapped the teams';
    case 'next':
      // Flags, beds and Sumo have arenas of their own; anything else can be on every other one.
      if (typeof c.map !== 'string' || ![...(d.goal || d.kitOf(0).push ? [] : DUEL_MAPS), ...mapsFor(d.mode, d.kits[0])].includes(c.map)) return null;
      d.nextMap = c.map;
      return `next map: ${c.map}`;
    case 'clear':
      d.projectiles = [];
      d.crystals = [];
      return 'cleared arrows, charges and crystals';
    case 'view':
      return typeof c.tool === 'string' && c.tool ? `used ${c.tool.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 30)}` : null;
    default:
      return null;
  }
}

/** Lift a player out of the blocks they are in (after noclip or a teleport). */
function unstick(d: Duel, i: number): void {
  const p = d.players[i]!;
  for (let k = 0; k < d.world.sy + 4 && !noCollision(d.world, boxAt(p.x, p.y, p.z, BODY.height)); k++) p.y = Math.floor(p.y) + 1;
}

/** Set every cell of a box; returns how many changed. Set blocks count as placed ones, so players can break them. */
function edit(d: Duel, a: readonly number[], b: readonly number[], id: number): number {
  const w = d.world;
  if (![...a, ...b, id].every((v) => Number.isInteger(v)) || id < 0 || id > BLOCKS_MAX) return 0;
  const lo = a.map((v, k) => Math.max(0, Math.min(v, b[k]!))), hi = a.map((v, k) => Math.min([w.sx, w.sy, w.sz][k]! - 1, Math.max(v, b[k]!)));
  if ((hi[0]! - lo[0]! + 1) * (hi[1]! - lo[1]! + 1) * (hi[2]! - lo[2]! + 1) > FILL_MAX) return 0;
  const list: number[] = [];
  for (let y = lo[1]!; y <= hi[1]!; y++)
    for (let z = lo[2]!; z <= hi[2]!; z++)
      for (let x = lo[0]!; x <= hi[0]!; x++) {
        const i = w.idx(x, y, z);
        if (w.data[i] === id) continue;
        w.data[i] = id;
        w.water[i] = id === Block.Water ? 8 : 0;
        w.placed[i] = id === Block.Air ? 0 : 1;
        list.push(i);
      }
  if (list.length) d.events.push({ t: 'blocks', list: list.map((i) => [...w.coords(i), w.data[i]!, w.water[i]!]) });
  return list.length;
}
