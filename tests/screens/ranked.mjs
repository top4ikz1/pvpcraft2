/**
 * Stage 8 on screen (development build): the ranked switch on Home, the rankings, quests with their one swap a day, the
 * season's row, today's event, the boss of the week and the bot ladder played to the end, what the result says about them,
 * and buying something in the shop with the coins that came in. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/ranked.mjs   Screenshots: tests/screens/out/rk-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const problems = [], errors = [];
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) problems.push(text); };
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'rk' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 650 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tips: false, quality: 'low', finalKill: false }); window.__pvp.nav.reset('home'); });
const wait = (ms) => page.waitForTimeout(ms), shot = (n) => page.screenshot({ path: `${OUT}/rk-${n}.png` }), go = async (id, p = {}) => { await page.evaluate(([i, q]) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go(i, q); }, [id, p]); await wait(900); };
const coins = () => page.evaluate(() => window.__pvp.progress.mine?.coins ?? -1);
const fits = async (what) => {
  for (const [w, h] of [[1366, 650], [1280, 720], [911, 512]]) {
    await page.setViewportSize({ width: w, height: h });
    await wait(200);
    const out = await page.evaluate(() => [...document.querySelectorAll('.screen *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.right > innerWidth + 2 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sline, .chal, .sbanner, canvas, .stage3d, .rkplate, .ring'); }).slice(0, 3).map((e) => e.className));
    check(!out.length, `${what} at ${w}x${h}: nothing sticks out at the side${out.length ? ` (${out.join(' | ')})` : ''}`);
  }
  await page.setViewportSize({ width: 1366, height: 650 });
};

// ---- Home and the rankings
await wait(1200);
check((await page.locator('.kslots .kslot').count()) === 6, 'ranked shows its six kits on Home');
await page.locator('.rksw button', { hasText: 'Casual' }).click();
await wait(400);
check((await page.locator('.kslots .kslot').count()) >= 14, 'casual shows every kit');
await page.locator('.rksw button', { hasText: 'Ranked' }).click();
await go('ranks');
check((await page.locator('.rktabs .tab').count()) === 9, 'the rankings have overall, seven ladders and the week');
check((await page.locator('.rkside').innerText()).includes('No tier yet'), 'without a tier my card says so');
await page.locator('.rktabs .tab').nth(1).click();
await wait(400);
check((await page.locator('.tcol').count()) === 5, 'a kit shows its five tiers');

// ---- quests
await go('events', { tab: 'quests' });
check((await page.locator('.quest:not(.week)').count()) >= 3 && (await page.locator('.quest.week').count()) >= 3, 'three quests a day and three a week');
const was = await page.$$eval('.quest:not(.week)', (e) => e.map((x) => x.dataset.quest));
await page.locator('.qswap').first().click();
await wait(700);
const now = await page.$$eval('.quest:not(.week)', (e) => e.map((x) => x.dataset.quest));
check(was.filter((x) => !now.includes(x)).length === 1, `one quest was swapped (${was.find((x) => !now.includes(x))} for ${now.find((x) => !was.includes(x))})`);
check(await page.locator('.qswap').first().isDisabled(), 'and only one a day');
await fits('quests');
await page.locator('[data-ev=season]').click();
await wait(500);
check((await page.locator('.sstep').count()) === 10, 'the season has ten steps');
await fits('the season');
await page.locator('[data-ev=challenges]').click();
await wait(500);
check((await page.locator('.rung').count()) === 12 && (await page.locator('.rung.here').count()) === 1, 'twelve rungs, one to fight now');
await page.locator('.rung').nth(4).click();
await wait(300);
check((await page.evaluate(() => window.__pvp.nav.id)) === 'events', 'a rung too high does not start');
await fits('challenges');

/** Fight until the match is over: walks up and hits. The other one is made weak first (development test only). */
async function win(shotName, score) {
  await page.waitForSelector('.gover .resume', { timeout: 15_000 });
  await page.click('.gover .resume');
  await wait(300);
  await page.evaluate((sc) => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } if (sc) g.host.duel.score = sc; }, score ?? null);
  const t0 = Date.now();
  let shown = false;
  while (Date.now() - t0 < 60_000) {
    const st = await page.evaluate(() => {
      if (window.__pvp.nav.id === 'result') return { over: true };
      const g = window.__game, d = g.host.duel, me = g.host.self(), o = g.host.pose(1), dx = o.x - me.x, dz = o.z - me.z, dist = Math.hypot(dx, dz);
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      g.input.pitch = (-Math.atan2(o.y + 1.2 - (me.y + 1.62), Math.max(0.1, dist)) * 180) / Math.PI;
      if (d.phase === 'fight') { d.players[1].health = Math.min(d.players[1].health, 1); d.players[0].health = 20; }
      return { over: false, phase: d.phase, dist, ticker: me.attackTicker };
    });
    if (st.over) return true;
    if (!shown && st.phase === 'fight') { shown = true; await shot(shotName); }
    if (st.phase === 'fight') {
      if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
      if (st.dist < 3.2 && st.ticker >= 12) { await page.mouse.down(); await page.mouse.up(); }
    } else await page.keyboard.up('KeyW');
    await wait(40);
  }
  return false;
}

// ---- the boss
let before = await coins();
await page.locator('.evboss .btn.primary').click();
await page.waitForSelector('.bossbar', { timeout: 15_000 });
check((await page.locator('.bossbar').innerText()).includes('/ '), 'the boss has a health bar across the top');
check((await page.locator('.hud .plate .ohearts:visible').count()) === 0, 'and no hearts over its head');
check(await win('boss'), 'the boss can be beaten');
await page.keyboard.up('KeyW');
await wait(2500);
let text = await page.locator('.screen').innerText();
check(/boss of the week/i.test(text) && /Back to Events/.test(text), 'the result says it was the boss, and leads back to Events');
check((await coins()) >= before + 250, `the first win pays (${before} to ${await coins()} coins)`);
await shot('boss-result');
await page.getByRole('button', { name: 'Back to Events' }).click();
await wait(900);
check((await page.locator('.evboss').innerText()).includes('Beaten this week'), 'Events knows it is beaten');

// ---- the ladder
await page.locator('.ladnow .btn').click();
check(await win('ladder', [2, 0]), 'rung 1 can be won');
await page.keyboard.up('KeyW');
await wait(2500);
text = await page.locator('.actions').innerText();
check(/Next: Oakshield/.test(text), 'the next bot is offered first');
await shot('ladder-result');
await page.getByRole('button', { name: /Next: Oakshield/ }).click();
await wait(2500);
check(await page.evaluate(() => window.__pvp.nav.id === 'game' && window.__game.host.who[1].nick === 'Oakshield'), 'and starts right away');

// ---- today's event
await go('events', { tab: 'challenges' });
const done = await page.locator('.rung.done').count();
check(done === 1, `one rung is climbed (${done}, ${await page.evaluate(() => JSON.stringify([window.__pvp.nav.id, window.__pvp.progress.mine?.rung, window.__pvp.progress.problem]))})`);
await page.getByRole('button', { name: 'Play against a bot' }).click();
await page.waitForSelector('.gover .resume', { timeout: 15_000 });
check(await page.evaluate(() => !!window.__game.host.duel.rules && Object.keys(window.__game.host.duel.rules).length > 3), "today's event has its own rules");
await go('home');

// ---- the shop
await go('customize', { tab: 'shop' });
check((await page.locator('.shopwin .pickc').count()) === 5, 'five things in the window');
await fits('the shop');
before = await coins();
await page.locator('[data-shelf=fx]').click();
await wait(400);
const card = page.locator('.cust-item.sale').first(), key = await card.getAttribute('data-item');
await card.click();
await wait(300);
await page.locator('.tryshop .btn.gold').click();
await page.getByRole('button', { name: /Buy and wear/ }).click();
await wait(1200);
check((await coins()) < before, `bought ${key}: ${before} to ${await coins()} coins`);
check(await page.evaluate((k) => { const [c, id] = k.split(':'); return window.__pvp.account.has(c, id) && window.__pvp.settings.s.gear.includes(id); }, key), 'and it is worn');
await shot('shop');
await go('profile', { tab: 'goals' });
check((await page.locator('.ag.done').count()) > 0, 'the first achievements are done');

check(!errors.length, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(problems.length ? `${problems.length} PROBLEMS` : 'ALL GOOD');
process.exit(problems.length ? 1 : 0);
