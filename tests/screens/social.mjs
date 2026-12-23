/**
 * Friends, chat, parties and custom lobbies, clicked through on two real pages (stage 5; spec sections 19, 25, 28 to 31).
 *  friends: ask by name and by code, accept, decline, take back, who is online, the card, block, report, Home.
 *  chat:    the drawer, text stays text, emoji, replies, spam wait, private messages with their number, mute.
 *  party:   invite, join, chat, new leader, take out, into a lobby together, leave.
 *  lobby:   create, the code, the public list, seats, ready, rules, host tools, private, a direct challenge.
 *  privacy: nobody may ask, write or invite; appear offline.
 *  cards:   every kind of corner card has its own switch, and Do not disturb turns them all off.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/social.mjs [part]
 * Screenshots: tests/screens/out/soc-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, call, go, openPage, sleep } from './crowd.mjs';

const OUT = 'tests/screens/out', only = process.argv.slice(2), part = (n) => !only.length || only.includes(n);
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const [kes, nova] = await Promise.all([Person.make('Kestrel', { skin: 's2' }), Person.make('Nova', { skin: 's3' })]);
const extra = [];
const someone = async (nick, skin = 's5') => { const p = await Person.make(nick, { skin }); await p.connect(); extra.push(p); return p; };
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const [A, B] = await Promise.all([openPage(b, kes), openPage(b, nova)]);
const wait = (p, f, a = null, ms = 6000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const has = (p, sel, text = '', ms = 6000) => wait(p, ([s, t]) => [...document.querySelectorAll(s)].some((e) => e.textContent.includes(t)), [sel, text], ms);
const gone = (p, sel, text = '', ms = 6000) => wait(p, ([s, t]) => ![...document.querySelectorAll(s)].some((e) => e.textContent.includes(t)), [sel, text], ms);
const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const shot = (p, n) => p.screenshot({ path: `${OUT}/soc-${n}.png` });
const row = (u) => `.fmain [data-user="${u}"]`;
const tab = async (p, t) => { await p.click(`.ftabs [data-tab="${t}"]`); await sleep(150); };
/** Every card in the corner away, so none is in the way of a click. */
const noCards = (p) => p.evaluate(() => { for (const x of document.querySelectorAll('.ncard .nx')) x.click(); });
const befriend = async () => { if (!(await A.evaluate((u) => !!window.__pvp.social.friend(u), nova.username))) await kes.friend(nova).catch(() => 0); await wait(A, (u) => !!window.__pvp.social.friend(u), nova.username); await wait(B, (u) => !!window.__pvp.social.friend(u), kes.username); };

const parts = {
  async friends() {
    await go(A, 'friends', { tab: 'friends' });
    check(await has(A, '.fempty', 'No friends yet'), 'a new player reads what to do when the list is empty');
    check(await has(A, '.fcols', 'Nova'), 'who else is online shows, without being friends');
    await A.fill('[aria-label="Username or friend code"]', nova.username);
    await A.keyboard.press('Enter');
    check(await has(B, '.ncard', 'Kestrel wants to be your friend'), 'asked by name: a corner card on the other page at once');
    check(await wait(B, () => document.querySelector('.nav[data-nav="friends"] .count, .nav[data-nav="friends"] i')?.textContent === '1'), 'the Friends tab counts 1');
    await B.click('.nav[data-nav="friends"]');
    await tab(B, 'requests');
    check(await has(B, row(kes.username), 'Accept') && await gone(B, '.ncard', 'Kestrel'), 'and it stands under Requests (the card is gone, this page says it)');
    await tab(A, 'requests');
    check(await has(A, row(nova.username), 'no answer yet'), 'the one who asked sees it is waiting');
    await A.click(`${row(nova.username)} .btn:has-text("Take back")`);
    check(await gone(B, row(kes.username)), 'taken back: gone on both sides');

    const code = await text(B, '.fcode');
    check(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code), 'the friend code has two groups of four');
    await A.fill('[aria-label="Username or friend code"]', code.toLowerCase());
    await A.keyboard.press('Enter');
    check(await has(B, row(kes.username), 'Accept'), 'asked with the friend code');
    await noCards(B);
    await B.click(`${row(kes.username)} .btn:has-text("Accept")`);
    check(await has(A, '.ncard, .toast', 'Nova'), 'the one who asked is told');
    await Promise.all([tab(A, 'friends'), tab(B, 'friends')]);
    check(await has(A, '.fmain .kh', 'Online') && await has(A, row(nova.username)) && await has(B, row(kes.username)), 'both have each other in the list, online');
    await shot(A, 'friends');

    const lumen = await someone('Lumen', 's8');
    await lumen.social('request', { username: kes.username });
    await tab(A, 'requests');
    await A.click(`${row(lumen.username)} .btn:has-text("Decline")`);
    check(await gone(A, row(lumen.username)), 'declined: the request is gone');
    const l2 = (await call('GET', '/api/social', lumen.token)).list;
    check(!l2.friends.some((f) => f.username === kes.username), 'and they are not friends');

    await tab(A, 'friends');
    await noCards(A);
    await A.click(`${row(nova.username)} .who`);
    check(await has(A, '.pcard .rival', 'have not dueled yet') && await has(A, '.pcard .pill', 'Friend'), "the player's card: their record and yours against them");
    await A.click('.pcmore .btn:has-text("Report")');
    await A.waitForSelector('.reasons');
    await A.click('.pop .btn:has-text("Send report")');
    check(await has(A, '.formerr', 'Pick a reason'), 'a report needs a reason');
    await A.keyboard.press('Escape');
    await gone(A, '.pop');

    await A.click(`${row(lumen.username)} .who`);
    await A.waitForSelector('.pcmore');
    await A.click('.pcmore .btn:has-text("Report")');
    await A.locator('.reasons .choice').nth(5).click();
    await A.fill('.pop textarea', 'a test');
    await A.click('.pop .btn:has-text("Send report")');
    check(await has(A, '.toast', 'Reported'), 'reported');
    await tab(A, 'blocked');
    check(await has(A, row(lumen.username), 'Unblock'), 'blocked with the report, and it shows under Blocked');
    const no = await lumen.social('request', { username: kes.username }).then(() => 'went through', (e) => e.message);
    check(/40[0-9]/.test(no), `a blocked player can not ask again (${no.replace(/^.*?: /, '')})`);
    await A.click(`${row(lumen.username)} .btn:has-text("Unblock")`);
    check(await has(A, '.fempty', 'Nobody blocked'), 'unblocked');

    await A.evaluate(() => window.__pvp.nav.reset('home'));
    check(await has(A, '.main', 'Nova'), 'Home shows the friend who is online');
    await shot(A, 'home');
  },

  async chat() {
    await befriend();
    await Promise.all([go(A, 'home'), go(B, 'home')]);
    await noCards(A); await noCards(B);
    await sleep(300);
    await A.keyboard.press('t');
    check(await wait(A, () => document.activeElement?.closest('.cdrawer')), 'T opens the chat, ready to write');
    await B.keyboard.press('t');
    const mark = Math.random().toString(36).slice(2, 7), evil = `<img src=x onerror="window.__bad=1"> ${mark}`;
    await A.keyboard.type(evil);
    await A.keyboard.press('Enter');
    check(await has(B, '.cdrawer .cm p', evil), 'the message arrives exactly as written');
    check(await B.evaluate(() => !window.__bad && !document.querySelector('.cm p img')) && await A.evaluate(() => !window.__bad), 'code in a message is only text');
    await A.click('.cdrawer .icobtn[aria-label="Emoji"]');
    await A.locator('.cdrawer .emoji button').first().click();
    await A.keyboard.press('Enter');
    const em = await A.evaluate(() => document.querySelector('.cdrawer .emoji button').textContent);
    check(await has(B, '.cdrawer .cm p', em), 'an emoji goes through');

    const last = '.cdrawer .cm:has(.cmre)';
    await B.locator('.cdrawer .cm', { hasText: mark }).hover();
    await B.locator('.cdrawer .cm', { hasText: mark }).locator('[aria-label="Reply"]').click();
    await B.keyboard.type(`yes ${mark}`);
    await B.keyboard.press('Enter');
    check(await has(A, last, 'Kestrel') && await has(A, `${last} p`, `yes ${mark}`), 'a reply shows what it answers');
    await shot(A, 'chat');
    for (let i = 0; i < 7; i++) { await A.fill('.cdrawer .cvform .field', `quick ${i} ${mark}`); await A.keyboard.press('Enter'); await sleep(40); }
    check(await wait(A, () => /Wait \d+ s/.test(document.querySelector('.cdrawer .cvform .field').placeholder)), 'writing too fast: a short wait that is shown');
    const kept = await B.evaluate((m) => [...document.querySelectorAll('.cdrawer .cm p')].filter((e) => e.textContent.startsWith('quick') && e.textContent.includes(m)).length, mark);
    check(kept > 0 && kept < 7, `${kept} of 7 quick messages went through`);

    await B.keyboard.press('Escape');
    check(await wait(B, () => !document.querySelector('.cdrawer')), 'Esc closes the chat');
    await wait(A, () => !/Wait/.test(document.querySelector('.cdrawer .cvform .field').placeholder), null, 15000);
    await A.click('.cdtabs .chipbtn:has-text("Private")');
    await A.click(`.cdrawer .talk[data-with="${nova.username}"]`);
    await A.fill('.cdrawer .cvform .field', `only for you ${mark}`);
    await A.keyboard.press('Enter');
    check(await wait(B, () => document.querySelector('.chatbtn .count')?.textContent === '1' && !document.querySelector('.chatbtn .count').hidden), 'a private message counts 1 on the chat button');
    await go(B, 'friends', { tab: 'messages', with: kes.username });
    check(await has(B, '.mchat .cm p', `only for you ${mark}`), 'it is in Messages');
    check(await wait(B, () => document.querySelector('.chatbtn .count').hidden), 'read: the number is gone');
    const tide = await someone('Tidepool');
    const got = await tide.see((m) => JSON.stringify(m).includes(`only for you ${mark}`), 700).then(() => true, () => false);
    check(!got, 'nobody else gets a private message');

    await go(B, 'home');
    await noCards(B);
    await B.keyboard.press('t');
    await B.click('.cdtabs .chipbtn:has-text("Everyone")');
    tide.send({ t: 'say', ch: 'lobby', text: `loud ${mark}` });
    await has(B, '.cdrawer .cm p', `loud ${mark}`);
    await B.locator('.cdrawer .cm', { hasText: `loud ${mark}` }).hover();
    // Earlier runs left messages of other Tidepools here: this one's own button.
    await B.locator('.cdrawer .cm', { hasText: `loud ${mark}` }).locator('[aria-label="Mute Tidepool"]').click();
    check(await gone(B, '.cdrawer .cm p', `loud ${mark}`), 'muted: what they wrote is hidden');
    tide.send({ t: 'say', ch: 'lobby', text: `again ${mark}` });
    check(await gone(B, '.cdrawer .cm p', `again ${mark}`, 1200) && !(await has(B, '.cdrawer .cm p', `again ${mark}`, 900)), 'and so is what they write next');
    await B.reload();
    await wait(B, () => window.__pvp?.lobby.connected && window.__pvp.nav.id === 'home', null, 20000);
    await sleep(300);
    await B.keyboard.press('t');
    await B.click('.cdtabs .chipbtn:has-text("Everyone")').catch(() => 0);
    check(await has(B, '.cdrawer .cm p', `yes ${mark}`) && !(await has(B, '.cdrawer .cm p', `loud ${mark}`, 500)), 'after a reload the history is there, still without the muted player');
    await B.keyboard.press('Escape');
    await A.keyboard.press('Escape');
  },

  async party() {
    await befriend();
    const tide = await someone('Tidepool');
    await go(A, 'friends', { tab: 'party' });
    await noCards(A); await noCards(B);
    await A.locator('.pseat.free').first().click();
    await A.click(`.pickbox [data-user="${nova.username}"] .btn`);
    await A.click('.pop .acts .btn');
    check(await has(B, '.ncard', 'Join their party'), 'the invite is a corner card');
    await B.click('.ncard .btn:has-text("Join")');
    check(await has(A, '.pseat', 'Nova'), 'they sit in the party');
    await A.evaluate((u) => window.__pvp.social.invite('party', u), tide.username);
    tide.send({ t: 'answer', id: (await tide.see((m) => m.t === 'invite')).invite.id, yes: true });
    check(await has(A, '.fmain .ph .meta', '3 of 6'), 'three of six');
    await go(B, 'friends', { tab: 'party' });
    await B.fill('.pchat .cvform .field', 'party time');
    await B.keyboard.press('Enter');
    check(await has(A, '.pchat .cm p', 'party time'), 'party chat');
    check(!(await tide.see((m) => m.t === 'chat' && m.m?.ch === 'lobby' && m.m.text === 'party time', 400).then(() => true, () => false)), 'and only there');
    await shot(A, 'party');
    check(await B.evaluate(() => !document.querySelector('.ptools')), 'only the leader has the leader tools');
    await A.click('.ptools [aria-label="Make Nova the leader"]');
    check(await has(B, '.pseat.me .lead') && await wait(B, () => !!document.querySelector('.ptools')), 'Nova leads now');
    await B.click('.ptools [aria-label="Take Tidepool out"]');
    check(await gone(A, '.pseat', 'Tidepool') && await has(A, '.fmain .ph .meta', '2 of 6'), 'taken out');
    await noCards(B);
    await B.click('.btn:has-text("Custom lobby"):not(.mode)');
    check(await wait(A, () => window.__pvp.nav.id === 'room') && await wait(B, () => window.__pvp.nav.id === 'room'), 'the leader brings everyone into one custom lobby');
    check(await wait(A, () => window.__pvp.social.room?.members.length === 2), 'both are in it');
    for (const p of [A, B]) await p.evaluate(() => window.__pvp.social.roomDo('leave'));
    await go(A, 'friends', { tab: 'party' });
    await A.click('.btn.ghost:has-text("Leave")');
    check(await has(A, '.pwrap', 'Play together') && await wait(B, () => !window.__pvp.social.party || window.__pvp.social.party.members.length === 1), 'left');
    await B.evaluate(() => window.__pvp.social.party && window.__pvp.social.partyDo('leave'));
  },

  async lobby() {
    await befriend();
    const [tide, moss] = await Promise.all([someone('Tidepool'), someone('Moss', 's7')]);
    for (const p of [A, B]) { await p.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' })); await noCards(p); }
    await sleep(400);
    check(await has(A, '.lright', 'Got a code?'), 'Home, Custom Lobby: the code box and the open lobbies');
    await A.click('.bigplay');
    check(await wait(A, () => window.__pvp.nav.id === 'room' && !!window.__pvp.social.room), 'Create opens a lobby');
    const code = await text(A, '.fcode.six');
    check(/^[A-Z0-9]{6}/.test(code), 'with a code of six');
    const six = await A.evaluate(() => window.__pvp.social.room.code);
    // Only an open lobby is in the list.
    const open = await A.evaluate(() => window.__pvp.social.room.open);
    if (!open) await A.click('.rright .ph .seg button:not(.on)');
    check(await has(B, `[data-code="${six}"]`, 'Kestrel'), 'an open lobby is in the shared list');
    await B.click(`[data-code="${six}"] .btn`);
    check(await wait(B, () => window.__pvp.nav.id === 'room') && await has(A, '.rright .ph', '2 of'), 'Join takes one click');
    check(await A.evaluate(() => document.querySelector('.bigplay').disabled) && await has(A, '.bigplay', 'not ready'), 'the host can not start before the other is ready');
    await B.click('.bigplay');
    check(await wait(A, () => !document.querySelector('.bigplay').disabled) && await has(A, '.bigplay', 'START'), 'ready: now it starts');
    const before = await B.evaluate(() => JSON.stringify(window.__pvp.social.room.setup.rules));
    await A.click('.rrules');
    await A.waitForSelector('.rulerow');
    await A.locator('.rulerow .seg').first().locator('button:not(.on)').first().click();
    await A.click('.pop .btn:has-text("Use these rules")');
    check(await wait(B, (was) => JSON.stringify(window.__pvp.social.room.setup.rules) !== was, before), 'changed rules show to both');
    check(await B.evaluate(() => !window.__pvp.social.room.members.find((m) => m.nick === 'Nova').ready), 'and everybody says ready again');
    await B.fill('.rchat .cvform .field', 'hello lobby');
    await B.keyboard.press('Enter');
    check(await has(A, '.rchat .cm p', 'hello lobby'), 'lobby chat');
    tide.send({ t: 'room', do: 'join', code: six });
    check(await has(A, `.rright [data-user="${tide.username}"]`, 'Watching'), 'a third player joins by code and watches');
    await shot(A, 'lobby');
    await A.click(`.rright [data-user="${nova.username}"] [aria-label="Nova watches"]`);
    await A.click(`.rright [data-user="${tide.username}"] [aria-label="Give Tidepool a seat"]`);
    check(await has(A, `.rright [data-user="${tide.username}"]`, 'Seat 2') && await has(B, '.bigplay', 'WATCHING'), 'the host changes who sits');
    await A.click(`.rright [data-user="${tide.username}"] [aria-label="Take Tidepool out"]`);
    await A.click('.pop .btn:has-text("Take out")');
    check(await gone(A, `.rright [data-user="${tide.username}"]`), 'taken out');
    tide.send({ t: 'room', do: 'join', code: six });
    check(!(await has(A, `.rright [data-user="${tide.username}"]`, '', 800)), 'and can not come back');
    await A.click('.rright .ph .seg button:not(.on)');
    await moss.see((m) => m.t === 'rooms' || m.t === 'lists' || JSON.stringify(m).includes('rooms'), 3000).catch(() => 0);
    check(await wait(A, () => window.__pvp.social.room.open === false), 'made private');
    await A.click(`.rright [data-user="${nova.username}"] [aria-label="Make Nova the host"]`);
    check(await wait(B, () => window.__pvp.social.room.members.find((m) => m.nick === 'Nova').username === window.__pvp.social.room.host), 'Nova is the host');
    for (const p of [A, B]) await p.click('.topbar .btn:has-text("Leave the lobby")');
    check(await wait(A, () => window.__pvp.nav.id === 'home' && !window.__pvp.social.room) && await wait(B, () => !window.__pvp.social.room), 'left, back on Home');

    // A challenge from the friends list, answered on the other page: both land in the same duel.
    await go(A, 'friends', { tab: 'friends' });
    await noCards(A); await noCards(B);
    await A.click(`${row(nova.username)} [data-act="challenge"]`);
    check(await has(B, '.ncard', 'Kestrel challenges you'), 'one click challenges a friend');
    await shot(B, 'challenged');
    await B.click('.ncard .btn:has-text("Accept")');
    const both = await Promise.all([A, B].map((p) => wait(p, () => window.__game?.host.state === 'playing', null, 25000)));
    check(both.every(Boolean), 'both are in the duel');
    for (const p of [A, B]) await p.evaluate(() => window.__pvp.nav.reset('home'));
  },

  async privacy() {
    const rook = await someone('Rook', 's10');
    const tries = async () => ({
      ask: await rook.social('request', { username: kes.username }).then(() => true, () => false),
      write: (rook.log.length = 0, rook.send({ t: 'say', ch: 'dm', to: kes.username, text: 'hey' }), !(await rook.see((m) => m.t === 'oops', 900).then(() => true, () => false))),
      invite: (rook.log.length = 0, rook.send({ t: 'invite', kind: 'party', to: kes.username }), await A.waitForFunction(() => window.__pvp.social.openInvites().some((i) => i.from.nick === 'Rook'), null, { timeout: 900 }).then(() => true, () => false)),
    });
    // Settings are saved to the account a moment after a change: wait for that.
    const saved = async (o) => { const r = A.waitForResponse((x) => x.url().endsWith('/api/settings') && x.request().method() === 'PUT' && x.ok(), { timeout: 8000 }); await A.evaluate((s) => window.__pvp.settings.patch(s), o); await r; await sleep(150); };
    await saved({ pvRequests: 'none', pvMessages: 'none', pvInvites: 'none' });
    const shut = await tries();
    check(!shut.ask, 'nobody may ask: a request is refused');
    check(!shut.write && await A.evaluate(() => !window.__pvp.social.talks.some((t) => t.with.nick === 'Rook')), 'nobody may write: no message arrives');
    check(!shut.invite, 'nobody may invite: no invite arrives');
    await saved({ pvRequests: 'all', pvMessages: 'all', pvInvites: 'all', pvHidden: true });
    check(await wait(B, (u) => !window.__pvp.lobby.online.some((o) => o.username === u), kes.username), 'appear offline: nobody sees them online');
    await saved({ pvHidden: false });
    check(await wait(B, (u) => window.__pvp.lobby.online.some((o) => o.username === u), kes.username), 'and back');
    const open = await tries();
    check(open.ask && open.write && open.invite, 'with everything allowed again all three arrive');
  },

  async cards() {
    await A.evaluate(() => window.__pvp.nav.reset('home'));
    await noCards(A);
    // Every card that comes is written down and closed, so that three at most is no limit here.
    await A.evaluate(() => {
      window.seen = [];
      new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if (n.dataset?.note) { window.seen.push(n.dataset.note.split(':')[0]); n.querySelector('.nx').click(); } }).observe(document.querySelector('.toasts') ?? document.body, { childList: true, subtree: true });
    });
    const KINDS = { ntRequests: 'acc', ntOnline: 'on', ntChat: 'dm', ntInvites: 'inv' }, all = Object.values(KINDS);
    // One new player does all four: says yes to a request, comes online, writes, invites.
    const round = async (nick, set) => {
      await A.evaluate((s) => { window.seen.length = 0; window.__pvp.settings.patch({ dnd: false, ntRequests: true, ntOnline: true, ntChat: true, ntInvites: true, ...s }); }, set);
      const p = await Person.make(nick);
      extra.push(p);
      await kes.friend(p);
      await wait(A, (u) => !!window.__pvp.social.friend(u), p.username);
      await p.connect();
      p.send({ t: 'say', ch: 'dm', to: kes.username, text: 'hey' });
      p.send({ t: 'invite', kind: 'party', to: kes.username });
      const got = await wait(A, (n) => window.__pvp.social.openInvites().some((i) => i.from.nick === n) && window.__pvp.social.talks.some((t) => t.with.nick === n), nick);
      await sleep(500);
      return { got, seen: await A.evaluate(() => [...new Set(window.seen)]) };
    };
    const same = (a, x) => a.length === x.length && x.every((k) => a.includes(k));
    const every = await round('Cardall', {});
    check(same(every.seen, all), `all switches on: a card for each of the four (${every.seen.join(' ')})`);
    const dnd = await round('Carddnd', { dnd: true });
    check(dnd.got && !dnd.seen.length, `Do not disturb: no card at all, and the message and the invite still wait in Friends (${dnd.seen.join(' ') || 'none'})`);
    for (const [key, kind] of Object.entries(KINDS)) {
      const r = await round(`Card${kind}`, { [key]: false });
      check(r.got && same(r.seen, all.filter((k) => k !== kind)), `${key} off: only that kind stays away (${r.seen.join(' ')})`);
    }
    await A.evaluate(() => window.__pvp.settings.patch({ dnd: false, ntRequests: true, ntOnline: true, ntChat: true, ntInvites: true }));
  },
};

for (const [name, run] of Object.entries(parts)) {
  if (!part(name)) continue;
  console.log(`-- ${name}`);
  try {
    await run();
  } catch (e) {
    check(false, `${name} stopped: ${String(e).slice(0, 400)}`);
    await shot(A, `fail-${name}-a`); await shot(B, `fail-${name}-b`);
  }
}
for (const [n, p] of [['Kestrel', A], ['Nova', B]]) if (p.problems.length) check(false, `errors on ${n}'s page: ${p.problems.slice(0, 3).join(' | ')}`);
console.log(bad ? `${bad} FAILED` : 'ALL OK');
await b.close();
for (const x of extra) x.close();
process.exit(bad ? 1 : 0);
