/**
 * Statistics in the profile (spec section 38): graphs by day and by season, filtered by kit and mode, matches with bots always
 * apart, and a table per kit with the same numbers. The server sends one short row per match; everything is worked out here.
 */
import { btn, clear, h, icon, spinner } from '../core/dom.ts';
import { errorBox, nav } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { sound } from '../core/sound.ts';
import { columns, line, type Slot } from '../core/chart.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { tierName, TIER_COLOR } from '../game/tier-art.ts';
import { KITS, KIT_ORDER, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { MODES, MODE_ORDER, isMode, type ModeId } from '../../../shared/src/config/modes.ts';
import { DAY, dayAt, seasonAt } from '../../../shared/src/progress/season.ts';
import { isRankedKit } from '../../../shared/src/progress/ranks.ts';

interface Match { at: number; kit: string; mode: ModeId; bot: boolean; won: boolean; dealt: number; taken: number; acc: number; combo: number; crits: number; blocked: number; tier: number }
type Measure = 'rate' | 'acc' | 'dealt' | 'combo';
const MEASURES: Record<Measure, { name: string; of: (l: Match[]) => number; fmt: (v: number) => string }> = {
  rate: { name: 'Win rate', of: (l) => (l.filter((m) => m.won).length / l.length) * 100, fmt: (v) => `${Math.round(v)}%` },
  acc: { name: 'Accuracy', of: (l) => avg(l, 'acc'), fmt: (v) => `${Math.round(v)}%` },
  dealt: { name: 'Damage dealt a match', of: (l) => avg(l, 'dealt'), fmt: (v) => v.toFixed(0) },
  combo: { name: 'Longest combo', of: (l) => Math.max(...l.map((m) => m.combo)), fmt: (v) => `${Math.round(v)} hits` },
};
const avg = (l: Match[], k: 'acc' | 'dealt' | 'taken') => (l.length ? l.reduce((n, m) => n + m[k], 0) / l.length : 0);
const sum = (l: Match[], k: 'crits' | 'blocked') => l.reduce((n, m) => n + Math.max(0, m[k]), 0);
const pct = (l: Match[]) => (l.length ? `${Math.round((l.filter((m) => m.won).length / l.length) * 100)}%` : '-');

const pick = { bots: false, kit: '' as KitId | '', mode: '' as ModeId | '', by: 'day' as 'day' | 'season', what: 'rate' as Measure };

export function statsTab(gone: () => boolean): HTMLElement {
  const root = h('div', { class: 'pstat2' });
  let all: Match[] | null = null;

  const seg = <T extends string>(list: readonly (readonly [T, string])[], on: T, set: (v: T) => void, label: string) => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, ...list.map(([v, name]) => {
    const b = h('button', { type: 'button', class: v === on ? 'on' : '', role: 'radio', 'aria-checked': String(v === on) }, name);
    b.addEventListener('click', () => { sound.ui('toggle'); set(v); draw(); });
    return b;
  }));
  const drop = (label: string, any: string, list: readonly (readonly [string, string])[], on: string, set: (v: string) => void) => {
    const s = h('select', { class: 'field kitpick', 'aria-label': label });
    s.append(h('option', { value: '' }, any), ...list.map(([v, name]) => h('option', { value: v }, name)));
    s.value = on;
    s.addEventListener('change', () => { sound.ui('toggle'); set(s.value); draw(); });
    return s;
  };

  /** The days (or weeks) along the bottom, with the matches of each. */
  const slots = (list: Match[]): (Slot & { list: Match[] })[] => {
    const now = Date.now();
    if (pick.by === 'season') {
      const to = seasonAt(now), from = Math.max(1, Math.min(to, ...list.map((m) => seasonAt(m.at))), to - 11);
      return Array.from({ length: to - from + 1 }, (_, i) => ({ label: `S${from + i}`, long: `Season ${from + i}`, list: list.filter((m) => seasonAt(m.at) === from + i) }));
    }
    const today = dayAt(now);
    return Array.from({ length: 14 }, (_, i) => {
      const d = today - 13 + i, t = new Date(d * DAY + DAY / 2);
      return { label: t.toLocaleDateString([], { month: 'numeric', day: 'numeric' }), long: t.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), list: list.filter((m) => dayAt(m.at) === d) };
    });
  };

  const draw = () => {
    if (!all) return;
    clear(root);
    const list = all.filter((m) => m.bot === pick.bots && (!pick.kit || m.kit === pick.kit) && (!pick.mode || m.mode === pick.mode));
    root.append(h('div', { class: 'pfilter' }, seg([['people', 'Against people'], ['bots', 'With bots']] as const, pick.bots ? 'bots' : 'people', (v) => (pick.bots = v === 'bots'), 'Who against'),
      drop('Kit', 'Every kit', KIT_ORDER.map((k) => [k, KITS[k].name] as const), pick.kit, (v) => (pick.kit = isKit(v) ? v : '')), drop('Mode', 'Every mode', MODE_ORDER.map((m) => [m, MODES[m].name] as const), pick.mode, (v) => (pick.mode = isMode(v) ? v : '')),
      h('div', { class: 'grow' }), seg([['day', 'By day'], ['season', 'By season']] as const, pick.by, (v) => (pick.by = v), 'Along the bottom')));
    if (!list.length) {
      root.append(h('div', { class: 'card rkempty' }, icon('bars', 'l'), h('h3', null, all.length ? 'Nothing here with these filters' : 'No matches yet'), h('p', { class: 'muted' }, all.length ? 'Try every kit, every mode, or matches with bots.' : 'Your matches show here from the first one on.'), btn('Play', { cls: 'primary', icon: 'swords', onClick: () => nav.reset('home') })));
      return;
    }
    const tile = (hc: string, ic: string, v: string, k: string) => h('div', { class: `card ptile hc-${hc}` }, h('span', { class: 'itile sm' }, icon(ic)), h('b', { class: 'num' }, v), h('span', null, k));
    root.append(h('div', { class: 'ptiles' }, tile('blue', 'swords', String(list.length), list.length === 1 ? 'match' : 'matches'), tile('gold', 'trophy', pct(list), 'won'), tile('red', 'target', `${Math.round(avg(list, 'acc'))}%`, 'accuracy'), tile('orange', 'fire', String(Math.max(...list.map((m) => m.combo))), 'longest combo'),
      tile('red', 'damage', avg(list, 'dealt').toFixed(0), 'damage dealt a match'), tile('purple', 'hurt', avg(list, 'taken').toFixed(0), 'damage taken a match'), tile('gold', 'crit', String(sum(list, 'crits')), 'critical hits'), tile('teal', 'friendly', String(sum(list, 'blocked')), 'hits blocked')));
    const by = slots(list), M = MEASURES[pick.what], charts = h('div', { class: 'pcharts' });
    charts.append(h('div', { class: 'card hc-blue' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('bars')), h('h3', null, 'Matches'), h('span', { class: 'meta ckey' }, h('span', null, h('i', { class: 'ck won' }), 'Won'), h('span', null, h('i', { class: 'ck lost' }), 'Lost'))),
      columns(by.map((d) => ({ label: d.label, long: d.long, won: d.list.filter((m) => m.won).length, lost: d.list.filter((m) => !m.won).length })))));
    const what = drop('Number', '', (Object.keys(MEASURES) as Measure[]).map((k) => [k, MEASURES[k].name] as const), pick.what, (v) => (pick.what = (v || 'rate') as Measure));
    what.firstElementChild?.remove();
    what.value = pick.what;
    charts.append(h('div', { class: 'card hc-blue' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('gauge')), h('h3', null, M.name), h('span', { class: 'meta' }, what)),
      line(by.map((d) => ({ label: d.label, long: d.long, v: d.list.length ? M.of(d.list) : null })), { fmt: M.fmt, name: M.name, ...(pick.what === 'rate' || pick.what === 'acc' ? { ticks: [0, 25, 50, 75, 100] } : {}) })));
    // The tier over time: only for one ranked kit, against people.
    const tiers = list.filter((m) => m.tier >= 0);
    if (!pick.bots && isRankedKit(pick.kit) && tiers.length) {
      const lo = Math.max(0, Math.floor(Math.min(...tiers.map((m) => m.tier))) - 1), hi = Math.min(10, Math.floor(Math.max(...tiers.map((m) => m.tier))) + 2);
      charts.append(h('div', { class: 'card wide hc-gold', style: `--cl:${TIER_COLOR[Math.min(9, Math.floor(tiers[tiers.length - 1]!.tier))]}` }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('crown')), h('h3', null, `Your ${KITS[pick.kit as KitId].name} tier`), h('span', { class: 'meta' }, 'At the end of each day you played')),
        line(by.map((d) => { const t = d.list.filter((m) => m.tier >= 0); return { label: d.label, long: d.long, v: t.length ? t[t.length - 1]!.tier : null }; }), { fmt: (v) => `${tierName(Math.min(9, Math.floor(v)))}, ${Math.round((v % 1) * 100)}% through it`, tickText: (v) => tierName(Math.min(9, v)), name: 'Tier', wide: true, ticks: Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) })));
    }
    root.append(charts);
    // The same numbers as a table, one row per kit.
    const kits = KIT_ORDER.map((k) => ({ k, l: list.filter((m) => m.kit === k) })).filter((x) => x.l.length).sort((a, b) => b.l.length - a.l.length);
    if (kits.length) {
      root.append(h('div', { class: 'card hc-teal' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('chest')), h('h3', null, 'Per kit')), h('div', { class: 'ctable pkits' }, h('table', null, h('thead', null, h('tr', null, ...['Kit', 'Matches', 'Won', 'Accuracy', 'Dealt', 'Taken', 'Best combo'].map((t) => h('th', null, t)))),
        h('tbody', null, ...kits.map(({ k, l }) => h('tr', null, h('td', null, h('span', { class: 'ctn' }, h('img', { class: 'px ico s', src: `/assets/items/${KIT_ART[k]}.png`, alt: '' }), h('b', null, KITS[k].name))), ...[String(l.length), pct(l), `${Math.round(avg(l, 'acc'))}%`, avg(l, 'dealt').toFixed(0), avg(l, 'taken').toFixed(0), String(Math.max(...l.map((m) => m.combo)))].map((v) => h('td', { class: 'num' }, v)))))))));
    }
  };

  const load = () => {
    clear(root);
    root.append(h('div', { class: 'card rkempty' }, spinner(), 'Loading your matches'));
    api<{ rows: (string | number)[][] }>('GET', '/api/stats').then((r) => {
      if (gone()) return;
      all = r.rows.map((x) => ({ at: Number(x[0]), kit: String(x[1]), mode: isMode(x[2]) ? x[2] : 'duel', bot: x[3] === 1, won: x[4] === 1, dealt: Number(x[5]), taken: Number(x[6]), acc: Number(x[7]), combo: Number(x[8]), crits: Number(x[9]), blocked: Number(x[10]), tier: Number(x[11]) }));
      // Nobody but bots so far: show those instead of an empty page.
      if (!pick.bots && all.length && all.every((m) => m.bot)) pick.bots = true;
      draw();
    }, (e: Error) => {
      if (gone()) return;
      clear(root);
      root.append(errorBox(e.message, load));
    });
  };
  load();
  return root;
}
