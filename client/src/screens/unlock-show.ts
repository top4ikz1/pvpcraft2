/**
 * What a duel, a lesson or the tutorial earned you (sections 22, 24 and 25: rewards collect into one summary, card
 * reveals, never block input). The cards turn over one after another; a click on the panel shows them all at once,
 * and every button on the screen works the whole time. Beside them: the goals you just came closer to.
 * What the match itself gave (coins, level, tier, quests) is in gains.ts.
 */
import { h, btn, clear, icon } from '../core/dom.ts';
import { nav, popup } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { menusMove } from '../core/count.ts';
import { BADGES_MAX } from '../core/custom.ts';
import { lobby } from '../net/lobby.ts';
import { CAT_ONE, NEWEST, cosItem, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import type { Progress } from '../../../shared/src/cosmetics/goals.ts';
import { goalRows, newlyEarned, type GoalRow } from '../../../shared/src/cosmetics/unlocks.ts';
import { Wardrobe, goalArt, short } from './wardrobe.ts';

/** Items earned that you have not been shown yet. */
export const freshItems = (): CosItem[] => (account.user ? newlyEarned(account.progress, settings.s.unlockSeen) : []);

/** Shown: do not show these again, on this computer or another. */
function told(): void {
  settings.set('unlockSeen', { v: NEWEST, p: { ...account.progress } });
}

const closet = () => new Wardrobe({
  save: (next) => {
    settings.patch(next);
    void settings.flush().then(() => lobby.refresh());
    return true;
  },
  view: () => null, redraw: () => {}, pass: () => true, kit: () => settings.s.lastKit,
});

/** Put an item on at once. A full list of emotes or badges gives up its last one. */
function putOn(w: Wardrobe, c: CosItem): void {
  if (w.isOn(c)) return;
  if (c.cat === 'emote') settings.set('emotes', [...settings.s.emotes.slice(0, 3), c.id]);
  else if (c.cat === 'badge') settings.set('badges', [...settings.s.badges.filter((x) => account.has('badge', x)).slice(0, BADGES_MAX - 1), c.id]);
  else return w.pick(c);
  sound.ui('toggle');
  void settings.flush();
}

const SHOWN = 6;

/** The cards of new items. `wide`: how many fit beside each other before "and more". */
export function itemCards(items: CosItem[], max = SHOWN, leave: () => void = () => {}): HTMLElement {
  const w = closet();
  const moves = menusMove();
  const list = h('div', { class: `unl${moves ? ' turning' : ''}`, role: 'list' });
  const shown = items.length > max ? items.slice(0, max - 1) : items;
  shown.forEach((c, i) => {
    const wear = btn('Wear', { cls: 'sm', title: `Put on ${c.name}` });
    const drawWear = () => {
      const on = w.isOn(c);
      wear.querySelector('span')!.textContent = on ? 'On' : 'Wear';
      wear.disabled = on;
    };
    wear.addEventListener('click', () => {
      putOn(w, c);
      drawWear();
    });
    drawWear();
    list.append(h('div', { class: 'unlc', role: 'listitem', style: `--i:${i}`, 'data-item': `${c.cat}:${c.id}` },
      h('div', { class: 'pic' }, w.picture(c) ?? icon('crown')), h('b', null, c.name), h('span', { class: 'tiny muted' }, CAT_ONE[c.cat]), wear));
  });
  if (items.length > shown.length) {
    const more = h('button', { class: 'unlc more', type: 'button', style: `--i:${shown.length}` }, h('b', { class: 'big' }, `+${items.length - shown.length}`), h('span', { class: 'tiny muted' }, 'more'));
    more.addEventListener('click', () => {
      sound.ui('click');
      leave();
      nav.go('customize', { tab: 'unlocks' });
    });
    list.append(more);
  }
  if (moves) {
    const stop = () => list.classList.remove('turning');
    list.addEventListener('click', stop);
    setTimeout(stop, 260 + (shown.length + 1) * 130);
  }
  return list;
}

/** Goals this duel moved, the closest to done first: the bar runs from where it was to where it is. */
function movedGoals(before: Progress): GoalRow[] {
  return goalRows(account.progress).filter((r) => r.f < 1 && r.have > (before[r.stat] ?? 0)).sort((a, b) => b.f - a.f).filter((r, i, all) => all.findIndex((x) => x.stat === r.stat) === i);
}

function goalLine(r: GoalRow, before: Progress): HTMLElement {
  const was = Math.min(r.n, before[r.stat] ?? 0) / r.n;
  const bar = h('i', { style: `width:${(was * 100).toFixed(1)}%` });
  requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = `${(r.f * 100).toFixed(1)}%`)));
  return h('div', { class: 'unlg' }, h('span', { class: 'gi' }, goalArt(r.stat, r.n)),
    h('div', { class: 'gt' }, h('span', null, r.how), h('span', { class: 'gp run', role: 'img', 'aria-label': `${r.have} of ${r.n}` }, bar, h('b', { class: 'num' }, `${short(r.have)} / ${short(r.n)}`))),
    h('span', { class: 'tiny muted earns' }, r.items.length === 1 ? r.items[0]!.name : `${r.items[0]!.name} and ${r.items.length - 1} more`));
}

/**
 * The bottom of the result screen: new items and moved goals. It sits under the buttons, so nothing moves when it
 * arrives. `before` is your record when the duel started.
 */
export function rewardsPanel(before: Progress | undefined, max = SHOWN): { el: HTMLElement; update(more?: string[]): void } {
  const el = h('div', { class: 'rewards' });
  let key = '';
  const got = new Map<string, CosItem>();
  /** `more`: items that came with a step of the season ("cat:id"). */
  const update = (more: string[] = []) => {
    const fresh = freshItems();
    for (const c of fresh) got.set(`${c.cat}:${c.id}`, c);
    for (const k of more) { const [cat, id] = k.split(':'), c = cosItem(cat as CosItem['cat'], id ?? ''); if (c) got.set(k, c); }
    const items = [...got.values()], goals = before ? movedGoals(before).slice(0, items.length ? 2 : 3) : [];
    const k = JSON.stringify([items.map((c) => c.cat + c.id), goals.map((g) => [g.how, g.have])]);
    if (k === key) return;
    key = k;
    clear(el);
    if (items.length) {
      el.append(h('div', { class: 'card hc-gold unlbox' },
        h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('chest')), h('h3', null, items.length === 1 ? 'New item' : `${items.length} new items`),
          h('span', { class: 'meta' }, btn('See all', { cls: 'ghost sm', onClick: () => nav.go('customize', { tab: 'unlocks' }) }))),
        itemCards(items, max)));
    }
    if (goals.length) {
      el.append(h('div', { class: 'card hc-purple goalbox' },
        h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('trophy')), h('h3', null, 'Your goals')), h('div', { class: 'unlgs' }, ...goals.map((r) => goalLine(r, before!)))));
    }
    if (fresh.length) {
      sound.play('round-win', 'ui', { vol: 0.5 });
      told();
    }
  };
  update();
  return { el, update };
}

/** Anything earned that no result screen showed (another computer, a closed tab): one popup on Home, once. */
export function showWaiting(): void {
  if (popup.open) return;
  const items = freshItems();
  if (!items.length) return;
  told();
  popup.show({
    title: items.length === 1 ? 'You earned a new item' : `You earned ${items.length} new items`, icon: 'chest', wide: true,
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted small' }, 'Earned by playing. Wear them now, or find them later in Customize.'), itemCards(items, 10, () => popup.close())),
    actions: [{ label: 'See all goals', cls: 'ghost', run: () => nav.go('customize', { tab: 'unlocks' }) }, { label: 'Close', cls: 'primary' }],
  });
  sound.play('round-win', 'ui', { vol: 0.5 });
}

/** One line for the end card of a lesson or the tutorial. */
export function lessonReward(): HTMLElement | null {
  const items = freshItems();
  if (!items.length) return null;
  told();
  sound.play('round-win', 'ui', { vol: 0.5 });
  return h('div', { class: 'col', style: 'gap:6px' }, h('b', { class: 'small good' }, items.length === 1 ? 'New item' : `${items.length} new items`), itemCards(items, 3));
}
