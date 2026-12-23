/**
 * Profile customization in a real browser (stage 4, sections 22 and 27): the banner builder, a title, badges,
 * showcased stats, the accent colour (a dark pick is lifted until it reads well) and the menu background (arena and
 * time of day). Each pick must be saved to the account and shown in the profile header.
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/profile-custom.mjs
 * Screenshots: tests/screens/out/prof-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'pc' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const saved = async () => (await (await fetch(`${API}/api/me`, { headers: { authorization: `Bearer ${user.token}` } })).json()).settings ?? {};
const errors = [];

const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true }); window.__pvp.nav.reset('home'); });
const s = (k) => page.evaluate((k) => window.__pvp.settings.s[k], k);
const group = async (g) => {
  await page.evaluate((g) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('customize', { tab: 'profile', group: g }); }, g);
  await sleep(700);
};
/** The accent and the menu background are in Settings since 2026-12-15. */
const look = async () => {
  await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'menus' }); });
  await sleep(700);
};
const flush = () => page.evaluate(() => window.__pvp.settings.flush());

// ------------------------------------------------------------------ banner
await group('banner');
const before = await s('banner');
const art0 = await page.evaluate(() => document.querySelector('.bprev canvas').toDataURL());
await page.locator('.bgrid.pattern .bopt').nth(4).click();
await sleep(150);
await page.locator('.bgrid.emblem .bopt').nth(3).click();
await sleep(150);
await page.locator('.cust-row:has(b:text-is("Background")) .sw').nth(6).click();
await sleep(300);
const banner = await s('banner');
const art1 = await page.evaluate(() => document.querySelector('.bprev canvas').toDataURL());
check(banner !== before && art1 !== art0, `banner: pattern, emblem and background change the code and the preview (${before} -> ${banner})`);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${OUT}/prof-banner.png` });
await page.click('.btn:has-text("Random banner")');
await sleep(200);
check((await s('banner')) !== banner, 'banner: Random banner makes a new one');
await page.locator('.bgrid.pattern .bopt').nth(4).click();
await sleep(100);
const finalBanner = await s('banner');

// ------------------------------------------------------------------ title
await group('title');
const title = page.locator('.cust-item:not(.locked)').nth(2);
const titleName = (await title.locator('.nm, b').first().textContent().catch(() => '')) ?? '';
await title.click();
await sleep(300);
check(/title/.test(await s('gear')) || (await page.locator('.cust-item.on').count()) > 0, `title: picked "${titleName.trim()}"`);

// ------------------------------------------------------------------ badges (3 at most)
await group('badge');
const free = page.locator('.cust-item:not(.locked)');
const nFree = await free.count();
for (let i = 0; i < Math.min(4, nFree); i++) { await free.nth(i).click(); await sleep(200); }
const badges = await s('badges');
check(badges.length === Math.min(3, nFree), `badges: ${badges.length} picked, the 4th is refused (${badges.join(', ')})`);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${OUT}/prof-badges.png` });

// ------------------------------------------------------------------ showcased stats (order kept, 4 at most)
await group('stats');
await page.click('.btn:has-text("Default")');
await sleep(150);
// Each click redraws the list, so untick the first ticked one until none is left.
for (let i = 0; i < 6 && (await page.locator('.showopt.on').count()); i++) { await page.locator('.showopt.on').first().click(); await sleep(150); }
const opts = page.locator('.showopt');
const order = [3, 0, 5, 1, 2];
for (const i of order) { await opts.nth(i).click(); await sleep(150); }
const show = await s('showcase');
const labels = await opts.evaluateAll((els) => els.map((e) => e.querySelector('.nm').textContent));
check(show.length === 4 && (await page.locator('.showopt.on .ord').first().textContent()) !== '', `stats: 4 kept in the order ticked (${show.join(', ')})`);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${OUT}/prof-stats.png` });

// ------------------------------------------------------------------ accent: a dark pick is lifted
await look();
await page.locator('.anycolor').first().evaluate((el) => { el.value = '#301040'; el.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(400);
const acc = await page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  const hex = (v) => v.trim().replace('#', '');
  const lum = (h) => { const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const a = hex(cs.getPropertyValue('--accent')), hi = hex(cs.getPropertyValue('--accent-hi')), ink = hex(cs.getPropertyValue('--accent-ink'));
  return { a, hi, ink, panel: ratio(a, '121826'), text: ratio(hi, '0a0d14'), button: ratio(a, ink), note: [...document.querySelectorAll('p[role="status"]')].map((e) => e.textContent).join(' ') };
});
check(await s('accent') === '301040' && acc.a !== '301040', `accent: dark #301040 saved and shown lifted as #${acc.a}`);
check(acc.panel >= 3 && acc.text >= 4.5 && acc.button >= 4.5, `accent: readable (on panels ${acc.panel.toFixed(2)}:1, text ${acc.text.toFixed(2)}:1, button text ${acc.button.toFixed(2)}:1)`);
check(/lifted/.test(acc.note), 'accent: the screen says it was lifted');
await page.mouse.move(5, 5);
await page.screenshot({ path: `${OUT}/prof-accent-dark.png` });
await page.locator('.anycolor').first().evaluate((el) => { el.value = '#ffd23c'; el.dispatchEvent(new Event('change', { bubbles: true })); });
await sleep(400);
const ink = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-ink').trim());
check(ink !== '#ffffff', `accent: a light yellow gets dark button text (${ink})`);
await page.screenshot({ path: `${OUT}/prof-accent-light.png` });
await page.locator('.sw').nth(3).click();
await sleep(300);
const accent = await s('accent');

// ------------------------------------------------------------------ menu background
const maps = page.locator('.mbg');
check((await maps.count()) === 22, 'menu background: all 22 arenas to pick from');
// A daylight arena (the neon cities are always at night, so the time of day would not show on them).
await page.locator('.mbg', { hasText: "Kraken's Cove" }).click();
await sleep(300);
for (const t of ['Night', 'Sunset']) {
  await page.click(`.seg button:text-is("${t}")`);
  await sleep(1500);
  await page.mouse.move(5, 5);
  await page.screenshot({ path: `${OUT}/prof-menubg-${t.toLowerCase()}.png` });
  check(await s('menuTime') === t.toLowerCase(), `menu background: ${t} picked`);
}
const menuMap = await s('menuMap');
check(menuMap !== 'sky_dojo', `menu background: arena ${menuMap} picked`);

// ------------------------------------------------------------------ saved to the account
await flush();
await sleep(300);
const st = await saved();
check(st.banner === finalBanner && JSON.stringify(st.badges) === JSON.stringify(badges) && JSON.stringify(st.showcase) === JSON.stringify(show)
  && st.accent === accent && st.menuMap === menuMap && st.menuTime === 'sunset', 'everything is saved to the account');

// ------------------------------------------------------------------ the profile header shows it, after a reload
await page.reload();
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('profile'); });
await sleep(1500);
const head = await page.evaluate(() => ({
  banner: !!document.querySelector('.phead .pbanner'),
  title: document.querySelector('.phead .ptitle')?.textContent ?? '',
  badges: document.querySelectorAll('.phead .pbadge').length,
  stats: [...document.querySelectorAll('.phead .pshow > div span')].map((e) => e.textContent),
}));
check(head.banner && head.title !== '' && head.badges === badges.length && head.stats.length === 4,
  `profile header: banner, title "${head.title}", ${head.badges} badges, stats ${head.stats.join(' / ')}`);
const want = show.map((id) => labels[order[show.indexOf(id)]]);
check(JSON.stringify(head.stats) === JSON.stringify(want), `profile header: stats in the order ticked (${want.join(' / ')})`);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${OUT}/prof-header.png` });
await page.setViewportSize({ width: 1280, height: 720 });
await sleep(500);
await page.screenshot({ path: `${OUT}/prof-header-1280.png` });
const over = await page.evaluate(() => [...document.querySelectorAll('.phead *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > document.documentElement.clientWidth + 1; }).length);
check(over === 0, `profile header fits at 1280x720 (${over} sticking out)`);

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
console.log(fails.length || errors.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'profile customization: all checks passed');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
