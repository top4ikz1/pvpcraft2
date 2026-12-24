/**
 * Stage 8 against a running server: ranked duels and what they change, coins, quests, the shop, the rankings and the owner's
 * tools for them (spec sections 36, 37, 40, 42).
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts ranked
 */
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { C2S, S2C } from '../../shared/src/net/protocol.ts';
import { LADDERS, TIER_NAMES, tierIn } from '../../shared/src/progress/ranks.ts';
import { DAY_EVENTS, LADDER, bossAt, eventAt, eventRules } from '../../shared/src/progress/events.ts';
import { EARN } from '../../shared/src/progress/coins.ts';
import { CATALOG } from '../../shared/src/cosmetics/catalog.ts';
import { themeOf, seasonAt } from '../../shared/src/progress/season.ts';
import { BASE, Player, call, sleep } from './player.ts';

const local = /127\.0\.0\.1|localhost/.test(BASE);
/** The test account that owns the local server (made by tests/screens/crowd.mjs), or null. */
async function localOwner(): Promise<Player | null> {
  const keep = 'tests/screens/out/owner.json';
  if (!local || !existsSync(keep)) return null;
  const name = (JSON.parse(readFileSync(keep, 'utf8')) as { username: string }).username, password = 'screens-test-pass';
  const r = await call('/api/login', '', { username: name, password });
  return r.status === 200 && r.j.user.owner ? new Player(name, password, r.j.token) : null;
}
const mine = async (p: Player, match = '') => (await call(`/api/progress${match ? `?match=${match}` : ''}`, p.token)).j;
const act = (p: Player, a: string, b: object = {}) => call(`/api/progress/${a}`, p.token, b);

/** Both look for a duel in these kits; returns the match both are in. */
async function duel(a: Player, b: Player, o: { ranked?: boolean; kits?: string[] } = {}): Promise<{ id: string; vote: Record<string, any>; matched: Record<string, any> }> {
  a.log = [];
  b.log = [];
  for (const p of [a, b]) p.send({ t: 'queue', kits: o.kits ?? ['sword'], modes: ['duel'], ...(o.ranked === false ? {} : { ranked: true }) });
  const [v] = await Promise.all([a.see((m) => m.t === 'vote'), b.see((m) => m.t === 'vote')]);
  for (const p of [a, b]) p.send({ t: 'vote', id: v.id, map: null });
  const [m] = await Promise.all([a.see((x) => x.t === 'matched'), b.see((x) => x.t === 'matched')]);
  await Promise.all([a.join(m.matchId), b.join(m.matchId)]);
  return { id: m.matchId, vote: v, matched: m };
}
/** `loser` leaves the duel, and the other has won it. */
async function lose(loser: Player, winner: Player): Promise<void> {
  await loser.play((m) => !!m.snap);
  loser.raw(C2S.Leave);
  await winner.play((m) => m.type === S2C.Info && m.j.kind === 'result');
  await Promise.all([winner.see((m) => m.t === 'gains'), loser.see((m) => m.t === 'gains')]);
  for (const p of [loser, winner]) p.duel?.close();
  await sleep(120);
}

describe('ranked duels', () => {
  let a: Player, b: Player;
  beforeAll(async () => { [a, b] = [await Player.make('r'), await Player.make('r')]; });
  afterAll(() => { a.bye(); b.bye(); });

  it('five placement matches, then a tier: the winner high, the loser low, everybody sees them', async () => {
    let last = '';
    for (let i = 1; i <= 5; i++) {
      const m = await duel(a, b);
      expect(m.vote.ranked).toBe(true);
      expect(m.matched.ranked).toBe(true);
      expect(a.welcome!.ranked).toBe(true);
      await lose(b, a);
      last = m.id;
      const g = (await mine(a, m.id)).gains;
      expect(g.rank).toMatchObject({ ladder: 'sword', won: true, placed: i, by: null });
    }
    const [x, y] = [(await mine(a, last)), (await mine(b, last))];
    expect(TIER_NAMES[x.mine.tiers.sword.tier]).toBe('LT3');
    expect(TIER_NAMES[y.mine.tiers.sword.tier]).toBe('LT5');
    expect(x.mine.tiers.sword).not.toHaveProperty('r'); // the rating stays hidden
    expect(JSON.stringify(x)).not.toMatch(/"r":/);
    expect(x.gains.coins.find((c: any) => c.why === 'Tier LT3').n).toBe(EARN.tier.coins + 4 * EARN.tier.more);
    expect(x.gains.goals).toEqual(expect.arrayContaining(['tier:1', 'tier:5']));
    // The items of the tier can be worn at once, and the lobby shows the tiers.
    const me = (await call('/api/me', a.token)).j.user;
    expect(tierIn(me.t, 'sword')).toBe(4);
    expect(me.stats.tier).toBe(5);
    const c = await Player.make('r');
    const hello = c.log.find((m) => m.t === 'presence' || m.t === 'hello') ?? (await c.see((m) => m.t === 'presence'));
    expect(hello.online.find((o: any) => o.username === a.name)?.t).toBe('4------');
    c.bye();
  }, 90_000);

  it('the rankings list them in order, with points, and their cards say so', async () => {
    const r = (await call('/api/ranks', a.token)).j.ranks, at = (p: Player) => r.rows.findIndex((x: any) => x.username === p.name);
    expect(at(a)).toBeGreaterThanOrEqual(0);
    expect(at(a)).toBeLessThan(at(b));
    expect(r.rows[at(a)]).toMatchObject({ points: 6, t: '4------', p: '4------' });
    expect(r.order.sword.indexOf(at(a))).toBeLessThan(r.order.sword.indexOf(at(b)));
    expect(Object.keys(r.order).sort()).toEqual([...LADDERS].sort());
    expect(JSON.stringify(r)).not.toMatch(/rating|"r":/);
    const card = (await b.social('card', { username: a.name })).j.card;
    expect(card).toMatchObject({ points: 6, t: '4------' });
    expect(card.place).toBeGreaterThan(0);
    expect((await call('/api/history', a.token)).j.rows[0].rank).toMatchObject({ l: 'sword', by: null, t: 4 });
    expect((await call('/api/stats', a.token)).j.rows.length).toBe(5);
  });

  it('a casual duel, a casual kit and a custom one change no tier', async () => {
    const before = (await mine(a)).mine.tiers;
    const m = await duel(a, b, { ranked: false });
    expect(m.matched.ranked).toBeUndefined();
    await lose(b, a);
    expect((await mine(a, m.id)).gains.rank).toBeUndefined();
    expect((await mine(a)).mine.tiers).toEqual(before);
    // Ranked with only casual kits ticked: they look for Sword.
    a.log = [];
    a.send({ t: 'queue', kits: ['trident', 'sumo'], modes: ['duel'], ranked: true });
    const p = await a.see((x) => x.t === 'presence' && x.online.find((o: any) => o.username === a.name)?.state === 'queue');
    const mineIn = p.online.find((o: any) => o.username === a.name);
    expect(mineIn).toMatchObject({ kit: 'sword', ranked: true });
    // Somebody who looks for a casual duel in the same kit is not a match.
    b.log = [];
    b.send({ t: 'queue', kits: ['sword'], modes: ['duel'] });
    await b.quiet((x) => x.t === 'vote', 600);
    a.send({ t: 'cancel' });
    b.send({ t: 'cancel' });
  }, 40_000);

  it('after ten ranked duels in a day with the same person, no more count', async () => {
    // Five were played above.
    for (let i = 6; i <= 11; i++) {
      const m = await duel(a, b);
      await lose(i % 2 ? a : b, i % 2 ? b : a);
      const rank = (await mine(a, m.id)).gains.rank;
      expect(!!rank.same, `duel ${i}`).toBe(i > 10);
      if (i > 10) expect(rank.by).toBe(0);
      else expect(rank.by).not.toBe(0);
    }
  }, 90_000);
});

describe('coins, quests and the shop', () => {
  const bot = (p: Player, o: object = {}) => call('/api/bot-result', p.token, {
    id: Math.random().toString(36).slice(2, 12), level: 1, botName: 'Torrent', kit: 'trident', map: 'moonfall', won: true, score: [3, 1], durationS: 80,
    stats: { swings: 60, hits: 40, damageDealt: 90, damageTaken: 40, crits: 10, longestCombo: 5, sprintHits: 12, blocked: 9, broken: 2, smashes: 3, arrows: 8, blasts: 1 }, ...o,
  });

  it('a new player has quests and no coins, a bot duel pays, and the answer says what', async () => {
    const p = await Player.make('c', false);
    const x = (await mine(p)).mine;
    expect(x).toMatchObject({ coins: 0, xp: 0, sp: 0, rung: 0 });
    expect(x.quests.length).toBe(6);
    const g = (await bot(p)).j.gains;
    expect(g.coins.find((c: any) => c.why === 'Victory').n).toBe(EARN.bots.win.coins);
    const y = (await mine(p)).mine;
    expect(y.coins).toBe(g.coins.reduce((n: number, c: any) => n + c.n, 0));
    expect(y.xp).toBe(g.xpNow);
    expect(y.race.points).toBe(y.sp);
    // One swap a day.
    const q = y.quests.find((z: any) => !z.week && !z.done);
    const s = await act(p, 'swap', { id: q.id, on: q.on });
    expect(s.status).toBe(200);
    expect(s.j.mine.quests.some((z: any) => z.id === q.id && z.on === q.on && !z.week)).toBe(false);
    expect((await act(p, 'swap', { id: s.j.mine.quests.find((z: any) => !z.week && !z.done).id, on: q.on })).status).toBe(409);
  });

  it("the event, the boss and the ladder count only as what they are, and only once", async () => {
    const p = await Player.make('c', false), now = Date.now(), e = eventAt(now), boss = bossAt(now), first = LADDER[0]!;
    const ev = await bot(p, { special: { kind: 'daily', id: e.id }, kit: e.kit });
    expect(ev.j.gains.coins.map((c: any) => c.why)).toEqual(expect.arrayContaining(["Today's event", "Today's event won"]));
    expect((await bot(p, { special: { kind: 'daily', id: DAY_EVENTS.find((x) => x.id !== e.id && x.id !== eventAt(now - 1_800_000).id)!.id } })).status).toBe(409);
    const b1 = await bot(p, { special: { kind: 'boss', id: boss.id }, botName: boss.name, kit: 'custom' });
    expect(b1.j.gains.boss).toBe(true);
    expect((await bot(p, { special: { kind: 'boss', id: boss.id }, botName: boss.name })).j.gains.boss).toBeUndefined();
    expect((await bot(p, { special: { kind: 'ladder', rung: 1 }, botName: 'Somebody', kit: first.kit })).status).toBe(400);
    expect((await bot(p, { special: { kind: 'ladder', rung: 2 }, botName: LADDER[1]!.name, kit: LADDER[1]!.kit })).j.gains.rung).toBeUndefined();
    expect((await bot(p, { special: { kind: 'ladder', rung: 1 }, botName: first.name, kit: first.kit })).j.gains.rung).toBe(1);
    const x = (await mine(p)).mine;
    expect(x).toMatchObject({ boss: true, event: 2, rung: 1 });
    // Events are in the history with their name, and the changed rules are in nobody's record.
    const rows = (await call('/api/history', p.token)).j.rows;
    expect(rows.find((r: any) => r.event === e.name)).toMatchObject({ counts: false });
    expect((await call('/api/me', p.token)).j.user.stats.botWins).toBe(2);
  });

  it('a custom duel between people with today\'s rules counts as the event', async () => {
    const [x, y] = [await Player.make('c'), await Player.make('c')], e = eventAt(Date.now());
    expect((await x.social('request', { username: y.name })).status).toBe(200);
    expect((await y.social('accept', { username: x.name })).status).toBe(200);
    x.send({ t: 'invite', kind: 'challenge', to: y.name, setup: { kit: e.kit, map: e.map, rules: eventRules(e) } });
    const inv = await y.see((m) => m.t === 'invite' || (m.t === 'invites' && m.list?.length));
    y.send({ t: 'answer', id: inv.invite?.id ?? inv.list?.[0]?.id ?? inv.id, yes: true });
    const m = await x.see((q) => q.t === 'matched');
    await Promise.all([x.join(m.matchId), y.join(m.matchId)]);
    await sleep(15_500); // shorter ones pay nothing
    x.walk();
    y.raw(C2S.Leave);
    await x.see((q) => q.t === 'gains');
    const g = (await mine(x, m.matchId)).gains;
    expect(g.rank).toBeUndefined();
    expect(g.less === 'idle' || g.coins.some((c: any) => c.why === "Today's event")).toBe(true);
    x.bye(); y.bye();
  }, 60_000);

  it('the shop: not without coins, not twice, not a reward of this season, and never something that is not for sale', async () => {
    const p = await Player.make('c', false), cheap = CATALOG.filter((c) => c.unlock?.by === 'coins').sort((a, b) => a.unlock!.price! - b.unlock!.price!)[0]!, key = `${cheap.cat}:${cheap.id}`;
    expect((await act(p, 'buy', { item: key })).status).toBe(409);
    for (let i = 0; i < 14; i++) await bot(p);
    const had = (await mine(p)).mine.coins;
    expect(had).toBeGreaterThan(cheap.unlock!.price!);
    const r = await act(p, 'buy', { item: key });
    expect(r.status).toBe(200);
    expect(r.j.coins).toBe(had - cheap.unlock!.price!);
    expect(r.j.user.items.got).toContain(key);
    expect((await act(p, 'buy', { item: key })).status).toBe(409);
    const step = themeOf(seasonAt(Date.now())).steps.find((s) => 'item' in s) as { item: string };
    expect((await act(p, 'buy', { item: step.item })).j.error).toMatch(/this season/);
    for (const item of ['title:champion', 'skin:s1', 'nothing:here', '']) expect((await act(p, 'buy', { item })).status, item).toBe(400);
    expect((await mine(p)).mine.coins).toBe(had - cheap.unlock!.price!);
  }, 30_000);

  it('bots pay only so much a day', async () => {
    const p = await Player.make('c', false);
    let n = 0;
    for (let i = 0; i < 20; i++) n += (await bot(p)).j.gains.coins.find((c: any) => c.why === 'Victory')?.n ?? 0;
    expect(n).toBe(120);
  }, 30_000);
});

describe('the owner', () => {
  it('gives and takes coins, sets and resets tiers; nobody else can', async (t) => {
    const p = await Player.make('c'), boss = await localOwner();
    for (const action of ['coins', 'tier']) expect((await p.owner(action, { username: p.name, n: 1000, ladder: 'sword', tier: 9 })).status).toBe(403);
    if (!boss) return t.skip();
    expect((await boss.owner('coins', { username: p.name, n: 500 })).j.player.progress.coins).toBe(500);
    expect(await p.see((m) => m.t === 'coins')).toMatchObject({ n: 500, coins: 500 });
    expect((await boss.owner('coins', { username: p.name, n: -9000 })).j.player.progress.coins).toBe(0);
    expect((await boss.owner('coins', { username: p.name, n: 0 })).status).toBe(400);
    const set = await boss.owner('tier', { username: p.name, ladder: 'uhc', tier: 9 });
    expect(set.j.player.progress.tiers.uhc).toMatchObject({ tier: 9, name: 'HT1' });
    expect((await call('/api/me', p.token)).j.user).toMatchObject({ t: '---9---', stats: { tier: 10 } });
    expect((await boss.owner('tier', { username: p.name, ladder: 'uhc', tier: -1 })).status).toBe(200);
    expect((await call('/api/me', p.token)).j.user.t).toBeUndefined();
    expect((await boss.owner('tier', { username: p.name, ladder: 'trident', tier: 3 })).status).toBe(400);
    const log = (await boss.owner('log')).j.log.map((l: any) => l.kind);
    expect(log).toEqual(expect.arrayContaining(['owner-coins', 'owner-tier']));
    p.bye();
  });
});
