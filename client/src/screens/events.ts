/**
 * Events (spec sections 28, 34, 36, 37, 39, 40), in three pages. Quests: three a day and three a week, one swap a day, and what
 * everything pays. Season: the theme, its row of rewards, and this week's race. Challenges: today's event, the boss of the week,
 * the mode of the day, and the bot ladder. All of it can be played alone, and every bot says it is one.
 */
import { botTag, btn, clear, h, headImg, icon } from '../core/dom.ts';
import { addSearch, errorBox, nav, register, tabBadge, toast } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { progress } from '../net/progress.ts';
import { social } from '../net/social.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { mapInfo } from '../game/map-info.ts';
import { kitLine } from '../game/inventory.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { portrait, nameEl } from './people.ts';
import { ruleWords } from './rule-list.ts';
import { Wardrobe } from './wardrobe.ts';
import { inOrder, picOf, questRow } from './quest-list.ts';
import { comma, coinsEl, nth } from './purse.ts';
import { untilText } from './ranks.ts';
import { eventLobby, startBoss, startEvent, startRung } from './challenges.ts';
import { eventWhen } from './board.ts';
import { DAY_EVENTS, LADDER, bossAt, dayModeAt, eventAt, eventRules, type DayMode } from '../../../shared/src/progress/events.ts';
import { SEASONS_PER_THEME, THEMES, dayAt, dayEnd, seasonEnd, themeEnds, themeOf } from '../../../shared/src/progress/season.ts';
import { EARN, LIMITS } from '../../../shared/src/progress/coins.ts';
import { CAT_ONE, cosItem, type Cat } from '../../../shared/src/cosmetics/catalog.ts';
import { KITS, BOT_LEVELS } from '../../../shared/src/config/game.ts';
import { asKit } from '../../../shared/src/social/rules.ts';
import { STYLE_NAMES } from '../../../shared/src/bot/roster.ts';
import type { Quest } from '../../../shared/src/progress/quests.ts';

type Page = 'quests' | 'season' | 'challenges';
const PAGES: [Page, string, string][] = [['quests', 'Quests', 'list'], ['season', 'Season', 'star'], ['challenges', 'Challenges', 'swords']];
let last: Page = 'quests';
const closet = () => new Wardrobe({ save: () => false, view: () => null, redraw: () => undefined, pass: () => true, kit: () => settings.s.lastKit });
const MODE_INFO: Record<DayMode, { name: string; icon: string; map: string }> = { team: { name: 'Team Fight', icon: 'people', map: 'kickoff' }, ctf: { name: 'Capture the Flag', icon: 'flag', map: 'twin_castles' }, last: { name: 'Last One Standing', icon: 'crown', map: 'krakens_cove' }, bed: { name: 'BedWars', icon: 'bed', map: 'bath_time' } };

register({
  id: 'events', title: 'Events', layout: 'menu', nav: 'events', root: true, auth: true, icon: 'calendar',
  render(ctx) {
    void showMenuWorld();
    void progress.load();
    seenDay = dayAt(Date.now());
    try { localStorage.setItem(SEEN, String(seenDay)); } catch { /* a browser that keeps nothing: until the page is closed */ }
    news();
    let page: Page = PAGES.some(([p]) => p === ctx.params['tab']) ? (ctx.params['tab'] as Page) : last;
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Events' }), purse = h('div', { class: 'evpurse' }), body = h('div', { class: 'evbody' });
    ctx.root.append(h('div', { class: 'events' }, h('div', { class: 'evhead' }, tabs, h('div', { class: 'grow' }), purse), body));
    const w = closet();

    const drawHead = () => {
      clear(tabs);
      for (const [id, label, ic] of PAGES) {
        const b = h('button', { class: `tab${page === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(page === id), 'data-ev': id }, icon(ic), label);
        b.addEventListener('click', () => { if (page === id) return; page = last = id; sound.ui('toggle'); draw(); });
        tabs.append(b);
      }
      clear(purse);
      const m = progress.mine, L = progress.level;
      if (!m) return;
      purse.append(h('span', { class: 'evlv', title: `${L.into} of ${L.need} XP to level ${L.level + 1}` }, h('b', { class: 'lvtag big' }, String(L.level)), h('span', { class: 'xpbar' }, h('i', { style: `width:${Math.round((L.into / L.need) * 100)}%` }))), coinsEl(m.coins, 'big'),
        btn('Shop', { cls: 'sm gold', icon: 'chest', onClick: () => nav.go('customize', { tab: 'shop' }) }));
    };

    // ---------------------------------------------------------------- quests
    const questCard = (week: boolean, list: Quest[]) => {
      const m = progress.mine!, e = week ? EARN.weekly : EARN.daily, left = week ? seasonEnd(m.season) : dayEnd(Date.now());
      const swapFor = (q: Quest): HTMLElement | null => {
        if (week || q.done) return null;
        const b = h('button', { class: 'icobtn qswap', type: 'button', title: m.swapped ? 'One swap a day: the next one is tomorrow' : 'Swap it for another one (once a day)', 'aria-label': 'Swap this quest' }, icon('dice'));
        b.disabled = m.swapped;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          b.disabled = true;
          progress.swap(q).then(() => { sound.play('match-found', 'ui', { vol: 0.5 }); toast('A new quest for you.', 'good'); }, (er: Error) => { b.disabled = false; toast(er.message, 'bad'); });
        });
        return b;
      };
      return h('section', { class: `card hc-${week ? 'purple' : 'green'}` }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(week ? 'calendar' : 'list')), h('h3', null, week ? 'This week' : 'Today'), h('span', { class: 'meta' }, icon('clock', 's'), `New ones in ${untilText(left)}`)),
        h('div', { class: 'qlist' }, ...inOrder(list).map((q) => { const s = swapFor(q), r = questRow(q); if (s) r.append(s); return r; }), list.length ? null : h('p', { class: 'muted small' }, 'All done.')),
        h('div', { class: 'qpay tiny muted' }, 'Each one: ', coinsEl(e.coins), h('span', null, `${e.xp} XP`), h('span', null, `${e.sp} season points`), h('span', { class: 'grow' }), week ? 'They wait two weeks for you' : 'They wait three days for you'));
    };
    const payRow = (what: string, a: number, b?: number) => h('div', { class: 'prw' }, h('span', null, what), coinsEl(a), b === undefined ? h('i') : coinsEl(b));
    const quests = () => {
      const m = progress.mine!, board = social.board.events.filter((e) => e.ends > Date.now()).sort((a, b) => a.starts - b.starts);
      return h('div', { class: 'col', style: 'gap:14px' }, ...(board.length ? [h('div', { class: 'evowner' }, ...board.map((e) => h('div', { class: 'card evo hc-red' }, h('span', { class: 'itile' }, icon(e.icon)), h('div', null, h('b', null, e.title), h('span', { class: 'small muted' }, `${eventWhen(e)}${e.text ? `. ${e.text}` : ''}`)), h('span', { class: 'pill' }, 'From the owner'))))] : []),
        h('div', { class: 'evtwo' }, questCard(false, m.quests.filter((q) => !q.week)), questCard(true, m.quests.filter((q) => q.week))),
        h('section', { class: 'card hc-gold paycard' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('coin')), h('h3', null, 'What pays coins'), h('span', { class: 'meta' }, 'They buy looks, never power')),
          h('div', { class: 'paygrid' }, h('div', null, h('div', { class: 'prw prh' }, h('span'), h('span', null, 'Win'), h('span', null, 'Loss')), payRow('Duel against a person', EARN.people.win.coins, EARN.people.loss.coins), payRow('Bot duel', EARN.bots.win.coins, EARN.bots.loss.coins), payRow('Team Fight, Last One Standing', Math.round(EARN.people.win.coins * EARN.big), Math.round(EARN.people.loss.coins * EARN.big)), payRow('Flags, BedWars', EARN.people.win.coins * EARN.goal, Math.round(EARN.people.loss.coins * EARN.goal))),
            h('div', null, payRow('On top when ranked', EARN.ranked.coins), payRow('A new best tier, from', EARN.tier.coins), payRow('Every new level', EARN.level.coins), payRow('Achievements, from', EARN.goal1[0]), payRow('Boss of the week', EARN.boss.coins))),
          h('p', { class: 'tiny muted' }, `Bots pay up to ${LIMITS.botCoins} coins a day. Against the same person ${LIMITS.pairFull} matches a day pay in full. Leaving early pays nothing.`)));
    };

    // ---------------------------------------------------------------- the season
    const season = () => {
      const m = progress.mine!, th = themeOf(m.season), end = themeEnds(m.season), info = mapInfo(th.map), row = th.steps, top = row[row.length - 1]!.at;
      const at = Math.min(1, row.reduce((f, s, i) => { const from = i ? row[i - 1]!.at : 0; return m.tp >= s.at ? (i + 1) / row.length : m.tp > from ? (i + (m.tp - from) / (s.at - from)) / row.length : f; }, 0));
      const next = row.find((s) => s.at > m.tp);
      const steps = h('div', { class: 'strack' }, h('div', { class: 'sline' }, h('i', { style: `width:${(at * 100).toFixed(1)}%` })), ...row.map((s, i) => {
        const [cat, id] = 'item' in s ? s.item.split(':') as [Cat, string] : [null, ''], c = cat ? cosItem(cat, id) : null, got = m.tp >= s.at;
        const el = h('button', { class: `sstep${got ? ' got' : s === next ? ' next' : ''}`, type: 'button', title: c ? `${c.name}, ${CAT_ONE[c.cat].toLowerCase()}: ${s.at} points` : `${'coins' in s ? s.coins : 0} coins: ${s.at} points` },
          h('span', { class: 'spic' }, c ? w.picture(c) ?? icon(c.cat === 'title' ? 'crown' : 'star') : icon('coin'), got ? h('i', { class: 'sgot' }, icon('check', 's')) : null), h('b', null, c ? c.name : `${'coins' in s ? s.coins : 0} coins`), h('span', { class: 'tiny' }, c ? CAT_ONE[c.cat] : 'Coins'), h('span', { class: 'sno num' }, comma(s.at)));
        el.addEventListener('click', () => { sound.ui('click'); if (c) nav.go('customize', { item: `${c.cat}:${c.id}` }); });
        el.style.setProperty('--i', String(i));
        return el;
      }));
      const ranks = progress.ranks, race = ranks?.race.slice(0, 5) ?? [], me = account.user!.username;
      const board = h('section', { class: 'card hc-gold' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('trophy')), h('h3', null, "This week's race"), h('span', { class: 'meta' }, icon('clock', 's'), `${untilText(seasonEnd(m.season))} left`)),
        ...race.map((r, i) => h('div', { class: `rcrow${r.username === me ? ' you' : ''} p${i + 1}` }, h('b', { class: 'num' }, `${i + 1}.`), headImg(r.skin, 0, 'hh'), nameEl(r), h('span', { class: 'rcbar' }, h('i', { style: `width:${Math.max(4, Math.round((r.points / (race[0]!.points || 1)) * 100))}%` })), h('b', { class: 'num' }, String(r.points)))),
        race.length ? null : h('p', { class: 'muted small' }, 'Nobody has points yet this week. Play a match and you lead.'),
        h('div', { class: 'row between', style: 'margin-top:10px' }, h('span', { class: 'small muted' }, m.race.place ? `You are ${nth(m.race.place)} with ${m.race.points} points` : 'You have no points this week yet'), btn('All of it', { cls: 'sm', onClick: () => nav.go('ranks', { tab: 'week' }) })));
      const i0 = THEMES.indexOf(th), coming = [1, 2, 3].map((k) => THEMES[(i0 + k) % THEMES.length]!);
      return h('div', { class: 'col', style: 'gap:14px' },
        h('section', { class: 'card sbanner', style: `--sc:#${th.color};--pic:url(${info.img})` }, h('div', { class: 'sbt' }, h('span', { class: 'spill' }, `Season ${m.season}, week ${((m.season - 1) % SEASONS_PER_THEME) + 1} of ${SEASONS_PER_THEME}`), h('h1', null, th.name), h('p', null, th.say)),
          h('div', { class: 'sbp' }, h('b', { class: 'num' }, comma(m.tp)), h('span', null, `of ${comma(top)} points`), h('span', { class: 'tiny' }, next ? `${next.at - m.tp} to the next reward` : 'You have them all'))),
        h('section', { class: 'card', style: `--sc:#${th.color}` }, steps, h('p', { class: 'tiny muted', style: 'margin:12px 0 0' }, `Every match and quest gives season points. The rewards stay until ${new Date(end - 1).toLocaleDateString([], { day: 'numeric', month: 'long' })}; what you do not reach is in the shop afterwards.`)),
        h('div', { class: 'evtwo' }, board, h('section', { class: 'card hc-purple evcome' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('calendar')), h('h3', null, 'Coming up')),
          ...coming.map((t, k) => h('div', { class: 'cmrow', style: `--sc:#${t.color};--pic:url(${mapInfo(t.map).img})` }, h('b', null, t.name), h('span', null, t.say), h('i', null, `in ${(k * SEASONS_PER_THEME) + SEASONS_PER_THEME - ((m.season - 1) % SEASONS_PER_THEME)} weeks`))))));
    };

    // ---------------------------------------------------------------- today's event, the boss, the ladder
    const challenges = () => {
      const m = progress.mine!, now = Date.now(), e = eventAt(now), boss = bossAt(now), mode = MODE_INFO[dayModeAt(now)], tomorrow = DAY_EVENTS[(dayAt(now) + 1) % DAY_EVENTS.length]!, rules = eventRules(e);
      const pay = (done: boolean, what: string, n: number) => h('span', { class: `rwchip${done ? ' done' : ''}` }, done ? icon('check', 's') : icon('coin', 's'), done ? what : `${what} ${n}`);
      const ev = h('section', { class: 'card chal evday', style: `--sc:#${e.color};--pic:url(${mapInfo(e.map).img})` }, h('div', { class: 'chh' }, h('span', { class: 'itile' }, picOf(e.icon)), h('div', null, h('span', { class: 'spill' }, "Today's event"), h('h2', null, e.name)), h('span', { class: 'chc' }, icon('clock', 's'), untilText(dayEnd(now)))),
        h('p', null, e.say), h('div', { class: 'cbwords' }, ...ruleWords(rules).map((x) => h('span', { class: 'prule' }, x))), kitLine(rules.own ? asKit(rules.own) : KITS[e.kit]),
        h('div', { class: 'rwline' }, pay(m.event >= 1, 'Play', EARN.event.play.coins), pay(m.event >= 2, 'Win', EARN.event.win.coins), h('span', { class: 'tiny' }, `Tomorrow: ${tomorrow.name}`)),
        h('div', { class: 'row', style: 'gap:9px' }, btn('Play against a bot', { cls: 'primary', icon: 'bot', onClick: () => startEvent() }), btn('Open a lobby', { icon: 'people', title: 'A public lobby with these rules, for people', onClick: () => eventLobby() })));
      const pic = h('div', { class: 'bosspic' });
      void portrait({ username: '', nick: boss.name, skin: boss.skin, gear: boss.gear }, 3, boss.own.hotbar.find((s) => s)?.[0] ?? 'diamond_sword').then((u) => u && !ctx.gone && pic.append(h('img', { src: u, alt: '', class: 'px' })));
      const bs = h('section', { class: 'card chal evboss', style: `--sc:#${boss.color};--pic:url(${mapInfo(boss.map).img})` }, pic, h('div', { class: 'bossin' }, h('div', { class: 'chh' }, h('div', null, h('span', { class: 'spill' }, 'Boss of the week ', botTag()), h('h2', null, boss.name), h('span', { class: 'small muted' }, boss.title)), h('span', { class: 'chc' }, icon('clock', 's'), untilText(seasonEnd(m.season)))),
        h('div', { class: 'bosshp' }, icon('heart'), h('b', { class: 'num' }, `${boss.health / 2} hearts`), h('span', null, 'You have 10')), h('p', null, boss.blurb), h('div', { class: 'bosskit' }, h('span', { class: 'tiny' }, 'It carries'), kitLine(asKit(boss.own))), h('div', { class: 'bosskit' }, h('span', { class: 'tiny' }, 'You play'), h('b', { class: 'small bkit' }, h('img', { class: 'px ico', src: `/assets/items/${KIT_ART[boss.yours]}.png`, alt: '' }), KITS[boss.yours].name)), h('p', { class: 'tip' }, icon('bulb', 's'), boss.tip),
        h('div', { class: 'rwline' }, pay(m.boss, m.boss ? 'Beaten this week' : 'First win', EARN.boss.coins)), h('div', { class: 'row' }, btn(m.boss ? 'Fight it again' : 'Fight', { cls: 'primary', icon: 'swords', onClick: () => startBoss() }))));
      const md = h('section', { class: 'card chal evmode', style: `--sc:#f6c544;--pic:url(${mapInfo(mode.map).img})` }, h('div', { class: 'chh' }, h('span', { class: 'itile' }, icon(mode.icon)), h('div', null, h('span', { class: 'spill' }, 'Mode of the day'), h('h2', null, mode.name)), h('b', { class: 'x2big' }, 'x2', icon('coin'))), h('p', null, 'Double coins until midnight UTC, with people or with bots.'), h('div', { class: 'row' }, btn('Go there', { cls: 'primary', icon: mode.icon, onClick: () => nav.reset('home', { mode: dayModeAt(now) }) })));
      // The ladder: the rungs climbed, the one in front of you, and the rest.
      const cur = m.rung + 1;
      const rungs = h('div', { class: 'ladder' }, ...LADDER.map((b, i) => {
        const n = i + 1, done = n <= m.rung, here = n === cur;
        const el = h('button', { class: `rung${done ? ' done' : here ? ' here' : ' far'}`, type: 'button', style: `--k:${n}`, title: `${b.name}: ${b.blurb}` }, h('span', { class: 'rno num' }, String(n)), headImg(b.skin, 0, 'hh'), h('b', null, b.name), h('span', { class: 'tiny' }, `${BOT_LEVELS[b.level]!.name}, ${KITS[b.kit].name}`), done ? h('span', { class: 'coins got' }, icon('check', 's')) : coinsEl(EARN.rung[i]!));
        el.addEventListener('click', () => { if (n > cur) return void toast(`Beat ${LADDER[cur - 1]!.name} on rung ${cur} first.`, 'info'); startRung(n); });
        return el;
      }));
      const foe = LADDER[cur - 1];
      const lad = h('section', { class: 'card hc-orange' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('stairs')), h('h3', null, 'Bot ladder'), h('span', { class: 'meta' }, botTag(), `${m.rung} of ${LADDER.length} rungs climbed`)), rungs,
        h('div', { class: 'ladnow' }, foe ? [headImg(foe.skin, 0, 'hh'), h('div', null, h('b', null, `Next: ${foe.name}`), h('span', { class: 'small muted' }, `${STYLE_NAMES[foe.style]}. ${foe.blurb}`)), h('span', { class: 'grow' }), h('img', { class: 'px ico', src: `/assets/items/${KIT_ART[foe.kit]}.png`, alt: KITS[foe.kit].name }), btn(`Fight ${foe.name}`, { cls: 'primary', icon: 'swords', onClick: () => startRung(cur) })] : [icon('crown'), h('div', null, h('b', null, 'You climbed the whole ladder'), h('span', { class: 'small muted' }, 'Every rung can be fought again.'))]));
      return h('div', { class: 'col', style: 'gap:14px' }, h('div', { class: 'chgrid' }, h('div', { class: 'col', style: 'gap:14px' }, ev, md), bs), lad);
    };

    const draw = () => {
      drawHead();
      clear(body);
      if (!progress.mine) {
        body.append(progress.problem ? errorBox(progress.problem, () => void progress.load()) : h('div', { class: 'card rkempty' }, 'Loading'));
        return;
      }
      body.append(page === 'quests' ? quests() : page === 'season' ? season() : challenges());
    };
    draw();
    void progress.loadRanks().catch(() => undefined);
    let key = '';
    ctx.cleanup(progress.on(() => {
      const k = JSON.stringify([progress.mine, page === 'season' ? progress.ranks?.race.slice(0, 5) : 0]);
      if (ctx.gone || k === key) return;
      key = k;
      draw();
    }));
    // The owner's own events (section 42) come and go while the page is open.
    let shown = social.board.events.length;
    ctx.cleanup(social.on(() => {
      const n = social.board.events.length;
      if (n === shown || page !== 'quests') return;
      shown = n;
      draw();
    }));
  },
});

/** A mark on the tab while today's quests and event have not been looked at yet: it goes away with the first visit of the day. */
const SEEN = 'pvp2.evday';
let seenDay = 0;
try { seenDay = Number(localStorage.getItem(SEEN)) || 0; } catch { /* nothing kept */ }
function news(): void {
  tabBadge('events', account.user && progress.mine && seenDay !== dayAt(Date.now()) ? '!' : 0);
}
progress.on(news);

addSearch(() => account.user ? [
  { label: 'Quests', hint: 'Today and this week', icon: 'list', keywords: 'quests daily weekly coins missions tasks', run: () => nav.go('events', { tab: 'quests' }) },
  { label: 'Season', hint: 'Rewards and the weekly race', icon: 'star', keywords: 'season pass rewards battle track theme race', run: () => nav.go('events', { tab: 'season' }) },
  { label: "Today's event", hint: eventAt(Date.now()).name, icon: 'calendar', keywords: 'event daily challenge mode of the day', run: () => nav.go('events', { tab: 'challenges' }) },
  { label: 'Boss of the week', hint: bossAt(Date.now()).name, icon: 'bot', keywords: 'boss bot fight challenge', run: () => nav.go('events', { tab: 'challenges' }) },
  { label: 'Bot ladder', hint: 'Twelve bots, one after the other', icon: 'stairs', keywords: 'ladder bots climb rung', run: () => nav.go('events', { tab: 'challenges' }) },
] : []);
