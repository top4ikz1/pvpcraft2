/**
 * Loading screens (owner 2026-12-15: "loading screens like in AAA games, so instead of your screen being black or a
 * long freeze it shows that the game is loading").
 *
 * - Start-up: the page opens on the logo and a bar (index.html). The bar follows the menu world being built, and the
 *   screen fades away once the menus have their world behind them (bootProgress, bootDone).
 * - A match: the arena's picture (the small card at once, the sharp full-screen one over it as soon as it is there), its name and climate, the mode and kit, a tip for the kit, and a bar that follows
 *   the real work (building the arena, then joining the duel online). It stays at least a moment so it never flashes,
 *   and fades out.
 * The heavy work itself runs a few milliseconds at a time between frames (world-mesh.ts buildWorldAsync), so the
 * screen and the bar keep moving.
 */
import { h } from './dom.ts';
import { bigPicture, mapInfo, SIZE_NAMES } from '../game/map-info.ts';
import { tipText, type TipId } from '../game/tips.ts';
import { KITS, type KitId } from '../../../shared/src/config/game.ts';

/** Shortest time a loading screen stays (ms): shorter looks like a flicker. */
const MIN_MS = 700;
const FADE_MS = 320;

const GENERAL_TIPS = [
  'A sprint hit knocks back further. Let go of W for a moment and sprint again to get the next one.',
  'A hit while falling is a critical hit: jump, wait for the top of the jump, then hit on the way down.',
  'Keep moving sideways while you fight. A player who walks straight at you is easy to hit.',
  'The void counts against both of you: knock them towards the edge, keep your own back to the middle.',
  'Every arena has high ground. Getting there first gives you the better angle.',
];
const KIT_TIPS: Partial<Record<KitId, TipId[]>> = {
  sword: ['charge'], axe_shield: ['myShield', 'oppShield'], mace_spear: ['wind'], uhc: ['bow', 'apple'],
  pot: ['potion'], smp: ['myShield', 'apple'], crystal: ['crystals', 'totem'], nethop: ['potion', 'apple', 'totem'],
  speed: ['speed'], sumo: ['sumo'], bow: ['bow', 'wind'], trident: ['trident'], fireball: ['fireball'], cart: ['cart', 'bow'],
  bed: ['shop', 'bridge', 'gems', 'cover'],
};

export interface MatchLoad {
  map: string;
  /** "Quick Duel", "Bot duel", "Training"... */
  mode: string;
  kit: KitId;
  /** The mode's colour, the same as its card on Home: Quick Duel blue, bot red, Training green. */
  tone?: 'qd' | 'bt' | 'tr';
  /** Tips for this way to play, instead of the kit's. */
  tips?: TipId[];
  /** Between the arena's name and the tip: who meets whom (a duel online). */
  versus?: Node | null;
}

class Loading {
  private el: HTMLElement | null = null;
  private fill: HTMLElement | null = null;
  private label: HTMLElement | null = null;
  private pct: HTMLElement | null = null;
  private shownAt = 0;
  private done = 0;
  private hiding: ReturnType<typeof setTimeout> | null = null;
  private bootGone = false;

  /** The match loading screen; replaces one already up. */
  show(o: MatchLoad): void {
    this.drop();
    const info = mapInfo(o.map);
    const kit = KITS[o.kit];
    const own = o.tips ?? KIT_TIPS[o.kit] ?? [];
    const pool = [...own.map((t) => tipText(t, o.kit)), ...(o.tips || o.kit === 'bed' ? [] : GENERAL_TIPS)];
    const tip = pool[Math.floor(Math.random() * pool.length)]!;
    this.fill = h('i');
    this.label = h('span', null, 'Building the arena');
    this.pct = h('span', { class: 'num' }, '0%');
    const big = h('img', { class: 'ld-big', alt: '', decoding: 'async' }) as HTMLImageElement;
    big.addEventListener('load', () => big.classList.add('on'), { once: true });
    big.src = bigPicture(o.map);
    this.el = h('div', { class: 'ld', role: 'status', 'aria-live': 'polite', 'aria-label': `Loading ${info.name}` },
      h('div', { class: 'ld-art', style: `background-image:url("${info.img}")` }, big),
      h('div', { class: 'ld-shade' }),
      h('div', { class: 'ld-main' },
        h('div', { class: `ld-mode m-${o.tone ?? 'qd'}` }, o.kit === 'bed' ? o.mode : `${o.mode}, ${kit.name}`),
        h('h1', { class: 'ld-name' }, info.name),
        h('div', { class: 'ld-theme' }, `${SIZE_NAMES[info.size]} map, ${info.theme.toLowerCase()}`),
        h('p', { class: 'ld-blurb' }, info.blurb), o.versus ?? null),
      h('div', { class: 'ld-tip' }, h('b', null, 'Tip'), h('p', null, tip)),
      h('div', { class: 'ld-foot' },
        h('div', { class: 'ld-row' }, this.label, this.pct),
        h('div', { class: 'ld-bar' }, this.fill)));
    document.body.append(this.el);
    this.shownAt = performance.now();
    this.done = 0;
    // A match screen covers the start-up screen too.
    this.bootDone();
  }

  /** Progress 0..1 (never goes back), and what is happening now. */
  progress(f: number, label?: string): void {
    if (!this.el) return;
    this.done = Math.max(this.done, Math.min(1, f));
    this.fill!.style.width = `${(this.done * 100).toFixed(1)}%`;
    this.pct!.textContent = `${Math.round(this.done * 100)}%`;
    if (label && this.label!.textContent !== label) this.label!.textContent = label;
  }

  get up(): boolean {
    return this.el !== null && !this.el.classList.contains('out');
  }

  /** Fade the match loading screen away (after its shortest time). */
  hide(): void {
    const el = this.el;
    if (!el || this.hiding) return;
    this.progress(1, 'Ready');
    const wait = Math.max(0, MIN_MS - (performance.now() - this.shownAt));
    this.hiding = setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => {
        el.remove();
        if (this.el === el) this.el = null;
        this.hiding = null;
      }, FADE_MS);
    }, wait);
  }

  /** Remove it at once (leaving the screen it belongs to). */
  drop(): void {
    if (this.hiding) clearTimeout(this.hiding);
    this.hiding = null;
    this.el?.remove();
    this.el = null;
  }

  /** The start-up screen is still up. */
  get booting(): boolean {
    return !this.bootGone && document.getElementById('boot') !== null;
  }

  /** The start-up screen's bar (the menu world being built). */
  bootProgress(f: number): void {
    const bar = document.querySelector<HTMLElement>('#boot .boot-bar i');
    if (bar) bar.style.width = `${Math.round(Math.max(0.15, Math.min(1, f)) * 100)}%`;
  }

  /** The menus are ready: fade the start-up screen away (once). */
  bootDone(): void {
    if (this.bootGone) return;
    this.bootGone = true;
    const boot = document.getElementById('boot');
    if (!boot) return;
    this.bootProgress(1);
    boot.classList.add('out');
    setTimeout(() => boot.remove(), FADE_MS);
  }
}

export const loading = new Loading();
