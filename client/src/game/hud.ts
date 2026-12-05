/**
 * The fair match display (sections 23, 26), built from the approved HUD mockup: score and round with pips and the
 * round timer, the opponent's name and health, ping, crosshair with the charge bar, hit marker, combo counter,
 * Minecraft hearts, and the hotbar with each slot's key. Banners for the countdown, rounds and the result, the death
 * recap, a Tab scoreboard, and notices when someone's connection drops. Every part follows its HUD setting.
 */
import { h, clear, botTag, kbd, fmtTime, item, append } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { KITS, DUEL, BODY } from '../../../shared/src/config/game.ts';
import type { Duel, RoundRecap } from '../../../shared/src/sim/duel.ts';
import type { Who } from './hosts.ts';

const HEART = '1,0 3,0 3,1 4,1 4,0 6,0 6,1 7,1 7,3 6,3 6,4 5,4 5,5 4,5 4,6 3,6 3,5 2,5 2,4 1,4 1,3 0,3 0,1 1,1';
const HALF = '1,0 3,0 3,1 3.5,1 3.5,6 3,6 3,5 2,5 2,4 1,4 1,3 0,3 0,1 1,1';

function heartSvg(kind: 'full' | 'half' | 'empty'): string {
  const bg = kind === 'full' ? '#ff4655' : '#3a1418';
  const fill = kind === 'half' ? `<polygon points="${HALF}" fill="#ff4655"/>` : '';
  const shine = kind === 'full' ? '<rect x="1" y="1" width="1" height="1" fill="#ffb1b7"/>' : '';
  return `<svg viewBox="-1 -1 9 8" aria-hidden="true"><polygon points="${HEART}" fill="${bg}" stroke="#1a0608" stroke-width="1" stroke-linejoin="miter" paint-order="stroke"/>${fill}${shine}</svg>`;
}

export class Hud {
  readonly root: HTMLElement;
  private youPts = h('span', { class: 'pts num' });
  private themPts = h('span', { class: 'pts num' });
  private roundTxt = h('span', { class: 'small rt' });
  private pips = h('div', { class: 'pips' });
  private targetName = h('span', { class: 'tn' });
  private targetBar = h('i');
  private targetHp = h('span', { class: 'num' });
  private pingEl = h('div', { class: 'ping' });
  private chargeEl = h('div', { class: 'charge' });
  private chargeFill = h('i');
  private hitm = h('div', { class: 'hitm' });
  private comboEl = h('div', { class: 'combo' });
  private hearts = h('div', { class: 'hearts', role: 'img' });
  private bar6 = h('div', { class: 'bar6' });
  private plateEl = h('div', { class: 'plate' });
  private plateBar = h('i');
  /** Spawn protection (section 13): shown on my screen and on the opponent's name plate while it lasts. */
  private protEl = h('div', { class: 'prot', role: 'status' }, 'Spawn protection: ends when you attack');
  private bannerEl = h('div', { class: 'hbanner', role: 'status', 'aria-live': 'polite' });
  private recapEl = h('div', { class: 'recap' });
  private noticeEl = h('div', { class: 'notice', role: 'status' });
  private boardEl = h('div', { class: 'board' });
  private vig = h('div', { class: 'vig' });
  private last: Record<string, string | number | boolean> = {};
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private hitmTimer: ReturnType<typeof setTimeout> | null = null;
  private comboTimer: ReturnType<typeof setTimeout> | null = null;
  roundStartTick = 0;
  private unsub: () => void;

  constructor(parent: HTMLElement, private who: [Who, Who], private me: number, private online: boolean) {
    const opp = 1 - me;
    this.root = h('div', { class: 'hud', 'aria-label': 'Match display' },
      h('div', { class: 'score' },
        h('div', { class: 'you' }, this.youPts, h('span', { class: 'small' }, 'You')),
        h('div', { class: 'mid' }, this.roundTxt, this.pips),
        h('div', { class: 'them' }, h('span', { class: 'small nm' }, who[opp]!.nick), this.themPts)),
      h('div', { class: 'target' }, this.targetName, h('div', { class: 'bar' }, this.targetBar), this.targetHp),
      this.pingEl,
      h('div', { class: 'cross' }), this.hitm, this.chargeEl, this.protEl, this.comboEl,
      h('div', { class: 'bottom' }, this.hearts, this.bar6),
      this.plateEl, this.vig, this.bannerEl, this.recapEl, this.noticeEl, this.boardEl);
    this.chargeEl.append(this.chargeFill);
    this.plateEl.append(h('div', { class: 'ptag' }, 'Protected'), h('div', { class: 'nm' }, who[opp]!.nick, who[opp]!.bot ? botTag() : null), h('div', { class: 'hp' }, this.plateBar));
    this.setWho(who);
    this.drawHotbar(0);
    parent.append(this.root);
    this.applySettings();
    this.unsub = settings.on(() => {
      this.applySettings();
      this.drawHotbar(Number(this.last['slot'] ?? 0));
    });
  }

  setWho(who: [Who, Who]): void {
    this.who = who;
    const opp = 1 - this.me;
    clear(this.targetName);
    append(this.targetName, [who[opp]!.nick, who[opp]!.bot ? ' ' : '', who[opp]!.bot ? botTag() : null]);
    const nm = this.root.querySelector('.score .them .nm');
    if (nm) nm.textContent = who[opp]!.nick;
    const pn = this.plateEl.querySelector('.nm');
    if (pn) {
      clear(pn);
      pn.append(who[opp]!.nick, who[opp]!.bot ? botTag() : '');
    }
  }

  setMe(me: number): void {
    this.me = me;
    this.setWho(this.who);
  }

  private applySettings(): void {
    const s = settings.s;
    this.root.style.opacity = String(s.hudOpacity);
    this.root.style.setProperty('--gui', String(s.guiScale));
    this.pingEl.hidden = !s.hudPing || !this.online;
    this.root.classList.toggle('noflash', s.noFlash);
  }

  private drawHotbar(slot: number): void {
    clear(this.bar6);
    const keys = settings.s.keys;
    KITS.sword.hotbar.forEach((w, i) => {
      const k = keys[`slot${i + 1}` as 'slot1'];
      this.bar6.append(h('div', { class: `slot${i === slot ? ' on' : ''}`, title: w ? 'Diamond Sword' : 'Empty' },
        h('span', { class: 'k' }, k ? keyName(k) : ''), w ? item('sword') : null));
    });
  }

  private set(k: string, v: string | number | boolean): boolean {
    if (this.last[k] === v) return false;
    this.last[k] = v;
    return true;
  }

  /** Per frame; touches the page only when something changed. */
  update(d: Duel, o: { myHealth: number; myAlive: boolean; charge: number; slot: number; oppHealth: number; ping: number; hurt: boolean; myProtected: boolean; oppProtected: boolean }): void {
    const me = this.me, opp = 1 - me;
    if (this.set('mp', o.myProtected)) this.protEl.classList.toggle('on', o.myProtected);
    if (this.set('op', o.oppProtected)) this.plateEl.classList.toggle('prot', o.oppProtected);
    if (this.set('ys', d.score[me]!)) this.youPts.textContent = String(d.score[me]);
    if (this.set('ts', d.score[opp]!)) this.themPts.textContent = String(d.score[opp]);
    const secs = d.phase === 'fight' ? Math.max(0, (d.tick - this.roundStartTick) / 20) : d.phase === 'countdown' ? 0 : -1;
    const rt = `Round ${d.round}${secs >= 0 ? ` · ${fmtTime(secs)}` : ''}`;
    if (this.set('rt', rt)) this.roundTxt.textContent = rt;
    const pipKey = `${d.score[me]}-${d.score[opp]}`;
    if (this.set('pips', pipKey)) {
      clear(this.pips);
      const n = DUEL.roundsToWin;
      for (let i = 0; i < n; i++) this.pips.append(h('i', { class: i < d.score[me]! ? 'b' : '' }));
      this.pips.append(h('span', { class: 'gap' }));
      for (let i = 0; i < n; i++) this.pips.append(h('i', { class: i < d.score[opp]! ? 'r' : '' }));
    }
    const hp = Math.max(0, Math.ceil(o.oppHealth));
    if (this.set('oh', hp)) {
      this.targetHp.textContent = String(hp);
      const w = `${Math.max(0, Math.min(100, (o.oppHealth / BODY.maxHealth) * 100))}%`;
      this.targetBar.style.width = w;
      this.plateBar.style.width = w;
    }
    if (this.online && this.set('ping', o.ping)) {
      clear(this.pingEl);
      this.pingEl.append(h('img', { class: 'ico s', src: '/assets/ui/signal.png', alt: '' }), o.ping ? `${o.ping} ms` : '...');
      this.pingEl.classList.toggle('bad', o.ping > 150);
    }
    // Charge: hidden when full, gold when nearly there (crit and sprint hits need 90%).
    const c = Math.round(o.charge * 40) / 40;
    if (this.set('ch', c)) {
      this.chargeEl.classList.toggle('full', c >= 1);
      this.chargeEl.classList.toggle('ready', c > 0.9);
      this.chargeFill.style.width = `${c * 100}%`;
    }
    const hk = `${Math.ceil(o.myHealth)}:${o.myAlive}`;
    if (this.set('hearts', hk)) {
      const v = Math.max(0, Math.ceil(o.myHealth));
      let html = '';
      for (let i = 0; i < 10; i++) html += heartSvg(v >= (i + 1) * 2 ? 'full' : v === i * 2 + 1 ? 'half' : 'empty');
      this.hearts.innerHTML = `${html}<span class="v num">${v}</span>`;
      this.hearts.setAttribute('aria-label', `Health ${v} of 20`);
      this.hearts.classList.toggle('low', v > 0 && v <= 4);
    }
    if (this.set('slot', o.slot)) this.drawHotbar(o.slot);
    if (this.set('hurt', o.hurt) && o.hurt && !settings.s.noFlash) {
      this.vig.classList.remove('on');
      void this.vig.offsetWidth;
      this.vig.classList.add('on');
    }
  }

  /** Put the name plate over the opponent's head (screen pixels), or hide it. */
  plate(x: number, y: number, visible: boolean): void {
    this.plateEl.style.display = visible ? '' : 'none';
    if (visible) this.plateEl.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
  }

  banner(big: string, sub = '', kind: '' | 'win' | 'lose' | 'count' | 'fight' = '', ms = 1600): void {
    clear(this.bannerEl);
    this.bannerEl.className = `hbanner on${kind ? ` k-${kind}` : ''}`;
    append(this.bannerEl, [h('div', { class: 'big' }, big), sub ? h('div', { class: 'sub' }, sub) : null]);
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    if (ms > 0) this.bannerTimer = setTimeout(() => this.bannerEl.classList.remove('on'), ms);
  }

  hideBanner(): void {
    this.bannerEl.classList.remove('on');
  }

  hitMarker(crit: boolean): void {
    if (!settings.s.hudHitMarker) return;
    this.hitm.className = `hitm on${crit ? ' crit' : ''}`;
    if (this.hitmTimer) clearTimeout(this.hitmTimer);
    this.hitmTimer = setTimeout(() => (this.hitm.className = 'hitm'), 180);
  }

  combo(n: number): void {
    if (!settings.s.hudCombo || n < 2) {
      this.comboEl.classList.remove('on');
      return;
    }
    clear(this.comboEl);
    this.comboEl.append(h('b', { class: 'num' }, String(n)), h('span', null, 'COMBO'));
    this.comboEl.classList.remove('on');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('on');
    if (this.comboTimer) clearTimeout(this.comboTimer);
    this.comboTimer = setTimeout(() => this.comboEl.classList.remove('on'), 2400);
  }

  /** Death recap (section 9): who, with what, damage dealt and taken this round. */
  recap(r: RoundRecap | null, killer: string): void {
    clear(this.recapEl);
    if (!r) {
      this.recapEl.classList.remove('on');
      return;
    }
    const how = r.cause === 'void' ? 'Fell into the void' : r.cause === 'fall' ? 'Fell too far' : `${killer} with a ${r.weapon || 'hit'}`;
    this.recapEl.append(
      h('div', { class: 'h' }, 'You died'),
      h('div', { class: 'row', style: 'gap:8px' }, h('img', { class: 'ico s', src: `/assets/ui/${r.cause === 'hit' ? 'swords' : 'heart'}.png`, alt: '' }), h('span', null, how)),
      h('div', { class: 'kv' },
        h('div', null, h('b', { class: 'num' }, r.dealt.toFixed(1)), h('span', null, 'damage dealt')),
        h('div', null, h('b', { class: 'num' }, r.taken.toFixed(1)), h('span', null, 'damage taken')),
        h('div', null, h('b', { class: 'num' }, String(r.hits)), h('span', null, 'hits landed'))));
    this.recapEl.classList.add('on');
  }

  notice(text: string | null, kind: '' | 'bad' = ''): void {
    if (!text) {
      this.noticeEl.classList.remove('on');
      return;
    }
    if (this.noticeEl.textContent !== text) this.noticeEl.textContent = text;
    this.noticeEl.className = `notice on ${kind}`;
  }

  /** Hold Tab: both players, rounds, hits and damage (section 10). */
  board(show: boolean, d: Duel, ping: number): void {
    this.boardEl.classList.toggle('on', show);
    if (!show) return;
    clear(this.boardEl);
    const rows = [this.me, 1 - this.me].map((i) => {
      const w = this.who[i]!, s = d.stats[i]!;
      const acc = s.swings ? Math.round((s.hits / s.swings) * 100) : 0;
      return h('tr', { class: i === this.me ? 'you' : '' },
        h('td', null, h('span', { class: 'row', style: 'gap:8px' }, h('img', { class: 'hh', src: `/assets/heads/h${(w.skin || 's1').slice(1)}.png`, alt: '' }), w.nick, w.bot ? botTag() : null)),
        h('td', { class: 'num' }, String(d.score[i])), h('td', { class: 'num' }, String(s.hits)), h('td', { class: 'num' }, `${acc}%`),
        h('td', { class: 'num' }, s.damageDealt.toFixed(1)), h('td', { class: 'num' }, i === this.me && this.online ? `${ping} ms` : w.bot ? '-' : w.connected ? '' : 'away'));
    });
    this.boardEl.append(h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Player'), h('th', null, 'Rounds'), h('th', null, 'Hits'), h('th', null, 'Accuracy'), h('th', null, 'Damage'), h('th', null, 'Ping'))),
      h('tbody', null, ...rows)),
      h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'Release ', kbd(keyName(settings.s.keys.scoreboard)), ' to close'));
  }

  dispose(): void {
    this.unsub();
    for (const t of [this.bannerTimer, this.hitmTimer, this.comboTimer]) if (t) clearTimeout(t);
    this.root.remove();
  }
}
