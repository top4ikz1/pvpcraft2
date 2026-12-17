/**
 * The fair match display (sections 23, 26), built from the approved HUD mockup: score and round with pips and the
 * round timer, the opponent's name and health with their shield and cooldown hints, ping, crosshair with the charge
 * bar, hit marker, combo counter, Minecraft hearts with golden absorption hearts, and the hotbar with each slot's key,
 * item counts and cooldowns, plus the off-hand slot (F). The held item's name shows for a moment when it changes.
 * Banners for the countdown, rounds and the result, the death recap, a Tab scoreboard, and notices when someone's
 * connection drops. In training the bow shows its draw meter (section 8). Every part follows its HUD setting, and
 * the HUD editor's layout (section 22: moved, resized, recolored, faded or hidden; core/custom.ts), the crosshair
 * editor's crosshair and the kit's saved hotbar order.
 */
import { h, clear, botTag, kbd, fmtTime, item, append, headImg } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { DUEL, BODY, CRYSTAL, ITEMS, POTION, SHIELD, WIND, weaponStats, type ItemId } from '../../../shared/src/config/game.ts';
import { charge, type Duel, type PlayerState, type RoundRecap } from '../../../shared/src/sim/duel.ts';
import { mainItem, blocking } from '../../../shared/src/sim/state.ts';
import type { Who } from './hosts.ts';
import { HUD_PARTS, cleanCross, crossSvg, type HudLayout, type HudPart } from '../core/custom.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { spritePixels } from './textures.ts';

/** How far through its cooldown an item is (1 = just used, 0 = ready), as the hotbar's white sweep shows it. */
function cooldownOf(p: PlayerState, id: ItemId | null): number {
  switch (id) {
    case 'wind_charge': return p.windCd / WIND.cooldownTicks;
    case 'healing_potion': return p.potionCd / POTION.cooldownTicks;
    case 'crystal': return CRYSTAL.cooldownTicks ? p.crystalCd / CRYSTAL.cooldownTicks : 0; // no reload since 2026-12-15
    case 'shield': return p.shieldCd / SHIELD.axeDisableTicks;
    default: return 0;
  }
}

interface SlotEl { root: HTMLElement; img: HTMLImageElement; n: HTMLElement; cd: HTMLElement; key: string }

const HEART = '1,0 3,0 3,1 4,1 4,0 6,0 6,1 7,1 7,3 6,3 6,4 5,4 5,5 4,5 4,6 3,6 3,5 2,5 2,4 1,4 1,3 0,3 0,1 1,1';
const HALF = '1,0 3,0 3,1 3.5,1 3.5,6 3,6 3,5 2,5 2,4 1,4 1,3 0,3 0,1 1,1';

function heartSvg(kind: 'full' | 'half' | 'empty', gold = false): string {
  const on = gold ? '#ffc53d' : '#ff4655';
  const bg = kind === 'full' ? on : '#3a1418';
  const fill = kind === 'half' ? `<polygon points="${HALF}" fill="${on}"/>` : '';
  const shine = kind === 'full' ? `<rect x="1" y="1" width="1" height="1" fill="${gold ? '#fff1b8' : '#ffb1b7'}"/>` : '';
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
  private offEl = h('div', { class: 'offh' });
  private slots: SlotEl[] = [];
  private offSlot: SlotEl | null = null;
  private itemName = h('div', { class: 'iname' });
  private itemNameTimer: ReturnType<typeof setTimeout> | null = null;
  private hints = h('div', { class: 'hints' });
  private plateHints = h('div', { class: 'phints' });
  private plateCharge = h('i');
  private mineEl = h('div', { class: 'mine' });
  private mineFill = h('i');
  private bowEl = h('div', { class: 'bowm' });
  private bowFill = h('i');
  private plateEl = h('div', { class: 'plate' });
  private plateBar = h('i');
  /** Spawn protection (section 13): shown on my screen and on the opponent's name plate while it lasts. */
  private protEl = h('div', { class: 'prot', role: 'status' }, 'Spawn protection: ends when you attack');
  private bannerEl = h('div', { class: 'hbanner', role: 'status', 'aria-live': 'polite' });
  private recapEl = h('div', { class: 'recap' });
  private noticeEl = h('div', { class: 'notice', role: 'status' });
  /** A named bot's short line (section 34), bottom left like a chat line; muted with Settings, Bot chat. */
  private sayEl = h('div', { class: 'botsay', role: 'log', 'aria-live': 'polite' });
  private sayTimer: ReturnType<typeof setTimeout> | null = null;
  /** Emotes (section 21): the wheel while its key is held, and a short line when someone emotes. */
  private wheelEl = h('div', { class: 'ewheel', 'aria-hidden': 'true' });
  private emoEl = h('div', { class: 'botsay emo', role: 'status' });
  private emoTimer: ReturnType<typeof setTimeout> | null = null;
  private boardEl = h('div', { class: 'board' });
  /** What the open scoreboard shows: it is rebuilt only when this changes (not every frame). */
  private boardKey = '';
  /** The two players' heads, drawn once and reused by the scoreboard. */
  private boardHeads: HTMLImageElement[] | null = null;
  private vig = h('div', { class: 'vig' });
  private crossEl = h('div', { class: 'cross' });
  /** The parts the HUD editor moves (data-hud names them); the bot and emote lines share one box. */
  private parts = {} as Record<HudPart, HTMLElement>;
  private bottomEl!: HTMLElement;
  private hbrowEl!: HTMLElement;
  /** The kit's hotbar order: position i shows slot order[i] (section 22). Rearranges only. */
  order = [0, 1, 2, 3, 4, 5];
  /** A layout being edited (the HUD editor); null uses the saved one. */
  editLayout: HudLayout | null = null;
  private last: Record<string, string | number | boolean> = {};
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private hitmTimer: ReturnType<typeof setTimeout> | null = null;
  private comboTimer: ReturnType<typeof setTimeout> | null = null;
  roundStartTick = 0;
  private unsub: () => void;

  constructor(parent: HTMLElement, private who: [Who, Who], private me: number, private online: boolean) {
    const opp = 1 - me;
    const score = h('div', { class: 'score' },
      h('div', { class: 'you' }, this.youPts, h('span', { class: 'small' }, 'You')),
      h('div', { class: 'mid' }, this.roundTxt, this.pips),
      h('div', { class: 'them' }, h('span', { class: 'small nm' }, who[opp]!.nick), this.themPts));
    const target = h('div', { class: 'target' }, this.targetName, h('div', { class: 'bar' }, this.targetBar), this.targetHp, this.hints);
    this.hbrowEl = h('div', { class: 'hbrow' }, this.offEl, this.bar6);
    this.bottomEl = h('div', { class: 'bottom' }, this.itemName, this.hearts, this.hbrowEl);
    const chat = h('div', { class: 'chatbox' }, this.emoEl, this.sayEl);
    this.parts = { score, target, ping: this.pingEl, charge: this.chargeEl, combo: this.comboEl, hearts: this.hearts, hotbar: this.bottomEl, chat };
    for (const [id, el] of Object.entries(this.parts)) el.dataset['hud'] = id;
    this.root = h('div', { class: 'hud', 'aria-label': 'Match display' },
      score, target, this.pingEl,
      this.crossEl, this.hitm, this.chargeEl, this.mineEl, this.bowEl, this.protEl, this.comboEl,
      this.bottomEl, this.plateEl, this.vig, this.bannerEl, this.recapEl, this.noticeEl, this.boardEl, chat, this.wheelEl);
    this.chargeEl.append(this.chargeFill);
    this.mineEl.append(this.mineFill);
    this.bowEl.append(this.bowFill);
    this.plateEl.append(h('div', { class: 'ptag' }, 'Protected'), this.plateHints, h('div', { class: 'nm' }, who[opp]!.nick, who[opp]!.bot ? botTag() : null), h('div', { class: 'hp' }, this.plateBar), h('div', { class: 'pch', title: 'Their attack charge' }, this.plateCharge));
    this.setWho(who);
    this.buildHotbar();
    parent.append(this.root);
    this.applySettings();
    this.unsub = settings.on(() => {
      this.applySettings();
      this.buildHotbar();
    });
  }

  setWho(who: [Who, Who]): void {
    this.who = who;
    this.boardHeads = null;
    this.boardKey = '';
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
    this.pingEl.hidden = !this.online;
    this.root.classList.toggle('noflash', s.noFlash);
    const svg = crossSvg(cleanCross(s.cross));
    if (this.crossEl.dataset['svg'] !== svg) {
      this.crossEl.dataset['svg'] = svg;
      this.crossEl.innerHTML = svg;
    }
    this.applyLayout();
  }

  /** Put each part where the layout says (section 22). Parts it does not mention keep their places in the CSS. */
  applyLayout(): void {
    const layout = this.editLayout ?? settings.s.hudLayout;
    for (const p of HUD_PARTS) {
      const el = this.parts[p.id];
      const L = layout[p.id] ?? {};
      const placed = L.x !== undefined && L.y !== undefined;
      // Your health sits over the hotbar until it is moved on its own.
      if (p.id === 'hearts') {
        if (placed && el.parentElement !== this.root) this.root.append(el);
        else if (!placed && el.parentElement !== this.bottomEl) this.bottomEl.insertBefore(el, this.hbrowEl);
      }
      el.classList.toggle('placed', placed);
      el.style.left = placed ? `${(L.x! * 100).toFixed(2)}%` : '';
      el.style.top = placed ? `${(L.y! * 100).toFixed(2)}%` : '';
      if (L.s && L.s !== 1) el.style.setProperty('--hs', String(L.s));
      else el.style.removeProperty('--hs');
      el.style.filter = L.o !== undefined && L.o < 1 ? `opacity(${L.o})` : '';
      if (p.color) {
        if (L.c) el.style.setProperty(p.color.v, `#${L.c}`);
        else el.style.removeProperty(p.color.v);
      }
      const off = p.setting ? !settings.s[p.setting] : !!L.hide;
      el.classList.toggle('hud-off', off);
    }
  }

  /** The movable parts, for the HUD editor. */
  partEl(id: HudPart): HTMLElement {
    return this.parts[id];
  }

  /** Sample contents for the HUD editor: a combo, a bot line and an emote line that stay up. */
  sample(who: Who): void {
    this.root.classList.add('sample');
    clear(this.comboEl);
    this.comboEl.append(h('b', { class: 'num' }, '4'), h('span', null, 'COMBO'));
    clear(this.sayEl);
    this.sayEl.append(headImg(who.skin, 0, 'hh'), h('b', null, who.nick), botTag(), h('span', null, 'Nice block!'));
    clear(this.emoEl);
    this.emoEl.append(headImg(who.skin, 0, 'hh'), h('b', null, who.nick), botTag(), h('span', null, 'waves'));
  }

  /** The six hotbar slots and the off-hand slot; their contents are filled in by update(). */
  private buildHotbar(): void {
    clear(this.bar6);
    clear(this.offEl);
    const keys = settings.s.keys;
    const mk = (key: string): SlotEl => {
      const img = item('sword');
      img.style.visibility = 'hidden';
      const n = h('span', { class: 'n num' });
      const cd = h('span', { class: 'cd' });
      const root = h('div', { class: 'slot' }, h('span', { class: 'k' }, key), img, n, cd);
      return { root, img, n, cd, key: '' };
    };
    this.slots = [];
    for (let i = 0; i < 6; i++) {
      const k = keys[`slot${i + 1}` as 'slot1'];
      const sl = mk(k ? keyName(k) : '');
      this.slots.push(sl);
      this.bar6.append(sl.root);
    }
    this.offSlot = mk(keys.swap ? keyName(keys.swap) : '');
    this.offSlot.root.classList.add('off');
    this.offSlot.root.title = `Off-hand (${keys.swap ? keyName(keys.swap) : 'F'} swaps it with the held item)`;
    this.offEl.append(this.offSlot.root);
    for (const k of Object.keys(this.last)) if (k.startsWith('sl') || k === 'slot' || k === 'held') delete this.last[k];
  }

  /** One slot's picture, count and cooldown sweep. */
  private fillSlot(sl: SlotEl, id: ItemId | null, label: string, cd: number, sel: boolean): void {
    const look = id ? myLook(id) : '';
    const key = `${id}:${look}:${label}:${sel}`;
    if (sl.key !== key) {
      sl.key = key;
      if (id) {
        sl.img.src = lookIcon(ITEMS[id].sprite, look) ?? `/assets/items/${ITEMS[id].sprite}.png`;
        if (look && !lookIcon(ITEMS[id].sprite, look)) {
          void makeLookIcon(ITEMS[id].sprite, look).then((url) => {
            if (sl.key === key) sl.img.src = url;
          });
        }
        sl.img.style.visibility = '';
        sl.root.title = ITEMS[id].name;
      } else {
        sl.img.style.visibility = 'hidden';
        sl.root.title = 'Empty';
      }
      sl.n.textContent = id ? label : '';
      sl.root.classList.toggle('on', sel);
    }
    const c = Math.round(Math.max(0, Math.min(1, cd)) * 40) / 40;
    if (sl.cd.dataset['v'] !== String(c)) {
      sl.cd.dataset['v'] = String(c);
      sl.cd.style.height = `${c * 100}%`;
    }
  }

  /** The held item's name above the hotbar for a moment after it changes (as in Minecraft). */
  private showItemName(id: ItemId | null): void {
    if (this.itemNameTimer) clearTimeout(this.itemNameTimer);
    if (!id) {
      this.itemName.classList.remove('on');
      return;
    }
    this.itemName.textContent = ITEMS[id].name;
    this.itemName.classList.add('on');
    this.itemNameTimer = setTimeout(() => this.itemName.classList.remove('on'), 1500);
  }

  private set(k: string, v: string | number | boolean): boolean {
    if (this.last[k] === v) return false;
    this.last[k] = v;
    return true;
  }

  /** Per frame; touches the page only when something changed. */
  update(d: Duel, o: { myHealth: number; myAlive: boolean; charge: number; slot: number; oppHealth: number; ping: number; oppPing: number; hurt: boolean; myProtected: boolean; oppProtected: boolean; self: PlayerState; them: PlayerState; bow: number | null }): void {
    const me = this.me, opp = 1 - me;
    // Hotbar: what each slot holds, counts (arrows on the bow), cooldown sweeps; then the off-hand.
    const p = o.self;
    // Stacks show their count when above 1; the bow shows the arrows left (limited arrows, section 6).
    const label = (id: ItemId | null, n: number) => (id === 'bow' ? String(p.arrows) : n > 1 ? String(n) : '');
    for (let i = 0; i < 6; i++) {
      const k = this.order[i] ?? i;
      const st = p.inv[k]!;
      const id = st.n > 0 ? st.id : null;
      this.fillSlot(this.slots[i]!, id, label(id, st.n), cooldownOf(p, id), k === p.slot);
    }
    const offId = p.off.n > 0 ? p.off.id : null;
    if (this.offSlot) this.fillSlot(this.offSlot, offId, label(offId, p.off.n), cooldownOf(p, offId), false);
    const held = mainItem(p);
    if (this.set('held', `${held}`)) {
      if (this.last['heldInit']) this.showItemName(held);
      this.last['heldInit'] = true;
    }
    // Breaking a placed block: progress under the crosshair.
    const mine = Math.round(p.mineProg * 20) / 20;
    if (this.set('mine', mine)) {
      this.mineEl.classList.toggle('on', mine > 0);
      this.mineFill.style.width = `${mine * 100}%`;
    }
    // The bow's draw meter (training only, section 8).
    const bow = o.bow === null ? -1 : Math.round(o.bow * 40) / 40;
    if (this.set('bow', bow)) {
      this.bowEl.classList.toggle('on', bow >= 0);
      this.bowEl.classList.toggle('full', bow >= 1);
      this.bowFill.style.width = `${Math.max(0, bow) * 100}%`;
    }
    // Absorption from golden apples: gold hearts after the red ones.
    const abs = Math.ceil(p.absorption);
    // What everyone may see about the opponent (section 26): shield raised or knocked down, item cooldowns, and
    // their attack charge on the name plate.
    const t = o.them;
    const chips: string[] = [];
    const hasShield = t.off.id === 'shield' || t.inv.some((s) => s.id === 'shield');
    if (hasShield && t.shieldCd > 0) chips.push(`shield-down:${(t.shieldCd / 20).toFixed(1)}`);
    else if (blocking(t)) chips.push('shield-up');
    else if (t.using === 'shield') chips.push('shield-raising');
    for (const [id, cd] of [['wind_charge', t.windCd], ['healing_potion', t.potionCd], ['crystal', t.crystalCd]] as const) {
      if (cd > 0) chips.push(`${id}:${(cd / 20).toFixed(1)}`);
    }
    if (t.using === 'bow') chips.push('bow');
    if (t.using === 'eat') chips.push('eat');
    const hk = chips.join('|');
    if (this.set('hints', hk)) {
      for (const el of [this.hints, this.plateHints]) {
        clear(el);
        for (const c of chips) {
          const [k, v] = c.split(':');
          const chip = (img: string, text: string, cls = '') => h('span', { class: `chip ${cls}` }, h('img', { src: `/assets/items/${img}.png`, alt: '' }), text);
          if (k === 'shield-down') el.append(chip('shield', `Shield down ${v} s`, 'bad'));
          else if (k === 'shield-up') el.append(chip('shield', 'Blocking', 'up'));
          else if (k === 'shield-raising') el.append(chip('shield', 'Raising shield'));
          else if (k === 'bow') el.append(chip('bow', 'Drawing'));
          else if (k === 'eat') el.append(chip('golden-apple', 'Eating'));
          else if (k && k in ITEMS) el.append(chip(ITEMS[k as ItemId].sprite, `${v} s`));
        }
      }
    }
    const tw = weaponStats(mainItem(t));
    const tc = Math.round(charge(t, tw.cooldownTicks) * 20) / 20;
    if (this.set('tch', tc)) {
      this.plateCharge.style.width = `${tc * 100}%`;
      this.plateCharge.parentElement?.classList.toggle('full', tc >= 1);
    }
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
    if (this.online && (this.set('ping', o.ping) || this.set('oping', o.oppPing))) {
      clear(this.pingEl);
      this.pingEl.append(h('img', { class: 'ico s', src: '/assets/ui/signal.png', alt: '' }), o.ping ? `${o.ping} ms` : '...',
        ...(o.oppPing ? [h('span', { class: 'opp', title: `${this.who[1 - this.me]!.nick}'s ping` }, `them ${o.oppPing} ms`)] : []));
      this.pingEl.classList.toggle('bad', o.ping > 150);
    }
    // Charge: hidden when full, gold when nearly there (crit and sprint hits need 90%).
    const c = Math.round(o.charge * 40) / 40;
    if (this.set('ch', c)) {
      this.chargeEl.classList.toggle('full', c >= 1);
      this.chargeEl.classList.toggle('ready', c > 0.9);
      this.chargeFill.style.width = `${c * 100}%`;
    }
    const heartsKey = `${Math.ceil(o.myHealth)}:${o.myAlive}:${abs}`;
    if (this.set('hearts', heartsKey)) {
      const v = Math.max(0, Math.ceil(o.myHealth));
      let html = '';
      for (let i = 0; i < 10; i++) html += heartSvg(v >= (i + 1) * 2 ? 'full' : v === i * 2 + 1 ? 'half' : 'empty');
      for (let i = 0; i < Math.ceil(abs / 2); i++) html += heartSvg(abs >= (i + 1) * 2 ? 'full' : 'half', true);
      this.hearts.innerHTML = `${html}<span class="v num">${v}${abs > 0 ? `<em>+${abs}</em>` : ''}</span>`;
      this.hearts.setAttribute('aria-label', `Health ${v} of 20${abs > 0 ? `, plus ${abs} absorption` : ''}`);
      this.hearts.classList.toggle('low', v > 0 && v <= 4);
    }
    void o.slot;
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
    const how = r.cause === 'void' ? 'Fell into the void' : r.cause === 'fall' ? 'Fell too far' : r.cause === 'lava' ? 'Burned in lava'
      : r.cause === 'blast' && r.killedBy < 0 ? 'Caught in a crystal blast you set off' : `${killer} with ${article(r.weapon || 'hit')}`;
    this.recapEl.append(
      h('div', { class: 'h' }, 'You died'),
      h('div', { class: 'row', style: 'gap:8px' }, h('img', { class: 'ico s', src: `/assets/ui/${r.cause === 'hit' ? 'swords' : 'heart'}.png`, alt: '' }), h('span', null, how)),
      h('div', { class: 'kv' },
        h('div', null, h('b', { class: 'num' }, r.dealt.toFixed(1)), h('span', null, 'damage dealt')),
        h('div', null, h('b', { class: 'num' }, r.taken.toFixed(1)), h('span', null, 'damage taken')),
        h('div', null, h('b', { class: 'num' }, String(r.hits)), h('span', null, 'hits landed'))));
    this.recapEl.classList.add('on');
  }

  /** Show what the bot said for a few seconds, with its head, name and the BOT tag. */
  say(who: Who, text: string): void {
    if (!settings.s.botChat) return;
    clear(this.sayEl);
    this.sayEl.append(headImg(who.skin, 0, 'hh'), h('b', null, who.nick), botTag(), h('span', null, text));
    this.sayEl.classList.add('on');
    if (this.sayTimer) clearTimeout(this.sayTimer);
    this.sayTimer = setTimeout(() => this.sayEl.classList.remove('on'), 4500);
  }

  /** The emote wheel: four emotes at the top, right, bottom and left (1 to 4), the one pointed at lit; null hides it. */
  emoteWheel(names: string[] | null, sel = -1, x = 0, y = 0): void {
    if (!names) {
      this.wheelEl.classList.remove('on');
      return;
    }
    if (this.wheelEl.dataset['names'] !== names.join()) {
      this.wheelEl.dataset['names'] = names.join();
      clear(this.wheelEl);
      ['n', 'e', 's', 'w'].forEach((d, i) => this.wheelEl.append(h('div', { class: `eo ${d}` }, h('i', null, String(i + 1)), names[i] ?? '')));
      this.wheelEl.append(h('b', { class: 'ptr' }));
    }
    this.wheelEl.classList.add('on');
    this.wheelEl.querySelectorAll('.eo').forEach((el, i) => el.classList.toggle('on', i === sel));
    (this.wheelEl.querySelector('.ptr') as HTMLElement).style.transform = `translate(${x * 0.28}px, ${y * 0.28}px)`;
  }

  /** A short line when a player emotes, like "Jinx waves" (never muted: it is not chat). */
  emoteLine(who: Who, text: string): void {
    clear(this.emoEl);
    this.emoEl.append(headImg(who.skin, 0, 'hh'), h('b', null, who.nick), ...(who.bot ? [botTag()] : []), h('span', null, text));
    this.emoEl.classList.add('on');
    if (this.emoTimer) clearTimeout(this.emoTimer);
    this.emoTimer = setTimeout(() => this.emoEl.classList.remove('on'), 3000);
  }

  notice(text: string | null, kind: '' | 'bad' = ''): void {
    if (!text) {
      this.noticeEl.classList.remove('on');
      return;
    }
    // Called every frame: touch the page only when something changed (each change made the browser restyle).
    if (this.noticeEl.textContent !== text) this.noticeEl.textContent = text;
    const cls = `notice on ${kind}`;
    if (this.noticeEl.className !== cls) this.noticeEl.className = cls;
  }

  /** Hold Tab: both players, rounds, hits and damage (section 10). */
  /**
   * The Tab scoreboard. Called every frame while the key is held, so it only rebuilds when a number changes; the heads
   * are drawn once (drawing them every frame made the game stutter while Tab was held).
   */
  board(show: boolean, d: Duel, ping: number, oppPing = 0): void {
    this.boardEl.classList.toggle('on', show);
    if (!show) {
      this.boardKey = '';
      return;
    }
    const pingOf = (i: number): string => {
      const w = this.who[i]!;
      if (w.bot) return '-';
      if (!w.connected && i !== this.me) return 'away';
      const v = i === this.me ? ping : oppPing;
      return this.online ? (v ? `${v} ms` : '...') : '-';
    };
    const vals = [this.me, 1 - this.me].map((i) => {
      const s = d.stats[i]!;
      return [d.score[i], s.hits, s.swings ? Math.round((s.hits / s.swings) * 100) : 0, s.damageDealt.toFixed(1), pingOf(i)] as const;
    });
    const key = JSON.stringify(vals) + this.who.map((w) => w.nick + w.skin).join('|');
    if (key === this.boardKey) return;
    this.boardKey = key;
    this.boardHeads ??= this.who.map((w) => headImg(w.skin, 0, 'hh'));
    clear(this.boardEl);
    const rows = [this.me, 1 - this.me].map((i, k) => {
      const w = this.who[i]!, [score, hits, acc, dmg, pg] = vals[k]!;
      return h('tr', { class: i === this.me ? 'you' : '' },
        h('td', null, h('span', { class: 'row', style: 'gap:8px' }, this.boardHeads![i]!, w.nick, w.bot ? botTag() : null)),
        h('td', { class: 'num' }, String(score)), h('td', { class: 'num' }, String(hits)), h('td', { class: 'num' }, `${acc}%`),
        h('td', { class: 'num' }, dmg), h('td', { class: 'num' }, pg));
    });
    this.boardEl.append(h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Player'), h('th', null, 'Rounds'), h('th', null, 'Hits'), h('th', null, 'Accuracy'), h('th', null, 'Damage'), h('th', null, 'Ping'))),
      h('tbody', null, ...rows)),
      h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'Release ', kbd(keyName(settings.s.keys.scoreboard)), ' to close'));
  }

  dispose(): void {
    this.unsub();
    for (const t of [this.bannerTimer, this.hitmTimer, this.comboTimer, this.itemNameTimer, this.sayTimer, this.emoTimer]) if (t) clearTimeout(t);
    this.root.remove();
  }
}

/** "a Diamond Sword", "an Axe", "Crystal" (no article for the crystal blast). */
function article(w: string): string {
  if (w === 'Crystal') return 'a crystal blast';
  return /^[AEIOU]/i.test(w) ? `an ${w}` : `a ${w}`;
}

// ------------------------------------------------------------------ item icons with my weapon look and shield design
// The hotbar shows the items as I hold them: with my weapon look and shield design (owner 2026-12-16: "the shield is
// also broken like the design": the off-hand slot showed the standard shield while the hand held another design).
let gearCode: string | null = null, gearNow = gearOf('');
function myLook(id: ItemId): string {
  if (settings.s.gear !== gearCode) {
    gearCode = settings.s.gear;
    gearNow = gearOf(gearCode);
  }
  return id === 'shield' ? gearNow.shield : ITEMS[id].weapon ? gearNow.weapon : '';
}
const lookIcons = new Map<string, string>();
const lookIconsP = new Map<string, Promise<string>>();
function lookIcon(sprite: string, look: string): string | undefined {
  return look ? lookIcons.get(`${sprite}:${look}`) : undefined;
}
function makeLookIcon(sprite: string, look: string): Promise<string> {
  const k = `${sprite}:${look}`;
  let p = lookIconsP.get(k);
  if (!p) {
    p = spritePixels(sprite, look).then(({ data, w, h: ht }) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = ht;
      c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, ht), 0, 0);
      const url = c.toDataURL();
      lookIcons.set(k, url);
      return url;
    });
    lookIconsP.set(k, p);
  }
  return p;
}
