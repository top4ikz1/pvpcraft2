/**
 * A bot duel in every kit in a real browser (development build), the arenas taking turns (sections 7, 8, 18). The
 * test player walks in and swings when charged, and uses the kit: raises the shield, throws potions and eats apples
 * when low, places crystals (its swings at the other player pop one in the way) and throws wind charges. Every event both players cause is counted, so the log shows
 * that each kit's items really work for the player and for the bot. One screenshot per kit mid-fight:
 * tests/screens/out/kit-<kit>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/kits.mjs [kit ...]   (SECS=25 per duel by default)
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const ALL = ['sword', 'axe_shield', 'mace_spear', 'uhc', 'pot', 'smp', 'crystal', 'nethop', 'speed', 'sumo', 'bow', 'trident', 'fireball', 'cart'];
const MAPS = ['sky_dojo', 'stonewatch', 'colosseum'];
const kits = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const SECS = Number(process.env.SECS ?? 25);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'kits' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.set('setupDone', true));
let failed = false;

for (const [i, kit] of kits.entries()) {
  const map = kit === 'sumo' ? 'thunder_drum' : MAPS[ALL.indexOf(kit) % 3];
  await page.evaluate(({ kit, map }) => window.__pvp.nav.reset('game', { mode: 'bot', level: 2, kit, map }), { kit, map });
  await page.waitForTimeout(1500);
  await page.click('.gover .resume');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
    // Count every event by player.
    window.__log = { 0: {}, 1: {} };
    const orig = g.host.onEvent;
    g.host.onEvent = (e) => {
      const who = e.p ?? e.a ?? e.v;
      const key = e.t === 'use' ? `use:${e.what}` : e.t === 'burst' ? `burst:${e.kind}` : e.t === 'hit' ? `hit${e.smash ? ':smash' : e.ranged ? ':ranged' : ''}` : e.t === 'heal' ? `heal:${e.cause}` : e.t === 'env' ? `env:${e.cause}` : e.t === 'block' ? `block${e.disabled ? ':disabled' : ''}` : e.t;
      if (who === 0 || who === 1) window.__log[who][key] = (window.__log[who][key] ?? 0) + 1;
      orig(e);
    };
  });
  const t0 = Date.now();
  let shot = false, fightAt = 0, rightUntil = 0, lastUse = 0, placing = 0;
  // SECS of fighting; the countdown before it may take long on a busy computer.
  while (Date.now() - t0 < 60000 || fightAt) {
    const down = placing > Date.now();
    const st = await page.evaluate((down) => {
      const g = window.__game;
      if (!g || window.__pvp.nav.id !== 'game') return { done: true };
      const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
      const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62);
      const dist = Math.hypot(dx, dz);
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      // Placing a crystal: look at the ground between the two players.
      g.input.pitch = down ? 50 : (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
      const inv = me.inv.map((s) => (s.n > 0 ? s.id : null));
      return { done: false, phase: d.phase, dist, hp: me.health, ticker: me.attackTicker, inv, off: me.off.n > 0 ? me.off.id : null, slot: me.slot, oppUsing: o.using, tick: d.tick, hits: d.stats[0].hits + d.stats[1].hits, at: d.players.map((p) => [p.x, p.y, p.z].map((v) => v.toFixed(1)).join(' ')).join(' / ') };
    }, down);
    if (st.done) break;
    if (st.phase === 'fight') {
      if (!fightAt) fightAt = Date.now();
      const now = Date.now();
      if (process.env.TRACE && now - (globalThis.said ?? 0) > 2000) { globalThis.said = now; console.log(`   ${((now - fightAt) / 1000).toFixed(0)} s, tick ${st.tick}, ${st.at}, hp ${st.hp}`); }
      // Kit items.
      const apple = st.inv.indexOf('golden_apple');
      if (now > rightUntil && now - lastUse > 2500) {
        if ((kit === 'pot' || kit === 'nethop') && st.hp <= 12 && st.inv.includes('healing_potion')) { await page.keyboard.press('KeyR'); lastUse = now; }
        else if (apple >= 0 && st.hp <= 10) { await page.keyboard.press(`Digit${apple + 1}`); await page.mouse.down({ button: 'right' }); rightUntil = now + 1900; lastUse = now; }
        else if (st.off === 'shield' && st.dist < 4 && Math.random() < 0.25) { await page.mouse.down({ button: 'right' }); rightUntil = now + 600; lastUse = now; }
        else if (st.inv.includes('crystal') && st.dist < 3.6 && st.dist > 1.6) { await page.keyboard.press(`Digit${st.inv.indexOf('crystal') + 1}`); placing = now + 250; await page.mouse.down({ button: 'right' }); rightUntil = now + 250; lastUse = now; }
        else if (st.off === 'wind_charge' && st.dist > 4 && st.dist < 9) { await page.mouse.down({ button: 'right' }); rightUntil = now + 120; lastUse = now; }
      }
      if (rightUntil && now >= rightUntil) {
        await page.mouse.up({ button: 'right' });
        rightUntil = 0;
        if (st.slot !== 0) await page.keyboard.press('Digit1');
      }
      if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
      if (!rightUntil && st.dist < 3.2 && st.ticker >= 12) await page.mouse.down({ button: 'left' }), await page.mouse.up({ button: 'left' });
      if (!shot && now - fightAt > 9000 && st.dist < 4.5) {
        await page.screenshot({ path: `tests/screens/out/kit-${kit}.png` });
        shot = true;
      }
      // On a busy computer the game runs slower than real time: go on until there were hits, up to 75 s.
      if (now - fightAt > SECS * 1000 && (st.hits > 2 || now - fightAt > 75000)) break;
    } else await page.keyboard.up('KeyW');
    await page.waitForTimeout(50);
  }
  await page.keyboard.up('KeyW');
  await page.mouse.up({ button: 'right' }).catch(() => {});
  if (!shot) await page.screenshot({ path: `tests/screens/out/kit-${kit}.png` });
  const out = await page.evaluate(() => {
    const g = window.__game;
    const d = g?.host.duel;
    return { log: window.__log, score: d?.score, stats: d?.stats.map((s) => ({ dealt: +s.damageDealt.toFixed(1), hits: s.hits, blocked: s.blocked })), map: d?.map.id, kit: d?.kit };
  });
  const ok = out.kit === kit && out.map === map && (out.stats?.[0].hits ?? 0) + (out.stats?.[1].hits ?? 0) > 0;
  if (!ok) failed = true;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${kit} on ${out.map}: score ${out.score}, dealt ${out.stats?.map((s) => s.dealt).join('/')}, blocked ${out.stats?.map((s) => s.blocked).join('/')}`);
  console.log('   you:', JSON.stringify(out.log?.[0]));
  console.log('   bot:', JSON.stringify(out.log?.[1]));
}
console.log('page errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
if (failed || errors.length) process.exitCode = 1;
