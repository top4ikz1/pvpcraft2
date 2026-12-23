/**
 * The named bots in a real browser (development build): the opponent picker and profile on the Play screen, a bot
 * duel against a named bot with its BOT-tagged chat line, the record kept after the match, and a coach bot's tip on
 * the result screen. Screenshots go to tests/screens/out/bots-*.png. Needs the dev API (8790) and client (5190).
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'bots' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
const problems = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');

// ---- Play screen: Normal level, then Coach Rowan picked.
await page.evaluate(() => window.__pvp.nav.go('play', { mode: 'bot' }));
await page.waitForTimeout(900);
await page.click('.levels .lvl:nth-child(2)');
await page.waitForTimeout(200);
const chips = await page.$$eval('.opps .opp', (els) => els.map((e) => e.textContent.trim()));
console.log('opponent chips (Normal):', chips.join(' | '));
if (chips.length !== 4) problems.push(`expected 4 opponent chips, got ${chips.length}`);
await page.locator('.mpanel').scrollIntoViewIfNeeded();
await page.locator('.mpanel').screenshot({ path: 'tests/screens/out/bots-play-any.png' });
await page.click('.opps .opp:has-text("Coach Rowan")');
await page.waitForTimeout(200);
const prof = await page.$eval('.mpanel', (e) => e.querySelector('.botprof').textContent + ' ' + (e.querySelector('.ph .bot')?.textContent ?? ''));
console.log('profile:', prof);
if (!/Coach Rowan/i.test(prof) || !/BOT/.test(prof)) problems.push('profile does not name the bot with its BOT tag');
await page.locator('.mpanel').screenshot({ path: 'tests/screens/out/bots-play-rowan.png' });

// The same card at 150% zoom on a 1366x768 screen (the page is 911 CSS pixels wide): nothing sticks out.
{
  const small = await browser.newPage({ viewport: { width: 911, height: 512 }, deviceScaleFactor: 1.5 });
  await small.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await small.goto(APP);
  await small.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await small.evaluate(() => { window.__pvp.settings.set('botLevel', 1); window.__pvp.settings.set('botPick', 'rowan'); window.__pvp.nav.go('play', { mode: 'bot' }); });
  await small.waitForTimeout(900);
  await small.locator('.mpanel').scrollIntoViewIfNeeded();
  await small.locator('.mpanel').screenshot({ path: 'tests/screens/out/bots-play-rowan-150.png' });
  const out = await small.evaluate(() => [...document.querySelectorAll('.mpanel *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 2).length);
  if (out) problems.push(`${out} elements of the bot card stick out at 150% zoom`);
  await small.close();
}

// ---- A duel against Bastion (Hard): the greeting line shows with the BOT tag; play until the match ends.
await page.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: 2, bot: 'bastion', kit: 'sword', map: 'cloudstep' }));
await page.waitForTimeout(1500);
await page.click('.gover .resume');
await page.waitForTimeout(400);
if (!(await page.evaluate(() => window.__game.input.locked))) await page.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.onLock('locked'); });
const who = await page.evaluate(() => window.__game.host.who[1]);
console.log('opponent:', JSON.stringify(who));
if (who.nick !== 'Bastion' || !who.bot) problems.push('the duel opponent is not Bastion with the bot flag');
let saw = null;
const t0 = Date.now();
while (Date.now() - t0 < 150_000) {
  const st = await page.evaluate(() => {
    const g = window.__game;
    if (!g || window.__pvp.nav.id !== 'game') return { done: true };
    const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
    const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62);
    const dist = Math.hypot(dx, dz);
    g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
    g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
    const say = document.querySelector('.dmsg:not(.byme)');
    return { done: false, phase: d.phase, dist, ticker: me.attackTicker, say: say ? say.textContent : null };
  });
  if (st.done) break;
  if (st.say && !saw) {
    saw = st.say;
    console.log('bot line:', saw);
    await page.screenshot({ path: 'tests/screens/out/bots-duel-line.png' });
  }
  if (st.phase === 'fight') {
    if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
    if (st.dist < 3.2 && st.ticker >= 12) await page.mouse.down({ button: 'left' }), await page.mouse.up({ button: 'left' });
  } else await page.keyboard.up('KeyW');
  await page.waitForTimeout(50);
}
if (!saw) problems.push('no bot line was shown during the duel');
else if (!/Bastion/.test(saw) || !/BOT/.test(saw)) problems.push(`the bot line lacks the name or BOT tag: ${saw}`);
await page.waitForTimeout(3500);
const screen = await page.evaluate(() => window.__pvp.nav.id);
const rec = await page.evaluate(() => window.__pvp.settings?.s?.botRecord ?? JSON.parse(localStorage.getItem('pvp2.settings') || '{}').botRecord);
console.log('ended on:', screen, 'record:', JSON.stringify(rec));
if (screen !== 'result') problems.push(`ended on ${screen}`);
await page.screenshot({ path: 'tests/screens/out/bots-result-bastion.png' });

// ---- Result screen after a coach bot: the coach's own tip.
await page.evaluate(() => window.__pvp.nav.replace('result', { data: {
  kind: 'bot', me: 0, winner: 1, score: [1, 3], level: 1, botId: 'rowan', kit: 'sword', map: 'vine_court',
  who: [{ nick: 'Tester', username: 'tester', skin: 's2', bot: false, connected: true }, { nick: 'Coach Rowan', username: 'bot', skin: 's8', bot: true, connected: true }],
  stats: [
    { swings: 30, hits: 11, damageDealt: 30, damageTaken: 60, crits: 0, sprintHits: 2, longestCombo: 2, roundsWon: 1, blocked: 0 },
    { swings: 28, hits: 19, damageDealt: 60, damageTaken: 30, crits: 2, sprintHits: 6, longestCombo: 4, roundsWon: 3, blocked: 0 },
  ],
  rounds: [{ winner: 1, secs: 40, hpLeft: 0 }, { winner: 0, secs: 52, hpLeft: 5 }, { winner: 1, secs: 45, hpLeft: 0 }, { winner: 1, secs: 38, hpLeft: 0 }],
  durationS: 190, forfeit: false,
} }));
await page.waitForTimeout(900);
const tip = await page.$eval('.res .card.row', (e) => e.textContent);
console.log('coach tip card:', tip);
if (!/Coach Rowan's tip/.test(tip)) problems.push('no coach tip on the result screen');
await page.screenshot({ path: 'tests/screens/out/bots-result-coach.png' });

console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
if (errors.length) problems.push('page errors');
await browser.close();
if (problems.length) {
  console.log('PROBLEMS:\n - ' + problems.join('\n - '));
  process.exitCode = 1;
} else console.log('No problems found.');
