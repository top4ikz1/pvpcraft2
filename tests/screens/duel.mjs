/**
 * Plays a whole bot duel in a real browser (development build): clicks to play, waits for the countdown, walks at the
 * bot, aims and swings when charged, until the match ends. Checks the result screen and that the result was saved.
 * Screenshots go to tests/screens/out/duel-*.png. Needs the dev API (8790) and client (5190).
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'duel' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: Number(new URLSearchParams(location.search).get('lvl') ?? 0) }));
await page.waitForTimeout(1500);
await page.click('.gover .resume');
await page.waitForTimeout(400);
const locked = await page.evaluate(() => window.__game.input.locked);
console.log('pointer locked:', locked);
if (!locked) {
  // Headless Chrome may refuse pointer lock; drive the same code path the lock event would.
  await page.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.onLock('locked'); });
}
const t0 = Date.now();
let shot = 0;
let last = '';
while (Date.now() - t0 < 150_000) {
  const st = await page.evaluate(() => {
    const g = window.__game;
    if (!g || window.__pvp.nav.id !== 'game') return { done: true };
    const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
    const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62);
    const dist = Math.hypot(dx, dz);
    g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
    g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
    return { done: false, phase: d.phase, round: d.round, score: d.score, dist, hp: [d.players[0].health, d.players[1].health], ticker: me.attackTicker };
  });
  if (st.done) break;
  const key = `${st.phase} r${st.round} ${st.score}`;
  if (key !== last) { console.log(key, 'hp', st.hp.map((x) => x.toFixed(1)).join('/')); last = key; }
  if (st.phase === 'fight') {
    if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
    if (st.dist < 3.2 && st.ticker >= 12) await page.mouse.down({ button: 'left' }), await page.mouse.up({ button: 'left' });
    if (shot < 3 && st.dist < 3.5 && Date.now() - t0 > 9000 + shot * 4000) await page.screenshot({ path: `tests/screens/out/duel-fight${shot++}.png` });
  } else await page.keyboard.up('KeyW');
  await page.waitForTimeout(50);
}
await page.waitForTimeout(3500);
const screen = await page.evaluate(() => window.__pvp.nav.id);
await page.screenshot({ path: 'tests/screens/out/duel-result.png' });
const hist = await (await fetch(`${API}/api/history`, { headers: { authorization: `Bearer ${user.token}` } })).json();
console.log('ended on screen:', screen);
console.log('history rows:', JSON.stringify(hist.rows?.map((r) => ({ bot: r.bot, won: r.won, score: r.score, acc: r.accuracy }))));
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
if (screen !== 'result' || !hist.rows?.length || errors.length) process.exitCode = 1;
