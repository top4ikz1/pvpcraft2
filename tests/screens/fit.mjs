/**
 * What you need is whole on the screen at the sizes people have (spec section 28; a Chromebook's browser leaves about
 * 1366x650): the top bar's parts never touch, PLAY and the Updates button on Home, a party's buttons and chat, a
 * custom lobby's START and chat, all without scrolling and without anything over them.
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/fit.mjs
 */
import { chromium } from './browser.mjs';
import { CHROME, Person, go, openPage, sleep, theOwner } from './crowd.mjs';

const SIZES = [[1366, 650], [1280, 720], [1366, 768], [1200, 640], [1440, 900], [1920, 1080]];
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const crowd = await Promise.all([['Nova', 's3'], ['Bramble', 's4'], ['Tidepool', 's5'], ['Moss', 's7'], ['Rook', 's10']].map(([n, skin]) => Person.make(n, { skin })));
await Promise.all(crowd.map((p) => p.connect()));
const b = await chromium.launch({ executablePath: CHROME, headless: true });

/** Which of these are not whole on the screen, or have something else on top at their middle or corners. */
const cut = (page, list) => page.evaluate((sels) => sels.filter((s) => {
  const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width);
  if (!e) return true;
  const r = e.getBoundingClientRect(), main = document.querySelector('.main').getBoundingClientRect();
  if (r.top < main.top - 1 || r.bottom > main.bottom + 1 || r.left < 0 || r.right > innerWidth + 1) return true;
  return [[0.5, 0.5], [0.06, 0.2], [0.94, 0.8]].some(([x, y]) => { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return !t || !(e.contains(t) || t.contains(e)); });
}), list);

for (const [who, me] of [['a player with a long name', await Person.make('WWWWWWWWWWWWWWWW', { skin: 's2', homeMode: 'quick' })], ['the owner', await theOwner('Kestrel', { homeMode: 'quick' })]]) {
  const page = await openPage(b, me);
  await page.addStyleTag({ content: '.toasts, .ncards { display: none !important; }' });
  const each = async (name, sels) => {
    const out = [];
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(260);
      const c = await cut(page, sels);
      if (c.length) out.push(`${w}x${h}: ${c.join(' ')}`);
      const touch = await page.evaluate(() => {
        const t = [...document.querySelectorAll('.tabsbar > *')].map((e) => e.getBoundingClientRect().right), q = [...document.querySelectorAll('.mtop .right > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
        return Math.max(...t) > Math.min(...q.map((r) => r.left)) || Math.max(...q.map((r) => r.right)) > innerWidth;
      });
      if (touch) out.push(`${w}x${h}: the top bar`);
    }
    check(!out.length, `${who}, ${name} ${out.join('; ')}`);
  };
  // Home is there once PLAY can be clicked: the loading screen lies over it before.
  await page.waitForFunction(() => { const e = document.querySelector('.bigplay'), r = e?.getBoundingClientRect(); return r?.width && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, null, { timeout: 15000 });
  await each('Home', ['.bigplay', '.newsbtn', '.lobbybox', '.mode.m-custom']);
  await page.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' }));
  await each('Home, custom lobbies', ['.bigplay', '.joinrow .btn']);
  await page.evaluate((u) => { for (const x of u) window.__pvp.social.invite('party', x); }, crowd.slice(0, 2).map((p) => p.username));
  for (const p of crowd.slice(0, 2)) p.send({ t: 'answer', id: (await p.see((m) => m.t === 'invite')).invite.id, yes: true });
  await go(page, 'friends', { tab: 'party' });
  await page.waitForFunction(() => window.__pvp.social.party?.members.length === 3);
  await each('Party', ['.pwrap .btn.primary', '.pseat.free', '.pchat .cvform .field']);
  await page.evaluate(() => window.__pvp.social.partyDo('leave'));
  await page.evaluate(() => window.__pvp.social.roomDo('create', { open: true, setup: { kit: 'sword', map: 'vote', rules: {} } }));
  await page.waitForFunction(() => window.__pvp.nav.id === 'room' && window.__pvp.social.room);
  const code = await page.evaluate(() => window.__pvp.social.room.code);
  for (const p of crowd) { p.send({ t: 'room', do: 'join', code }); await p.see((m) => m.t === 'room' && m.room?.code === code); }
  await each('Custom lobby', ['.bigplay', '.rstage', '.rchat .cvform .field', '.fcode.six .btn']);
  await page.screenshot({ path: 'tests/screens/out/fit-room.png' });
  await page.evaluate(() => window.__pvp.social.roomDo('leave'));
  for (const p of crowd) p.send({ t: 'party', do: 'leave' });
  if (page.problems.length) check(false, `errors: ${page.problems.slice(0, 2).join(' | ')}`);
  await page.close();
}
console.log(bad ? `${bad} FAILED` : 'ALL OK');
await b.close();
for (const p of crowd) p.close();
process.exit(bad ? 1 : 0);
