/**
 * The hotbar and your hearts (owner 2026-12-21: "also rework this menu, it looks too bad and weird"). For every kit, in
 * a bot duel (development build): nine equal slots in one bar centred on the screen, the frame on the held slot, the
 * off-hand slot only while it holds something, keys only on filled slots, no number beside the hearts unless Settings
 * asks for one, ten hearts inside the bar's width, and nothing outside the screen from 1024 to 1920 wide.
 * Saves tests/screens/out/hotbar-<kit>.png (close-up) and hotbar-full-<kit>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/hotbar.mjs [kit]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = new URL('./out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const only = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'hbar' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false }));
const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };

const measure = () => page.evaluate(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
  const seen = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const slots = [...document.querySelectorAll('.hud .bar6 .slot')];
  const me = window.__game.host.self();
  return {
    bar: r(document.querySelector('.hud .bar6')), slots: slots.map(r), held: slots.findIndex((s) => s.classList.contains('on')), slot: me.slot,
    frame: slots.map((s) => getComputedStyle(s, '::after').borderTopWidth !== '0px' && getComputedStyle(s, '::after').content !== 'none'),
    filled: slots.map((s) => seen(s.querySelector('img'))), keys: slots.map((s) => seen(s.querySelector('.k'))), names: slots.map((s) => s.title),
    keyBoxes: slots.map((s) => (seen(s.querySelector('.k')) ? r(s.querySelector('.k')) : null)),
    off: seen(document.querySelector('.hud .offh')), offHas: me.off.n > 0 && !!me.off.id,
    hearts: [...document.querySelectorAll('.hud .hearts svg')].map(r), num: seen(document.querySelector('.hud .hearts .v')), W: innerWidth, H: innerHeight,
  };
});
const shot = async (name) => {
  const m = await measure();
  const x = Math.max(0, m.bar.x - 110), y = Math.max(0, m.bar.y - 80);
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: { x, y, width: Math.min(m.W - x, m.bar.w + 220), height: m.H - y } });
};

for (const kit of only ? [only] : ['sword', 'axe_shield', 'mace_spear', 'uhc', 'pot', 'smp', 'crystal', 'nethop']) {
  const ok = await page.evaluate((k) => { try { window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: k, map: 'petal_garden' }); return true; } catch { return false; } }, kit);
  if (!ok) continue;
  await page.waitForFunction((k) => window.__game?.host?.duel?.kit === k || !!window.__game, kit, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.click('.gover .resume').catch(() => {});
  await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 40000 });
  await page.waitForTimeout(600);
  const m = await measure();
  const w = m.slots.map((s) => Math.round(s.w));
  check(m.slots.length === 9 && new Set(w).size === 1, `${kit}: nine equal slots (${w[0]} px): ${m.names.join(', ')}`);
  check(Math.abs(m.bar.x + m.bar.w / 2 - m.W / 2) < 1.5, `${kit}: the bar is centred`);
  check(m.held >= 0 && m.frame[m.held] && m.frame.filter(Boolean).length === 1, `${kit}: the frame is on the held slot only (${m.held + 1})`);
  check(m.filled.every((f, i) => f === m.keys[i]), `${kit}: keys on filled slots only`);
  check(m.off === m.offHas, `${kit}: off-hand slot ${m.off ? 'shown, it holds something' : 'hidden, it is empty'}`);
  check(!m.num && m.hearts.length >= 10 && m.hearts[0].x >= m.bar.x - 4 && Math.max(...m.hearts.map((h) => h.r)) <= m.bar.r + 4, `${kit}: ten hearts over the bar, no number`);
  check(new Set(m.hearts.map((x) => Math.round(x.y))).size === 1 && new Set(m.hearts.map((x) => Math.round(x.w))).size === 1, `${kit}: the hearts are one row, all one size`);
  const span = (Math.max(...m.hearts.slice(0, 10).map((h) => h.r)) - m.hearts[0].x) / m.bar.w;
  check(span > 0.4 && span < 0.52, `${kit}: ten hearts take just under half the bar, as in Minecraft (${Math.round(span * 100)}%)`);
  check(m.keyBoxes.every((k, i) => !k || k.y >= m.slots[i].b), `${kit}: the keys do not cover the items`);
  await shot(`hotbar-${kit}`);
  await page.screenshot({ path: `${OUT}/hotbar-full-${kit}.png` });
}
// Hurt, with absorption and another slot held.
await page.evaluate(() => { const h = window.__game.host, p = h.duel.players[0]; p.health = 11; p.absorption = 4; p.slot = 1; window.__game.input.slot = 1; });
await page.waitForTimeout(500);
const hurt = await measure();
check(hurt.hearts.length === 12 && new Set(hurt.hearts.map((x) => Math.round(x.w))).size === 1 && hurt.hearts.every((x) => x.r <= hurt.bar.r + 4), 'hurt with a golden apple: 12 hearts of one size over the bar');
await shot('hotbar-hurt');
await page.evaluate(() => window.__pvp.settings.patch({ hudHealthNum: true, hudKeys: false }));
await page.waitForTimeout(400);
let m = await measure();
check(m.num && m.keys.every((k) => !k), 'Settings: the number shows and the keys go');
await shot('hotbar-options');
await page.evaluate(() => window.__pvp.settings.patch({ hudHealthNum: false, hudKeys: true }));
for (const [w, h] of [[1024, 640], [1280, 720], [1920, 1080]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(500);
  m = await measure();
  check(m.bar.b <= m.H && m.bar.x > 80 && m.hearts[0].y > 0, `fits at ${w} x ${h}`);
}
check(errors.length === 0, `no page errors${errors.length ? `: ${errors[0]}` : ''}`);
console.log(problems.length ? `hotbar: ${problems.length} FAILED` : 'hotbar: all checks passed');
await browser.close();
process.exit(problems.length ? 1 : 0);
