/**
 * Crystal Lite mirror duels between bots (the same way as tools/balance.ts, crystal against crystal only), for the
 * no-reload crystal (2026-12-15). Prints round length, crystals set and popped, and how rounds were won.
 * Run: node --experimental-transform-types tools/crystal-mirror.ts [duels per map, default 8]
 */
import { Duel } from '../shared/src/sim/duel.ts';
import { Bot } from '../shared/src/bot/bot.ts';
import { MAPS, DUEL_MAPS } from '../shared/src/world/maps.ts';

const N = Math.max(2, Number(process.argv[2] ?? 8));
const LEVELS = [1, 2, 3];
let rounds = 0, roundTicks = 0, set = 0, bursts = 0, blastKills = 0, kills = 0, blastHits = 0, blastDmg = 0, unfinished = 0;
const perMap: Record<string, number[]> = {};
let seed = 1;
for (const map of DUEL_MAPS) {
  for (let n = 0; n < N; n++) {
    const d = new Duel(MAPS[map]!(), 'crystal', seed);
    const bots = [new Bot(0, LEVELS[n % 3]!, seed), new Bot(1, LEVELS[n % 3]!, seed + 1000)];
    seed++;
    let t = 0, start = -1;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 12) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      for (const e of d.drain()) {
        if (e.t === 'phase' && e.phase === 'fight') start = t;
        if (e.t === 'round' && start >= 0) {
          rounds++;
          roundTicks += t - start;
          (perMap[map] ??= []).push(t - start);
          start = -1;
        }
        if (e.t === 'use' && e.what === 'crystal') set++;
        if (e.t === 'burst' && e.kind === 'crystal') bursts++;
        if (e.t === 'hit' && e.weapon === 'Crystal') { blastHits++; blastDmg += e.dmg; }
        if (e.t === 'death') { kills++; if (e.cause === 'blast' || e.weapon === 'Crystal') blastKills++; }
      }
      t++;
    }
    if (d.phase !== 'matchEnd') unfinished++;
  }
}
const s = (ticks: number) => (ticks / 20).toFixed(1);
console.log(`duels ${DUEL_MAPS.length * N} (${unfinished} unfinished), rounds ${rounds}, per round ${s(roundTicks / rounds)} s`);
for (const [m, v] of Object.entries(perMap)) console.log(`  ${m}: ${s(v.reduce((a, b) => a + b, 0) / v.length)} s`);
console.log(`crystals set ${set}, popped ${bursts}; blast hits on the other player ${blastHits}, ${(blastDmg / Math.max(1, blastHits)).toFixed(1)} each; kills by a blast ${blastKills} of ${kills}`);
