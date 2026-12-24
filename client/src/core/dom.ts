/** Small DOM helpers. Text always goes in as text nodes, so nothing a player types can run as code (section 29). */
import { headUrl, headUrlNow } from '../game/skin-art.ts';
import { appearanceOf } from '../../../shared/src/cosmetics/look.ts';

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined | EventListener>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: (Child | Child[])[]): void {
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.firstChild.remove();
}

/** A 16x16 pixel UI icon (hand-drawn in tools/art/ui_icons.py). */
export function icon(name: string, cls = ''): HTMLImageElement {
  return h('img', { class: `ico ${cls}`.trim(), src: `/assets/ui/${name}.png`, alt: '', draggable: 'false' });
}

export function item(name: string, cls = 'px'): HTMLImageElement {
  return h('img', { class: cls, src: `/assets/items/${name}.png`, alt: '', draggable: 'false' });
}

/** A player's head drawn from their look (3D-looking, like an inventory block); a custom skin swaps in when loaded. */
export function head(skin: string, size = 40): HTMLElement {
  return h('span', { class: 'hd', style: `width:${size}px;height:${size}px` }, headImg(skin, size));
}

export function headImg(skin: string, size = 40, cls = ''): HTMLImageElement {
  const code = skin || 's1';
  const img = h('img', { class: cls || null, src: headUrlNow(code), alt: '', style: size > 0 ? `width:${size}px;height:${size}px` : null, draggable: 'false' });
  // Marked, so main.ts can draw it again when a custom skin is hidden or shown.
  if (appearanceOf(code).upload) {
    img.dataset['skin'] = code;
    void headUrl(code).then((u) => (img.src = u));
  }
  return img;
}

export function botTag(): HTMLElement {
  return h('span', { class: 'bot', title: 'Computer player' }, 'BOT');
}

export function kbd(text: string): HTMLElement {
  return h('span', { class: 'kbd' }, text);
}

export function spinner(): HTMLElement {
  return h('span', { class: 'spin', 'aria-hidden': 'true' });
}

export function fmtTime(s: number): string {
  s = Math.max(0, Math.floor(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ago(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)} m`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

export function num(n: number, digits = 1): string {
  return (Math.round(n * 10 ** digits) / 10 ** digits).toFixed(digits).replace(/\.0+$/, '');
}

/** Button with hover, pressed, disabled-with-reason and loading states (section 22). */
export interface BtnOpts {
  cls?: string;
  icon?: string;
  key?: string;
  title?: string;
  onClick?: (b: HTMLButtonElement) => void | Promise<unknown>;
  type?: 'button' | 'submit';
}

export function btn(label: string | Node, o: BtnOpts = {}): HTMLButtonElement {
  const b = h('button', { class: `btn ${o.cls ?? ''}`.trim(), type: o.type ?? 'button', title: o.title ?? null },
    o.icon ? icon(o.icon, 's') : null, typeof label === 'string' ? h('span', null, label) : label, o.key ? kbd(o.key) : null);
  if (o.onClick) b.addEventListener('click', () => void runBusy(b, () => o.onClick!(b)));
  return b;
}

/** Disable a button with a reason shown on hover and to screen readers. */
export function disable(b: HTMLButtonElement, reason: string | null): void {
  b.disabled = !!reason;
  b.title = reason ?? '';
  if (reason) b.setAttribute('aria-description', reason);
  else b.removeAttribute('aria-description');
}

/** Run an action with the button in its loading state; a second click while it runs does nothing (no double submit). */
export async function runBusy(b: HTMLButtonElement, fn: () => void | Promise<unknown>): Promise<void> {
  if (b.dataset['busy'] === '1') return;
  const r = fn();
  if (!(r instanceof Promise)) return;
  b.dataset['busy'] = '1';
  const wasDisabled = b.disabled;
  b.disabled = true;
  const sp = spinner();
  b.prepend(sp);
  b.classList.add('loading');
  try {
    await r;
  } catch {
    /* the caller shows its own error */
  } finally {
    sp.remove();
    b.classList.remove('loading');
    b.disabled = wasDisabled;
    delete b.dataset['busy'];
  }
}

/** When the page itself was last scrolled with the wheel or two fingers. */
let pageWheel = -1e9;
const pageScrolling = () => performance.now() - pageWheel < 350;
addEventListener('wheel', () => {
  pageWheel = performance.now();
}, { passive: true });

/** A slider. The track fills up to the handle: --v (0 to 1) is set here and on every move, and app.css draws
 * the track, the fill and the handle from it. */
export function slider(min: number, max: number, step: number, value: number, label: string): HTMLInputElement & { setTo(v: number): void } {
  const r = Object.assign(h('input', { type: 'range', class: 'range', min, max, step, value: String(value), 'aria-label': label }), {
    /** Show this value (a reset, a preset) without saying it was moved. */
    setTo(v: number) {
      if (Number(r.value) !== v) r.value = String(v);
      fill();
    },
  });
  const fill = () => r.style.setProperty('--v', String(Math.max(0, Math.min(1, (Number(r.value) - min) / (max - min || 1)))));
  fill();
  r.addEventListener('input', fill);
  // The mouse wheel or a two-finger scroll over a slider moves it a step, as in game menus (owner 2026-12-15:
  // "u cant scroll on them"). A page scroll that carries a slider under the pointer goes on scrolling the page and
  // leaves the slider alone: only a wheel turn that starts on the slider moves it.
  let done: ReturnType<typeof setTimeout> | null = null;
  r.addEventListener('wheel', (e) => {
    if (r.disabled || pageScrolling()) return;
    e.preventDefault();
    e.stopPropagation();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
    if (!d) return;
    const steps = Math.max(1, Math.round((max - min) / step / 40));
    const v = Math.max(min, Math.min(max, Number(r.value) + Math.sign(d) * step * steps));
    if (v === Number(r.value)) return;
    r.value = String(v);
    r.dispatchEvent(new Event('input', { bubbles: true }));
    if (done) clearTimeout(done);
    done = setTimeout(() => r.dispatchEvent(new Event('change', { bubbles: true })), 250);
  }, { passive: false });
  return r;
}

/** The value beside a slider, wide enough for every value: "4 up" turning into "26 down" pushed the slider away under
 * the hand. */
export function sliderValue(value: number, min: number, max: number, step: number, fmt: (v: number) => string): HTMLElement {
  const mid = Number((min + Math.round((max - min) / 2 / step) * step).toFixed(4));
  const most = Math.max(...[min, max, mid, value].map((v) => fmt(v).length));
  return h('span', { class: 'val num', style: `min-width:max(54px, calc(${most}ch + 18px))` }, fmt(value));
}

export function toggle(on: boolean, onChange: (v: boolean) => void, label: string): HTMLButtonElement & { setOn(v: boolean): void } {
  const t = Object.assign(h('button', { class: `toggle${on ? ' on' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label }), {
    /** Show this state (a reset, a preset) without saying it was clicked. */
    setOn(v: boolean) {
      on = v;
      t.classList.toggle('on', on);
      t.setAttribute('aria-checked', String(on));
    },
  });
  t.addEventListener('click', () => {
    t.setOn(!on);
    onChange(on);
  });
  return t;
}

export function copyText(text: string): Promise<boolean> {
  return navigator.clipboard?.writeText(text).then(() => true, () => fallbackCopy(text)) ?? Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  const ta = h('textarea', { style: 'position:fixed;left:-9999px' });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The style of a name in its color: one color ("7cc4ff"), or running from one to another ("ff7ae0-7cc4ff"). */
export function nameStyle(color: string | undefined): string {
  const [a = 'f2f4f8', b] = (color || 'f2f4f8').split('-');
  return b ? `color:transparent;background:linear-gradient(90deg,#${a},#${b});-webkit-background-clip:text;background-clip:text` : `color:#${a}`;
}
