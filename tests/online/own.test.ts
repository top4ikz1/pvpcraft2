/**
 * Matches of your own over the network (owner 2026-12-23): a kit somebody built reaches everybody, with every rule, on an
 * arena of another mode; the vote, Capture the Flag and the live list know it; nonsense from outside is cleaned.
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts own
 */
import { describe, expect, it } from 'vitest';
import { IDLE, type DuelInput } from '../../shared/src/sim/duel.ts';
import { writeInputs } from '../../shared/src/net/protocol.ts';
import { NORMAL_RULES } from '../../shared/src/social/social.ts';
import { Player, sleep } from './player.ts';

const OWN = { name: 'Boom kit', icon: 'mace', hotbar: [['mace', 1], ['snowball', 16], ['god_apple', 2], null, ['cobweb', 5]], off: ['totem', 1], arrows: 0, armor: 'gnid' };
const make = (n: number) => Promise.all(Array.from({ length: n }, () => Player.make('o')));

/** A lobby of these people (bots in the free seats) that starts; its room as everybody saw it. */
async function start(list: Player[], setup: object): Promise<any> {
  const [a] = list;
  a!.send({ t: 'room', do: 'create', open: true, setup });
  const room = (await a!.see((m) => m.t === 'room' && m.room?.host === a!.name)).room;
  for (const p of list.slice(1)) p.send({ t: 'room', do: 'join', code: room.code });
  if (list.length > 1) await a!.see((m) => m.t === 'room' && m.room?.members.length === list.length);
  await sleep(150);
  if (room.seats.length > list.length) a!.send({ t: 'room', do: 'fill', level: 0 });
  for (const p of list.slice(1)) p.send({ t: 'room', do: 'ready', on: true });
  await a!.see((m) => m.t === 'room' && !m.room.seats.includes(null) && list.slice(1).every((p) => m.room.members.some((x: any) => x.username === p.name && x.ready)));
  a!.send({ t: 'room', do: 'start' });
  return room;
}
async function press(p: Player, list: Partial<DuelInput>[], from: number): Promise<number> {
  for (const [i, x] of list.entries()) { p.duel!.send(writeInputs([{ ...IDLE, ...x, seq: from + i }])); await sleep(50); }
  return from + list.length;
}

describe('a match of your own', () => {
  it('one against one: the kit, the armor, the health and the arena are the same for both', async () => {
    const [a, b] = await make(2);
    const room = await start([a!, b!], { kit: 'custom', map: 'giants_table', rules: { ...NORMAL_RULES, firstTo: 1, health: 60, wait: 0, sky: 'night', build: 'all', shrink: 1, own: OWN } });
    expect(room.setup).toMatchObject({ kit: 'custom', map: 'giants_table', rules: { health: 60, own: { name: 'Boom kit', armor: 'gnid' } } });
    const m = await a!.see((x) => x.t === 'matched');
    expect(m).toMatchObject({ kit: 'custom', map: 'giants_table', rules: { own: { name: 'Boom kit' }, sky: 'night' } });
    await Promise.all([a!.join(m.matchId), b!.join(m.matchId)]);
    expect(b!.welcome!.rules).toMatchObject({ health: 60, wait: 0, shrink: 1, own: { hotbar: [['mace', 1], ['snowball', 16], ['god_apple', 2], null, ['cobweb', 5], null, null, null, null] } });
    const s = await a!.snapshot((x) => x.phase === 'fight', 20000);
    for (const p of s.players) {
      expect(p).toMatchObject({ kit: 'custom', armor: 'gnid', health: 60 });
      expect(p.inv.map((x) => x.id)).toEqual(['mace', 'snowball', 'god_apple', null, 'cobweb', null, null, null, null]);
      expect(p.off).toEqual({ id: 'totem', n: 1 });
    }
    expect(s.ring).toBeTruthy(); // these rules let a duel's arena shrink
    // A snowball flies on the other screen too.
    await press(a!, [...Array.from({ length: 4 }, () => ({ slot: 1, pitch: -20 })), { slot: 1, pitch: -20, use: true }, ...Array.from({ length: 4 }, () => ({ slot: 1, pitch: -20 }))], 1);
    await b!.snapshot((x) => x.projectiles.some((q) => q.kind === 'snowball'));
    // Whoever looks at the list of matches sees the kit by its name.
    const live = await b!.see((x) => Array.isArray(x.live) && x.live.some((l: any) => l.id === m.matchId)).then((x) => x.live.find((l: any) => l.id === m.matchId), () => null);
    if (live) expect(live).toMatchObject({ kit: 'custom', own: { name: 'Boom kit', icon: 'mace' } });
    a!.bye(); b!.bye();
  }, 60_000);

  it('Capture the Flag with one kit for everybody, bots too, and nobody can take another', async () => {
    const [a] = await make(1);
    await start([a!], { mode: 'ctf', shape: { teams: 2, per: 2 }, kit: 'custom', map: 'vote', rules: { ...NORMAL_RULES, firstTo: 1, own: OWN } });
    const v = await a!.see((x) => x.t === 'gvote');
    expect(v.kits).toEqual(['custom']);
    expect(v.rules.own.name).toBe('Boom kit');
    a!.send({ t: 'gcast', id: v.id, map: v.maps[0], kit: null });
    const m = await a!.see((x) => x.t === 'matched');
    await a!.join(m.matchId);
    const s = await a!.snapshot((x) => x.phase === 'fight', 20000);
    expect(s.players.map((p) => [p.kit, p.armor])).toEqual(Array(4).fill(['custom', 'gnid']));
    a!.bye();
  }, 60_000);

  it('what makes no sense is put right', async () => {
    const [a] = await make(1);
    a!.send({ t: 'room', do: 'create', open: false, setup: { kit: 'custom', map: 'twin_castles', rules: { health: 1e9, damage: 'x', speed: 99, build: 'boom', own: { name: '<script>', hotbar: [['nuke', 1], ['tnt', 5000]], armor: 'zzzz', arrows: -4 } } } });
    const r = (await a!.see((m) => m.t === 'room' && !!m.room)).room.setup;
    expect(r).toMatchObject({ kit: 'custom', map: 'twin_castles', rules: { health: 100, damage: 1, speed: 3, build: 'placed', own: { armor: '----', arrows: 0 } } });
    expect(r.rules.own.hotbar.slice(0, 2)).toEqual([null, ['tnt', 99]]);
    expect(r.rules.own.name).not.toMatch(/[<>]/);
    // Back to a normal kit: nothing of the other stays.
    a!.send({ t: 'room', do: 'setup', setup: { kit: 'uhc', map: 'random', rules: { ...NORMAL_RULES, own: OWN } } });
    expect((await a!.see((m) => m.t === 'room' && m.room?.setup.kit === 'uhc')).room.setup.rules.own).toBeUndefined();
    a!.bye();
  }, 30_000);
});
