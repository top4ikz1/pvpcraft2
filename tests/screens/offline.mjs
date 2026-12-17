/**
 * Offline play (section 4: "If the server is unreachable, say so and offer offline bots"; section 12): with the game
 * server unreachable and no saved login, the log in screen says so and offers a bot duel in any kit on any arena, the
 * tutorial and the lessons; each starts, and leaving one comes back to the offer. The single-file build
 * (tools/singlefile.mjs) relies on this. Screenshot: tests/screens/out/offline-login.png.
 * Needs the dev client (5190); the dev API is blocked in this test.
 * Run: node tests/screens/offline.mjs [url]   (a url such as file:///.../PvPCraft2-stage3.html tests that file)
 */
import { chromium } from 'playwright-core';
const APP = process.argv[2] ?? 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
// The game server cannot be reached (as at a school that blocks it, or from a file on disk).
await page.route(/(127\.0\.0\.1:8790|pvpcraft2-api\.trybanme\.workers\.dev)/, (r) => r.abort('internetdisconnected'));
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR|WebSocket/.test(m.text()) && errors.push(m.text()));
let fails = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};
const isFile = APP.startsWith('file:');
await page.goto(APP);
const offer = await page.waitForSelector('.offline .orow', { timeout: 15000 }).then(() => true, () => false);
check(offer, 'the log in screen says the server is unreachable and offers offline play');
await page.waitForTimeout(800);
await page.screenshot({ path: 'tests/screens/out/offline-login.png' });
const opts = await page.evaluate(() => [...document.querySelectorAll('.offline select')].map((s) => s.options.length));
// Maps: Random plus all 16 arenas (the ten built arenas and the six open ones since 2026-12-10).
check(opts.length === 4 && opts[0] === 8 && opts[1] === 17 && opts[2] === 4 && opts[3] === 8, `kit, map, bot level and lesson choices (${opts.join(', ')})`);

async function inGame() {
  await page.waitForSelector('.gover.on .resume', { timeout: 20000 });
  await page.waitForTimeout(600);
  return page.evaluate(() => {
    const t = document.querySelector('.gover.on h2')?.textContent ?? '';
    const sub = document.querySelector('.gover.on .muted.small')?.textContent ?? document.querySelector('.gover.on')?.textContent?.slice(0, 120) ?? '';
    return { t, sub };
  });
}
/** Start playing, open the pause menu (as Esc does when the pointer is let go) and leave with its button. */
async function leave(label) {
  await page.click('.gover.on .resume');
  await page.evaluate(() => {
    const g = window.__game;
    if (g && !g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
  });
  await page.waitForTimeout(500);
  // The dev build has a test hook; the single file does not, so let the pointer go as Esc does in a real browser.
  await page.evaluate(() => {
    const g = window.__game;
    if (g) { g.input.locked = false; g.input.onLock('unlocked'); } else if (document.pointerLockElement) document.exitPointerLock();
  });
  await page.waitForSelector('.gover.on .btn.danger', { timeout: 5000 });
  await page.waitForTimeout(400); // the card pops in
  await page.evaluate((src) => {
    const re = new RegExp(src);
    [...document.querySelectorAll('.gover.on .btn')].find((b) => re.test(b.textContent.trim()))?.click();
  }, label instanceof RegExp ? label.source : `^${label}`);
  await page.waitForTimeout(300);
  await page.waitForTimeout(400); // the confirm box pops in
  await page.evaluate(() => [...document.querySelectorAll('.pop .acts .btn')].find((b) => /^Leave/.test(b.textContent.trim()))?.click());
  return page.waitForSelector('.offline .orow', { timeout: 10000 }).then(() => true, () => false);
}

// A bot duel in Mace and Spear on Frostforge.
await page.selectOption('.offline select[aria-label="Kit"]', 'mace_spear');
await page.selectOption('.offline select[aria-label="Map"]', 'frostforge');
await page.locator('.offline .btn', { hasText: 'Bot duel' }).click();
const duel = await inGame();
const kitMap = await page.evaluate(() => window.__game ? { kit: window.__game.host.duel.kit, map: window.__game.host.duel.map.id } : { text: document.querySelector('.gover.on')?.textContent?.slice(0, 160) });
check(isFile ? /Mace and Spear/.test(JSON.stringify(duel)) && /Frostforge/.test(JSON.stringify(duel)) : kitMap.kit === 'mace_spear' && kitMap.map === 'frostforge', `bot duel starts in the chosen kit and arena (${JSON.stringify(isFile ? duel : kitMap)})`);
await page.screenshot({ path: 'tests/screens/out/offline-duel.png' });
check(await leave(/^Leave/), 'leaving the duel comes back to the offer');

// The tutorial.
await page.locator('.offline .btn', { hasText: 'Tutorial' }).click();
const tut = await inGame();
check(/^tutorial$/i.test(tut.t), `the tutorial starts (${tut.t})`);
check(await leave('Leave the tutorial'), 'leaving the tutorial comes back to the offer');

// A lesson.
await page.selectOption('.offline select[aria-label="Lesson"]', 'uhc-bow');
await page.locator('.offline .btn', { hasText: 'Start lesson' }).click();
const les = await inGame();
check(/^archery$/i.test(les.t), `the Archery lesson starts (${les.t})`);
await page.click('.gover.on .resume');
await page.waitForTimeout(1500);
const playing = await page.evaluate(() => document.querySelector('.hud .coach h3')?.textContent ?? '');
check(playing === 'Archery', `the lesson runs with its panel (${playing})`);
await page.screenshot({ path: 'tests/screens/out/offline-lesson.png' });

console.log('page errors:', errors.length ? errors.slice(0, 8) : 'none');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close();
if (fails || errors.length) process.exitCode = 1;
