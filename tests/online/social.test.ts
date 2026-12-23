/**
 * Stage 5 against a running server: friends, blocks, privacy, chat, parties, custom lobbies, challenges, watching, the
 * owner's panel and tools, and the rule that nobody but the owner can use any of them (spec sections 28 to 30, 41, 42, 45).
 *   BASE=http://127.0.0.1:8790 OWNER_TEST=1 npx vitest run --config vitest.online.config.ts social
 * The owner tests need the local server's own OWNER_CODE, read from server/.dev.vars (never printed); without it they
 * are skipped, so this file never touches owner rights on the live server.
 */
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { S2C, C2S } from '../../shared/src/net/protocol.ts';
import { DUEL_MAPS } from '../../shared/src/world/maps.ts';
import { NORMAL_RULES, OPEN, privacyOf } from '../../shared/src/social/social.ts';
import { BASE, Player, call, sleep } from './player.ts';

const local = /127\.0\.0\.1|localhost/.test(BASE);
const code = local && existsSync('server/.dev.vars') ? (/^OWNER_CODE=(.+)$/m.exec(readFileSync('server/.dev.vars', 'utf8'))?.[1] ?? '').trim() : '';

const list = async (p: Player) => (await call('/api/social', p.token)).j;
const names = (l: { username: string }[]) => l.map((x) => x.username);
const settings = async (p: Player, s: object) => {
  const r = await fetch(`${BASE}/api/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` }, body: JSON.stringify({ settings: s }) });
  expect(r.status).toBe(200);
  await sleep(150);
};
async function friends(a: Player, b: Player): Promise<void> {
  expect((await a.social('request', { username: b.name })).status).toBe(200);
  expect((await b.social('accept', { username: a.name })).status).toBe(200);
  await sleep(150);
}
const setup = (over: object = {}) => ({ kit: 'sword', map: 'cloudstep', rules: NORMAL_RULES, ...over });

describe('friends', () => {
  it('ask, accept, see it at once, remove', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    expect((await a.social('request', { username: 'nobody_here_1' })).status).toBe(404);
    expect((await a.social('request', { username: a.name })).status).toBe(400);
    expect((await a.social('request', { username: b.name })).j.done).toBe('asked');
    expect((await b.see((m) => m.t === 'social')).why).toBe('request');
    expect((await a.social('request', { username: b.name })).status).toBe(409);
    expect(names((await list(b)).list.incoming)).toEqual([a.name]);
    expect(names((await list(a)).list.outgoing)).toEqual([b.name]);
    expect((await b.social('accept', { username: a.name })).j.done).toBe('friends');
    expect((await a.see((m) => m.t === 'social')).why).toBe('accepted');
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const l = (await list(x)).list;
      expect(names(l.friends)).toEqual([y.name]);
      expect(l.incoming.length + l.outgoing.length).toBe(0);
      expect(l.friends[0]).toMatchObject({ won: 0, lost: 0, streak: 0 });
    }
    await a.social('remove', { username: b.name });
    expect((await list(b)).list.friends).toEqual([]);
    a.bye(); b.bye();
  });
  it('friend codes work without dashes, take back and decline work, two requests make a friendship', async () => {
    const [a, b, c] = [await Player.make('s', false), await Player.make('s', false), await Player.make('s', false)];
    const code8 = (await list(b)).list.code as string;
    expect(code8).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect((await a.social('request', { code: code8.toLowerCase().replace('-', ' ') })).j.done).toBe('asked');
    await a.social('cancel', { username: b.name });
    expect((await list(b)).list.incoming).toEqual([]);
    await a.social('request', { username: b.name });
    await b.social('decline', { username: a.name });
    expect((await list(a)).list.outgoing).toEqual([]);
    await a.social('request', { username: c.name });
    expect((await c.social('request', { username: a.name })).j.done).toBe('friends');
    const fresh = (await b.social('code')).j.code;
    expect(fresh).not.toBe(code8);
    expect((await a.social('request', { code: code8 })).status).toBe(404);
  });
  it('a block ends the friendship and stops requests, messages, invites and challenges both ways', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    await friends(a, b);
    await a.social('block', { username: b.name });
    const l = (await list(a)).list;
    expect([names(l.friends), names(l.blocked)]).toEqual([[], [b.name]]);
    const no = await b.social('request', { username: a.name });
    expect(no.status).toBe(403);
    expect(no.j.error).not.toMatch(/block/i); // never tells that it was a block
    a.log = []; b.log = [];
    b.send({ t: 'say', ch: 'dm', to: a.name, text: 'hey' });
    expect((await b.see((m) => m.t === 'oops')).error).not.toMatch(/block/i);
    b.send({ t: 'invite', kind: 'challenge', to: a.name, setup: setup() });
    expect((await b.see((m) => m.t === 'oops')).error).not.toMatch(/block/i);
    b.send({ t: 'say', ch: 'lobby', text: 'hello all' });
    await b.see((m) => m.t === 'chat');
    await a.quiet((m) => m.t === 'chat' || m.t === 'invite');
    // The queue does not pair them either.
    a.send({ t: 'queue', kits: ['nethop'] });
    b.send({ t: 'queue', kits: ['nethop'] });
    await a.quiet((m) => m.t === 'vote', 700);
    a.send({ t: 'cancel' }); b.send({ t: 'cancel' });
    await a.social('unblock', { username: b.name });
    expect((await b.social('request', { username: a.name })).status).toBe(200);
    a.bye(); b.bye();
  });
  it('privacy: no requests, friends only, nobody, and appearing offline', async () => {
    const [a, b, f] = [await Player.make(), await Player.make(), await Player.make()];
    await friends(a, f);
    await settings(a, { pvRequests: 'none', pvMessages: 'friends', pvInvites: 'none', pvHidden: true });
    expect((await b.social('request', { username: a.name })).status).toBe(403);
    b.log = []; f.log = []; a.log = [];
    b.send({ t: 'say', ch: 'dm', to: a.name, text: 'hi' });
    await b.see((m) => m.t === 'oops');
    f.send({ t: 'say', ch: 'dm', to: a.name, text: 'hi friend' });
    expect((await a.see((m) => m.t === 'chat')).m).toMatchObject({ ch: 'dm', with: f.name, text: 'hi friend' });
    f.send({ t: 'invite', kind: 'party', to: a.name });
    await f.see((m) => m.t === 'oops');
    b.send({ t: 'state', s: 'training' });
    const seen = await b.see((m) => m.t === 'presence' && names(m.online).includes(b.name));
    expect(names(seen.online)).not.toContain(a.name);
    // A friend code is an invitation of its own: it still works.
    expect((await b.social('request', { code: (await list(a)).list.code })).status).toBe(200);
    expect(privacyOf({ pvMessages: 'rubbish' })).toEqual(OPEN);
    a.bye(); b.bye(); f.bye();
  });
  it('a player card shows the record, and a report is stored once with what was really written', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    expect((await a.social('card', { username: b.name })).j.card).toMatchObject({ username: b.name, friend: false, owner: false, won: 0 });
    b.send({ t: 'say', ch: 'lobby', text: 'a mean thing' });
    const id = (await a.see((m) => m.t === 'chat' && m.m.from.username === b.name)).m.id;
    expect((await a.social('report', { username: b.name, reason: 'nonsense' })).status).toBe(400);
    expect((await a.social('report', { username: b.name, reason: 'harassment', message: id, note: 'x' })).j.done).toBe('reported');
    expect((await a.social('report', { username: a.name, reason: 'other' })).status).toBe(400);
    a.bye(); b.bye();
  });
});

describe('chat', () => {
  it('lobby: everybody, history, replies, plain text, spam limit', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    const evil = '<img src=x onerror=alert(1)>  \u202e two   spaces';
    a.send({ t: 'say', ch: 'lobby', text: evil });
    const m = (await b.see((x) => x.t === 'chat' && x.m.from.username === a.name)).m;
    expect(m.text).toBe('<img src=x onerror=alert(1)> two spaces'); // text stays text; the page never runs it
    b.send({ t: 'say', ch: 'lobby', text: 'nice', re: m.id });
    expect((await a.see((x) => x.t === 'chat' && x.m.from.username === b.name)).m.re).toMatchObject({ id: m.id, nick: a.name });
    a.send({ t: 'say', ch: 'lobby', text: 'x'.repeat(500) });
    expect((await b.see((x) => x.t === 'chat' && x.m.from.username === a.name)).m.text.length).toBe(200);
    for (let i = 0; i < 6; i++) a.send({ t: 'say', ch: 'lobby', text: `spam ${i}` });
    expect((await a.see((x) => x.t === 'slow')).ms).toBeGreaterThan(0);
    const c = await Player.make('s', false);
    const hello = await c.connect();
    expect(hello.chat.some((x: any) => x.id === m.id)).toBe(true);
    c.send({ t: 'history', ch: 'lobby', before: m.id });
    expect((await c.see((x) => x.t === 'history')).rows.every((x: any) => x.id < m.id)).toBe(true);
    // Muting hides them for you only.
    await c.social('mute', { username: b.name });
    await sleep(150);
    c.log = [];
    b.send({ t: 'say', ch: 'lobby', text: 'after the mute' });
    await a.see((x) => x.t === 'chat' && x.m.text === 'after the mute');
    await c.quiet((x) => x.t === 'chat' && x.m.from.username === b.name);
    a.bye(); b.bye(); c.bye();
  });
  it('private messages wait for someone offline, count as unread, and stay between the two', async () => {
    const [a, b, c] = [await Player.make(), await Player.make(), await Player.make()];
    b.bye();
    await sleep(200);
    c.log = [];
    a.send({ t: 'say', ch: 'dm', to: b.name, text: 'see you later' });
    a.send({ t: 'say', ch: 'dm', to: b.name, text: 'second' });
    await a.see((m) => m.t === 'chat' && m.m.text === 'second');
    const hello = await b.connect();
    expect(hello.talks[0]).toMatchObject({ unread: 2, with: { username: a.name }, last: { text: 'second', with: a.name } });
    b.send({ t: 'history', ch: 'dm', with: a.name });
    expect((await b.see((m) => m.t === 'history')).rows.map((r: any) => r.text)).toEqual(['see you later', 'second']);
    b.send({ t: 'read', with: a.name });
    await sleep(150);
    b.bye();
    await sleep(150);
    expect((await b.connect()).talks[0].unread).toBe(0);
    await c.quiet((m) => m.t === 'chat' && m.m.ch === 'dm', 100);
    c.send({ t: 'history', ch: 'dm', with: a.name });
    expect((await c.see((m) => m.t === 'history')).rows).toEqual([]);
    a.bye(); b.bye(); c.bye();
  });
});

describe('party', () => {
  it('invite, join, chat, new leader, kick, leave, and a lobby with everyone', async () => {
    const [a, b, c] = [await Player.make(), await Player.make(), await Player.make()];
    for (const x of [b, c]) {
      a.send({ t: 'invite', kind: 'party', to: x.name });
      const inv = (await x.see((m) => m.t === 'invite')).invite;
      expect(inv).toMatchObject({ kind: 'party', from: { username: a.name } });
      x.send({ t: 'answer', id: inv.id, yes: true });
      expect((await x.see((m) => m.t === 'party' && m.party)).party.leader).toBe(a.name);
    }
    expect(names((await a.see((m) => m.t === 'party' && m.party?.members.length === 3)).party.members)).toEqual([a.name, b.name, c.name]);
    b.send({ t: 'say', ch: 'party', text: 'hi party' });
    expect((await c.see((m) => m.t === 'chat')).m).toMatchObject({ ch: 'party', text: 'hi party' });
    b.send({ t: 'party', do: 'kick', who: c.name });
    expect((await b.see((m) => m.t === 'oops')).error).toMatch(/leader/);
    a.send({ t: 'party', do: 'lead', who: b.name });
    await b.see((m) => m.t === 'party' && m.party?.leader === b.name);
    a.log = []; c.log = [];
    b.send({ t: 'party', do: 'lobby' });
    const room = (await b.see((m) => m.t === 'room' && m.room?.members.length === 3)).room;
    expect(room).toMatchObject({ host: b.name, open: false });
    expect(room.seats.filter(Boolean).length).toBe(2);
    b.send({ t: 'party', do: 'kick', who: c.name });
    expect((await c.see((m) => m.t === 'party' && m.party === null)).why).toMatch(/party/);
    a.send({ t: 'party', do: 'leave' });
    await b.see((m) => m.t === 'party' && m.party?.members.length === 1);
    a.bye(); b.bye(); c.bye();
  });
});

describe('custom lobbies and challenges', () => {
  it('open, listed, joined by code, rules, ready, start, watch, result, back in the lobby', async () => {
    const [a, b, w, out] = [await Player.make(), await Player.make(), await Player.make(), await Player.make()];
    a.send({ t: 'room', do: 'create', open: true, setup: setup({ rules: { firstTo: 1, damage: 2, knockback: 1, gravity: 0.5, speed: 1.5 }, map: 'sky_dojo' }) });
    const room = (await a.see((m) => m.t === 'room')).room;
    expect(room.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(room.setup.rules).toMatchObject({ firstTo: 1, damage: 2, gravity: 0.5, speed: 1.5 });
    expect((await out.see((m) => m.t === 'presence' && m.rooms.some((r: any) => r.code === room.code))).rooms.find((r: any) => r.code === room.code)).toMatchObject({ players: 1, seatsFree: 1 });
    b.send({ t: 'room', do: 'join', code: `${room.code.slice(0, 3)} ${room.code.slice(3).toLowerCase()}` });
    await b.see((m) => m.t === 'room' && m.room?.members.length === 2);
    w.send({ t: 'room', do: 'join', code: room.code });
    expect((await w.see((m) => m.t === 'room' && m.room?.members.length === 3)).room.seats).toEqual([a.name, b.name]);
    out.send({ t: 'room', do: 'join', code: 'ZZZZZZ' });
    expect((await out.see((m) => m.t === 'oops')).error).toMatch(/code/);
    b.send({ t: 'room', do: 'start' });
    expect((await b.see((m) => m.t === 'oops')).error).toMatch(/host/);
    a.send({ t: 'room', do: 'start' });
    expect((await a.see((m) => m.t === 'oops')).error).toMatch(/not ready/);
    b.send({ t: 'room', do: 'ready', on: true });
    await a.see((m) => m.t === 'room' && m.room?.members.find((x: any) => x.username === b.name)?.ready);
    a.send({ t: 'room', do: 'start' });
    const [ma, mb] = [await a.see((m) => m.t === 'matched'), await b.see((m) => m.t === 'matched')];
    expect(ma).toMatchObject({ matchId: mb.matchId, map: 'sky_dojo', code: room.code, rules: { firstTo: 1, damage: 2 } });
    const wa = await a.join(ma.matchId);
    await b.join(ma.matchId);
    expect(wa).toMatchObject({ you: 0, code: room.code, rules: { gravity: 0.5 } });
    const watching = await w.join(ma.matchId);
    expect(watching).toMatchObject({ you: -1, watchers: 1 });
    expect((await a.play((m) => m.type === S2C.Info && m.j.kind === 'watchers')).j.n).toBe(1);
    expect((await w.play((m) => !!m.snap)).snap!.players.length).toBe(2);
    // Nothing a watcher sends reaches the duel: not keys, not leaving, not tools, not a rematch vote.
    await a.play((m) => m.snap?.phase === 'fight', 9000);
    const before = w.snap!.players.map((p) => [p.x, p.z]);
    w.walk();
    for (const t of [C2S.Leave, C2S.Rematch]) w.raw(t);
    w.mod({ do: 'kill', who: 0 });
    await sleep(1300);
    expect(w.snap!.players.map((p) => [p.x, p.z])).toEqual(before);
    expect(w.snap!.phase).toBe('fight');
    a.raw(C2S.React, 0);
    expect((await b.play((m) => m.type === S2C.React)).j).toEqual({ p: 0, id: 'gg' });
    b.raw(C2S.Leave);
    expect((await w.play((m) => m.type === S2C.Info && m.j.kind === 'result')).j.result).toMatchObject({ winner: 0, forfeit: true });
    expect((await a.see((m) => m.t === 'room' && m.room?.playing === null)).room.members.length).toBe(3);
    await sleep(300);
    // Changed rules count for nobody's record, but the duel is in the history.
    const me = (await call('/api/me', a.token)).j.user;
    expect([me.stats.wins, me.stats.played]).toEqual([0, 0]);
    expect((await call('/api/history', a.token)).j.rows[0]).toMatchObject({ won: true, counts: false });
    // Host leaves: the next one is host. A kicked player can not come back.
    a.send({ t: 'room', do: 'leave' });
    expect((await b.see((m) => m.t === 'room' && m.room?.host === b.name)).room.members.length).toBe(2);
    b.send({ t: 'room', do: 'kick', who: w.name });
    expect((await w.see((m) => m.t === 'room' && m.room === null)).why).toMatch(/host/);
    w.send({ t: 'room', do: 'join', code: room.code });
    expect((await w.see((m) => m.t === 'oops')).error).toMatch(/can not join/);
    for (const p of [a, b, w, out]) p.bye();
  }, 60000);

  it('challenge: decline, then accept with a map vote; a normal one counts, with head to head and the weekly table', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    await friends(a, b);
    a.send({ t: 'invite', kind: 'challenge', to: b.name, setup: setup({ kit: 'uhc' }) });
    const first = (await b.see((m) => m.t === 'invite')).invite;
    expect(first.setup).toMatchObject({ kit: 'uhc', map: 'cloudstep' });
    b.send({ t: 'answer', id: first.id, yes: false });
    expect(await a.see((m) => m.t === 'note' && m.kind === 'declined')).toMatchObject({ what: 'challenge' });
    a.send({ t: 'invite', kind: 'challenge', to: b.name, setup: setup({ kit: 'uhc', map: 'vote' }) });
    b.send({ t: 'answer', id: (await b.see((m) => m.t === 'invite')).invite.id, yes: true });
    const [va, vb] = [await a.see((m) => m.t === 'vote'), await b.see((m) => m.t === 'vote')];
    expect(va.id).toBe(vb.id);
    a.send({ t: 'vote', id: va.id, map: DUEL_MAPS[3] });
    b.send({ t: 'vote', id: vb.id, map: DUEL_MAPS[3] });
    const m = await a.see((x) => x.t === 'matched');
    expect(m).toMatchObject({ kit: 'uhc', map: DUEL_MAPS[3], how: 'both' });
    await a.join(m.matchId);
    await b.join(m.matchId);
    await a.play((x) => !!x.snap);
    b.raw(C2S.Leave);
    await a.play((x) => x.type === S2C.Info && x.j.kind === 'result');
    await sleep(400);
    const l = await list(a);
    expect(l.list.friends[0]).toMatchObject({ won: 1, lost: 0, streak: 1, kit: 'uhc' });
    expect((await list(b)).list.friends[0]).toMatchObject({ won: 0, lost: 1, streak: -1 });
    expect(l.week.map((r: any) => [r.username, r.won, r.played])).toEqual([[a.name, 1, 1], [b.name, 0, 1]]);
    a.bye(); b.bye();
  }, 60000);

  it('watching follows the players\' choice: friends only, then nobody', async () => {
    const [a, b, f, x] = [await Player.make(), await Player.make(), await Player.make(), await Player.make()];
    await friends(a, f);
    await settings(a, { pvWatch: 'friends' });
    a.send({ t: 'invite', kind: 'challenge', to: b.name, setup: setup() });
    b.send({ t: 'answer', id: (await b.see((m) => m.t === 'invite')).invite.id, yes: true });
    const id = (await a.see((m) => m.t === 'matched')).matchId;
    await a.join(id);
    await b.join(id);
    expect((await x.see((m) => m.t === 'presence' && m.live.some((l: any) => l.id === id))).live.find((l: any) => l.id === id).watch).toBe('friends');
    expect((await f.join(id)).you).toBe(-1);
    await expect(x.join(id)).rejects.toThrow(/4403 This duel is not open/);
    b.raw(C2S.Leave);
    for (const p of [a, b, f, x]) p.bye();
  }, 60000);
});

describe('nobody but the owner', () => {
  it('every owner action and every tool is refused', async () => {
    const [a, b] = [await Player.make(), await Player.make()];
    for (const act of ['players', 'player', 'ban', 'unban', 'kick', 'mute', 'unmute', 'password', 'give', 'take', 'reports', 'report-done', 'message-remove', 'announce', 'announce-remove', 'event', 'event-remove', 'board', 'numbers', 'log', 'skins']) {
      const r = await a.owner(act, { username: b.name, hours: 0, reason: 'x', item: 'cape:x', text: 'hello', id: 1, owner: true });
      expect([act, r.status]).toEqual([act, act === 'skins' ? 403 : 403]);
    }
    // 429: this computer guessed too often this hour, which is a no as well.
    expect([403, 429]).toContain((await a.owner('claim', { code: 'not the code' })).status);
    a.send({ t: 'invite', kind: 'challenge', to: b.name, setup: setup() });
    b.send({ t: 'answer', id: (await b.see((m) => m.t === 'invite')).invite.id, yes: true });
    const id = (await a.see((m) => m.t === 'matched')).matchId;
    await a.join(id);
    await b.join(id);
    await a.play((m) => m.snap?.phase === 'fight', 9000);
    for (const c of [{ do: 'set', key: 'god', who: 0, v: true }, { do: 'kill', who: 1 }, { do: 'round', winner: 0 }, { do: 'set', key: 'paused', v: true }, { do: 'view', tool: 'Hitboxes' }]) a.mod(c);
    await sleep(700);
    expect(a.game.some((m) => m.type === S2C.Mods)).toBe(false);
    expect(a.snap!.phase).toBe('fight');
    expect(a.snap!.players.every((p) => p.alive)).toBe(true);
    b.raw(C2S.Leave);
    a.bye(); b.bye();
  }, 60000);
});

describe.skipIf(!code)('the owner (local server only)', () => {
  let o: Player, p: Player;
  beforeAll(async () => {
    o = await Player.make('own');
    p = await Player.make('plr');
  });
  afterAll(() => {
    o.bye();
    p.bye();
  });
  it('the code gives rights to one account only, with few tries', async () => {
    const r = await o.owner('claim', { code });
    // On a database where another test account claimed it before, the same code is refused: that is the rule.
    if (r.status !== 200) {
      // (Or this computer tried too often this hour: that is the limit at work.)
      expect(r.j.error).toMatch(/used already|Too many tries/);
      return;
    }
    expect((await call('/api/me', o.token)).j.user.owner).toBe(true);
    expect((await p.owner('claim', { code })).j.error).toMatch(/used already/);
    for (let i = 0; i < 5; i++) await p.owner('claim', { code: `wrong ${i}` });
    expect((await p.owner('claim', { code: 'wrong again' })).status).toBe(429);
    expect((await call('/api/me', p.token)).j.user.owner).toBe(false);
  });
  it('mute, ban, unban, one-time password, items, reports, board, numbers, log', async () => {
    if (!(await call('/api/me', o.token)).j.user.owner) return;
    await o.owner('mute', { username: p.name, hours: 1 });
    await sleep(150);
    p.log = [];
    p.send({ t: 'say', ch: 'lobby', text: 'muted?' });
    expect((await p.see((m) => m.t === 'oops')).error).toMatch(/muted/);
    expect((await o.owner('unmute', { username: p.name })).j.player.hush).toBe(0);
    await sleep(150);
    p.send({ t: 'say', ch: 'lobby', text: 'bad words' });
    const msg = (await o.see((m) => m.t === 'chat' && m.m.from.username === p.name)).m.id;
    await o.social('report', { username: p.name, reason: 'hate', message: msg });
    const rep = (await o.owner('reports')).j.reports.find((r: any) => r.message === msg);
    expect(rep).toMatchObject({ proof: 'lobby: bad words', about: { username: p.name }, reason: 'hate' });
    expect((await o.owner('message-remove', { id: msg })).status).toBe(200);
    expect((await p.see((m) => m.t === 'gone')).id).toBe(msg);
    expect((await o.owner('report-done', { id: rep.id, result: 'told off' })).status).toBe(200);
    expect((await o.owner('reports')).j.reports.some((r: any) => r.id === rep.id)).toBe(false);

    const gift = 'cape:' + 'none';
    expect((await o.owner('give', { username: p.name, item: gift })).status).toBe(400); // a free one is no gift
    const item = await findRare();
    expect((await o.owner('give', { username: p.name, item })).j.player.given).toEqual([item]);
    expect(await p.see((m) => m.t === 'gift')).toMatchObject({ item });
    expect((await call('/api/me', p.token)).j.user.items.give).toEqual([item]);
    expect((await o.owner('take', { username: p.name, item })).j.player.given).toEqual([]);

    expect((await o.owner('ban', { username: p.name, hours: 24 })).status).toBe(400); // a ban needs a reason
    expect((await o.owner('ban', { username: o.name, hours: 24, reason: 'x' })).status).toBe(400);
    await o.owner('ban', { username: p.name, hours: 24, reason: 'cheating' });
    expect((await p.see((m) => m.t === 'kicked')).reason).toMatch(/banned until .* cheating/);
    const no = await call('/api/me', p.token);
    expect([no.status, /banned until/.test(no.j.error)]).toEqual([403, true]);
    expect((await call('/api/login', '', { username: p.name, password: p.password })).status).toBe(403);
    await o.owner('unban', { username: p.name });
    expect((await call('/api/me', p.token)).status).toBe(200);

    const pw = (await o.owner('password', { username: p.name })).j.password as string;
    expect((await call('/api/me', p.token)).status).toBe(401); // every login ended
    const back = await call('/api/login', '', { username: p.name, password: pw });
    expect(back.j.user.mustChange).toBe(true);
    expect((await call('/api/history', back.j.token)).status).toBe(403); // nothing works before a new password
    expect((await call('/api/password', back.j.token, { old: pw, new: 'my own new words 1' })).status).toBe(200);
    expect((await call('/api/history', back.j.token)).status).toBe(200);
    p = new Player(p.name, 'my own new words 1', back.j.token);
    await p.connect();

    const board = (await o.owner('announce', { text: 'Event night at 8', hours: 2 })).j.board;
    expect((await p.see((m) => m.t === 'board')).board.announcements[0].text).toBe('Event night at 8');
    const now = Date.now();
    expect((await o.owner('event', { title: 'Sword night', text: 'x', kit: 'sword', icon: 'swords', starts: now + 5000, ends: now - 5 })).status).toBe(400);
    const ev = (await o.owner('event', { title: 'Sword night', text: 'x', kit: 'sword', icon: 'swords', starts: now + 5000, ends: now + 60000 })).j.board.events.at(-1);
    await o.owner('event-remove', { id: ev.id });
    await o.owner('announce-remove', { id: board.announcements[0].id });
    expect((await o.owner('numbers')).j.numbers.players).toBeGreaterThan(1);
    const kinds = (await o.owner('log')).j.log.map((l: any) => l.kind);
    for (const k of ['ban', 'unban', 'mute', 'give', 'password', 'announce', 'message-remove']) expect(kinds).toContain(`owner-${k}`);
    expect(JSON.stringify((await o.owner('log')).j)).not.toContain(pw);
    expect((await o.owner('players', { q: p.name.slice(0, 6) })).j.players.some((x: any) => x.username === p.name)).toBe(true);
  }, 60000);
  it('tools in a duel: everybody sees them, they work, and the duel counts for nobody', async () => {
    if (!(await call('/api/me', o.token)).j.user.owner) return;
    o.log = []; p.log = [];
    o.send({ t: 'invite', kind: 'challenge', to: p.name, setup: setup() });
    p.send({ t: 'answer', id: (await p.see((m) => m.t === 'invite')).invite.id, yes: true });
    const id = (await o.see((m) => m.t === 'matched')).matchId;
    await o.join(id);
    await p.join(id);
    await o.play((m) => m.snap?.phase === 'fight', 9000);
    o.mod({ do: 'set', key: 'god', who: 0, v: true });
    expect((await p.play((m) => m.type === S2C.Mods)).j).toMatchObject({ used: true, by: o.name, mods: { who: [{ god: true }, { god: false }] } });
    o.mod({ do: 'round', winner: 0 });
    await o.play((m) => m.type === S2C.Events && m.j.some((e: any) => e.t === 'round' && e.winner === 0));
    await o.owner('kick', { username: p.name, reason: 'test' });
    expect((await o.play((m) => m.type === S2C.Info && m.j.kind === 'result')).j.result.winner).toBe(0);
    await sleep(400);
    const h = (await call('/api/history', o.token)).j.rows[0];
    expect(h).toMatchObject({ won: true, counts: false });
    expect((await o.owner('log')).j.log.some((l: any) => l.kind === 'owner-mod' && l.detail.startsWith('god on'))).toBe(true);
  }, 60000);
});

async function findRare(): Promise<string> {
  const { CATALOG } = await import('../../shared/src/cosmetics/catalog.ts');
  const c = CATALOG.find((x) => x.unlock && x.cat === 'cape')!;
  return `${c.cat}:${c.id}`;
}
