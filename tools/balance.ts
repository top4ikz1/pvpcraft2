/**
 * Headless balance simulator (spec section 6: "simulate bot-vs-bot duels and report win rate and time to kill per
 * kit matchup; aim for 15 to 30 s for an even duel; no kit above about 55% in mirrored-skill tests of mixed-kit
 * modes"). Bots of the same level play first-to-3 duels on every duel arena, in every kit against every kit, each
 * pairing from both spawns. Nothing here changes a number: it only measures and writes the report.
 *
 * Run: node --experimental-transform-types tools/balance.ts [duels per pairing per map, default 6]
 * Writes docs/stage3/balance.json and prints a summary; docs/stage3/BALANCE.md is written from it.
 *
 * "What if" runs (WHATIF=armor2, pot5s or pot4) change a value inside this process only, never the game's files, so
 * the report can show what a change would do before anyone decides: armor2 doubles every armor's damage reduction,
 * pot5s makes potions 5 s apart, pot4 makes a potion heal 4 HP. They write docs/stage3/balance-<name>.json.
 */
import { writeFileSync } from 'node:fs';
import { Duel } from '../shared/src/sim/duel.ts';
import { Bot } from '../shared/src/bot/bot.ts';
import { MAPS, DUEL_MAPS } from '../shared/src/world/maps.ts';
import { ARMOR, KIT_ORDER, POTION, type KitId } from '../shared/src/config/game.ts';

const N = Math.max(2, Number(process.argv[2] ?? 6));
const WHATIF = process.env.WHATIF ?? '';
const potion = POTION as { -readonly [K in keyof typeof POTION]: number };
if (WHATIF === 'armor2') for (const a of Object.values(ARMOR)) a.reduction *= 2;
else if (WHATIF === 'pot5s') potion.cooldownTicks = 100;
else if (WHATIF === 'pot4') potion.heal = 4;
else if (WHATIF) throw new Error(`unknown WHATIF ${WHATIF}`);
const LEVELS = [1, 2, 3];
const MAX_TICKS = 20 * 60 * 12; // a duel that runs 12 minutes is stopped and counted as unfinished

interface Cell { duels: number; winsA: number; unfinished: number; roundTicks: number[]; matchTicks: number[]; byLevel: Record<number, number[]>; causes: Record<string, number>; uses: Record<string, number> }
const cells = new Map<string, Cell>();
const cell = (a: KitId, b: KitId, map: string): Cell => {
  const k = `${a}|${b}|${map}`;
  let c = cells.get(k);
  if (!c) cells.set(k, (c = { duels: 0, winsA: 0, unfinished: 0, roundTicks: [], matchTicks: [], byLevel: {}, causes: {}, uses: {} }));
  return c;
};

function duel(a: KitId, b: KitId, mapId: string, seed: number, level: number, swap: boolean): void {
  const c = cell(a, b, mapId);
  const kits: [KitId, KitId] = swap ? [b, a] : [a, b];
  const d = new Duel(MAPS[mapId]!(), kits, seed);
  const bots = [new Bot(0, level, seed), new Bot(1, level, seed + 1000)];
  const aSide = swap ? 1 : 0;
  let t = 0, fightStart = -1, fought = 0;
  while (d.phase !== 'matchEnd' && t < MAX_TICKS) {
    d.step([bots[0]!.think(d), bots[1]!.think(d)]);
    for (const e of d.drain()) {
      if (e.t === 'phase' && e.phase === 'fight') fightStart = t;
      if (e.t === 'round' && fightStart >= 0) {
        c.roundTicks.push(t - fightStart);
        fought += t - fightStart;
        (c.byLevel[level] ??= []).push(t - fightStart);
        fightStart = -1;
      }
      if (e.t === 'death') c.causes[e.cause] = (c.causes[e.cause] ?? 0) + 1;
      if (e.t === 'use') c.uses[e.what] = (c.uses[e.what] ?? 0) + 1;
      if (e.t === 'hit' && e.smash) c.uses['smash'] = (c.uses['smash'] ?? 0) + 1;
      if (e.t === 'block') c.uses[e.disabled ? 'shield broken' : 'blocked'] = (c.uses[e.disabled ? 'shield broken' : 'blocked'] ?? 0) + 1;
    }
    t++;
  }
  c.duels++;
  if (d.phase === 'matchEnd') c.matchTicks.push(fought);
  if (d.phase !== 'matchEnd') {
    c.unfinished++;
    return;
  }
  const winner = d.score[0]! > d.score[1]! ? 0 : 1;
  if (winner === aSide) c.winsA++;
}

const started = Date.now();
const pairs: [KitId, KitId][] = [];
for (let i = 0; i < KIT_ORDER.length; i++) for (let j = i; j < KIT_ORDER.length; j++) pairs.push([KIT_ORDER[i]!, KIT_ORDER[j]!]);
let seed = 1;
for (const [a, b] of pairs) {
  for (const map of DUEL_MAPS) {
    for (let n = 0; n < N; n++) duel(a, b, map, seed++, LEVELS[n % LEVELS.length]!, n % 2 === 1);
  }
  process.stdout.write(`${a} vs ${b} done (${Math.round((Date.now() - started) / 1000)} s)\n`);
}

// ------------------------------------------------------------------ summary
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)]!;
};
const mirror = KIT_ORDER.map((k) => {
  const all = DUEL_MAPS.map((m) => cell(k, k, m));
  const ticks = all.flatMap((c) => c.roundTicks);
  return {
    kit: k,
    medianRoundS: +(median(ticks) / 20).toFixed(1),
    medianMatchFightS: +(median(all.flatMap((c) => c.matchTicks)) / 20).toFixed(1),
    meanRoundS: +(ticks.reduce((x, y) => x + y, 0) / Math.max(1, ticks.length) / 20).toFixed(1),
    perMap: Object.fromEntries(DUEL_MAPS.map((m) => [m, +(median(cell(k, k, m).roundTicks) / 20).toFixed(1)])),
    perLevel: Object.fromEntries(LEVELS.map((l) => [l, +(median(all.flatMap((c) => c.byLevel[l] ?? [])) / 20).toFixed(1)])),
    unfinished: all.reduce((x, c) => x + c.unfinished, 0),
    causes: all.reduce<Record<string, number>>((acc, c) => { for (const [k2, v] of Object.entries(c.causes)) acc[k2] = (acc[k2] ?? 0) + v; return acc; }, {}),
    uses: all.reduce<Record<string, number>>((acc, c) => { for (const [k2, v] of Object.entries(c.uses)) acc[k2] = (acc[k2] ?? 0) + v; return acc; }, {}),
  };
});
const matchups: { a: KitId; b: KitId; winA: number; duels: number; unfinished: number; medianRoundS: number }[] = [];
const overall: Record<string, { wins: number; duels: number }> = {};
for (const [a, b] of pairs) {
  if (a === b) continue;
  const all = DUEL_MAPS.map((m) => cell(a, b, m));
  const duels = all.reduce((x, c) => x + c.duels - c.unfinished, 0);
  const winsA = all.reduce((x, c) => x + c.winsA, 0);
  matchups.push({ a, b, winA: +(winsA / Math.max(1, duels)).toFixed(3), duels, unfinished: all.reduce((x, c) => x + c.unfinished, 0), medianRoundS: +(median(all.flatMap((c) => c.roundTicks)) / 20).toFixed(1) });
  (overall[a] ??= { wins: 0, duels: 0 }).wins += winsA;
  overall[a]!.duels += duels;
  (overall[b] ??= { wins: 0, duels: 0 }).wins += duels - winsA;
  overall[b]!.duels += duels;
}
const mixed = KIT_ORDER.map((k) => ({ kit: k, winRate: +((overall[k]?.wins ?? 0) / Math.max(1, overall[k]?.duels ?? 0)).toFixed(3), duels: overall[k]?.duels ?? 0 }));
const report = { at: new Date().toISOString(), whatIf: WHATIF || null, duelsPerPairingPerMap: N, levels: LEVELS, seconds: Math.round((Date.now() - started) / 1000), mirror, mixed, matchups };
writeFileSync(`docs/stage3/balance${WHATIF ? `-${WHATIF}` : ''}.json`, JSON.stringify(report, null, 2));
console.log('\nMirror duels (median seconds per round, target 15 to 30):');
for (const m of mirror) console.log(`  ${m.kit.padEnd(11)} ${String(m.medianRoundS).padStart(5)} s a round, ${m.medianMatchFightS} s a match  ${JSON.stringify(m.perMap)}  by level ${JSON.stringify(m.perLevel)}  unfinished ${m.unfinished}  deaths ${JSON.stringify(m.causes)}`);
console.log('\nMixed-kit win rate (target: none above about 55%):');
for (const m of mixed) console.log(`  ${m.kit.padEnd(11)} ${(m.winRate * 100).toFixed(1)}% of ${m.duels}`);
console.log(`\n${report.seconds} s`);
