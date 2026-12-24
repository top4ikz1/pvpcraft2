/**
 * The panel on the shop key (spec section 15: "One key opens the shop; large buttons, favorites row, one-click buy, clear
 * prices. No drag and drop needed."). In BedWars it sells: your starred things come first, on the keys 1 to 6, then
 * everything by group, each with its price in the color of the money and what is missing when you can not pay. In Capture
 * the Flag it is where you pick another kit. The match goes on behind it: you can still walk, and the mouse moves a pointer
 * of the panel's own, so the browser never takes the mouse away from the game and back.
 */
import { h, icon, kbd } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { pointerSvg } from '../core/pointer.ts';
import { ITEMS, KITS, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { ARMORS, GROUP_NAMES, MONEY, MONEY_NAMES, SWORDS, wareOf, waresOf, type Ware, type WareGroup, type WareId } from '../../../shared/src/config/bedwars.ts';
import { MODES, kitsFor } from '../../../shared/src/config/modes.ts';
import type { Beds } from '../../../shared/src/sim/beds.ts';
import type { Host } from './hosts.ts';
import type { Input } from './input.ts';
import { KIT_ART, KIT_LINE } from './kit-art.ts';
import { cloth } from './teams.ts';

/** Pictures of the wares that are no item in your hand (from the icons of the interface). */
const PIC: Partial<Record<WareId, string>> = { armor: 'ui/tunic', alarm: 'ui/bell', slow: 'ui/trap', money: 'ui/gold', sharp: 'ui/swords', guard: 'items/shield', heal: 'ui/heart', arrows: 'items/arrow' };
/** The picture of a ware under /assets, without its ending. */
export const warePic = (id: WareId): string => PIC[id] ?? (id === 'sword' ? 'items/sword-iron' : `items/${ITEMS[wareOf(id)!.give![0]].sprite}`);
const ARMOR_NAMES: Record<string, string> = { cloth: 'Cloth', chain: 'Chain Armor', iron: 'Iron Armor', diamond: 'Diamond Armor', netherite: 'Netherite Armor' };

export class ShopPanel {
  open = false;
  private el = h('div', { class: 'gshop', role: 'dialog', 'aria-modal': 'false' });
  private ptr = h('div', { class: 'gptr', 'aria-hidden': 'true' });
  private x = 0;
  private y = 0;
  private key = '';
  private hov: Element | null = null;
  private said = '';
  /** The kit asked for, until I have it. */
  private want: KitId | null = null;
  /** The buttons on the number keys. */
  private quick: (() => void)[] = [];

  /** `onKit`: another kit was picked. */
  constructor(private root: HTMLElement, private host: Host, private input: Input, private onKit: (k: KitId) => void) {
    root.append(this.el, this.ptr);
  }

  toggle(): void {
    if (this.open) this.close();
    else this.show();
  }
  show(): void {
    if (this.open || !this.host.duel.goal || this.host.duel.goal.back[this.host.me] === -1) return;
    this.open = true;
    this.said = '';
    this.key = '';
    this.root.classList.add('shopping');
    const p = pointerSvg(settings.s.pointer === 'system' ? 'arrow' : settings.s.pointer, settings.s.pointerC);
    this.ptr.innerHTML = p?.svg ?? '';
    this.ptr.style.margin = `${-(p?.y ?? 0)}px 0 0 ${-(p?.x ?? 0)}px`;
    this.frame();
    // The pointer starts on the first thing, not over nothing.
    const first = this.el.querySelector('.wtile')?.getBoundingClientRect();
    this.x = first ? first.left + first.width * 0.5 : innerWidth / 2;
    this.y = first ? first.top + first.height * 0.62 : innerHeight / 2;
    this.point();
    this.input.panel = {
      move: (dx, dy) => {
        this.x = Math.max(2, Math.min(innerWidth - 4, this.x + dx));
        this.y = Math.max(2, Math.min(innerHeight - 4, this.y + dy));
        this.point();
      },
      click: (right) => this.click(right),
      digit: (n) => this.quick[n - 1]?.(),
    };
    sound.ui('open');
  }
  close(quiet = false): void {
    if (!this.open) return;
    this.open = false;
    this.input.panel = null;
    this.root.classList.remove('shopping');
    this.hov = null;
    if (!quiet) sound.ui('close');
  }

  private point(): void {
    this.ptr.style.transform = `translate(${this.x}px, ${this.y}px)`;
    const on = document.elementFromPoint(this.x, this.y)?.closest('.gshop button') ?? null;
    if (on === this.hov) return;
    this.hov?.classList.remove('hov');
    on?.classList.add('hov');
    this.hov = on;
  }
  private click(right: boolean): void {
    const b = document.elementFromPoint(this.x, this.y)?.closest<HTMLElement>('.gshop button');
    if (!b) {
      // Beside the panel: back to the match.
      if (!document.elementFromPoint(this.x, this.y)?.closest('.gshop')) this.close();
      return;
    }
    if (right) b.closest('.wtile')?.querySelector<HTMLElement>('.wstar')?.click();
    else b.click();
  }

  /** Per frame while it is open: builds itself again when something changed. */
  frame(): void {
    if (!this.open) return;
    const { host } = this, { duel: d, me } = host, g = d.goal!;
    if (g.back[me] === -1 || d.phase === 'roundEnd' || d.phase === 'matchEnd') return this.close(true);
    if (this.want && host.kit === this.want) this.want = null;
    const beds = host.beds, s = settings.s;
    const key = beds
      ? JSON.stringify([beds.purse[me], beds.team[d.sides[me]!], beds.canShop(me), g.back[me]! > 0, s.shopFavs, this.said, waresOf(beds.kind).map((w) => beds.whyNot(me, w.id) || d.players[me]!.inv.map((x) => `${x.id}${x.n}`).join()), s.keys.shop])
      : JSON.stringify([host.kit, this.want, g.back[me]! > 0, d.phase, this.said, s.keys.shop]);
    if (key === this.key) return;
    this.key = key;
    this.quick = [];
    if (beds) this.shop(beds);
    else this.kits();
    this.hov = null;
    this.point();
  }

  private head(pic: string, title: string, sub: string, right: (Node | null)[]): HTMLElement {
    return h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(pic)), h('div', { class: 'col', style: 'gap:0;min-width:0' }, h('h2', null, title), h('span', { class: 'phsub' }, sub)), h('span', { class: 'meta' }, ...right, h('span', { class: 'wclose' }, kbd(keyName(settings.s.keys.shop)), 'Close')));
  }

  // ------------------------------------------------------------------ BedWars: the shop
  /** What the next one is called, and its picture. */
  private next(beds: Beds, w: Ware): { name: string; pic: string; n: number } {
    const p = beds.purse[this.host.me]!, item = (id: ItemId) => `items/${id === 'wool' ? `wool-${cloth(this.host.duel.sides[this.host.me]!)}` : ITEMS[id].sprite}`;
    if (w.id === 'sword') {
      const l = SWORDS[beds.kind], id = l[Math.min(p.sword + 1, l.length - 1)]!.id;
      return { name: ITEMS[id].name, pic: item(id), n: 0 };
    }
    if (w.id === 'armor') {
      const l = ARMORS[beds.kind];
      return { name: ARMOR_NAMES[l[Math.min(p.armor + 1, l.length - 1)]!.id]!, pic: PIC.armor!, n: 0 };
    }
    return { name: w.name, pic: PIC[w.id] ?? item(w.give![0]), n: w.id === 'arrows' ? 6 : (w.give?.[1] ?? 0) };
  }
  private buy(w: Ware): void {
    const no = this.host.act({ do: 'buy', id: w.id });
    this.said = no ? `${w.name}: ${no.charAt(0).toLowerCase()}${no.slice(1)}` : '';
    if (no) sound.ui('error');
  }
  private star(id: WareId): void {
    const list = settings.s.shopFavs, on = list.includes(id);
    if (!on && list.length >= 6) {
      this.said = 'Six stars are the most. Take one away first.';
      return sound.ui('error');
    }
    settings.set('shopFavs', on ? list.filter((x) => x !== id) : [...list, id]);
    sound.ui('toggle');
  }
  private tile(beds: Beds, w: Ware, digit = 0): HTMLElement {
    const me = this.host.me, price = beds.price(me, w.id), no = beds.whyNot(me, w.id), { name, pic, n } = this.next(beds, w), purse = beds.purse[me]!;
    const short = price ? price[1] - purse[price[0]] : 0, fav = settings.s.shopFavs.includes(w.id), done = !price;
    const go = () => this.buy(w);
    if (digit) this.quick[digit - 1] = go;
    const star = h('button', { class: `wstar${fav ? ' on' : ''}`, type: 'button', tabindex: '-1', 'aria-label': `${fav ? 'Take the star from' : 'Star'} ${w.name}`, onclick: () => this.star(w.id) }, icon('star', 's'));
    const b = h('button', { class: `wbuy${digit ? ' big' : ''}`, type: 'button', tabindex: '-1', 'data-buy': w.id, 'aria-label': `${name}${price ? `, ${price[1]} ${MONEY_NAMES[price[0]]}` : ''}`, onclick: go },
      h('span', { class: 'wpic' }, h('img', { class: 'px', src: `/assets/${pic}.png`, alt: '' }), n > 1 ? h('em', { class: 'num' }, String(n)) : null),
      h('span', { class: 'wtx' }, h('b', null, name), digit ? null : h('i', null, w.what)),
      done ? h('span', { class: 'wprice have' }, icon('check', 's'), w.group === 'trap' ? 'Set' : 'Have it') : h('span', { class: `wprice ${price[0]}${short > 0 ? ' short' : ''}` }, icon(price[0], 's'), h('span', { class: 'num' }, String(price[1]))),
      digit ? kbd(String(digit)) : null);
    return h('div', { class: `wtile${done ? ' done' : no ? ' no' : ' yes'}`, title: no }, b, star);
  }
  private shop(beds: Beds): void {
    const me = this.host.me, all = waresOf(beds.kind), here = beds.canShop(me), favs = settings.s.shopFavs.flatMap((id) => all.find((w) => w.id === id) ?? []).slice(0, 6), purse = beds.purse[me]!;
    const group = (g: WareGroup) => { const l = all.filter((w) => w.group === g); return l.length ? [h('h3', { class: 'kh' }, GROUP_NAMES[g]), h('div', { class: `wgrid g-${g}` }, ...l.map((w) => this.tile(beds, w)))] : []; };
    const side = [...group('trap'), ...group('base')];
    this.el.className = `gshop card hc-red ${beds.kind}${here ? '' : ' far'}`;
    this.el.setAttribute('aria-label', 'Shop');
    this.el.replaceChildren(
      this.head('coin', 'SHOP', beds.kind === 'quick' ? 'The small shop' : 'The big shop', MONEY.map((m) => h('span', { class: `gm ${m}${purse[m] ? '' : ' none'}`, title: MONEY_NAMES[m] }, icon(m), h('b', { class: 'num' }, String(purse[m]))))),
      favs.length ? h('div', { class: 'wfavs', role: 'group', 'aria-label': 'Your favorites' }, ...favs.map((w, i) => this.tile(beds, w, i + 1))) : h('div', { class: 'wnofav' }, icon('star', 's'), 'Star a thing and it stands here, on the keys 1 to 6'),
      h('div', { class: 'wcols' }, h('div', { class: 'wcol' }, ...group('gear')), side.length ? h('div', { class: 'wcol' }, ...side) : null),
      h('div', { class: `wnote${this.said || !here ? ' bad' : ''}`, role: 'status' }, this.said || (!here ? 'Go back to your base to buy.' : beds.back[me]! > 0 ? 'You are not back yet: swords, armor, traps and upgrades can be bought already.' : 'One click buys. The star, or a right click, puts a thing in your first row.')));
  }

  // ------------------------------------------------------------------ Capture the Flag: another kit
  private kits(): void {
    const { host } = this, d = host.duel, now = host.kit, start = d.phase === 'countdown', set = this.want ?? now;
    const tiles = kitsFor(d.mode).map((id, i) => {
      const go = () => {
        host.act({ do: 'kit', kit: id });
        this.want = id === now ? null : id;
        this.onKit(id);
        sound.ui('click');
      };
      this.quick[i] = go;
      return h('div', { class: `wtile kit${set === id ? ' on' : ''} yes` }, h('button', { class: 'wbuy', type: 'button', tabindex: '-1', 'data-kit': id, onclick: go },
        h('span', { class: 'wpic' }, h('img', { class: 'px', src: `/assets/items/${KIT_ART[id]}.png`, alt: '' })), h('span', { class: 'wtx' }, h('b', null, KITS[id].name), h('i', null, KIT_LINE[id])),
        now === id ? h('span', { class: 'wprice have' }, 'Now') : this.want === id ? h('span', { class: 'wprice next' }, 'Next') : null, i < 9 ? kbd(String(i + 1)) : null));
    });
    this.el.className = 'gshop card hc-blue kits';
    this.el.setAttribute('aria-label', 'Pick a kit');
    this.el.replaceChildren(this.head('swords', 'YOUR KIT', MODES[d.mode].name, []), h('div', { class: 'wgrid g-kit' }, ...tiles),
      h('div', { class: 'wnote', role: 'status' }, start ? 'You start with the kit you pick.' : this.want ? `You are ${KITS[this.want].name} the next time you come back.` : 'A new kit is yours the next time you come back.'));
  }

  dispose(): void {
    this.close(true);
    this.el.remove();
    this.ptr.remove();
  }
}
