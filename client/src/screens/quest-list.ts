/** A quest as a row, wherever quests show (Home, Events, the result): what to do, how far it is, and what it pays. */
import { h, icon } from '../core/dom.ts';
import { nav } from '../core/ui.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { isKit, type KitId } from '../../../shared/src/config/game.ts';
import { KEEP, questDef, questText, type Quest } from '../../../shared/src/progress/quests.ts';
import { EARN } from '../../../shared/src/progress/coins.ts';
import { dayAt, seasonAt } from '../../../shared/src/progress/season.ts';

/** A picture by its short name: "swords" from the icons, "i:axe" an item, "k:trident" a kit. */
export function picOf(name: string, cls = ''): HTMLElement {
  if (name.startsWith('i:')) return h('img', { class: `ico px ${cls}`.trim(), src: `/assets/items/${name.slice(2)}.png`, alt: '', draggable: 'false' });
  if (name.startsWith('k:')) return h('img', { class: `ico px ${cls}`.trim(), src: `/assets/items/${KIT_ART[name.slice(2) as KitId]}.png`, alt: '', draggable: 'false' });
  return icon(name, cls);
}

/** Go where this quest is played. */
export function goQuest(id: string): void {
  const go = questDef(id)?.go ?? 'quick', [to, kit] = go.split(':');
  sound.ui('click');
  if (to === 'events') return void nav.go('events', { tab: 'challenges' });
  if (to === 'friends') return void nav.go('friends');
  if (isKit(kit)) settings.patch({ lastKit: kit, botMap: settings.s.botMap });
  nav.reset('home', { mode: to });
}

/** How long it still waits: "today", "2 days", "this week". */
export function questLeft(q: Quest, now = Date.now()): string {
  const left = q.week ? KEEP.weeks - (seasonAt(now) - q.on) : KEEP.days - (dayAt(now) - q.on);
  return q.week ? (left <= 1 ? 'this week' : `${left} weeks`) : left <= 1 ? 'today' : `${left} days`;
}

export function questRow(q: Quest, o: { small?: boolean; was?: number; extra?: Node | null } = {}): HTMLElement {
  const d = questDef(q.id), e = q.week ? EARN.weekly : EARN.daily, f = Math.min(1, q.have / q.n), was = Math.min(1, (o.was ?? q.have) / q.n);
  const bar = h('i', { style: `width:${(was * 100).toFixed(1)}%` });
  if (o.was !== undefined) requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = `${(f * 100).toFixed(1)}%`)));
  const row = h('div', { class: `quest${q.done ? ' done' : ''}${q.week ? ' week' : ''}${o.small ? ' small' : ''}`, 'data-quest': q.id },
    h('span', { class: 'qi' }, q.done ? icon('check') : picOf(d?.icon ?? 'star')),
    h('div', { class: 'qt' }, h('b', null, questText(q)), h('span', { class: 'qb', role: 'img', 'aria-label': `${q.have} of ${q.n}` }, bar, h('em', { class: 'num' }, `${Math.floor(q.have)} / ${q.n}`))),
    h('span', { class: 'qp' }, h('span', { class: 'coins' }, icon('coin', 's'), String(e.coins)), o.small ? null : h('span', { class: 'qleft' }, q.done ? 'Done' : questLeft(q))), o.extra ?? null);
  if (!q.done && !o.extra) {
    row.setAttribute('role', 'button');
    row.setAttribute('tabindex', '0');
    row.title = 'Go and play it';
    row.addEventListener('click', () => goQuest(q.id));
    row.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); goQuest(q.id); } });
  }
  return row;
}

/** The ones to show first: today's before the older ones, the closest to done first, finished ones last. */
export const inOrder = (list: readonly Quest[]): Quest[] => [...list].sort((a, b) => Number(!!a.done) - Number(!!b.done) || Number(a.week) - Number(b.week) || b.have / b.n - a.have / a.n || b.on - a.on);
