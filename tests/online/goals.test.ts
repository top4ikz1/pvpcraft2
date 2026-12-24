/**
 * Stage 7 against a running server, with real connections: looking for Capture the Flag and BedWars, everybody's own kit,
 * money and the shop, what only your own team may know, coming back after a drop, leaving when you are out for good, the
 * sizes a custom lobby can pick, watching, and what ends up in the history (spec sections 13, 14, 15, 16, 19, 29, 41, 45).
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts goals
 * Not at the same time as another file that looks for the same modes.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { C2S, S2C, jsonMsg } from '../../shared/src/net/protocol.ts';
import { CROWD_KITS } from '../../shared/src/config/game.ts';
import { BED_MAPS, FLAG_MAPS } from '../../shared/src/world/maps.ts';
import type { ModeId } from '../../shared/src/config/modes.ts';
import { NORMAL_RULES } from '../../shared/src/social/social.ts';
import type { Act } from '../../shared/src/sim/goal.ts';
import { BASE, Player, call, sleep } from './player.ts';

const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(BASE);
/** The test server's owner: the account the screen tests made and keep (tests/screens/crowd.mjs); without it those are skipped. */
const keep = 'tests/screens/out/owner.json', known: string = local && existsSync(keep) ? JSON.parse(readFileSync(keep, 'utf8')).username : '';
async function owner(): Promise<Player> {
  const r = await call('/api/login', '', { username: known, password: 'screens-test-pass' });
  expect(r.status).toBe(200);
  const p = new Player(known, 'screens-test-pass', r.j.token);
  await p.connect();
  return p;
}
const many = (n: number) => Promise.all(Array.from({ length: n }, () => Player.make('g')));
const look = (p: Player, modes: ModeId[], kits = ['sword']) => p.send({ t: 'queue', kits, modes, last: '' });
const act = (p: Player, a: Act) => p.match!.send(jsonMsg(C2S.Act, a));
const events = (p: Player) => p.game.filter((x) => x.type === S2C.Events).flatMap((x) => x.j as any[]);
const saw = (p: Player, pick: (e: any) => boolean, ms = 12000) => p.play((x) => x.type === S2C.Events && x.j.some(pick), ms).then((x) => x.j.find(pick));
const bye = (list: Player[]) => list.forEach((p) => p.bye());

/** A custom lobby with these people in it, everybody ready, bots in the free seats, started. Returns where they play. */
async function lobby(list: Player[], setup: object, watcher?: Player): Promise<any> {
  const [a] = list;
  a!.send({ t: 'room', do: 'create', open: false, setup: { kit: 'sword', map: 'random', rules: NORMAL_RULES, ...setup } });
  const room = (await a!.see((m) => m.t === 'room' && m.room?.host === a!.name && m.room.setup.mode === (setup as { mode: string }).mode)).room;
  for (const p of [...list.slice(1), ...(watcher ? [watcher] : [])]) p.send({ t: 'room', do: 'join', code: room.code });
  if (list.length > 1 || watcher) await a!.see((m) => m.t === 'room' && m.room?.members.length === list.length + (watcher ? 1 : 0));
  if (watcher) watcher.send({ t: 'room', do: 'seat', i: -1 });
  await sleep(150);
  a!.send({ t: 'room', do: 'fill', level: 0 });
  for (const p of list.slice(1)) p.send({ t: 'room', do: 'ready', on: true });
  await a!.see((m) => m.t === 'room' && !m.room.seats.includes(null) && list.slice(1).every((p) => m.room.members.some((x: any) => x.username === p.name && x.ready)));
  a!.send({ t: 'room', do: 'start' });
  const m = await Promise.all(list.map((p) => p.see((x) => x.t === 'matched')));
  await Promise.all(list.map((p) => p.join(m[0]!.matchId)));
  return { ...m[0], room };
}

describe('Capture the Flag', () => {
  it('four people and four bots: two arenas to vote on, everybody their own kit, and another one before it starts', async () => {
    const all = await many(4);
    all.forEach((p, i) => look(p, ['ctf'], [['sword'], ['uhc', 'pot'], ['smp'], ['pot']][i]));
    const v = await Promise.all(all.map((p) => p.see((m) => m.t === 'gvote')));
    expect(v[0]!.players.length).toBe(8);
    expect(v[0]!.players.filter((p: any) => p.bot).length).toBe(4);
    expect(v[0]!.sides).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect([...v[0]!.maps].sort()).toEqual([...FLAG_MAPS].sort());
    expect(v[0]!.kits).toEqual(CROWD_KITS);
    expect(v.map((x) => x!.kit)).toEqual(['sword', 'uhc', 'smp', 'pot']); // the first one each of them ticked
    // Two of each team, so both have people in them.
    const seats = v.map((x) => x!.you), side = (i: number) => v[0]!.sides[i];
    expect(seats.filter((s) => side(s) === 0).length).toBe(2);
    all.forEach((p, i) => p.send({ t: 'gcast', id: v[i]!.id, map: v[i]!.maps[1], kit: i === 0 ? 'crystal' : null }));
    const m = await Promise.all(all.map((p) => p.see((x) => x.t === 'matched')));
    expect(m.map((x) => x!.kit)).toEqual(['crystal', 'uhc', 'smp', 'pot']);
    expect(m[0]!.map).toBe(v[0]!.maps[1]);
    await Promise.all(all.map((p) => p.join(m[0]!.matchId)));
    const w = all[2]!.welcome!;
    expect(seats.map((s) => w.kits[s])).toEqual(['crystal', 'uhc', 'smp', 'pot']);
    expect(w).toMatchObject({ mode: 'ctf', sides: v[0]!.sides });
    // Another kit while it counts down is on at once, for its owner and for whoever sees them.
    await all[1]!.snapshot((s) => s.phase === 'countdown');
    act(all[1]!, { do: 'kit', kit: 'nethop' });
    await all[1]!.snapshot((s) => s.players[seats[1]!]!.kit === 'nethop');
    await all[2]!.snapshot((s) => s.players[seats[1]!]!.kit === 'nethop');
    act(all[1]!, { do: 'kit', kit: 'bed' }); // not a kit anybody can pick
    act(all[1]!, { do: 'buy', id: 'wool' }); // no shop here
    const s = await all[0]!.snapshot((x) => x.phase === 'fight', 15000);
    expect(s.goal).toMatchObject({ late: false, flags: [{ at: -1 }, { at: -1 }] });
    expect(s.goal!.back.length).toBe(8);
    expect(all[1]!.snap!.players[seats[1]!]!.kit).toBe('nethop');
    // The bots do not wait for anybody: somebody takes a flag.
    const flag = await saw(all[3]!, (e) => e.t === 'flag' && e.what === 'taken', 90000);
    const held = await all[0]!.snapshot((x) => x.goal!.flags![flag.side]!.at === flag.p, 4000);
    expect(held.goal!.flags![flag.side]).toMatchObject({ at: flag.p });
    bye(all);
  }, 140000);
  it('a lobby for 2v2 with things to pick up; a rematch keeps the kits', async () => {
    const [a, b, w] = await many(3);
    const m = await lobby([a!, b!], { mode: 'ctf', shape: { teams: 2, per: 2 }, map: 'big_top', rules: { ...NORMAL_RULES, firstTo: 1, pickups: true } }, w!);
    expect(m).toMatchObject({ mode: 'ctf', sides: [0, 0, 1, 1], map: 'big_top', rules: { pickups: true } });
    expect(a!.welcome).toMatchObject({ rules: { pickups: true }, sides: [0, 0, 1, 1] });
    act(a!, { do: 'kit', kit: 'uhc' });
    await a!.snapshot((s) => s.players[a!.welcome!.you]!.kit === 'uhc');
    expect((await a!.snapshot((s) => s.phase === 'fight')).there).toBeDefined();
    await w!.join(m.matchId);
    expect(w!.welcome!.you).toBe(-1);
    expect((await w!.snapshot((s) => !!s.goal?.flags)).goal!.flags!.length).toBe(2);
    // Bots alone decide it: one flag is enough here.
    const end = await a!.play((x) => x.type === S2C.Info && x.j.kind === 'result', 170000);
    expect(end.j.result.places.sort()).toEqual([1, 2]);
    expect(end.j.result.stats[0]).toHaveProperty('caps');
    a!.match!.send(new Uint8Array([C2S.Rematch]).buffer);
    b!.match!.send(new Uint8Array([C2S.Rematch]).buffer);
    const next = (await a!.play((x) => x.type === S2C.Info && x.j.kind === 'rematch' && x.j.next)).j.next;
    await a!.join(next);
    expect(a!.welcome!.kits[a!.welcome!.you]).toBe('uhc');
    await sleep(300);
    const row = (await call('/api/history', a!.token)).j.rows[0];
    expect(row).toMatchObject({ mode: 'ctf', n: 4 });
    expect(row).toHaveProperty('caps');
    bye([a!, b!, w!]);
  }, 200000);
});

describe('BedWars', () => {
  it('two people and "fill": four teams, money by itself, one click buys, and only your own team hears of it', async () => {
    const [a, b] = await many(2);
    look(a!, ['bedquick', 'duel']);
    look(b!, ['bedquick', 'bedfull']);
    await sleep(200);
    a!.send({ t: 'fill', mode: 'bedquick', level: 0 });
    const v = await Promise.all([a!, b!].map((p) => p.see((m) => m.t === 'gvote')));
    expect(v[0]!.sides).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(v[0]!.kits).toEqual(['bed']);
    expect([...v[0]!.maps].sort()).toEqual([...BED_MAPS].sort());
    [a!, b!].forEach((p, i) => p.send({ t: 'gcast', id: v[i]!.id, map: v[i]!.maps[0], kit: null }));
    const m = await a!.see((x) => x.t === 'matched');
    expect(m.kit).toBe('bed');
    await Promise.all([a!, b!].map((p) => p.join(m.matchId)));
    const you = a!.welcome!.you, sides = a!.welcome!.sides!;
    expect(sides[you]).not.toBe(sides[b!.welcome!.you]);
    act(a!, { do: 'buy', id: 'wool' }); // nothing yet: no money
    const s = await a!.snapshot((x) => x.phase === 'fight' && (x.goal!.purse![you]?.iron ?? 0) >= 8, 25000);
    expect(s.goal!.beds).toEqual([true, true, true, true]);
    expect(s.goal!.purse!.map((p, i) => (p ? i : -1)).filter((i) => i >= 0)).toEqual([you]); // nobody else's money
    expect(s.players[you]!.inv[1]!.id).toBeFalsy();
    act(a!, { do: 'buy', id: 'wool' });
    act(a!, { do: 'buy', id: 'pearl' }); // only in the big shop
    const got = await saw(a!, (e) => e.t === 'bought' && e.p === you);
    expect(got).toMatchObject({ id: 'wool', only: sides[you] });
    const after = await a!.snapshot((x) => x.players[you]!.inv[1]?.id === 'wool');
    expect(after.players[you]!.inv[1]!.n).toBe(16);
    expect(after.goal!.purse![you]!.iron).toBeLessThan(8);
    await sleep(400);
    expect(events(b!).filter((e) => e.t === 'bought' && e.only !== sides[b!.welcome!.you])).toEqual([]);
    expect(events(a!).filter((e) => e.t === 'bought' && e.id === 'pearl')).toEqual([]);
    // Gone for a moment and back: the money, the wool and the beds are as they were.
    const had = a!.snap!.goal!.purse![you]!;
    a!.match!.close();
    await sleep(700);
    await a!.join(m.matchId);
    const again = await a!.snapshot((x) => !!x.goal?.purse?.[you]);
    expect(again.goal!.purse![you]!.iron).toBeGreaterThanOrEqual(had.iron);
    expect(again.players[you]!.inv[1]).toMatchObject({ id: 'wool', n: 16 });
    bye([a!, b!]);
  }, 90000);
  it('a lobby for three teams of two, the big shop', async () => {
    const [a] = await many(1);
    const m = await lobby([a!], { mode: 'bedfull', shape: { teams: 3, per: 2 }, map: 'sky_archipelago' });
    expect(m.sides).toEqual([0, 0, 1, 1, 2, 2]);
    expect(m.room.seats.length).toBe(6);
    const s = await a!.snapshot((x) => x.phase === 'fight', 15000);
    expect(s.goal!.beds!.length).toBe(3);
    expect(s.goal!.gems!.length).toBe(4);
    expect(s.phaseTicks).toBeGreaterThan(890 * 20);
    // Sizes that do not fit become ones that do.
    a!.bye();
    const [c] = await many(1);
    c!.send({ t: 'room', do: 'create', open: true, setup: { kit: 'sword', map: 'vote', mode: 'bedquick', shape: { teams: 4, per: 4 }, rules: { ...NORMAL_RULES, firstTo: 5 } } });
    const r = (await c!.see((x) => x.t === 'room')).room;
    expect(r.seats.length).toBeLessThanOrEqual(12);
    expect(r.setup.rules.firstTo).toBe(1);
    expect((await c!.see((x) => x.t === 'presence' && x.rooms?.some((q: any) => q.code === r.code))).rooms.find((q: any) => q.code === r.code).shape.teams).toBe(4);
    bye([c!]);
  }, 60000);
  it.skipIf(!known)('traps stay a secret; out for good you can go, and it counts as you played it', async () => {
    const a = await owner(), [b, w] = await many(2);
    const m = await lobby([a!, b!], { mode: 'bedfull', shape: { teams: 2, per: 1 }, map: 'bath_time' }, w!);
    await w!.join(m.matchId);
    const me = a!.welcome!.you, you = b!.welcome!.you;
    await a!.snapshot((x) => x.phase === 'fight', 15000);
    a!.mod({ do: 'money', who: 'all', n: 60 });
    await b!.snapshot((x) => (x.goal!.purse![you]?.gem ?? 0) >= 40);
    act(b!, { do: 'buy', id: 'slow' });
    act(b!, { do: 'buy', id: 'sharp' });
    const mine = await b!.snapshot((x) => x.goal!.team![you]!.slow === 1 && x.goal!.team![you]!.sharp === 1);
    expect(mine.goal!.team![you]).toMatchObject({ slow: 1, sharp: 1 });
    const theirs = await a!.snapshot((x) => x.goal!.team![you]!.sharp === 1);
    expect(theirs.goal!.team![you]!.slow).toBe(0);
    const watching = await w!.snapshot((x) => x.goal!.team![you]!.sharp === 1);
    expect(watching.goal!.team![you]!.slow).toBe(0);
    expect(watching.goal!.purse!.every((x) => !x)).toBe(true);
    // Sudden death: no beds. Whoever is knocked out now is out.
    a!.mod({ do: 'sudden' });
    await saw(b!, (e) => e.t === 'late');
    await b!.snapshot((x) => x.goal!.late && x.goal!.beds!.every((up) => !up));
    a!.mod({ do: 'kill', who: you });
    expect(await saw(b!, (e) => e.t === 'death' && e.p === you)).toMatchObject({ final: true });
    const end = await a!.play((x) => x.type === S2C.Info && x.j.kind === 'result');
    expect(end.j.result.winner).toBe(a!.welcome!.sides![me]);
    expect(end.j.result.places[a!.welcome!.sides![you]!]).toBe(2);
    bye([a!, b!, w!]);
  }, 60000);
  it.skipIf(!known)('one of three teams goes when it is out: no bot in its place, no lost match for leaving', async () => {
    const a = await owner(), [b] = await many(1);
    await lobby([a!, b!], { mode: 'bedquick', shape: { teams: 3, per: 1 }, map: 'bath_time' });
    const you = b!.welcome!.you;
    await a!.snapshot((x) => x.phase === 'fight', 15000);
    a!.mod({ do: 'sudden' });
    await b!.snapshot((x) => x.goal!.late);
    a!.mod({ do: 'kill', who: you });
    await b!.snapshot((x) => x.goal!.back[you] === -1);
    b!.match!.send(new Uint8Array([C2S.Leave]).buffer);
    await sleep(600);
    expect(a!.game.filter((x) => x.type === S2C.Info && x.j.kind === 'standin' && x.j.who?.bot)).toEqual([]);
    expect(a!.snap!.phase).toBe('fight'); // the other two go on
    a!.mod({ do: 'round', winner: a!.welcome!.sides![a!.welcome!.you]! });
    const end = await a!.play((x) => x.type === S2C.Info && x.j.kind === 'result');
    expect(end.j.result.places).toEqual([1, 3, 2]);
    await sleep(300);
    const row = (await call('/api/history', b!.token)).j.rows[0];
    expect(row).toMatchObject({ mode: 'bedquick', won: false, place: 3, teams: 3 });
    expect(row.left).toBeFalsy();
    bye([a!, b!]);
  }, 60000);
});
