/**
 * Pretend players for the screen tests of stage 5: an account on the test server with its lobby connection, so one page
 * can have friends online, get messages, invites and challenges. Only for the test server on this computer.
 */
import { PROTOCOL_VERSION } from '../../shared/src/config/game.ts';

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
  close() { this.ws?.close(); }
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
