/**
 * The Quick Duel map vote. Section 16 had each player ban a map; the owner on the Ideas board, 2026-12-17: "instead of
 * banning maps u vote and if there is a draw for example like 1 person votes for a map and the other votes for something
 * else make it random". Once two players find each other, each votes for one arena within 10 s. Each sees the other's
 * vote, so they can agree, and may change their own until both have voted. The same vote: that map. One vote: that map.
 * A draw: one of the two at random, shown on the cards. No votes: any map, not the one either just played.
 * Favourites are starred and listed first, then small to big. It shows over any screen (the queue keeps running in
 * menus, warm-up and bot duels) and works with the mouse, the arrow keys, or 1 to 9 and 0 for the first ten.
 */
import { h, btn, clear, head, headImg, icon } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { lobby, type Matched, type VoteStart } from '../net/lobby.ts';
import { mapInfo, mapsInOrder, isFav, toggleFav, SIZE_NAMES } from '../game/map-info.ts';
import { settings } from '../core/settings.ts';
import { account } from '../core/account.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { rankedTag, tierTag } from '../game/tier-art.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';
import { ruleWords } from './duel-setup.ts';

let open: {
  el: HTMLElement;
  v: VoteStart;
  opponentVoted: (map: string | null) => void;
  settle: (m: Matched) => void;
  stop: () => void;
} | null = null;

export function voteOpen(): boolean {
  return !!open;
}

/** Show the vote for a pairing. */
export function showVote(v: VoteStart): void {
  closeVote();
  sound.ui('open');
  const maps = mapsInOrder(v.maps);
  const deadline = Date.now() + v.ms;
  /** undefined: not voted yet; null: any map. */
  let mine: string | null | undefined, theirs: string | null | undefined, done = false;
  const bar = h('i');
  const secs = h('b', { class: 'num' });
  const grid = h('div', { class: `votecards${maps.length < 4 ? ' few' : ''}`, role: 'group', 'aria-label': 'Arenas' });
  const note = h('div', { class: 'small', role: 'status', 'aria-live': 'polite' });
  const any = btn('Any map', { icon: 'search', onClick: () => cast(null) });
  const kit = KITS[v.kit];
  const card = h('div', { class: 'card vote', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Vote for a map' },
    h('div', { class: 'votetime' }, bar),
    h('div', { class: 'ph' },
      h('span', { class: 'itile' }, head(v.opponent.skin || 's1', 30)),
      h('div', { class: 'col', style: 'gap:0;min-width:0' }, h('h2', { class: 'nick row', style: 'gap:9px' }, `Vote for a map against ${v.opponent.nick}`, v.ranked || tierFor(v.opponent.t, v.kit) >= 0 ? tierTag(tierFor(v.opponent.t, v.kit), 'Their tier') : null),
        h('span', { class: 'phsub' }, [`@${v.opponent.username}, ${kit.name} duel`, ...(v.rules ? ruleWords(v.rules).map((w) => w.toLowerCase()) : []), ...(!v.rules || v.rules.firstTo === 3 ? ['first to 3'] : [])].join(', '))),
      h('span', { class: 'meta voteclock' }, v.ranked ? rankedTag() : null, icon('clock', 's'), secs)),
    grid,
    h('div', { class: 'row between wrap', style: 'gap:10px' }, note, any));
  const el = h('div', { class: 'scrim vote-scrim' }, card);

  const cells = new Map<string, { card: HTMLButtonElement; who: HTMLElement; star: HTMLButtonElement }>();
  maps.forEach((id) => {
    const m = mapInfo(id);
    const who = h('span', { class: 'who' });
    const c = h('button', { class: 'votecard', type: 'button', title: m.blurb, 'aria-label': `Vote for ${m.name}, ${SIZE_NAMES[m.size].toLowerCase()}` },
      h('span', { class: 'pic', style: `background-image:url(${m.img})` }),
      h('span', { class: `sz sz-${m.size}` }, SIZE_NAMES[m.size]),
      who,
      h('span', { class: 't' }, h('b', null, m.name), id === v.last ? h('span', null, 'You just played it') : null)) as HTMLButtonElement;
    c.addEventListener('click', () => cast(id));
    const star = h('button', { class: 'star', type: 'button' }) as HTMLButtonElement;
    star.addEventListener('click', () => {
      toggleFav(id);
      sound.ui('toggle');
      draw();
    });
    cells.set(id, { card: c, who, star });
    grid.append(h('div', { class: 'votecell' }, c, star));
  });

  const draw = () => {
    for (const [id, c] of cells) {
      const m = mapInfo(id), fav = isFav(id);
      c.star.textContent = fav ? '★' : '☆';
      c.star.classList.toggle('on', fav);
      c.star.title = fav ? 'Remove from favorites' : 'Add to favorites';
      c.star.setAttribute('aria-label', fav ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`);
      c.star.setAttribute('aria-pressed', String(fav));
      c.card.classList.toggle('mine', mine === id);
      c.card.classList.toggle('theirs', theirs === id);
      c.card.setAttribute('aria-pressed', String(mine === id));
      c.card.disabled = done;
      clear(c.who);
      if (theirs === id) c.who.append(h('span', { class: 'vt them' }, headImg(v.opponent.skin || 's1', 0), v.opponent.nick));
      if (mine === id) c.who.append(h('span', { class: 'vt me' }, headImg(account.skin, 0), 'You'));
    }
    any.disabled = done;
    any.classList.toggle('on', mine === null);
    if (done) return;
    const their = theirs === undefined ? '' : theirs === null ? `${v.opponent.nick} takes any map. ` : `${v.opponent.nick} voted for ${mapInfo(theirs).name}. `;
    note.textContent = mine === undefined
      ? `${their}${theirs ? 'Vote for it too, or for another: then one of the two is picked at random.' : 'If your votes differ, one of the two is picked at random.'}`
      : `${mine === null ? 'You take any map.' : `You voted for ${mapInfo(mine).name}.`} Waiting for ${v.opponent.nick}. You can still change it.`;
  };

  const cast = (id: string | null) => {
    if (done || mine === id) return;
    mine = id;
    lobby.vote(v.id, id);
    sound.ui(id ? 'click' : 'toggle');
    draw();
  };

  const tick = () => {
    const left = Math.max(0, deadline - Date.now());
    secs.textContent = `${Math.ceil(left / 1000)} s`;
    bar.style.transform = `scaleX(${left / v.ms})`;
  };
  const timer = setInterval(tick, 100);
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat && !e.key.startsWith('Arrow')) return;
    const n = e.key >= '1' && e.key <= '9' ? Number(e.key) - 1 : e.key === '0' ? 9 : -1;
    if (n >= 0 && n < maps.length) cast(maps[n]!);
    else if (e.key.startsWith('Arrow')) {
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const now = maps.findIndex((id) => cells.get(id)!.card === document.activeElement);
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : -cols;
      const to = now < 0 ? 0 : Math.max(0, Math.min(maps.length - 1, now + step));
      cells.get(maps[to]!)!.card.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', onKey, true);

  let end: ReturnType<typeof setTimeout> | null = null, flip: ReturnType<typeof setInterval> | null = null;
  open = {
    el, v,
    opponentVoted: (map) => {
      theirs = map;
      sound.ui('toggle');
      draw();
    },
    /** Shows which map it is; a draw jumps between the two votes first. The duel already loads underneath. */
    settle: (m) => {
      done = true;
      clearInterval(timer);
      bar.style.transform = 'scaleX(0)';
      secs.textContent = '';
      if (m.votes) [mine, theirs] = m.votes;
      draw();
      const name = mapInfo(m.map).name;
      note.textContent = m.how === 'draw' ? 'A draw. Picking one of the two at random.' : m.how === 'both' ? `You both voted for ${name}.` : m.how === 'one' ? `One vote: ${name}.` : `No votes. Picked at random: ${name}.`;
      const land = () => {
        for (const [id, c] of cells) {
          c.card.classList.toggle('won', id === m.map);
          c.card.classList.toggle('lost', id !== m.map);
          c.card.classList.remove('lit');
        }
        cells.get(m.map)?.card.scrollIntoView({ block: 'nearest' });
        if (m.how === 'draw') note.textContent = `A draw. Picked at random: ${name}.`;
        sound.play('match-found', 'ui', { vol: 0.9 });
        end = setTimeout(closeVote, 900);
      };
      if (m.how !== 'draw' || settings.s.reducedMotion || !mine || !theirs) return land();
      const two = [mine, theirs].map((id) => cells.get(id!)!.card);
      let n = 0;
      flip = setInterval(() => {
        two.forEach((c, i) => c.classList.toggle('lit', i === n % 2));
        sound.ui('toggle');
        if (++n > 7) {
          clearInterval(flip!);
          land();
        }
      }, 110);
    },
    stop: () => {
      clearInterval(timer);
      if (flip) clearInterval(flip);
      if (end) clearTimeout(end);
      window.removeEventListener('keydown', onKey, true);
      el.remove();
    },
  };
  document.body.append(el);
  tick();
  draw();
  queueMicrotask(() => cells.get(maps[0]!)?.card.focus({ preventScroll: true }));
}

/** The opponent voted for a map (null: any map). */
export function opponentVoted(id: string, map: string | null): void {
  if (open?.v.id === id) open.opponentVoted(map);
}

/** The vote is over: show the map for a moment, then close by itself. False when no vote is showing. */
export function settleVote(m: Matched): boolean {
  if (!open) return false;
  open.settle(m);
  return true;
}

export function closeVote(): void {
  open?.stop();
  open = null;
}
