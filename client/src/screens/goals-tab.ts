/** Achievements in the profile (spec section 36): every goal with how far it is and what it gives, by kind. */
import { clear, h, icon } from '../core/dom.ts';
import { nav } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { Wardrobe, goalArt, short } from './wardrobe.ts';
import { CAT_ONE } from '../../../shared/src/cosmetics/catalog.ts';
import { goalRows, type GoalRow } from '../../../shared/src/cosmetics/unlocks.ts';
import type { StatKey } from '../../../shared/src/cosmetics/goals.ts';
import { EARN } from '../../../shared/src/progress/coins.ts';

const KINDS: { name: string; icon: string; hc: string; of: (s: StatKey) => boolean }[] = [
  { name: 'Ranked', icon: 'crown', hc: 'gold', of: (s) => s === 'tier' || s === 'rankwins' },
  { name: 'Against people', icon: 'swords', hc: 'blue', of: (s) => ['wins', 'played', 'streak', 'combop'].includes(s) },
  { name: 'Fighting', icon: 'target', hc: 'red', of: (s) => ['hits', 'crits', 'damage', 'combo', 'sprint', 'blocked', 'broken', 'smashes', 'arrows', 'blasts', 'sweeps', 'flawless'].includes(s) },
  { name: 'Quests and events', icon: 'calendar', hc: 'green', of: (s) => ['dailies', 'weeklies', 'events', 'level'].includes(s) },
  { name: 'Bots and training', icon: 'bot', hc: 'orange', of: (s) => ['botwins', 'bots', 'expert', 'rung', 'bosses', 'lessons', 'tutorial'].includes(s) },
  { name: 'Bigger matches', icon: 'people', hc: 'teal', of: (s) => ['teamwins', 'lastwins', 'flagwins', 'bedwins'].includes(s) },
  { name: 'Everywhere', icon: 'picture', hc: 'purple', of: (s) => ['duels', 'maps'].includes(s) },
  { name: 'Kits', icon: 'chest', hc: 'pink', of: (s) => s.startsWith('kit:') },
];
/** What the n-th step of one kind of goal pays (progress/engine.ts collect). */
export const goalCoins = (r: GoalRow, rows: GoalRow[]): number => {
  const step = rows.filter((x) => x.stat === r.stat && x.n < r.n).length;
  return EARN.goal1[Math.min(EARN.goal1.length - 1, step)]!;
};
let show: 'open' | 'all' | 'done' = 'all';

export function goalsTab(): HTMLElement {
  const root = h('div', { class: 'pgoals' });
  const w = new Wardrobe({ save: () => false, view: () => null, redraw: () => undefined, pass: () => true, kit: () => settings.s.lastKit });
  const draw = () => {
    clear(root);
    const rows = goalRows(account.progress), done = rows.filter((r) => r.f >= 1).length;
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' }, ...([['all', 'All'], ['open', 'To do'], ['done', 'Done']] as const).map(([v, label]) => {
      const b = h('button', { type: 'button', class: show === v ? 'on' : '', role: 'radio', 'aria-checked': String(show === v) }, label);
      b.addEventListener('click', () => { show = v; sound.ui('toggle'); draw(); });
      return b;
    }));
    root.append(h('div', { class: 'card agsum' }, icon('trophy', 'l'), h('div', { class: 'grow' }, h('b', { class: 'num' }, `${done} of ${rows.length}`), h('span', { class: 'gp big' }, h('i', { style: `width:${((done / rows.length) * 100).toFixed(1)}%` }))), seg));
    for (const k of KINDS) {
      const mine = rows.filter((r) => k.of(r.stat)), list = mine.filter((r) => show === 'all' || (show === 'done') === r.f >= 1);
      if (!list.length) continue;
      root.append(h('section', { class: `card hc-${k.hc}` }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon(k.icon)), h('h3', null, k.name), h('span', { class: 'meta num' }, `${mine.filter((r) => r.f >= 1).length} / ${mine.length}`)),
        h('div', { class: 'aggrid' }, ...list.map((r) => h('div', { class: `ag${r.f >= 1 ? ' done' : ''}`, 'data-goal': `${r.stat}:${r.n}` }, h('span', { class: 'gi' }, r.f >= 1 ? icon('check') : goalArt(r.stat, r.n)),
          h('div', { class: 'gt' }, h('b', null, r.how), h('span', { class: 'gp', role: 'img', 'aria-label': `${r.have} of ${r.n}` }, h('i', { style: `width:${(r.f * 100).toFixed(1)}%` }), h('em', { class: 'num' }, r.f >= 1 ? 'Done' : `${short(r.have)} / ${short(r.n)}`)),
            h('div', { class: 'agr' }, h('span', { class: 'coins' }, icon('coin', 's'), String(goalCoins(r, rows))), ...r.items.slice(0, 4).map((c) => { const b = h('button', { class: 'agi', type: 'button', title: `${c.name}, ${CAT_ONE[c.cat].toLowerCase()}` }, w.picture(c) ?? icon(c.cat === 'title' ? 'crown' : 'star'), h('span', null, c.name)); b.addEventListener('click', () => { sound.ui('click'); nav.go('customize', { tab: 'find', item: `${c.cat}:${c.id}` }); }); return b; }))))))));
    }
  };
  draw();
  return root;
}
