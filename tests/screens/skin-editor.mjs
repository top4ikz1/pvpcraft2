/**
 * The skin editor in a real browser (development build): painting on the 3D character and in the big view, Mirror, a
 * quick drag without gaps, fills, lighter and darker, picking a color, the top layer and the eraser, hiding a part,
 * undo and redo, keys that do not leave the screen, starting from a ready-made skin, saving, and layouts at four
 * window sizes. Pictures go to tests/screens/out/sked-*.png. Needs the dev API and client.
 * Usage: node tests/screens/skin-editor.mjs [big] [three] [layout]   (nothing = all; each part takes about 40 s)
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const want = process.argv.slice(2);
const run = (n) => !want.length || want.includes(n);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'sked' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const problems = [], errors = [];
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };

async function open(viewport, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, reducedMotion: true }); window.__pvp.nav.reset('home'); window.__pvp.nav.go('skineditor'); });
  await page.waitForSelector('.sked-board');
  await page.waitForTimeout(900);
  return page;
}
const shot = (page, name) => page.screenshot({ path: `tests/screens/out/sked-${name}.png` });

for (const part of ['big', 'three'].filter(run)) {
  const page = await open({ width: 1366, height: 768 });
  const tool = (name) => page.click(`.sktool:has-text("${name}")`);
  const tab = async (name) => { await page.click(`.sked-tabs .chipbtn:has-text("${name}")`); await page.waitForTimeout(150); };
  const color = (hex) => page.evaluate((c) => { const i = document.querySelector('.sked .anycolor'); i.value = c; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }, hex);
  const layer = (name) => page.click(`.sked-under .seg button:has-text("${name}")`);
  /** A skin pixel as the editor would save it: read from the whole-skin sheet with the pointer away. */
  const read = async (list) => {
    await page.mouse.move(5, 5);
    const cur = await page.$eval('.sked-tabs .on', (e) => e.textContent);
    if (cur !== 'Whole skin') await tab('Whole skin');
    const out = await page.evaluate((l) => {
      const c = document.querySelector('.sked-board'), g = c.getContext('2d'), k = c.width / 64;
      return l.map(([x, y]) => [...g.getImageData(Math.round((x + 0.5) * k), Math.round((y + 0.5) * k), 1, 1).data].slice(0, 3).join(','));
    }, list);
    if (cur !== 'Whole skin') await tab(cur);
    return out;
  };
  /** Where a pixel of a named side is in the big view. */
  const at = (label, x, y, n = 0) => page.evaluate(([l, px, py, i]) => {
    const s = [...document.querySelectorAll('.sked-labels span')].filter((e) => e.textContent === l)[i].getBoundingClientRect();
    const w = { Front: 8, Back: 8, 'Right side': 8, 'Left side': 8, Top: 8, Bottom: 8 }[l] ?? 4;
    const cell = Number(document.querySelector('.sked').dataset.cell) || s.width / w;
    return { x: s.left + (px + 0.5) * cell, y: s.bottom + (py + 0.5) * cell };
  }, [label, x, y, n]);

  await page.mouse.move(5, 5);
  if (part === 'big') {
  await shot(page, 'open');
  await tool('Pencil');
  await color('#ff0000');
  // ---- the big view, with and without Mirror. The hair is drawn on the top layer, so paint the skin itself.
  await layer('Skin');
  let p = await at('Front', 1, 6);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(120);
  ok(/Head, front/.test(await page.textContent('.sked-where')), `the hint names the place: "${await page.textContent('.sked-where')}"`);
  await shot(page, 'hover');
  await page.mouse.down(); await page.mouse.up();
  ok((await read([[9, 14], [14, 14]])).join(' ') === '255,0,0 255,0,0', 'a click paints a cheek, Mirror paints the other one');
  await tool('Mirror');
  p = await at('Front', 2, 7);
  await page.mouse.click(p.x, p.y);
  let r = await read([[10, 15], [13, 15]]);
  ok(r[0] === '255,0,0' && r[1] !== '255,0,0', 'with Mirror off only one side is painted');
  // ---- a quick drag leaves no gaps
  await color('#00ff00');
  p = await at('Front', 0, 0);
  const q = await at('Front', 7, 0);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(q.x, q.y); await page.mouse.up();
  r = await read([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [8 + i, 8]));
  ok(r.every((c) => c === '0,255,0'), `one fast drag paints the whole row (${r.filter((c) => c === '0,255,0').length} of 8)`);
  // ---- undo and redo, by key
  await page.keyboard.press('Control+z');
  ok((await read([[12, 8]]))[0] !== '0,255,0', 'Ctrl+Z takes the whole drag back');
  await page.keyboard.press('Control+y');
  ok((await read([[12, 8]]))[0] === '0,255,0', 'Ctrl+Y brings it back');
  // ---- fill a speckled shirt in one click, keeping its light and dark spots
  await tab('Body');
  await tool('Fill');
  await color('#2040ff');
  await page.click('.skopt button:has-text("Whole side")');
  p = await at('Back', 3, 5);
  await page.mouse.click(p.x, p.y);
  const back = [];
  for (let y = 20; y < 32; y++) for (let x = 32; x < 40; x++) back.push([x, y]);
  r = await read(back);
  ok(r.every((c) => { const [a, b, d] = c.split(',').map(Number); return d > a && d > b; }), 'Fill colors the whole back');
  ok(new Set(r).size > 3, `and its light and dark spots stay (${new Set(r).size} shades)`);
  await shot(page, 'fill');
  // ---- lighter goes once per drag
  const one = (await read([[36, 25]]))[0];
  await tool('Lighter');
  p = await at('Back', 4, 5);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 3, p.y); await page.mouse.move(p.x, p.y + 2); await page.mouse.up();
  const two = (await read([[36, 25]]))[0];
  const near = one.split(',').every((v, i) => Math.abs(Number(v) + (255 - Number(v)) * 0.1 - Number(two.split(',')[i])) <= 1);
  ok(near, `Lighter changes a pixel once in a stroke (${one} to ${two})`);
  // ---- pick a color, then the pencil is back
  await tool('Pick color');
  p = await at('Back', 4, 5);
  await page.mouse.click(p.x, p.y);
  const picked = await page.$eval('.sked .anycolor', (e) => e.value);
  const rgb = [1, 3, 5].map((i) => parseInt(picked.slice(i, i + 2), 16)).join(',');
  ok(rgb === two, `Pick color takes the pixel's color (${rgb})`);
  ok(!(await page.$eval('.sktool:has-text("Pick color")', (e) => e.classList.contains('on'))), 'and goes back to painting');

  } else {
  // ---- on the 3D character
  await page.click('.skturn button:has-text("Front")');
  await page.click('.skturn button:has-text("All")');
  await page.waitForTimeout(500);
  await color('#ff00ff');
  const s = await (await page.$('.sked-stage')).boundingBox();
  const mid = { x: s.x + s.width / 2, y: s.y + s.height * 0.42 }; // the chest
  await page.mouse.move(mid.x, mid.y);
  await page.waitForTimeout(150);
  const says = await page.textContent('.sked-where');
  ok(/^Body, front/.test(says), `the pointer on the chest says so: "${says}"`);
  await shot(page, '3d-hover');
  await page.mouse.down(); await page.mouse.move(mid.x + 14, mid.y + 6); await page.mouse.up();
  const front = [];
  for (let y = 20; y < 32; y++) for (let x = 20; x < 28; x++) front.push([x, y], [x, y + 16]);
  const pink = (await read(front)).filter((c) => c === '255,0,255').length;
  ok(pink >= 3, `dragging on the character paints it (${pink} pixels)`);
  ok(await page.$eval('.sked-tabs .on', (e) => e.textContent) === 'Body', 'the big view shows the part painted on the character');
  // beside the character: turns, paints nothing
  const total = async () => (await read(front)).join('|');
  const was = await total();
  await page.mouse.move(s.x + 14, s.y + 30); await page.mouse.down(); await page.mouse.move(s.x + 120, s.y + 34, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(300);
  ok(await total() === was, 'dragging beside the character paints nothing');
  await page.mouse.move(5, 5);
  await shot(page, '3d-turned');
  // ---- hiding an arm
  await page.click('.skdoll .p-larm');
  await page.click('.skturn button:has-text("Left")');
  await page.waitForTimeout(400);
  await page.mouse.move(mid.x, mid.y);
  await page.waitForTimeout(150);
  ok(/^Body, left side/.test(await page.textContent('.sked-where')), `with the arm hidden the side of the body can be reached: "${await page.textContent('.sked-where')}"`);
  await page.mouse.move(5, 5);
  await shot(page, 'arm-hidden');
  await page.click('.skdoll .p-larm');
  // ---- the top layer: paint on an empty spot, then erase it
  await tab('Arms');
  await layer('Top layer');
  await color('#ffff00');
  await page.waitForTimeout(150);
  await shot(page, 'arms-top');
  const spot = await page.evaluate(() => {
    const l = [...document.querySelectorAll('.sked-labels span')].filter((e) => e.textContent === 'Front')[0].getBoundingClientRect();
    return { x: l.left + l.width / 2, y: l.bottom + l.width / 2 };
  });
  const emptySleeve = [];
  for (let y = 36; y < 48; y++) for (let x = 44; x < 47; x++) emptySleeve.push([x, y]);
  const yellow = async () => (await read(emptySleeve)).filter((c) => c === '255,255,0').length;
  await page.mouse.click(spot.x, spot.y);
  ok(await yellow() === 1, 'the top layer takes paint where it was empty');
  await tool('Eraser');
  await page.mouse.click(spot.x, spot.y);
  ok(await yellow() === 0, 'and the eraser removes it');
  // ---- keys stay in the editor
  for (const k of ['b', 'g', 'l', 'd', 'i', 'x', 'm', '3']) await page.keyboard.press(k);
  ok(await page.evaluate(() => window.__pvp.nav.id) === 'skineditor', 'the tool keys do not leave the screen');
  // ---- whole skin, start from, save
  await tab('Whole skin');
  await shot(page, 'sheet');
  await page.click('.sked-file .btn:has-text("Start from")');
  await page.waitForTimeout(400);
  await shot(page, 'start');
  await page.click('.skstart button >> nth=3');
  await page.waitForTimeout(400);
  await tab('Head');
  await layer('What I see');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(700);
  await shot(page, 'started');
  await page.click('.btn:has-text("Save and wear")');
  await page.waitForTimeout(2500);
  const me = await (await fetch(`${API}/api/me`, { headers: { Authorization: `Bearer ${user.token}` } })).json();
  ok(/\.[0-9a-f]{16}$/.test(me.user.skin), 'Save and wear stores the skin on the account');
  }
  await page.close();
}

if (run('layout')) {
  for (const [w, hh, sc, name] of [[1366, 768, 1, '1366'], [1280, 720, 1, '1280'], [1366, 640, 1, 'chromebook'], [1024, 640, 1, '1024'], [911, 512, 1.5, '150'], [1920, 1080, 1, '1920']]) {
    const page = await open({ width: w, height: hh }, sc);
    const bad = await page.evaluate(() => {
      const W = document.documentElement.clientWidth, out = [];
      for (const e of document.querySelectorAll('.sked *')) {
        const r = e.getBoundingClientRect();
        if (r.width && r.right > W + 2) out.push(`${e.className || e.tagName} sticks out`);
      }
      for (const e of document.querySelectorAll('.sked button, .sked-labels span')) if (e.scrollWidth > e.clientWidth + 2 && !e.closest('.sked-labels')) out.push(`"${e.textContent}" is cut`);
      // On a computer or a Chromebook Save is on the screen without scrolling.
      const save = document.querySelector('.sked-file .primary').getBoundingClientRect(), foot = document.querySelector('.mbar').getBoundingClientRect().top;
      if (W > 1020 && save.bottom > foot) out.push(`Save is below the edge (${Math.round(save.bottom)} of ${Math.round(foot)})`);
      const b = document.querySelector('.sked-boardbox');
      if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) out.push('the big view does not fit its box');
      return [...new Set(out)];
    });
    ok(!bad.length, `fits at ${name}${bad.length ? `: ${bad.join('; ')}` : ''}`);
    await shot(page, `layout-${name}`);
    for (const t of ['Arms', 'Legs']) {
      await page.click(`.sked-tabs .chipbtn:has-text("${t}")`);
      await page.waitForTimeout(400);
      const fits = await page.evaluate(() => { const b = document.querySelector('.sked-boardbox'); return b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1; });
      ok(fits, `${t} fit at ${name}`);
    }
    await shot(page, `layout-${name}-legs`);
    await page.close();
  }
}

console.log(errors.length ? `console errors:\n  ${errors.join('\n  ')}` : 'no console errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'skin editor: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
