/**
 * What's new (section 34, "in-game patch notes"; owner 2026-12-17: "when u go to the website make like a change list
 * or a log list of what changes we made"). The words are in update-list.ts: add an entry at the top with every
 * release, short and fun to read. The big Updates button on Home and on the log-in screen says NEW until it is opened.
 */
import { h, icon } from './dom.ts';
import { popup } from './ui.ts';
import { UPDATES, type Update } from './update-list.ts';

export { UPDATES };

const SEEN_KEY = 'pvp2.seenUpdate';

/** True when the newest update was not shown on this computer yet. */
export function hasUnseenUpdate(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== UPDATES[0]!.id;
  } catch {
    return false;
  }
}

export function markUpdatesSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, UPDATES[0]!.id);
  } catch {
    /* storage blocked: it shows again next time, nothing else */
  }
}

/** One update as a block: its date, title and what changed. */
export function updateBlock(u: Update, latest = false): HTMLElement {
  return h('article', { class: `upd hc-${u.hc}${latest ? ' latest' : ''}` },
    h('div', { class: 'updh' }, h('span', { class: 'itile' }, icon(u.icon)),
      h('div', { class: 'col', style: 'gap:4px;min-width:0' }, h('span', { class: 'upddate' }, latest ? `NEW · ${u.date.toUpperCase()}` : u.date.toUpperCase()), h('h3', null, u.title.toUpperCase()))),
    h('ul', { class: 'updl' }, ...u.items.map(([ic, t]) => h('li', null, icon(ic), h('span', null, t)))));
}

/**
 * The big Updates button (owner 2026-12-17: "make it so the button is big and everybody can see the button so like not
 * a small button"): on Home and on the log in screen. Until you open it, it says NEW and names the newest update.
 */
export function newsButton(title: string, sub: string, onClick: () => void): HTMLButtonElement {
  const fresh = hasUnseenUpdate();
  const b = h('button', { class: `newsbtn${fresh ? ' fresh' : ''}`, type: 'button' },
    h('span', { class: 'ic' }, icon('bell')),
    h('span', { class: 'tx' }, h('b', null, title), h('span', null, fresh ? `New: ${UPDATES[0]!.title}` : sub)),
    fresh ? h('span', { class: 'newtag' }, 'NEW') : null);
  b.addEventListener('click', onClick);
  return b;
}

/** The What's new popup (on the log in screen, and once after an update). `more` opens the full page. */
export function showUpdates(o: { all?: boolean; more?: () => void } = {}): void {
  const list = o.all ? UPDATES : UPDATES.slice(0, 1);
  markUpdatesSeen();
  popup.show({
    title: "What's new", icon: 'bell', wide: true,
    body: h('div', { class: 'updpop' }, ...list.map((u, i) => updateBlock(u, i === 0))),
    actions: o.more
      ? [{ label: 'Close', cls: 'ghost' }, { label: 'All updates and the Ideas board', cls: 'primary', run: o.more }]
      : [{ label: 'Close', cls: 'primary' }],
  });
}
