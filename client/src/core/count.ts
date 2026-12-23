/**
 * Numbers that count up when a screen opens (section 24: counters). Only the look: the number is in the page from the
 * start for screen readers, clicks work at once, and Menu motion at 0 or Reduce motion shows it straight away.
 */
import { settings } from './settings.ts';

/** True when the menus may move. */
export const menusMove = (): boolean => !settings.s.reducedMotion && settings.s.uiMotion > 0;

/** Let every number in `root` that matches `sel` ("71.5", "65%", "3 / 40") count up to itself. */
export function countUp(root: ParentNode, sel = '.num'): void {
  if (!menusMove() || document.hidden) return;
  const all: { el: HTMLElement; to: number; digits: number; pre: string; post: string; full: string }[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(sel)) {
    if (el.childNodes.length !== 1 || el.firstChild!.nodeType !== Node.TEXT_NODE) continue;
    const full = el.textContent!;
    const m = /^(\D*)(\d+)(\.\d+)?([^\d].*)?$/s.exec(full);
    if (!m) continue;
    const to = Number(m[2]! + (m[3] ?? ''));
    if (to < 1) continue;
    all.push({ el, to, digits: m[3] ? m[3].length - 1 : 0, pre: m[1]!, post: m[4] ?? '', full });
  }
  if (!all.length) return;
  const ms = 450 * settings.s.uiMotion, t0 = performance.now();
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    for (const x of all) {
      x.el.textContent = x.full;
      x.el.removeAttribute('aria-label');
    }
  };
  const step = () => {
    if (over) return;
    const f = (performance.now() - t0) / ms;
    if (f >= 1) return end();
    const e = 1 - (1 - f) ** 3;
    for (const x of all) x.el.textContent = `${x.pre}${(x.to * e).toFixed(x.digits)}${x.post}`;
    requestAnimationFrame(step);
  };
  for (const x of all) x.el.setAttribute('aria-label', x.full);
  step();
  // A tab in the background draws no frames: the real number is there all the same.
  setTimeout(end, ms + 120);
}
