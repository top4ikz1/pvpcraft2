/**
 * The PvPCraft 2 logo (sections 2 and 23: an original name and logo), option C "Crest", chosen 2026-12-05 from
 * docs/stage2/logo/options.png. Wide silver capitals in the game's heading font with a dark outline and a blue edge,
 * and the "2" inside a gold shield shaped like the game icon's frame. It is one SVG, so it stays sharp at every size.
 */
const NS = 'http://www.w3.org/2000/svg';
const FONT = '"Chakra Petch", "Segoe UI", sans-serif';
const SIZE = 100, SPACING = 9, BASE = 100; // the word in logo units
const SHIELD = { gap: 20, w: 92, top: 6, mid: 82, bot: 124 };
let uid = 0;

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

function gradient(id: string, stops: [number, string][]): SVGLinearGradientElement {
  const g = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [o, c] of stops) g.append(el('stop', { offset: o, 'stop-color': c }));
  return g;
}

/** Width and cap height of "PVPCRAFT" in logo units, measured with the real font. */
function measure(): { width: number; cap: number } {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return { width: 560 + SPACING * 8, cap: 70 };
  ctx.font = `700 ${SIZE}px ${FONT}`;
  const m = ctx.measureText('PVPCRAFT');
  return { width: m.width + SPACING * 8, cap: m.actualBoundingBoxAscent || 70 };
}

function draw(svg: SVGSVGElement): void {
  const id = `lg${uid++}`;
  const { width, cap } = measure();
  svg.replaceChildren();
  const defs = el('defs');
  defs.append(
    gradient(`${id}s`, [[0, '#ffffff'], [0.55, '#dfe7f7'], [1, '#9fb2d8']]),
    gradient(`${id}g`, [[0, '#ffe680'], [0.5, '#ffc22e'], [1, '#d77a0b']]),
    gradient(`${id}b`, [[0, '#3f74e8'], [1, '#1b3e9e']]));
  const word = el('text', { id: `${id}w`, x: 0, y: BASE, 'font-family': FONT, 'font-weight': 700, 'font-size': SIZE, 'letter-spacing': SPACING });
  word.textContent = 'PVPCRAFT';
  defs.append(word);
  svg.append(defs);

  // The word: a dark outline that also runs down the edge, a blue edge, then the silver face.
  for (let i = 7; i >= 0; i--) svg.append(el('use', { href: `#${id}w`, y: i, fill: '#05080f', stroke: '#05080f', 'stroke-width': 9, 'stroke-linejoin': 'round' }));
  for (let i = 5; i >= 1; i--) svg.append(el('use', { href: `#${id}w`, y: i, fill: i > 2 ? '#2a3f7a' : '#4a62a6' }));
  svg.append(el('use', { href: `#${id}w`, fill: `url(#${id}s)` }));

  // The shield: flat top with cut corners, straight sides, a point at the bottom (the icon's frame), with a white 2.
  const sx = width + SHIELD.gap, { w, top, mid, bot } = SHIELD;
  const shield = (i: number) => `M${sx + 14 + i},${top + i}H${sx + w - 14 - i}L${sx + w - i},${top + 14 + i}V${mid - i * 0.4}L${sx + w / 2},${bot - i * 1.4}L${sx + i},${mid - i * 0.4}V${top + 14 + i}Z`;
  svg.append(
    el('path', { d: shield(-5), fill: '#05080f' }),
    el('path', { d: shield(0), fill: `url(#${id}g)` }),
    el('path', { d: shield(9), fill: `url(#${id}b)` }),
    el('path', { d: shield(9), fill: 'none', stroke: 'rgba(255,255,255,0.25)', 'stroke-width': 2 }));
  const two = el('text', { x: sx + w / 2, y: 92, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 700, 'font-size': 76, fill: '#ffffff', stroke: '#0b1a44', 'stroke-width': 6, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
  two.textContent = '2';
  svg.append(two);

  const pad = 4;
  const x0 = -5 - pad, y0 = Math.min(top - 5, BASE - cap - 5) - pad;
  const x1 = sx + w + 5 + pad, y1 = Math.max(bot + 7, BASE + 12) + pad;
  svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  svg.setAttribute('width', String(Math.round(x1 - x0)));
  svg.setAttribute('height', String(Math.round(y1 - y0)));
}

/** The logo as a new SVG element; size it with CSS height and width: auto. */
export function wordmark(cls = 'wordmark'): SVGSVGElement {
  const svg = el('svg', { class: cls, role: 'img', 'aria-label': 'PvPCraft 2' });
  draw(svg);
  // The word is measured with the heading font: if it was not loaded yet, lay the logo out again once it is.
  const spec = `700 ${SIZE}px "Chakra Petch"`;
  if (!document.fonts.check(spec)) void document.fonts.load(spec).then(() => draw(svg)).catch(() => {});
  return svg;
}
