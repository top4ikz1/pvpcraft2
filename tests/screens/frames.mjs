/**
 * The gold frame around whatever is chosen must be whole on all four sides, on every screen. (The owner's picture of
 * 2026-12-22: the frame around "Capes" had no right edge, because the next button was drawn over it.)
 *
 * Every chosen thing is measured where it is, and then once more with a neighbor in the middle of its group chosen, so
 * a frame that is only whole on the last button is found too. Real pixels are read, not styles. The gold may lie outside
 * the box or, since the detailed look, just inside it; both are read where they should be.
 *
 * Needs the dev API (8790) and the dev client (5190). Run: node tests/screens/frames.mjs [part of a screen name]
 */
import { chromium } from './browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(OUT, { recursive: true });
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const only = process.argv[2] ?? '';

const cust = (tab, groups) => groups.map((group) => ({ name: `customize-${tab}-${group}`, id: 'customize', params: { tab, group } }));
const SCREENS = [
  { name: 'play', id: 'play' },
  { name: 'play-training', id: 'play', params: { training: true } },
  { name: 'news', id: 'news' },
  { name: 'ideas', id: 'news', params: { tab: 'ideas' } },
  ...['controls', 'video', 'menus', 'hud', 'style', 'effects', 'audio', 'access', 'account'].map((tab) => ({ name: `settings-${tab}`, id: 'settings', params: { tab } })),
  ...cust('character', ['skin', 'body', 'hair', 'top', 'cape', 'hat', 'acc', 'draw']),
  ...cust('combat', ['weapon', 'shield', 'trail', 'hitsound', 'emote']),
  ...cust('profile', ['banner', 'title', 'badge', 'stats']),
  { name: 'customize-unlocks', id: 'customize', params: { tab: 'unlocks' } },
  { name: 'customize-presets', id: 'customize', params: { tab: 'presets' } },
  { name: 'profile', id: 'profile' },
  ...['skin', 'body', 'extras', 'name', 'banner', 'menus', 'hud', 'cross', 'effects', 'sound', 'controls', 'graphics', 'kit', 'safety'].map((step) => ({ name: `setup-${step}`, id: 'setup', params: { step, again: true } })),
].filter((s) => s.name.includes(only));

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `fr${Date.now().toString(36).slice(-7)}${Math.floor(Math.random() * 90 + 10)}`, password: 'screens-test-pass' }) })).json();
if (!user.ok) throw new Error('no test account');

const bad = [];
let checked = 0;

async function run(list) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 1300 } });
  const eye = await browser.newPage();
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, quality: 'low', reduceMotion: true }));
  // Hold everything still: a frame that is sliding in is not a broken frame.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });

  /** Every frame in view: its box and how far out the gold starts and ends. */
  const frames = (move) => page.evaluate((move) => {
    const GOLD = /rgb\(24\d, 19\d, 6\d\) 0px 0px 0px (\d+)px( inset)?/, RING = /rgba?\([^)]*\) 0px 0px 0px (\d+)px(?! inset)/g;
    const ring = (el) => GOLD.test(getComputedStyle(el).boxShadow);
    if (move) {
      // Choose a neighbor in the middle of the group instead (looks only).
      const done = new Set();
      for (const el of [...document.querySelectorAll('.on')].filter(ring)) {
        if (done.has(el.parentElement)) continue;
        done.add(el.parentElement);
        const base = el.classList[0] ?? '';
        const mates = [...el.parentElement.children].filter((x) => x.tagName === el.tagName && (x.classList[0] ?? '') === (base === 'on' ? '' : base) || x === el);
        if (mates.length < 2) continue;
        const to = mates[Math.floor((mates.length - 1) / 2)];
        el.classList.remove('on');
        to.classList.add('on');
      }
    }
    const out = [];
    for (const el of document.querySelectorAll('#app *')) {
      const sh = getComputedStyle(el).boxShadow;
      const g = GOLD.exec(sh);
      if (!g) continue;
      const r = el.getBoundingClientRect();
      const inside = !!g[2], to = inside ? 0 : Number(g[1]);
      if (r.width < 8 || r.left < to || r.top < to || r.right > innerWidth - to || r.bottom > innerHeight - to) continue;
      // Under a popup or scrolled out of its box: not on show.
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!at || !(el.contains(at) || at.contains(el))) continue;
      // Half scrolled out of its box: the cut is the scrolling, not a neighbor.
      let cut = false;
      for (let p = el.parentElement; p && !cut; p = p.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
        const b = p.getBoundingClientRect();
        cut = r.top - to < b.top || r.bottom + to > b.bottom;
      }
      if (cut) continue;
      const from = inside ? -Number(g[1]) : Math.max(0, ...[...sh.matchAll(RING)].map((m) => Number(m[1])).filter((n) => n < to));
      out.push({ what: `${el.className} "${(el.textContent || el.title || el.getAttribute('aria-label') || '').trim().slice(0, 24)}"`, l: r.left, t: r.top, w: r.width, h: r.height, from, to });
    }
    return out;
  }, move);

  /** The sides of each frame whose gold is not there. */
  const look = async (list, png) => eye.evaluate(async ({ list, b64 }) => {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, im.width, im.height).data;
    const gold = (px, py) => {
      const i = (Math.round(py) * im.width + Math.round(px)) * 4;
      return d[i] > 190 && d[i + 1] > 140 && d[i + 2] < 150 && d[i] - d[i + 2] > 80;
    };
    return list.map((f) => {
      // The middle of the gold band, and half a pixel either way for boxes that sit between pixels.
      const m = (f.from + f.to) / 2, miss = [];
      for (const [side, at] of [
        ['left', (k, o) => [f.l - m + o - 0.5, f.t + f.h * k]], ['right', (k, o) => [f.l + f.w + m + o - 0.5, f.t + f.h * k]],
        ['top', (k, o) => [f.l + f.w * k, f.t - m + o - 0.5]], ['bottom', (k, o) => [f.l + f.w * k, f.t + f.h + m + o - 0.5]],
      ]) if ([0.2, 0.5, 0.8].some((k) => ![-1, 0, 1].some((o) => gold(...at(k, o))))) miss.push(side);
      return miss;
    });
  }, { list, b64: png.toString('base64') });

  for (const s of list) {
    await page.evaluate(([id, p]) => {
      window.__pvp.nav.reset('home');
      window.__pvp.nav.go(id, p);
    }, [s.id, s.params ?? {}]);
    await page.waitForTimeout(700);
    for (const move of [false, true]) {
      let list = await frames(move), png, miss;
      // Pictures that arrive late push things down: measure before and after, until both agree.
      for (let n = 0; n < 8; n++) {
        png = await page.screenshot();
        const again = await frames(false);
        const same = JSON.stringify(again) === JSON.stringify(list);
        list = again;
        if (same) break;
      }
      miss = await look(list, png);
      checked += list.length;
      const wrong = list.map((f, i) => ({ f, miss: miss[i] })).filter((x) => x.miss.length);
      if (wrong.length) writeFileSync(join(OUT, `frames-${s.name}${move ? '-moved' : ''}.png`), png);
      for (const { f, miss } of wrong) bad.push(`${s.name}${move ? ' (neighbor chosen)' : ''}: ${f.what} has no ${miss.join(', ')} edge`);
    }
  }
}
// Two pages at once: half the time, and still light on the computer.
await Promise.all([0, 1].map((n) => run(SCREENS.filter((_, i) => i % 2 === n))));
await browser.close();
console.log(`${checked} gold frames checked on ${SCREENS.length} screens`);
for (const b of bad) console.log(` - ${b}`);
if (bad.length || !checked) process.exitCode = 1;
else console.log('Every frame is whole.');
