/**
 * One screen manager with a stack (section 22): every screen has Back, Esc always works, at most one popup at a
 * time, toasts in the top-right corner, and the / search for screens and settings (section 25).
 */
import { h, icon, clear, btn, head, append, kbd } from './dom.ts';
import { sound } from './sound.ts';
import { music } from './music.ts';
import { settings } from './settings.ts';
import { account } from './account.ts';
import { wordmark } from './logo.ts';

export interface Ctx {
  root: HTMLElement;
  params: Record<string, unknown>;
  /** Run when the screen is left. */
  cleanup(f: () => void): void;
  /** True once the screen was left; async work checks this before touching the page. */
  readonly gone: boolean;
}

export type TabId = 'play' | 'ranks' | 'friends' | 'customize' | 'events' | 'profile' | 'settings';
export interface ScreenDef {
  id: string;
  title: string;
  /** menu: top bar, content and key bar; full: the whole window (game, result); auth: a centred card over the world. */
  layout: 'menu' | 'full' | 'auth';
  nav?: TabId;
  /** The icon beside the screen's title (assets/ui). */
  icon?: string;
  /** Keys shown in the bar at the bottom ([key, what it does]); Back, tabs and search are added for every screen. */
  hints?: [string, string][];
  /** The bottom of its stack: Back is hidden and Esc does nothing (Home, Login). */
  root?: boolean;
  /** Needs a login. */
  auth?: boolean;
  render(ctx: Ctx): void | Promise<void>;
  /** Keys for this screen; return true when handled. */
  onKey?(e: KeyboardEvent): boolean;
}

const screens = new Map<string, ScreenDef>();
export function register(s: ScreenDef): void {
  screens.set(s.id, s);
}

interface Entry { id: string; params: Record<string, unknown> }

class Nav {
  stack: Entry[] = [];
  private current: { def: ScreenDef; ctx: Ctx & { gone: boolean }; cleanups: (() => void)[] } | null = null;
  private frame: HTMLElement | null = null;
  private onChange = new Set<(id: string) => void>();

  get id(): string {
    return this.stack[this.stack.length - 1]?.id ?? '';
  }

  watch(f: (id: string) => void): () => void {
    this.onChange.add(f);
    return () => this.onChange.delete(f);
  }

  go(id: string, params: Record<string, unknown> = {}): void {
    // A tab's main screen (Home/Play) starts a fresh stack: Esc never walks back through old menus to it.
    if (screens.get(id)?.root) {
      this.reset(id, params);
      return;
    }
    if (this.id === id && JSON.stringify(this.stack[this.stack.length - 1]?.params) === JSON.stringify(params)) return;
    this.stack.push({ id, params });
    if (this.stack.length > 30) this.stack.splice(1, this.stack.length - 30);
    this.show();
  }

  replace(id: string, params: Record<string, unknown> = {}): void {
    this.stack.pop();
    this.stack.push({ id, params });
    this.show();
  }

  /** Start a fresh stack (after login, logout, or leaving a match). */
  reset(id: string, params: Record<string, unknown> = {}): void {
    this.stack = [{ id, params }];
    this.show();
  }

  back(): void {
    const def = screens.get(this.id);
    // Customize, Profile and Settings are tabs: Esc there goes to Home (Play), the first tab.
    if (def?.root) {
      if (def.layout === 'menu' && def.nav !== 'play' && account.user) {
        sound.ui('back');
        this.reset('home');
      }
      return;
    }
    sound.ui('back');
    if (this.stack.length > 1) {
      this.stack.pop();
      this.show();
    } else {
      this.reset(account.user ? 'home' : 'login');
    }
  }

  get canGoBack(): boolean {
    return !screens.get(this.id)?.root;
  }

  private show(): void {
    const e = this.stack[this.stack.length - 1]!;
    let def = screens.get(e.id);
    if (!def) def = screens.get(account.user ? 'home' : 'login')!;
    if (def.auth && !account.user) {
      this.stack = [{ id: 'login', params: {} }];
      def = screens.get('login')!;
    }
    if (this.current) {
      this.current.ctx.gone = true;
      for (const f of this.current.cleanups) {
        try {
          f();
        } catch (err) {
          console.error(err);
        }
      }
    }
    popup.closeAll();
    const app = document.getElementById('app')!;
    const cleanups: (() => void)[] = [];
    const ctx = { root: null as unknown as HTMLElement, params: e.params, cleanup: (f: () => void) => cleanups.push(f), gone: false };
    if (def.layout === 'menu') {
      if (!this.frame || !this.frame.isConnected) {
        this.frame = menuFrame();
        clear(app);
        app.append(this.frame);
      }
      const main = this.frame.querySelector<HTMLElement>('.main')!;
      clear(main);
      main.scrollTop = 0;
      // The tab at the top already names its own screen; the screens inside one get a title and Back.
      main.append(def.root ? h('h1', { class: 'sronly' }, def.title) : topbar(def));
      const body = h('div', { class: 'screen' });
      main.append(body);
      ctx.root = body;
      for (const a of this.frame.querySelectorAll<HTMLElement>('[data-nav]')) a.classList.toggle('on', a.dataset['nav'] === (def.nav ?? def.id));
      fillHints(this.frame.querySelector<HTMLElement>('.mbar')!, def);
    } else {
      this.frame = null;
      clear(app);
      const body = h('div', { class: `screen ${def.layout}` });
      app.append(body);
      ctx.root = body;
    }
    document.body.dataset['layout'] = def.layout;
    music.set(def.id === 'game' || def.id === 'watch' ? 'fight' : 'menu');
    document.title = def.id === 'home' ? 'PvPCraft 2' : `${def.title} · PvPCraft 2`;
    this.current = { def, ctx, cleanups };
    for (const f of this.onChange) f(def.id);
    try {
      const r = def.render(ctx);
      if (r instanceof Promise) r.catch((err) => crash(err));
    } catch (err) {
      crash(err);
    }
    if (def.layout === 'menu') panelsEnter(ctx.root);
  }

  key(e: KeyboardEvent): boolean {
    return this.current?.def.onKey?.(e) ?? false;
  }

  get def(): ScreenDef | null {
    return this.current?.def ?? null;
  }
}

/**
 * Screen changes (AAA part 2, docs/aaa/PLAN.md): the panels a screen opens with come in one after another
 * (app.css .card.enter). Only those: a panel drawn again later, such as a list refreshing, does not animate again.
 */
function panelsEnter(root: HTMLElement): void {
  if (!settings.s.screenFx || settings.s.reducedMotion || settings.s.uiMotion <= 0) return;
  const cards = [...root.querySelectorAll<HTMLElement>('.card')].filter((c) => !c.parentElement?.closest('.card')).slice(0, 10);
  cards.forEach((c, i) => {
    c.style.setProperty('--i', String(i));
    c.classList.add('enter');
  });
  setTimeout(() => {
    for (const c of cards) {
      c.classList.remove('enter');
      c.style.removeProperty('--i');
    }
  }, 1000);
}

export const nav = new Nav();

// ---------------------------------------------------------------- crash handler hook (set by errors.ts)
let crash: (e: unknown) => void = (e) => console.error(e);
export function setCrashHandler(f: (e: unknown) => void): void {
  crash = f;
}

// ---------------------------------------------------------------- the menu frame: top bar, content, key bar

const TABS: { id: TabId; label: string; icon: string; go: () => void }[] = [
  { id: 'play', label: 'Play', icon: 'swords', go: () => nav.reset('home') },
  { id: 'ranks', label: 'Rankings', icon: 'trophy', go: () => nav.go('ranks') },
  { id: 'friends', label: 'Friends', icon: 'people', go: () => nav.go('friends') },
  { id: 'customize', label: 'Customize', icon: 'tunic', go: () => nav.go('customize') },
  { id: 'events', label: 'Events', icon: 'calendar', go: () => nav.go('events') },
  { id: 'profile', label: 'Profile', icon: 'head', go: () => nav.go('profile') },
  { id: 'settings', label: 'Settings', icon: 'gear', go: () => nav.go('settings') },
];

/** A red number on a tab: something there waits for an answer. '!': something new, in gold. */
const badges = new Map<TabId, number | '!'>();
export function tabBadge(id: TabId, n: number | '!'): void {
  if ((badges.get(id) ?? 0) === n) return;
  badges.set(id, n);
  drawBadge(document.querySelector<HTMLElement>(`.nav[data-nav="${id}"]`), n);
}
function drawBadge(a: HTMLElement | null, n: number | '!'): void {
  a?.querySelector('.count')?.remove();
  if (a && n) a.append(h('i', { class: n === '!' ? 'count fresh' : 'count' }, n !== '!' && n > 99 ? '99+' : String(n)));
}
/** Buttons other parts of the game put in the top bar, before the player's own chip (the chat). */
const topButtons: ((keep: Keep) => HTMLElement)[] = [];
/** `make` hands what it listens to (the function that stops it) to `keep`: a new top bar lets go of the old one's. */
type Keep = (off: () => void) => void;
export function addTopButton(make: (keep: Keep) => HTMLElement): void {
  topButtons.push(make);
}
/** What the top bar on screen listens to. It is built again after every match; without this each old one stayed. */
let frameOffs: (() => void)[] = [];
/** The line under the player's name in the top bar (level and coins: screens/purse.ts), and drawing it again. */
let meLine: (() => (Node | string)[]) | null = null, meFill: (() => void) | null = null;
export function setMeLine(f: () => (Node | string)[]): void {
  meLine = f;
}
export const refreshMe = (): void => meFill?.();
/** Keys that work on every menu screen, for the bar at the bottom. */
const allHints: [string, string][] = [];
export function addHint(key: string, label: string): void {
  allHints.push([key, label]);
}

function navItem(t: (typeof TABS)[number]): HTMLElement {
  const a = h('a', { class: 'nav', href: `#${t.id}`, 'data-nav': t.id, title: t.label }, icon(t.icon), h('span', null, t.label.toUpperCase()));
  drawBadge(a, badges.get(t.id) ?? 0);
  a.addEventListener('click', (ev) => {
    ev.preventDefault();
    sound.ui('click');
    t.go();
  });
  return a;
}

/** Q and E move between the tabs at the top (a menu screen with no tab of its own counts as Play). */
export function switchTab(dir: -1 | 1): void {
  const cur = Math.max(0, TABS.findIndex((t) => t.id === (nav.def?.nav ?? 'play')));
  const next = TABS[(cur + dir + TABS.length) % TABS.length]!;
  sound.ui('click');
  next.go();
}

function menuFrame(): HTMLElement {
  for (const off of frameOffs) off();
  frameOffs = [];
  const keep: Keep = (off) => frameOffs.push(off);
  const me = h('button', { class: 'mechip', type: 'button', title: 'Your profile' });
  const fillMe = () => {
    clear(me);
    const u = account.user;
    if (!u) return;
    me.append(head(account.skin, 36), h('span', null,
      h('b', null, u.nick),
      h('span', { class: 'w' }, ...(meLine?.() ?? []))));
  };
  me.addEventListener('click', () => {
    sound.ui('click');
    nav.go('profile');
  });
  fillMe();
  meFill = fillMe;
  keep(account.on(fillMe));
  keep(settings.on((_, ch) => {
    if (ch.includes('skin')) fillMe();
  }));
  const brand = h('a', { class: 'brand', href: '#home', 'aria-label': 'PvPCraft 2, Home' },
    h('img', { src: '/assets/icon-192.png', alt: '' }),
    h('span', { class: 'wm' }, wordmark()));
  brand.addEventListener('click', (e) => {
    e.preventDefault();
    nav.reset('home');
  });
  const search = h('button', { class: 'search', type: 'button', 'aria-label': 'Search (key /)' }, icon('search', 's'), h('span', null, 'Search'));
  search.addEventListener('click', () => openSearch());
  const conn = h('span', { class: 'mpill region', title: 'Your region and the delay to the game server' });
  const fill = () => {
    clear(conn);
    if (!status.online) {
      conn.append(h('span', { class: 'dot off' }), status.connecting ? 'Connecting' : 'Offline');
      conn.title = 'Not connected to the game server. Bot duels and training still work.';
    } else {
      append(conn, [icon('signal', 's'), h('span', { class: 'rn' }, status.region || 'Online'), status.ping ? h('span', { class: 'ms' }, `${status.ping} ms`) : null]);
      conn.title = `Your region${status.region ? ` (${status.region})` : ''} and the delay to the game server`;
    }
  };
  fill();
  statusFill = fill;
  // Settings is the gear beside the name: seven tabs with words would push each other out.
  const tabs = h('nav', { class: 'tabsbar', 'aria-label': 'Main' }, ...TABS.filter((t) => t.id !== 'settings').map(navItem));
  const gear = navItem(TABS.find((t) => t.id === 'settings')!);
  gear.classList.add('gearnav');
  const right = h('div', { class: 'right' }, search, conn, ...topButtons.map((f) => f(keep)), gear, me);
  const top = h('header', { class: 'mtop' }, brand, tabs, h('div', { class: 'grow' }), right);
  // The bar measures itself: a long name, a lobby or the owner's tab need more room than the window's width can tell.
  // One step at a time (f1 to f4 in ds.css) the small things go, the words on the tabs last.
  const fit = () => {
    for (let i = 1; i <= 4; i++) top.classList.remove(`f${i}`);
    for (let i = 1; i <= 4 && tabs.scrollWidth > tabs.clientWidth; i++) top.classList.add(`f${i}`);
  };
  const size = new ResizeObserver(fit);
  for (const el of [top, right]) size.observe(el);
  keep(() => size.disconnect());
  const bar = h('footer', { class: 'mbar' });
  return h('div', { class: 'app' }, top, h('main', { class: 'main' }), bar);
}

/** The key bar at the bottom: the screen's own keys, then Back, the tab keys and search. */
function fillHints(bar: HTMLElement, def: ScreenDef): void {
  clear(bar);
  const hk = (keys: string[], label: string) => h('span', { class: 'hk' }, ...keys.map((k) => kbd(k)), label);
  bar.append(h('span', { class: 'legal' }, 'Unofficial fan project. Not made by or linked to Mojang or Microsoft.'));
  for (const [k, label] of def.hints ?? []) bar.append(hk(k.split(' '), label));
  if (!def.root) bar.append(hk(['Esc'], 'Back'));
  else if (def.layout === 'menu' && def.nav !== 'play') bar.append(hk(['Esc'], 'Home'));
  for (const [k, label] of allHints) bar.append(hk([k], label));
  bar.append(hk(['Q', 'E'], 'Tabs'), hk(['/'], 'Search'));
}

/** Region and ping, set by the lobby connection. */
export const status = { region: '', ping: 0, online: false, connecting: false };
let statusFill: (() => void) | null = null;
const statusWatchers = new Set<() => void>();
export function setStatus(p: Partial<typeof status>): void {
  Object.assign(status, p);
  statusFill?.();
  for (const f of statusWatchers) f();
}
export function watchStatus(f: () => void): () => void {
  statusWatchers.add(f);
  return () => statusWatchers.delete(f);
}

function backButton(): HTMLButtonElement {
  const chev = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M9 3h2v2H9zM7 5h2v2H7zM5 7h2v2H5zM7 9h2v2H7zM9 11h2v2H9z"/></svg>', 'image/svg+xml').documentElement;
  const b = h('button', { class: 'btn ghost sm backbtn', type: 'button', title: 'Back (Esc)' }, document.importNode(chev, true), h('span', null, 'Back'));
  b.addEventListener('click', () => nav.back());
  return b;
}

function topbar(def: ScreenDef): HTMLElement {
  const back = nav.canGoBack ? backButton() : null;
  return h('div', { class: 'topbar' }, back, h('h1', { class: 'ttl' }, def.icon ? icon(def.icon) : null, def.title.toUpperCase()), h('div', { class: 'grow' }));
}

// ---------------------------------------------------------------- popups: one at a time

export interface PopupAction {
  label: string;
  cls?: string;
  key?: string;
  /** Return false to keep the popup open (for example after an error). */
  run?: () => void | boolean | Promise<void | boolean>;
}

class Popup {
  private el: HTMLElement | null = null;
  private onCancel: (() => void) | null = null;
  private onClosed: (() => void) | null = null;

  get open(): boolean {
    return !!this.el;
  }

  /** `cancel`: closed without picking a button. `closed`: gone in any way, for what has to be tidied up. */
  show(o: { title: string; body?: Node | string; actions: PopupAction[]; cancel?: () => void; closed?: () => void; wide?: boolean; icon?: string; /** One more class for the box. */ cls?: string }): void {
    this.closeAll();
    sound.ui('open');
    const box = h('div', { class: `pop card${o.wide ? ' wide' : ''}${o.cls ? ` ${o.cls}` : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title });
    const acts = h('div', { class: 'acts' });
    for (const a of o.actions) {
      const b = btn(a.label, {
        cls: a.cls ?? '', key: a.key,
        onClick: async () => {
          const r = await a.run?.();
          // The button may have opened the next popup already: that one stays.
          if (r !== false && this.el === scrim) this.close();
        },
      });
      acts.append(b);
    }
    append(box, [h('div', { class: 'poph' }, o.icon ? h('span', { class: 'itile sm' }, icon(o.icon)) : null, h('h2', null, o.title)), typeof o.body === 'string' ? h('p', { class: 'muted' }, o.body) : (o.body ?? null), acts]);
    const scrim = h('div', { class: 'scrim pop-scrim' }, box);
    scrim.addEventListener('mousedown', (e) => {
      if (e.target === scrim) this.cancel();
    });
    document.body.append(scrim);
    this.el = scrim;
    this.onCancel = o.cancel ?? null;
    this.onClosed = o.closed ?? null;
    queueMicrotask(() => (box.querySelector<HTMLElement>('input, .btn.primary, .btn') ?? box).focus());
  }

  cancel(): void {
    const f = this.onCancel;
    this.close();
    f?.();
  }

  close(): void {
    if (!this.el) return;
    this.closeAll();
    sound.ui('close');
  }

  closeAll(): void {
    if (!this.el) return;
    const f = this.onClosed;
    this.el.remove();
    this.el = null;
    this.onCancel = null;
    this.onClosed = null;
    f?.();
  }
}

export const popup = new Popup();

export function confirmBox(title: string, body: string, yes: string, danger = false): Promise<boolean> {
  return new Promise((res) => {
    popup.show({
      title, body,
      actions: [
        { label: 'Cancel', cls: 'ghost', run: () => res(false) },
        { label: yes, cls: danger ? 'danger' : 'primary', run: () => res(true) },
      ],
      cancel: () => res(false),
    });
  });
}

// ---------------------------------------------------------------- toasts

export function toast(text: string, kind: 'info' | 'good' | 'bad' = 'info', ms = 3800): void {
  let wrap = document.querySelector<HTMLElement>('.toasts');
  if (!wrap) {
    wrap = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.append(wrap);
  }
  const t = h('div', { class: `toast ${kind}` }, h('span', { class: `dot ${kind === 'bad' ? 'bad' : kind === 'good' ? '' : 'info'}` }), h('span', null, text));
  // Two at a time: a new one takes the place of the oldest.
  const old = [...wrap.querySelectorAll<HTMLElement>('.toast:not(.out)')];
  if (old.length > 1) old[0]!.remove();
  wrap.append(t);
  if (kind === 'bad') sound.ui('error');
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 180);
  }, ms);
}

// ---------------------------------------------------------------- inline error with Retry (every network action)

export function errorBox(msg: string, retry?: () => void): HTMLElement {
  return h('div', { class: 'errbox', role: 'alert' }, icon('signal', 's'), h('span', null, msg), retry ? btn('Retry', { cls: 'sm', onClick: retry }) : null);
}

// ---------------------------------------------------------------- search (/)

export interface SearchItem { label: string; hint: string; icon: string; keywords?: string; run: () => void }
const searchSources: (() => SearchItem[])[] = [];
export function addSearch(f: () => SearchItem[]): void {
  searchSources.push(f);
}
const RECENT_KEY = 'pvp2.recent';

let searchEl: HTMLElement | null = null;
export function searchOpen(): boolean {
  return !!searchEl;
}
export function closeSearch(): void {
  searchEl?.remove();
  searchEl = null;
}

export function openSearch(): void {
  if (searchEl || !account.user) return;
  popup.closeAll();
  sound.ui('open');
  const input = h('input', { class: 'field', type: 'search', placeholder: 'Find a mode, screen or setting', 'aria-label': 'Search', autocomplete: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'results', role: 'listbox' });
  let items: SearchItem[] = [];
  let sel = 0;
  const all = () => searchSources.flatMap((f) => f());
  const recent = (): string[] => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[];
    } catch {
      return [];
    }
  };
  const run = (it: SearchItem) => {
    const r = [it.label, ...recent().filter((x) => x !== it.label)].slice(0, 6);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(r));
    } catch {
      /* fine */
    }
    closeSearch();
    sound.ui('click');
    it.run();
  };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const src = all();
    if (!q) {
      const rec = recent();
      items = [...rec.map((l) => src.find((s) => s.label === l)).filter((x): x is SearchItem => !!x), ...src.filter((s) => !rec.includes(s.label))].slice(0, 8);
    } else {
      items = src
        .map((s) => {
          const t = `${s.label} ${s.hint} ${s.keywords ?? ''}`.toLowerCase();
          const score = s.label.toLowerCase().startsWith(q) ? 3 : s.label.toLowerCase().includes(q) ? 2 : q.split(/\s+/).every((w) => t.includes(w)) ? 1 : 0;
          return { s, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.s)
        .slice(0, 8);
    }
    sel = Math.min(sel, Math.max(0, items.length - 1));
    clear(list);
    if (!items.length) list.append(h('div', { class: 'empty muted' }, 'Nothing found. Try "duel", "sound" or "keys".'));
    items.forEach((it, i) => {
      const row = h('button', { class: `sres${i === sel ? ' on' : ''}`, type: 'button', role: 'option' }, icon(it.icon, 's'), h('b', null, it.label), h('span', { class: 'dim small' }, it.hint));
      row.addEventListener('click', () => run(it));
      list.append(row);
    });
  };
  input.addEventListener('input', () => {
    sel = 0;
    draw();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') sel = Math.min(items.length - 1, sel + 1);
    else if (e.key === 'ArrowUp') sel = Math.max(0, sel - 1);
    else if (e.key === 'Enter' && items[sel]) {
      e.preventDefault();
      run(items[sel]!);
      return;
    } else return;
    e.preventDefault();
    draw();
  });
  const box = h('div', { class: 'searchbox card', role: 'dialog', 'aria-label': 'Search' }, h('div', { class: 'row' }, icon('search', 's'), input, h('span', { class: 'key' }, 'Esc')), list);
  const scrim = h('div', { class: 'scrim pop-scrim top' }, box);
  scrim.addEventListener('mousedown', (e) => {
    if (e.target === scrim) closeSearch();
  });
  document.body.append(scrim);
  searchEl = scrim;
  draw();
  input.focus();
}
