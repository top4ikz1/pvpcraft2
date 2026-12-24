/**
 * The kits of 2026-12-23 over the network: Sumo's own two arenas in the vote and out at the edge, a thrown trident, a
 * fireball and a TNT cart as the other player gets them, and kits that are not for this mode refused.
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts kits
 */
import { describe, expect, it } from 'vitest';
import { SUMO_MAPS } from '../../shared/src/world/maps.ts';
import { IDLE, type DuelInput } from '../../shared/src/sim/duel.ts';
import { writeInputs } from '../../shared/src/net/protocol.ts';
import { Player, sleep } from './player.ts';

/** Two players who look for this kit, voted and in their match. */
async function pair(kit: string): Promise<{ a: Player; b: Player; vote: Record<string, any>; map: string }> {
  const [a, b] = await Promise.all([Player.make('ka'), Player.make('kb')]);
  a.send({ t: 'queue', kits: [kit] });
  b.send({ t: 'queue', kits: [kit] });
  const vote = await a.see((m) => m.t === 'vote'), vb = await b.see((m) => m.t === 'vote');
  a.send({ t: 'vote', id: vote.id, map: vote.maps[0] });
  b.send({ t: 'vote', id: vb.id, map: vote.maps[0] });
  const m = await a.see((x) => x.t === 'matched');
  await b.see((x) => x.t === 'matched');
  await Promise.all([a.join(m.matchId), b.join(m.matchId)]);
  await a.snapshot((s) => s.phase === 'fight', 20000);
  return { a, b, vote, map: m.map };
}
/** Send these inputs, one a tick. */
async function act(p: Player, list: Partial<DuelInput>[], from = 1): Promise<number> {
  for (const [i, x] of list.entries()) {
    p.duel!.send(writeInputs([{ ...IDLE, ...x, seq: from + i }]));
    await sleep(50);
  }
  return from + list.length;
}
const many = (n: number, x: Partial<DuelInput>) => Array.from({ length: n }, () => x);

describe('the new kits over the network', () => {
  it('Sumo: a vote between its two arenas, and off the edge is out', async () => {
    const { a, b, vote, map } = await pair('sumo');
    expect(vote.maps).toEqual(SUMO_MAPS);
    expect(map).toBe(SUMO_MAPS[0]);
    const me = a.welcome!.you, yaw = (me === 0 ? 180 : 0); // away from the other player
    await act(a, many(40, { forward: 1, yaw }));
    const s = await b.snapshot((x) => x.score[1 - me] === 1, 15000);
    expect(s.score[me]).toBe(0);
    a.bye();
    b.bye();
  }, 60_000);

  it('Trident: the other player sees it fly, and it comes back to its owner', async () => {
    const { a, b } = await pair('trident');
    const me = a.welcome!.you;
    await act(a, [...many(14, { use: true, pitch: -10 }), ...many(4, { pitch: -10 })]);
    await b.snapshot((x) => x.projectiles.some((q) => q.kind === 'trident' && q.owner === me));
    await b.snapshot((x) => x.projectiles.every((q) => q.kind !== 'trident') && x.tick > b.snap!.tick - 200, 12000);
    a.bye();
    b.bye();
  }, 60_000);

  it('Fireball and cart: both are there for the other player too', async () => {
    const { a, b } = await pair('fireball');
    await act(a, [...many(4, { slot: 1, pitch: -20 }), { slot: 1, pitch: -20, use: true }, ...many(3, { slot: 1, pitch: -20 })]);
    await b.snapshot((x) => x.projectiles.some((q) => q.kind === 'fireball'));
    a.bye();
    b.bye();
    const c = await pair('cart');
    await act(c.a, [...many(4, { slot: 2, pitch: 50 }), { slot: 2, pitch: 50, use: true }, ...many(3, { slot: 2, pitch: 50 })]);
    const s = await c.b.snapshot((x) => x.crystals.length > 0);
    expect(s.crystals[0]).toMatchObject({ cart: true, owner: c.a.welcome!.you });
    c.a.bye();
    c.b.bye();
  }, 90_000);

  it('a lobby: Sumo is one against one, on any arena its host likes', async () => {
    const a = await Player.make('kr');
    const rules = { firstTo: 3, damage: 1, knockback: 1, gravity: 1, speed: 1 };
    a.send({ t: 'room', do: 'create', open: false, setup: { kit: 'sumo', map: 'petal_garden', rules } });
    const room = await a.see((m) => m.t === 'room' && !!m.room);
    expect(room.room.setup).toMatchObject({ kit: 'sumo', map: 'petal_garden' });
    a.send({ t: 'room', do: 'setup', setup: { kit: 'sumo', map: 'pizza_night', rules } });
    expect((await a.see((m) => m.t === 'room' && m.room?.setup.map === 'pizza_night')).room.setup.kit).toBe('sumo');
    a.send({ t: 'room', do: 'setup', setup: { kit: 'sumo', map: 'vote', rules, mode: 'team2' } });
    expect((await a.see((m) => m.t === 'room' && m.room?.setup.mode === 'team2')).room.setup.kit).toBe('sword');
    a.bye();
  }, 30_000);
});
