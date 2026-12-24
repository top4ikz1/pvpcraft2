/**
 * The first-time setup (spec section 27), in the development build. Parts, to run side by side (all without an argument):
 *   fast    a new account presses Enter all the way through: under 30 seconds, then Home with Training picked; the step
 *           you were on comes back after a reload, Skip works, and Back goes back
 *   tour    a pick on every step reaches the settings and the preview; pictures in tests/screens/out/su-*.png
 *   small   every step at 1280x720, 1024x640 and 911x512 (1366x768 at 150% zoom): Next in view, nothing sticks out
 *   again   opened from Settings: goes back there, changes nothing about being new
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/setup.mjs [part ...]
 */
import { chromium } from './browser.mjs';

const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const parts = process.argv.slice(2), part = (p) => !parts.length || parts.includes(p);
const bad = [], errors = [];
const check = (ok, text) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`);
  if (!ok) bad.push(text);
};
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** A page of a brand-new account, on the first step. */
let made = 0;
const fresh = async (viewport = { width: 1366, height: 768 }) => {
  const r = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `su${Date.now().toString(36).slice(-7)}${made++}`, password: 'screens-test-pass' }) });
  const user = await r.json();
  const page = await (await browser.newContext({ viewport })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/401|404/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((t) => { localStorage.setItem('pvp2.token', t); }, user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => window.__pvp.settings.patch({ quality: 'low' }));
  await page.waitForSelector('.setup');
  await page.waitForTimeout(700);
  return page;
};
const S = (page, k) => page.evaluate((x) => window.__pvp.settings.s[x], k);
const at = (page) => page.$eval('.sucount', (e) => e.textContent);
const jump = async (page, name) => {
  await page.click(`.sustep[title="${name}"]`);
  await page.waitForTimeout(250);
};

if (part('fast')) {
  const page = await fresh();
  check((await at(page)) === '1 of 14', `a new account starts on the first step (${await at(page)})`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  check((await at(page)) === '3 of 14', 'Enter goes on');
  await page.click('.sufoot .btn:has-text("Back")');
  check((await at(page)) === '2 of 14', 'Back goes back');
  await page.evaluate(() => window.__pvp.settings.flush());
  await page.evaluate(() => localStorage.removeItem('pvp2.settings'));
  await page.reload();
  await page.waitForSelector('.setup');
  check((await at(page)) === '2 of 14', `after closing the page it goes on where it was (${await at(page)})`);
  const t = Date.now();
  for (let i = 0; i < 13; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => window.__pvp.nav.id === 'home', null, { timeout: 8000 });
  const sec = (Date.now() - t) / 1000;
  check(sec < 30, `straight through takes ${sec.toFixed(1)} s, even with slow test graphics`);
  check((await S(page, 'setupDone')) === true && (await S(page, 'homeMode')) === 'train', 'then Home, with Training picked');
  const other = await fresh();
  await other.click('.sutop .btn:has-text("Skip")');
  await other.waitForFunction(() => window.__pvp.nav.id === 'home', null, { timeout: 8000 });
  check((await S(other, 'setupDone')) === true, 'Skip, use defaults goes straight to Home');
}

if (part('tour')) {
  const page = await fresh();
  const shot = async (id) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${OUT}/su-${id}.png` });
  };
  const changes = async (name, key, act) => {
    const before = JSON.stringify(await S(page, key));
    await act();
    await page.waitForTimeout(120);
    check(JSON.stringify(await S(page, key)) !== before, name);
  };
  await page.waitForTimeout(1500);
  await changes('Your skin: a card changes the skin', 'skin', () => page.click('.cust-item[data-item^="skin:"]:not(.on) >> nth=4'));
  check(!(await page.$('.cust-item.locked')), 'only what a new player can wear is offered');
  await changes('Randomize look changes it again', 'skin', () => page.click('.suleft .btn:has-text("Randomize look")'));
  await shot('01-skin');
  await jump(page, 'Face and clothes');
  await page.click('.cust-groups .chipbtn:has-text("Hair")');
  await changes('Face and clothes: a hair color', 'skin', () => page.click('.cust-row .sw:not(.on) >> nth=3'));
  await shot('02-body');
  await jump(page, 'Cape, hat and extras');
  await changes('a cape', 'skin', () => page.click('.cust-item[data-item^="cape:"]:not(.on) >> nth=2'));
  await shot('03-extras');
  await jump(page, 'Name and title');
  await changes('a name color', 'gear', () => page.click('.cust-item[data-item^="namecolor:"]:not(.on) >> nth=2'));
  await page.click('.cust-groups .chipbtn:has-text("Title")');
  await changes('a title', 'gear', () => page.click('.cust-item[data-item^="title:"]:not(.on) >> nth=2'));
  check(!!(await page.$eval('.suleft .cust-name', (e) => e.children[1]?.textContent)), 'the title shows under the name beside it');
  await shot('04-name');
  await jump(page, 'Your banner');
  await changes('a banner', 'banner', () => page.click('.btn:has-text("Random banner")'));
  await shot('05-banner');
  await jump(page, 'Menu colors');
  await changes('an accent color', 'accent', () => page.click('.looktool .sw:not(.on) >> nth=4'));
  await changes('an arena behind the menus', 'menuMap', () => page.click('.mbg:not(.on) >> nth=2'));
  await page.waitForTimeout(2500);
  await shot('06-menus');
  await jump(page, 'In-game display');
  await changes('a whole style for the display', 'hudStyle', () => page.click('.hstile[data-id=ember]'));
  await shot('07-hud');
  await page.click('.btn:has-text("Edit layout")');
  await page.waitForSelector('.hudedit');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  check((await at(page)) === '7 of 14' && !(await page.$('.hudedit')), 'the display editor opens from here and comes back to the same step');
  await jump(page, 'Crosshair');
  await changes('a crosshair', 'cross', () => page.click('.xready .hstile:not(.on) >> nth=3'));
  await shot('08-cross');
  await jump(page, 'Hits and kills');
  await changes('an effect pack', 'fxPack', () => page.click('.srow[data-key=fxPack] .seg button:not(.on) >> nth=0'));
  await changes('hit particles', 'gear', () => page.click('.cust-item[data-item^="hitfx:"]:not(.on) >> nth=2'));
  await shot('09-effects');
  await jump(page, 'Sound');
  await changes('a hit sound', 'hitSound', () => page.click('.cust-item[data-item^="hitsound:"]:not(.on) >> nth=1'));
  await shot('10-sound');
  await jump(page, 'Controls');
  await changes('Trackpad', 'preset', () => page.click('.choice:has-text("Trackpad")'));
  await changes('a key', 'keys', async () => {
    await page.click('.keybtn >> nth=5');
    await page.waitForTimeout(60);
    await page.keyboard.press('KeyG');
  });
  await shot('11-controls');
  await jump(page, 'Graphics');
  await changes('Graphics', 'quality', () => page.click('.choice:has-text("Medium")'));
  await page.waitForTimeout(1500);
  await shot('12-graphics');
  await page.evaluate(() => window.__pvp.settings.set('quality', 'low'));
  await jump(page, 'Favorite kit');
  await changes('a favorite kit', 'lastKit', () => page.click('.sukit[data-kit=uhc]'));
  await changes('its hotbar order', 'slotOrder', async () => {
    await page.click('.sorder .sob >> nth=0');
    await page.click('.sorder .sob >> nth=1');
  });
  check((await page.$$('.sorder .sob')).length === 9 && JSON.stringify(await S(page, 'queueKits')) === '["uhc"]', 'Quick Duel will look for that kit');
  await shot('13-kit');
  await jump(page, 'Privacy and safety');
  await changes("others' custom skins off", 'showCustomSkins', () => page.click('.srow[data-key=showCustomSkins] .toggle'));
  await shot('14-safety');
  await page.click('#sq1');
  await page.fill('.suq input[aria-label="Answer 1"]', 'made up one');
  await page.fill('.suq input[aria-label="Answer 2"]', 'made up two');
  await page.fill('#setup-pw', 'screens-test-pass');
  await page.click('.btn:has-text("Save questions")');
  await page.waitForFunction(() => /questions are set/.test(document.querySelector('.subody')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
  check(/questions are set/.test(await page.$eval('.subody', (e) => e.textContent)), 'security questions can be saved here');
  await page.click('.sufoot .btn:has-text("Finish")');
  await page.waitForFunction(() => window.__pvp.nav.id === 'home', null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/su-15-home.png` });
}

if (part('small')) {
  for (const [w, h] of [[1280, 720], [1024, 640], [911, 512]]) {
    const page = await fresh({ width: w, height: h });
    const wrong = [];
    for (let i = 0; i < 14; i++) {
      if (i) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(260);
      }
      const r = await page.evaluate(() => {
        const n = document.querySelector('.sufoot .btn.primary').getBoundingClientRect(), b = document.querySelector('.subody'), out = [];
        if (n.bottom > innerHeight || n.right > innerWidth) out.push('Next is off the screen');
        if (b.scrollWidth > b.clientWidth + 1) out.push('scrolls sideways');
        if (b.clientHeight < 120) out.push(`only ${b.clientHeight}px for the pickers`);
        for (const e of b.querySelectorAll('*')) {
          const q = e.getBoundingClientRect(), p = b.getBoundingClientRect();
          if (q.width && q.right > p.right + 1 && !e.closest('.hsprev, svg')) { out.push(`${e.className} sticks out`); break; }
        }
        return out;
      });
      if (r.length) wrong.push(`${i + 1}: ${r.join(', ')}`);
      if ([0, 6, 10].includes(i)) await page.screenshot({ path: `${OUT}/su-${w}-${i + 1}.png` });
    }
    check(!wrong.length, `${w}x${h}: all 14 steps fit${wrong.length ? ` (${wrong.join('; ')})` : ''}`);
    await page.context().close();
  }
}

if (part('again')) {
  const page = await fresh();
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, homeMode: 'quick', tutorialDone: true }); window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'menus' }); });
  await page.waitForSelector('.stools .btn:has-text("Guided setup")');
  await page.click('.stools .btn:has-text("Guided setup")');
  await page.waitForSelector('.setup');
  await page.waitForTimeout(400);
  check((await at(page)) === '1 of 14', 'Settings opens the setup again from the first step');
  await jump(page, 'Sound');
  check((await S(page, 'setupStep')) === 0, 'looking around does not count as an unfinished setup');
  await page.click('.sutop .btn:has-text("Close")');
  await page.waitForTimeout(400);
  check((await page.evaluate(() => window.__pvp.nav.id)) === 'settings' && (await S(page, 'homeMode')) === 'quick', 'Close goes back to Settings and changes nothing about Home');
}

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
console.log(bad.length ? `PROBLEMS:\n  ${bad.join('\n  ')}` : 'setup: all checks passed');
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
