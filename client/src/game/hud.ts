/**
 * The fair match display (sections 23, 26), built from the approved HUD mockup: score and round with pips and the
 * round timer, the opponent's name and health in a fixed panel (no hints about their cooldowns: no ESP), ping, crosshair with the charge
 * bar, hit marker, combo counter, Minecraft hearts with golden absorption hearts, and the hotbar: one framed bar like
 * Minecraft's, a frame round the held slot, item counts and cooldowns, and the off-hand slot beside it while it holds
 * something. The held item's name shows for a moment when it changes.
 * Banners for the countdown, rounds and the result, the death recap, a Tab scoreboard, and notices when someone's
 * connection drops. In training the bow shows its draw meter (section 8). Every part follows its HUD setting, and
 * the HUD editor's layout (section 22: moved, resized, recolored, faded or hidden; core/custom.ts), the crosshair
 * editor's crosshair, the kit's saved hotbar order and the style of each part (core/hud-style.ts, hud-art.ts).
 */
import { h, clear, botTag, kbd, fmtTime, item, append, headImg, icon } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { BODY, CRYSTAL, FIREBALL, ITEMS, POTION, RIPTIDE, SHIELD, SLOTS, WIND, type ItemId } from '../../../shared/src/config/game.ts';
import { PEARL } from '../../../shared/src/config/bedwars.ts';
import { changedFight } from '../../../shared/src/social/social.ts';
import { MODES } from '../../../shared/src/config/modes.ts';
import type { Duel, PlayerState, RoundRecap } from '../../../shared/src/sim/duel.ts';
import { mainItem } from '../../../shared/src/sim/state.ts';
import type { Host, Who } from './hosts.ts';
import { HUD_PARTS, cleanCross, crossSvg, type HudLayout, type HudPart } from '../core/custom.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { spritePixels } from './textures.ts';
import { heldLook } from './held.ts';
import { armorOf } from '../../../shared/src/config/armor.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';
import { tierTag } from './tier-art.ts';
import { armorRow, comboParts, fillCharge, heartRow, markColor, markSvg } from './hud-art.ts';

/** How far through its cooldown an item is (1 = just used, 0 = ready), as the hotbar's white sweep shows it. */
function cooldownOf(p: PlayerState, id: ItemId | null): number {
  switch (id) {
    case 'wind_charge': return p.windCd / WIND.cooldownTicks;
    case 'healing_potion': return p.potionCd / POTION.cooldownTicks;
    case 'pearl': return p.pearlCd / PEARL.cooldown;
    case 'riptide': return p.pearlCd / RIPTIDE.cooldownTicks;
    case 'fireball': return p.windCd / FIREBALL.cooldownTicks;
    case 'crystal': return CRYSTAL.cooldownTicks ? p.crystalCd / CRYSTAL.cooldownTicks : 0; // no reload since 2026-12-15
    case 'shield': return p.shieldCd / SHIELD.axeDisableTicks;
    default: return 0;
  }
}

interface SlotEl { root: HTMLElement; img: HTMLImageElement; n: HTMLElement; cd: HTMLElement; key: string }

const heartLabel = (v: number, abs: number) => `${v} of 20${abs > 0 ? `, plus ${abs} absorption` : ''}`;

export class Hud {
  readonly root: HTMLElement;
  private youPts = h('span', { class: 'pts num' });
  private themPts = h('span', { class: 'pts num' });
  private roundTxt = h('span', { class: 'small rt' });
  private pips = h('div', { class: 'pips' });
  private targetName = h('span', { class: 'tn' });
  /** The opponent's hearts: in the panel at the top, and over their name (Settings, Opponent health). */
  private targetHearts = h('div', { class: 'ohearts', role: 'img' });
  /** Name and hearts over each other player's head, by seat. */
  private plates = new Map<number, { el: HTMLElement; hearts: HTMLElement; nm: HTMLElement; hp: string; on: boolean; prot: boolean }>();
  private pingEl = h('div', { class: 'ping' });
  private chargeEl = h('div', { class: 'charge' });
  private hitm = h('div', { class: 'hitm' });
  private comboEl = h('div', { class: 'combo' });
  private hearts = h('div', { class: 'hearts', role: 'img' });
  private bar6 = h('div', { class: 'bar6' });
  private armorEl = h('div', { class: 'armorbar', role: 'img' });
  /** Potions and golden apples at work, with the time they have left. */
  private effEl = h('div', { class: 'effs', role: 'status' });
  private offEl = h('div', { class: 'offh' });
  private slots: SlotEl[] = [];
  private offSlot: SlotEl | null = null;
  private itemName = h('div', { class: 'iname' });
  private itemNameTimer: ReturnType<typeof setTimeout> | null = null;
  private mineEl = h('div', { class: 'mine' });
  private mineFill = h('i');
  private bowEl = h('div', { class: 'bowm' });
  private bowFill = h('i');
  /** Spawn protection (section 13): shown on my screen and on the opponent's name plate while it lasts. */
  private protEl = h('div', { class: 'prot', role: 'status' }, 'Spawn protection: ends when you attack');
  private bannerEl = h('div', { class: 'hbanner', role: 'status', 'aria-live': 'polite' });
  private recapEl = h('div', { class: 'recap' });
  private noticeEl = h('div', { class: 'notice', role: 'status' });
  /** A named bot's short line (section 34), bottom left like a chat line; muted with Settings, Bot chat. */
  /** Emotes (section 21): the wheel while its key is held, and a short line when someone emotes. */
  private wheelEl = h('div', { class: 'ewheel', 'aria-hidden': 'true' });
  private emoEl = h('div', { class: 'botsay emo', role: 'status' });
  private emoTimer: ReturnType<typeof setTimeout> | null = null;
  private boardEl = h('div', { class: 'board' });
  /** What the open scoreboard shows: it is rebuilt only when this changes (not every frame). */
  private boardKey = '';
  /** A custom duel's rules in words, under the scoreboard. */
  rulesText = '';
  /** The players' heads, drawn once and reused by the scoreboard. */
  private boardHeads: HTMLImageElement[] | null = null;
  private vig = h('div', { class: 'vig' });
  private crossEl = h('div', { class: 'cross' });
  /** The parts the HUD editor moves (data-hud names them); the bot and emote lines share one box. */
  private parts = {} as Record<HudPart, HTMLElement>;
  private bottomEl!: HTMLElement;
  private hbrowEl!: HTMLElement;
  /** The kit's hotbar order: position i shows slot order[i] (section 22). Rearranges only. */
  order = [0, 1, 2, 3, 4, 5];
  /** The color of my team's wool, in the modes that have it. */
  cloth = '';
  /** A layout being edited (the HUD editor); null uses the saved one. */
  editLayout: HudLayout | null = null;
  /** How many people are watching this duel (section 34). */
  watching = 0;
  /** The badge everybody sees while the owner's tools are used here (section 42). */
  private modEl = h('div', { class: 'modtag', role: 'status' });
  /** The boss's health across the top, as Minecraft shows one; its name plate has no hearts then. */
  private bossEl: { fill: HTMLElement; num: HTMLElement } | null = null;
  setBoss(name: string, color: string): void {
    const fill = h('i'), num = h('span', { class: 'num' });
    this.root.append(h('div', { class: 'bossbar', style: `--bc:#${color}`, role: 'img', 'aria-label': `${name}'s health` }, h('div', null, h('b', null, name), botTag(), num), h('span', { class: 'bossfill' }, fill)));
    this.root.classList.add('boss');
    this.bossEl = { fill, num };
  }
  boss(hp: number, full: number): void {
    if (!this.bossEl || !this.set('boss', Math.ceil(hp))) return;
    this.bossEl.fill.style.width = `${Math.max(0, (hp / full) * 100).toFixed(1)}%`;
    this.bossEl.num.textContent = `${Math.max(0, Math.ceil(hp))} / ${full}`;
  }
  private last: Record<string, string | number | boolean> = {};
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  private hitmTimer: ReturnType<typeof setTimeout> | null = null;
  private comboTimer: ReturnType<typeof setTimeout> | null = null;
  roundStartTick = 0;
  private unsub: () => void;

  private who: Who[];
  private me: number;
  constructor(parent: HTMLElement, private host: Pick<Host, 'who' | 'me' | 'opp' | 'crowd' | 'team' | 'mate'> & { duel?: Duel }, private online: boolean) {
    this.who = host.who;
    this.me = host.me;
    const who = host.who, opp = host.opp;
    const score = h('div', { class: 'score' },
      h('div', { class: 'you' }, this.youPts, h('span', { class: 'small' }, host.team ? 'Your team' : 'You')),
      h('div', { class: 'mid' }, this.roundTxt, this.pips),
      h('div', { class: 'them' }, h('span', { class: 'small nm' }, host.team ? 'Their team' : host.crowd ? 'Best other' : who[opp]!.nick), this.themPts));
    const target = h('div', { class: 'target', title: 'Opponent health' }, h('span', { class: 'ti' }, icon('heart')), this.targetName, this.targetHearts);
    this.hbrowEl = h('div', { class: 'hbrow' }, this.offEl, this.bar6);
    this.bottomEl = h('div', { class: 'bottom' }, this.itemName, this.armorEl, this.hearts, this.effEl, this.hbrowEl);
    const chat = h('div', { class: 'chatbox' }, this.emoEl);
    this.parts = { score, target, ping: this.pingEl, charge: this.chargeEl, combo: this.comboEl, hearts: this.hearts, armor: this.armorEl, effects: this.effEl, hotbar: this.bottomEl, chat };
    for (const [id, el] of Object.entries(this.parts)) el.dataset['hud'] = id;
    this.root = h('div', { class: 'hud', 'aria-label': 'Match display' },
      score, target, this.pingEl,
      this.crossEl, this.hitm, this.chargeEl, this.mineEl, this.bowEl, this.protEl, this.comboEl,
      this.bottomEl, this.vig, this.bannerEl, this.recapEl, this.noticeEl, this.modEl, this.boardEl, this.totemEl, this.gainEl, chat, this.wheelEl);
    this.mineEl.append(this.mineFill);
    this.bowEl.append(this.bowFill);
    // Their hearts and name (owner on the Ideas board 2026-12-17: "minecraft hearts and not numbers ... above the name
    // tag but like the name not like esp"): both go together and both hide behind blocks. Their cooldowns, attack
    // charge and what they are using are not shown; you read those from their hands, as in Minecraft.
    this.setWho(who);
    this.buildHotbar();
    parent.append(this.root);
    this.applySettings();
    this.unsub = settings.on(() => {
      this.applySettings();
      this.buildHotbar();
    });
  }

  /** The tier beside a name (section 26): in the kit of this fight, or their best one when the kit has none. Bots have none. */
  private tierOf(w: Who, i: number): HTMLElement | null {
    const d = this.host.duel, t = settings.s.showTiers && !w.bot ? tierFor(w.t, d?.kits[i] ?? '', d?.mode === 'team2' || d?.mode === 'team3') : -1;
    return t < 0 ? null : tierTag(t);
  }

  setWho(who: Who[]): void {
    this.who = who;
    this.boardHeads = null;
    this.boardKey = '';
    const opp = this.host.opp;
    clear(this.targetName);
    append(this.targetName, [who[opp]!.nick, who[opp]!.bot ? ' ' : '', who[opp]!.bot ? botTag() : this.tierOf(who[opp]!, opp)]);
    const nm = this.root.querySelector('.score .them .nm');
    if (nm && !this.host.crowd) nm.textContent = who[opp]!.nick;
    for (const [i, p] of this.plates) if (i === this.me || !who[i]) { p.el.remove(); this.plates.delete(i); }
    who.forEach((w, i) => {
      if (i === this.me) return;
      let p = this.plates.get(i);
      if (!p) {
        const hearts = h('div', { class: 'ohearts', role: 'img' }), name = h('div', { class: 'nm' });
        const el = h('div', { class: 'plate', 'data-i': i, style: 'display:none' }, h('div', { class: 'ptag' }, 'Protected'), hearts, name);
        this.plates.set(i, (p = { el, hearts, nm: name, hp: '', on: false, prot: false }));
        this.root.insertBefore(el, this.vig);
      }
      p.hp = '';
      p.nm.replaceChildren(w.nick, w.bot ? botTag() : this.tierOf(w, i) ?? '');
      p.el.classList.toggle('mate', this.host.crowd && this.host.mate(i));
      p.el.classList.toggle('foe', this.host.crowd && !this.host.mate(i));
      const d = this.host.duel;
      if (d?.goal) p.el.dataset['team'] = String(d.sides[i]);
    });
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
    this.root.dataset['ohp'] = s.oppHealthAt;
    if (this.set('tiers', s.showTiers)) this.setWho(this.who);
    this.root.classList.toggle('nokeys', !s.hudKeys);
    this.root.classList.toggle('hpnum', s.hudHealthNum);
    this.root.classList.toggle('noflash', s.noFlash);
    // The style of each part (core/hud-style.ts): a changed one is drawn again with the next frame.
    const st = s.hudStyle;
    this.root.dataset['bar'] = st.bar;
    this.root.dataset['sel'] = st.sel;
    this.root.dataset['charge'] = st.charge;
    this.root.dataset['combo'] = st.combo;
    this.root.dataset['score'] = st.score;
    this.hitm.style.setProperty('--ms', String(st.markS));
    fillCharge(this.chargeEl, st.charge);
    if (this.set('style', `${st.hearts}:${st.heartC}:${st.oppC}`)) {
      delete this.last['hearts'];
      delete this.last['oh'];
      for (const p of this.plates.values()) p.hp = '';
    }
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
    this.comboEl.replaceChildren(...comboParts(settings.s.hudStyle.combo, 4));
    this.parts.chat.prepend(h('div', { class: 'dmsg' }, headImg(who.skin, 0, 'hh'), h('span', { class: 'dtx' }, h('b', { class: 'nm' }, who.nick), botTag(), h('span', null, 'Nice block!'))));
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
    for (let i = 0; i < SLOTS; i++) {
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
    const look = id ? myLook(id) : '', sprite = id === 'wool' && this.cloth ? `wool-${this.cloth}` : id ? ITEMS[id].sprite : '';
    const key = `${sprite}:${look}:${label}:${sel}`;
    if (sl.key !== key) {
      sl.key = key;
      if (id) {
        sl.img.src = lookIcon(sprite, look) ?? `/assets/items/${sprite}.png`;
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
      sl.root.classList.toggle('vacant', !id);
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
  update(d: Duel, o: { myHealth: number; myAlive: boolean; charge: number; slot: number; oppHealth: number; ping: number; oppPing: number; hurt: boolean; myProtected: boolean; self: PlayerState; them: PlayerState; bow: number | null }): void {
    const opp = this.host.opp, [mine, theirs] = this.rounds(d);
    // Hotbar: what each slot holds, counts (arrows on the bow), cooldown sweeps; then the off-hand.
    const p = o.self;
    // Stacks show their count when above 1; the bow shows the arrows left (limited arrows, section 6).
    const label = (id: ItemId | null, n: number) => (id === 'bow' ? String(p.arrows) : n > 1 ? String(n) : '');
    for (let i = 0; i < SLOTS; i++) {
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
    const dig = Math.round(p.mineProg * 20) / 20;
    if (this.set('mine', dig)) {
      this.mineEl.classList.toggle('on', dig > 0);
      this.mineFill.style.width = `${dig * 100}%`;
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
    if (this.set('mp', o.myProtected)) this.protEl.classList.toggle('on', o.myProtected);
    if (this.set('ys', mine)) this.youPts.textContent = String(mine);
    if (this.set('ts', theirs)) this.themPts.textContent = String(theirs);
    const secs = d.phase === 'fight' ? Math.max(0, (d.tick - this.roundStartTick) / 20) : d.phase === 'countdown' ? 0 : -1;
    const rt = `Round ${d.round}${secs >= 0 ? ` · ${fmtTime(secs)}` : ''}`;
    if (this.set('rt', rt)) this.roundTxt.textContent = rt;
    const pipKey = `${mine}-${theirs}-${d.rules.firstTo}`;
    if (this.set('pips', pipKey)) {
      clear(this.pips);
      const n = d.rules.firstTo;
      for (let i = 0; i < n; i++) this.pips.append(h('i', { class: i < mine ? 'b' : '' }));
      this.pips.append(h('span', { class: 'gap' }));
      for (let i = 0; i < n; i++) this.pips.append(h('i', { class: i < theirs ? 'r' : '' }));
    }
    const hp = Math.max(0, Math.ceil(o.oppHealth)), oabs = Math.ceil(o.them.absorption);
    if (this.set('oh', `${hp}:${oabs}`)) {
      const st = settings.s.hudStyle, row = heartRow(hp, oabs, st.hearts, st.oppC || st.heartC, Math.ceil(d.full / 2)), label = `${this.who[opp]!.nick}'s health: ${heartLabel(hp, oabs)}`;
      this.targetHearts.innerHTML = row;
      this.targetHearts.setAttribute('aria-label', label);
    }
    if (this.online && [this.set('ping', o.ping), this.set('oping', o.oppPing), this.set('seen', this.watching)].some(Boolean)) {
      clear(this.pingEl);
      this.pingEl.append(h('img', { class: 'ico s', src: '/assets/ui/signal.png', alt: '' }), o.ping ? `${o.ping} ms` : '...',
        ...(o.oppPing && !this.host.crowd ? [h('span', { class: 'opp', title: `${this.who[opp]!.nick}'s ping` }, `them ${o.oppPing} ms`)] : []),
        ...(this.watching ? [h('span', { class: 'seen', title: `${this.watching} watching` }, icon('eye', 's'), String(this.watching))] : []));
      this.pingEl.classList.toggle('bad', o.ping > 150);
    }
    // Charge: hidden when full, gold when nearly there (crit and sprint hits need 90%).
    const c = Math.round(o.charge * 40) / 40;
    if (this.set('ch', c)) {
      this.chargeEl.classList.toggle('full', c >= 1);
      this.chargeEl.classList.toggle('ready', c > 0.9);
      this.chargeEl.style.setProperty('--c', String(c));
    }
    const plate = armorOf(p.armor).points;
    if (this.set('armor', plate)) {
      this.armorEl.innerHTML = plate ? armorRow(plate) : '';
      this.armorEl.setAttribute('aria-label', `Armor ${plate} of 20`);
    }
    const effs = ([['potion-speed', 'Swiftness', p.speedTicks], ['potion-strength', 'Strength', p.powerTicks], ['golden-apple', 'Regeneration', p.regenTicks]] as const).filter((e) => e[2] > 0);
    if (this.set('effs', effs.map((e) => `${e[0]}${Math.ceil(e[2] / 20)}`).join())) {
      this.effEl.replaceChildren(...effs.map(([pic, name, t]) => h('span', { class: `eff${t < 100 ? ' soon' : ''}`, title: name }, h('img', { class: 'px', src: `/assets/items/${pic}.png`, alt: name }), h('b', { class: 'num' }, fmtTime(Math.ceil(t / 20))))));
    }
    const heartsKey = `${Math.ceil(o.myHealth)}:${o.myAlive}:${abs}:${d.full}`;
    if (this.set('hearts', heartsKey)) {
      const v = Math.max(0, Math.ceil(o.myHealth));
      const st = settings.s.hudStyle;
      this.hearts.innerHTML = `<span class="hrow">${heartRow(v, abs, st.hearts, st.heartC, Math.ceil(d.full / 2))}</span><span class="v num">${v}${abs > 0 ? `<em>+${abs}</em>` : ''}</span>`;
      this.hearts.setAttribute('aria-label', `Health ${heartLabel(v, abs)}`);
      this.hearts.classList.toggle('low', v > 0 && v <= 4);
    }
    void o.slot;
    if (this.set('hurt', o.hurt) && o.hurt && !settings.s.noFlash) {
      this.vig.classList.remove('on');
      void this.vig.offsetWidth;
      this.vig.classList.add('on');
    }
  }

  /** Rounds won: mine (my team's), and the other side's; in last one standing the best of the others. */
  rounds(d: Duel): [number, number] {
    const s = d.sides[this.me]!;
    return [d.score[s]!, Math.max(...d.score.filter((_, i) => i !== s))];
  }

  /** Put the name and hearts over player `i`'s head (screen pixels), or hide them. */
  plate(i: number, x: number, y: number, visible: boolean, o: { hp: number; abs: number; prot: boolean }): void {
    const p = this.plates.get(i);
    if (!p) return;
    if (p.on !== visible) {
      p.on = visible;
      p.el.style.display = visible ? '' : 'none';
    }
    if (!visible) return;
    p.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -100%)`;
    if (p.prot !== o.prot) {
      p.prot = o.prot;
      p.el.classList.toggle('guarded', o.prot); // not 'prot': that is my own notice, faded out until it is on
    }
    const hp = Math.max(0, Math.ceil(o.hp)), abs = Math.ceil(o.abs), key = `${hp}:${abs}`;
    if (p.hp === key) return;
    p.hp = key;
    const st = settings.s.hudStyle;
    p.hearts.innerHTML = heartRow(hp, abs, st.hearts, st.oppC || st.heartC, Math.ceil((this.host.duel?.full ?? BODY.maxHealth) / 2));
    p.hearts.setAttribute('aria-label', `${this.who[i]!.nick}'s health: ${heartLabel(hp, abs)}`);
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
    const st = settings.s.hudStyle, look = `${st.mark}:${markColor(st, crit)}`;
    if (this.hitm.dataset['look'] !== look) {
      this.hitm.dataset['look'] = look;
      this.hitm.innerHTML = markSvg(st.mark, markColor(st, crit));
    }
    this.hitm.className = `hitm on${crit ? ' crit' : ''}`;
    if (this.hitmTimer) clearTimeout(this.hitmTimer);
    this.hitmTimer = setTimeout(() => (this.hitm.className = 'hitm'), 180);
  }

  combo(n: number): void {
    if (!settings.s.hudCombo || n < 2) {
      this.comboEl.classList.remove('on');
      return;
    }
    this.comboEl.replaceChildren(...comboParts(settings.s.hudStyle.combo, n));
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
    const sumo = r.weapon === ITEMS.stick.name || !!this.host.duel?.pushes;
    const how = r.cause === 'void' ? (r.killedBy >= 0 ? `${killer} knocked you off` : sumo ? 'You stepped off the edge' : 'Fell into the void') : r.cause === 'fall' ? 'Fell too far' : r.cause === 'lava' ? 'Burned in lava' : r.cause === 'ring' ? 'Stayed outside the ring'
      : r.cause === 'blast' && r.killedBy < 0 ? 'Caught in a blast you set off' : `${killer} with ${article(r.weapon || 'hit')}`;
    this.recapEl.append(
      h('div', { class: 'h' }, sumo ? 'Off the ring' : 'You died'),
      h('div', { class: 'row', style: 'gap:8px' }, h('img', { class: 'ico s', src: `/assets/ui/${r.cause === 'hit' ? 'swords' : 'heart'}.png`, alt: '' }), h('span', null, how)),
      h('div', { class: 'kv' },
        sumo ? null : h('div', null, h('b', { class: 'num' }, r.dealt.toFixed(1)), h('span', null, 'damage dealt')),
        sumo ? null : h('div', null, h('b', { class: 'num' }, r.taken.toFixed(1)), h('span', null, 'damage taken')),
        h('div', null, h('b', { class: 'num' }, String(r.hits)), h('span', null, 'hits landed'))));
    this.recapEl.classList.add('on');
  }

  /**
   * The wheel: four emotes at the top, right, bottom and left (1 to 4), and online four quick reactions between them.
   * The one pointed at is lit; null hides it.
   */
  emoteWheel(names: string[] | null, sel = -1, x = 0, y = 0, quick: { text: string; icon: string }[] = []): void {
    if (!names) {
      this.wheelEl.classList.remove('on');
      return;
    }
    const key = [...names, ...quick.map((q) => q.text)].join();
    if (this.wheelEl.dataset['names'] !== key) {
      this.wheelEl.dataset['names'] = key;
      this.wheelEl.classList.toggle('eight', quick.length > 0);
      clear(this.wheelEl);
      ['n', 'e', 's', 'w'].forEach((d, i) => this.wheelEl.append(h('div', { class: `eo ${d}` }, h('i', null, String(i + 1)), names[i] ?? '')));
      quick.forEach((q, i) => this.wheelEl.append(h('div', { class: `eo re r-${['ne', 'se', 'sw', 'nw'][i]}` }, icon(q.icon, 's'), q.text)));
      this.wheelEl.append(h('b', { class: 'ptr' }));
    }
    this.wheelEl.classList.add('on');
    this.wheelEl.querySelectorAll('.eo').forEach((el, i) => el.classList.toggle('on', i === sel));
    (this.wheelEl.querySelector('.ptr') as HTMLElement).style.transform = `translate(${x * 0.28}px, ${y * 0.28}px)`;
  }

  /** Owner tools in this duel: what it says to everybody, or null when there are none. */
  mods(text: string | null): void {
    if (!this.set('mods', text ?? '')) return;
    clear(this.modEl);
    if (text) this.modEl.append(icon('hammer', 's'), h('b', null, 'Owner tools'), h('span', null, text));
    this.modEl.classList.toggle('on', !!text);
  }

  /** A short line when a player emotes, like "Jinx waves", or reacts, like "Jinx: GG" with its icon. */
  emoteLine(who: Who, text: string, ico = ''): void {
    clear(this.emoEl);
    this.emoEl.append(headImg(who.skin, 0, 'hh'), h('b', null, who.nick), ...(who.bot ? [botTag()] : []), ...(ico ? [icon(ico, 's')] : []), h('span', null, text));
    this.emoEl.classList.toggle('re', !!ico);
    this.emoEl.classList.add('on');
    if (this.emoTimer) clearTimeout(this.emoTimer);
    this.emoTimer = setTimeout(() => this.emoEl.classList.remove('on'), 3000);
  }

  /** A line under the crosshair for a moment: what I picked up, or whom I knocked out. */
  gain(text: string, item = '', ico = ''): void {
    this.gainEl.replaceChildren(item ? h('img', { class: 'ico s px', src: `/assets/items/${item}.png`, alt: '' }) : icon(ico || 'star', 's'), h('span', null, text));
    this.gainEl.classList.add('on');
    if (this.gainTimer) clearTimeout(this.gainTimer);
    this.gainTimer = setTimeout(() => this.gainEl.classList.remove('on'), 1900);
  }
  /** My totem saved me: it leaps up before my eyes, turns once and is gone. */
  totem(): void {
    this.totemEl.replaceChildren(h('img', { class: 'px', src: '/assets/items/totem.png', alt: '' }));
    this.gain('Your totem saved you', 'totem');
  }
  private totemEl = h('div', { class: 'totemup', 'aria-hidden': 'true' });
  private gainEl = h('div', { class: 'gain', role: 'status' });
  private gainTimer: ReturnType<typeof setTimeout> | null = null;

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

  /**
   * The Tab scoreboard. Called every frame while the key is held, so it only rebuilds when a number changes; the heads
   * are drawn once (drawing them every frame made the game stutter while Tab was held).
   */
  board(show: boolean, d: Duel, ping: number, pings: number[] = []): void {
    this.boardEl.classList.toggle('on', show);
    if (!show) {
      this.boardKey = '';
      return;
    }
    const pingOf = (i: number): string => {
      const w = this.who[i]!;
      if (w.bot) return '-';
      if (!w.connected && i !== this.me) return 'away';
      const v = i === this.me ? ping : pings[i] ?? 0;
      return this.online ? (v ? `${v} ms` : '...') : '-';
    };
    // Me first, then my team, then the others by rounds won.
    const crowd = this.host.crowd, last = d.mode === 'last', goal = MODES[d.mode].goal, list = this.who.map((_, i) => i);
    const rank = (i: number) => (i === this.me ? -9 : this.host.mate(i) ? -5 : goal ? d.sides[i]! : 0) - (last ? d.score[d.sides[i]!]! / 10 : 0);
    list.sort((a, b) => rank(a) - rank(b) || a - b);
    const vals = list.map((i) => {
      const s = d.stats[i]!;
      return [goal === 'flag' ? s.caps : goal ? s.beds : crowd && !last ? s.kills : d.score[d.sides[i]!], s.hits, s.swings ? Math.round((s.hits / s.swings) * 100) : 0, s.damageDealt.toFixed(1), pingOf(i), s.kills, d.players[i]!.alive] as const;
    });
    const key = JSON.stringify(vals) + this.who.map((w) => w.nick + w.skin).join('|');
    if (key === this.boardKey) return;
    this.boardKey = key;
    this.boardHeads ??= this.who.map((w) => headImg(w.skin, 0, 'hh'));
    clear(this.boardEl);
    const rows = list.map((i, k) => {
      const w = this.who[i]!, [score, hits, acc, dmg, pg, kos, up] = vals[k]!;
      return h('tr', { class: `${i === this.me ? 'you' : ''}${goal ? ` t${d.sides[i]}` : crowd ? (this.host.mate(i) ? ' s0' : ' s1') : ''}${up ? '' : ' down'}` },
        h('td', null, h('span', { class: 'row', style: 'gap:8px' }, this.boardHeads![i]!, w.nick, w.bot ? botTag() : this.tierOf(w, i))),
        h('td', { class: 'num' }, String(score)), last || goal ? h('td', { class: 'num' }, String(kos)) : null, h('td', { class: 'num' }, String(hits)), h('td', { class: 'num' }, `${acc}%`),
        h('td', { class: 'num' }, dmg), h('td', { class: 'num' }, pg));
    });
    this.boardEl.append(h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Player'), h('th', null, goal === 'flag' ? 'Flags' : goal ? 'Beds' : crowd && !last ? 'Knockouts' : 'Rounds'), last || goal ? h('th', null, 'Knockouts') : null, h('th', null, 'Hits'), h('th', null, 'Accuracy'), h('th', null, 'Damage'), h('th', null, 'Ping'))),
      h('tbody', null, ...rows)),
      changedFight(d.rules) || (goal !== 'bed' && d.rules.firstTo !== MODES[d.mode].firstTo) ? h('div', { class: 'brules' }, icon('gear', 's'), this.rulesText) : '',
      h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'Release ', kbd(keyName(settings.s.keys.scoreboard)), ' to close'));
  }

  dispose(): void {
    this.unsub();
    for (const t of [this.bannerTimer, this.hitmTimer, this.comboTimer, this.itemNameTimer, this.emoTimer, this.gainTimer]) if (t) clearTimeout(t);
    this.root.remove();
  }
}

/** "a Diamond Sword", "an Axe", "Crystal" (no article for the crystal blast). */
function article(w: string): string {
  if (w === 'Crystal') return 'a crystal blast';
  if (w === 'TNT') return w;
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
  const look = heldLook(gearNow, id);
  // The plain look is the sprite as it is.
  return look === 'standard' || look === 'plain' ? '' : look;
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
