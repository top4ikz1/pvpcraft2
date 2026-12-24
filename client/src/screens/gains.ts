/**
 * What a match gave, on every result screen (spec sections 20, 24, 36; the approved result mockup): how far it moved the tier,
 * coins, experience with the level bar, season points and the quests it moved. The place is there from the start, so nothing
 * you are about to click jumps when the server's answer arrives. A tier reached for the first time gets a scene of its own;
 * a click, a key or three seconds end it, and every button under it works the whole time.
 */
import { clear, h, icon } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { menusMove } from '../core/count.ts';
import { progress } from '../net/progress.ts';
import { crest, howFar, ladderName, tierBar, tierName, TIER_COLOR } from '../game/tier-art.ts';
import { comma } from './purse.ts';
import { picOf } from './quest-list.ts';
import { questText, questDef } from '../../../shared/src/progress/quests.ts';
import { levelOf } from '../../../shared/src/progress/coins.ts';
import { RANKS, tierFor, isRankedKit, type Ladder, type RankMove } from '../../../shared/src/progress/ranks.ts';
import type { Gains } from '../../../shared/src/progress/engine.ts';

const later = (f: () => void, ms: number) => setTimeout(f, menusMove() ? ms : 0);

/** The tier part of the banner: before the server answered, the tier as it was. */
export function rankBox(kit: string, team: boolean, code: string | undefined): { el: HTMLElement; show(m: RankMove): void } {
  const ladder: Ladder = team ? 'team' : isRankedKit(kit) ? kit : 'sword', was = tierFor(code, kit, team);
  const el = h('div', { class: 'rrank' });
  const fill = (t: number, head: Node, bar: HTMLElement, line: string) => {
    clear(el);
    el.append(crest(t, 44), h('div', { class: 'rrt' }, head, bar, h('span', { class: 'rrl' }, line)));
  };
  const x = progress.mine?.tiers[ladder];
  fill(was, h('b', null, was < 0 ? 'Placement' : tierName(was)), tierBar(x), 'Counting');
  const show = (m: RankMove) => {
    const a = m.after, b = m.before, dead = m.same || m.by === 0;
    if (a.tier < 0) {
      fill(-1, h('b', null, `Placement match ${m.placed ?? 1} of ${RANKS.placements}`), tierBar({ tier: -1, peak: -1, f: a.f, n: m.placed ?? 1, wins: 0, guard: 0 }), m.placed! >= RANKS.placements - 1 ? 'One more, and you have a tier' : `Your tier in ${ladderName(ladder)} comes after ${RANKS.placements}`);
      return;
    }
    const bar = (t: number, f: number) => h('span', { class: 'tbar', style: `--tc:${TIER_COLOR[t]}` }, h('i', { style: `width:${(f * 100).toFixed(1)}%` }));
    const sign = m.by === null || dead ? null : h('em', { class: m.by > 0 ? 'good' : 'bad' }, `${m.by > 0 ? '+' : ''}${m.by}`);
    const line = m.same ? `No change: ${RANKS.pairPerDay} duels a day against the same player count` : b.tier < 0 ? `Your first tier in ${ladderName(ladder)}!` : m.up ? `Promoted to ${tierName(a.tier)}!` : m.down ? `Down to ${tierName(a.tier)}. Win it back.` : m.saved ? `Your new tier is protected: you stay ${tierName(a.tier)}` : howFar({ tier: a.tier, peak: 0, f: a.f, n: 9, wins: 0, guard: 0 });
    const from = b.tier < 0 ? a.tier : b.tier, run = bar(from, b.tier < 0 ? 0 : b.f);
    fill(from, h('b', null, tierName(from), sign), run, line);
    // The bar runs to where it is now; through a new tier it runs out at one end and in at the other.
    later(() => {
      const i = run.firstElementChild as HTMLElement;
      if (a.tier === from) return void (i.style.width = `${(a.f * 100).toFixed(1)}%`);
      i.style.width = m.up ? '100%' : '0%';
      later(() => {
        const next = bar(a.tier, m.up ? 0 : 1);
        fill(a.tier, h('b', null, tierName(a.tier), sign?.cloneNode(true) ?? null), next, line);
        later(() => ((next.firstElementChild as HTMLElement).style.width = `${(a.f * 100).toFixed(1)}%`), 60);
      }, 900);
    }, 250);
  };
  return { el, show };
}

const LESS: Record<NonNullable<Gains['less']>, string> = {
  pair: 'You two played a lot today, so it pays less now. Tomorrow it is back to normal.', bots: "Today's coins from bots are all collected. Quests, events and people still pay.",
  idle: 'Nothing for standing still.', short: 'Too short to pay anything.', left: 'Nothing for leaving early.',
};

/** Coins, level, season points and quests in one card that never changes its height much. */
export function gainCard(): { el: HTMLElement; show(g: Gains): void; none(why: string): void } {
  const el = h('div', { class: 'card gains' }, h('span', { class: 'muted small gwait' }, 'Counting what it gave you'));
  const show = (g: Gains) => {
    clear(el);
    const coins = g.coins.reduce((n, c) => n + c.n, 0), was = levelOf(g.xpWas), now = levelOf(g.xpNow), up = now.level - was.level;
    const lv = h('b', { class: 'lvtag big' }, String(was.level)), bar = h('i', { style: `width:${((was.into / was.need) * 100).toFixed(1)}%` });
    const amount = h('b', { class: 'num' }, `+${comma(coins)}`);
    const chips = h('div', { class: 'gchips' },
      h('span', { class: 'gchip c', title: g.coins.map((c) => `${c.why}: ${c.n}`).join('\n') || 'No coins this time' }, icon('coin'), amount, h('span', null, 'coins')),
      h('span', { class: 'gchip s', title: 'Season points: the weekly race and the season rewards' }, icon('star'), h('b', { class: 'num' }, `+${g.sp}`), h('span', null, 'season')),
      h('span', { class: 'gchip x' }, lv, h('span', { class: 'xpbar' }, bar), h('b', { class: 'num' }, `+${g.xp} XP`)));
    el.append(chips);
    // Where the coins came from, when it was more than the match itself.
    const why = g.coins.filter((c) => !['Victory', 'Played'].includes(c.why));
    if (g.less || why.length) el.append(h('div', { class: 'gwhy' }, ...(g.less ? [h('span', { class: 'muted' }, LESS[g.less])] : []), ...why.slice(0, 4).map((c) => h('span', { class: 'gline' }, c.why, h('b', null, `+${c.n}`)))));
    const quests = [...g.quests].sort((a, b) => Number(b.done) - Number(a.done) || b.have / b.n - a.have / a.n).slice(0, 3);
    if (quests.length) {
      el.append(h('div', { class: 'gquests' }, ...quests.map((q) => {
        const f = h('i', { style: `width:${((q.was / q.n) * 100).toFixed(1)}%` });
        later(() => (f.style.width = `${((q.have / q.n) * 100).toFixed(1)}%`), 350);
        return h('span', { class: `gquest${q.done ? ' done' : ''}${q.week ? ' week' : ''}` }, q.done ? icon('check') : picOf(questDef(q.id)?.icon ?? 'star'), h('span', { class: 'gqt' }, h('span', null, questText(q)), h('span', { class: 'qb' }, f)), h('b', { class: 'num' }, `${Math.floor(q.have)}/${q.n}`));
      })));
    }
    // The level bar runs up, through a new level when there is one.
    later(() => {
      bar.style.width = up ? '100%' : `${((now.into / now.need) * 100).toFixed(1)}%`;
      if (up) later(() => {
        lv.textContent = String(now.level);
        lv.classList.add('up');
        bar.style.transition = 'none';
        bar.style.width = '0%';
        requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = ''; bar.style.width = `${((now.into / now.need) * 100).toFixed(1)}%`; }));
      }, 850);
    }, 300);
  };
  return { el, show, none: (why) => { clear(el); el.append(h('span', { class: 'muted small gwait' }, why)); } };
}

/** The scene for a tier reached for the first time (section 24: rank-up sequences). */
export function rankUp(m: RankMove): void {
  if (!m.peak || m.after.tier < 0) return;
  const t = m.after.tier, first = m.before.tier < 0, color = TIER_COLOR[t]!;
  const bits = menusMove() ? Array.from({ length: 26 }, (_, i) => h('i', { style: `--a:${Math.round((i / 26) * 360)}deg;--d:${120 + ((i * 53) % 130)}px;--s:${5 + (i % 4) * 2}px;--w:${(i % 5) * 40}ms` })) : [];
  const el = h('div', { class: 'rkup', role: 'status', style: `--tc:${color}` }, h('div', { class: 'rkbox' }, h('div', { class: 'rkbits', 'aria-hidden': 'true' }, ...bits), crest(t, 132), h('b', { class: 'rkw' }, first ? 'YOUR FIRST TIER' : 'TIER UP'), h('span', { class: 'rkn' }, `${tierName(t)} in ${ladderName(m.ladder)}`), h('span', { class: 'rks' }, 'A new badge and more are in your collection')));
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    removeEventListener('keydown', end, true);
    removeEventListener('pointerdown', end, true);
    el.classList.add('out');
    setTimeout(() => el.remove(), 200);
  };
  document.body.append(el);
  sound.play('victory', 'ui', { vol: 0.75 });
  setTimeout(end, 3000);
  setTimeout(() => {
    if (over) return;
    addEventListener('keydown', end, true);
    addEventListener('pointerdown', end, true);
  }, 250);
}

/** Wait for what this match gave and show it: it comes by itself, and is asked for again when it does not. */
export function watchGains(match: string | undefined, gone: () => boolean, show: (g: Gains) => void, never: () => void): () => void {
  if (!match) return () => undefined;
  let done = false;
  const look = () => {
    const g = done || gone() ? undefined : progress.gainsOf(match);
    if (!g) return;
    done = true;
    show(g);
  };
  const off = progress.on(look), ask = [1500, 3500, 7000].map((ms) => setTimeout(() => !done && !gone() && void progress.load(match), ms)), end = setTimeout(() => { if (!done && !gone()) never(); }, 10_000);
  look();
  return () => {
    off();
    clearTimeout(end);
    ask.forEach(clearTimeout);
  };
}
