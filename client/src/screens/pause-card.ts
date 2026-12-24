/**
 * The pause menu's first page (owner 2026-12-23: "WAY too plain"): the arena behind it, the score, everybody in the match with
 * what they did so far, what you carry, and the song that plays. The other players' health is not here (section 26).
 */
import { h, icon, headImg, botTag } from '../core/dom.ts';
import { MODES } from '../../../shared/src/config/modes.ts';
import type { Duel } from '../../../shared/src/sim/duel.ts';
import { kitLine } from '../game/inventory.ts';
import { TEAM_HEX, teamName } from '../game/teams.ts';
import { nowPlaying } from './music-box.ts';
import { tierTag } from '../game/tier-art.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';

interface Man { nick: string; skin: string; bot: boolean; connected: boolean; t?: string }
export interface MatchSide { duel: Duel; who: Man[]; me: number; crowd: boolean; mate(i: number): boolean; ping: number; pings?: number[] }

const HEX = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const num = (label: string, v: string | number) => h('span', { class: 'pmn' }, h('b', { class: 'num' }, String(v)), label);

/** What the match looks like right now. Drawn again every second while the menu is open: online it goes on. */
export function matchCard(host: MatchSide, online: boolean, rules: string[], ranked = false): HTMLElement {
  const box = h('div', { class: 'pmatch' });
  let was = '';
  const heads = host.who.map((w) => headImg(w.skin, 0, 'hh'));
  const tier = (i: number) => { const w = host.who[i]!, t = tierFor(w.t, host.duel.kits[i] ?? '', ranked && host.crowd); return w.bot || (t < 0 && !ranked) ? null : tierTag(t); };
  const draw = () => {
    const d = host.duel, goal = MODES[d.mode].goal, last = d.mode === 'last', acc = (i: number) => (d.stats[i]!.swings ? Math.round((d.stats[i]!.hits / d.stats[i]!.swings) * 100) : 0);
    const color = (i: number) => (goal ? HEX(TEAM_HEX[d.sides[i]!]!) : i === host.me || host.mate(i) ? 'var(--you)' : 'var(--them)');
    const key = JSON.stringify([d.score, d.round, d.stats.map((s) => [s.hits, s.swings, Math.round(s.damageDealt), s.kills]), d.players.map((p) => p.alive), host.who.map((w) => w.connected), d.players[host.me]!.inv.map((x) => `${x.id}${x.n}`)]);
    if (key === was) return;
    was = key;
    const parts: (Node | null)[] = [];
    if (!host.crowd) {
      const one = (i: number) => {
        const w = host.who[i]!, s = d.stats[i]!;
        return h('div', { class: `pman${i === host.me ? ' me' : ''}`, style: `--t:${color(i)}` }, heads[i]!,
          h('div', { class: 'pmw' }, h('b', null, i === host.me ? 'You' : w.nick, w.bot ? botTag() : tier(i)), h('span', { class: 'pmns' }, num('hits', s.hits), num('accuracy', `${acc(i)}%`), num('damage', Math.round(s.damageDealt)))));
      };
      const opp = 1 - host.me;
      parts.push(h('div', { class: 'pduel' }, one(host.me), h('div', { class: 'pscore', role: 'img', 'aria-label': `${d.score[host.me]} to ${d.score[opp]}` }, h('span', null, `Round ${d.round}`), h('div', null, h('b', { class: 'num' }, String(d.score[host.me])), h('i', null, ':'), h('b', { class: 'num' }, String(d.score[opp])))), one(opp)));
    } else {
      const order = host.who.map((_, i) => i).sort((a, b) => Number(b === host.me) - Number(a === host.me) || Number(host.mate(b)) - Number(host.mate(a)) || d.sides[a]! - d.sides[b]! || a - b);
      if (!last) parts.push(h('div', { class: 'psides' }, ...d.score.map((n, s) => (d.sides.includes(s) ? h('span', { class: s === d.sides[host.me] ? 'mine' : '', style: `--t:${goal ? HEX(TEAM_HEX[s]!) : s === d.sides[host.me] ? 'var(--you)' : 'var(--them)'}` }, h('b', { class: 'num' }, String(n)), goal ? teamName(s) : s === d.sides[host.me] ? 'Your team' : 'Other team') : null)).filter((x) => !!x)));
      parts.push(h('div', { class: 'pmen' }, ...order.map((i) => {
        const w = host.who[i]!, s = d.stats[i]!, up = d.players[i]!.alive;
        return h('div', { class: `pman row${i === host.me ? ' me' : ''}${up ? '' : ' down'}`, style: `--t:${color(i)}` }, heads[i]!, h('b', null, i === host.me ? 'You' : w.nick, w.bot ? botTag() : tier(i)), h('span', { class: 'pmns' }, num('knockouts', s.kills), num('hits', s.hits)));
      })));
    }
    const p = d.players[host.me]!, k = d.kitOf(host.me);
    parts.push(h('div', { class: 'pkit' }, h('div', { class: 'pmh' }, icon('chest', 's'), `You carry: ${k.name}`),
      kitLine({ ...k, hotbar: p.inv.map((x) => (x.id && x.n > 0 ? [x.id, x.n] : null)), offhand: p.off.id && p.off.n > 0 ? [p.off.id, p.off.n] : null, arrows: p.arrows, armor: p.armor })));
    if (rules.length) parts.push(h('div', { class: 'prules' }, ...rules.map((r) => h('span', { class: 'prule' }, r))));
    box.replaceChildren(...parts.filter((x) => !!x));
  };
  draw();
  if (online) { const t = setInterval(() => (box.isConnected ? draw() : clearInterval(t)), 1000); }
  return box;
}

/** The big buttons down the side, and the music under them. */
export function pauseSide(...buttons: (Node | null)[]): HTMLElement {
  return h('div', { class: 'pside' }, ...buttons, nowPlaying(true));
}
