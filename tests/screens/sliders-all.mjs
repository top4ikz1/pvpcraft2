/**
 * Every slider in the game (owner 2026-12-17: "many of the sliders are broken"): each one in Settings with Advanced on
 * and the crosshair tools, in the menus at three interface sizes and in the pause menu of a duel. For each: nothing
 * covers it, a click on the track goes there, a drag in small steps follows the pointer all the way with the same
 * element (no redraw under the hand), the value is kept, and Reset wakes up and brings the default back.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/sliders-all.mjs
 * Parts, to run side by side: 1, 1.3, 0.8 (one interface size), pause (the duel and the display editor).
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'sa' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const fails = [], errors = [];
let n = 0;
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => { localStorage.setItem('pvp2.token', t); localStorage.setItem('pvp2.advanced', '1'); }, user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && !document.getElementById('boot'), null, { timeout: 30000 });
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, quality: 'low', tips: false }));

/** Every slider now in `scope`, by its place in the list. */
async function sweep(scope, where) {
  const count = await page.evaluate((s) => document.querySelectorAll(`${s} input.range`).length, scope);
  for (let i = 0; i < count; i++) {
    const at = (fn) => page.evaluate(`(() => { const el = document.querySelectorAll('${scope} input.range')[${i}]; return (${fn})(el); })()`);
    const name = await at(`(el) => el.getAttribute('aria-label')`);
    const id = `${where} / ${name}`;
    const bad = (why) => { fails.push(`${id}: ${why}`); };
    n++;
    await at(`(el) => { el.scrollIntoView({ block: 'center' }); }`);
    await page.waitForTimeout(60);
    const box = await at(`(el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }`);
    const y = box.y + box.h / 2, px = (f) => box.x + box.w * f;
    for (const f of [0.05, 0.5, 0.95]) {
      const top = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}.${e.className}` : 'nothing'; }, [px(f), y]);
      if (!/INPUT\.range/.test(top)) bad(`covered at ${f * 100}% by ${top}`);
    }
    const frac = () => at(`(el) => (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))`);
    const knob = 14 / box.w, want = (f) => Math.max(0, Math.min(1, (f - knob / 2) / (1 - knob)));
    const stepF = await at(`(el) => Number(el.step) / (Number(el.max) - Number(el.min))`);
    const tol = stepF / 2 + 0.03;
    await at(`(el) => { el.dataset.mark = 'm'; }`);
    // A click on the track.
    await page.mouse.click(px(0.25), y);
    await page.waitForTimeout(160);
    let f = await frac();
    if (Math.abs(f - want(0.25)) > tol) bad(`click at 25% went to ${Math.round(f * 100)}%`);
    // Pressed on the bar (not on the knob) and dragged without letting go, from a slider that has no focus yet: this
    // is how a hand uses it, and what was broken until 2026-12-21.
    await page.evaluate(() => document.activeElement?.blur?.());
    const b1 = await at(`(el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }`);
    const y1 = b1.y + b1.h / 2, p1 = (g) => b1.x + b1.w * g;
    await page.mouse.move(p1(0.1), y1);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) {
      await page.mouse.move(p1(0.1 + 0.05 * k), y1);
      await page.waitForTimeout(12);
    }
    await page.mouse.up();
    await page.waitForTimeout(120);
    f = await frac();
    if (Math.abs(f - want(0.6)) > tol) bad(`pressed at 10% and dragged to 60%, it stopped at ${Math.round(f * 100)}%`);
    // A drag, checked half way and at the end.
    const b2 = await at(`(el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }`);
    const y2 = b2.y + b2.h / 2, p2 = (g) => b2.x + b2.w * g;
    const f0 = await frac();
    const from = knob / 2 + f0 * (1 - knob);
    await page.mouse.move(p2(from), y2);
    await page.mouse.down();
    for (let k = 1; k <= 10; k++) {
      await page.mouse.move(p2(from + ((0.8 - from) * k) / 10), y2);
      await page.waitForTimeout(16);
      if (k === 5) {
        const mid = await frac(), exp = want(from + (0.8 - from) / 2);
        if (Math.abs(mid - exp) > tol + 0.03) bad(`half way through a drag it was at ${Math.round(mid * 100)}%, not ${Math.round(exp * 100)}%`);
      }
    }
    await page.mouse.up();
    await page.waitForTimeout(160);
    f = await frac();
    if (Math.abs(f - want(0.8)) > tol) bad(`drag to 80% stopped at ${Math.round(f * 100)}%`);
    if (await at(`(el) => el.dataset.mark !== 'm'`)) bad('was redrawn while used');
    const fill = await at(`(el) => Number(el.style.getPropertyValue('--v'))`);
    if (Math.abs(fill - f) > 0.01) bad(`the bar shows ${Math.round(fill * 100)}%, the value is ${Math.round(f * 100)}%`);
    const key = await at(`(el) => el.closest('.srow')?.dataset.key ?? ''`);
    const row = await at(`(el) => { const b = el.closest('.srow')?.querySelector('.reset'); return b ? { off: b.disabled } : null; }`);
    // Master volume starts at 80%, where this drag ends: there Reset is right to stay off (checked by the click below).
    if (row?.off && !(key === 'volMaster' && Math.abs(f - 0.8) < 0.01)) bad('Reset stays off after a change');
    if (key) {
      const same = await at(`(el) => Math.abs(window.__pvp.settings.s['${key}'] - Number(el.value)) < 1e-6`);
      if (!same) bad('the setting did not take the value');
      await at(`(el) => el.closest('.srow').querySelector('.reset').click()`);
      await page.waitForTimeout(80);
      const back = await at(`(el) => Math.abs(window.__pvp.settings.s['${key}'] - Number(el.value)) < 1e-6`);
      if (!back) bad('after a reset the slider does not show the default');
      const text = await at(`(el) => [el.closest('.srow').querySelector('.reset').disabled, Number(el.style.getPropertyValue('--v')), (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))]`);
      if (!text[0]) bad('Reset stays on at the default');
      if (Math.abs(text[1] - text[2]) > 0.01) bad('after a reset the bar is not filled to the knob');
    }
  }
}
const only = process.argv[2];
const TABS = ['controls', 'video', 'menus', 'effects', 'audio', 'hud', 'style', 'access'];
for (const size of only ? [1, 1.3, 0.8].filter((x) => String(x) === only) : [1, 1.3, 0.8]) {
  for (const tab of TABS) {
    await page.evaluate(([tab, size]) => { window.__pvp.settings.set('guiScale', size); window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab }); }, [tab, size]);
    await page.waitForTimeout(700);
    await sweep('.settings', `menus ${size * 100}% / ${tab}`);
  }
}
if (!only || only === 'pause') {
await page.evaluate(() => { window.__pvp.settings.set('guiScale', 1); window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'sword', map: 'harvest_field' }); });
await page.waitForFunction(() => !!window.__game && !!document.querySelector('.gover .resume'), null, { timeout: 60000 });
await page.click('.gover .resume');
await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
await page.waitForTimeout(800);
await page.evaluate(() => { const g = window.__game; if (document.pointerLockElement) document.exitPointerLock(); else { g.input.locked = false; g.input.onLock('unlocked'); } });
await page.waitForTimeout(700);
await page.screenshot({ path: 'tests/screens/out/sliders-pause.png' });
const tabs = await page.evaluate(() => [...document.querySelectorAll('.gover .tabs .tab')].map((b) => b.textContent.trim()));
console.log('pause tabs:', tabs.join(' | '));
for (const t of tabs) {
  const b = page.locator('.gover .tabs .tab').filter({ hasText: new RegExp(`^${t}$`) }).first();
  if (!(await b.count())) continue;
  await b.click();
  await page.waitForTimeout(400);
  const inner = await page.evaluate(() => [...document.querySelectorAll('.gover .settings .stab')].map((x) => x.textContent.trim()));
  if (!inner.length) { await sweep('.gover', `pause / ${t}`); continue; }
  for (const i of inner) {
    await page.locator('.gover .settings .stab').filter({ hasText: new RegExp(`^${i}$`) }).first().click();
    await page.waitForTimeout(250);
    await sweep('.gover', `pause / ${t} / ${i}`);
  }
}
// The display editor and the setup screens.
await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'hud' }); });
await page.waitForTimeout(700);
await page.locator('.settings button', { hasText: 'Edit layout' }).first().click();
await page.waitForTimeout(600);
await sweep('.hepanel', 'display editor');
}
console.log(`${n} slider checks`);
for (const f of fails) console.log('FAIL', f);
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
console.log(fails.length || errors.length ? 'sliders: FAILED' : 'sliders: all checks passed');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (fails.length || errors.length) process.exitCode = 1;
