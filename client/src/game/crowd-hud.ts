/**
 * The part of the display that only a match of more than two has (spec sections 13, 14, 21, 26): who is still standing, my
 * team mates' hearts, who knocked out whom, the closing ring, and what I see once I am out. Names and hearts over heads
 * belong to the usual display (hud.ts) and hide behind blocks: nothing here tells where anybody is.
 */
import { h, clear, botTag, headImg, icon, kbd } from '../core/dom.ts';
import { settings } from '../core/settings.ts';
import { heartRow } from './hud-art.ts';
import type { Host } from './hosts.ts';
import type { DuelEvent } from '../../../shared/src/sim/duel.ts';
import { ITEMS, type ItemId } from '../../../shared/src/config/game.ts';
import { teamIcon, teamName } from './teams.ts';
import { sound } from '../core/sound.ts';

const FEED_MS = 6500, FEED_MAX = 5;
/** The picture for what somebody was knocked out with. */
const picOf = (cause: string, weapon: string): HTMLElement => {
  const id = (Object.keys(ITEMS) as ItemId[]).find((k) => ITEMS[k].name === weapon);
  if (cause === 'hit' && id) return h('img', { class: 'ico s px', src: `/assets/items/${ITEMS[id].sprite}.png`, alt: weapon });
  return icon(cause === 'blast' ? 'crystal' : cause === 'ring' ? 'target' : cause === 'hit' ? 'swords' : cause === 'lava' ? 'fire' : 'undo', 's');
};
const HOW: Record<string, string> = { void: 'fell off', fall: 'fell too far', lava: 'burned in lava', ring: 'stayed outside the ring', blast: 'was caught in a blast', hit: 'is out' };

export class CrowdHud {
  private roster = h('div', { class: 'croster', role: 'group', 'aria-label': 'Players still in this round' });
  private ringEl = h('div', { class: 'cring', role: 'status' });
  private mates = h('div', { class: 'cmates' });
  private feed = h('div', { class: 'cfeed', role: 'log', 'aria-live': 'polite', 'aria-label': 'Knockouts' });
  private warn = h('div', { class: 'cwarn', role: 'alert' }, h('i', { class: 'arr' }), h('b', null, 'GET BACK INSIDE'), h('span', null, 'You lose health out here'));
  private edge = h('div', { class: 'cedge' });
  private outEl = h('div', { class: 'cout', role: 'status' });
  private chips: HTMLElement[] = [];
  private mate: { i: number; el: HTMLElement; hearts: HTMLElement; key: string }[] = [];
  private last: Record<string, string> = {};
  private lastBeep = 0;

  /** `watching`: nobody here is me. `ringOnly`: a duel whose rules let the arena shrink shows the ring and no more. */
  constructor(private root: HTMLElement, private host: Host, private watching = false, ringOnly = false) {
    if (ringOnly) {
      root.append(this.ringEl, this.edge, this.warn);
      return;
    }
    root.classList.add('crowd');
    root.dataset['mode'] = host.duel.mode;
    root.append(this.roster, this.ringEl, this.mates, this.feed, this.edge, this.warn, this.outEl);
    this.who();
  }
  private set(k: string, v: string): boolean {
    if (this.last[k] === v) return false;
    this.last[k] = v;
    return true;
  }
  /** Blue for my side (watching: the first), red for the other; everybody else in last one standing is red. */
  private side(i: number): string {
    if (this.host.duel.goal) return `t${this.host.duel.sides[i]}`;
    return this.watching ? (this.host.duel.sides[i] === 0 || !this.host.team ? 's0' : 's1') : this.host.mate(i) ? 's0' : 's1';
  }

  /** Names and skins, when the match starts or somebody is replaced. */
  who(): void {
    const { host } = this, n = host.who.length;
    clear(this.roster);
    this.last = {};
    const chip = (i: number) => {
      const w = host.who[i]!;
      return (this.chips[i] = h('span', { class: `cchip ${this.side(i)}${i === host.me && !this.watching ? ' me' : ''}`, title: w.nick, 'data-i': i }, headImg(w.skin, 0, 'hh')));
    };
    const all = Array.from({ length: n }, (_, i) => i), first = this.watching ? 0 : host.duel.sides[host.me]!;
    if (host.duel.goal) {
      // Up to four teams, mine first.
      const teams = Array.from({ length: Math.max(...host.duel.sides) + 1 }, (_, s) => s).sort((a, b) => Number(b === first) - Number(a === first));
      teams.forEach((s, k) => this.roster.append(...(k && teams.length === 2 ? [h('i', { class: 'cvs' }, 'VS')] : []), h('div', { class: 'cside' }, ...all.filter((i) => host.duel.sides[i] === s).map(chip))));
    } else if (host.team) {
      this.roster.append(h('div', { class: 'cside' }, ...all.filter((i) => host.duel.sides[i] === first).map(chip)), h('i', { class: 'cvs' }, 'VS'), h('div', { class: 'cside' }, ...all.filter((i) => host.duel.sides[i] !== first).map(chip)));
    } else this.roster.append(h('div', { class: 'cside' }, ...all.map(chip)), h('b', { class: 'cleft' }));
    clear(this.mates);
    this.mate = this.watching || !host.team ? [] : all.filter((i) => i !== host.me && host.mate(i)).map((i) => {
      const w = host.who[i]!, hearts = h('div', { class: 'ohearts', role: 'img' });
      const el = h('div', { class: 'cmate' }, headImg(w.skin, 0, 'hh'), h('span', { class: 'cmtx' }, h('span', { class: 'nm' }, w.nick, w.bot ? botTag() : null), hearts));
      this.mates.append(el);
      return { i, el, hearts, key: '' };
    });
  }

  /** A knockout: "Kestrel, sword, Bramble", or what else happened to them. */
  event(e: DuelEvent): void {
    if (e.t === 'phase' && e.phase === 'countdown') clear(this.feed);
    const name = (i: number) => h('b', { class: `${this.side(i)}${i === this.host.me && !this.watching ? ' me' : ''}` }, this.host.who[i]!.nick);
    const team = (s: number) => h('b', { class: `t${s}` }, teamName(s)), mark = (pic: 'bed' | 'flag', s: number) => h('span', { class: `cpic t${s}` }, icon(teamIcon(pic, s), 's'));
    let row: HTMLElement;
    if (e.t === 'death') {
      row = h('div', { class: 'cko' }, ...(e.by >= 0 && e.by !== e.p ? [name(e.by), picOf(e.cause, e.weapon), name(e.p)] : [picOf(e.cause, e.weapon), name(e.p), h('span', null, HOW[e.cause] ?? 'is out')]), e.final ? h('em', { class: 'cfin' }, 'OUT') : null);
      if (!this.watching && (e.by === this.host.me || e.p === this.host.me)) row.classList.add('mine');
    } else if (e.t === 'flag' && (e.what === 'taken' || e.what === 'returned' || e.what === 'captured') && e.p >= 0) {
      row = h('div', { class: 'cko big' }, name(e.p), mark('flag', e.side), h('span', null, e.what === 'taken' ? 'took the flag of' : e.what === 'returned' ? 'brought back the flag of' : 'scored with the flag of'), team(e.side));
    } else if (e.t === 'bed') row = h('div', { class: 'cko big' }, ...(e.by >= 0 ? [name(e.by), mark('bed', e.side), h('span', null, 'broke the bed of')] : [mark('bed', e.side), h('span', null, 'The bed is gone of')]), team(e.side));
    else return;
    this.feed.append(row);
    while (this.feed.children.length > FEED_MAX) this.feed.firstElementChild!.remove();
    setTimeout(() => row.classList.add('old'), FEED_MS);
    setTimeout(() => row.remove(), FEED_MS + 600);
  }

  /** Per frame; touches the page only when something changed. `look`: where I look (for the arrow back into the ring). */
  frame(look: { x: number; z: number; yaw: number }): void {
    const { host } = this, d = host.duel, ring = d.ring;
    const alive = d.players.map((p) => p.alive);
    if (this.set('alive', `${alive}${d.goal?.back.map((b) => b < 0)}`)) {
      alive.forEach((a, i) => {
        // Where you come back, a knockout is only a pause: no cross on it.
        const back = d.goal?.back[i] ?? -1;
        this.chips[i]?.classList.toggle('dead', !a && back === -1);
        this.chips[i]?.classList.toggle('wait', !a && back !== -1);
      });
      const left = this.roster.querySelector('.cleft');
      if (left) left.textContent = `${alive.filter(Boolean).length} left`;
    }
    const st = settings.s.hudStyle;
    for (const m of this.mate) {
      const p = d.players[m.i]!, hp = Math.max(0, Math.ceil(p.health)), abs = Math.ceil(p.absorption), key = `${hp}:${abs}:${st.hearts}:${host.who[m.i]!.connected}`;
      if (m.key === key) continue;
      m.key = key;
      m.hearts.innerHTML = heartRow(hp, abs, st.hearts, st.heartC);
      m.hearts.setAttribute('aria-label', `${host.who[m.i]!.nick}: ${hp} of 20 health`);
      m.el.classList.toggle('dead', hp <= 0);
      m.el.classList.toggle('low', hp > 0 && hp <= 6);
      m.el.classList.toggle('away', !host.who[m.i]!.connected);
    }
    // The ring: when it moves, that it moves, that nothing is safe any more.
    let text = '', kind = '';
    if (ring && d.phase === 'fight') {
      const s = Math.ceil(ring.wait / 20);
      if (ring.closing) { text = 'The ring closes'; kind = 'end'; }
      else if (ring.wait > 0) { if (s <= 30 || !host.team || (d.goal?.late && s <= 60)) { text = `${ring.step ? 'It closes for good' : 'The arena shrinks'} in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; kind = s <= 5 ? 'soon' : 'wait'; } }
      else { text = 'The arena is shrinking'; kind = 'move'; }
    }
    if (this.set('ring', text)) {
      this.ringEl.className = `cring${text ? ' on' : ''} ${kind}`;
      this.ringEl.replaceChildren(...(text ? [icon(kind === 'wait' || kind === 'soon' ? 'clock' : 'target', 's'), text] : []));
      if (kind === 'move' && this.last['rk'] !== 'move') sound.play('count', 'combat', { vol: 0.7, rate: 0.7 });
      this.last['rk'] = kind;
    }
    const mine = d.players[host.me]!, outside = !this.watching && mine.alive && d.phase === 'fight' && d.inside(look) < 0;
    if (this.set('out', String(outside))) {
      this.warn.classList.toggle('on', outside);
      this.edge.classList.toggle('on', outside);
    }
    if (outside) {
      const to = (Math.atan2(-(d.world.sx / 2 - look.x), d.world.sz / 2 - look.z) * 180) / Math.PI;
      (this.warn.firstElementChild as HTMLElement).style.transform = `rotate(${Math.round(to - look.yaw)}deg)`;
      const now = performance.now();
      if (now - this.lastBeep > 1000) {
        this.lastBeep = now;
        sound.play('count', 'combat', { vol: 0.45, rate: 1.4 });
      }
    }
  }

  /** I am out and follow this player; null: I am back in (or nobody is left to follow). */
  following(i: number | null, by = ''): void {
    if (!this.set('follow', i === null ? '' : `${i}:${this.host.who[i]!.nick}:${by}`)) return;
    this.root.classList.toggle('isout', i !== null);
    this.outEl.classList.toggle('on', i !== null);
    if (i === null) return;
    const w = this.host.who[i]!;
    this.outEl.replaceChildren(h('span', { class: 'cot' }, by || "You're out"), h('span', { class: 'cof' }, headImg(w.skin, 0, 'hh'), h('span', null, 'Watching ', h('b', null, w.nick)), w.bot ? botTag() : ''),
      h('span', { class: 'coh' }, kbd('Click'), 'next player'));
  }

  dispose(): void {
    for (const e of [this.roster, this.ringEl, this.mates, this.feed, this.edge, this.warn, this.outEl]) e.remove();
  }
}
