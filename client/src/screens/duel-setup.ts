/**
 * Kit, map and rules of a duel of your own (spec sections 16, 28, 30): for a challenge and for a custom lobby. The map
 * is voted on, random without repeats, or one arena; the rules are the rounds and three steps each of damage,
 * knockback, gravity and speed, the same for both players.
 */
import { h, clear, icon } from '../core/dom.ts';
import { popup } from '../core/ui.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { kitTile } from '../game/kit-tile.ts';
import { SIZE_NAMES, isFav, mapInfo, mapsInOrder } from '../game/map-info.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { MODES, cleanShape, kitsFor, type ModeId } from '../../../shared/src/config/modes.ts';
import { mapsFor } from '../../../shared/src/world/maps.ts';
import { NORMAL_RULES, countsFor, type DuelRules, type DuelSetup } from '../../../shared/src/social/social.ts';
const RULE_STEPS = { firstTo: [1, 2, 3, 5], damage: [0.5, 1, 2], knockback: [0.5, 1, 2], gravity: [0.5, 1, 1.5], speed: [0.75, 1, 1.5] } as const;

type Rule = keyof DuelRules;
export const RULES: { id: Rule; name: string; icon: string; hc: string; say: (v: number) => string }[] = [
  { id: 'firstTo', name: 'Rounds', icon: 'trophy', hc: 'gold', say: (v) => (v === 1 ? 'One round' : `First to ${v}`) },
  { id: 'damage', name: 'Damage', icon: 'swords', hc: 'red', say: (v) => (v < 1 ? 'Half' : v > 1 ? 'Double' : 'Normal') },
  { id: 'knockback', name: 'Knockback', icon: 'fire', hc: 'orange', say: (v) => (v < 1 ? 'Half' : v > 1 ? 'Double' : 'Normal') },
  { id: 'gravity', name: 'Gravity', icon: 'moon', hc: 'purple', say: (v) => (v < 1 ? 'Low' : v > 1 ? 'High' : 'Normal') },
  { id: 'speed', name: 'Speed', icon: 'bolt', hc: 'teal', say: (v) => (v < 1 ? 'Slow' : v > 1 ? 'Fast' : 'Normal') },
];

export const mapPickName = (m: string, mode: ModeId = 'duel'): string => (m === 'vote' ? (mode === 'duel' ? 'Both vote' : 'Everybody votes') : m === 'random' ? 'Random map' : mapInfo(m).name);

/** The rules that are not normal for this mode, in words: "First to 5", "Low gravity". Empty for a normal match. */
export function ruleWords(r: DuelRules, mode: ModeId = 'duel'): string[] {
  return RULES.filter((x) => r[x.id] !== (x.id === 'firstTo' ? MODES[mode].firstTo : NORMAL_RULES[x.id])).map((x) => (x.id === 'firstTo' ? x.say(r.firstTo) : `${x.say(r[x.id])} ${x.name.toLowerCase()}`));
}
/** "Sword, both vote, first to 3". */
export function setupLine(s: DuelSetup): string {
  const mode = s.mode ?? 'duel', w = ruleWords(s.rules, mode);
  const goal = MODES[mode].goal, sh = goal ? cleanShape(mode, s.shape) : null;
  if (sh) return [MODES[mode].short, goal === 'flag' ? `${sh.per}v${sh.per}` : `${sh.teams} teams of ${sh.per}`, mapPickName(s.map, mode).replace(/^(Random|Everybody)/, (x) => x.toLowerCase()), ...w.map((x) => x.toLowerCase())].join(', ');
  return [...(mode === 'duel' ? [] : [MODES[mode].short]), KITS[s.kit].name, mapPickName(s.map, mode).replace(/^(Both|Random|Everybody)/, (x) => x.toLowerCase()), ...(w.length ? w.map((x) => x.toLowerCase()) : [`first to ${MODES[mode].firstTo}`])].join(', ');
}

/** The kit row used here and in a custom lobby. */
export function kitRow(now: () => string, pick: (k: DuelSetup['kit']) => void, locked = false, mode: ModeId = 'duel'): HTMLElement {
  const row = h('div', { class: 'kslots', role: 'radiogroup', 'aria-label': 'Kit' });
  for (const id of kitsFor(mode)) {
    const b = kitTile(id, now() === id);
    b.disabled = locked;
    b.addEventListener('click', () => {
      if (now() === id) return;
      sound.ui('toggle');
      pick(id);
    });
    row.append(h('div', { class: 'kcell' }, b));
  }
  return row;
}

/** Every rule as a row of steps. */
export function ruleRows(now: () => DuelRules, set: (r: DuelRules) => void, locked = false, mode: ModeId = 'duel'): HTMLElement {
  const box = h('div', { class: 'rulerows' });
  for (const r of RULES) {
    // BedWars has no rounds and nothing to count to.
    if (r.id === 'firstTo' && MODES[mode].goal === 'bed') continue;
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': r.name });
    for (const v of RULE_STEPS[r.id]) {
      const on = now()[r.id] === v;
      const b = h('button', { type: 'button', class: on ? 'on' : '', role: 'radio', 'aria-checked': String(on), title: r.say(v) }, r.id === 'firstTo' ? String(v) : r.say(v));
      b.disabled = locked;
      b.addEventListener('click', () => {
        if (now()[r.id] === v) return;
        sound.ui('toggle');
        set({ ...now(), [r.id]: v });
      });
      seg.append(b);
    }
    box.append(h('div', { class: `rulerow hc-${r.hc}` }, h('span', { class: 'itile sm' }, icon(r.icon)), h('b', null, r.id === 'firstTo' ? (MODES[mode].goal ? 'Flags to win' : 'First to') : r.name), seg));
  }
  return box;
}

/** Vote, random, or one arena as pictures. */
export function mapTiles(now: () => string, pick: (m: string) => void, locked = false, mode: ModeId = 'duel', kit?: DuelSetup['kit']): HTMLElement {
  const all = mapsFor(mode, kit);
  const grid = h('div', { class: 'mapgrid msetup' });
  const special = (id: string, ico: string, name: string, sub: string) => {
    const b = h('button', { class: `mapcard rnd${now() === id ? ' on' : ''}`, type: 'button', 'aria-pressed': String(now() === id) }, icon(ico), h('b', null, name), h('span', { class: 'tiny' }, sub));
    b.disabled = locked;
    b.addEventListener('click', () => { sound.ui('toggle'); pick(id); });
    grid.append(b);
  };
  special('vote', 'people', mapPickName('vote', mode), all.length < 3 ? 'One of two' : mode === 'duel' ? '10 seconds' : 'One of three');
  special('random', 'dice', 'Random', 'Never the last one');
  for (const id of mapsInOrder(all)) {
    const m = mapInfo(id), on = now() === id;
    const b = h('button', { class: `mapcard${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), style: `background-image:url(${m.img})`, title: m.blurb },
      h('span', { class: `sz sz-${m.size}` }, SIZE_NAMES[m.size]), h('span', { class: 't' }, h('b', null, isFav(id) ? `★ ${m.name}` : m.name)));
    b.disabled = locked;
    b.addEventListener('click', () => { sound.ui('toggle'); pick(id); });
    grid.append(b);
  }
  return grid;
}

/** The map picker on its own (a custom lobby's host). */
export function mapBox(now: string, pick: (m: string) => void, mode: ModeId = 'duel', kit?: DuelSetup['kit']): void {
  let cur = now;
  const box = h('div', null);
  const draw = () => {
    clear(box);
    box.append(mapTiles(() => cur, (m) => { cur = m; draw(); }, false, mode, kit));
  };
  draw();
  popup.show({ title: 'Map', icon: 'picture', wide: true, body: box, actions: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Use this map', cls: 'primary', run: () => pick(cur) }] });
}

/** The line under the rules: does this duel count? */
export function countsNote(r: DuelRules, mode: ModeId = 'duel'): HTMLElement {
  const yes = countsFor(r, mode);
  return h('div', { class: `countnote ${yes ? 'yes' : 'no'}` }, icon(yes ? 'check' : 'moon', 's'), yes ? mode === 'duel' ? 'Counts for your record, like any duel.' : 'Counts for your record.' : 'Just for fun: it changes nobody\'s record.');
}

/** One popup with all of it. What was picked is kept for next time. */
export function duelSetupBox(o: { title: string; yes: string; run: (s: DuelSetup) => void }): void {
  // A challenge is always one against one, whatever the last lobby was.
  const last = structuredClone(settings.s.duelSetup), { mode: was, ...rest } = last;
  const fits = (d: DuelSetup): DuelSetup => (d.map === 'vote' || d.map === 'random' || mapsFor('duel', d.kit).includes(d.map) ? d : { ...d, map: 'vote' });
  let s: DuelSetup = fits(was ? { ...rest, rules: { ...last.rules, firstTo: 3 } } : last);
  const body = h('div', { class: 'col dsetup', style: 'gap:10px' });
  const kh = (t: string, more = '') => h('h3', { class: 'kh' }, t, more ? h('span', { class: 'khm' }, more) : null);
  const draw = () => {
    const grid = body.querySelector('.mapgrid'), top = grid?.scrollTop ?? 0;
    clear(body);
    body.append(kh('Kit', KITS[s.kit].name), kitRow(() => s.kit, (kit) => { s = fits({ ...s, kit }); draw(); }),
      h('div', { class: 'dsplit' },
        h('div', null, kh('Map', mapPickName(s.map)), mapTiles(() => s.map, (map) => { s = { ...s, map }; draw(); }, false, 'duel', s.kit)),
        h('div', null, kh('Rules', 'The same for both'), ruleRows(() => s.rules, (rules) => { s = { ...s, rules }; draw(); }), countsNote(s.rules))));
    const g = body.querySelector('.mapgrid');
    if (g) g.scrollTop = top;
  };
  draw();
  popup.show({
    title: o.title, icon: 'swords', wide: true, body,
    actions: [{ label: 'Cancel', cls: 'ghost' }, { label: o.yes, cls: 'primary', run: () => { settings.set('duelSetup', s); o.run(s); } }],
  });
}
