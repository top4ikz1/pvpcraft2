/** How tiers look everywhere: the crest (two chevrons High, one Low), the little label, and the bar to the next one. */
import { h, icon } from '../core/dom.ts';
import { TIER_NAMES, TOP_TIER, type Ladder } from '../../../shared/src/progress/ranks.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { KIT_ART } from './kit-art.ts';
import type { TierNow } from '../net/progress.ts';

/** 1 (gold) to 5 (slate). */
export const tierNo = (t: number): number => 5 - Math.floor(t / 2);
export const isHigh = (t: number): boolean => t % 2 === 1;
export const tierName = (t: number): string => TIER_NAMES[t] ?? '--';
export const crestSrc = (t: number): string => `/assets/ui/crest-${t < 0 ? 'none' : `${tierNo(t)}${isHigh(t) ? 'h' : 'l'}`}.png`;
export const TIER_COLOR = ['#8592a8', '#8592a8', '#4fc1b0', '#4fc1b0', '#d98b4e', '#d98b4e', '#c8d2e0', '#c8d2e0', '#f5c542', '#f5c542'];

export function crest(t: number, px = 48): HTMLImageElement {
  return h('img', { class: 'crestpic', src: crestSrc(t), alt: t < 0 ? 'No tier yet' : tierName(t), style: `width:${px}px`, draggable: 'false' });
}
/** "HT3" in its color: filled for High, a frame for Low. */
export function tierTag(t: number, title = ''): HTMLElement {
  return t < 0 ? h('span', { class: 'tier none', title: title || 'No tier yet' }, '--') : h('span', { class: `tier t${tierNo(t)}${isHigh(t) ? ' ht' : ''}`, title: title || null }, tierName(t));
}
export const ladderName = (l: Ladder): string => (l === 'team' ? 'Team Fight' : KITS[l].name);
export const ladderShort = (l: Ladder): string => (l === 'team' ? 'Team' : KITS[l].short);
export function ladderIcon(l: Ladder, cls = ''): HTMLElement {
  return l === 'team' ? icon('people', cls) : h('img', { class: `ico px ${cls}`.trim(), src: `/assets/items/${KIT_ART[l]}.png`, alt: '', draggable: 'false' });
}

/** "RANKED" on everything that moves tiers. */
export const rankedTag = (): HTMLElement => h('span', { class: 'rktag', title: 'This one moves your tier' }, icon('crown', 's'), 'RANKED');

/** How far it is: "2 of 5 placement matches", "72% to HT3", or the top. */
export function howFar(x: TierNow | undefined): string {
  if (!x || x.tier < 0) {
    const left = 5 - (x?.n ?? 0);
    return x?.n ? `${left} placement ${left === 1 ? 'match' : 'matches'} left` : '5 placement matches';
  }
  if (x.tier >= TOP_TIER) return 'The highest tier there is';
  return `${Math.floor(x.f * 100)}% of the way to ${tierName(x.tier + 1)}`;
}
/** Five boxes while in placement, else the bar through the tier in its color. */
export function tierBar(x: TierNow | undefined): HTMLElement {
  if (!x || x.tier < 0) return h('span', { class: 'segs place', role: 'img', 'aria-label': howFar(x) }, ...Array.from({ length: 5 }, (_, i) => h('i', { class: i < (x?.n ?? 0) ? 'on' : '' })));
  return h('span', { class: 'tbar', role: 'img', 'aria-label': howFar(x), style: `--tc:${TIER_COLOR[x.tier]}` }, h('i', { style: `width:${Math.round(x.f * 100)}%` }));
}
