/**
 * The vote before a team fight or last one standing (spec sections 14 and 16): everybody picks one of three arenas and one
 * of three kits within 10 s and sees what the others picked, so nobody has to be split up by kit. Most votes win, ties go
 * at random, no votes: any. In Capture the Flag the kit is no vote: everybody picks their own; BedWars has none. It shows over any screen, like the duel's vote (vote.ts), and works with the mouse or the
 * number keys: the arenas first, then the kits.
 */
import { h, clear, botTag, headImg, icon, kbd } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { lobby, type GroupVote, type Matched } from '../net/lobby.ts';
import { mapInfo, SIZE_NAMES } from '../game/map-info.ts';
import { KIT_ART, KIT_LINE } from '../game/kit-art.ts';
import { teamName } from '../game/teams.ts';
import { rankedTag, tierTag } from '../game/tier-art.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';
import { settings } from '../core/settings.ts';
import { kitTile } from '../game/kit-tile.ts';
import { KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { MODES, isTeam } from '../../../shared/src/config/modes.ts';
import { ruleWords } from './duel-setup.ts';

let open: { el: HTMLElement; v: GroupVote; voted: (i: number, map: string | null, kit: KitId | null) => void; settle: (m: Matched) => void; stop: () => void } | null = null;

export function showGroupVote(v: GroupVote): void {
  closeGroupVote();
  sound.ui('open');
  const mode = MODES[v.mode], team = isTeam(v.mode), goal = mode.goal, own = goal === 'flag', end = Date.now() + v.ms;
  const votes: ({ map: string | null; kit: KitId | null } | undefined)[] = v.players.map(() => undefined);
  // My own kit: the one I picked on Home, until I take another here.
  let map: string | null = v.maps.length === 1 ? v.maps[0]! : null, kit: KitId | null = v.kits.length === 1 ? v.kits[0]! : own ? (v.kits.includes(settings.s.lastKit) ? settings.s.lastKit : v.kit ?? v.kits[0]!) : null, done = false;
  if (own && kit !== v.kit) lobby.castGroup(v.id, null, kit);
  const keyOf = (n: number) => (own ? '' : String(n + 4)); // my own kit is a click on a tile: there are more of them than keys
  const bar = h('i'), secs = h('b', { class: 'num' }), note = h('div', { class: 'small', role: 'status', 'aria-live': 'polite' });
  const face = (i: number) => h('span', { class: `gvh ${v.sides[i] === v.sides[v.you] ? 's0' : 's1'}${i === v.you ? ' me' : ''}`, title: v.players[i]!.nick }, headImg(v.players[i]!.skin || 's1', 0));
  const player = (i: number) => h('span', { class: `gvp${i === v.you ? ' me' : ''}` }, headImg(v.players[i]!.skin || 's1', 0, 'hh'), h('b', null, i === v.you ? 'You' : v.players[i]!.nick), v.players[i]!.bot ? botTag() : v.ranked ? tierTag(tierFor(v.players[i]!.t, '', true)) : null);
  const all = v.players.map((_, i) => i), mine = v.sides[v.you];
  const people = goal
    ? h('div', { class: 'gvteams' }, ...Array.from({ length: Math.max(...v.sides) + 1 }, (_, s) => s).sort((a, b) => Number(b === mine) - Number(a === mine)).map((s) => h('div', { class: `gvside t${s}` }, h('em', null, teamName(s)), ...all.filter((i) => v.sides[i] === s).map(player))))
    : team
    ? h('div', { class: 'gvteams' }, h('div', { class: 'gvside s0' }, ...all.filter((i) => v.sides[i] === mine).map(player)), h('i', { class: 'cvs' }, 'VS'), h('div', { class: 'gvside s1' }, ...all.filter((i) => v.sides[i] !== mine).map(player)))
    : h('div', { class: 'gvall' }, ...all.map(player));

  const pick = (m: string | null, k: KitId | null) => {
    if (done) return;
    map = m;
    kit = k;
    votes[v.you] = { map, kit };
    if (own && kit) settings.set('lastKit', kit);
    lobby.castGroup(v.id, map, kit);
    sound.ui('click');
    draw();
  };
  const maps = v.maps.map((id, n) => {
    const m = mapInfo(id), who = h('span', { class: 'who' });
    const el = h('button', { class: 'votecard gvmap', type: 'button', title: m.blurb, 'aria-label': `Vote for ${m.name}` }, h('span', { class: 'pic', style: `background-image:url(${m.img})` }),
      h('span', { class: `sz sz-${m.size}` }, SIZE_NAMES[m.size]), who, h('span', { class: 't' }, h('b', null, m.name), h('span', null, m.theme)), v.maps.length > 1 ? kbd(String(n + 1)) : null) as HTMLButtonElement;
    el.addEventListener('click', () => pick(id, kit));
    return { id, el, who };
  });
  const kits = v.kits.map((id, n) => {
    const who = h('span', { class: 'who' });
    const el = own ? kitTile(id, false) : h('button', { class: 'gvkit', type: 'button', title: KITS[id].rule, 'aria-label': `Vote for the kit ${KITS[id].name}` }, h('img', { class: 'px', src: `/assets/items/${KIT_ART[id]}.png`, alt: '' }),
      h('span', { class: 't' }, h('b', null, KITS[id].name), h('span', null, KITS[id].rule)), who, v.kits.length > 1 ? kbd(keyOf(n)) : null) as HTMLButtonElement;
    el.addEventListener('click', () => pick(map, id));
    return { id, el, who };
  });

  /** The kit picked, in words. */
  const mineLine = h('div', { class: 'gvline' });
  const draw = () => {
    for (const [list, key] of [[maps, 'map'], [kits, 'kit']] as const) for (const c of list) {
      const on = (key === 'map' ? map : kit) === c.id;
      c.el.classList.toggle(own && key === 'kit' ? 'on' : 'mine', on);
      c.el.setAttribute(own && key === 'kit' ? 'aria-checked' : 'aria-pressed', String(on));
      c.el.disabled = done;
      clear(c.who);
      if (list.length > 1 && !(own && key === 'kit')) all.forEach((i) => { if (votes[i]?.[key] === c.id) c.who.append(face(i)); });
    }
    if (own && kit) mineLine.replaceChildren(h('b', null, KITS[kit].name), h('span', null, KIT_LINE[kit]));
    if (done) return;
    const humans = v.players.filter((p) => !p.bot).length, ready = votes.filter((x) => x && x.map && (x.kit || v.kits.length < 2)).length;
    note.textContent = !map ? 'Pick an arena' + (own ? ', and the kit you start with' : v.kits.length > 1 ? ' and a kit' : '') + '. Most votes win, a tie is settled at random.' : !kit ? 'Now a kit.' : `${ready} of ${humans} voted. You can still change yours.`;
  };

  const card = h('div', { class: 'card vote gvote', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${mode.name}: vote` },
    h('div', { class: 'votetime' }, bar),
    h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(mode.icon)), h('div', { class: 'col', style: 'gap:0;min-width:0' }, h('h2', null, mode.name.toUpperCase()),
      h('span', { class: 'phsub' }, [`${v.players.length} players`, goal === 'bed' ? 'last team standing' : `first to ${v.rules?.firstTo ?? mode.firstTo}`, ...(v.rules ? ruleWords(v.rules).map((w) => w.toLowerCase()).filter((w) => !w.startsWith('first')) : [])].join(', '))),
    h('span', { class: 'meta voteclock' }, v.ranked ? rankedTag() : null, icon('clock', 's'), secs)),
    people,
    h('div', { class: `gvmaps n${maps.length}`, role: 'group', 'aria-label': 'Arenas' }, ...maps.map((m) => m.el)),
    goal === 'bed' ? null : own ? h('div', { class: 'gvown' }, h('div', { class: 'sublbl' }, 'The kit you start with'), h('div', { class: 'kslots', role: 'radiogroup', 'aria-label': 'Your kit' }, ...kits.map((k) => h('div', { class: 'kcell' }, k.el))), mineLine)
      : h('div', { class: `gvkits n${kits.length}`, role: 'group', 'aria-label': 'Kits' }, ...kits.map((k) => k.el)), note);
  const el = h('div', { class: 'scrim vote-scrim' }, card);

  const tick = () => {
    const left = Math.max(0, end - Date.now());
    secs.textContent = `${Math.ceil(left / 1000)} s`;
    bar.style.transform = `scaleX(${left / v.ms})`;
  };
  const timer = setInterval(tick, 100);
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const n = Number(e.key);
    if (n >= 1 && n <= v.maps.length) pick(v.maps[n - 1]!, kit);
    else if (v.kits.length > 1 && /^\d$/.test(e.key) && v.kits.some((_, k) => keyOf(k) === e.key)) pick(map, v.kits.find((_, k) => keyOf(k) === e.key)!);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', onKey, true);
  let shut: ReturnType<typeof setTimeout> | null = null;
  open = {
    el, v,
    voted: (i, m, k) => {
      if (i === v.you) return;
      votes[i] = { map: m, kit: k };
      sound.ui('toggle');
      draw();
    },
    settle: (m) => {
      done = true;
      clearInterval(timer);
      bar.style.transform = 'scaleX(0)';
      secs.textContent = '';
      draw();
      for (const c of maps) c.el.classList.add(c.id === m.map ? 'won' : 'lost');
      for (const c of kits) c.el.classList.add(c.id === m.kit ? 'won' : 'lost');
      note.textContent = `${mapInfo(m.map).name}${own && isKit(m.kit) ? `, and you start with ${KITS[m.kit].name}` : isKit(m.kit) ? `, ${KITS[m.kit].name}` : ''}${m.how === 'draw' || m.kitHow === 'draw' ? '. A tie was settled at random' : ''}.`;
      sound.play('match-found', 'ui', { vol: 0.9 });
      shut = setTimeout(closeGroupVote, 1200);
    },
    stop: () => {
      clearInterval(timer);
      if (shut) clearTimeout(shut);
      window.removeEventListener('keydown', onKey, true);
      el.remove();
    },
  };
  document.body.append(el);
  tick();
  draw();
  queueMicrotask(() => maps[0]?.el.focus({ preventScroll: true }));
}

/** Somebody voted. */
export function groupVoted(id: string, i: number, map: string | null, kit: KitId | null): void {
  if (open?.v.id === id) open.voted(i, map, kit);
}
/** The vote is over: shows what it is for a moment, then closes. False when none is showing. */
export function settleGroupVote(m: Matched): boolean {
  if (!open) return false;
  open.settle(m);
  return true;
}
export function closeGroupVote(): void {
  open?.stop();
  open = null;
}
