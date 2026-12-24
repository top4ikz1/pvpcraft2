/**
 * Customize and the skin editor in a real browser (development build, stage 4): every category of the Character,
 * Weapons and effects and Profile tabs, picking items (saved to the account, checked by the server), your own colors,
 * a look for one weapon, trying on a rare item (never saved), undo, the filters, the achievements, the shop, presets, the pixel editor (paint, upload a file, save to the server), and layouts at
 * 1366x768, 1280x720 and 150% zoom. Screenshots go to tests/screens/out/cust-*.png. Needs the dev API and client.
 */
// Usage: node tests/screens/customize.mjs [items] [colors] [editor] [layouts]   (nothing = all; each part takes under a minute)
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'cust' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const me = async () => (await (await fetch(`${API}/api/me`, { headers: { Authorization: `Bearer ${user.token}` } })).json());
const want = process.argv.slice(2);
const run = (n) => !want.length || want.includes(n);
const problems = [];
const errors = [];

async function open(viewport, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true }); window.__pvp.nav.reset('home'); });
  return page;
}

/** Elements that stick out of the window or overlap the side bar. */
const overflow = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  return [...document.querySelectorAll('.cust *, .sked *')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.right > w + 2;
  }).map((e) => e.className || e.tagName).slice(0, 5);
});

if (run('items')) {
const page = await open({ width: 1366, height: 768 });
await page.evaluate(() => window.__pvp.nav.go('customize'));
await page.waitForTimeout(1500);
await page.screenshot({ path: 'tests/screens/out/cust-skins.png' });

// ---- every category of every tab renders
for (const tab of ['Character', 'Weapons and effects', 'Profile']) {
  await page.click(`.cust-head .tab:has-text("${tab}")`);
  await page.waitForTimeout(250);
  const groups = await page.$$eval('.cust-groups .chipbtn', (els) => els.map((e) => e.textContent.trim()));
  for (const g of groups) {
    await page.click(`.cust-groups .chipbtn:text-is("${g}")`);
    await page.waitForTimeout(250);
    const n = await page.$$eval('.cust-item, .cust-row, .cust-list .btn', (els) => els.length);
    if (!n) problems.push(`${tab} / ${g}: nothing shown`);
    const slug = g.toLowerCase().replace(/[^a-z]+/g, '-');
    await page.screenshot({ path: `tests/screens/out/cust-${slug}.png` });
  }
  console.log(`${tab}: ${groups.join(', ')}`);
}

// ---- picking: a cape, a hat and a hair color are saved to the account and checked by the server
await page.click('.cust-head .tab:has-text("Character")');
await page.click('.cust-groups .chipbtn:text-is("Capes")');
await page.click('.cust-item:has-text("Frost")');
await page.click('.cust-groups .chipbtn:text-is("Hats")');
await page.click('.cust-item:has-text("Beanie")');
await page.click('.cust-groups .chipbtn:text-is("Hair")');
await page.click('.swatches .sw[aria-label="#c4642c"]');
await page.waitForTimeout(2600); // saved a moment after the last change
let skin = (await me()).user.skin;
console.log('server look code:', skin);
if (!/\.frost\.beanie\./.test(skin) || !/\.c4642c\./.test(skin)) problems.push('the cape, hat or hair color did not reach the account');
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'character', group: 'cape' }));
await page.waitForTimeout(700);
await page.locator('.cust-left').screenshot({ path: 'tests/screens/out/cust-preview-cape.png' });

// ---- a rare item can be tried on but is never worn
await page.click('.cust-item:has-text("Royal")');
await page.waitForTimeout(300);
const tryText = await page.$eval('.cust-try', (e) => e.textContent);
console.log('trying:', tryText);
if (!/Reach HT4/.test(tryText)) problems.push('trying on Royal does not say how to get it');
await page.locator('.cust-left').screenshot({ path: 'tests/screens/out/cust-try-royal.png' });
const local = await page.evaluate(() => window.__pvp.settings.s.skin);
if (/royal/.test(local)) problems.push('a locked cape was saved');
// the server refuses it even when sent directly
await fetch(`${API}/api/settings`, { method: 'PUT', headers: { 'content-type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ settings: { skin: local.replace('.frost.', '.royal.') } }) });
skin = (await me()).user.skin;
if (/royal/.test(skin)) problems.push('the server let a locked cape through');
await fetch(`${API}/api/settings`, { method: 'PUT', headers: { 'content-type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ settings: await page.evaluate(() => window.__pvp.settings.s) }) });

// ---- undo brings back the hat that was replaced
await page.click('.cust-try .btn');
await page.click('.cust-groups .chipbtn:text-is("Hats")');
await page.click('.cust-item:has-text("Cap")');
await page.click('.cust-head .btn:has-text("Undo")');
await page.waitForTimeout(200);
if (!/\.beanie\./.test(await page.evaluate(() => window.__pvp.settings.s.skin))) problems.push('undo did not bring back the beanie');

await page.close();
}

if (run('colors')) {
const page = await open({ width: 1366, height: 768 });
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'character', group: 'hat' }));
await page.waitForTimeout(1200);
await page.click('.cust-item:has-text("Beanie")');
// ---- your own colors: on a cape, and on a trail (any color, not only the ones shown)
const setAny = (label, hex) => page.$eval(`.anycolor[aria-label="${label}: any color"]`, (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, hex);
await page.click('.cust-groups .chipbtn:text-is("Capes")');
await page.click('.cust-item:has-text("Checker")');
await setAny('Cloth', '#123456');
await page.click('.cust-head .tab:has-text("Weapons and effects")');
await page.click('.cust-groups .chipbtn:text-is("Swing trails")');
await page.click('.cust-item:has-text("Ribbon")');
await setAny('Trail color', '#ab12cd');
// ---- a look for the axe alone: the other weapons keep theirs
await page.click('.cust-groups .chipbtn:text-is("Weapon looks")');
await page.click('.cust-item:has-text("Ivory")');
await page.click('.cust-row .seg button:text-is("Axe")');
await page.click('.cust-item:has-text("Tiger bands")');
await page.waitForTimeout(2600);
const sent = await (await fetch(`${API}/api/me`, { headers: { Authorization: `Bearer ${user.token}` } })).json();
console.log('server gear code:', sent.settings.gear, '| look code:', sent.user.skin);
if (!/123456/.test(sent.user.skin)) problems.push('the cape color did not reach the account');
if (!/ab12cd/.test(sent.settings.gear)) problems.push('the trail color did not reach the account');
if (!/ivory/.test(sent.settings.gear) || !/tiger/.test(sent.settings.gear)) problems.push('the look for the axe alone did not reach the account beside the shared one');
await page.locator('.cust-right').screenshot({ path: 'tests/screens/out/cust-axe-look.png' });
await page.click('.cust-item:has-text("Same as the others")');
if (/tiger/.test(await page.evaluate(() => window.__pvp.settings.s.gear))) problems.push('"Same as the others" did not take the axe look off');

// ---- the filters: New shows only the latest items, Locked only what is still to earn
const cards = () => page.$$eval('.cust-item', (els) => ({ n: els.length, locked: els.filter((e) => e.classList.contains('locked')).length }));
const all = await cards();
await page.click('.cust-tools .seg button:text-is("Locked")');
const lk = await cards();
await page.click('.cust-tools .seg button:text-is("New")');
const nw = await cards();
await page.click('.cust-tools .seg button:text-is("All")');
console.log(`weapon looks: ${all.n} cards, ${lk.n} locked, ${nw.n} new`);
if (!(lk.n > 0 && lk.locked >= lk.n - 1 && lk.n < all.n)) problems.push('the Locked filter shows the wrong cards');
if (!(nw.n > 0 && nw.n < all.n)) problems.push('the New filter shows the wrong cards');

// ---- the achievements (in the profile): every goal says how far along you are; a click on a reward shows it on the character
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'unlocks' }));
await page.waitForSelector('.pgoals .ag', { timeout: 5000 });
const goals = await page.$$eval('.ag', (els) => els.map((e) => ({ how: e.querySelector('.gt b')?.textContent, bar: !!e.querySelector('.gp'), rewards: e.querySelectorAll('.coins, .agi').length })));
console.log(`achievements: ${goals.length} goals, first: ${goals[0]?.how}`);
if (goals.length < 100 || goals.some((g) => !g.how || !g.rewards || !g.bar)) problems.push('a goal has no text, no bar or no reward');
await page.screenshot({ path: 'tests/screens/out/cust-unlocks.png' });
await page.selectOption('.kitpick', 'mace_spear');
const mg = await page.$$eval('.ag .gt > b', (els) => els.map((e) => e.textContent));
if (!mg.length || mg.length >= goals.length || !mg.some((x) => /mace/i.test(x))) problems.push('the kit filter on Achievements does nothing');
await page.selectOption('.kitpick', '');
const rname = await page.$eval('.agi span', (e) => e.textContent);
await page.click('.agi');
await page.waitForSelector('.cust-item', { timeout: 5000 });
await page.waitForTimeout(300);
const back = await page.$$eval('.cust-item', (els) => els.map((e) => e.querySelector('.nm')?.textContent));
if (!back.includes(rname)) problems.push(`clicking the reward ${rname} did not show it in its list`);

// ---- the shop: a window of five, a price on everything, and what is tried on says what is missing
await page.click('.cust-head .tab:has-text("Shop")');
const shop = await page.evaluate(() => ({ win: document.querySelectorAll('.shopwin .pickc').length, n: document.querySelectorAll('.cust-item').length, priced: document.querySelectorAll('.cust-item .price').length }));
console.log(`shop: ${shop.win} in the window, ${shop.n} on the shelves, ${shop.priced} with a price`);
if (shop.win !== 5 || shop.n < 90 || shop.priced !== shop.n) problems.push('the shop is not complete');
await page.click('.shopwin .pickc');
await page.waitForTimeout(300);
if (!/coins to go/.test(await page.$eval('.cust-try', (e) => e.textContent)) || !(await page.$eval('.tryshop .btn.gold', (e) => e.disabled || e.classList.contains('disabled')))) problems.push('without coins the shop does not say how many are missing');
await page.screenshot({ path: 'tests/screens/out/cust-shop.png' });

// ---- presets: save, change, wear again
await page.click('.cust-head .tab:has-text("Presets")');
await page.click('.btn:has-text("Save what I wear now")');
await page.fill('.pop input', 'Frosty');
await page.click('.pop .btn:has-text("Save")');
await page.click('.cust-head .tab:has-text("Character")');
await page.click('.cust-groups .chipbtn:text-is("Skins")');
await page.click('.cust-item:has-text("Captain")');
await page.click('.cust-head .tab:has-text("Presets")');
await page.click('.cust-preset .btn:has-text("Wear")');
await page.waitForTimeout(200);
if (!/\.beanie\./.test(await page.evaluate(() => window.__pvp.settings.s.skin))) problems.push('wearing the preset did not bring back its look');
await page.screenshot({ path: 'tests/screens/out/cust-presets.png' });

await page.close();
}

if (run('editor')) {
const page = await open({ width: 1366, height: 768 });
// ---- the pixel editor: paint, then upload a file with a hole in the face, then save to the server
await page.evaluate(() => window.__pvp.nav.go('skineditor'));
await page.waitForTimeout(1200);
await page.click('.sked-tabs .chipbtn:has-text("Whole skin")');
await page.waitForTimeout(300);
const board = await page.$('.sked-board');
const bb = await board.boundingBox();
const px = (x, y) => ({ x: bb.x + ((x + 0.5) / 64) * bb.width, y: bb.y + ((y + 0.5) / 64) * bb.height });
await page.mouse.move(px(20, 22).x, px(20, 22).y);
await page.mouse.down();
for (let x = 20; x < 28; x++) await page.mouse.move(px(x, 24).x, px(x, 24).y);
await page.mouse.up();
await page.screenshot({ path: 'tests/screens/out/cust-editor.png' });
const pngB64 = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, 64, 64);
  g.clearRect(8, 8, 8, 8); // a see-through face: must be filled in
  return c.toDataURL('image/png').split(',')[1];
});
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.sked-right .btn:has-text("Upload a file")')]);
await chooser.setFiles({ name: 'test-skin.png', mimeType: 'image/png', buffer: Buffer.from(pngB64, 'base64') });
await page.waitForTimeout(600);
const toastText = await page.$$eval('.toast', (els) => els.map((e) => e.textContent).join(' | '));
console.log('upload toast:', toastText);
if (!/filled in/.test(toastText)) problems.push('see-through pixels were not reported as filled');
await page.click('.sked-right .btn:has-text("Save and wear")');
await page.waitForTimeout(2500);
const skin = (await me()).user.skin;
const up = /\.([0-9a-f]{16})(\.|$)/.exec(skin)?.[1] ?? '';
console.log('uploaded id:', up);
if (!/^[0-9a-f]{16}$/.test(up)) problems.push('the saved skin did not reach the account');
const got = await fetch(`${API}/api/skins/${up}.png`);
if (got.status !== 200 || got.headers.get('content-type') !== 'image/png') problems.push(`the stored skin is not served (${got.status})`);
// the server refuses a wrong size and a see-through body
const bad = await fetch(`${API}/api/skins`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ png: 'iVBORw0KGgo=', slim: true }) });
if (bad.status !== 400) problems.push('the server took a broken PNG');
const holey = await page.evaluate(() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#336699'; g.fillRect(0, 0, 64, 64);
  g.clearRect(20, 20, 4, 4);
  return c.toDataURL('image/png').split(',')[1];
});
const r2 = await (await fetch(`${API}/api/skins`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ png: holey, slim: true }) })).json();
console.log('see-through upload:', r2.error);
if (r2.ok) problems.push('the server took a see-through body');
const rep = await (await fetch(`${API}/api/skins/report`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify({ id: up }) })).json();
if (!rep.ok) problems.push('reporting a skin failed');
const own = await fetch(`${API}/api/owner/skins`, { headers: { Authorization: `Bearer ${user.token}` } });
if (own.status !== 403) problems.push('a player who is not the owner could see reported skins');
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'character', group: 'skin' }));
await page.waitForTimeout(1200);
await page.locator('.cust-left').screenshot({ path: 'tests/screens/out/cust-preview-upload.png' });
}

// ---- layouts: 1366x768, 1280x720, and 150% zoom on 1366x768 (911x512 CSS pixels)
if (run('layouts')) for (const [w, hh, sc, name] of [[1366, 768, 1, '1366'], [1280, 720, 1, '1280'], [911, 512, 1.5, '150']]) {
  const p = await open({ width: w, height: hh }, sc);
  for (const [route, params] of [['customize', { tab: 'character', group: 'top' }], ['customize', { tab: 'combat', group: 'trail' }], ['skineditor', {}]]) {
    await p.evaluate(([r, pr]) => window.__pvp.nav.go(r, pr), [route, params]);
    await p.waitForTimeout(900);
    const o = await overflow(p);
    if (o.length) problems.push(`${route} ${JSON.stringify(params)} at ${name}: sticks out: ${o.join(', ')}`);
    await p.screenshot({ path: `tests/screens/out/cust-layout-${name}-${route}${params.group ? '-' + params.group : ''}.png` });
  }
  await p.close();
}

console.log(errors.length ? `console errors:\n  ${errors.join('\n  ')}` : 'no console errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'customize: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
