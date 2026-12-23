/**
 * Writing to a bot (spec section 34: "Bots never pretend to be human if asked"; "allow muting bot chat"): Enter opens
 * the chat line in a bot duel, the bot answers with its BOT tag and says what it is, nothing is sent to the server,
 * and with Bot chat off there is no line at all.
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/bot-chat.mjs
 * Screenshot: tests/screens/out/bot-chat.png
 */
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep } from './crowd.mjs';

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await openPage(b, await Person.make('Kestrel', { skin: 's2', tips: false }));
const wait = (f, a = null, ms = 6000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const start = async () => {
  await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', bot: 'maple', kit: 'sword', map: 'petal_garden' }); });
  await page.waitForSelector('.gover.on .btn.primary', { timeout: 30000 });
  await page.locator('.gover.on .btn.primary').first().click();
  await wait(() => window.__game.host.duel.phase === 'fight', null, 15000);
};
const say = async (t) => { await page.keyboard.press('Enter'); await wait(() => document.activeElement?.classList.contains('dline')); await page.keyboard.type(t); await page.keyboard.press('Enter'); };
const answers = () => page.evaluate(() => [...document.querySelectorAll('.dmsg:not(.byme)')].map((e) => e.textContent));
try {
  await start();
  const sent = await page.evaluate(() => { window.__sent = 0; const l = window.__pvp.lobby, s = l.send.bind(l); l.send = (m) => { if (m.t === 'say') window.__sent++; return s(m); }; return window.__sent; });
  await say('are you a real person?');
  check(await wait(() => [...document.querySelectorAll('.dmsg:not(.byme)')].some((e) => /I'm a bot\. The BOT tag/.test(e.textContent))), 'asked whether it is a person, it says it is a bot');
  check(await page.evaluate(() => !!document.querySelector('.dmsg:not(.byme) .bot')), 'with the BOT tag beside its name');
  await sleep(300);
  await page.screenshot({ path: 'tests/screens/out/bot-chat.png' });
  await say('<b>hello</b>');
  check(await wait(() => document.querySelectorAll('.dmsg:not(.byme)').length >= 3) && await page.evaluate(() => !document.querySelector('.dmsg .dtx b b, .dmsg .dtx span b') && [...document.querySelectorAll('.dmsg.byme')].some((e) => e.textContent.includes('<b>hello</b>'))), 'it answers again, and what you write stays plain text');
  check(sent === 0 && await page.evaluate(() => window.__sent) === 0, 'nothing of it goes to the server');
  console.log('    it said:', (await answers()).join(' | '));
  const at = await page.evaluate(() => ({ x: window.__game.host.self().x, z: window.__game.host.self().z, on: !window.__game.input.typing }));
  await page.keyboard.down('w'); await sleep(500); await page.keyboard.up('w');
  check(at.on && await page.evaluate((o) => Math.hypot(window.__game.host.self().x - o.x, window.__game.host.self().z - o.z) > 0.5, at), 'the keys belong to the game again');
  await page.evaluate(() => window.__pvp.settings.patch({ botChat: false }));
  await start();
  await page.keyboard.press('Enter'); await sleep(300);
  check(await page.evaluate(() => !document.querySelector('.dchat.open')), 'with Bot chat off, Enter opens nothing');
} catch (e) {
  check(false, `stopped: ${String(e).slice(0, 300)}`);
  await page.screenshot({ path: 'tests/screens/out/bot-chat-fail.png' });
}
if (page.problems.length) check(false, `errors: ${page.problems.slice(0, 3).join(' | ')}`);
console.log(bad ? `${bad} FAILED` : 'ALL OK');
await b.close();
process.exit(bad ? 1 : 0);
