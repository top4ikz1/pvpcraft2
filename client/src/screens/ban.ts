/**
 * The Quick Duel map ban (section 16): once two players find each other, each may ban one of the arenas within
 * 10 s; the duel is then on a random one of the rest, never the map either player just had. No choice counts as no
 * ban. Favorites are starred and listed first. It shows over any screen (the queue keeps running in menus, warm-up
 * and bot duels) and works with the mouse or the number keys (1 to 9, then 0 for the tenth map), Enter for no ban.
 * The cards sit in one row of up to four, or two rows of up to five, so every map fits on a small laptop screen.
 */
import { h, btn, clear, head, icon, kbd } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { lobby, type BanStart } from '../net/lobby.ts';
import { mapInfo, mapsInOrder, isFav, toggleFav } from '../game/map-info.ts';
import { KITS } from '../../../shared/src/config/game.ts';

let open: {
  el: HTMLElement;
  b: BanStart;
  chosen: boolean;
  oppChosen: boolean;
  deadline: number;
  timer: ReturnType<typeof setInterval>;
  draw: () => void;
  onKey: (e: KeyboardEvent) => void;
} | null = null;

export function banOpen(): boolean {
  return !!open;
}

/** Show the ban for a pairing. */
export function showBan(b: BanStart): void {
  closeBan();
  sound.ui('open');
  const maps = mapsInOrder(b.maps);
  const bar = h('i');
  const secs = h('b', { class: 'num' });
  const cards = h('div', { class: 'bancards' });
  const rows = maps.length <= 4 ? 1 : Math.max(2, Math.ceil(maps.length / 5));
  cards.style.setProperty('--cols', String(Math.ceil(maps.length / rows)));
  if (maps.length > 3) cards.classList.add('many');
  if (maps.length > 8) cards.classList.add('wide');
  /** The key that bans the i-th card: 1 to 9, then 0. */
  const keyOf = (i: number) => (i < 9 ? String(i + 1) : i === 9 ? '0' : '');
  const note = h('div', { class: 'small muted' });
  const noBan = btn('No ban', { key: 'Enter', onClick: () => choose(null) });
  const kit = KITS[b.kit];
  const card = h('div', { class: `card ban${maps.length > 8 ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ban a map' },
    h('div', { class: 'bantime' }, bar),
    h('div', { class: 'row between wrap', style: 'gap:12px' },
      h('div', { class: 'row', style: 'gap:12px' }, head(b.opponent.skin || 's1', 44),
        h('div', { class: 'col', style: 'gap:0' }, h('h2', { class: 'nick' }, `Opponent found: ${b.opponent.nick}`),
          h('span', { class: 'small muted' }, `@${b.opponent.username} · ${kit.name} duel, first to 3`))),
      h('div', { class: 'row', style: 'gap:6px' }, icon('clock', 's'), secs)),
    h('p', { class: 'muted', style: 'margin:0' }, 'Ban one map, or none. The duel is on a random one of the rest, never the map either of you just played.'),
    cards,
    h('div', { class: 'row between wrap', style: 'gap:10px' }, note, noBan));
  const el = h('div', { class: 'scrim ban-scrim' }, card);
  document.body.append(el);

  const draw = () => {
    if (!open) return;
    clear(cards);
    maps.forEach((id, i) => {
      const m = mapInfo(id);
      const fav = isFav(id);
      const star = h('button', { class: `star${fav ? ' on' : ''}`, type: 'button', title: fav ? 'Remove from favorites' : 'Add to favorites', 'aria-label': fav ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`, 'aria-pressed': String(fav) }, fav ? '★' : '☆');
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFav(id);
        sound.ui('toggle');
        draw();
      });
      const banned = open!.chosen && chosenMap === id;
      const c = h('button', { class: `bancard${banned ? ' banned' : ''}`, type: 'button', disabled: open!.chosen ? true : undefined, 'aria-label': `Ban ${m.name}` },
        h('span', { class: 'pic', style: `background-image:url(${m.img})` }),
        keyOf(i) ? h('span', { class: 'k' }, kbd(keyOf(i))) : null,
        id === b.last ? h('span', { class: 'tag' }, 'You just played it') : null,
        h('span', { class: 't' }, h('b', null, m.name), h('span', null, m.theme)),
        banned ? h('span', { class: 'x' }, 'Banned') : null);
      c.addEventListener('click', () => choose(id));
      cards.append(h('div', { class: 'bancell' }, c, star));
    });
    noBan.disabled = open!.chosen;
    note.textContent = open!.chosen
      ? open!.oppChosen ? 'Both chose. Starting the duel.' : `${chosenMap ? `You banned ${mapInfo(chosenMap).name}.` : 'You chose no ban.'} Waiting for ${b.opponent.nick}.`
      : open!.oppChosen ? `${b.opponent.nick} has chosen.` : 'No choice in time counts as no ban.';
  };

  let chosenMap: string | null = null;
  const choose = (id: string | null) => {
    if (!open || open.chosen) return;
    open.chosen = true;
    chosenMap = id;
    lobby.ban(b.id, id);
    sound.ui(id ? 'click' : 'toggle');
    draw();
  };

  const tick = () => {
    if (!open) return;
    const left = Math.max(0, open.deadline - Date.now());
    secs.textContent = `${Math.ceil(left / 1000)} s`;
    bar.style.transform = `scaleX(${left / b.ms})`;
  };
  const onKey = (e: KeyboardEvent) => {
    if (!open || e.repeat) return;
    const i = e.key >= '1' && e.key <= '9' ? Number(e.key) - 1 : e.key === '0' ? 9 : -1;
    if (i >= 0 && i < maps.length) choose(maps[i]!);
    else if (e.key === 'Enter') choose(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', onKey, true);
  open = { el, b, chosen: false, oppChosen: false, deadline: Date.now() + b.ms, timer: setInterval(tick, 100), draw, onKey };
  tick();
  draw();
  queueMicrotask(() => noBan.focus());
}

/** The opponent has chosen (not what). */
export function opponentChose(id: string): void {
  if (!open || open.b.id !== id) return;
  open.oppChosen = true;
  open.draw();
}

export function closeBan(): void {
  if (!open) return;
  clearInterval(open.timer);
  window.removeEventListener('keydown', open.onKey, true);
  open.el.remove();
  open = null;
}
