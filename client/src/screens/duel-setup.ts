/**
 * Kit, map and rules of a match of your own (spec sections 16, 28, 30), in words and as tiles: for a challenge, a custom lobby
 * and a bot duel. Where they are changed is custom-box.ts.
 */
import { h, icon, item } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { kitTile } from '../game/kit-tile.ts';
import { SIZE_NAMES, isFav, mapInfo, mapsInOrder } from '../game/map-info.ts';
import { ITEMS, KITS, type KitId } from '../../../shared/src/config/game.ts';
import { MODES, cleanShape, kitsFor, type ModeId } from '../../../shared/src/config/modes.ts';
import { customMaps } from '../../../shared/src/world/maps.ts';
import { countsFor, type DuelRules, type DuelSetup, type OwnKit } from '../../../shared/src/social/social.ts';
import { ruleWords } from './rule-list.ts';
export { ruleWords } from './rule-list.ts';

export const mapPickName = (m: string, mode: ModeId = 'duel'): string => (m === 'vote' ? (mode === 'duel' ? 'Both vote' : 'Everybody votes') : m === 'random' ? 'Random map' : mapInfo(m).name);
/** The name of a kit, also of one somebody built. */
export const kitName = (kit: string, own?: Pick<OwnKit, 'name'>): string => (kit === 'custom' && own ? own.name : KITS[kit as KitId]?.name ?? 'Kit');

/** "Sword, both vote, first to 3". */
export function setupLine(s: DuelSetup): string {
  const mode = s.mode ?? 'duel', w = ruleWords(s.rules, mode);
  const goal = MODES[mode].goal, sh = goal ? cleanShape(mode, s.shape) : null, own = s.rules.own;
  if (sh) return [MODES[mode].short, goal === 'flag' ? `${sh.per}v${sh.per}` : `${sh.teams} teams of ${sh.per}`, ...(own ? [own.name] : []), mapPickName(s.map, mode).replace(/^(Random|Everybody)/, (x) => x.toLowerCase()), ...w.map((x) => x.toLowerCase())].join(', ');
  return [...(mode === 'duel' ? [] : [MODES[mode].short]), kitName(s.kit, own), mapPickName(s.map, mode).replace(/^(Both|Random|Everybody)/, (x) => x.toLowerCase()), ...(w.length ? w.map((x) => x.toLowerCase()) : [`first to ${MODES[mode].firstTo}`])].join(', ');
}

/** A kit somebody built, as a tile like the others. */
export function ownTile(own: OwnKit, on: boolean): HTMLButtonElement {
  return h('button', { class: `kslot own${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title: own.name, style: '--k:#c08bff', 'data-kit': 'custom' }, item(ITEMS[own.icon].sprite), h('span', { class: 'kn' }, own.name)) as HTMLButtonElement;
}

/** The kit row used here and in a custom lobby. `extra`: one more tile at the end (their own kit). */
export function kitRow(now: () => string, pick: (k: DuelSetup['kit']) => void, locked = false, mode: ModeId = 'duel', extra: HTMLButtonElement | null = null): HTMLElement {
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
  if (extra) row.append(h('div', { class: 'kcell' }, extra));
  return row;
}

/** Vote, random, or one arena as pictures: any arena there is, but flags and beds need their own. */
export function mapTiles(now: () => string, pick: (m: string) => void, mode: ModeId = 'duel', votes = true): HTMLElement {
  const all = customMaps(mode);
  const grid = h('div', { class: 'mapgrid msetup' });
  const special = (id: string, ico: string, name: string, sub: string) => {
    const b = h('button', { class: `mapcard rnd${now() === id ? ' on' : ''}`, type: 'button', 'aria-pressed': String(now() === id) }, icon(ico), h('b', null, name), h('span', { class: 'tiny' }, sub));
    b.addEventListener('click', () => { sound.ui('toggle'); pick(id); });
    grid.append(b);
  };
  if (votes) special('vote', 'people', mapPickName('vote', mode), all.length < 3 ? 'One of two' : mode === 'duel' ? '10 seconds' : 'One of three');
  special('random', 'dice', 'Random', 'Never the last one');
  for (const id of mapsInOrder(all)) {
    const m = mapInfo(id), on = now() === id;
    const b = h('button', { class: `mapcard${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), 'data-map': id, style: `background-image:url(${m.img})`, title: m.blurb },
      h('span', { class: `sz sz-${m.size}` }, SIZE_NAMES[m.size]), h('span', { class: 't' }, h('b', null, isFav(id) ? `★ ${m.name}` : m.name)));
    b.addEventListener('click', () => { sound.ui('toggle'); pick(id); });
    grid.append(b);
  }
  return grid;
}

/** The line under the rules: does this duel count? */
export function countsNote(r: DuelRules, mode: ModeId = 'duel'): HTMLElement {
  const yes = countsFor(r, mode);
  return h('div', { class: `countnote ${yes ? 'yes' : 'no'}` }, icon(yes ? 'check' : 'moon', 's'), yes ? mode === 'duel' ? 'Counts for your record, like any duel.' : 'Counts for your record.' : 'Just for fun: it changes nobody\'s record.');
}
