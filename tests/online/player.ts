/** A test player: an account, its lobby connection and its duel connection, for tests/online/social.test.ts. */
import { expect } from 'vitest';
import { PROTOCOL_VERSION } from '../../shared/src/config/game.ts';
import { IDLE } from '../../shared/src/sim/duel.ts';
import { C2S, Reader, S2C, Writer, jsonMsg, readJson, readSnap, writeInputs, type Snapshot, type Welcome } from '../../shared/src/net/protocol.ts';

export const BASE = process.env.BASE ?? 'http://127.0.0.1:8790';
const WS = BASE.replace(/^http/, 'ws');

export async function call(path: string, token = '', body?: unknown): Promise<{ status: number; j: Record<string, any> }> {
  const res = await fetch(BASE + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, j: (await res.json()) as Record<string, any> };
}

export class Player {
  ws!: WebSocket;
  duel: WebSocket | null = null;
  log: Record<string, any>[] = [];
  game: { type: number; j?: any; snap?: Snapshot }[] = [];
  closed: { code: number; reason: string } | null = null;
  /** The same connection as `duel`, for tests of bigger matches. */
  get match(): WebSocket | null {
    return this.duel;
  }
  gameClosed: { code: number; reason: string } | null = null;
  constructor(readonly name: string, readonly password: string, readonly token: string) {}

  static async make(prefix = 's', online = true): Promise<Player> {
    const username = `${prefix}_${Math.random().toString(36).slice(2, 9)}`, password = `test-${Math.random().toString(36).slice(2)}-pw`;
    const r = await call('/api/register', '', { username, password });
    expect(r.status, JSON.stringify(r.j)).toBe(200);
    const p = new Player(username, password, r.j.token);
    if (online) await p.connect();
    return p;
  }

  private async open(path: string): Promise<WebSocket> {
    const t = (await call('/api/ticket', this.token, {})).j.ticket;
    const ws = new WebSocket(`${WS}${path}?ticket=${t}&v=${PROTOCOL_VERSION}`);
    ws.binaryType = 'arraybuffer';
    return ws;
  }
  async connect(): Promise<Record<string, any>> {
    this.closed = null;
    this.ws = await this.open('/ws/lobby');
    this.ws.addEventListener('message', (e) => this.log.push(JSON.parse(String(e.data))));
    this.ws.addEventListener('close', (e) => (this.closed = { code: e.code, reason: e.reason }));
    return this.see((m) => m.t === 'hello', true);
  }
  send(m: object): void {
    this.ws.send(JSON.stringify(m));
  }
  /** Wait for a lobby message; `take` removes it and everything before it. */
  async see(pick: (m: Record<string, any>) => boolean, take = true, ms = 8000): Promise<Record<string, any>> {
    const end = Date.now() + ms;
    for (;;) {
      const i = this.log.findIndex(pick);
      if (i >= 0) {
        const m = this.log[i]!;
        if (take) this.log.splice(0, i + 1);
        return m;
      }
      if (Date.now() > end) throw new Error(`${this.name}: nothing matched; last: ${this.log.slice(-4).map((m) => JSON.stringify(m).slice(0, 200)).join(' | ')}`);
      await sleep(20);
    }
  }
  /** Nothing like this arrives for a moment. */
  async quiet(pick: (m: Record<string, any>) => boolean, ms = 500): Promise<void> {
    await sleep(ms);
    expect(this.log.filter(pick)).toEqual([]);
  }
  social(action: string, body: object = {}) {
    return call(`/api/social/${action}`, this.token, body);
  }
  owner(action: string, body: object = {}) {
    return call(`/api/owner/${action}`, this.token, body);
  }

  async join(matchId: string): Promise<any> {
    this.game = [];
    this.gameClosed = null;
    this.duel = await this.open(`/ws/match/${matchId}`);
    this.duel.addEventListener('message', (e) => {
      const r = new Reader(e.data as ArrayBuffer), type = r.u8();
      this.game.push(type === S2C.Snap ? { type, snap: readSnap(r) } : type === S2C.Pong ? { type } : { type, j: readJson(r) });
    });
    this.duel.addEventListener('close', (e) => (this.gameClosed = { code: e.code, reason: e.reason }));
    return (this.welcome = (await this.play((m) => m.type === S2C.Welcome)).j as Welcome);
  }
  /** What the match said when this player joined it last. */
  welcome: Welcome | null = null;
  /** Wait for a state of the match like this. */
  async snapshot(pick: (s: Snapshot) => boolean, ms = 12000): Promise<Snapshot> {
    return (await this.play((m) => !!m.snap && pick(m.snap), ms)).snap!;
  }
  async play(pick: (m: { type: number; j?: any; snap?: Snapshot }) => boolean, ms = 12000): Promise<{ type: number; j?: any; snap?: Snapshot }> {
    const end = Date.now() + ms;
    for (;;) {
      const m = this.game.find(pick);
      if (m) return m;
      if (this.gameClosed) throw new Error(`${this.name}: duel closed ${this.gameClosed.code} ${this.gameClosed.reason}`);
      if (Date.now() > end) throw new Error(`${this.name}: nothing matched in the duel`);
      await sleep(20);
    }
  }
  get snap(): Snapshot | undefined {
    return this.game.findLast((m) => m.snap)?.snap;
  }
  mod(cmd: object): void {
    this.duel!.send(jsonMsg(C2S.Mod, cmd));
  }
  raw(type: number, byte?: number): void {
    const w = new Writer(8).u8(type);
    if (byte !== undefined) w.u8(byte);
    this.duel!.send(w.done());
  }
  /** Walk forward for a second. */
  walk(): void {
    let seq = 1;
    const t = setInterval(() => {
      if (seq > 20 || this.duel?.readyState !== 1) return clearInterval(t);
      this.duel.send(writeInputs([{ ...IDLE, forward: 1, seq: seq++ }]));
    }, 50);
  }
  bye(): void {
    this.duel?.close();
    this.ws?.close();
  }
}
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
