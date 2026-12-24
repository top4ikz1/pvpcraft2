/**
 * Rankings (spec sections 19, 36; built like MCTiers, docs/stage1/DESIGN.md section 6 and the mockup approved with stage 1):
 * the overall list by points, a tier list per kit in five columns, Team Fight, and this week's race. Everyone or friends, a
 * search box, and the player's card beside it. With a handful of players it still says something: who is right above you and
 * how many points that is, and what you still have to play.
 */
import { append, btn, clear, h, icon, spinner } from '../core/dom.ts';
import { errorBox, nav, register, addSearch } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { progress, type RankRow, type Ranks } from '../net/progress.ts';
import { social } from '../net/social.ts';
import { lobby } from '../net/lobby.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { ladderIcon, ladderName, ladderShort, tierName, tierNo, tierTag, isHigh } from '../game/tier-art.ts';
import { lookPicture } from './wardrobe.ts';
import { challenge, doing, headOf, nameEl, openPerson, rivalBar } from './people.ts';
import { queue } from '../net/queue.ts';
import { settings } from '../core/settings.ts';
import { LADDERS, RANKED_KITS, RANKS, TIER_POINTS, TITLES, tierIn, titleOf, type Ladder } from '../../../shared/src/progress/ranks.ts';
import { RACE, seasonEnd, themeOf } from '../../../shared/src/progress/season.ts';
import type { PlayerCard } from '../../../shared/src/social/social.ts';

type Tab = 'all' | Ladder | 'week';
const TABS: Tab[] = ['all', ...LADDERS, 'week'];
export const REGIONS: Record<string, string> = { EU: 'Europe', NA: 'North America', SA: 'South America', AS: 'Asia', OC: 'Oceania', AF: 'Africa', AN: 'Antarctica' };
let lastTab: Tab = 'all', onlyFriends = false;

export const regionTag = (r: string): HTMLElement | null => (REGIONS[r] ? h('span', { class: `rgn r-${r}`, title: REGIONS[r]! }, r) : null);
/** The title of a number of points with its little shield, as MCTiers shows it under the name. */
export function titleLine(points: number): HTMLElement {
  const i = titleOf(points);
  return h('span', { class: `rtitle tt${i}` }, h('i', { class: 'tshield', 'aria-hidden': 'true' }), h('b', null, TITLES[i]!.name), h('span', null, `(${points} ${points === 1 ? 'point' : 'points'})`));
}
/** "3 days, 4 hours" until then. */
export function untilText(t: number): string {
  const m = Math.max(0, Math.floor((t - Date.now()) / 60_000)), d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60);
  return d ? `${d} ${d === 1 ? 'day' : 'days'}${hh ? `, ${hh} h` : ''}` : hh ? `${hh} h ${m % 60} min` : `${m} min`;
}
/** Equal points share a place (as on MCTiers). */
export const placeOf = (rows: RankRow[], r: RankRow): number => rows.filter((x) => x.points > r.points).length + 1;

/** Look for ranked duels in this kit from anywhere. */
export function playRanked(kit: string): void {
  settings.patch({ ranked: true, lastKit: kit as 'sword', queueKits: [...new Set([...settings.s.queueKits, kit as 'sword'])], homeMode: kit === 'team' ? 'team' : 'quick' });
  if (kit !== 'team' && lobby.connected) queue.start();
  nav.reset('home', { mode: kit === 'team' ? 'team' : 'quick' });
}

register({
  id: 'ranks', title: 'Rankings', layout: 'menu', nav: 'ranks', root: true, auth: true, icon: 'trophy',
  render(ctx) {
    void showMenuWorld();
    const me = account.user!.username;
    let tab: Tab = TABS.includes(ctx.params['tab'] as Tab) ? (ctx.params['tab'] as Tab) : lastTab, query = '', data: Ranks | null = progress.ranks, sel = '';
    const tabsEl = h('div', { class: 'tabs rktabs', role: 'tablist', 'aria-label': 'Rankings' });
    const find = h('input', { class: 'field', type: 'search', placeholder: 'Search player', 'aria-label': 'Search player', spellcheck: 'false', maxlength: '20' });
    const who = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' });
    const list = h('div', { class: 'card solid rklist hc-gold' }), side = h('div', { class: 'rkside' });
    ctx.root.append(h('div', { class: 'ranks' }, h('div', { class: 'rkhead' }, tabsEl, h('div', { class: 'grow' }), find, who), h('div', { class: 'rkbody' }, list, side)));
    find.addEventListener('input', () => { query = find.value.trim().toLowerCase(); draw(); });

    const mineOrFriend = (u: string) => u === me || !!social.friend(u);
    const shown = (r: { username: string; nick: string }) => (!onlyFriends || mineOrFriend(r.username)) && (!query || r.nick.toLowerCase().includes(query) || r.username.toLowerCase().includes(query));

    const drawTabs = () => {
      clear(tabsEl);
      for (const t of TABS) {
        const b = h('button', { class: `tab${t === tab ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(t === tab), 'data-rk': t, title: t === 'all' ? 'Everybody by points' : t === 'week' ? "This week's race" : `${ladderName(t)} tier list` },
          t === 'all' ? icon('trophy') : t === 'week' ? icon('calendar') : ladderIcon(t), h('span', null, t === 'all' ? 'Overall' : t === 'week' ? 'This week' : ladderShort(t)));
        b.addEventListener('click', () => {
          if (tab === t) return;
          tab = lastTab = t;
          sound.ui('toggle');
          drawTabs();
          draw();
        });
        tabsEl.append(b);
      }
      clear(who);
      for (const [v, label] of [[false, 'Everyone'], [true, 'Friends']] as const) {
        const b = h('button', { type: 'button', class: onlyFriends === v ? 'on' : '', role: 'radio', 'aria-checked': String(onlyFriends === v) }, label);
        b.addEventListener('click', () => { onlyFriends = v; sound.ui('toggle'); drawTabs(); draw(); });
        who.append(b);
      }
    };

    /** A row opens that player's card beside the list. */
    const pick = (el: HTMLElement, u: string): HTMLElement => {
      el.dataset['who'] = u;
      el.classList.toggle('sel', u === sel);
      el.classList.toggle('you', u === me);
      el.addEventListener('click', () => {
        sound.ui('toggle');
        sel = u;
        for (const x of list.querySelectorAll<HTMLElement>('[data-who]')) x.classList.toggle('sel', x.dataset['who'] === u);
        drawSide();
      });
      return el;
    };
    const bust = (skin: string) => lookPicture(skin || 's1', { side: 'front', crop: 'bust' }, 'rkbust');

    const empty = (text: string, kit: string): HTMLElement => h('div', { class: 'rkempty' }, icon('trophy', 'l'), h('h3', null, onlyFriends || query ? 'Nobody here' : 'Nobody has a tier yet'), h('p', { class: 'muted' }, onlyFriends ? 'None of your friends has a tier here. Challenge them to a ranked duel.' : query ? 'No player with that name is ranked here.' : text),
      onlyFriends || query ? null : btn('Play ranked', { cls: 'primary', icon: 'swords', onClick: () => playRanked(kit) }));

    // ---------------------------------------------------------------- overall: rank plates and a tier per kit
    const drawAll = (d: Ranks) => {
      const rows = d.rows.filter((r) => r.points > 0);
      list.append(h('div', { class: 'rkcols' }, h('span', null, 'Place'), h('span', null, 'Player'), h('span', { class: 'cr' }, 'Region'), h('span', { class: 'ct' }, 'Tiers')));
      const box = h('div', { class: 'rkrows', role: 'list' });
      const see = rows.filter(shown);
      if (!see.length) return void list.append(empty('Play five ranked duels in one kit and you are the first on this list.', 'sword'));
      for (const r of see) {
        const place = placeOf(rows, r);
        box.append(pick(h('button', { class: `rkrow${place < 4 ? ` p${place}` : ''}`, type: 'button', role: 'listitem', 'aria-label': `${place}. ${r.nick}, ${r.points} points` },
          h('span', { class: 'rkplate' }, h('b', null, `${place}.`), bust(r.skin)),
          h('span', { class: 'nm2' }, h('span', { class: 'nl' }, nameEl(r), r.username === me ? h('span', { class: 'pill acc' }, 'You') : null), titleLine(r.points)),
          h('span', { class: 'cr' }, regionTag(r.region)),
          h('span', { class: 'kts' }, ...RANKED_KITS.map((k) => {
            const t = tierIn(r.t, k), p = tierIn(r.p, k);
            return h('span', { class: `kt${t < 0 ? ' none' : ''}`, title: `${ladderName(k)}: ${t < 0 ? 'no tier yet' : tierName(t)}${p > t ? `, best ${tierName(p)}` : ''}` }, h('span', { class: 'ki' }, ladderIcon(k)), tierTag(t));
          }))), r.username));
      }
      list.append(box);
    };

    // ---------------------------------------------------------------- one kit: five columns
    const drawKit = (d: Ranks, l: Ladder) => {
      const rows = d.order[l].map((i) => d.rows[i]!).filter(shown);
      if (!rows.length) return void list.append(empty(l === 'team' ? 'Team Fights count when every place is a person. Five of them give you a tier.' : `Five ranked duels with ${ladderName(l)} give you a tier.`, l));
      const cols = h('div', { class: 'tcols' });
      for (let n = 1; n <= 5; n++) {
        const col = h('div', { class: `tcol t${n}` }, h('div', { class: 'tch' }, n < 4 ? icon('trophy', 's') : null, h('b', null, `Tier ${n}`)));
        const here = rows.filter((r) => tierNo(tierIn(r.t, l)) === n);
        for (const r of here) {
          const t = tierIn(r.t, l);
          col.append(pick(h('button', { class: `tp r-${r.region || 'XX'}`, type: 'button', title: `${r.nick}: ${tierName(t)}` }, headOf(r, 26, null), nameEl(r), h('span', { class: `chev${isHigh(t) ? ' two' : ''}`, 'aria-label': isHigh(t) ? 'High' : 'Low' })), r.username));
        }
        if (!here.length) col.append(h('span', { class: 'tnone' }, 'Nobody'));
        cols.append(col);
      }
      list.append(cols, h('div', { class: 'tkey' }, h('span', null, h('i', { class: 'chev two' }), 'High'), h('span', null, h('i', { class: 'chev' }), 'Low'), h('span', { class: 'grow' }), h('span', { class: 'muted' }, 'The color at the edge is the region')));
    };

    // ---------------------------------------------------------------- the week's race
    const drawWeek = (d: Ranks) => {
      const theme = themeOf(d.season), rows = d.race.filter(shown), top = d.race[0]?.points ?? 1;
      list.append(h('div', { class: 'rkweek', style: `--sc:#${theme.color}` }, icon(theme.icon, 'l'), h('div', null, h('h3', null, `Season ${d.season}: ${theme.name}`), h('span', { class: 'muted small' }, `Everybody starts at zero on Monday. Tiers stay. Over in ${untilText(seasonEnd(d.season))}.`)),
        h('div', { class: 'prizes' }, ...RACE.coins.map((c, i) => h('span', { class: `prize p${i + 1}` }, h('b', null, `${i + 1}.`), icon('coin', 's'), String(c))))));
      if (!rows.length) return void list.append(h('div', { class: 'rkempty' }, icon('calendar', 'l'), h('h3', null, onlyFriends || query ? 'Nobody here' : 'The week has just begun'), h('p', { class: 'muted' }, 'Every match and quest gives season points, against bots too. The first one on the board leads.')));
      const box = h('div', { class: 'rkrows' });
      for (const r of rows) {
        const place = d.race.filter((x) => x.points > r.points).length + 1;
        box.append(pick(h('button', { class: `rkrow wk${place < 4 ? ` p${place}` : ''}`, type: 'button' }, h('span', { class: 'rkplate' }, h('b', null, `${place}.`), bust(r.skin)),
          h('span', { class: 'nm2' }, h('span', { class: 'nl' }, nameEl(r), r.username === me ? h('span', { class: 'pill acc' }, 'You') : null), h('span', { class: 'small muted' }, r.played ? `${r.wins} of ${r.played} won against people` : 'Only bots so far')),
          h('span', { class: 'rcbar' }, h('i', { style: `width:${Math.max(3, Math.round((r.points / top) * 100))}%` })), h('b', { class: 'num wpts' }, String(r.points))), r.username));
      }
      list.append(box);
      if (d.past.length) list.append(h('div', { class: 'rkpast' }, h('b', { class: 'small' }, 'Earlier winners'), ...d.past.map((p) => h('span', { class: 'pill' }, `Season ${p.season}: ${p.top[0]!.nick}`))));
    };

    // ---------------------------------------------------------------- the player's card, and how it works
    let cardFor = '', card: PlayerCard | null = null;
    const drawSide = () => {
      clear(side);
      if (!data) return;
      const row = data.rows.find((r) => r.username === sel) ?? (sel === me ? null : data.race.find((r) => r.username === sel));
      const r = (row ?? { username: me, nick: account.user!.nick, skin: account.skin, t: '', p: '', points: 0, region: '', lv: progress.level.level }) as RankRow;
      const p = r.p ?? '', points = r.points && 'lv' in r ? r.points : 0, mine = r.username === me, place = points ? placeOf(data.rows, r) : 0;
      const pic = h('div', { class: 'ring' }, bust(r.skin));
      const c = h('div', { class: 'card solid rkcard' }, pic, h('div', { class: 'rcn' }, nameEl(r, 'nick')), h('div', { class: `rcpill tt${titleOf(points)}` }, h('i', { class: 'tshield' }), TITLES[titleOf(points)]!.name),
        h('div', { class: 'small muted' }, [REGIONS[r.region] ?? '', r.lv ? `level ${r.lv}` : ''].filter(Boolean).join(', ')),
        h('div', { class: `ovr${place && place < 4 ? ` p${place}` : ''}` }, h('b', { class: 'opl' }, place ? `${place}.` : '--'), h('b', null, 'Overall'), h('span', null, place ? `${points} ${points === 1 ? 'point' : 'points'}` : 'No tier yet')),
        h('div', { class: 'kts wide' }, ...LADDERS.map((k) => { const t = tierIn(r.t, k), b = tierIn(p, k); return h('span', { class: `kt${t < 0 ? ' none' : ''}`, title: `${ladderName(k)}: ${t < 0 ? 'no tier yet' : tierName(t)}${b > t ? `, best ${tierName(b)}` : ''}` }, h('span', { class: 'ki' }, ladderIcon(k)), tierTag(t)); })));
      if (mine) append(c, [next(data, r, points)]);
      else {
        if (card?.username === r.username) c.append(rivalBar(card, card.nick));
        else if (cardFor !== r.username) {
          cardFor = r.username;
          void social.card(r.username).then((x) => { if (!ctx.gone && sel === x.username) { card = x; drawSide(); } }, () => undefined);
        }
        const d = doing(r.username);
        c.append(h('div', { class: 'row', style: 'gap:8px;justify-content:center' }, btn('Challenge', { cls: 'primary sm', icon: 'swords', title: d.on && !d.busy ? 'With the kit, arena and rules of your last challenge' : 'Not free right now', onClick: () => (d.on && !d.busy ? challenge(r) : openPerson(r)) }), btn('Full card', { cls: 'sm', icon: 'head', onClick: () => openPerson(r) })));
      }
      side.append(c, how());
    };
    /** What I can do next: matches left, or who is right above me. */
    const next = (d: Ranks, r: RankRow, points: number): HTMLElement => {
      const T = progress.mine?.tiers ?? {}, open = RANKED_KITS.map((k) => ({ k, left: RANKS.placements - Math.min(RANKS.placements, T[k]?.n ?? 0), x: T[k] })).filter((x) => (x.x?.tier ?? -1) < 0).sort((a, b) => a.left - b.left)[0];
      const above = [...d.rows].reverse().find((x) => x.points > points), lines: (string | null)[] = [
        above && points ? `${above.points - points} more ${above.points - points === 1 ? 'point' : 'points'} and you pass ${above.nick}.` : points ? 'Nobody is above you.' : null,
        open ? `${open.left} placement ${open.left === 1 ? 'match' : 'matches'} left in ${ladderName(open.k)}.` : null];
      return h('div', { class: 'rnext' }, ...lines.filter((x): x is string => !!x).map((x) => h('span', null, icon('play', 's'), x)), btn('Play ranked', { cls: 'primary sm', icon: 'swords', onClick: () => playRanked(open?.k ?? settings.s.lastKit) }));
    };
    const how = () => h('div', { class: 'card solid rkhow hc-blue' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('star')), h('h3', null, 'How points work')),
      h('div', { class: 'ptsgrid' }, ...[1, 0].flatMap((hi) => [1, 2, 3, 4, 5].map((n) => { const t = (5 - n) * 2 + hi; return h('span', null, tierTag(t), h('b', { class: 'num' }, String(TIER_POINTS[t]))); }))),
      h('p', { class: 'tiny muted' }, 'Your best tier ever in each of the six kits counts. Add them up for your title:'),
      h('div', { class: 'tlad' }, ...TITLES.map((t, i) => h('span', { class: `tt${i}` }, h('i', { class: 'tshield' }), t.name, h('b', { class: 'num' }, i ? `${t.at}+` : `0`)))));

    const draw = () => {
      clear(list);
      if (!data) return;
      const n = data.rows.filter((r) => r.points > 0).length;
      list.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, tab === 'all' ? icon('trophy') : tab === 'week' ? icon('calendar') : ladderIcon(tab)), h('h3', null, tab === 'all' ? 'Overall' : tab === 'week' ? "This week's race" : `${ladderName(tab)} tier list`),
        h('span', { class: 'meta' }, tab === 'week' ? `${data.race.length} ${data.race.length === 1 ? 'player' : 'players'} in it` : tab === 'all' ? `${n} ranked ${n === 1 ? 'player' : 'players'}, season ${data.season}` : tab === 'team' ? 'Not part of the points' : `${data.order[tab].length} ranked`)));
      if (tab === 'all') drawAll(data);
      else if (tab === 'week') drawWeek(data);
      else drawKit(data, tab);
      if (!sel) sel = me;
      drawSide();
      for (const x of list.querySelectorAll<HTMLElement>('[data-who]')) x.classList.toggle('sel', x.dataset['who'] === sel);
    };
    const load = () => {
      if (!data) {
        clear(list);
        list.append(h('div', { class: 'rkempty' }, spinner(), 'Loading the rankings'));
      }
      progress.loadRanks().then((r) => {
        if (ctx.gone) return;
        data = r;
        draw();
      }, (e: Error) => {
        if (ctx.gone || data) return;
        clear(list);
        list.append(errorBox(e.message, load));
      });
    };
    drawTabs();
    draw();
    load();
    void progress.load();
    ctx.cleanup(progress.on(() => { if (!ctx.gone && data && sel === me) drawSide(); }));
  },
});

addSearch(() => account.user ? [
  { label: 'Rankings', hint: 'Everybody by points, and a tier list per kit', icon: 'trophy', keywords: 'ranks leaderboard tiers mctiers top players ht1 lt5 points', run: () => nav.go('ranks', { tab: 'all' }) },
  { label: "This week's race", hint: 'Season points since Monday', icon: 'calendar', keywords: 'season week race leaderboard points', run: () => nav.go('ranks', { tab: 'week' }) },
] : []);
