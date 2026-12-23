/**
 * The display of the matches with a goal (stage 7; spec sections 13, 14, 23): the score and the match clock, how both flags
 * stand, which beds still stand and who is left, your money and what your team has bought, the count until you are back,
 * and the news in the middle of the screen. It fills the usual score panel (hud.ts), so the HUD editor moves it like any
 * other. Every team is shown in the color of its base with its name beside it.
 */
import { h, icon, kbd, fmtTime } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { FLAGS, MODES } from '../../../shared/src/config/modes.ts';
import { BED_CLOCK, MONEY, MONEY_NAMES, WARES } from '../../../shared/src/config/bedwars.ts';
import type { DuelEvent } from '../../../shared/src/sim/duel.ts';
import type { FlagState } from '../../../shared/src/sim/goal.ts';
import type { Host } from './hosts.ts';
import { teamIcon, teamName } from './teams.ts';

const secs = (ticks: number) => Math.max(0, Math.ceil(ticks / 20));

/** The panel at the top: both scores with the clock between them, or a tile for every team's bed. Also while watching. */
export class GoalTop {
  readonly clock = h('b', { class: 'gclock num' });
  readonly line = h('span', { class: 'gline' });
  readonly el: HTMLElement[];
  private pts: HTMLElement[] = [];
  private tiles: { el: HTMLElement; st: HTMLElement; side: number }[] = [];
  private last = '';

  /** `mine`: my side, -1 when watching. */
  constructor(private host: Host, private mine: number) {
    const teams = host.duel.score.length, order = Array.from({ length: teams }, (_, s) => s).sort((a, b) => Number(b === mine) - Number(a === mine));
    const mid = h('div', { class: 'gmid' }, this.clock, this.line);
    if (host.flags) {
      const half = (s: number, right: boolean) => {
        const n = (this.pts[s] = h('span', { class: 'pts num' })), nm = h('span', { class: 'small' }, teamName(s), s === mine ? h('em', null, 'You') : null);
        return h('div', { class: `gt t${s}` }, ...(right ? [nm, n] : [n, nm]));
      };
      this.el = [half(order[0]!, false), mid, half(order[1]!, true)];
    } else {
      const tile = (s: number) => {
        const st = h('span', { class: 'gst' }), el = h('div', { class: `gt bedt t${s}${s === mine ? ' own' : ''}`, 'data-team': s }, st, h('span', { class: 'small' }, teamName(s), s === mine ? h('em', null, 'You') : null));
        this.tiles.push({ el, st, side: s });
        return el;
      };
      const cut = Math.ceil(teams / 2);
      this.el = [...order.slice(0, cut).map(tile), mid, ...order.slice(cut).map(tile)];
    }
  }

  frame(): void {
    const d = this.host.duel, g = d.goal!, beds = this.host.beds, on = d.phase === 'fight' || d.phase === 'countdown';
    const left = d.phase === 'countdown' ? MODES[d.mode].time! : on ? Math.max(0, d.phaseTicks) : 0;
    // How many of a team can still be knocked out.
    const alive = beds ? this.tiles.map((t) => d.sides.filter((s, i) => s === t.side && g.back[i] !== -1).length) : [];
    let line: string;
    if (beds) {
      const c = BED_CLOCK[beds.kind], until = left - (c.end - c.sudden);
      line = g.late ? 'Sudden death: no beds' : `Beds go in ${fmtTime(Math.ceil(until / 20))}`;
    } else line = g.late ? 'Overtime: next flag wins' : `First to ${d.rules.firstTo}`;
    const key = `${on ? Math.ceil(left / 20) : -1}|${line}|${d.score}|${beds?.beds}|${alive}`;
    if (key === this.last) return;
    this.last = key;
    this.clock.textContent = on ? fmtTime(Math.ceil(left / 20)) : '';
    this.clock.classList.toggle('low', on && left < 600);
    this.line.textContent = line;
    this.line.classList.toggle('late', g.late);
    this.pts.forEach((p, s) => { p.textContent = String(d.score[s]); });
    this.tiles.forEach((t, k) => {
      const bed = beds!.beds[t.side], n = alive[k]!;
      t.st.replaceChildren(...(bed ? [icon(teamIcon('bed', t.side))] : n ? [icon('people', 's'), h('b', { class: 'num' }, String(n))] : [h('i', { class: 'gx' })]));
      t.el.classList.toggle('nobed', !bed && n > 0);
      t.el.classList.toggle('out', !n);
      t.el.title = `${teamName(t.side)}: ${bed ? 'the bed stands' : n ? `no bed, ${n} left` : 'out'}`;
    });
  }
}

/** Everything else, in a match I play in. */
export class GoalHud {
  readonly top: GoalTop;
  private flagsEl = h('div', { class: 'gflags' });
  private purse = h('div', { class: 'gpurse', role: 'status', 'aria-label': 'Your money' });
  private ups = h('div', { class: 'gups' });
  private hint = h('div', { class: 'gshopk' });
  private carry = h('div', { class: 'gcarry', role: 'status' });
  private news = h('div', { class: 'gann', role: 'status', 'aria-live': 'polite' });
  private newsTimer: ReturnType<typeof setTimeout> | null = null;
  private backEl = h('div', { class: 'gback', role: 'status' }, h('span', { class: 'gb1' }), h('b', { class: 'num' }), h('span', { class: 'gb2' }));
  private last: Record<string, string> = {};
  private coin: Record<string, HTMLElement> = {};
  private had = '';

  constructor(private root: HTMLElement, score: HTMLElement, private host: Host) {
    this.top = new GoalTop(host, host.duel.sides[host.me]!);
    root.classList.add('goal', host.beds ? 'beds' : 'flags');
    score.classList.add('gscore');
    score.replaceChildren(...this.top.el);
    root.append(this.flagsEl, this.carry, this.news, this.backEl);
    if (host.beds) {
      for (const m of MONEY) this.purse.append(h('span', { class: `gm ${m}`, title: MONEY_NAMES[m] }, icon(m), (this.coin[m] = h('b', { class: 'num' }, '0'))));
      root.append(h('div', { class: 'gbox' }, this.ups, this.purse, this.hint));
    } else root.append(h('div', { class: 'gbox' }, this.hint));
  }
  private set(k: string, v: string): boolean {
    if (this.last[k] === v) return false;
    this.last[k] = v;
    return true;
  }
  private get side(): number {
    return this.host.duel.sides[this.host.me]!;
  }
  private name(i: number): string {
    return i === this.host.me ? 'You' : this.host.who[i]?.nick ?? 'Somebody';
  }

  /** News in the middle of the screen: `good` for us, `bad` for us, or neither. */
  say(text: string, tone: '' | 'good' | 'bad' = '', pic = '', side = -1): void {
    this.news.className = `gann on ${tone}${side >= 0 ? ` t${side}` : ''}`;
    this.news.replaceChildren(...(pic ? [h('span', { class: 'itile' }, icon(pic === 'bed' || pic === 'flag' ? teamIcon(pic, side) : pic))] : []), h('b', null, text));
    if (this.newsTimer) clearTimeout(this.newsTimer);
    this.newsTimer = setTimeout(() => this.news.classList.remove('on'), 2600);
  }

  /** Something bigger is said right now. */
  quiet(): void {
    this.news.classList.remove('on');
  }

  /** What happened to a flag, a bed or a trap, in words and with a sound. */
  event(e: DuelEvent): void {
    const { me } = this.host, mine = this.side;
    if (e.t === 'flag') {
      const ours = e.side === mine, who = e.p >= 0 ? this.name(e.p) : '';
      if (e.what === 'taken') {
        this.say(ours ? `${who} has your flag!` : e.p === me ? `You have the ${teamName(e.side)} flag` : `${who} has the ${teamName(e.side)} flag`, ours ? 'bad' : 'good', 'flag', e.side);
        sound.play(ours ? 'ui-error' : 'ui-open', 'combat', { vol: 0.9 });
      } else if (e.what === 'dropped') this.say(ours ? 'Your flag is on the ground' : `The ${teamName(e.side)} flag is on the ground`, ours ? 'good' : 'bad', 'flag', e.side);
      else if (e.what === 'returned') {
        this.say(ours ? `${who === 'You' ? 'You brought' : `${who} brought`} your flag back` : `The ${teamName(e.side)} flag is back home`, ours ? 'good' : 'bad', 'flag', e.side);
        sound.play('ui-toggle', 'combat', { vol: 0.8 });
      } else if (e.what === 'home' && e.p === -1) this.say(ours ? 'Your flag is home again' : `The ${teamName(e.side)} flag is back home`, '', 'flag', e.side);
    } else if (e.t === 'trap') {
      if (e.p === me) {
        this.say(e.kind === 'slow' ? 'A trap! You walk slowly for 4 s' : 'You set off their alarm', 'bad', 'trap', e.side);
        sound.play('ui-error', 'combat', { vol: 0.9 });
      } else if (e.side === mine) {
        this.say(`${this.host.who[e.p]!.nick} is at your base!`, 'bad', 'bell', this.host.duel.sides[e.p]!);
        sound.play('match-found', 'combat', { vol: 1, rate: 1.25 });
      }
    } else if (e.t === 'bought' && e.p !== me) {
      const w = WARES.find((x) => x.id === e.id);
      if (w && w.group !== 'gear') this.say(`${this.name(e.p)} bought ${w.name}`, 'good', w.group === 'trap' ? 'trap' : 'star', mine);
    }
  }

  private flag(f: FlagState, side: number): HTMLElement {
    const ours = side === this.side, who = f.at >= 0 ? this.name(f.at) : '';
    const text = f.at === -1 ? (ours ? 'Your flag is home' : 'Their flag is home') : f.at === -2 ? `${ours ? 'Yours' : 'Theirs'} is on the ground, ${secs(f.wait)} s` : ours ? `${who} has your flag` : `${who === 'You' ? 'You have' : `${who} has`} their flag`;
    return h('span', { class: `gflag t${side}${f.at === -1 ? '' : ours ? ' bad' : ' good'}` }, icon(teamIcon('flag', side), 's'), text);
  }

  /** Per frame; touches the page only when something changed. `by`: who knocked me out, while I wait. */
  frame(by: string, open: boolean): void {
    this.top.frame();
    const { host } = this, { duel: d, me, flags, beds } = host, g = d.goal!, mine = this.side, fight = d.phase === 'fight', k = settings.s.keys;
    if (flags) {
      const order = [mine, 1 - mine], key = order.map((s) => { const f = flags.flags[s]!; return `${f.at}:${f.at === -2 ? secs(f.wait) : ''}:${f.at >= 0 ? host.who[f.at]!.nick : ''}`; }).join('|');
      if (this.set('flags', key)) this.flagsEl.replaceChildren(...order.map((s) => this.flag(flags.flags[s]!, s)));
      const has = flags.carries(me), away = flags.flags[mine]!.at !== -1 && !g.late;
      if (this.set('carry', `${has}:${away}`)) {
        this.carry.classList.toggle('on', has >= 0);
        if (has >= 0) this.carry.replaceChildren(icon(teamIcon('flag', has)), h('span', null, h('b', null, away ? 'Get your own flag home first' : 'Bring it to your stand'), h('i', null, `You walk ${Math.round((1 - FLAGS.slow) * 100)}% slower, without wind charges`)));
      }
    }
    if (beds) {
      const w = beds.purse[me]!, now = MONEY.map((m) => w[m]).join();
      if (this.set('money', now)) {
        const was = this.had.split(',').map(Number);
        MONEY.forEach((m, i) => {
          const el = this.coin[m]!;
          el.textContent = String(w[m]);
          el.parentElement!.classList.toggle('none', !w[m]);
          if (this.had && w[m] > was[i]! && m !== 'iron') {
            el.parentElement!.classList.remove('up');
            void el.offsetWidth;
            el.parentElement!.classList.add('up');
          }
        });
        this.had = now;
      }
      const u = beds.team[mine]!, list: [string, string, number][] = [['gold', 'Faster money', u.money], ['swords', 'Sharper swords', u.sharp], ['tunic', 'Stronger armor', u.guard], ['heart', 'Healing base', u.heal], ['bell', 'Alarm set', u.alarm], ['trap', 'Slow trap set', u.slow]];
      if (this.set('ups', JSON.stringify(u))) this.ups.replaceChildren(...list.filter((x) => x[2]).map(([pic, name, n]) => h('span', { title: name }, icon(pic, 's'), n > 1 ? h('b', null, String(n)) : null)));
    }
    const can = !open && (beds ? beds.canShop(me) : g.back[me]! > 0 || d.phase === 'countdown');
    if (this.set('hint', `${can}:${keyName(k.shop)}`)) {
      this.hint.classList.toggle('on', can);
      this.hint.replaceChildren(kbd(keyName(k.shop)), beds ? 'Shop' : 'Change kit');
    }
    const wait = fight ? g.back[me]! : 0, out = wait === -1;
    if (this.set('back', `${wait > 0 ? secs(wait) : wait}:${by}`)) {
      this.backEl.classList.toggle('on', wait !== 0);
      this.backEl.classList.toggle('gone', out);
      const [a, b, c] = [...this.backEl.children] as HTMLElement[];
      const plain = !by || by === "You're out";
      a!.textContent = plain ? '' : by;
      a!.hidden = plain;
      b!.textContent = out ? 'YOU ARE OUT' : String(secs(wait));
      c!.replaceChildren(...(out ? ['Your bed is gone. You can watch, or leave with ', kbd('Esc'), ': it still counts'] : ['seconds until you are back']));
    }
  }

  dispose(): void {
    if (this.newsTimer) clearTimeout(this.newsTimer);
  }
}
