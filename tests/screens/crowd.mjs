/**
 * Pretend players for the screen tests of stage 5: an account on the test server with its lobby connection, so one page
 * can have friends online, get messages, invites and challenges. Only for the test server on this computer.
 */
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { PROTOCOL_VERSION } from '../../shared/src/config/game.ts';
import { IDLE } from '../../shared/src/sim/state.ts';
import { C2S, Reader, S2C, Writer, jsonMsg, readJson, readSnap, writeInputs } from '../../shared/src/net/protocol.ts';

export const API = process.env.API ?? 'http://127.0.0.1:8790', APP = process.env.APP ?? 'http://127.0.0.1:5190';
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) throw new Error('These tests make accounts: only on the test server of this computer.');
export const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const PASSWORD = 'screens-test-pass';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function call(method, path, token, body) {
  const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${j.error ?? ''}`);
  return j;
}

export class Person {
  log = [];
  static async make(nick, o = {}) {
    const p = new Person();
    p.nick = nick;
    p.username = `${nick.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}_${Math.random().toString(36).slice(2, 8)}`;
    p.token = (await call('POST', '/api/register', '', { username: p.username, password: PASSWORD })).token;
    await call('POST', '/api/nickname', p.token, { nick });
    await call('PUT', '/api/settings', p.token, { settings: { setupDone: true, skin: 's1', ...o } });
    return p;
  }
  async connect() {
    const { ticket } = await call('POST', '/api/ticket', this.token, {});
    this.ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws/lobby?ticket=${encodeURIComponent(ticket)}&v=${PROTOCOL_VERSION}`);
    this.ws.addEventListener('message', (e) => { if (typeof e.data === 'string' && e.data !== 'pong') this.log.push(JSON.parse(e.data)); });
    await this.see((m) => m.t === 'hello');
    return this;
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  async see(pick, ms = 8000) {
    const end = Date.now() + ms;
    for (;;) {
      const i = this.log.findIndex(pick);
      if (i >= 0) return this.log.splice(0, i + 1).at(-1);
      if (Date.now() > end) throw new Error(`${this.nick} saw nothing like it; last: ${this.log.slice(-3).map((m) => JSON.stringify(m).slice(0, 160)).join(' | ')}`);
      await sleep(25);
    }
  }
  social(action, body = {}) { return call('POST', `/api/social/${action}`, this.token, body); }
  async friend(o) {
    await this.social('request', { username: o.username });
    await o.social('accept', { username: this.username });
  }
  /**
   * Into a duel. `fight`: walk up to the other player and swing; otherwise stand still. What arrives: `welcome`, `snap`
   * (the newest), and `game` (everything else, as { type, j }).
   */
  async duel(matchId, { fight = false } = {}) {
    const { ticket } = await call('POST', '/api/ticket', this.token, {});
    this.leaveDuel();
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws/match/${matchId}?ticket=${encodeURIComponent(ticket)}&v=${PROTOCOL_VERSION}`);
    ws.binaryType = 'arraybuffer';
    Object.assign(this, { game: [], snap: null, welcome: null, fighting: fight, gws: ws });
    let seq = 0, wait = 0, stuck = 0, last = { x: 0, z: 0 };
    ws.addEventListener('message', (e) => {
      const r = new Reader(e.data), type = r.u8();
      if (type === S2C.Snap) this.snap = readSnap(r);
      else if (type !== S2C.Pong) {
        const j = readJson(r);
        if (type === S2C.Welcome) this.welcome = j;
        else this.game.push({ type, j });
      }
    });
    this.timer = setInterval(() => {
      if (ws.readyState !== 1 || !this.snap || this.welcome?.you < 0) return;
      const me = this.snap.players[this.welcome.you], sides = this.welcome.sides ?? [0, 1], them = this.snap.players.find((p, i) => sides[i] !== sides[this.welcome.you] && p.alive) ?? this.snap.players[sides.findIndex((s) => s !== sides[this.welcome.you])];
      const dx = them.x - me.x, dz = them.z - me.z, d = Math.hypot(dx, dz), yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
      const swing = this.fighting && this.snap.phase === 'fight' && d < 2.8 && --wait <= 0;
      if (swing) wait = 14;
      const pitch = (-Math.atan2(them.y - me.y, Math.max(0.1, d)) * 180) / Math.PI + 8;
      // A block in the way: jump, and walk around it when that does not help.
      stuck = this.fighting && d > 2 && Math.hypot(me.x - last.x, me.z - last.z) < 0.03 ? stuck + 1 : Math.max(0, stuck - 0.25);
      last = { x: me.x, z: me.z };
      ws.send(writeInputs([{ ...IDLE, seq: ++seq, yaw, pitch, forward: this.fighting && d > 2 ? 1 : 0, strafe: stuck > 12 ? 1 : 0, sprintKey: this.fighting, jump: stuck > 1, attack: swing, target: swing ? 1 - this.welcome.you : -1, viewTick: this.snap.tick }]));
    }, 50);
    await this.until(() => this.welcome);
    return this;
  }
  async until(f, ms = 8000) {
    for (const end = Date.now() + ms; !f(); await sleep(25)) if (Date.now() > end) throw new Error(`${this.nick}: ${f} did not happen`);
  }
  react(i) { this.gws.send(new Writer(4).u8(C2S.React).u8(i).done()); }
  rematch() { this.gws.send(new Writer(4).u8(C2S.Rematch).done()); }
  mod(cmd) { this.gws.send(jsonMsg(C2S.Mod, cmd)); }
  leaveDuel() {
    clearInterval(this.timer);
    this.gws?.close();
    this.gws = null;
  }
  close() {
    this.leaveDuel();
    this.ws?.close();
  }
}

/**
 * The owner of the test server. A code works for one account only, so this keeps using the account that has it; the
 * first time (or on a new test database) it puts a new random code into server/.dev.vars and enters that. The code is
 * never printed.
 */
export async function theOwner(nick = 'Kestrel', o = {}) {
  const here = new URL('./out/', import.meta.url), keep = new URL('owner.json', here), vars = new URL('../../server/.dev.vars', import.meta.url);
  const p = new Person();
  p.nick = nick;
  try {
    p.username = JSON.parse(readFileSync(keep, 'utf8')).username;
    p.token = (await call('POST', '/api/login', '', { username: p.username, password: PASSWORD })).token;
    if (!(await call('GET', '/api/me', p.token)).user.owner) throw new Error('not the owner any more');
  } catch {
    const q = await Person.make(nick, o), code = randomBytes(18).toString('hex');
    Object.assign(p, { username: q.username, token: q.token });
    writeFileSync(vars, `${readFileSync(vars, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('OWNER_CODE=')).join('\n')}\nOWNER_CODE=${code}\n`);
    const conf = new URL('../../server/wrangler.jsonc', import.meta.url);
    utimesSync(conf, new Date(), new Date()); // the test server reads its values again when this file is touched
    for (let i = 0; ; i++) {
      await sleep(4000);
      try { await call('POST', '/api/owner/claim', p.token, { code }); break; } catch (e) { if (i > 2) throw e; }
    }
    mkdirSync(here, { recursive: true });
    writeFileSync(keep, JSON.stringify({ username: p.username }));
  }
  // The server lets a name change only a few times an hour.
  if ((await call('GET', '/api/me', p.token)).user.nick !== nick) await call('POST', '/api/nickname', p.token, { nick });
  await call('PUT', '/api/settings', p.token, { settings: { setupDone: true, skin: 's2', ...o } });
  return p;
}

/** A page of the game with this player logged in, on Home. */
export async function openPage(browser, person, view = { width: 1366, height: 768 }) {
  const page = await browser.newPage({ viewport: view });
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && page.problems.push(m.text()));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), person.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp?.nav.id === 'home' && window.__pvp.lobby.connected, null, { timeout: 30000 });
  return page;
}
export const go = (page, id, params = {}) => page.evaluate(([i, q]) => window.__pvp.nav.go(i, q), [id, params]);
