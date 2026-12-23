/**
 * The accent colour reaches every button and highlight (owner, 2026-12-14: "when u switch the accent color to like red
 * make it so all the buttons are red not partialy red, partialy blue"). With a red accent, every menu screen and the
 * match start card are scanned: no element may still draw the default blue in its text, background, border, outline
 * or shadow. Prints what it finds and writes tests/screens/out/accent-<look>-<screen>.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/accent.mjs [hex accent, default ff3b3b]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const ACCENT = (process.argv[2] ?? 'ff3b3b').toLowerCase();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'acc' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate((a) => { window.__pvp.settings.patch({ setupDone: true, accent: a }); }, ACCENT);

/** Elements whose own colours are still the default blue family (blue well above red and green). */
const scan = () => page.evaluate(() => {
  const out = new Map();
  const blue = (s) => {
    for (const m of s.matchAll(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/g)) {
      const [r, g, b, a] = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
      if (a > 0.05 && b > 150 && b - r > 70 && b - g > 25) return m[0];
    }
    return null;
  };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (el.closest('svg[aria-label="PvPCraft 2"]')) continue; // the game logo keeps its own colours (the brand, not a button)
    // Fixed colours on purpose: the big Updates button is purple so everybody sees it (owner 2026-12-17: "the button is
    // big and everybody can see the button"), the CASUAL tag marks casual kits (a label, not a button), and each game
    // mode has its own colour, like the kits (Custom Lobby is purple).
    if (el.closest('.newsbtn, .cas, .mode.m-custom')) continue;
    for (const p of ['color', 'background-color', 'background-image', 'border-top-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke']) {
      const v = cs.getPropertyValue(p);
      if (p.startsWith('border') && parseFloat(cs.getPropertyValue(p.replace('color', 'width'))) === 0) continue;
      if (p === 'outline-color' && cs.outlineStyle === 'none') continue;
      if ((p === 'fill' || p === 'stroke') && el.namespaceURI !== 'http://www.w3.org/2000/svg') continue;
      const hit = blue(v);
      if (hit) {
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
        const key = `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} ${p}`;
        if (!out.has(key)) out.set(key, `${hit} "${(el.textContent ?? '').trim().slice(0, 24)}"`);
      }
    }
  }
  return [...out.entries()];
});

let total = 0, look = 'block';
async function screen(name, go) {
  await go();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screens/out/accent-${look}-${name}.png` });
  const found = await scan();
  total += found.length;
  console.log(`${found.length ? 'BLUE' : 'ok  '} ${look} ${name}${found.length ? ': ' + found.length : ''}`);
  for (const [k, v] of found.slice(0, 25)) console.log(`       ${k}: ${v}`);
}
const nav = (id, params) => () => page.evaluate(([i, p]) => window.__pvp.nav.reset(i, p), [id, params ?? {}]);
// One menu look since 2026-12-17 (Forged).
for (look of ['forged']) {
  await screen('home', nav('home'));
  await screen('play', nav('play'));
  await screen('training', nav('play', { training: true }));
  await screen('customize', nav('customize'));
  await screen('profile', nav('profile'));
  await screen('settings', nav('settings'));
  await screen('rankings', nav('rankings'));
}
look = 'forged';
await screen('game', async () => {
  await page.evaluate(() => window.__pvp.nav.go('game', { mode: 'training', level: 1, kit: 'sword', map: 'petal_garden' }));
  await page.waitForSelector('.gover.on .resume', { timeout: 20000 });
});
console.log(total ? `${total} places still blue` : 'every place follows the accent');
console.log('page errors:', errors.length ? errors.slice(0, 3) : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (total || errors.length) process.exitCode = 1;
