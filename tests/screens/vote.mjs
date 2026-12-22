/**
 * The Quick Duel map vote (owner on the Ideas board, 2026-12-17: "make the big maps usable for 1v1 and make it so that
 * instead of banning maps u vote and if there is a draw ... make it random"). Two real browser players meet five times:
 * the same vote, a draw, one vote, a changed vote, and no votes at all (the timer runs out). Checks that every arena is
 * offered, that each sees the other's vote, that both land on the same map and that it is the right one.
 * Saves tests/screens/out/vote-*.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/vote.mjs [same] [draw] [one] [change] [none]. Each case queues for a kit of its own, so several
 * runs side by side never meet each other's players.
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const CASES = { same: 'sword', draw: 'axe_shield', one: 'mace_spear', change: 'uhc', none: 'pot' };
const run = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES);
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function player(tag, size) {
  const username = `${tag}${Date.now().toString(36).slice(-6)}`;
  const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'screens-test-pass' }) });
  const j = await res.json();
  if (!j.ok) throw new Error(`register: ${j.error}`);
  const page = await (await browser.newContext({ viewport: size })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), j.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '' && window.__pvp.lobby.connected, null, { timeout: 45000 });
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'low', renderScale: 0.5 }); window.__pvp.nav.reset('home'); });
  return { username, page, errors };
}
const A = await player('vota', { width: 1366, height: 768 }), B = await player('votb', { width: 1024, height: 640 });
const both = [A, B];
const wait = (p, fn, arg, ms = 15000) => p.page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
/** Click in the page itself: the vote lasts 10 s, and a drawn click takes seconds on this software renderer. */
const vote = (p, name) => p.page.evaluate((n) => [...document.querySelectorAll('.votecard')].find((c) => c.querySelector('.t b').textContent === n).click(), name);

async function meet(kit) {
  for (const p of both) {
    await p.page.evaluate((k) => { window.__pvp.settings.patch({ lastKit: k, queueKits: [k], homeMode: 'quick' }); window.__pvp.nav.reset('home'); }, kit);
    await wait(p, () => window.__pvp.nav.id === 'home' && window.__pvp.lobby.connected);
    await p.page.waitForSelector('.bigplay', { timeout: 20000 });
    await p.page.evaluate(() => document.querySelector('.bigplay').click());
    await sleep(250);
  }
  const seen = await Promise.all(both.map((p) => wait(p, () => !!document.querySelector('.vote'), null, 30000)));
  if (!seen.every(Boolean)) throw new Error(`the vote did not show (${seen.join()})`);
}
/** The map both ended up on, and what the vote said. */
async function result() {
  const said = await A.page.waitForFunction(() => { const w = document.querySelector('.votecard.won'); return w && { won: w.querySelector('.t b').textContent, note: document.querySelector('.vote [role=status]').textContent }; }, null, { timeout: 16000 }).then((x) => x.jsonValue(), () => null);
  await Promise.all(both.map((p) => wait(p, () => !!window.__game?.host?.matchId, null, 20000)));
  const maps = await Promise.all(both.map((p) => p.page.evaluate(() => window.__game?.host?.duel?.map?.id ?? null)));
  const gone = await Promise.all(both.map((p) => wait(p, () => !document.querySelector('.vote'), null, 5000)));
  check(gone.every(Boolean), 'the vote closes by itself');
  return { said, maps };
}

let r;
if (run.includes('same')) {
  await meet(CASES.same);
  await vote(A, 'Jungle Gates');
  check(await wait(B, () => document.querySelector('.votecard.theirs')?.textContent.includes('Jungle Gates')), "B sees A's vote on the card");
  await vote(B, 'Jungle Gates');
  r = await result();
  check(r.maps.every((m) => m === 'jungle_gates'), `the same vote, on a huge map: both on ${r.maps.join(' and ')} ("${r.said?.note}")`);
}
if (run.includes('draw')) {
  await meet(CASES.draw);
  await vote(A, 'Meadow Isle');
  await vote(B, 'Grand Chess');
  r = await result();
  check(r.maps[0] === r.maps[1] && ['meadow_isle', 'grand_chess'].includes(r.maps[0]), `a draw: one of the two (${r.maps[0]}, "${r.said?.note}")`);
}
if (run.includes('one')) {
  await meet(CASES.one);
  await A.page.evaluate(() => [...document.querySelectorAll('.vote .btn')].find((b) => b.textContent.includes('Any map')).click());
  check(await wait(B, () => document.querySelector('.vote [role=status]').textContent.includes('takes any map')), 'B sees that A takes any map');
  await vote(B, 'Frostforge');
  r = await result();
  check(r.maps.every((m) => m === 'frostforge'), `one vote: that map (${r.maps[0]}, "${r.said?.note}")`);
}
if (run.includes('change')) {
  await meet(CASES.change);
  const first = await A.page.evaluate(() => document.querySelector('.votecard .t b').textContent);
  await A.page.keyboard.press('1');
  check(await wait(A, (f) => document.querySelector('.votecard.mine')?.textContent.includes(f), first), `key 1 votes for the first card (${first})`);
  await vote(A, 'Vine Court');
  check(await wait(B, () => document.querySelector('.votecard.theirs')?.textContent.includes('Vine Court')), 'B sees the changed vote');
  await vote(B, 'Vine Court');
  r = await result();
  check(r.maps.every((m) => m === 'vine_court'), `a changed vote counts (${r.maps[0]})`);
}
if (run.includes('none')) {
  // Nobody votes: after 10 s a random map. The look of it and the fit are checked meanwhile.
  await Promise.all(both.map((p) => p.page.evaluate(() => window.__pvp.settings.set('lastMap', 'vine_court'))));
  await meet(CASES.none);
  const t0 = Date.now();
  const n = await A.page.evaluate(() => ({ cards: document.querySelectorAll('.votecard').length, sizes: [...document.querySelectorAll('.votecard .sz')].map((s) => s.textContent) }));
  check(n.cards >= 22 && n.sizes.includes('Huge') && n.sizes.includes('Large'), `every arena is offered, big ones too (${n.cards} cards)`);
  for (const [p, w] of [[A, 1366], [B, 1024]]) {
    const fit = await p.page.evaluate(() => { const v = document.querySelector('.vote').getBoundingClientRect(), s = document.querySelector('.vote-scrim'); return { over: s.scrollHeight - s.clientHeight, top: v.top, cut: [...document.querySelectorAll('.votecard .t b')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent) }; });
    check(fit.over <= 0 && fit.top >= 0 && !fit.cut.length, `the whole vote fits at ${w} wide${fit.cut.length ? `, cut names: ${fit.cut.join()}` : ''}${fit.over > 0 ? `, ${fit.over} px too tall` : ''}`);
  }
  await A.page.screenshot({ path: `${OUT}/vote-open.png` });
  r = await result();
  check(r.maps[0] && r.maps[0] === r.maps[1] && r.maps[0] !== 'vine_court', `no votes: a random map after ${((Date.now() - t0) / 1000).toFixed(0)} s (${r.maps[0]}, "${r.said?.note}")`);
}

for (const p of both) check(p.errors.length === 0, `no page errors${p.errors.length ? `: ${p.errors[0]}` : ''}`);
console.log(fails.length ? `vote: ${fails.length} FAILED` : 'vote: all checks passed');
await browser.close();
process.exit(fails.length ? 1 : 0);
