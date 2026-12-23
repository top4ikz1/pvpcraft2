/**
 * HUD style (development build): every heart, hotbar, frame, charge, hit marker, number, combo and score style reaches
 * the real display; the whole styles; colours and sizes; the crosshair you draw; the mouse pointers; items in your hands;
 * all of it survives a reload from the account. Pictures in tests/screens/out/hs-*.png.
 * Parts, to run side by side: styles, sets, cross, duel, small (all of them without an argument).
 */
import { chromium } from './browser.mjs';

const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const parts = process.argv.slice(2), part = (p) => !parts.length || parts.includes(p);
const bad = [], errors = [];
const check = (ok, text) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`);
  if (!ok) bad.push(text);
};
const made = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `hs${Date.now().toString(36).slice(-8)}`, password: 'screens-test-pass' }) });
const user = await made.json();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/401|404/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
const S = (k) => page.evaluate((x) => window.__pvp.settings.s[x], k);
await page.evaluate(() => {
  window.__pvp.settings.patch({ setupDone: true, quality: 'low' });
  window.__pvp.nav.reset('home');
  window.__pvp.nav.go('settings', { tab: 'style' });
});
await page.waitForSelector('.hsprev .hud');
await page.waitForTimeout(900);
if (part('styles')) await page.screenshot({ path: `${OUT}/hs-top.png` });

// ---- every style reaches the display above
const read = () => page.evaluate(() => {
  const r = document.querySelector('.hsprev .hud'), g = (s) => getComputedStyle(r.querySelector(s));
  return { hearts: r.querySelector('.hearts .hrow').innerHTML, bar: g('.bar6').backgroundColor + g('.slot').backgroundColor, data: { ...r.dataset }, charge: r.querySelector('.charge').dataset.k };
});
if (part('styles')) for (const [key, attr] of [['hearts', ''], ['bar', 'bar'], ['sel', 'sel'], ['charge', 'charge'], ['mark', ''], ['num', ''], ['combo', 'combo'], ['score', 'score']]) {
  const ids = await page.$$eval(`.hstools > .hstiles[data-style=${key}] .hstile`, (els) => els.map((e) => e.dataset.id));
  const seen = new Set(), wrong = [];
  for (const id of ids) {
    await page.$eval(`.hstools > .hstiles[data-style=${key}] .hstile[data-id=${id}]`, (b) => b.click());
    await page.waitForTimeout(40);
    const st = await S('hudStyle'), now = await read();
    if (st[key] !== id || (attr && now.data[attr] !== id)) wrong.push(id);
    if (key === 'hearts') seen.add(now.hearts);
    if (key === 'bar') seen.add(now.bar);
    if (key === 'charge' && now.charge !== id) wrong.push(`${id} not drawn`);
  }
  check(!wrong.length && ids.length >= 4 && (!seen.size || seen.size === ids.length), `${key}: ${ids.length} styles reach the display${seen.size ? `, ${seen.size} look different` : ''}${wrong.length ? ` (${wrong.join(', ')})` : ''}`);
}

// ---- pictures of every group
if (part('styles')) for (const [i, t] of ['Hearts', 'Attack charge', 'Hit marker', 'Combo counter'].entries()) {
  await page.evaluate((x) => {
    const k = [...document.querySelectorAll('.hstools .kh')].find((e) => e.textContent === x);
    k.scrollIntoView({ block: 'start' });
    for (let e = k.parentElement; e; e = e.parentElement) if (e.scrollTop) { e.scrollTop -= 310; break; }
  }, t);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/hs-${i + 1}.png` });
}
const over = await page.evaluate(() => [...document.querySelectorAll('.hstile > span:last-child')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
check(!over.length, `every tile name fits${over.length ? ` (${over.join(', ')})` : ''}`);

// ---- colours and sizes
if (part('sets')) {
await page.click('.srow[data-tool=heartC] .sw[aria-label="#58c8ff"]');
check((await S('hudStyle')).heartC === '58c8ff' && /#58c8ff/i.test((await read()).hearts), 'blue hearts show in the display');
await page.click('.srow[data-tool=heartC] .reset');
check((await S('hudStyle')).heartC === '', 'Reset brings the red back');
await page.click('.srow[data-tool=layout-hotbar] .sw[aria-label="#ffd34d"]');
check((await S('hudLayout')).hotbar?.c === 'ffd34d', 'the hotbar frame color is saved');

// ---- whole styles
const sets = await page.$$eval('.hstiles[data-style=set] .hstile', (els) => els.map((e) => e.dataset.id));
for (const id of sets) {
  await page.$eval(`.hstiles[data-style=set] .hstile[data-id=${id}]`, (b) => b.click());
  await page.evaluate(() => document.querySelector('.hsprev').scrollIntoView({ block: 'start' }));
  // Just after a hit: the marker, the number and the combo are all up.
  await page.waitForFunction(() => document.querySelector('.hsprev .hitm.on'), null, { polling: 'raf', timeout: 5000 });
  await page.locator('.hsprev').screenshot({ path: `${OUT}/hs-set-${id}.png` });
}
check(sets.length === 8 && (await page.$eval('.hstiles[data-style=set] .hstile.on', (e) => e.dataset.id)) === sets.at(-1), `${sets.length} whole styles go on with one click`);
}

if (part('cross')) {
// ---- draw your own crosshair
await page.click('.xshapes button[aria-label="Draw your own"]');
const cv = page.locator('.xdraw canvas');
await cv.scrollIntoViewIfNeeded();
check((await S('cross')).shape === 'own' && /[1-9a-f]/.test((await S('cross')).px), 'drawing starts from a small crosshair, never from nothing');
await page.click('.xdraw .btn:has-text("Clear")');
const b = await cv.boundingBox();
await page.mouse.move(b.x + 24, b.y + 24);
await page.mouse.down();
await page.mouse.move(b.x + 104, b.y + 104, { steps: 12 });
await page.mouse.up();
const bits = [...(await S('cross')).px].reduce((n, c) => n + parseInt(c, 16).toString(2).replaceAll('0', '').length, 0);
check(bits >= 20 && bits <= 28, `a dragged line is mirrored to all four corners (${bits} pixels)`);
await page.waitForTimeout(150);
await page.screenshot({ path: `${OUT}/hs-draw.png` });

// ---- pointers
await page.evaluate(() => window.__pvp.nav.go('settings', { tab: 'menus' }));
await page.waitForSelector('.hstiles[data-style=pointer]');
const off = [];
for (const id of ['arrow', 'sword', 'glove', 'cross', 'shard', 'wand']) {
  await page.$eval(`.hstiles[data-style=pointer] .hstile[data-id=${id}]`, (x) => x.click());
  const c = await page.evaluate(() => [getComputedStyle(document.documentElement).cursor, getComputedStyle(document.querySelector('.hstile')).cursor]);
  if (!c.every((x) => x.startsWith('url("data:image/svg')) || c[0] === c[1]) off.push(`${id}: ${c.map((x) => x.slice(0, 40)).join(' | ')}`);
}
check(!off.length, `six pointers go on, with a gold edge over buttons${off.length ? ` (${off.join(', ')})` : ''}`);
await page.locator('.hstiles[data-style=pointer]').scrollIntoViewIfNeeded();
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/hs-pointer.png` });

// ---- it all comes back from the account
const want = await page.evaluate(async () => {
  window.__pvp.settings.patch({ itemSize: 0.7, itemX: 0.1, itemY: -0.1, shieldLow: 0.5 });
  await window.__pvp.settings.flush();
  const s = window.__pvp.settings.s;
  return JSON.stringify([s.hudStyle, s.cross, s.pointer, s.itemSize, s.itemX, s.itemY, s.shieldLow]);
});
await page.evaluate(() => localStorage.removeItem('pvp2.settings'));
await page.reload();
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '' && window.__pvp.settings.s.setupDone);
const got = await page.evaluate(() => { const s = window.__pvp.settings.s; return JSON.stringify([s.hudStyle, s.cross, s.pointer, s.itemSize, s.itemX, s.itemY, s.shieldLow]); });
check(got === want, 'everything comes back from the account');
}

if (part('duel')) {
// ---- a real bot duel in three of the whole styles: the display is drawn in them, the charge fills, a hit shows
for (const id of ['frost', 'royal', 'midnight']) {
  await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'style' }); });
  await page.waitForSelector(`.hstiles[data-style=set] .hstile[data-id=${id}]`);
  await page.$eval(`.hstiles[data-style=set] .hstile[data-id=${id}]`, (b) => b.click());
  const st = await S('hudStyle');
  await page.evaluate(() => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'uhc', map: 'cloudstep' }));
  await page.waitForFunction(() => window.__game && document.querySelector('.gover .resume'), null, { timeout: 60000 });
  await page.click('.gover .resume');
  await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 60000 });
  // The opponent stands still right in front of you while you hit, until a hit is marked.
  await page.evaluate(() => {
    const g = window.__game, h = g.host, me = { ...h.duel.players[0] };
    h.opponent = () => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: me.yaw + 180, pitch: 0, slot: 0, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: 0 });
    const r = (me.yaw * Math.PI) / 180, x = me.x - Math.sin(r) * 2, y = me.y, z = me.z + Math.cos(r) * 2;
    window.__pin = setInterval(() => {
      const p = h.duel.players[1], s = h.self();
      Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0 });
      h.prev[1] = { x, y, z, yaw: me.yaw + 180, pitch: 0 };
      g.input.yaw = (-Math.atan2(x - s.x, z - s.z) * 180) / Math.PI;
      g.input.pitch = 4;
    }, 4);
    window.__marked = false;
    new MutationObserver(() => { window.__marked ||= !!document.querySelector('.game .hud .hitm.on'); }).observe(document.querySelector('.game .hud'), { subtree: true, attributes: true, childList: true });
  });
  await page.mouse.move(683, 384);
  for (let i = 0; i < 25 && !(await page.evaluate(() => window.__marked)); i++) {
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.up();
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `${OUT}/hs-duel-${id}.png` });
  const d = await page.evaluate(() => {
    clearInterval(window.__pin);
    const hud = document.querySelector('.game .hud');
    const box = (s) => { const e = hud.querySelector(s), r = e?.getBoundingClientRect(); return !!r && r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; };
    return { marked: window.__marked, data: { ...hud.dataset }, bar: box('.bar6'), hearts: hud.querySelectorAll('.hearts .hrow svg').length, score: box('.score'), charge: hud.querySelector('.charge')?.dataset.k };
  });
  check(d.data.bar === st.bar && d.data.sel === st.sel && d.data.score === st.score && d.charge === st.charge && d.bar && d.score && d.hearts === 10 && d.marked, `${id}: a real duel is drawn in it (${d.data.bar}, ${d.charge}, ${d.hearts} hearts, ${d.marked ? 'a hit is marked' : 'NO hit marked'})`);
}
}

if (part('small')) {
// ---- small windows: nothing sticks out, and the preview never takes the whole screen
for (const [w, hh] of [[1280, 720], [1024, 640], [911, 512]]) {
  await page.setViewportSize({ width: w, height: hh });
  await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'style' }); });
  await page.waitForSelector('.hsprev .hud');
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    const p = document.querySelector('.hsprev').getBoundingClientRect(), out = [...document.querySelectorAll('.settings *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && !e.closest('.hsprev, .tabs, .stabs'); });
    return { part: p.height / innerHeight, out: out.slice(0, 3).map((e) => e.className) };
  });
  check(r.part < 0.5 && !r.out.length, `${w}x${hh}: the preview takes ${Math.round(r.part * 100)}% of the height and nothing sticks out${r.out.length ? ` (${r.out.join(', ')})` : ''}`);
  await page.screenshot({ path: `${OUT}/hs-small-${w}.png` });
}
}

console.log(errors.length ? `page errors:\n  ${errors.join('\n  ')}` : 'no page errors');
console.log(bad.length ? `PROBLEMS:\n  ${bad.join('\n  ')}` : 'hud style: all checks passed');
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
