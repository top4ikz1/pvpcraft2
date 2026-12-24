/** Level and coins under the player's name in the top bar, and what the owner or a week's race just gave (section 31). */
import { h, icon } from '../core/dom.ts';
import { nav, refreshMe, setMeLine } from '../core/ui.ts';
import { notify } from '../core/notify.ts';
import { lobby } from '../net/lobby.ts';
import { progress } from '../net/progress.ts';

/** 1234 as "1,234". */
export const comma = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
/** 1 as "1st", 22 as "22nd", 113 as "113th". */
export const nth = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** Coins with their picture. */
export const coinsEl = (n: number, cls = ''): HTMLElement => h('span', { class: `coins ${cls}`.trim() }, icon('coin', 's'), comma(n));
/** The level on a small green star, as Minecraft shows experience. */
export const levelEl = (n: number, cls = ''): HTMLElement => h('span', { class: `lvtag ${cls}`.trim(), title: `Level ${n}` }, String(n));

setMeLine(() => (progress.mine ? [levelEl(progress.level.level), coinsEl(progress.mine.coins)] : []));
progress.on(refreshMe);

lobby.hook((m) => {
  if (m['t'] !== 'coins' || !Number(m['n'])) return;
  const n = Number(m['n']);
  notify({ id: 'coins', kind: 'item', icon: 'coin', hc: 'gold', title: n > 0 ? `${comma(n)} coins from the owner` : `The owner took ${comma(-n)} coins`, text: `You have ${comma(Number(m['coins']) || 0)} now.`, ...(n > 0 ? { open: () => nav.id !== 'game' && nav.go('customize', { tab: 'shop' }) } : {}) });
});
