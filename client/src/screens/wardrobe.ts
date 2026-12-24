/**
 * The pickers for everything you can wear or use (spec section 22): item cards with a picture of the real thing, your
 * own colors, a look for single weapons, and the goal and progress on anything still locked. Customize and the
 * first-time setup (section 27) both use them, so they can never offer different things. A picker only says what
 * changed (`host.save`); undo, saving and telling the other players belong to the screen.
 */
import { h, btn, icon, item, nameStyle } from '../core/dom.ts';
import { toast } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { accentHex } from '../core/theme.ts';
import { SWATCH } from '../core/swatches.ts';
import {
  BADGES_MAX, BANNER_COLORS, BANNER_DEFAULT, BANNER_EMBLEMS, BANNER_PATTERNS, SHOWCASE, SHOWCASE_DEFAULT, SHOWCASE_MAX, decodeBanner, encodeBanner,
  statValue, type Banner,
} from '../core/custom.ts';
import type { CharacterView } from '../game/menu-scene.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { crestSrc } from '../game/tier-art.ts';
import { figureUrl, headUrlNow, skinEntry, type Crop } from '../game/skin-art.ts';
import { badgePicture, fxPicture, itemPicture, kitWeaponSprite, poseShot, soundPicture } from '../game/cos-art.ts';
import { bannerCanvas, bannerChoice } from '../game/banner-art.ts';
import { CATALOG, CAT_NAMES, UNLOCK_WORD, cosItem, itemsOf, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { appearanceOf, encodeAppearance, premadeOf, randomLook, wearPremade, type AccId, type Appearance, type Look, type WearColors } from '../../../shared/src/cosmetics/look.ts';
import { LOOK_WEAPONS, effectLook, encodeGear, gearOf, shieldLook, type Gear, type GearColor, type LookWeapon } from '../../../shared/src/cosmetics/gear.ts';
import type { StatKey } from '../../../shared/src/cosmetics/goals.ts';
import { goalProgress } from '../../../shared/src/cosmetics/unlocks.ts';
import { priceNow } from '../../../shared/src/progress/shop.ts';
import { rarityOf } from '../../../shared/src/progress/coins.ts';
import { comma } from './purse.ts';
import { ITEMS, KITS, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { openSkinEditor } from './skin-editor.ts';

export type Group = Cat | 'body' | 'draw' | 'banner' | 'stats';
export const GROUP_NAMES: Record<Group, string> = { ...CAT_NAMES, body: 'Body and face', draw: 'Draw or upload', banner: 'Banner', stats: 'Showcased stats' };
/** Groups that are panels rather than lists of items. */
export const PANELS: Group[] = ['body', 'draw', 'banner', 'stats'];

/** Everything a pick can change. */
export interface Worn {
  skin: string; gear: string; emotes: string[]; hitSound: string; banner: string; badges: string[]; showcase: string[];
}
export const worn = (): Worn => ({
  skin: account.skin, gear: settings.s.gear, emotes: [...settings.s.emotes], hitSound: settings.s.hitSound, banner: settings.s.banner, badges: [...settings.s.badges],
  showcase: [...settings.s.showcase],
});

export interface WardrobeHost {
  /** Save and draw again. False when nothing changed. */
  save(next: Partial<Worn>): boolean;
  view(): CharacterView | null;
  /** Draw the screen again (a try-on started or ended, another weapon was chosen). */
  redraw(): void;
  /** Which items the lists show. */
  pass(c: CosItem): boolean;
  /** The kit whose weapons the character holds and the cards show. */
  kit(): KitId;
}

/** What each weapon with a look of its own is shown as. */
const SHOWN_AS: Record<LookWeapon, ItemId> = { axe: 'diamond_axe', mace: 'mace', spear: 'diamond_spear', bow: 'bow' };
const WEAPON_NAMES: Record<LookWeapon, string> = { axe: 'Axe', mace: 'Mace', spear: 'Spear', bow: 'Bow' };

/** Where an accessory shows best: on the head, the chest, or from behind. */
const ACC_SEEN: Partial<Record<AccId, ['front' | 'back', Crop]>> = {
  glasses: ['front', 'head'], shades: ['front', 'head'], mask: ['front', 'head'], headphones: ['front', 'head'], flower: ['front', 'head'],
  jetpack: ['back', 'chest'], guitar: ['back', 'chest'], shell: ['back', 'chest'], butterfly: ['back', 'chest'], dragonw: ['back', 'chest'], scroll: ['back', 'chest'], plush: ['back', 'chest'],
  backpack: ['back', 'chest'], quiver: ['back', 'chest'], wings: ['back', 'chest'], satchel: ['back', 'chest'], tail: ['back', 'chest'],
};
const onBack = (acc: string) => ACC_SEEN[acc as AccId]?.[0] === 'back';

/** The second color of each top, by what it is on that top ('' when it has none). Hair ties use the same color. */
const DETAIL: Record<Look['top'], string> = {
  jacket: 'Shirt', hoodie: 'Strings', armor: 'Metal', sweater: 'Band', vest: 'Shirt', robe: 'Trim', tank: 'Stripe', tee: '',
  striped: 'Stripes', overalls: 'Shirt', suit: 'Tie', raglan: 'Sleeves', jersey: 'Number', poncho: 'Pattern', flannel: 'Checks', puffer: 'Zip',
};
const TIED: Look['hairStyle'][] = ['ponytail', 'braids', 'pigtails'];

/** Colors for effects, shields and grips: bright ones that read on the dark world, and two plain ones. */
const BRIGHT = ['ff5a5a', 'ff9a4a', 'ffd34d', 'a6e05a', '6fe3b4', '5ee6f0', '4c8dff', 'b79bff', 'ff7ae0', 'ffffff', '2b2d36'];

const pct = (f: number) => `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`;
export const short = (n: number) => (n >= 10_000 ? `${Math.floor(n / 1000)}k` : String(n));

/** The picture beside a goal: the thing you do it with. */
export function goalArt(stat: StatKey, n = 0): HTMLElement {
  if (stat === 'tier' && n) return h('img', { class: 'px', src: crestSrc(n - 1), alt: '', draggable: 'false' });
  if (stat.startsWith('kit:')) return item(KIT_ART[stat.slice(4) as KitId]);
  const items: Partial<Record<StatKey, string>> = { blocked: 'shield', broken: 'axe', smashes: 'mace', arrows: 'bow', blasts: 'crystal', flawless: 'golden-apple' };
  const icons: Partial<Record<StatKey, string>> = {
    wins: 'trophy', played: 'swords', duels: 'swords', streak: 'fire', botwins: 'head', bots: 'head', expert: 'head', hits: 'target', crits: 'star', damage: 'heart',
    combo: 'combo', combop: 'combo', sprint: 'run', rankwins: 'crown', dailies: 'list', weeklies: 'calendar', events: 'moon', level: 'xp', rung: 'stairs', bosses: 'bot', teamwins: 'people', lastwins: 'crown', flagwins: 'flag', bedwins: 'bed', sweeps: 'crown', maps: 'picture', lessons: 'star', tutorial: 'star',
  };
  return items[stat] ? item(items[stat]!) : icon(icons[stat] ?? 'star');
}

/** "7 of 10" as a bar, for a locked item with a goal. */
export function goalBar(c: CosItem): HTMLElement | null {
  const g = goalProgress(c, account.progress);
  if (!g) return null;
  return h('span', { class: 'gp', role: 'img', 'aria-label': `${g.have} of ${g.n}` }, h('i', { style: `width:${pct(g.f)}` }), h('b', { class: 'num' }, `${short(g.have)} / ${short(g.n)}`));
}

// ------------------------------------------------------------------ pictures of the character, a few at a time

const pictures = new Map<string, string>();
const jobs: { el: HTMLElement; run: () => void }[] = [];
let drawing = false;
/**
 * Draw pictures in the time between frames: a page of forty characters opens at once on a slow computer and fills in,
 * instead of holding everything up until the last one is drawn.
 */
function soon(el: HTMLElement, run: () => void): void {
  jobs.push({ el, run });
  if (drawing) return;
  drawing = true;
  const go = () => {
    const t = performance.now();
    while (jobs.length && performance.now() - t < 7) {
      const j = jobs.shift()!;
      if (j.el.isConnected) j.run();
    }
    if (jobs.length) requestAnimationFrame(go);
    else drawing = false;
  };
  requestAnimationFrame(go);
}

type Pic = { cube: true } | { side: 'front' | 'back'; crop: Crop };
/** A picture of the character with this look: the block-like head, or a flat close-up. */
export function lookPicture(code: string, p: Pic, cls: string): HTMLImageElement {
  const im = h('img', { class: `px art ${cls}`, alt: '', draggable: 'false' });
  const key = 'cube' in p ? `cube|${code}` : `${p.side}|${p.crop}|${code}`;
  const make = () => ('cube' in p ? headUrlNow(code) : figureUrl(code, p.side, p.crop));
  const have = pictures.get(key);
  if (have) {
    im.src = have;
    return im;
  }
  const upload = !!appearanceOf(code).upload;
  soon(im, () => {
    // An uploaded skin is a file that may still be on its way.
    if (upload) void skinEntry(code).ready.then(() => (im.src = make()));
    else {
      const url = make();
      if (pictures.size > 700) pictures.clear();
      pictures.set(key, url);
      im.src = url;
    }
  });
  return im;
}

export class Wardrobe {
  /** A locked item being tried on: shown on the character only. */
  trying: { item: CosItem; skin: string; gear: string } | null = null;
  /** The weapon whose own look is being picked, or '' for the look every weapon shares. */
  slot: '' | LookWeapon = '';

  constructor(private host: WardrobeHost) {}

  get app(): Appearance {
    return appearanceOf(account.skin);
  }
  get gear(): Gear {
    return gearOf(settings.s.gear);
  }
  /** What the character shows now, with an item being tried on. */
  get shownSkin(): string {
    return this.trying?.skin ?? account.skin;
  }
  get shownGear(): string {
    return this.trying?.gear ?? settings.s.gear;
  }

  setApp(p: Partial<Appearance>): void {
    this.host.save({ skin: encodeAppearance({ ...this.app, ...p }) });
  }
  setLook(p: Partial<Look>): void {
    const a = this.app;
    this.host.save({ skin: encodeAppearance({ ...a, upload: '', look: { ...a.look, ...p } }) });
  }
  setGear(p: Partial<Gear>): void {
    this.host.save({ gear: encodeGear({ ...this.gear, ...p }) });
  }

  // ---------------------------------------------------------------- what you wear

  /** The item of your main weapon in the kit shown, or of the weapon whose look is being picked. */
  held(): ItemId {
    if (this.slot) return SHOWN_AS[this.slot];
    return KITS[this.host.kit()].hotbar[0]?.[0] ?? 'diamond_sword';
  }

  isOn(c: CosItem): boolean {
    const a = this.app, g = this.gear;
    switch (c.cat) {
      case 'skin': return !a.upload && premadeOf(a.look) === c.id;
      case 'hair': return a.look.hairStyle === c.id;
      case 'face': return a.look.face === c.id;
      case 'top': return a.look.top === c.id;
      case 'bottom': return a.look.bottom === c.id;
      case 'shoes': return a.look.shoes === c.id;
      case 'cape': return a.cape === c.id;
      case 'hat': return a.hat === c.id;
      case 'acc': return a.acc === c.id;
      case 'emote': return settings.s.emotes.includes(c.id);
      case 'hitsound': return settings.s.hitSound === c.id;
      case 'badge': return settings.s.badges.includes(c.id);
      case 'weapon': return (this.slot ? g[this.slot] : g.weapon) === c.id;
      default: return g[c.cat] === c.id;
    }
  }

  /** What the character would look like with this item: for its card, trying it on and picking it. */
  withItem(c: CosItem): { skin: string; gear: string } {
    const a = this.app;
    const look = (p: Partial<Look>) => ({ skin: encodeAppearance({ ...a, upload: '', look: { ...a.look, ...p } }), gear: settings.s.gear });
    const wear = (p: Partial<Appearance>) => ({ skin: encodeAppearance({ ...a, ...p }), gear: settings.s.gear });
    switch (c.cat) {
      case 'skin': return { skin: encodeAppearance(wearPremade(a, c.id)), gear: settings.s.gear };
      case 'hair': return look({ hairStyle: c.id as Look['hairStyle'] });
      case 'face': return look({ face: c.id as Look['face'] });
      case 'top': return look({ top: c.id as Look['top'] });
      case 'bottom': return look({ bottom: c.id as Look['bottom'] });
      case 'shoes': return look({ shoes: c.id as Look['shoes'] });
      case 'cape': return wear({ cape: c.id as Appearance['cape'] });
      case 'hat': return wear({ hat: c.id as Appearance['hat'] });
      case 'acc': return wear({ acc: c.id as AccId });
      case 'emote': case 'hitsound': case 'badge': return { skin: account.skin, gear: settings.s.gear };
      case 'weapon': return { skin: account.skin, gear: encodeGear({ ...this.gear, [this.slot || 'weapon']: c.id }) };
      default: return { skin: account.skin, gear: encodeGear({ ...this.gear, [c.cat]: c.id }) };
    }
  }

  /** Turn the character so this group (or this accessory) shows, and put the right things in its hands. */
  face(gid: Group, acc = this.app.acc): void {
    const v = this.host.view();
    if (!v) return;
    const k = KITS[this.host.kit()];
    v.setHeld(gid === 'weapon' ? this.held() : k.hotbar[0]?.[0] ?? 'diamond_sword', gid === 'shield' ? 'shield' : k.offhand?.[0] ?? null);
    v.block(gid === 'shield');
    v.turn(gid === 'cape' || (gid === 'acc' && onBack(acc)) ? 160 : -20);
  }

  /** Play what an item does on the character. */
  private show(c: CosItem, gear: string): void {
    const v = this.host.view();
    if (!v) return;
    if (c.cat === 'pose' || c.cat === 'emote') v.act(c.id, c.cat);
    else if (c.cat === 'trail' || c.cat === 'hitfx' || c.cat === 'kill') v.fx(c.cat, effectLook(gearOf(gear), c.cat));
    else if (c.cat === 'weapon' || c.cat === 'shield') v.swing();
    else if (c.cat === 'acc') this.face('acc', c.id as AccId);
  }

  /** Save, and end a try-on even when what you pick is what you already wear. */
  private put(next: Partial<Worn>): void {
    const was = this.trying;
    this.trying = null;
    if (!this.host.save(next) && was) this.host.redraw();
  }

  pick(c: CosItem): void {
    const w = this.withItem(c);
    sound.ui('toggle');
    if (!account.owns(c)) {
      // Try it on: the character shows it, but it cannot be worn until it is earned.
      this.trying = { item: c, ...w };
      this.host.redraw();
      this.face(c.cat === 'face' ? 'body' : c.cat, c.id as AccId);
      this.show(c, w.gear);
      if (c.cat === 'hitsound') sound.hit(c.id);
      return;
    }
    const list = (key: 'emotes' | 'badges', max: number, what: string) => {
      const cur = settings.s[key];
      if (cur.includes(c.id)) this.host.save({ [key]: cur.filter((x) => x !== c.id) });
      // Badges you have not earned yet may still be in the list (an older record): they give way first.
      else if (cur.filter((x) => account.has(c.cat, x)).length >= max) toast(`${what} at most. Untick one first.`, 'bad');
      else this.host.save({ [key]: [...cur.filter((x) => account.has(c.cat, x)), c.id] });
    };
    if (c.cat === 'emote') list('emotes', 4, 'Four emotes');
    else if (c.cat === 'badge') list('badges', BADGES_MAX, `${BADGES_MAX} badges`);
    else if (c.cat === 'hitsound') {
      sound.hit(c.id);
      this.host.save({ hitSound: c.id });
    } else if (c.cat === 'title') this.setGear({ title: this.isOn(c) ? '' : c.id });
    else this.put({ skin: w.skin, gear: w.gear });
    this.show(c, w.gear);
  }

  /** A new look from parts that go together, with a cape, hat or accessory now and then (section 27). */
  randomize(): void {
    const some = <T extends 'cape' | 'hat' | 'acc'>(cat: T, chance: number): Appearance[T] => {
      const mine = itemsOf(cat).filter((c) => c.id !== 'none' && account.owns(c));
      return (Math.random() < chance ? mine[Math.floor(Math.random() * mine.length)]?.id ?? 'none' : 'none') as Appearance[T];
    };
    this.setApp({ look: randomLook(Math.random), upload: '', cape: some('cape', 0.5), hat: some('hat', 0.45), acc: some('acc', 0.45), capeC: '', capeC2: '', hatC: '', accC: '' });
  }

  /** Random weapon looks and effects, from the ones you may use. */
  randomizeEffects(): void {
    const any = (cat: Cat) => {
      const mine = itemsOf(cat).filter((c) => account.owns(c) && c.id !== 'none');
      return mine[Math.floor(Math.random() * mine.length)]!.id;
    };
    this.setGear({
      weapon: any('weapon'), shield: any('shield'), trail: any('trail'), hitfx: any('hitfx'), kill: any('kill'), pose: any('pose'),
      trailC: '', hitC: '', killC: '', shieldC: '', shieldC2: '', gripC: '', axe: '', mace: '', spear: '', bow: '',
    });
  }

  // ---------------------------------------------------------------- cards

  private art(c: CosItem, live: () => boolean): HTMLElement | null {
    const w = this.withItem(c), g = gearOf(w.gear);
    const flat = (side: 'front' | 'back', crop: Crop, cls: string) => lookPicture(w.skin, { side, crop }, cls);
    switch (c.cat) {
      case 'skin': return flat('front', 'bust', 'bust');
      // Ponytails, buns and braids are at the back: show both sides.
      case 'hair': return h('span', { class: 'art two' }, lookPicture(w.skin, { cube: true }, 'head'), flat('back', 'head', 'close'));
      case 'face': return flat('front', 'head', 'close');
      case 'hat': return flat('front', 'head', 'close');
      case 'top': return flat('front', 'chest', 'close');
      case 'bottom': case 'shoes': return flat('front', 'legs', 'legs');
      case 'cape': return flat('back', 'chest', 'close');
      case 'acc': return flat(...(ACC_SEEN[c.id as AccId] ?? ['front', 'chest']), 'close');
      case 'weapon': {
        const sprite = this.slot ? ITEMS[SHOWN_AS[this.slot]].sprite : kitWeaponSprite(this.host.kit());
        return itemPicture(sprite, c.id + (g.gripC ? `~${g.gripC}` : ''));
      }
      case 'shield': return itemPicture('shield', shieldLook(g));
      case 'trail': case 'hitfx': case 'kill':
        return fxPicture(c.cat, effectLook(g, c.cat), {
          skin: account.skin, weapon: kitWeaponSprite(this.host.kit()), accent: accentHex(), live, weaponLook: g.weapon + (g.gripC ? `~${g.gripC}` : ''),
        });
      case 'hitsound': return soundPicture(c.id, accentHex());
      case 'badge': return badgePicture(c.id, accentHex());
      case 'pose': case 'emote': {
        const im = h('img', { class: 'px art shot', alt: '', width: 72, height: 96 });
        void poseShot(account.skin, settings.s.gear, KITS[this.host.kit()].hotbar[0]?.[0] ?? null, c.id, c.cat).then((url) => url && (im.src = url));
        return im;
      }
      case 'namecolor': return h('span', { class: 'art nmc nmrun', style: nameStyle(c.color) }, account.user?.nick ?? 'You');
      case 'title': return null;
    }
  }

  /** The picture of an item on its own (the Unlocks list, the unlock screen). */
  picture(c: CosItem): HTMLElement | null {
    return this.art(c, () => false);
  }

  grid(cat: Cat, items: CosItem[], first: HTMLElement | null = null): HTMLElement {
    const multi = cat === 'emote' || cat === 'badge';
    const g = h('div', { class: `cust-grid g-${cat}`, role: 'listbox', 'aria-label': CAT_NAMES[cat], 'aria-multiselectable': multi ? 'true' : null });
    if (first) g.append(first);
    for (const c of items) {
      const on = this.isOn(c), locked = !account.owns(c), trying = this.trying?.item === c, price = locked ? priceNow(c, Date.now()) : null;
      const b = h('button', {
        class: `cust-item${on && !locked ? ' on' : ''}${locked ? ' locked' : ''}${trying ? ' trying' : ''}${price ? ' sale' : ''}`, type: 'button', role: 'option', style: price ? `--ra:#${rarityOf(price).color}` : null, 'aria-selected': String(on && !locked),
        'data-item': `${c.cat}:${c.id}`, title: price ? `${rarityOf(price).name}: ${comma(price)} coins. Click to try it on` : locked ? `${UNLOCK_WORD[c.unlock!.by]}: ${c.unlock!.how}` : c.desc ?? null,
      });
      const art = this.art(c, () => b.isConnected && (b.matches(':hover') || b.classList.contains('on') || b.classList.contains('trying')));
      if (art) b.append(art);
      b.append(h('span', { class: 'nm' }, c.name));
      if (price) b.append(h('span', { class: 'price' }, icon('coin', 's'), comma(price)));
      else if (locked) {
        b.append(h('span', { class: 'how lk' }, icon('lock', 's'), c.unlock!.how));
        const bar = goalBar(c);
        if (bar) b.append(bar);
      } else if (c.desc && !art) b.append(h('span', { class: 'how' }, c.desc));
      b.addEventListener('click', () => this.pick(c));
      b.addEventListener('pointerenter', () => (art as (HTMLCanvasElement & { play?: () => void }) | null)?.play?.());
      g.append(b);
    }
    return g;
  }

  // ---------------------------------------------------------------- colors and choices

  /** A row of colors and "Any". With `own` set, the first one goes back to the item's own color (''). */
  colorRow(label: string, swatches: readonly string[], value: string, set: (c: string) => void, own = ''): HTMLElement {
    const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
    const add = (c: string, title: string, cls = '') => {
      const b = h('button', { class: `sw${cls}${c === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(c === value), 'aria-label': title, title: c ? null : title, style: c ? `background:#${c}` : null });
      b.addEventListener('click', () => {
        sound.ui('toggle');
        set(c);
      });
      sw.append(b);
    };
    if (own) add('', own, ' own');
    for (const c of swatches) add(c, `#${c}`);
    const any = h('input', { type: 'color', class: 'anycolor', value: `#${value || 'ffffff'}`, 'aria-label': `${label}: any color`, title: 'Any color' });
    any.addEventListener('change', () => set(any.value.slice(1).toLowerCase()));
    sw.append(h('label', { class: `anyw${value && !swatches.includes(value) ? ' on' : ''}`, title: 'Any color' }, any, h('span', { class: 'tiny' }, 'Any')));
    return h('div', { class: 'cust-row' }, h('b', null, label), sw);
  }

  seg(opts: [string, string][], value: string, set: (v: string) => void, label = ''): HTMLElement {
    const s = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label || null });
    for (const [v, text] of opts) {
      const b = h('button', { type: 'button', class: v === value ? 'on' : '', role: 'radio', 'aria-checked': String(v === value) }, text);
      b.addEventListener('click', () => {
        if (v === value) return;
        sound.ui('toggle');
        set(v);
      });
      s.append(b);
    }
    return s;
  }

  private wearColor(label: string, k: keyof WearColors, own: string): HTMLElement {
    return this.colorRow(label, SWATCH.cloth, this.app[k], (c) => this.setApp({ [k]: c }), own);
  }
  private gearColor(label: string, k: GearColor, own: string, show?: 'trail' | 'hitfx' | 'kill'): HTMLElement {
    return this.colorRow(label, BRIGHT, this.gear[k], (c) => {
      this.setGear({ [k]: c });
      if (show) this.host.view()?.fx(show, effectLook(this.gear, show));
      else this.host.view()?.swing();
    }, own);
  }

  // ---------------------------------------------------------------- one group

  panel(gid: Group): HTMLElement[] {
    const a = this.app, l = a.look, g = this.gear;
    if (gid === 'draw') return [this.drawPanel()];
    if (gid === 'banner') return this.bannerPanel();
    if (gid === 'stats') return this.statsPanel();
    const out: HTMLElement[] = [];
    const note = (text: string) => out.push(h('p', { class: 'muted small' }, text));
    if (a.upload && ['skin', 'body', 'hair', 'top', 'bottom', 'shoes'].includes(gid)) {
      out.push(h('div', { class: 'cust-note', role: 'note' }, h('span', null, 'You are wearing your own drawn skin. Picking a part here switches back to your parts look; Undo brings the drawn skin back.')));
    }
    if (gid === 'body') {
      out.push(
        this.colorRow('Skin tone', SWATCH.skin, l.skin, (c) => this.setLook({ skin: c })),
        this.colorRow('Eyes', SWATCH.eyes, l.eyes, (c) => this.setLook({ eyes: c })),
        h('div', { class: 'cust-row' }, h('b', null, 'Arms'), this.seg([['slim', 'Slim (3 pixels)'], ['classic', 'Classic (4 pixels)']], l.arms, (v) => this.setLook({ arms: v as Look['arms'] }), 'Arms')),
        h('h3', { class: 'cust-sub' }, 'Face'));
      const faces = itemsOf('face').filter((c) => this.host.pass(c));
      out.push(faces.length ? this.grid('face', faces) : h('p', { class: 'muted' }, 'No face matches this filter.'));
      return out;
    }
    let first: HTMLElement | null = null;
    switch (gid) {
      case 'hair': case 'top': {
        // One color is both the top's second color and the hair tie, so its row says what it changes.
        const uses = [DETAIL[l.top], TIED.includes(l.hairStyle) ? 'Hair tie' : ''].filter(Boolean);
        if (gid === 'hair') out.push(this.colorRow('Hair color', SWATCH.hair, l.hair, (c) => this.setLook({ hair: c })));
        else if (l.top !== 'armor') out.push(this.colorRow('Color', SWATCH.cloth, l.topColor, (c) => this.setLook({ topColor: c })));
        if (uses.length && (gid === 'top' || uses.includes('Hair tie'))) {
          if (gid === 'hair') uses.reverse();
          out.push(this.colorRow(uses.map((u, i) => (i ? u.toLowerCase() : u)).join(' and '), SWATCH.cloth, l.detail, (c) => this.setLook({ detail: c })));
        }
        break;
      }
      case 'bottom': out.push(this.colorRow('Color', SWATCH.dark, l.bottomColor, (c) => this.setLook({ bottomColor: c }))); break;
      case 'shoes':
        out.push(this.colorRow('Color', SWATCH.shoe, l.shoeColor, (c) => this.setLook({ shoeColor: c })), this.colorRow('Sole', SWATCH.shoe, l.sole, (c) => this.setLook({ sole: c })));
        break;
      case 'cape':
        if (a.cape !== 'none') out.push(this.wearColor('Cloth', 'capeC', "The cape's own color"), this.wearColor('Pattern', 'capeC2', "The cape's own color"));
        break;
      case 'hat':
        if (a.hat !== 'none') out.push(this.wearColor('Hat color', 'hatC', "The hat's own color"));
        break;
      case 'acc':
        if (a.acc !== 'none') out.push(this.wearColor('Color', 'accC', "The accessory's own color"));
        break;
      case 'weapon':
        note('The blade or head keeps its material: diamond and netherite always look like themselves. A look changes the grip, engraving and trim.');
        out.push(h('div', { class: 'cust-row' }, h('b', null, 'Look for'),
          this.seg([['', 'Every weapon'], ...LOOK_WEAPONS.map((w): [string, string] => [w, g[w] ? `${WEAPON_NAMES[w]}: ${cosItem('weapon', g[w])?.name ?? ''}` : WEAPON_NAMES[w]])], this.slot, (v) => {
            this.slot = v as '' | LookWeapon;
            this.trying = null;
            this.face('weapon');
            this.host.redraw();
          }, 'Which weapon')));
        out.push(this.gearColor('Grip color', 'gripC', "The look's own color"));
        if (this.slot) {
          const slot = this.slot;
          first = h('button', { class: `cust-item${g[slot] ? '' : ' on'}`, type: 'button', role: 'option', 'aria-selected': String(!g[slot]), title: `The ${WEAPON_NAMES[slot].toLowerCase()} looks like your other weapons` },
            itemPicture(ITEMS[SHOWN_AS[slot]].sprite, g.weapon + (g.gripC ? `~${g.gripC}` : '')), h('span', { class: 'nm' }, 'Same as the others'));
          first.addEventListener('click', () => {
            sound.ui('toggle');
            this.put({ gear: encodeGear({ ...this.gear, [slot]: '' }) });
          });
        }
        break;
      case 'shield': out.push(this.gearColor('Background', 'shieldC', "The design's own color"), this.gearColor('Pattern', 'shieldC2', "The design's own color")); break;
      case 'trail':
        if (g.trail !== 'none') out.push(this.gearColor('Trail color', 'trailC', "The trail's own colors", 'trail'));
        break;
      case 'hitfx': out.push(this.gearColor('Color', 'hitC', 'Its own colors', 'hitfx')); break;
      case 'kill': out.push(this.gearColor('Color', 'killC', 'Its own colors', 'kill')); break;
      case 'hitsound': note('The sound you hear when your hits land.'); break;
      case 'emote': note('Pick up to four for the emote key. Click one to see it.'); break;
      case 'pose': note('What you do when you win, seen by both players.'); break;
      case 'title': note('Shown under your name in duels and on your profile. Click the one you have on to take it off.'); break;
      case 'badge': note(`Pick up to ${BADGES_MAX} for your profile.`); break;
      case 'namecolor': note('The color of your name on your profile, over your head and in the duel display.'); break;
      default: break;
    }
    const items = itemsOf(gid).filter((c) => this.host.pass(c));
    out.push(items.length || first ? this.grid(gid, items, first) : h('p', { class: 'muted' }, 'Nothing here with this filter.'));
    return out;
  }

  // ---------------------------------------------------------------- your own drawing

  private drawPanel(): HTMLElement {
    const a = this.app;
    const open = (upload: boolean) => openSkinEditor({ start: account.skin, upload, onSaved: (code) => this.host.save({ skin: code }) });
    return h('div', { class: 'col', style: 'gap:12px' },
      h('p', { class: 'muted' }, 'Paint your own skin pixel by pixel, or upload a 64 by 64 skin file. The server checks it: the head, body, arms and legs must be solid, so nobody is ever see-through.'),
      h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
        btn('Open the pixel editor', { cls: 'primary', icon: 'pencil', onClick: () => open(false) }),
        btn('Upload a skin file', { onClick: () => open(true) })),
      a.upload ? h('div', { class: 'row', style: 'gap:8px;align-items:center' }, h('span', { class: 'pill blue' }, 'Custom skin on'),
        btn('Use my parts look instead', { cls: 'ghost sm', onClick: () => this.setApp({ upload: '' }) })) : null);
  }

  // ---------------------------------------------------------------- banner and stats

  private bannerPanel(): HTMLElement[] {
    const b = decodeBanner(settings.s.banner);
    const setB = (p: Partial<Banner>) => {
      sound.ui('toggle');
      this.host.save({ banner: encodeBanner({ ...b, ...p }) });
    };
    const colors = (label: string, value: string, on: (id: string) => void) => {
      const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
      for (const [id, hex] of BANNER_COLORS) {
        const c = h('button', { class: `sw${id === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(id === value), 'aria-label': id, style: `background:#${hex}` });
        c.addEventListener('click', () => on(id));
        sw.append(c);
      }
      return h('div', { class: 'cust-row' }, h('b', null, label), sw);
    };
    const choices = (kind: 'pattern' | 'emblem', list: [string, string][], value: string, on: (id: string) => void) => {
      const g = h('div', { class: `bgrid ${kind}`, role: 'radiogroup', 'aria-label': kind === 'pattern' ? 'Pattern' : 'Emblem' });
      for (const [id, name] of list) {
        const c = h('button', { class: `bopt${id === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(id === value), title: name }, bannerChoice(b, kind, id), h('span', null, name));
        c.addEventListener('click', () => on(id));
        g.append(c);
      }
      return g;
    };
    const any = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
    return [
      h('p', { class: 'muted small' }, 'Your banner is the background of your profile.'),
      h('div', { class: 'bprev' }, bannerCanvas(b, 4, 'banner')),
      h('div', { class: 'row', style: 'gap:8px' },
        btn('Random banner', {
          cls: 'sm', onClick: () => {
            const base = any(BANNER_COLORS)[0];
            let pc = any(BANNER_COLORS)[0];
            while (pc === base) pc = any(BANNER_COLORS)[0];
            setB({ base, pattern: any(BANNER_PATTERNS)[0], pcolor: pc, emblem: any(BANNER_EMBLEMS)[0], ecolor: any(['white', 'sun', 'ink', 'slate']) });
          },
        }),
        btn('Default', { cls: 'ghost sm', onClick: () => setB({ ...BANNER_DEFAULT }) })),
      colors('Background', b.base, (id) => setB({ base: id })),
      h('h3', { class: 'cust-sub' }, 'Pattern'), choices('pattern', BANNER_PATTERNS, b.pattern, (id) => setB({ pattern: id })),
      colors('Pattern color', b.pcolor, (id) => setB({ pcolor: id })),
      h('h3', { class: 'cust-sub' }, 'Emblem'), choices('emblem', BANNER_EMBLEMS, b.emblem, (id) => setB({ emblem: id })),
      colors('Emblem color', b.ecolor, (id) => setB({ ecolor: id })),
    ];
  }

  private statsPanel(): HTMLElement[] {
    const cur = settings.s.showcase;
    const st = account.user?.stats;
    const list = h('div', { class: 'showlist', role: 'group', 'aria-label': 'Showcased stats' });
    for (const s of SHOWCASE) {
      const at = cur.indexOf(s.id);
      const b = h('button', { class: `showopt${at >= 0 ? ' on' : ''}`, type: 'button', 'aria-pressed': String(at >= 0) },
        h('span', { class: 'ord num' }, at >= 0 ? String(at + 1) : ''), h('span', { class: 'nm' }, s.label), h('b', { class: 'num' }, st ? statValue(s.id, st) : '-'));
      b.addEventListener('click', () => {
        sound.ui('toggle');
        if (at >= 0) this.host.save({ showcase: cur.filter((x) => x !== s.id) });
        else if (cur.length >= SHOWCASE_MAX) toast(`${SHOWCASE_MAX} stats at most. Untick one first.`, 'bad');
        else this.host.save({ showcase: [...cur, s.id] });
      });
      list.append(b);
    }
    return [h('p', { class: 'muted small' }, `Pick up to ${SHOWCASE_MAX} stats for the top of your profile, in the order you tick them.`), list,
      h('div', { class: 'row' }, btn('Default', { cls: 'ghost sm', onClick: () => void this.host.save({ showcase: [...SHOWCASE_DEFAULT] }) }))];
  }
}

/** The picture of one item away from Customize (the owner's panel). */
export function itemThumb(c: CosItem): HTMLElement | null {
  return new Wardrobe({ save: () => false, view: () => null, redraw: () => {}, pass: () => true, kit: () => settings.s.lastKit }).picture(c);
}

/** The items a search finds in these groups, by group. */
export function findItems(groups: Group[], query: string, pass: (c: CosItem) => boolean): [Cat, CosItem[]][] {
  const q = query.trim().toLowerCase();
  const cats = groups.flatMap((x): Cat[] => (x === 'body' ? ['face'] : PANELS.includes(x) ? [] : [x as Cat]));
  const found = CATALOG.filter((c) => cats.includes(c.cat) && pass(c) && `${c.name} ${CAT_NAMES[c.cat]} ${c.tags ?? ''} ${c.desc ?? ''}`.toLowerCase().includes(q));
  return cats.map((cat): [Cat, CosItem[]] => [cat, found.filter((c) => c.cat === cat)]).filter(([, items]) => items.length);
}
