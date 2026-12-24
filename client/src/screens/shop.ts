/**
 * The coin shop, a tab of Customize (spec sections 22, 36, 37): five things in the window that change every day, then every
 * shelf. A click puts the thing on your character; buying is one more click and one question. Prices never change, and coins
 * come only from playing.
 */
import { btn, disable, h, icon } from '../core/dom.ts';
import { nav, popup, toast } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { progress } from '../net/progress.ts';
import { mapInfo } from '../game/map-info.ts';
import { coinsEl, comma } from './purse.ts';
import { putOn } from './unlock-show.ts';
import { untilText } from './ranks.ts';
import type { Wardrobe } from './wardrobe.ts';
import { CAT_NAMES, CAT_ONE, itemsOf, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { forSale, picksOf, priceNow } from '../../../shared/src/progress/shop.ts';
import { rarityOf } from '../../../shared/src/progress/coins.ts';
import { dayEnd, seasonAt, themeOf } from '../../../shared/src/progress/season.ts';

const SHELVES: { id: string; name: string; icon: string; cats: Cat[] }[] = [
  { id: 'skins', name: 'Skins', icon: 'head', cats: ['skin'] },
  { id: 'wear', name: 'Capes and hats', icon: 'tunic', cats: ['cape', 'hat', 'acc'] },
  { id: 'arms', name: 'Weapons', icon: 'swords', cats: ['weapon', 'shield'] },
  { id: 'fx', name: 'Effects', icon: 'fire', cats: ['trail', 'hitfx', 'kill'] },
  { id: 'moves', name: 'Moves', icon: 'run', cats: ['pose', 'emote'] },
  { id: 'card', name: 'Name and titles', icon: 'crown', cats: ['title', 'namecolor', 'badge'] },
];
type Show = 'all' | 'can' | 'mine';
type Sort = 'low' | 'high' | 'new';
let shelf = 'all', show: Show = 'all', sort: Sort = 'low';

/** What an item costs, on the color of how rare it is. */
export const priceTag = (n: number, cls = ''): HTMLElement => h('span', { class: `price ${cls}`.trim(), style: `--ra:#${rarityOf(n).color}` }, icon('coin', 's'), comma(n));

/** Buy it: what it is, what is left afterwards, and yes. It is worn at once. */
export function buyBox(w: Wardrobe, c: CosItem, after: () => void): void {
  const price = priceNow(c, Date.now()), have = progress.mine?.coins ?? 0;
  if (price === null) return;
  const r = rarityOf(price);
  let busy = false;
  popup.show({
    title: `Buy ${c.name}?`, icon: 'coin',
    body: h('div', { class: 'buybox', style: `--ra:#${r.color}` }, h('span', { class: 'buypic' }, w.picture(c) ?? icon(c.cat === 'title' ? 'crown' : 'star')),
      h('div', null, h('b', { class: 'rarity' }, `${r.name} ${CAT_ONE[c.cat].toLowerCase()}`), h('div', { class: 'buyrow' }, h('span', null, 'Price'), coinsEl(price)), h('div', { class: 'buyrow' }, h('span', null, 'You have'), coinsEl(have)), h('div', { class: 'buyrow sum' }, h('span', null, 'Left afterwards'), coinsEl(Math.max(0, have - price))))),
    actions: [{ label: 'Cancel', cls: 'ghost' }, {
      label: 'Buy and wear', cls: 'primary', key: 'Enter', run: () => {
        if (busy) return;
        busy = true;
        progress.buy(`${c.cat}:${c.id}`).then(() => {
          sound.play('round-win', 'ui', { vol: 0.6 });
          w.trying = null;
          putOn(w, c);
          toast(`${c.name} is yours, and you have it on.`, 'good');
          after();
        }, (e: Error) => toast(e.message, 'bad'));
      },
    }],
  });
}

/** The line under the character while something from the shop is tried on. */
export function buyLine(w: Wardrobe, c: CosItem, stop: () => void, after: () => void): HTMLElement[] {
  const price = priceNow(c, Date.now())!, have = progress.mine?.coins ?? 0, r = rarityOf(price), short = price - have;
  const buy = btn('Buy', { cls: 'sm gold', icon: 'coin', onClick: () => buyBox(w, c, after) });
  buy.querySelector('span')!.textContent = `Buy for ${comma(price)}`;
  if (!progress.mine) disable(buy, "Can't reach the game server right now.");
  else if (short > 0) disable(buy, `You need ${comma(short)} more coins.`);
  return [h('div', { class: 'tryshop', style: `--ra:#${r.color}` }, h('div', { class: 'tsl' }, h('b', null, c.name), h('span', { class: 'rarity' }, `${r.name} ${CAT_ONE[c.cat].toLowerCase()}`)),
    short > 0 ? h('div', { class: 'tsn' }, h('span', { class: 'gp' }, h('i', { style: `width:${Math.min(100, (have / price) * 100).toFixed(1)}%` })), h('span', { class: 'tiny muted' }, `${comma(short)} coins to go`)) : null,
    h('div', { class: 'row', style: 'gap:8px' }, buy, btn('Stop', { cls: 'ghost sm', onClick: stop })))];
}

/** The right side of the Shop tab. */
export function shopPanel(w: Wardrobe, redraw: () => void): HTMLElement[] {
  const now = Date.now(), all = forSale(now), have = progress.mine?.coins ?? 0, th = themeOf(seasonAt(now));
  const pass = (c: CosItem) => (show === 'mine' ? account.owns(c) : show === 'can' ? !account.owns(c) && priceNow(c, now)! <= have : true);
  const order = (a: CosItem, b: CosItem) => Number(account.owns(a)) - Number(account.owns(b)) || (sort === 'new' ? (b.since ?? 0) - (a.since ?? 0) || priceNow(a, now)! - priceNow(b, now)! : (priceNow(a, now)! - priceNow(b, now)!) * (sort === 'low' ? 1 : -1));

  // The window: five of them, large.
  const picks = h('div', { class: 'shopwin' }, ...picksOf(now).map((c) => {
    const price = priceNow(c, now)!, r = rarityOf(price), mine = account.owns(c);
    const b = h('button', { class: `pickc${w.trying?.item === c ? ' trying' : ''}${mine ? ' mine' : ''}`, type: 'button', style: `--ra:#${r.color}`, 'data-pick': `${c.cat}:${c.id}`, title: mine ? 'You have it' : 'Try it on' }, h('span', { class: 'pickp' }, w.picture(c) ?? icon('star')), h('b', null, c.name), h('span', { class: 'rarity' }, `${r.name} ${CAT_ONE[c.cat].toLowerCase()}`), mine ? h('span', { class: 'gotit' }, icon('check', 's'), 'Yours') : priceTag(price));
    b.addEventListener('click', () => w.pick(c));
    return b;
  }));
  const season = h('button', { class: 'shopsea', type: 'button', style: `--sc:#${th.color};--pic:url(${mapInfo(th.map).img})` }, h('b', null, `${th.name} rewards`), h('span', null, 'Not for sale while the season runs: play for them'), icon('play', 's'));
  season.addEventListener('click', () => { sound.ui('click'); nav.go('events', { tab: 'season' }); });

  const chips = h('div', { class: 'mapchips cust-groups', role: 'tablist', 'aria-label': 'Shelf' });
  for (const s of [{ id: 'all', name: 'Everything', icon: 'chest', cats: [] as Cat[] }, ...SHELVES]) {
    const b = h('button', { class: `chipbtn${shelf === s.id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(shelf === s.id), 'data-shelf': s.id }, icon(s.icon, 's'), s.name);
    b.addEventListener('click', () => { if (shelf === s.id) return; shelf = s.id; sound.ui('toggle'); redraw(); });
    chips.append(b);
  }
  const pick = h('select', { class: 'field kitpick', 'aria-label': 'Order' }, h('option', { value: 'low' }, 'Cheapest first'), h('option', { value: 'high' }, 'Most expensive first'), h('option', { value: 'new' }, 'Newest first'));
  pick.value = sort;
  pick.addEventListener('change', () => { sort = pick.value as Sort; sound.ui('toggle'); redraw(); });
  const tools = h('div', { class: 'cust-tools shoptools' }, w.seg([['all', 'All'], ['can', 'Can buy now'], ['mine', 'Yours']], show, (v) => { show = v as Show; redraw(); }, 'Show'), h('div', { class: 'grow' }), pick);

  const list = h('div', { class: 'cust-list' });
  let n = 0;
  for (const cat of SHELVES.filter((s) => shelf === 'all' || s.id === shelf).flatMap((s) => s.cats)) {
    const items = itemsOf(cat).filter((c) => all.includes(c) && pass(c)).sort(order);
    if (!items.length) continue;
    n += items.length;
    list.append(h('h3', { class: 'cust-sub' }, CAT_NAMES[cat], h('span', { class: 'num' }, String(items.length))), w.grid(cat, items));
  }
  if (!n) list.append(h('p', { class: 'muted' }, show === 'mine' ? 'Nothing from here is yours yet.' : show === 'can' ? 'Nothing here for the coins you have. A few duels and a quest bring enough for a common one.' : 'Nothing here.'));

  return [
    h('div', { class: 'shoptop' }, h('b', { class: 'shoph' }, "Today's window"), h('span', { class: 'small muted' }, `New picks in ${untilText(dayEnd(now))}`), h('span', { class: 'grow' }), coinsEl(have, 'big'), btn('How to earn', { cls: 'sm', icon: 'list', onClick: () => nav.go('events', { tab: 'quests' }) })),
    picks, season, chips, tools, list,
  ];
}
