/**
 * What the owner tells everybody (spec section 28, "announcements, events"): one slim line on Home while there is an
 * announcement or an event, and the whole list at the top of the Updates screen. Several take turns on the line.
 */
import { h, clear, icon } from '../core/dom.ts';
import { nav } from '../core/ui.ts';
import { sound } from '../core/sound.ts';
import { settings } from '../core/settings.ts';
import { social } from '../net/social.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import type { GameEvent } from '../../../shared/src/social/social.ts';

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "Now, until 6:00 PM", "Today at 5:00 PM", "Saturday at 5:00 PM", "Jan 12 at 5:00 PM". */
export function eventWhen(e: Pick<GameEvent, 'starts' | 'ends'>): string {
  const now = Date.now();
  if (e.starts <= now) return `Now, until ${clock(e.ends)}`;
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0), days = Math.round((day(e.starts) - day(now)) / 86_400_000), d = new Date(e.starts);
  const name = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${name} at ${clock(e.starts)}`;
}

interface Line { id: string; icon: string; hc: string; tag: string; title: string; text: string; live: boolean }
function lines(): Line[] {
  const now = Date.now(), b = social.board;
  return [
    ...b.announcements.filter((a) => a.until > now).map((a) => ({ id: `a${a.id}`, icon: 'horn', hc: 'gold', tag: 'News', title: a.text, text: '', live: false })),
    ...b.events.filter((e) => e.ends > now).sort((x, y) => x.starts - y.starts)
      .map((e) => ({ id: `e${e.id}`, icon: e.icon, hc: e.starts <= now ? 'red' : 'purple', tag: e.starts <= now ? 'Event on now' : 'Event', title: e.title, text: eventWhen(e), live: e.starts <= now })),
  ];
}

/** The line on Home; hidden while there is nothing to say. `cleanup` gets what must stop when Home closes. */
export function boardLine(cleanup: (f: () => void) => void): HTMLElement {
  const el = h('button', { class: 'bline', type: 'button', hidden: true, title: 'See all news and events' });
  let at = 0, key = '';
  const draw = () => {
    const l = lines(), x = l[at % Math.max(1, l.length)];
    el.hidden = !x;
    if (!x) return;
    const k = `${x.id}|${x.title}|${x.text}|${l.length}|${at % l.length}`;
    if (k === key) return;
    key = k;
    el.className = `bline hc-${x.hc}`;
    clear(el);
    el.append(h('span', { class: 'itile sm' }, icon(x.icon)), h('span', { class: `btag${x.live ? ' live' : ''}` }, x.tag),
      h('span', { class: 'btx' }, h('b', null, x.title), x.text ? h('span', null, x.text) : null),
      ...(l.length > 1 ? [h('span', { class: 'bdots', 'aria-hidden': 'true' }, ...l.map((_, i) => h('i', { class: i === at % l.length ? 'on' : '' })))] : []));
  };
  el.addEventListener('click', () => {
    sound.ui('click');
    nav.go('news');
  });
  // A line stays long enough to be read twice; it waits while the mouse is on it.
  const t = setInterval(() => {
    if (!el.matches(':hover, :focus-visible')) at++;
    draw();
  }, 7000);
  cleanup(() => clearInterval(t));
  cleanup(social.on(draw));
  draw();
  return el;
}

/** The same as blocks, at the top of the Updates screen. Empty while there is nothing. */
export function boardBlocks(cleanup: (f: () => void) => void): HTMLElement {
  const box = h('div', { class: 'bblocks' });
  const draw = () => {
    clear(box);
    const now = Date.now(), b = social.board;
    for (const e of b.events.filter((x) => x.ends > now).sort((x, y) => x.starts - y.starts)) {
      const live = e.starts <= now, kit = KITS[e.kit as keyof typeof KITS];
      box.append(h('article', { class: `bblock hc-${live ? 'red' : 'purple'}` }, h('span', { class: 'itile' }, icon(e.icon)),
        h('div', { class: 'col', style: 'gap:3px;min-width:0' },
          h('div', { class: 'bbh' }, h('h3', null, e.title), h('span', { class: `btag${live ? ' live' : ''}` }, eventWhen(e))),
          e.text ? h('p', null, e.text) : null,
          kit ? playKit(e.kit, kit.name) : null)));
    }
    for (const a of b.announcements.filter((x) => x.until > now)) {
      box.append(h('article', { class: 'bblock hc-gold' }, h('span', { class: 'itile' }, icon('horn')), h('div', { class: 'col', style: 'gap:3px;min-width:0' }, h('p', { class: 'say' }, a.text), h('span', { class: 'tiny dim' }, 'From the owner'))));
    }
    box.hidden = !box.childElementCount;
  };
  cleanup(social.on(draw));
  draw();
  return box;
}
function playKit(id: string, name: string): HTMLElement {
  const b = h('button', { class: 'btn sm primary', type: 'button', style: 'align-self:flex-start;margin-top:4px' }, icon('swords', 's'), h('span', null, `Play ${name}`));
  b.addEventListener('click', () => {
    sound.ui('click');
    settings.set('lastKit', id as never);
    nav.reset('home');
  });
  return b;
}
