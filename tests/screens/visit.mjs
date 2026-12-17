/**
 * Automated visit of every screen (spec section 44): 1366x768, 1280x720 and 150% zoom. For each screen it checks
 * that nothing is clipped sideways, that there is a way out (Back, the side bar, or a button), and that the console
 * has no errors. Screenshots go to tests/screens/out/.
 *
 * Needs the dev API (port 8790) and dev client (port 5190) running. Run: node tests/screens/visit.mjs [only]
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
mkdirSync(OUT, { recursive: true });
const API = 'http://127.0.0.1:8790';
const APP = 'http://127.0.0.1:5190';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const only = process.argv[2] ?? '';

const SIZES = [
  { name: '1366x768', w: 1366, h: 768, scale: 1 },
  { name: '1280x720', w: 1280, h: 720, scale: 1 },
  // 150% browser zoom on a 1366x768 screen: the page sees 911x512 CSS pixels drawn 1.5x.
  { name: '1366x768@150', w: 911, h: 512, scale: 1.5 },
];

const SCREENS = [
  { id: 'login', auth: false },
  { id: 'register', auth: false },
  { id: 'forgot', auth: false },
  { id: 'rules', auth: false },
  { id: 'setup', auth: true },
  { id: 'home', auth: true },
  { id: 'play', auth: true },
  { id: 'profile', auth: true },
  { id: 'settings', auth: true, params: { tab: 'controls' } },
  { id: 'settings', auth: true, params: { tab: 'video' }, tag: 'video' },
  { id: 'settings', auth: true, params: { tab: 'account' }, tag: 'account' },
  { id: 'game', auth: true, params: { mode: 'bot', level: 1 } },
  // Stage 3: a kit with two hands and a hazard map, the tutorial, a lesson, and the Training card on Play.
  { id: 'game', auth: true, params: { mode: 'bot', level: 1, kit: 'mace_spear', map: 'frostforge' }, tag: 'mace' },
  { id: 'game', auth: true, params: { mode: 'tutorial' }, tag: 'tutorial' },
  { id: 'game', auth: true, params: { mode: 'lesson', lesson: 'uhc-bow' }, tag: 'lesson' },
  { id: 'play', auth: true, params: { training: true }, tag: 'training' },
  { id: 'result', auth: true, params: 'RESULT' },
];

async function newUser() {
  const username = `scr${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'screens-test-pass' }) });
  const j = await res.json();
  if (!j.ok) throw new Error(`register failed: ${JSON.stringify(j)}`);
  return { username, token: j.token };
}

const RESULT = {
  data: {
    kind: 'bot', me: 0, winner: 0, score: [3, 1], level: 1, kit: 'axe_shield', map: 'vine_court',
    who: [{ nick: 'Tester', username: 'tester', skin: 's2', bot: false, connected: true }, { nick: 'Normal bot', username: 'bot', skin: 's5', bot: true, connected: true }],
    stats: [
      { swings: 40, hits: 26, damageDealt: 71.5, damageTaken: 48, crits: 5, sprintHits: 9, longestCombo: 5, roundsWon: 3 },
      { swings: 38, hits: 18, damageDealt: 48, damageTaken: 71.5, crits: 1, sprintHits: 3, longestCombo: 3, roundsWon: 1 },
    ],
    rounds: [{ winner: 0, secs: 41, hpLeft: 7 }, { winner: 1, secs: 52, hpLeft: 0 }, { winner: 0, secs: 48, hpLeft: 4 }, { winner: 0, secs: 41, hpLeft: 9 }],
    durationS: 182, forfeit: false,
  },
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const user = await newUser();
const problems = [];
let shots = 0;

for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.scale });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  // Fresh settings each size, set up as done so Home is the start screen.
  await page.addInitScript(([token]) => {
    localStorage.setItem('pvp2.token', token);
  }, [user.token]);
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '', null, { timeout: 15000 });
  for (const sc of SCREENS) {
    const tag = `${sc.id}${sc.tag ? `-${sc.tag}` : ''}`;
    if (only && !tag.includes(only)) continue;
    errors.length = 0;
    await page.evaluate(([id, auth, params]) => {
      const p = window.__pvp;
      if (!auth && p.account.user) { /* auth screens are visited logged in too: they still render */ }
      p.nav.reset('home');
      if (id !== 'home') p.nav.go(id, params);
    }, [sc.id, sc.auth, sc.params === 'RESULT' ? RESULT : (sc.params ?? {})]);
    await page.waitForTimeout(sc.id === 'game' ? 2500 : 900);
    const file = join(OUT, `${size.name}-${tag}.png`);
    await page.screenshot({ path: file });
    shots++;
    const check = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const out = [];
      for (const el of document.querySelectorAll('#app *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        // Inside a scrolling area is fine; sticking out of the window sideways is clipping.
        if (r.right > vw + 2 && !el.closest('.tabs, .results, .gover, .board')) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').join('.')} right=${Math.round(r.right)} vw=${vw}`);
      }
      const way = !!document.querySelector('.backbtn, .nav[data-nav], .gover.on .btn, .btn');
      return { overflow: out.slice(0, 5), way, screen: window.__pvp.nav.id };
    });
    if (check.overflow.length) problems.push(`${size.name} ${tag}: sticks out sideways: ${check.overflow.join(' | ')}`);
    if (!check.way) problems.push(`${size.name} ${tag}: no way out`);
    if (check.screen !== sc.id) problems.push(`${size.name} ${tag}: ended on ${check.screen}`);
    const errs = errors.filter((e) => !/Failed to load resource.*(401|404)/.test(e));
    if (errs.length) problems.push(`${size.name} ${tag}: console errors: ${errs.slice(0, 3).join(' | ')}`);
  }
  await ctx.close();
}
await browser.close();
console.log(`${shots} screenshots in ${OUT}`);
if (problems.length) {
  console.log(`${problems.length} problems:`);
  for (const p of problems) console.log(` - ${p}`);
  process.exitCode = 1;
} else console.log('No problems found.');
