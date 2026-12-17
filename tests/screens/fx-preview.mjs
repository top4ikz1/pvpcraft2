/**
 * The effect pack preview in Settings, Effects (section 24): each pack plays a strong hit on the player's character,
 * the caption names the pack, and the 3D view goes away with the tab.
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/fx-preview.mjs
 * Screenshots: tests/screens/out/fxprev-<pack>.png
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'fp' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, fxIntensity: 1, particles: 1 }); window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'effects' }); });
await sleep(1500);
check(await page.locator('.fxprev .fxstage').count() === 1, 'Effects tab shows the preview');
const views = () => page.evaluate(() => window.__pvp.engine.views?.size ?? -1);
const viewsWith = await views();

/** A screenshot of the preview as raw pixels. */
const shot = async () => {
  const r = await page.locator('.fxstage').boundingBox();
  return (await page.screenshot({ clip: r })).toString('base64');
};
/** Pixels that changed clearly between two shots: a rough count of what an effect draws. */
const changed = (a, b) => page.evaluate(async ([a, b]) => {
  const px = async (png) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + png;
    await img.decode();
    const t = document.createElement('canvas');
    t.width = img.width; t.height = img.height;
    const g = t.getContext('2d');
    g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, t.width, t.height).data;
  };
  const x = await px(a), y = await px(b);
  let n = 0;
  for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 60) n++;
  return n;
}, [a, b]);

// Reduce motion keeps the character still and stops the loop, so only the effect changes the picture.
await page.evaluate(() => window.__pvp.settings.set('reducedMotion', true));
const counts = {};
for (const [id, label] of [['clean', 'Clean'], ['sharp', 'Sharp'], ['minimal', 'Minimal'], ['heavy', 'Heavy impact']]) {
  await page.evaluate((id) => window.__pvp.settings.set('fxPack', id), id);
  await sleep(120);
  const name = await page.locator('.fxprev .fxname').textContent();
  check(name === label, `${label}: the preview names the pack`);
  await page.mouse.move(5, 5);
  await sleep(1800);
  const before = await shot();
  await page.click('.fxprev .btn:has-text("Strong hit")');
  await sleep(120);
  const after = await shot();
  counts[id] = await changed(before, after);
  await page.mouse.move(5, 5);
  await page.screenshot({ path: `${OUT}/fxprev-${id}.png` });
}
console.log(`pixels changed by a strong hit: ${JSON.stringify(counts)}`);
// The swing moves the arm too, so these counts only show that something plays; how much each pack draws is checked
// exactly in the unit tests (fx-pack.test.ts) and by eye in the screenshots.
check(Object.values(counts).every((n) => n > 100), 'a strong hit plays in the preview with every pack');
await page.evaluate(() => window.__pvp.settings.set('reducedMotion', false));
await page.click('.fxprev .btn:has-text("Kill")');
await sleep(250);
await page.screenshot({ path: `${OUT}/fxprev-kill.png` });

// The 3D view goes when the tab changes.
await page.click('.tab:has-text("Audio")');
await sleep(700);
check(await page.locator('.fxprev').count() === 0 && (viewsWith < 0 || (await views()) < viewsWith), `the preview and its 3D view go with the tab (views ${viewsWith} -> ${await views()})`);

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
console.log(fails.length || errors.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'effect pack preview: all checks passed');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
