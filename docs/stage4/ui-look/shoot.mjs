/**
 * UI look mockups (stage 4, owner: "the UI looks weird like its not for this game"): the real Home and Play screens
 * in the development build, as they are and with each mockup stylesheet laid over them. Nothing in the game changes.
 * Writes docs/stage4/ui-look/<screen>-<look>.png and two sheets, sheet-home.png and sheet-play.png.
 * Run (dev API and client running): node docs/stage4/ui-look/shoot.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const DIR = 'docs/stage4/ui-look';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const LOOKS = [['current', null, 'Now'], ['a', 'a-block.css', 'A  Block'], ['b', 'b-crafted.css', 'B  Crafted'], ['c', 'c-tuned.css', 'C  Current, game-tuned']];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'ui' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.route('**/__mock/**', (route) => {
  const rel = new URL(route.request().url()).pathname.replace('/__mock/', '');
  const file = path.join(DIR, rel);
  route.fulfill({ body: fs.readFileSync(file), contentType: rel.endsWith('.ttf') ? 'font/ttf' : 'image/png' });
});
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true }));
await page.waitForTimeout(4000); // warm-up: the first load compiles the 3D scene
for (const screen of ['home', 'play']) {
  for (const [id, css] of LOOKS) {
    // A fresh page each time: the menu's 3D view stays reliable in the headless test browser.
    await page.goto(APP);
    await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
    await page.evaluate((s) => { window.__pvp.nav.reset('home'); if (s !== 'home') window.__pvp.nav.go(s); }, screen);
    if (css) await page.evaluate((text) => { const s = document.createElement('style'); s.dataset.mock = '1'; s.textContent = text; document.head.append(s); }, fs.readFileSync(path.join(DIR, css), 'utf8'));
    await page.waitForTimeout(3200);
    await page.evaluate(() => { document.querySelectorAll('.toast').forEach((e) => e.remove()); return document.fonts.ready; });
    await page.screenshot({ path: path.join(DIR, `${screen}-${id}.png`) });
  }
}
// Two sheets: the four looks of each screen at half size, labelled.
for (const screen of ['home', 'play']) {
  const imgs = LOOKS.map(([id, , label]) => [fs.readFileSync(path.join(DIR, `${screen}-${id}.png`)).toString('base64'), label]);
  const sheet = await browser.newPage({ viewport: { width: 1366 + 36, height: 768 + 96 } });
  await sheet.setContent(`<body style="margin:0;background:#0b0e15;font:600 16px system-ui;color:#e9edf5">
    <div style="display:grid;grid-template-columns:683px 683px;gap:12px 12px;padding:12px">${imgs.map(([b, l]) =>
      `<div><div style="height:28px">${l}</div><img style="width:683px;height:384px;display:block" src="data:image/png;base64,${b}"></div>`).join('')}</div></body>`);
  await sheet.screenshot({ path: path.join(DIR, `sheet-${screen}.png`), fullPage: true });
  await sheet.close();
}
console.log('mockups written to', DIR);
await browser.close();
