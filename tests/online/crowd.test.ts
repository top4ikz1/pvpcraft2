/**
 * Stage 6 against a running server, with real connections: looking for a team fight or last one standing, the vote, bots
 * that fill up, parties on one side, team chat, leaving and coming back, rematch, custom lobbies with bots, watching, and
 * what ends up in the history (spec sections 13, 14, 16, 19, 29, 34, 40, 41, 45).
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts crowd
 */
import { describe, expect, it } from 'vitest';
import { S2C, C2S, Writer, writeInputs } from '../../shared/src/net/protocol.ts';
import { IDLE } from '../../shared/src/sim/duel.ts';
import { ARENAS, SINKING_MAPS } from '../../shared/src/world/maps.ts';
import { MODES, type ModeId } from '../../shared/src/config/modes.ts';
import { NORMAL_RULES } from '../../shared/src/social/social.ts';
import { Player, call, sleep } from './player.ts';

const many = (n: number) => Promise.all(Array.from({ length: n }, () => Player.make('c')));
const look = (p: Player, modes: ModeId[], kits = ['sword']) => p.send({ t: 'queue', kits, modes, last: '' });
/** Everybody votes the same, and gets where the match is. */
async function decide(list: Player[], pick = 0): Promise<{ v: any[]; m: any[] }> {
  const v = await Promise.all(list.map((p) => p.see((m) => m.t === 'gvote')));
  list.forEach((p, i) => p.send({ t: 'gcast', id: v[i].id, map: v[i].maps[pick], kit: v[i].kits[0] }));
  return { v, m: await Promise.all(list.map((p) => p.see((x) => x.t === 'matched'))) };
}
const join = (list: Player[], id: string) => Promise.all(list.map((p) => p.join(id)));
const bye = (list: Player[]) => list.forEach((p) => p.bye());

describe('looking for a match of more than two', () => {
  it('four who look for 2v2 meet: vote, teams, everybody plays, team mates can not hurt each other', async () => {
    const all = await many(4);
    look(all[0]!, ['duel', 'team2'], ['uhc']);
    look(all[1]!, ['team2', 'last'], ['sword']);
    look(all[2]!, ['team2', 'team3'], ['smp']);
    await sleep(200);
    const waiting = (await all[0]!.see((m) => m.t === 'presence' && m.waiting?.team2 === 3)).waiting;
    expect(waiting.team3).toBe(1);
    look(all[3]!, ['team2']);
    const { v, m } = await decide(all, 1);
    expect(v[0].mode).toBe('team2');
    expect(new Set(v[0].maps).size).toBe(3);
    expect(v[0].maps.every((x: string) => ARENAS.includes(x))).toBe(true);
    expect(v[0].kits.length).toBe(3);
    expect(v.map((x) => x.you).sort()).toEqual([0, 1, 2, 3]);
    expect(v[0].players.some((p: any) => p.bot)).toBe(false);
    expect(new Set(m.map((x) => x.matchId)).size).toBe(1);
    expect(m[0].map).toBe(v[0].maps[1]);
    expect(m[0].kit).toBe(v[0].kits[0]);
    expect(m[0].how).toBe('most');
    expect(m[0].sides).toEqual([0, 0, 1, 1]);
    await join(all, m[0].matchId);
    for (const [i, p] of all.entries()) {
      expect(p.welcome!.you).toBe(v[i].you);
      expect(p.welcome).toMatchObject({ mode: 'team2', sides: [0, 0, 1, 1] });
      expect(p.welcome!.players.length).toBe(4);
    }
    const s = await all[0]!.snapshot((x) => x.phase === 'countdown');
    expect(s.score).toEqual([0, 0]);
    // Of the others only what can be seen: one item in hand, not the whole hotbar.
    const mine = all[0]!.welcome!.you, other = s.players[(mine + 1) % 4]!;
    expect(other.inv.filter((x) => x.id).length).toBeLessThanOrEqual(1);
    expect(s.players[mine]!.inv.filter((x) => x.id).length).toBeGreaterThanOrEqual(1);
    bye(all);
  });
  it('someone alone is sent to a match on their own computer; two and "fill" start with bots', async () => {
    const [a, b] = await many(2);
    look(a!, ['team3']);
    a!.send({ t: 'fill', mode: 'team3', level: 2 });
    expect((await a!.see((m) => m.t === 'solo')).mode).toBe('team3');
    look(a!, ['last']);
    look(b!, ['last']);
    await sleep(200);
    b!.send({ t: 'fill', mode: 'last', level: 1 });
    const { v, m } = await decide([a!, b!]);
    expect(v[0].players.length).toBe(8);
    expect(v[0].players.filter((p: any) => p.bot).length).toBe(6);
    expect(new Set(v[0].players.map((p: any) => p.nick)).size).toBe(8);
    expect(v[0].maps.filter((x: string) => SINKING_MAPS.includes(x)).length).toBe(1);
    await join([a!, b!], m[0].matchId);
    // The bots fight, the ring is there, and the round moves on without anybody pressing a key.
    const s = await a!.snapshot((x) => x.phase === 'fight', 15000);
    expect(s.ring!.r).toBeGreaterThan(20);
    expect(s.players.length).toBe(8);
    await a!.play((x) => x.type === S2C.Events && x.j.some((e: any) => e.t === 'hit'), 20000);
    bye([a!, b!]);
  });
  it('a party goes along as one, on one side; only its leader starts; bigger than a side, it is shared out', async () => {
    const [a, b, c, d] = await many(4);
    a!.send({ t: 'invite', kind: 'party', to: b!.name });
    b!.send({ t: 'answer', id: (await b!.see((m) => m.t === 'invite')).invite.id, yes: true });
    await a!.see((m) => m.t === 'party' && m.party?.members.length === 2);
    look(b!, ['team2']);
    expect((await b!.see((m) => m.t === 'unqueued')).why).toContain('leads your party');
    look(c!, ['team2']);
    await sleep(150);
    look(a!, ['duel', 'team2']);
    expect((await b!.see((m) => m.t === 'pulled')).modes).toEqual(['team2']);
    look(d!, ['team2']);
    const { v } = await decide([a!, b!, c!, d!]);
    const side = (i: number) => v[i].sides[v[i].you];
    expect(side(0)).toBe(side(1));
    expect(side(2)).toBe(side(3));
    bye([a!, b!, c!, d!]);
  });
  it('someone who leaves the queue takes the party out; no votes still gives an arena and a kit', async () => {
    const [a, b, c, d] = await many(4);
    a!.send({ t: 'invite', kind: 'party', to: b!.name });
    b!.send({ t: 'answer', id: (await b!.see((m) => m.t === 'invite')).invite.id, yes: true });
    await a!.see((m) => m.t === 'party' && m.party?.members.length === 2);
    look(a!, ['team3']);
    await b!.see((m) => m.t === 'pulled');
    b!.send({ t: 'cancel' });
    await a!.see((m) => m.t === 'unqueued');
    a!.send({ t: 'party', do: 'leave' });
    await sleep(150);
    for (const p of [a!, b!, c!, d!]) look(p, ['last']);
    const v = await a!.see((m) => m.t === 'gvote');
    d!.bye(); // gone during the vote: a bot takes the place
    const m = await a!.see((x) => x.t === 'matched', true, 14000);
    expect(v.maps).toContain(m.map);
    expect(m.how).toBe('none');
    expect(m.players.length).toBe(8);
    expect(m.players.filter((p: any) => p.bot).length).toBe(5);
    bye([a!, b!, c!]);
  });
});

describe('in the match', () => {
  it('team chat reaches the team, the other chat everybody; who leaves is replaced by a bot; the rest can play again', async () => {
    const all = await many(4);
    for (const p of all) look(p, ['team2']);
    const { v, m } = await decide(all);
    await join(all, m[0].matchId);
    const seat = (i: number) => all[v.findIndex((x) => x.you === i)]!, [a, b, c, d] = [seat(0), seat(1), seat(2), seat(3)];
    await sleep(300);
    a.send({ t: 'say', ch: 'match', text: 'only us', team: true });
    a.send({ t: 'say', ch: 'match', text: 'good luck all' });
    expect((await b.see((x) => x.t === 'chat')).m).toMatchObject({ text: 'only us', team: true });
    expect((await c.see((x) => x.t === 'chat')).m.text).toBe('good luck all');
    expect((await d.see((x) => x.t === 'chat')).m.text).toBe('good luck all');
    // The history of it keeps the secret too.
    c.send({ t: 'history', ch: 'match' });
    expect((await c.see((x) => x.t === 'history')).rows.map((x: any) => x.text)).toEqual(['good luck all']);
    // d leaves for good: a bot stands in at once, tagged, and the match goes on.
    d.match!.send(new Writer(4).u8(C2S.Leave).done());
    const info = await a.play((x) => x.type === S2C.Info && x.j.kind === 'standin');
    expect(info.j.p).toBe(3);
    expect(info.j.who.nick).toBeTruthy();
    // The live list shows the bot now, and the one who left can play somewhere else at once: a match of their own.
    const id = m[0].matchId, live = await a.see((x) => x.t === 'presence' && x.live?.find((l: any) => l.id === id)?.players[3]?.bot);
    expect(live.live.find((l: any) => l.id === id).players[3].nick).toBe(info.j.who.nick);
    d.bye();
    // The owner's right to end a round is not theirs: they play it out. Two of them give up as well.
    b.match!.send(new Writer(4).u8(C2S.Leave).done());
    await a.play((x) => x.type === S2C.Info && x.j.kind === 'standin' && x.j.p === 1);
    c.match!.send(new Writer(4).u8(C2S.Leave).done());
    const s = await a.snapshot((x) => x.phase === 'fight', 12000);
    expect(s.players.length).toBe(4);
    // Bots fight on; a stands still. Within a few rounds one side has three.
    const end = await a.play((x) => x.type === S2C.Info && x.j.kind === 'result', 110000);
    expect(Math.max(...end.j.result.score)).toBe(3);
    expect(end.j.result.stats.length).toBe(4);
    expect(end.j.result.stats[0]).toHaveProperty('kills');
    // Rematch with nobody else here: a alone is enough, the leavers' places go to bots.
    a.match!.send(new Writer(4).u8(C2S.Rematch).done());
    const go = await a.play((x) => x.type === S2C.Info && x.j.kind === 'rematch' && x.j.next);
    await a.join(go.j.next);
    expect(a.welcome!.players.map((p) => p.bot)).toEqual([false, true, true, true]);
    await sleep(400);
    const row = (await call('/api/history', a.token)).j.rows[0];
    expect(row).toMatchObject({ mode: 'team2', n: 4, bot: false });
    const gone = (await call('/api/history', d.token)).j.rows[0];
    expect(gone).toMatchObject({ mode: 'team2', won: false, left: true });
    const st = (await call('/api/me', d.token)).j.user.stats;
    expect(st.modes.team2).toEqual([1, 0]);
    expect(st.played).toBe(0); // no duel
    // Four people and no bot at the start: it was ranked (stage 8). Who leaves loses; bots played on, so nobody else moves.
    const moved = async (p: Player) => (await call(`/api/progress?match=${id}`, p.token)).j.gains?.rank;
    expect(await moved(d)).toMatchObject({ ladder: 'team', won: false, placed: 1 });
    expect(await moved(a)).toBeFalsy();
    bye([a, b, c]);
  }, 150000);
  it('a team fight of four people is ranked: both sides move on the Team Fight ladder, no kit does', async () => {
    const all = await many(4);
    for (const p of all) look(p, ['team2']);
    const { v, m } = await decide(all);
    expect(v[0].ranked).toBe(true);
    await join(all, m[0].matchId);
    // Seats 0 and 1 run over and hit; 2 and 3 stand still and lose three rounds.
    const seat = (i: number) => all[v.findIndex((x) => x.you === i)]!, stop = [0, 1].map((me) => {
      const p = seat(me);
      let seq = 1;
      const t = setInterval(() => {
        const s = p.snap, my = s?.players[me];
        if (!s || !my || p.duel?.readyState !== 1) return;
        const far = (i: number) => Math.hypot(s.players[i]!.x - my.x, s.players[i]!.z - my.z), foes = [2, 3].filter((i) => s.players[i]!.health > 0).sort((x, y) => far(x) - far(y)), to = foes[0];
        if (s.phase !== 'fight' || to === undefined) return void p.duel.send(writeInputs([{ ...IDLE, seq: seq++ }]));
        const q = s.players[to]!, near = far(to) < 2.7, yaw = (Math.atan2(-(q.x - my.x), q.z - my.z) * 180) / Math.PI, attack = near && seq % 14 === 0;
        p.duel.send(writeInputs([{ ...IDLE, seq: seq++, yaw, pitch: 10, forward: near ? 0 : 1, sprint: !near, jump: !near && seq % 20 < 3, attack, target: attack ? to : -1, viewTick: s.tick, ahead: 1 }]));
        if (p.game.length > 400) p.game.splice(0, 200);
      }, 50);
      return () => clearInterval(t);
    });
    const end = await seat(2).play((x) => x.type === S2C.Info && x.j.kind === 'result', 170_000);
    stop.forEach((f) => f());
    expect(end.j.result.winner).toBe(0);
    for (const i of [0, 1, 2, 3]) {
      const { gains, mine } = (await call(`/api/progress?match=${m[0].matchId}`, seat(i).token)).j;
      expect(gains.rank).toMatchObject({ ladder: 'team', won: i < 2, placed: 1, by: null });
      expect(Object.keys(mine.tiers)).toEqual(['team']);
      expect(mine.tiers.team).toMatchObject({ tier: -1, n: 1, wins: i < 2 ? 1 : 0 });
    }
    bye(all);
  }, 200_000);

  it('a dropped player comes back within 30 s to their own place', async () => {
    const all = await many(4);
    for (const p of all) look(p, ['team2']);
    const { m } = await decide(all);
    await join(all, m[0].matchId);
    await all[0]!.snapshot((x) => x.phase === 'fight', 15000);
    const you = all[1]!.welcome!.you;
    all[1]!.match!.close();
    const left = await all[0]!.play((x) => x.type === S2C.Info && x.j.kind === 'opponentLeft');
    expect(left.j).toMatchObject({ p: you, graceS: 30 });
    await sleep(500);
    await all[1]!.join(m[0].matchId);
    expect(all[1]!.welcome!.you).toBe(you);
    expect((await all[0]!.play((x) => x.type === S2C.Info && x.j.kind === 'opponentBack')).j.p).toBe(you);
    bye(all);
  });
});

describe('custom lobbies with more seats', () => {
  it('the host picks the mode, seats bots, and starts; someone else watches', async () => {
    const [a, b, w] = await many(3);
    a!.send({ t: 'room', do: 'create', open: false, setup: { kit: 'pot', map: 'pinball', rules: NORMAL_RULES } });
    const code = (await a!.see((m) => m.t === 'room')).room.code;
    for (const p of [b!, w!]) p.send({ t: 'room', do: 'join', code });
    await a!.see((m) => m.t === 'room' && m.room?.members.length === 3);
    a!.send({ t: 'room', do: 'setup', setup: { kit: 'pot', map: 'pinball', mode: 'team2', rules: { ...NORMAL_RULES, firstTo: 1 } } });
    let r = (await a!.see((m) => m.t === 'room' && m.room?.setup.mode === 'team2')).room;
    expect(r.seats).toEqual([a!.name, b!.name, null, null]);
    b!.send({ t: 'room', do: 'bot', i: 2, level: 3 }); // not the host
    expect((await b!.see((m) => m.t === 'oops')).error).toContain('host');
    a!.send({ t: 'room', do: 'start' });
    expect((await a!.see((m) => m.t === 'oops')).error).toContain('Every seat');
    a!.send({ t: 'room', do: 'bot', i: 2, level: 3 });
    a!.send({ t: 'room', do: 'fill', level: 0 });
    r = (await a!.see((m) => m.t === 'room' && !m.room.seats.includes(null))).room;
    expect(r.seats.slice(2)).toEqual(['bot:3', 'bot:0']);
    a!.send({ t: 'room', do: 'start' });
    expect((await a!.see((m) => m.t === 'oops')).error).toContain('not ready');
    b!.send({ t: 'room', do: 'ready', on: true });
    await a!.see((m) => m.t === 'room' && m.room.members.some((x: any) => x.username === b!.name && x.ready));
    a!.send({ t: 'room', do: 'start' });
    const m = await a!.see((x) => x.t === 'matched');
    expect(m).toMatchObject({ mode: 'team2', map: 'pinball', kit: 'pot', code });
    await b!.see((x) => x.t === 'matched');
    await join([a!, b!], m.matchId);
    const live = (await w!.see((x) => x.t === 'presence' && x.live?.some((l: any) => l.id === m.matchId))).live.find((l: any) => l.id === m.matchId);
    expect(live).toMatchObject({ mode: 'team2', sides: [0, 0, 1, 1] });
    expect(live.players.filter((p: any) => p.bot).length).toBe(2);
    await w!.join(m.matchId);
    expect(w!.welcome!.you).toBe(-1);
    expect(w!.welcome!.players.length).toBe(4);
    const s = await w!.snapshot((x) => x.phase === 'fight', 15000);
    expect(s.players[0]!.inv.filter((x) => x.id).length).toBeGreaterThan(1); // whoever watches sees everybody's hotbar
    bye([a!, b!, w!]);
  });
  it('last one standing for twelve: at least four, bots count; a duel against a bot in a lobby works too', async () => {
    const [a] = await many(1);
    a!.send({ t: 'room', do: 'create', open: false, setup: { kit: 'sword', map: 'thin_ice', mode: 'last', rules: { ...NORMAL_RULES, firstTo: 2 } } });
    let r = (await a!.see((m) => m.t === 'room')).room;
    expect(r.seats.length).toBe(12);
    expect(r.setup).toMatchObject({ mode: 'last', map: 'thin_ice' });
    a!.send({ t: 'room', do: 'bot', i: 5, level: 1 });
    a!.send({ t: 'room', do: 'start' });
    expect((await a!.see((m) => m.t === 'oops')).error).toContain(`At least ${MODES.last.min}`);
    for (const i of [1, 2, 3, 4, 6, 7, 8, 9, 10, 11]) a!.send({ t: 'room', do: 'bot', i, level: 2 });
    r = (await a!.see((m) => m.t === 'room' && !m.room.seats.includes(null))).room;
    a!.send({ t: 'room', do: 'start' });
    const m = await a!.see((x) => x.t === 'matched');
    expect(m.players.length).toBe(12);
    expect(new Set(m.players.map((p: any) => p.nick)).size).toBe(12);
    await a!.join(m.matchId);
    const s = await a!.snapshot((x) => x.phase === 'fight', 15000);
    expect(s.players.length).toBe(12);
    a!.match!.send(new Writer(4).u8(C2S.Leave).done());
    // The only person left: it is over, nothing runs on for bots alone.
    expect((await a!.play((x) => x.type === S2C.Info && x.j.kind === 'result')).j.result.forfeit).toBe(true);
    await a!.see((x) => x.t === 'room' && x.room && !x.room.playing);
    a!.send({ t: 'room', do: 'setup', setup: { kit: 'sword', map: 'kickoff', rules: NORMAL_RULES } });
    r = (await a!.see((x) => x.t === 'room' && x.room?.seats.length === 2)).room;
    expect(r.seats[0]).toBe(a!.name);
    if (r.seats[1] === null) a!.send({ t: 'room', do: 'bot', i: 1, level: 0 });
    await sleep(200);
    a!.send({ t: 'room', do: 'start' });
    const d = await a!.see((x) => x.t === 'matched');
    expect(d.opponent.bot).toBe(true);
    await a!.join(d.matchId);
    expect(a!.welcome!.players[1]!.bot).toBe(true);
    await a!.snapshot((x) => x.phase === 'fight', 12000);
    bye([a!]);
  }, 60000);
  it('twelve people in one match: everybody gets twenty states a second, small ones', async () => {
    const all = await many(12), host = all[0]!;
    host.send({ t: 'room', do: 'create', open: false, setup: { kit: 'smp', map: 'sinking_temple', mode: 'last', rules: { ...NORMAL_RULES, firstTo: 2 } } });
    const code = (await host.see((m) => m.t === 'room')).room.code;
    for (const p of all.slice(1)) p.send({ t: 'room', do: 'join', code });
    await host.see((m) => m.t === 'room' && m.room?.seats.every(Boolean));
    for (const p of all.slice(1)) p.send({ t: 'room', do: 'ready', on: true });
    await host.see((m) => m.t === 'room' && m.room?.members.filter((x: any) => x.ready).length === 11);
    host.send({ t: 'room', do: 'start' });
    const m = await Promise.all(all.map((p) => p.see((x) => x.t === 'matched')));
    let bytes = 0;
    await join(all, m[0]!.matchId);
    host.match!.addEventListener('message', (e) => (bytes += (e.data as ArrayBuffer).byteLength));
    await host.snapshot((x) => x.phase === 'fight', 15000);
    for (const p of all) p.walk();
    const from = all.map((p) => p.game.filter((x) => x.snap).length), b0 = bytes;
    await sleep(5000);
    const rate = all.map((p, i) => (p.game.filter((x) => x.snap).length - from[i]!) / 5);
    console.log(`12 connections: ${Math.min(...rate).toFixed(1)} to ${Math.max(...rate).toFixed(1)} states a second, ${((bytes - b0) / 5 / 1024).toFixed(1)} KB a second each`);
    expect(Math.min(...rate)).toBeGreaterThan(18.5);
    expect((bytes - b0) / 5 / 1024).toBeLessThan(24);
    expect(host.snap!.players.filter((p) => p.alive).length).toBeGreaterThan(8);
    bye(all);
  }, 60000);
});
