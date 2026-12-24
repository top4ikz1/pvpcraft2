/**
 * The two charts of the profile (spec section 38): matches won and lost per day as stacked columns, and one number over time as
 * a line. One scale each, thin marks, quiet grid lines, and a readout that follows the mouse or the arrow keys.
 */
import { h } from './dom.ts';

const NS = 'http://www.w3.org/2000/svg';
function s(tag: string, a: Record<string, string | number>, text = ''): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) el.setAttribute(k, String(v));
  if (text) el.textContent = text;
  return el;
}
/** Clean steps for an axis from 0 (or `lo`) up to at least `hi`. */
export function ticksFor(lo: number, hi: number, n = 4): number[] {
  const span = Math.max(1e-9, hi - lo), raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((x) => x * mag).find((x) => x >= raw) ?? raw, out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

const L = 40, R = 14, T = 12, B = 26;
interface Frame { W: number; svg: SVGElement; x: (i: number) => number; band: number; y: (v: number) => number; H: number }
function frame(W: number, H: number, labels: string[], ticks: number[], fmt: (v: number) => string, name: string): Frame {
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': name });
  const lo = ticks[0]!, hi = ticks[ticks.length - 1]!, band = (W - L - R) / Math.max(1, labels.length), x = (i: number) => L + band * (i + 0.5), y = (v: number) => H - B - ((v - lo) / (hi - lo || 1)) * (H - T - B);
  for (const t of ticks) svg.append(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: 'cgrid' }), s('text', { x: L - 8, y: y(t) + 4, class: 'cax', 'text-anchor': 'end' }, fmt(t)));
  // As many dates as fit, always the last one.
  const every = Math.max(1, Math.ceil(labels.length / (W > 900 ? 14 : 7)));
  labels.forEach((t, i) => { if ((labels.length - 1 - i) % every === 0) svg.append(s('text', { x: x(i), y: H - 8, class: 'cax', 'text-anchor': 'middle' }, t)); });
  return { W, svg, x, band, y, H };
}
/** The readout over the chart: it follows the pointer, and the arrow keys when the chart has the focus. */
function hover(f: Frame, n: number, tell: (i: number) => (Node | string)[] | null): HTMLElement {
  const tip = h('div', { class: 'ctip', role: 'status', hidden: true }), line = s('line', { y1: T, y2: f.H - B, class: 'ccross', visibility: 'hidden' });
  const box = h('div', { class: 'chartbox', tabindex: '0' });
  f.svg.append(line);
  box.append(f.svg, tip);
  let at = -1;
  const go = (i: number) => {
    const what = i >= 0 && i < n ? tell(i) : null;
    at = i;
    tip.hidden = !what;
    line.setAttribute('visibility', what ? 'visible' : 'hidden');
    if (!what) return;
    line.setAttribute('x1', String(f.x(i)));
    line.setAttribute('x2', String(f.x(i)));
    tip.replaceChildren(...what);
    const k = f.x(i) / f.W;
    tip.style.left = `${(k * 100).toFixed(2)}%`;
    tip.classList.toggle('left', k > 0.62);
  };
  box.addEventListener('pointermove', (e) => {
    const r = box.getBoundingClientRect();
    go(Math.max(0, Math.min(n - 1, Math.floor((((e.clientX - r.left) / r.width) * f.W - L) / f.band))));
  });
  box.addEventListener('pointerleave', () => go(-1));
  box.addEventListener('blur', () => go(-1));
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    go(Math.max(0, Math.min(n - 1, (at < 0 ? n : at) + (e.key === 'ArrowLeft' ? -1 : 1))));
  });
  return box;
}

export interface Slot { label: string; long: string }

/** Matches per day (or season): won at the bottom, lost above, a small gap between. */
export function columns(slots: (Slot & { won: number; lost: number })[], H = 190): HTMLElement {
  const ticks = ticksFor(0, Math.max(4, ...slots.map((x) => x.won + x.lost))).filter((t) => Number.isInteger(t)), f = frame(640, H, slots.map((x) => x.label), ticks, String, 'Matches won and lost');
  const w = Math.min(24, f.band * 0.62);
  slots.forEach((d, i) => {
    const x = f.x(i) - w / 2, base = f.y(0);
    // The end of the column is rounded, the foot is square on the line.
    const bar = (from: number, to: number, cls: string, top: boolean) => {
      const y1 = f.y(from), y0 = f.y(to), hh = y1 - y0, r = top ? Math.min(4, hh, w / 2) : 0;
      if (hh > 0) f.svg.append(s('path', { d: `M${x} ${y1}V${y0 + r}Q${x} ${y0} ${x + r} ${y0}H${x + w - r}Q${x + w} ${y0} ${x + w} ${y0 + r}V${y1}Z`, class: cls }));
    };
    const gap = d.won && d.lost ? 2 / ((base - T) / (ticks[ticks.length - 1]! || 1)) : 0;
    bar(0, d.won, 'cwon', !d.lost);
    bar(d.won + gap, d.won + d.lost, 'clost', true);
  });
  return hover(f, slots.length, (i) => {
    const d = slots[i]!;
    return [h('b', null, d.long), ...(d.won + d.lost ? [h('span', null, h('i', { class: 'ck won' }), `${d.won} won`), h('span', null, h('i', { class: 'ck lost' }), `${d.lost} lost`)] : [h('span', null, 'No matches')])];
  });
}

/** One number over time; days without a match are left out of the line, which goes on to the next one. */
export function line(slots: (Slot & { v: number | null })[], o: { fmt: (v: number) => string; name: string; ticks?: number[]; tickText?: (v: number) => string; from0?: boolean; wide?: boolean }, H = 190): HTMLElement {
  const have = slots.flatMap((d, i) => (d.v === null ? [] : [{ i, v: d.v }])), vs = have.map((p) => p.v), lo = o.from0 === false ? Math.min(...vs) : 0, hi = Math.max(...vs, lo + 1);
  const f = frame(o.wide ? 1290 : 640, H, slots.map((x) => x.label), o.ticks ?? ticksFor(lo, hi), o.tickText ?? o.fmt, o.name);
  if (have.length) {
    const pts = have.map((p) => `${f.x(p.i)} ${f.y(p.v)}`), last = have[have.length - 1]!;
    f.svg.append(s('path', { d: `M${f.x(have[0]!.i)} ${f.y(o.ticks?.[0] ?? 0)}L${pts.join('L')}L${f.x(last.i)} ${f.y(o.ticks?.[0] ?? 0)}Z`, class: 'carea' }), s('path', { d: `M${pts.join('L')}`, class: 'cline', 'vector-effect': 'non-scaling-stroke' }));
    if (have.length < 3) for (const p of have) f.svg.append(s('circle', { cx: f.x(p.i), cy: f.y(p.v), r: 4, class: 'cdot' }));
    else f.svg.append(s('circle', { cx: f.x(last.i), cy: f.y(last.v), r: 4, class: 'cdot' }));
  }
  return hover(f, slots.length, (i) => [h('b', null, slots[i]!.long), h('span', null, slots[i]!.v === null ? 'No matches' : o.fmt(slots[i]!.v!))]);
}
