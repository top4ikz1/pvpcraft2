import { expect, it } from 'vitest';
import { cloudstep } from '../src/world/maps.ts';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';

it('bots mostly die from hits, not from walking off the island', () => {
  const causes: Record<string, number> = { hit: 0, void: 0, fall: 0 };
  let ticks = 0, duels = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const d = new Duel(cloudstep(), 'sword');
    const b0 = new Bot(0, seed % 4, seed), b1 = new Bot(1, (seed + 1) % 4, seed + 100);
    let t = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 8) {
      d.step([b0.think(d), b1.think(d)]);
      for (const e of d.drain()) if (e.t === 'death') causes[e.cause]!++;
      t++;
    }
    ticks += t;
    duels++;
  }
  console.log('deaths by cause', causes, 'avg duel seconds', Math.round(ticks / duels / 20));
  const total = causes.hit! + causes.void! + causes.fall!;
  expect(causes.void! + causes.fall!).toBeLessThanOrEqual(total * 0.25);
}, 60_000);
