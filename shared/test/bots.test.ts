import { describe, expect, it } from 'vitest';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { HONEST, LinePicker, ROSTER, coachTip, type LineKind } from '../src/bot/roster.ts';
import { ARENAS, MAPS, mapsFor } from '../src/world/maps.ts';
import { BOT_LEVELS, KIT_ORDER, KITS, weaponStats, type KitId } from '../src/config/game.ts';
import { eyeHeight } from '../src/sim/physics.ts';
import { IDLE, type DuelInput } from '../src/sim/state.ts';

interface Brain { think(d: Duel): DuelInput }

/** First-to-3 matches between two brains, sides and arenas alternating; rounds won by each. */
function play(a: (me: number, seed: number) => Brain, b: (me: number, seed: number) => Brain, n: number, kit: KitId = 'sword'): [number, number] {
  let ra = 0, rb = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1, seed = 500 + i * 37;
    const d = new Duel(MAPS[ARENAS[i % ARENAS.length]!]!(), kit, seed);
    const pa = a(swap ? 1 : 0, seed), pb = b(swap ? 0 : 1, seed + 1);
    for (let t = 0; d.phase !== 'matchEnd' && t < 20 * 60 * 6; t++) {
      const ia = pa.think(d), ib = pb.think(d);
      d.step(swap ? [ib, ia] : [ia, ib]);
      d.drain();
    }
    ra += d.score[swap ? 1 : 0]!;
    rb += d.score[swap ? 0 : 1]!;
  }
  return [ra, rb];
}

// Section 45 and the stage 3 plan: "bot duels finish in every kit", on every duel arena (Vine Court's raised middle
// once stalled two bots at its step for good). Every arena: the open ones in Quick Duel and the others, which can still
// be picked for a bot duel.
it.each(KIT_ORDER)('bot duels finish on every arena, decided by hits: %s', (kit) => {
  const stuck: string[] = [];
  // Sumo has two arenas of its own: more matches on each.
  for (const [i, map] of (KITS[kit].push ? Array.from({ length: 5 }, () => mapsFor('duel', kit)).flat() : ARENAS).entries()) {
    const seed = 11 + i * 7 + KIT_ORDER.indexOf(kit) * 31;
    const d = new Duel(MAPS[map]!(), kit, seed);
    const bots = [new Bot(0, 2, seed), new Bot(1, 2, seed + 500)];
    let t = 0, hits = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 10) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      for (const e of d.drain()) if (e.t === 'hit') hits++;
      t++;
    }
    if (d.phase !== 'matchEnd' || hits < 6) stuck.push(`${kit} on ${map}: ${d.phase} after ${Math.round(t / 20)} s, ${hits} hits`);
  }
  expect(stuck).toEqual([]);
}, 90_000);

// The kits of 2026-12-23: bots really use what is in them, at every level, and the blasts are not only on themselves.
const PLAYS: [KitId, string[]][] = [
  ['trident', ['trident', 'caught', 'dash', 'hit Trident']], ['fireball', ['fireball', 'burst fireball', 'hit Fireball', 'tnt']], ['cart', ['cart', 'uncart', 'burst cart', 'hit TNT Cart']],
  ['crystal', ['crystal', 'burst crystal', 'hit Crystal', 'totem']], ['nethop', ['potion', 'eat', 'totem']], ['bow', ['shoot', 'wind', 'hit Bow', 'hit Stone Sword']],
  ['sumo', ['hit Knockback Stick']], ['mace_spear', ['wind', 'hit Mace', 'pearl']], ['speed', ['hit Diamond Sword', 'eat']], ['smp', ['pearl', 'landed', 'eat', 'wind']],
];
it.each(PLAYS)('bots play the kit %s: %j', (kit, wants) => {
  const saw = new Set<string>(), maps = mapsFor('duel', kit);
  for (let i = 0; i < 14 && !wants.every((w) => saw.has(w)); i++) {
    const d = new Duel(MAPS[maps[(i * 5) % maps.length]!]!(), kit, 300 + i), lv = 1 + (i % 3), bots = [new Bot(0, lv, 300 + i), new Bot(1, lv, 400 + i)];
    for (let t = 0; d.phase !== 'matchEnd' && t < 20 * 60 * 5; t++) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      for (const e of d.drain()) saw.add(e.t === 'use' ? e.what : e.t === 'burst' ? `burst ${e.kind}` : e.t === 'hit' ? `hit ${e.weapon}` : e.t);
    }
  }
  expect(wants.filter((w) => !saw.has(w))).toEqual([]);
}, 60_000);

it('a bot with a pearl gets back onto the island after a push off the edge', () => {
  let back = 0;
  for (let k = 0; k < 12; k++) {
    const d = new Duel(MAPS['sky_dojo']!(), 'smp', 700 + k), bot = new Bot(0, 3, 700 + k);
    while (d.phase !== 'fight') { d.step([bot.think(d), IDLE]); d.drain(); }
    for (let t = 0; t < 10; t++) { d.step([bot.think(d), IDLE]); d.drain(); }
    const p = d.players[0]!, w = d.world, cz = Math.floor(p.z);
    // Two blocks past the edge of the ground on this side.
    let x = Math.floor(p.x);
    while (x > 0 && Array.from({ length: 12 }, (_, h) => w.solid(x, Math.floor(p.y) - h, cz)).some(Boolean)) x--;
    Object.assign(p, { x: x - 1.5, vx: -0.2, vy: 0, onGround: false });
    for (let t = 0; t < 120 && p.alive; t++) {
      d.step([bot.think(d), IDLE]);
      d.drain();
      if (p.onGround) { back++; break; }
    }
  }
  expect(back).toBeGreaterThanOrEqual(5);
}, 30_000);

// Section 34: human-like reaction delay. The owner found the old bots reacted at once (0 to 100 ms).
it('bots react like people: from someone stepping into reach to the first swing', () => {
  const means: number[] = [];
  for (let lv = 0; lv < BOT_LEVELS.length; lv++) {
    const times: number[] = [];
    for (let k = 0; k < 16; k++) {
      const d = new Duel(MAPS['sky_dojo']!(), 'sword', 900 + k);
      while (d.phase !== 'fight') d.step([IDLE, IDLE]), d.drain();
      const bot = new Bot(0, lv, 900 + k);
      const a = d.players[0]!, w = d.players[1]!;
      a.protectedTicks = w.protectedTicks = 0;
      // On the open path in front of spawn A (flat for 20 blocks on the 2026-12-09 Cloudstep).
      const sp = d.map.spawns[0]!;
      const cx = sp.x, cz = sp.z + 9;
      Object.assign(a, { x: cx, z: cz - 4, vx: 0, vz: 0 });
      Object.assign(w, { x: cx, z: cz + 4, vx: 0, vz: 0 });
      // Let the bot settle, then a player walks straight at it.
      for (let i = 0; i < 12; i++) d.step([{ ...bot.think(d), forward: 0, strafe: 0, jump: false, attack: false, target: -1 }, IDLE]), d.drain();
      let inReach = -1;
      for (let t = 0; t < 120; t++) {
        const yaw = (-Math.atan2(a.x - w.x, a.z - w.z) * 180) / Math.PI;
        const b = bot.think(d);
        d.step([{ ...b, forward: 0, strafe: 0, jump: false, sprintKey: false }, { ...IDLE, yaw, forward: 1, viewTick: d.tick }]);
        d.drain();
        const dist = Math.hypot(a.x - w.x, a.z - w.z);
        if (inReach < 0 && dist - 0.3 <= weaponStats('diamond_sword').reach) inReach = t;
        if (b.attack && inReach >= 0) {
          times.push((t - inReach) * 50);
          break;
        }
      }
    }
    expect(times.length).toBeGreaterThan(10);
    means.push(times.reduce((x, y) => x + y, 0) / times.length);
  }
  // Easy about half a second, Expert about a fifth; each level quicker than the one below; none instant.
  expect(means[0]).toBeGreaterThan(380);
  expect(means[3]).toBeGreaterThan(150);
  for (let i = 1; i < means.length; i++) expect(means[i]!).toBeLessThan(means[i - 1]!);
}, 60_000);

it('each bot level beats the level below more often than not', () => {
  for (let lv = 0; lv < BOT_LEVELS.length - 1; lv++) {
    const [low, high] = play((me, s) => new Bot(me, lv, s), (me, s) => new Bot(me, lv + 1, s), 10);
    expect(high / (low + high)).toBeGreaterThan(0.55);
  }
}, 60_000);

it('every named bot finishes a match in its favourite kit and arena', () => {
  const stuck: string[] = [];
  for (const b of ROSTER) {
    const d = new Duel(MAPS[b.map]!(), b.kit, 77);
    const bots = [new Bot(0, b.level, 77, b.style), new Bot(1, b.level, 78)];
    let t = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 10) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      d.drain();
      t++;
    }
    if (d.phase !== 'matchEnd') stuck.push(`${b.name} in ${b.kit} on ${b.map}: ${d.phase} after ${Math.round(t / 20)} s`);
  }
  expect(stuck).toEqual([]);
}, 60_000);

describe('named bots (sections 34 and 35)', () => {
  it('twelve or more, three of each personality at different levels, each with kit, arena, skin and lines', () => {
    expect(ROSTER.length).toBeGreaterThanOrEqual(12);
    expect(new Set(ROSTER.map((b) => b.id)).size).toBe(ROSTER.length);
    expect(new Set(ROSTER.map((b) => b.name)).size).toBe(ROSTER.length);
    for (const style of ['rusher', 'defender', 'trickster', 'coach'] as const) {
      const of = ROSTER.filter((b) => b.style === style);
      expect(of.length).toBeGreaterThanOrEqual(3);
      expect(new Set(of.map((b) => b.level)).size).toBeGreaterThanOrEqual(3);
    }
    for (const b of ROSTER) {
      expect(KITS[b.kit]).toBeTruthy();
      expect(ARENAS).toContain(b.map); // any arena: a bot duel can be on any of them
      expect(b.skin).toMatch(/^s[2-8]$/); // never the default player skin s1
      expect(b.level).toBeGreaterThanOrEqual(0);
      expect(b.level).toBeLessThan(BOT_LEVELS.length);
      expect(b.name.length).toBeLessThanOrEqual(24); // the server keeps 24 characters
    }
  });

  it('lines are friendly, never claim to be a person and never press anyone to keep playing', () => {
    const banned = /\b(human|person|real player|not a bot|one more|again|don'?t (go|leave)|stay|quit|noob|trash|ez)\b/i;
    for (const b of ROSTER) {
      for (const [kind, list] of Object.entries(b.lines)) {
        expect(list.length, `${b.name} ${kind}`).toBeGreaterThanOrEqual(1);
        for (const line of list) {
          expect(line.length).toBeLessThanOrEqual(70);
          expect(line, `${b.name}: ${line}`).not.toMatch(banned);
        }
      }
    }
    expect(HONEST).toMatch(/bot/i);
  });

  it('a line does not come back until the others of its kind were said, and the bot does not chatter', () => {
    const b = ROSTER.find((x) => x.lines.hello.length >= 2)!;
    const pick = new LinePicker(b, () => 0.3);
    const kind: LineKind = 'hello';
    const seen = new Set<string>();
    for (let i = 0; i < b.lines.hello.length; i++) seen.add(pick.pick(kind, i * 6000)!);
    expect(seen.size).toBe(b.lines.hello.length);
    expect(pick.pick('roundWon', b.lines.hello.length * 6000 - 3000)).toBeNull(); // under 5 s since the last line
  });

  it("the coach's tip uses the player's own numbers", () => {
    const me = { swings: 30, hits: 11, crits: 0, sprintHits: 2, longestCombo: 2, blocked: 0 };
    const coach = { swings: 28, hits: 19, crits: 2, sprintHits: 6, longestCombo: 4, blocked: 0 };
    expect(coachTip(me, coach, 'sword')).toContain('11 of 30');
    expect(coachTip({ ...me, hits: 20 }, coach, 'sword')).toContain('4 hits in a row');
    expect(coachTip({ ...me, hits: 20 }, { ...coach, longestCombo: 2 }, 'axe_shield')).toMatch(/shield/);
  });
});
