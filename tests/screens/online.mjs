/**
 * Two real browser clients play online through the game's own screens (spec section 44: "two clients play a full
 * first-to-3 duel online with the right score and reset"; section 41: refresh reconnects within 30 s).
 *
 *  1. A ticks Axe and Shield plus Mace and Spear, queues and warms up while waiting; B queues for Mace and Spear
 *     only. They pair on the kit both ticked; both see the map vote over warm-up and the Play screen;
 *     A votes for the first card, B takes any map, and the match starts at once on A's map in Mace and Spear.
 *  2. A full first-to-3 duel in Mace and Spear: A attacks, B only aims. Both result screens must show 3-0.
 *  3. Rematch: A votes, B sees "is ready", B votes, both are in a new match.
 *  4. B refreshes the page mid-match and must be back in the same match within 30 s; A sees B away meanwhile.
 *  5. A leaves from the pause menu; B gets the win with "Your opponent left the match."
 *  6. Bot switch (sections 19, 20): A takes the bot offer, B queues, A switches to B before round 1 ends.
 *  7. Both accounts' match history has the right rows.
 *
 * Needs the dev API (8790) and dev client (5190). Screenshots go to tests/screens/out/online-*.png.
 * Against the live server: API=https://pvpcraft2-api.trybanme.workers.dev APP=http://127.0.0.1:5192 with the
 * "pvpcraft2-final-client-live" launch configuration (a development client that talks to the live API).
 * The two test accounts are deleted at the end.
 */
import { chromium } from './browser.mjs';
const API = process.env.API ?? 'http://127.0.0.1:8790', APP = process.env.APP ?? 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function player(tag) {
  const username = `${tag}${Date.now().toString(36).slice(-6)}`;
  const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'online-test-pass' }) });
  const j = await res.json();
  if (!j.ok) throw new Error(`register ${username}: ${JSON.stringify(j)}`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), j.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '' && window.__pvp.lobby.connected, null, { timeout: 15000 });
  // Low and half size: two 3D pages drawn in software would take seconds for every click.
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'low', renderScale: 0.5 }); window.__pvp.nav.reset('home'); });
  return { tag, username, token: j.token, page, errors };
}

const screenOf = (p) => p.page.evaluate(() => window.__pvp.nav.id);
const matchOf = (p) => p.page.evaluate(() => (window.__pvp.nav.id === 'game' && window.__game?.host?.matchId) || null);
async function waitFor(p, fn, arg, ms = 15000) {
  try { await p.page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; }
}
async function startPlaying(p) {
  await p.page.waitForSelector('.gover.on .resume', { timeout: 15000 });
  await p.page.click('.gover.on .resume');
  await sleep(300);
  const locked = await p.page.evaluate(() => window.__game.input.locked);
  if (!locked) await p.page.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.onLock('locked'); });
}
/**
 * Aim for the opponent; returns what the loop needs. Not every arena has a straight way across (Neon Rooftops'
 * catwalks are off to the sides, Snowfall Yard's fountain stands in the middle), so further off it follows a walkable
 * path (step up one, drop up to three, as maps.test.ts checks) and heads for a cell a little way along it, jumping
 * where the path steps up; close in, it looks straight at the opponent.
 */
const aim = (p) => p.page.evaluate(() => {
  const g = window.__game;
  if (!g || window.__pvp.nav.id !== 'game') return null;
  const h = g.host, me = h.self(), o = h.pose(1 - h.me), d = h.duel, w = d.map.world;
  const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62), dist = Math.hypot(dx, dz);
  let tx = o.x, tz = o.z, jump = false;
  if (dist > 3 && me.onGround) {
    const st = (x, y, z) => w.solid(x, y - 1, z) && !w.solid(x, y, z) && !w.solid(x, y + 1, z);
    const key = (c) => c.join();
    const from = [Math.floor(me.x), Math.floor(me.y + 0.01), Math.floor(me.z)];
    const goal = `${Math.floor(o.x)},${Math.floor(o.z)}`;
    const t = (window.__navTest ??= {});
    const onPath = t.path?.findIndex((c) => c[0] === from[0] && c[2] === from[2]) ?? -1;
    if (!t.path || t.goal !== goal || onPath < 0 || Date.now() - t.at > 3000) {
      const prev = new Map([[key(from), null]]), todo = [from];
      let end = null;
      for (let i = 0; i < todo.length && i < 120000 && !end; i++) {
        const c = todo[i];
        for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          for (let up = 1; up >= -3; up--) {
            const n = [c[0] + ax, c[1] + up, c[2] + az];
            if (!st(...n)) continue;
            if (up === 1 && w.solid(c[0], c[1] + 2, c[2])) break;
            if (!prev.has(key(n))) {
              prev.set(key(n), c);
              todo.push(n);
              if (`${n[0]},${n[2]}` === goal) end = n;
            }
            break;
          }
        }
      }
      const path = [];
      for (let c = end; c; c = prev.get(key(c))) path.unshift(c);
      Object.assign(t, { path: end ? path : null, goal, at: Date.now() });
    }
    const path = t.path;
    if (path) {
      const i = Math.max(0, path.findIndex((c) => c[0] === from[0] && c[2] === from[2]));
      const next = path[Math.min(i + 3, path.length - 1)];
      tx = next[0] + 0.5;
      tz = next[2] + 0.5;
      jump = !!path[i + 1] && path[i + 1][1] > from[1];
    }
  }
  g.input.yaw = (-Math.atan2(tx - me.x, tz - me.z) * 180) / Math.PI;
  g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
  return { jump, phase: d.phase, round: d.round, score: [...d.score], me: h.me, dist, ticker: me.attackTicker, hp: d.players.map((q) => q.health), away: h.opponentAway ?? null, state: h.state, onGround: me.onGround, speed: Math.hypot(me.vx, me.vz), pos: [me.x, me.y, me.z].map((v) => +v.toFixed(2)), opp: [o.x, o.y, o.z].map((v) => +v.toFixed(2)) };
});
/**
 * One step of fighting: walk in and swing at full charge (17 ticks covers the sword and the spear). Walking into a
 * one-block step (Vine Court's raised middle) stops you, as in Minecraft (no auto-jump): jump up it, as a player would.
 */
async function fightStep(p, s) {
  if (s.phase === 'fight') {
    if (s.dist > 2.4) await p.page.keyboard.down('KeyW'); else await p.page.keyboard.up('KeyW');
    // Stuck: walking but no closer than a moment ago.
    p.stuck = s.dist > 2.4 && s.onGround && p.lastDist !== undefined && p.lastDist - s.dist < 0.05 ? (p.stuck ?? 0) + 1 : 0;
    p.lastDist = s.dist;
    if (p.stuck >= 3 || (s.jump && s.onGround)) {
      await p.page.keyboard.down('Space');
      await sleep(110); // keys are read once a tick
      await p.page.keyboard.up('Space');
      p.stuck = 0;
    }
    if (s.dist < 3.2 && s.ticker >= 17) { await p.page.mouse.down(); await p.page.mouse.up(); }
  } else await p.page.keyboard.up('KeyW');
}
/** Answer a map vote if one is showing: a number key (one per map), or 'none' for the Any map button. */
async function answerVote(p, choice) {
  if (!(await waitFor(p, () => !!document.querySelector('.vote'), null, 15000))) return false;
  if (choice === 'none') await p.page.locator('.vote .btn', { hasText: 'Any map' }).click();
  else await p.page.keyboard.press(choice);
  return true;
}
async function leaveFromPause(p) {
  await p.page.keyboard.up('KeyW');
  await p.page.keyboard.press('Escape');
  const leave = p.page.locator('.gover.on .btn', { hasText: /^Leave/ }).first();
  await leave.waitFor({ timeout: 5000 });
  await leave.click();
  const yes = p.page.locator('.pop .acts .btn', { hasText: /^Leave/ });
  await yes.waitFor({ timeout: 5000 });
  await yes.click();
}

const A = await player('ona');
const B = await player('onb');
console.log(`players: ${A.username} (A), ${B.username} (B)`);

// ------------------------------------------------------------------ 1. kits ticked, warm-up while queued, map vote, matched
await A.page.evaluate(() => { const s = window.__pvp.settings; s.set('lastKit', 'axe_shield'); s.set('queueKits', ['axe_shield', 'mace_spear']); window.__pvp.nav.go('play', { mode: 'quick' }); });
await B.page.evaluate(() => { const s = window.__pvp.settings; s.set('lastKit', 'mace_spear'); s.set('queueKits', ['mace_spear']); window.__pvp.nav.go('play', { mode: 'quick' }); });
check((await A.page.textContent('.mpanel.p-quick .ph .meta'))?.includes('Axe and Mace'), 'A\'s Home says it queues for Axe and Mace');
await A.page.evaluate(() => document.querySelector('.bigplay').click());
check(await waitFor(A, () => !!document.querySelector('.qstate')), 'A is queued (queue box shows)');
await A.page.locator('.qstate .btn', { hasText: 'Warm up while you wait' }).click();
check(await waitFor(A, () => window.__pvp.nav.id === 'game' && window.__game?.host?.kind === 'warmup'), 'A is in the warm-up arena while queued');
await B.page.evaluate(() => document.querySelector('.bigplay').click());
const voteA = await waitFor(A, () => !!document.querySelector('.vote'), null, 15000), voteB = await waitFor(B, () => !!document.querySelector('.vote'), null, 15000);
check(voteA && voteB, 'both see the map vote (A over the paused warm-up, B over the Play screen)');
const voteText = await A.page.textContent('.vote').catch(() => '');
check(voteText.includes('Mace and Spear duel') && (await A.page.locator('.votecard').count()) === 22, 'the vote names the kit both ticked (Mace and Spear) and shows all 22 arenas');
const tVote = Date.now();
await answerVote(A, '1');
check(await waitFor(B, () => document.querySelector('.vote')?.textContent?.includes('voted for'), null, 5000), 'B sees which map A voted for');
await answerVote(B, 'none');
await A.page.screenshot({ path: `${OUT}/online-A-vote.png` });
const matched = await waitFor(A, () => !!window.__game?.host?.matchId, null, 15000) && await waitFor(B, () => !!window.__game?.host?.matchId, null, 15000);
const m1 = [await matchOf(A), await matchOf(B)];
check(matched && m1[0] && m1[0] === m1[1], `both in the same online match ${((Date.now() - tVote) / 1000).toFixed(1)} s after the votes, A taken out of warm-up (${m1[0]})`);
const info = await Promise.all([A, B].map((p) => p.page.evaluate(() => ({ kit: window.__game.host.duel.kit, map: window.__game.host.duel.map.id, off: window.__game.host.self().off.id }))));
console.log('  A in', JSON.stringify(info[0]), ' B in', JSON.stringify(info[1]));
check(info.every((x) => x.kit === 'mace_spear' && x.off === 'wind_charge'), 'both play Mace and Spear with wind charges in the off-hand');
check(info[0].map === info[1].map && info[0].map === 'petal_garden', `the one map that got a vote is played (${info[0].map})`);

// ------------------------------------------------------------------ 2. a full first-to-3
await Promise.all([startPlaying(A), startPlaying(B)]);
let t0 = Date.now(), last = '', shots = 0;
while (Date.now() - t0 < 180_000) {
  const [a, b] = await Promise.all([aim(A), aim(B)]);
  if (!a || !b) break;
  const key = `${a.phase} r${a.round} ${a.score}`;
  if (key !== last) { console.log(`  A sees ${key}  hp ${a.hp.map((x) => x.toFixed(1)).join('/')}`); last = key; }
  await fightStep(A, a);
  if (process.env.DEBUG && Date.now() % 3000 < 60) console.log('   ', JSON.stringify({ pos: a.pos, opp: a.opp, dist: +a.dist.toFixed(2), onGround: a.onGround, speed: +a.speed.toFixed(3), ticker: a.ticker, hp: a.hp, stuck: A.stuck }));
  if (shots < 2 && a.phase === 'fight' && a.dist < 3 && Date.now() - t0 > 12000 + shots * 6000) {
    await A.page.screenshot({ path: `${OUT}/online-A-fight${shots}.png` });
    await B.page.screenshot({ path: `${OUT}/online-B-fight${shots++}.png` });
  }
  await sleep(50);
}
const done1 = await waitFor(A, () => window.__pvp.nav.id === 'result', null, 15000) && await waitFor(B, () => window.__pvp.nav.id === 'result', null, 15000);
check(done1, `both reach the result screen (${Math.round((Date.now() - t0) / 1000)} s)`);
const res = (p) => p.page.evaluate(() => ({ big: document.querySelector('.rbanner .big')?.textContent, score: [...document.querySelectorAll('.rbanner .score .n')].map((e) => e.textContent).filter((t) => t !== '-').join('-'), rounds: document.querySelectorAll('.rounds .rd').length }));
const ra = await res(A), rb = await res(B);
console.log('  A result:', JSON.stringify(ra), ' B result:', JSON.stringify(rb));
check(ra.big === 'VICTORY' && ra.score === '3-0' && ra.rounds === 3, 'A sees VICTORY 3-0 with 3 rounds');
check(rb.big === 'DEFEAT' && rb.score === '0-3' && rb.rounds === 3, 'B sees DEFEAT 0-3 with 3 rounds');
await A.page.screenshot({ path: `${OUT}/online-A-result.png` });

// ------------------------------------------------------------------ 3. rematch
await A.page.click('.btn.rem');
check(await waitFor(B, (n) => document.querySelector('.rstate')?.textContent?.includes('is ready'), null, 8000), 'B sees "A is ready" on the Rematch button');
const tR = Date.now();
await B.page.click('.btn.rem');
const rem = await waitFor(A, (old) => window.__pvp.nav.id === 'game' && window.__game?.host?.matchId && window.__game.host.matchId !== old, m1[0], 10000)
  && await waitFor(B, (old) => window.__pvp.nav.id === 'game' && window.__game?.host?.matchId && window.__game.host.matchId !== old, m1[0], 10000);
const m2 = [await matchOf(A), await matchOf(B)];
check(rem && m2[0] === m2[1], `rematch starts a new match for both in ${((Date.now() - tR) / 1000).toFixed(1)} s (C8: under 5 s)`);

// ------------------------------------------------------------------ 4. refresh mid-match
await Promise.all([startPlaying(A), startPlaying(B)]);
t0 = Date.now();
while (Date.now() - t0 < 20000) { const a = await aim(A); if (a?.phase === 'fight') break; await sleep(100); }
const tRef = Date.now();
await B.page.reload();
let sawAway = false;
const back = await (async () => {
  while (Date.now() - tRef < 30000) {
    const a = await aim(A);
    if (a?.away !== null && a?.away !== undefined) sawAway = true;
    const id = await B.page.evaluate(() => window.__pvp?.nav.id === 'game' && window.__game?.host?.state === 'playing' ? window.__game.host.matchId : null).catch(() => null);
    if (id === m2[0]) return true;
    await sleep(100);
  }
  return false;
})();
const backS = (Date.now() - tRef) / 1000;
check(back, `B is back in the same match after a refresh in ${backS.toFixed(1)} s (section 41: within 30 s)`);
check(sawAway, 'A was told B was away during the refresh');
await B.page.screenshot({ path: `${OUT}/online-B-after-refresh.png` });

// ------------------------------------------------------------------ 5. leave from the pause menu: forfeit
await startPlaying(B).catch(() => {});
await leaveFromPause(A);
check(await waitFor(A, () => window.__pvp.nav.id === 'home', null, 8000), 'A is back on Home after Leave');
check(await waitFor(B, () => window.__pvp.nav.id === 'result', null, 8000), 'B goes to the result screen');
const rb2 = await B.page.evaluate(() => ({ big: document.querySelector('.rbanner .big')?.textContent, note: document.querySelector('.rbanner')?.textContent ?? '' }));
check(rb2.big === 'VICTORY' && rb2.note.includes('Your opponent left the match.'), 'B wins by forfeit and is told the opponent left');
check((await B.page.evaluate(() => document.body.innerText)).includes('Your opponent left, so the win is yours.'), 'the tip on the result screen fits a forfeit win');

// ------------------------------------------------------------------ 6. bot duel switch to a person
await B.page.evaluate(() => window.__pvp.nav.reset('home'));
// A's bot duel is in Mace and Spear, the kit B queues for, so B can take the bot's place.
await A.page.evaluate(() => { const s = window.__pvp.settings; s.set('fillBotNow', true); s.set('lastKit', 'mace_spear'); window.__pvp.nav.go('play', { mode: 'quick' }); });
await A.page.evaluate(() => document.querySelector('.bigplay').click());
const offer = A.page.locator('.botoffer .btn');
await offer.waitFor({ timeout: 8000 });
await offer.click();
check(await waitFor(A, () => window.__pvp.nav.id === 'game' && window.__game?.host?.kind === 'bot'), 'A took the bot offer and is in a bot duel');
await startPlaying(A);
await B.page.evaluate(() => window.__pvp.nav.go('play', { mode: 'quick' }));
await B.page.evaluate(() => document.querySelector('.bigplay').click());
const sw = A.page.locator('.pop .acts .btn', { hasText: 'Switch to player' });
const gotOffer = await sw.waitFor({ timeout: 8000 }).then(() => true, () => false);
check(gotOffer, 'A is offered the switch to B during the bot duel');
if (gotOffer) {
  await A.page.screenshot({ path: `${OUT}/online-A-switch-offer.png` });
  await sw.click();
  await Promise.all([answerVote(A, 'none'), answerVote(B, 'none')]);
  const both = await waitFor(A, () => !!window.__game?.host?.matchId, null, 10000) && await waitFor(B, () => !!window.__game?.host?.matchId, null, 10000);
  const m3 = [await matchOf(A), await matchOf(B)];
  check(both && m3[0] === m3[1] && m3[0] !== m2[0], 'A and B are in a new online match after the switch');
  await startPlaying(A).catch(() => {});
  await leaveFromPause(A).catch((e) => check(false, `A leaves the switched match: ${e}`));
  await waitFor(B, () => window.__pvp.nav.id === 'result', null, 8000);
}

// ------------------------------------------------------------------ 7. history
await sleep(1500);
const hist = async (p) => (await (await fetch(`${API}/api/history`, { headers: { authorization: `Bearer ${p.token}` } })).json()).rows ?? [];
const ha = await hist(A), hb = await hist(B);
const brief = (r) => `${r.bot ? 'bot' : 'pvp'} ${r.won ? 'W' : 'L'} ${r.score?.join('-')}${r.forfeit ? ' forfeit' : ''}`;
console.log('  A history:', ha.map(brief).join(' | '));
console.log('  B history:', hb.map(brief).join(' | '));
const pvpA = ha.filter((r) => !r.bot), pvpB = hb.filter((r) => !r.bot);
check(pvpA.some((r) => r.won && r.score?.join('-') === '3-0'), 'A history has the 3-0 win');
check(pvpB.some((r) => !r.won && r.score?.join('-') === '0-3'), 'B history has the 0-3 loss');
check(pvpB.filter((r) => r.won).length >= 1, 'B history has the forfeit win');

check(A.errors.length === 0, `no page errors for A${A.errors.length ? `: ${A.errors.slice(0, 3).join(' | ')}` : ''}`);
check(B.errors.length === 0, `no page errors for B${B.errors.length ? `: ${B.errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
for (const p of [A, B]) {
  const r = await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.token}` }, body: JSON.stringify({ password: 'online-test-pass' }) });
  check(r.ok, `test account ${p.username} deleted`);
}
console.log(fails.length ? `${fails.length} failed` : 'All online checks passed.');
if (fails.length) process.exitCode = 1;
