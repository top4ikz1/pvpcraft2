/**
 * Measures how the bots play, so "too hard" and "not like a player" can be checked with numbers (owner, 2026-12-07).
 *
 * Reference players (scripts, not bots of the game):
 * - statue: stands still, never swings.
 * - strafer: keeps about 2.6 blocks away and strafes left and right, never swings (like a player dodging).
 * - novice: a new player: sees you a third of a second late, turns slowly, walks in, clicks at any charge.
 * - steady: a mechanical player: perfect aim at your real position, walks in, swings only at full charge, never strafes.
 *
 * What it measures per bot:
 * - reaction: from the moment a walking player comes into reach to the bot's first swing (ms).
 * - accuracy against the statue and the strafer (hits / swings), average charge at the swing, damage per second.
 * - matches (first to 3, Sword, all three arenas): rounds won against other bots and the reference players.
 *
 * Bots are named new:<level>[:style] (the game's bot) or old:<level> (the bot as it was on 2026-12-05,
 * tools/bots/old-bot.ts). Levels: 0 Easy, 1 Normal, 2 Hard, 3 Expert.
 *
 * Run: npx esbuild tools/bots/measure.ts --bundle --platform=node --format=esm --outfile=tools/bots/.measure.mjs
 *      node tools/bots/.measure.mjs [quick] [--old-only | --new-only] [label]     (MATCHES=n for more matches a pair)
 *      LEVEL=1 node tools/bots/.measure.mjs --styles [label]                        (the personalities, three kits)
 * Writes tools/bots/results-<label>.json (or results-styles-<label>.json).
 */
import { writeFileSync } from 'node:fs';
import { Duel } from '../../shared/src/sim/duel.ts';
import { Bot } from '../../shared/src/bot/bot.ts';
import { OldBot } from './old-bot.ts';
import { MAPS, DUEL_MAPS } from '../../shared/src/world/maps.ts';
import { weaponStats, type KitId } from '../../shared/src/config/game.ts';
import { charge } from '../../shared/src/sim/control.ts';
import { eyeHeight } from '../../shared/src/sim/physics.ts';
import { blocking, IDLE, type DuelInput } from '../../shared/src/sim/state.ts';
import { rng } from '../../shared/src/util/rng.ts';

interface Brain { think(d: Duel): DuelInput }

const quick = process.argv.includes('quick');
const label = process.argv.filter((a) => !a.startsWith('-') && a !== 'quick')[2] ?? 'now';

function lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): [number, number] {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez;
  return [(-Math.atan2(dx, dz) * 180) / Math.PI, (-Math.atan2(dy, Math.max(0.05, Math.hypot(dx, dz))) * 180) / Math.PI];
}
function wrapDeg(a: number): number {
  a %= 360;
  if (a >= 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

// ------------------------------------------------------------------ reference players

class Statue implements Brain {
  constructor(readonly me: number) {}
  think(d: Duel): DuelInput {
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    const [yaw, pitch] = lookAt(p.x, p.y + eyeHeight(p), p.z, o.x, o.y + 1.2, o.z);
    return { ...IDLE, yaw, pitch, slot: p.slot, viewTick: d.tick };
  }
}

class Strafer implements Brain {
  private dir = 1;
  private hold = 0;
  private readonly r: () => number;
  constructor(readonly me: number, seed: number) { this.r = rng(seed * 31 + 5); }
  think(d: Duel): DuelInput {
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    const [yaw, pitch] = lookAt(p.x, p.y + eyeHeight(p), p.z, o.x, o.y + 1.2, o.z);
    if (--this.hold <= 0) { this.dir = -this.dir; this.hold = 8 + Math.floor(this.r() * 13); }
    const dist = Math.hypot(o.x - p.x, o.z - p.z);
    return { ...IDLE, yaw, pitch, slot: p.slot, viewTick: d.tick, strafe: this.dir, forward: dist > 3.2 ? 1 : dist < 2.2 ? -1 : 0, sprintKey: dist > 4 };
  }
}

/** Perfect aim at the real position, swings at full charge when the crosshair is on, walks straight in. */
class Steady implements Brain {
  constructor(readonly me: number) {}
  think(d: Duel): DuelInput {
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    const [yaw, pitch] = lookAt(p.x, p.y + eyeHeight(p), p.z, o.x, o.y + 1.2, o.z);
    const inp: DuelInput = { ...IDLE, yaw, pitch, slot: 0, viewTick: d.tick };
    if (d.locked || !p.alive || !o.alive) return inp;
    const dist = Math.hypot(o.x - p.x, o.z - p.z);
    if (dist > 2.6) { inp.forward = 1; inp.sprintKey = true; }
    const w = weaponStats(p.inv[0]?.id ?? null);
    if (p.slot === 0 && charge(p, w.cooldownTicks) >= 1 && d.validHit(this.me, 1 - this.me, yaw, pitch, d.tick, w.reach, 0)) {
      inp.attack = true;
      inp.target = 1 - this.me;
    }
    return inp;
  }
}

/** A new player: sees 7 ticks late, no lead, turns at most 12 degrees a tick, clicks at a random charge when it looks on. */
class Novice implements Brain {
  private seen: { x: number; y: number; z: number }[] = [];
  private yaw = 0;
  private pitch = 0;
  private want = 0.6;
  private readonly r: () => number;
  constructor(readonly me: number, seed: number) { this.r = rng(seed * 17 + 3); }
  think(d: Duel): DuelInput {
    const p = d.players[this.me]!, o = d.players[1 - this.me]!;
    if (!this.seen.length) { this.yaw = p.yaw; this.pitch = p.pitch; }
    this.seen.push({ x: o.x, y: o.y, z: o.z });
    if (this.seen.length > 20) this.seen.shift();
    const v = this.seen[Math.max(0, this.seen.length - 8)]!;
    const [wy, wp] = lookAt(p.x, p.y + eyeHeight(p), p.z, v.x, v.y + 1.2, v.z);
    const dy = wrapDeg(wy - this.yaw);
    this.yaw = wrapDeg(this.yaw + Math.max(-12, Math.min(12, dy * 0.5)) + (this.r() - 0.5) * 3);
    this.pitch += Math.max(-12, Math.min(12, (wp - this.pitch) * 0.5));
    const inp: DuelInput = { ...IDLE, yaw: this.yaw, pitch: this.pitch, slot: 0, viewTick: d.tick };
    if (d.locked || !p.alive || !o.alive) return inp;
    const dist = Math.hypot(v.x - p.x, v.z - p.z);
    if (dist > 2.4) { inp.forward = 1; inp.sprintKey = this.r() < 0.97; }
    if (p.onGround && this.r() < 0.02) inp.jump = true;
    const w = weaponStats(p.inv[0]?.id ?? null);
    if (dist < 3.4 && Math.abs(dy) < 10 && charge(p, w.cooldownTicks) >= this.want) {
      inp.attack = true;
      inp.target = 1 - this.me;
      this.want = 0.35 + this.r() * 0.65;
    }
    return inp;
  }
}

function make(spec: string, me: number, seed: number): Brain {
  const [kind, lv, style] = spec.split(':');
  if (kind === 'new') return new Bot(me, Number(lv), seed, style as never);
  if (kind === 'old') return new OldBot(me, Number(lv), seed);
  if (kind === 'statue') return new Statue(me);
  if (kind === 'strafer') return new Strafer(me, seed);
  if (kind === 'steady') return new Steady(me);
  if (kind === 'novice') return new Novice(me, seed);
  throw new Error(`unknown player ${spec}`);
}

// ------------------------------------------------------------------ set-ups

/** A duel in the fight phase with both players placed on Cloudstep's middle floor, facing each other. */
function arena(seed: number, gap: number, kit: KitId = 'sword'): Duel {
  const d = new Duel(MAPS['cloudstep']!(), kit, seed);
  const idle = (i: number): DuelInput => ({ ...IDLE, yaw: d.players[i]!.yaw, pitch: 0, slot: 0, viewTick: d.tick });
  while (d.phase !== 'fight') d.step([idle(0), idle(1)]);
  const C = 36, y = d.players[0]!.y;
  const place = (i: number, z: number, yaw: number) => Object.assign(d.players[i]!, { x: C, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, protectedTicks: 0 });
  place(0, C - 4 - gap / 2, 0);
  place(1, C - 4 + gap / 2, 180);
  d.drain();
  return d;
}

/** Reaction: the bot (0) stands; a player walks in from 7 blocks. Time from "in reach" to the bot's first swing. */
function reaction(spec: string, trials: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < trials; t++) {
    const d = arena(100 + t, 7.5);
    const bot = make(spec, 0, 100 + t);
    const walker = new Statue(1);
    // Let the bot look for a moment first (it fills what it has seen).
    for (let i = 0; i < 12; i++) d.step([{ ...bot.think(d), forward: 0, strafe: 0, jump: false, attack: false, target: -1 }, walker.think(d)]);
    d.drain();
    let inReach = -1, swing = -1;
    for (let i = 0; i < 200 && swing < 0; i++) {
      const b = bot.think(d);
      const w = walker.think(d);
      // The bot stays where it is (only its aim and clicks count); the player walks straight at it, not sprinting.
      d.step([{ ...b, forward: 0, strafe: 0, jump: false, sprintKey: false }, { ...w, forward: 1 }]);
      const p = d.players[0]!, o = d.players[1]!;
      if (inReach < 0 && Math.hypot(o.x - p.x, o.z - p.z) - 0.3 <= 3.0) inReach = d.tick;
      for (const e of d.drain()) if (e.t === 'swing' && e.p === 0 && inReach >= 0) swing = d.tick;
      if (o.z - p.z < 1.2) d.players[1]!.vz = 0;
    }
    if (inReach >= 0 && swing >= 0) out.push((swing - inReach) * 50);
  }
  return out;
}

/** Accuracy and damage against a target that never swings, over `secs`. */
function accuracy(spec: string, target: 'statue' | 'strafer', trials: number, secs: number): { swings: number; hits: number; charge: number; dps: number } {
  let swings = 0, hits = 0, chargeSum = 0, dmg = 0;
  for (let t = 0; t < trials; t++) {
    const d = arena(300 + t, 3);
    const bot = make(spec, 0, 300 + t);
    const tgt = make(target, 1, 300 + t);
    for (let i = 0; i < secs * 20; i++) {
      const b = bot.think(d);
      if (b.attack) {
        const p = d.players[0]!;
        chargeSum += charge(p, weaponStats(p.inv[b.slot]?.id ?? null).cooldownTicks);
      }
      d.step([b, tgt.think(d)]);
      for (const e of d.drain()) {
        if (e.t === 'swing' && e.p === 0) swings++;
        if (e.t === 'hit' && e.a === 0) { hits++; dmg += e.dmg; }
      }
      // Keep the target alive and in place for the whole run.
      const o = d.players[1]!;
      o.health = 20;
      o.alive = true;
      if (d.phase !== 'fight') break;
    }
  }
  return { swings, hits, charge: swings ? chargeSum / swings : 0, dps: dmg / (trials * secs) };
}

/** First-to-3 matches; returns rounds won by A and B, matches won, and the mean match length. */
function matches(a: string, b: string, n: number, kit: KitId = 'sword'): { roundsA: number; roundsB: number; winsA: number; winsB: number; secs: number } {
  let roundsA = 0, roundsB = 0, winsA = 0, winsB = 0, ticks = 0;
  for (let i = 0; i < n; i++) {
    const map = DUEL_MAPS[i % DUEL_MAPS.length]!;
    // Swap sides every other match so neither spawn is favoured.
    const swap = i % 2 === 1;
    const d = new Duel(MAPS[map]!(), kit, 1000 + i * 13);
    const pa = make(a, swap ? 1 : 0, 1000 + i * 13), pb = make(b, swap ? 0 : 1, 2000 + i * 13);
    let t = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 6) {
      const ia = pa.think(d), ib = pb.think(d);
      d.step(swap ? [ib, ia] : [ia, ib]);
      d.drain();
      t++;
    }
    ticks += t;
    const sa = d.score[swap ? 1 : 0], sb = d.score[swap ? 0 : 1];
    roundsA += sa;
    roundsB += sb;
    if (sa > sb) winsA++;
    else if (sb > sa) winsB++;
  }
  return { roundsA, roundsB, winsA, winsB, secs: ticks / 20 / n };
}

/**
 * How a bot fights, over first-to-3 matches against `b`: rounds won, the distance it keeps when close, how much of
 * the close time its shield is up, swings a minute, hit share, and air time (wind charge jumps, hops).
 */
function profile(a: string, b: string, n: number, kit: KitId): { roundsA: number; roundsB: number; dist: number; shield: number; swingsMin: number; hitPct: number; air: number } {
  let roundsA = 0, roundsB = 0, closeTicks = 0, distSum = 0, shieldTicks = 0, ticks = 0, swings = 0, hits = 0, air = 0;
  for (let i = 0; i < n; i++) {
    const map = DUEL_MAPS[i % DUEL_MAPS.length]!;
    const swap = i % 2 === 1;
    const me = swap ? 1 : 0;
    const d = new Duel(MAPS[map]!(), kit, 3000 + i * 17);
    const pa = make(a, me, 3000 + i * 17), pb = make(b, 1 - me, 4000 + i * 17);
    let t = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 6) {
      const ia = pa.think(d), ib = pb.think(d);
      d.step(swap ? [ib, ia] : [ia, ib]);
      d.drain();
      t++;
      const p = d.players[me]!, o = d.players[1 - me]!;
      if (d.locked || !p.alive || !o.alive) continue;
      ticks++;
      if (!p.onGround) air++;
      const dist = Math.hypot(o.x - p.x, o.z - p.z);
      if (dist < 6) {
        closeTicks++;
        distSum += dist;
        if (blocking(p)) shieldTicks++;
      }
    }
    swings += d.stats[me]!.swings;
    hits += d.stats[me]!.hits;
    roundsA += d.score[me]!;
    roundsB += d.score[1 - me]!;
  }
  return { roundsA, roundsB, dist: distSum / Math.max(1, closeTicks), shield: shieldTicks / Math.max(1, closeTicks), swingsMin: (swings / Math.max(1, ticks)) * 1200, hitPct: hits / Math.max(1, swings), air: air / Math.max(1, ticks) };
}

if (process.argv.includes('--styles')) {
  const lv = Number(process.env.LEVEL ?? 1);
  const n = Number(process.env.MATCHES) || 12;
  console.log(`# Bot styles at level ${lv} (${n} first-to-3 matches each)\n`);
  console.log('| bot | kit | vs plain bot (rounds) | vs novice (rounds) | distance kept | shield up when close | swings / min | hits | in the air |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  const out: Record<string, unknown> = {};
  for (const kit of ['sword', 'axe_shield', 'mace_spear'] as KitId[]) {
    for (const style of ['plain', 'rusher', 'defender', 'trickster', 'coach']) {
      const spec = `new:${lv}:${style}`;
      const vp = profile(spec, `new:${lv}`, n, kit);
      const vn = profile(spec, 'novice', n, kit);
      out[`${spec} ${kit}`] = { vsPlain: vp, vsNovice: vn };
      const pc = (x: number) => `${Math.round(100 * x)}%`;
      console.log(`| ${style} | ${kit} | ${vp.roundsA}-${vp.roundsB} (${pc(vp.roundsA / Math.max(1, vp.roundsA + vp.roundsB))}) | ${vn.roundsA}-${vn.roundsB} (${pc(vn.roundsA / Math.max(1, vn.roundsA + vn.roundsB))}) | ${vp.dist.toFixed(1)} | ${pc(vp.shield)} | ${vp.swingsMin.toFixed(0)} | ${pc(vp.hitPct)} | ${pc(vp.air)} |`);
    }
  }
  writeFileSync(new URL(`./results-styles-${label}.json`, import.meta.url), JSON.stringify(out, null, 1));
  process.exit(0);
}

// ------------------------------------------------------------------ run

const families = process.argv.includes('--old-only') ? ['old'] : process.argv.includes('--new-only') ? ['new'] : ['old', 'new'];
const LEVELS = [0, 1, 2, 3];
const N = Number(process.env.MATCHES) || (quick ? 6 : 12);
const results: Record<string, unknown> = {};
const pct = (x: number, y: number) => (y ? `${Math.round((100 * x) / y)}%` : '-');
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);

console.log(`# Bot measurements (${label}${quick ? ', quick' : ''})\n`);
console.log('| bot | reaction ms (mean, fastest) | hits / swings vs statue | vs strafer | charge at swing | damage/s vs strafer |');
console.log('|---|---|---|---|---|---|');
for (const fam of families) {
  for (const lv of LEVELS) {
    const spec = `${fam}:${lv}`;
    const r = reaction(spec, quick ? 12 : 30);
    const st = accuracy(spec, 'statue', quick ? 2 : 4, 20);
    const sf = accuracy(spec, 'strafer', quick ? 2 : 4, 20);
    results[spec] = { reaction: r, statue: st, strafer: sf };
    console.log(`| ${spec} | ${Math.round(avg(r))}, ${Math.min(...r)} | ${pct(st.hits, st.swings)} (${st.swings}) | ${pct(sf.hits, sf.swings)} (${sf.swings}) | ${st.charge.toFixed(2)} | ${sf.dps.toFixed(2)} |`);
  }
}

console.log('\n| match (first to 3, Sword, 3 arenas) | rounds | matches | mean length |');
console.log('|---|---|---|---|');
const pairs: [string, string][] = [];
for (const fam of families) {
  for (const lv of LEVELS) {
    pairs.push([`${fam}:${lv}`, 'novice'], [`${fam}:${lv}`, 'steady']);
    if (lv < 3) pairs.push([`${fam}:${lv}`, `${fam}:${lv + 1}`]);
  }
}
if (families.length === 2) for (const lv of LEVELS) pairs.push([`new:${lv}`, `old:${lv}`]);
for (const [a, b] of pairs) {
  const m = matches(a, b, N);
  results[`${a} vs ${b}`] = m;
  console.log(`| ${a} vs ${b} | ${m.roundsA}-${m.roundsB} (${pct(m.roundsA, m.roundsA + m.roundsB)}) | ${m.winsA}-${m.winsB} | ${m.secs.toFixed(0)} s |`);
}
writeFileSync(new URL(`./results-${label}.json`, import.meta.url), JSON.stringify(results, null, 1));
