/**
 * Hover hints. The browser's own title tooltips are plain system boxes, so while the pointer rests on an element
 * with a title, the game draws the hint itself in the menu look's style (.hint in app.css and looks.css).
 * The title moves to data-tip only while the pointer is on the element and goes back when it leaves, so the page's
 * titles stay as they were for screen readers. Nothing happens inside a match, where the pointer is locked.
 */
import { h } from './dom.ts';

const SHOW_MS = 450;
let on: Element | null = null;
let hint: HTMLElement | null = null;
let timer = 0;

function hide(): void {
  clearTimeout(timer);
  hint?.remove();
  hint = null;
  if (on) {
    const text = on.getAttribute('data-tip');
    on.removeAttribute('data-tip');
    // Code may have set a new title meanwhile (the connection light does every few seconds): keep the new one.
    if (text && !on.hasAttribute('title')) on.setAttribute('title', text);
  }
  on = null;
}

function place(t: HTMLElement, target: Element): void {
  const r = target.getBoundingClientRect();
  const w = t.offsetWidth, ht = t.offsetHeight;
  let y = r.top - ht - 8;
  if (y < 6) y = r.bottom + 8;
  const x = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2));
  t.style.left = `${Math.round(x)}px`;
  t.style.top = `${Math.round(y)}px`;
}

export function installHints(): void {
  addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const t = (e.target as Element | null)?.closest?.('[title]');
    if (!t || t === on || t.closest('.game')) return;
    hide();
    const text = t.getAttribute('title')?.trim();
    if (!text) return;
    on = t;
    t.setAttribute('data-tip', text);
    t.removeAttribute('title');
    if (!t.hasAttribute('aria-label') && !t.textContent?.trim()) t.setAttribute('aria-label', text);
    timer = window.setTimeout(() => {
      if (on !== t || !t.isConnected) return;
      hint = h('div', { class: 'hint', role: 'tooltip' }, text);
      document.body.append(hint);
      place(hint, t);
    }, SHOW_MS);
  });
  addEventListener('pointerout', (e) => {
    if (on && !(e.relatedTarget instanceof Node && on.contains(e.relatedTarget))) hide();
  });
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'blur'] as const) addEventListener(ev, hide, { capture: true });
}
