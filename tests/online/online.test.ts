/**
 * Online tests against a running server (local `wrangler dev` or the deployed Worker):
 *   BASE=http://127.0.0.1:8790 npx vitest run --config vitest.online.config.ts
 * Accounts, recovery, rate limits, the lobby queue, a full first-to-3 duel between two socket clients driven by the
 * bot AI, reconnecting mid-match, forfeits, and sockets that must be refused.
 */
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, NET } from '../../shared/src/config/game.ts';
import { MAPS, cloudstep } from '../../shared/src/world/maps.ts';
import { Duel, IDLE, type DuelEvent, type DuelInput } from '../../shared/src/sim/duel.ts';
import { Bot } from '../../shared/src/bot/bot.ts';
import {
  C2S, S2C, Reader, Writer, readJson, readSnap, writeInputs, type InfoMsg, type SeqInput, type Welcome,
} from '../../shared/src/net/protocol.ts';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8790';
const WS = BASE.replace(/^http/, 'ws');
const uid = () => Math.random().toString(36).slice(2, 8);

async function call(path: string, opts: { method?: string; token?: string; body?: unknown } = {}): Promise<{ status: number; j: Record<string, any> }> {
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, j: (await res.json()) as Record<string, any> };
}

async function newUser(prefix = 'p'): Promise<{ username: string; password: string; token: string; codes: string[]; id: number }> {
  const username = `${prefix}_${uid()}`, password = `pw-${uid()}-long`;
  const r = await call('/api/register', { body: { username, password } });
  expect(r.status).toBe(200);
  return { username, password, token: r.j.token, codes: r.j.recoveryCodes, id: r.j.user.id };
}

async function ticket(token: string): Promise<string> {
  const r = await call('/api/ticket', { method: 'POST', token });
  expect(r.j.ok).toBe(true);
  return r.j.ticket;
}

/** Every message is kept from the moment the socket opens, so nothing is missed before a listener is attached. */
const buffers = new WeakMap<WebSocket, unknown[]>();
function open(url: string): Promise<WebSocket> {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    const buf: unknown[] = [];
    buffers.set(ws, buf);
    ws.addEventListener('message', (e) => buf.push(e.data));
    ws.onopen = () => res(ws);
    ws.onerror = (e) => rej(e);
  });
}

function closed(ws: WebSocket): Promise<{ code: number; reason: string }> {
  return new Promise((res) => ws.addEventListener('close', (e) => res({ code: e.code, reason: e.reason })));
}

function waitFor<T>(ws: WebSocket, pick: (d: any) => T | undefined, ms = 15000): Promise<T> {
  const buf = buffers.get(ws) ?? [];
  for (let i = 0; i < buf.length; i++) {
    const v = pick(buf[i]);
    if (v !== undefined) {
      buf.splice(0, i + 1);
      return Promise.resolve(v);
    }
  }
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), ms);
    const h = (e: MessageEvent) => {
      const v = pick(e.data);
      if (v !== undefined) {
        clearTimeout(t);
        ws.removeEventListener('message', h);
        res(v);
      }
    };
    ws.addEventListener('message', h);
  });
}

const lobbyMsg = (t: string) => (d: any) => {
  if (typeof d !== 'string') return undefined;
  const m = JSON.parse(d);
  return m.t === t ? m : undefined;
};

/** A socket client that plays with the shared bot AI, predicting nothing: enough to drive a real match. */
class BotClient {
  ws!: WebSocket;
  local = new Duel(cloudstep(), 'sword');
  bot: Bot;
  you = -1;
  seq = 0;
  pending: SeqInput[] = [];
  result: InfoMsg['result'] | null = null;
  infos: InfoMsg[] = [];
  events: DuelEvent[] = [];
  /** Changes the bot's input before it is sent (a test that needs a certain play). */
  script: ((inp: DuelInput) => DuelInput) | null = null;
  snaps = 0;
  timer: ReturnType<typeof setInterval> | null = null;
  constructor(readonly level: number, readonly seed: number) {
    this.bot = new Bot(0, level, seed);
  }
  async connect(token: string, matchId: string): Promise<Welcome> {
    this.ws = await open(`${WS}/ws/match/${matchId}?ticket=${await ticket(token)}&v=${PROTOCOL_VERSION}`);
    const welcome = waitFor(this.ws, (d) => (d instanceof ArrayBuffer && new Uint8Array(d)[0] === S2C.Welcome ? readJson<Welcome>(new Reader(d).skip()) : undefined));
    for (const d of buffers.get(this.ws) ?? []) this.onMsg(d);
    this.ws.addEventListener('message', (e) => this.onMsg(e.data));
    const w = await welcome;
    this.you = w.you;
    // The bot plans on the match's own map (Quick Duel picks one of the open arenas).
    this.local = new Duel((MAPS[w.map] ?? cloudstep)(), w.kits);
    this.bot = new Bot(w.you, this.level, this.seed + w.you);
    return w;
  }
  onMsg(d: unknown): void {
    if (!(d instanceof ArrayBuffer)) return;
    const r = new Reader(d);
    const t = r.u8();
    if (t === S2C.Snap) {
      const s = readSnap(r, 'iron');
      this.snaps++;
      this.local.applySnapshot(s);
    } else if (t === S2C.Events) {
      this.events.push(...readJson<DuelEvent[]>(r));
    } else if (t === S2C.Info) {
      const m = readJson<InfoMsg>(r);
      this.infos.push(m);
      if (m.kind === 'result') this.result = m.result!;
    }
  }
  play(): void {
    this.timer = setInterval(() => {
      if (this.ws.readyState !== WebSocket.OPEN || this.result) return;
      for (let k = 0; k < NET.inputBatchTicks; k++) {
        const inp = this.script ? this.script(this.bot.think(this.local)) : this.bot.think(this.local);
        this.pending.push({ ...inp, seq: ++this.seq });
      }
      this.ws.send(writeInputs(this.pending));
      this.pending = [];
    }, 100);
  }
  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }
}

describe('accounts', () => {
  it('register, log in, wrong password, me, nickname, settings, devices', async () => {
    const u = await newUser('acc');
    expect(u.codes).toHaveLength(8);
    const dup = await call('/api/register', { body: { username: u.username.toUpperCase(), password: 'another-password' } });
    expect(dup.status).toBe(409);
    const bad = await call('/api/register', { body: { username: 'x', password: 'short' } });
    expect(bad.status).toBe(400);
    const wrong = await call('/api/login', { body: { username: u.username, password: 'nope-nope-nope' } });
    expect(wrong.status).toBe(401);
    const login = await call('/api/login', { body: { username: u.username, password: u.password } });
    expect(login.j.ok).toBe(true);
    const me = await call('/api/me', { token: login.j.token });
    expect(me.j.user.username).toBe(u.username);
    const nick = await call('/api/nickname', { token: u.token, body: { nick: 'Sky Duelist' } });
    expect(nick.j.user.nick).toBe('Sky Duelist');
    expect(nick.j.user.username).toBe(u.username);
    await call('/api/settings', { method: 'PUT', token: u.token, body: { settings: { sens: 0.7, preset: 'trackpad' } } });
    expect((await call('/api/me', { token: u.token })).j.settings).toEqual({ sens: 0.7, preset: 'trackpad' });
    const dev = await call('/api/devices', { token: u.token });
    expect(dev.j.devices.length).toBe(2);
    expect(dev.j.devices.filter((d: any) => d.current)).toHaveLength(1);
    const other = await call('/api/devices/logout-others', { method: 'POST', token: u.token });
    expect(other.j.count).toBe(1);
    expect((await call('/api/me', { token: login.j.token })).status).toBe(401);
  });

  it('locks a username after 6 wrong passwords', async () => {
    const u = await newUser('lock');
    for (let i = 0; i < 6; i++) await call('/api/login', { body: { username: u.username, password: `wrong-${i}-xxxx` } });
    const r = await call('/api/login', { body: { username: u.username, password: u.password } });
    expect(r.status).toBe(429);
    expect(r.j.error).toMatch(/Wait/);
  });

  it('change password logs out other devices; recovery code works once', async () => {
    const u = await newUser('rec');
    const second = await call('/api/login', { body: { username: u.username, password: u.password } });
    const ch = await call('/api/password', { token: u.token, body: { old: u.password, new: 'brand-new-pass' } });
    expect(ch.j.ok).toBe(true);
    expect((await call('/api/me', { token: second.j.token })).status).toBe(401);
    expect((await call('/api/me', { token: u.token })).status).toBe(200);
    const rec = await call('/api/recover/code', { body: { username: u.username, code: u.codes[0]!.toLowerCase(), password: 'after-recovery-1' } });
    expect(rec.j.ok).toBe(true);
    expect(rec.j.codesLeft).toBe(7);
    expect((await call('/api/me', { token: u.token })).status).toBe(401);
    const again = await call('/api/recover/code', { body: { username: u.username, code: u.codes[0], password: 'after-recovery-2' } });
    expect(again.status).toBe(401);
    expect((await call('/api/login', { body: { username: u.username, password: 'after-recovery-1' } })).j.ok).toBe(true);
  });

  it('security questions recover the account; wrong answers do not', async () => {
    const u = await newUser('sq');
    const set = await call('/api/security-questions', { token: u.token, body: { password: u.password, questions: [{ q: 1, a: 'Ember Wing' }, { q: 3, a: '48213' }] } });
    expect(set.j.ok).toBe(true);
    const qs = await call(`/api/recover/questions?username=${u.username}`);
    expect(qs.j.questions).toEqual([1, 3]);
    const no = await call('/api/recover/questions', { body: { username: u.username, answers: ['ember wing', '00000'], password: 'new-pass-sq-1' } });
    expect(no.status).toBe(401);
    const yes = await call('/api/recover/questions', { body: { username: u.username, answers: ['  EMBER-wing ', '48213'], password: 'new-pass-sq-1' } });
    expect(yes.j.ok).toBe(true);
  });

  it('delete account needs the password and frees nothing personal', async () => {
    const u = await newUser('del');
    expect((await call('/api/account/delete', { token: u.token, body: { password: 'wrong-wrong' } })).status).toBe(401);
    expect((await call('/api/account/delete', { token: u.token, body: { password: u.password } })).j.ok).toBe(true);
    expect((await call('/api/login', { body: { username: u.username, password: u.password } })).status).toBe(401);
  });
});

describe('sockets', () => {
  it('refuses an old client version and a bad ticket', async () => {
    const u = await newUser('sock');
    const a = await open(`${WS}/ws/lobby?ticket=${await ticket(u.token)}&v=1`);
    expect((await closed(a)).code).toBe(4001);
    const b = await open(`${WS}/ws/lobby?ticket=nope&v=${PROTOCOL_VERSION}`);
    expect((await closed(b)).code).toBe(4401);
  });
});

async function queuePair(kit = 'sword'): Promise<{ a: Awaited<ReturnType<typeof newUser>>; b: Awaited<ReturnType<typeof newUser>>; matchId: string; la: WebSocket; lb: WebSocket }> {
  const a = await newUser('duel'), b = await newUser('duel');
  const la = await open(`${WS}/ws/lobby?ticket=${await ticket(a.token)}&v=${PROTOCOL_VERSION}`);
  const lb = await open(`${WS}/ws/lobby?ticket=${await ticket(b.token)}&v=${PROTOCOL_VERSION}`);
  await waitFor(la, lobbyMsg('hello'));
  await waitFor(lb, lobbyMsg('hello'));
  const ma = waitFor(la, lobbyMsg('matched'));
  const mb = waitFor(lb, lobbyMsg('matched'));
  la.send(JSON.stringify({ t: 'queue', kit }));
  await new Promise((r) => setTimeout(r, 300));
  lb.send(JSON.stringify({ t: 'queue', kit }));
  const [x, y] = await Promise.all([ma, mb]);
  expect(x.matchId).toBe(y.matchId);
  expect(x.opponent.username).toBe(b.username);
  return { a, b, matchId: x.matchId, la, lb };
}

describe('online duel', () => {
  it('two clients play a full first-to-3 duel with the right score; history and feed record it', async () => {
    const { a, b, matchId, la, lb } = await queuePair();
    const feed = waitFor(la, lobbyMsg('feed'), 400_000);
    const ca = new BotClient(2, 1), cb = new BotClient(2, 2);
    const [wa, wb] = await Promise.all([ca.connect(a.token, matchId), cb.connect(b.token, matchId)]);
    expect(wa.you + wb.you).toBe(1);
    ca.play();
    cb.play();
    const t0 = Date.now();
    let shown = 0;
    while (!(ca.result && cb.result) && Date.now() - t0 < 360_000) {
      await new Promise((r) => setTimeout(r, 500));
      if (Date.now() - t0 > shown + 30_000) {
        shown += 30_000;
        const d = ca.local;
        console.log(`${Math.round((Date.now() - t0) / 1000)} s: round ${d.round} ${d.phase}, score ${d.score.join('-')}, health ${d.players.map((p) => p.health.toFixed(1)).join(' / ')}, snaps ${ca.snaps}, map ${wa.map}`);
      }
    }
    ca.stop();
    cb.stop();
    expect(ca.result).toBeTruthy();
    expect(ca.result).toEqual(cb.result);
    const r = ca.result!;
    expect(Math.max(...r.score)).toBe(3);
    expect(r.score[r.winner]).toBe(3);
    expect(r.forfeit).toBe(false);
    expect(r.stats[0]!.hits + r.stats[1]!.hits).toBeGreaterThan(10);
    expect(ca.snaps).toBeGreaterThan(100);
    const f = await feed;
    expect(f.item.kind).toBe('duel');
    const h = await call('/api/history', { token: a.token });
    expect(h.j.rows[0].id).toBe(matchId);
    expect(h.j.rows[0].bot).toBe(false);
    const me = await call('/api/me', { token: b.token });
    expect(me.j.user.stats.played).toBe(1);
    for (const ws of [la, lb, ca.ws, cb.ws]) ws.close();
  }, 420_000);

  it('a raised shield stops every sword hit from the front', async () => {
    const { a, b, matchId, la, lb } = await queuePair('axe_shield');
    const ca = new BotClient(2, 6), cb = new BotClient(2, 7);
    const [wa, wb] = await Promise.all([ca.connect(a.token, matchId), cb.connect(b.token, matchId)]);
    // A comes over as the bot walks, then swings the sword every 0.8 s (the bot itself would take the axe, which knocks
    // the shield down); B stands still behind the shield and keeps turning toward A.
    const toward = (c: BotClient, from: number, to: number) => {
      const p = c.local.players[from]!, q = c.local.players[to]!, dx = q.x - p.x, dz = q.z - p.z;
      return { far: Math.hypot(dx, q.y - p.y, dz), yaw: (Math.atan2(-dx, dz) * 180) / Math.PI };
    };
    let n = 0;
    ca.script = (i) => {
      const { far, yaw } = toward(ca, wa.you, wb.you);
      if (far > 2.6) return { ...i, slot: 1, use: false, attack: false, attackHeld: false };
      const attack = ++n % 16 === 0;
      return { ...IDLE, slot: 1, yaw, pitch: 10, attack, target: attack ? wb.you : -1, viewTick: ca.local.tick, ahead: 1 };
    };
    cb.script = () => ({ ...IDLE, yaw: toward(cb, wb.you, wa.you).yaw, use: true, viewTick: cb.local.tick });
    ca.play();
    cb.play();
    const of = (t: 'block' | 'hit') => ca.events.filter((e) => e.t === t && e.v === wb.you).length;
    const t0 = Date.now();
    while (of('block') < 8 && Date.now() - t0 < 80_000) await new Promise((r) => setTimeout(r, 250));
    console.log(`${of('block')} blocked, ${of('hit')} got through, ${Math.round((Date.now() - t0) / 1000)} s, map ${wa.map}, ${toward(ca, wa.you, wb.you).far.toFixed(1)} blocks apart`);
    expect(of('block')).toBeGreaterThanOrEqual(8);
    expect(of('hit')).toBe(0);
    ca.stop();
    cb.stop();
    for (const ws of [la, lb, ca.ws, cb.ws]) ws.close();
  }, 100_000);

  it('a dropped player reconnects within 30 s and the match carries on', async () => {
    const { a, b, matchId, la, lb } = await queuePair();
    const ca = new BotClient(1, 3), cb = new BotClient(1, 4);
    await Promise.all([ca.connect(a.token, matchId), cb.connect(b.token, matchId)]);
    ca.play();
    cb.play();
    await new Promise((r) => setTimeout(r, 3000));
    ca.stop();
    ca.ws.close();
    await new Promise((r) => setTimeout(r, 2000));
    expect(cb.infos.some((i) => i.kind === 'opponentLeft')).toBe(true);
    const tickBefore = (ca.local as any).tick as number;
    const ca2 = new BotClient(1, 5);
    const w = await ca2.connect(a.token, matchId);
    expect(w.tick).toBeGreaterThan(tickBefore);
    ca2.play();
    await new Promise((r) => setTimeout(r, 2000));
    expect(ca2.snaps).toBeGreaterThan(20);
    expect(cb.infos.some((i) => i.kind === 'opponentBack')).toBe(true);
    // Leaving on purpose forfeits at once.
    ca2.ws.send(new Writer(4).u8(C2S.Leave).done());
    await new Promise((r) => setTimeout(r, 1500));
    expect(cb.result?.forfeit).toBe(true);
    expect(cb.result?.winner).toBe(1 - ca2.you);
    ca2.stop();
    cb.stop();
    for (const ws of [la, lb, ca2.ws, cb.ws]) ws.close();
  }, 60_000);

  it('a lobby connection that floods messages is closed', async () => {
    const u = await newUser('flood');
    const ws = await open(`${WS}/ws/lobby?ticket=${await ticket(u.token)}&v=${PROTOCOL_VERSION}`);
    await waitFor(ws, lobbyMsg('hello'));
    const cl = closed(ws);
    for (let i = 0; i < 100; i++) ws.send(JSON.stringify({ t: 'cancel' }));
    expect((await cl).code).toBe(4008);
  });

  it('a player who is not in the match only watches it, and an unknown match is refused', async () => {
    const { matchId, la, lb } = await queuePair();
    const c = await newUser('intruder');
    // Watching is open unless a player closed it (stage 5; the privacy rules are tested in social.test.ts).
    const ws = await open(`${WS}/ws/match/${matchId}?ticket=${await ticket(c.token)}&v=${PROTOCOL_VERSION}`);
    const w = await waitFor(ws, (d) => (d instanceof ArrayBuffer && new Uint8Array(d)[0] === S2C.Welcome ? readJson<Welcome>(new Reader(d).skip()) : undefined));
    expect(w.you).toBe(-1);
    ws.close();
    const none = await open(`${WS}/ws/match/no-such-match?ticket=${await ticket(c.token)}&v=${PROTOCOL_VERSION}`);
    expect((await closed(none)).code).toBe(4404);
    la.close();
    lb.close();
  });
});
