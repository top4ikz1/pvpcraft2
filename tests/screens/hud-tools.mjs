/**
 * HUD and controls customization (stage 4, section 22).
 *  1. HUD editor: drag the score to the lower left, resize and recolor the combo, hide the ping; it is saved and the
 *     duel's HUD shows the score at the same place.
 *  2. Crosshair editor: shape, size and colour reach the duel's crosshair.
 *  3. Hotbar order: swap UHC Lite's first and third slots; key 1 then holds the bow, the items stay the same.
 *  4. Settings code: copy, change a setting, use the code: the setting comes back; a broken code is refused.
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/hud-tools.mjs
 * Screenshots: tests/screens/out/tools-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const username = 'ht' + Date.now().toString(36).slice(-7);
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'tools-test-pass' }) });
const user = await res.json();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true }));
const S = (k) => page.evaluate((k) => window.__pvp.settings.s[k], k);
const go = async (tab) => {
  await page.evaluate((tab) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab }); }, tab);
  await sleep(900);
};

// ------------------------------------------------------------------ 1. HUD editor
await go('hud');
await page.screenshot({ path: `${OUT}/tools-hud-tab.png`, fullPage: true });
await page.click('.srow[data-tool="layout"] .btn:has-text("Edit layout")');
await page.waitForSelector('.hudedit .hud.editing');
await sleep(400);
check(await page.evaluate(() => getComputedStyle(document.getElementById('app')).visibility === 'hidden'), 'the menus hide while the HUD editor is open');
await page.screenshot({ path: `${OUT}/tools-editor-open.png` });
const box = await page.locator('.hudedit [data-hud="score"]').boundingBox();
const to = { x: 260, y: 620 };
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2 + ((to.x - box.x - box.width / 2) * i) / 8, box.y + box.height / 2 + ((to.y - box.y - box.height / 2) * i) / 8);
await page.mouse.up();
await sleep(200);
const sc = (await S('hudLayout')).score;
check(sc && Math.abs(sc.x * 1366 - to.x) < 6 && Math.abs(sc.y * 768 - to.y) < 6, `dragging the score saves its new place (${sc ? `${Math.round(sc.x * 1366)},${Math.round(sc.y * 768)}` : 'none'})`);
// Combo: bigger and gold.
await page.click('.hepart:has-text("Combo counter")');
await page.locator('.hectl input[aria-label="Size"]').fill('150');
await page.locator('.hectl input[aria-label="Size"]').dispatchEvent('change');
await page.click('.hectl .sw[aria-label="#ffd34d"]');
await sleep(200);
const combo = (await S('hudLayout')).combo;
check(combo?.s === 1.5 && combo?.c === 'ffd34d', `the combo counter is 150% and gold (${JSON.stringify(combo)})`);
// Ping: hidden through its own setting.
await page.click('.hepart:has-text("Ping")');
await page.click('.hectl .toggle');
await sleep(200);
check((await S('hudPing')) === false, 'hiding the ping turns the ping setting off');
// Nudge with the keyboard.
await page.click('.hepart:has-text("hearts at the top")');
await page.keyboard.press('ArrowDown');
await sleep(150);
check(!!(await S('hudLayout')).target, 'an arrow key moves the part picked');
await page.screenshot({ path: `${OUT}/tools-editor-edited.png` });
await page.keyboard.press('Escape');
await sleep(300);
check(!(await page.evaluate(() => !!document.querySelector('.hudedit'))) && await page.evaluate(() => getComputedStyle(document.getElementById('app')).visibility === 'visible'), 'Esc closes the editor and the menus come back');

// ------------------------------------------------------------------ 2. crosshair
await go('style');
await page.click('.xshapes button[aria-label="Circle and dot"]');
await page.locator('.xtools input[aria-label="Size"]').fill('24');
await page.click('.xtools .sw[aria-label="#6fe3b4"]');
await sleep(300);
const cross = await S('cross');
check(cross.shape === 'circle' && cross.size === 24 && cross.color === '6fe3b4', `the crosshair settings change (${JSON.stringify(cross)})`);
await page.locator('.xprev').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/tools-crosshair.png` });

// ------------------------------------------------------------------ 3. hotbar order
await go('controls');
await page.locator('.stools .seg button:has-text("UHC Lite")').click();
await page.locator('.sorder .slot').nth(0).click();
await page.locator('.sorder .slot').nth(2).click();
await sleep(300);
check(JSON.stringify((await S('slotOrder')).uhc) === '[2,1,0,3,4,5]', `swapping slots 1 and 3 saves UHC Lite's order (${JSON.stringify((await S('slotOrder')).uhc)})`);
await page.locator('.sorder').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/tools-slot-order.png` });

// ------------------------------------------------------------------ the duel shows all three
await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', bot: 'jinx', kit: 'uhc', map: 'cloudstep' }); });
await sleep(1500);
await page.click('.gover .resume');
await sleep(300);
await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
await sleep(600);
const inDuel = await page.evaluate(() => {
  const r = document.querySelector('.game .hud .score').getBoundingClientRect();
  const slots = [...document.querySelectorAll('.game .hud .bar6 .slot')].map((s) => s.title);
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, slots, circle: !!document.querySelector('.game .hud .cross svg circle'), comboHs: getComputedStyle(document.querySelector('.game .hud .combo')).getPropertyValue('--hs').trim() };
});
check(Math.abs(inDuel.cx - to.x) < 8 && Math.abs(inDuel.cy - to.y) < 8, `the duel's score is where it was placed (${Math.round(inDuel.cx)},${Math.round(inDuel.cy)})`);
check(inDuel.circle, 'the duel uses the circle crosshair');
check(inDuel.comboHs === '1.5', 'the duel\'s combo counter is 150%');
check(inDuel.slots[0] === 'Bow' && inDuel.slots[2] === 'Diamond Sword', `the hotbar shows the saved order (${inDuel.slots.join(', ')})`);
await page.keyboard.press('Digit1');
await sleep(300);
const held = await page.evaluate(() => { const p = window.__game.host.self(); return p.inv[p.slot].id; });
check(held === 'bow', `key 1 holds the bow (${held})`);
await page.keyboard.press('Digit3');
await sleep(300);
const held3 = await page.evaluate(() => { const p = window.__game.host.self(); return p.inv[p.slot].id; });
check(held3 === 'diamond_sword', `key 3 holds the sword (${held3})`);
const inv = await page.evaluate(() => window.__game.host.self().inv.map((s) => s.id).join());
check(inv.startsWith('diamond_sword,diamond_axe,bow,golden_apple'), 'the kit\'s items themselves are unchanged');
await page.screenshot({ path: `${OUT}/tools-duel.png` });
await page.evaluate(() => { window.__pvp.nav.reset('home'); });
await sleep(800);

// ------------------------------------------------------------------ 4. settings code
await go('video');
const fov0 = await S('fov');
await page.click('.btn:has-text("Settings code")');
await page.waitForFunction(() => document.querySelector('.pop textarea[readonly]')?.value.startsWith('PVP2S1-'));
const code = await page.evaluate(() => document.querySelector('.pop textarea[readonly]').value);
await page.screenshot({ path: `${OUT}/tools-code.png` });
await page.click('.pop .btn:has-text("Close")');
await page.evaluate(() => window.__pvp.settings.set('fov', 101));
await page.click('.btn:has-text("Settings code")');
await page.fill('.pop textarea:not([readonly])', 'PVP2S1-brokencode');
await page.click('.pop .btn:has-text("Use this code")');
await sleep(300);
const errText = await page.evaluate(() => document.querySelector('.pop [role="alert"]')?.textContent ?? '');
check(errText.length > 0 && (await S('fov')) === 101, `a broken code is refused with a reason ("${errText}")`);
await page.fill('.pop textarea:not([readonly])', code);
await page.click('.pop .btn:has-text("Use this code")');
await sleep(400);
check((await S('fov')) === fov0 && !(await page.evaluate(() => !!document.querySelector('.pop'))), `using the code brings the field of view back to ${fov0}`);
check(JSON.stringify((await S('slotOrder')).uhc) === '[2,1,0,3,4,5]' && (await S('cross')).shape === 'circle', 'the code carried the hotbar order and the crosshair');
check((await S('setupDone')) === true, 'progress (setup done) is untouched by the code');

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'tools-test-pass' }) });
console.log(fails.length || errors.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'hud tools: all checks passed');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
