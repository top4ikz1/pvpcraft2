/**
 * The pictures of the in-game display's styles (core/hud-style.ts), all my own pixel drawings: ten heart shapes in any
 * colour, eight hit markers, the attack charge's parts, damage numbers and the combo counter. The match display, its
 * editor, the style tiles in Settings and the first-time setup all draw with these, so a tile is what you get.
 */
import { h } from '../core/dom.ts';
import { mixHex, nearGold, type HudStyle } from '../core/hud-style.ts';

// ------------------------------------------------------------------ hearts

/** 9 x 9 pixels: o outline, f fill, l light, d dark. */
export const SHAPES: Record<string, string[]> = {
  classic: ['.ooo.ooo.', 'ofllofffo', 'oflffffdo', 'offffffdo', 'offffffdo', '.offffdo.', '..offdo..', '...odo...', '....o....'],
  flat: ['.ooo.ooo.', 'offfofffo', 'offfffffo', 'offfffffo', 'offfffffo', '.offfffo.', '..offfo..', '...ofo...', '....o....'],
  gem: ['.........', '..ooooo..', '.ollfffo.', 'ollffffdo', 'offffffdo', '.offffdo.', '..offdo..', '...odo...', '....o....'],
  crystal: ['...ooo...', '..olfdo..', '.ollffdo.', '.olfffdo.', '.olfffdo.', '.olfffdo.', '.olfffdo.', '..offdo..', '...ooo...'],
  star: ['....o....', '...olo...', '...olo...', 'ooolffooo', 'ollffffdo', '.offfffo.', '.offfddo.', '.ofdoddo.', '.oo...oo.'],
  drop: ['....o....', '...ofo...', '..olffo..', '..olffo..', '.olfffdo.', '.olfffdo.', '.offffdo.', '..offdo..', '...ooo...'],
  pearl: ['..ooooo..', '.offfffo.', 'ofllfffdo', 'oflffffdo', 'offffffdo', 'offffffdo', 'offfffddo', '.offdddo.', '..ooooo..'],
  shield: ['ooooooooo', 'olfffffdo', 'olfffffdo', 'olfffffdo', 'olfffffdo', '.olfffdo.', '..offdo..', '...odo...', '....o....'],
  block: ['.........', 'ooooooooo', 'ollllllfo', 'olfffffdo', 'olfffffdo', 'olfffffdo', 'offdddddo', 'ooooooooo', '.........'],
  bar: ['.........', 'ooooooooo', 'ollllllll', 'offffffff', 'offffffff', 'offffffff', 'odddddddd', 'ooooooooo', '.........'],
};

interface Tones { f: string; l: string; d: string }
const RED: Tones = { f: '#f0303f', l: '#ff9aa2', d: '#b3152a' };
const GOLD: Tones = { f: '#ffc02e', l: '#fff0b0', d: '#c97f0c' };
const SKY: Tones = { f: '#6fd0ff', l: '#d8f4ff', d: '#2f86c4' };
const EMPTY: Tones = { f: '#33161c', l: '#33161c', d: '#241015' };
const tones = (hex: string): Tones => (hex ? { f: `#${hex}`, l: `#${mixHex(hex, 'ffffff', 0.55)}`, d: `#${mixHex(hex, '000000', 0.32)}` } : RED);
const emptyTones = (hex: string): Tones => {
  if (!hex) return EMPTY;
  const f = `#${mixHex(hex, '14141c', 0.84)}`;
  return { f, l: f, d: `#${mixHex(hex, '0e0e14', 0.9)}` };
};

const heartCache = new Map<string, string>();
/** One heart as crisp pixels; a half heart fills its left five columns. `gold`: absorption. */
export function heartSvg(kind: 'full' | 'half' | 'empty', gold: boolean, shape: string, color: string, last = false): string {
  const key = `${kind}${gold}${shape}${color}${last}`;
  const had = heartCache.get(key);
  if (had) return had;
  const on = gold ? (nearGold(color) ? SKY : GOLD) : tones(color), off = emptyTones(color);
  const grid = SHAPES[shape] ?? SHAPES['classic']!;
  // The solid bar's cells share their walls: only the last one closes the bar on the right.
  const wide = shape === 'bar' && !last ? 8 : 9;
  let px = '';
  grid.forEach((row, y) => {
    const colour = (x: number) => {
      const c = shape === 'bar' && last && x === 8 && row[x] !== '.' ? 'o' : row[x]!;
      if (c === '.' || x >= wide) return '';
      if (c === 'o') return '#12060a';
      return (kind === 'full' || (kind === 'half' && x < 5) ? on : off)[c as 'f' | 'l' | 'd'];
    };
    for (let x = 0; x < 9;) {
      const c = colour(x);
      let n = 1;
      while (x + n < 9 && colour(x + n) === c) n++;
      if (c) px += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`;
      x += n;
    }
  });
  const svg = `<svg class="ht-${gold ? 'gold' : kind}" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">${px}</svg>`;
  if (heartCache.size > 400) heartCache.clear();
  heartCache.set(key, svg);
  return svg;
}

/** Health as ten hearts, each worth 2, then a gold one per 2 absorption. `n`: how many (a small sample). */
export function heartRow(v: number, abs: number, shape: string, color: string, n = 10): string {
  // Far more health than usual (rules of a match of their own): one heart stands for more, so the row stays readable.
  if (n > 20) {
    const k = n / 20;
    v = Math.ceil(v / k);
    n = 20;
  }
  let html = '';
  const gold = Math.ceil(abs / 2);
  for (let i = 0; i < n; i++) html += heartSvg(v >= (i + 1) * 2 ? 'full' : v === i * 2 + 1 ? 'half' : 'empty', false, shape, color, i === n - 1);
  for (let i = 0; i < gold; i++) html += heartSvg(abs >= (i + 1) * 2 ? 'full' : 'half', true, shape, color, i === gold - 1);
  return html;
}

// ------------------------------------------------------------------ armor

/** A little chestplate, 9 x 9; the bar over the hearts is ten of them, as in Minecraft. */
const PLATE = ['.oo...oo.', 'olfo.ofdo', 'olfffffdo', 'olfffffdo', 'oolfffdoo', '.olfffdo.', '.olfffdo.', '.offfddo.', '..ooooo..'];
const STEEL: Tones = { f: '#d3dae6', l: '#ffffff', d: '#8e99ad' }, BARE: Tones = { f: '#2b2f3d', l: '#2b2f3d', d: '#222531' };
const plates = new Map<string, string>();
export function armorSvg(kind: 'full' | 'half' | 'empty'): string {
  let s = plates.get(kind);
  if (!s) {
    s = `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">${PLATE.map((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c === 'o' ? '#0d0f16' : (kind === 'full' || (kind === 'half' && x < 5) ? STEEL : BARE)[c as 'f' | 'l' | 'd']}"/>`)).join('')).join('')}</svg>`;
    plates.set(kind, s);
  }
  return s;
}
export const armorRow = (points: number): string => Array.from({ length: 10 }, (_, i) => armorSvg(points >= (i + 1) * 2 ? 'full' : points === i * 2 + 1 ? 'half' : 'empty')).join('');

// ------------------------------------------------------------------ hit marker

/** A hit marker, 30 x 30 with its middle left open so it never covers the crosshair or what is behind it. */
export function markSvg(style: string, color: string): string {
  const c = `#${color}`;
  const r = (x: number, y: number, w: number, ht: number) => `<rect x="${x}" y="${y}" width="${w}" height="${ht}"/>`;
  const plus = r(14, 0, 2, 8) + r(14, 22, 2, 8) + r(0, 14, 8, 2) + r(22, 14, 8, 2);
  const corner = (x: number, y: number, sx: number, sy: number) => r(sx > 0 ? x : x - 7, sy > 0 ? y : y - 2, 7, 2) + r(sx > 0 ? x : x - 2, sy > 0 ? y : y - 7, 2, 7);
  let body = '';
  switch (style) {
    case 'plus': body = plus; break;
    case 'ring': body = `<circle cx="15" cy="15" r="12" fill="none" stroke="${c}" stroke-width="2"/>`; break;
    case 'corners': body = corner(3, 3, 1, 1) + corner(27, 3, -1, 1) + corner(3, 27, 1, -1) + corner(27, 27, -1, -1); break;
    case 'burst': body = r(14, 0, 2, 6) + r(14, 24, 2, 6) + r(0, 14, 6, 2) + r(24, 14, 6, 2) + `<g transform="rotate(45 15 15)">${r(14, 1, 2, 4) + r(14, 25, 2, 4) + r(1, 14, 4, 2) + r(25, 14, 4, 2)}</g>`; break;
    case 'diamond': body = `<path d="M15 2 L28 15 L15 28 L2 15 Z" fill="none" stroke="${c}" stroke-width="2"/>`; break;
    case 'dots': body = r(4, 4, 4, 4) + r(22, 4, 4, 4) + r(4, 22, 4, 4) + r(22, 22, 4, 4); break;
    case 'blade': body = `<path d="M3 27 L10 18 L12 20 Z"/><path d="M27 3 L20 12 L18 10 Z"/>` + r(3, 3, 3, 3) + r(24, 24, 3, 3); break;
    default: body = `<g transform="rotate(45 15 15)">${plus}</g>`;
  }
  return `<svg viewBox="0 0 30 30" width="30" height="30" fill="${c}" aria-hidden="true">${body}</svg>`;
}
export const markColor = (st: HudStyle, crit: boolean): string => (crit ? st.markCrit || 'ffc93c' : st.markC || 'ffffff');

// ------------------------------------------------------------------ attack charge

const SWORD = ['.........oo', '........ofo', '.......ofo.', '......ofo..', '.....ofo...', '.o..ofo....', 'ofoofo.....', '.offo......', '..ofo......', '.ofofo.....', 'ofo.oo.....'];
const swordSvg = (fill: string) => `<svg viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true">${SWORD.map((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${c === 'o' ? '#0c0d16' : fill}"/>`)).join('')).join('')}</svg>`;

/** Fill the charge element for a style; how full it is comes from its --c (0 to 1). */
export function fillCharge(el: HTMLElement, style: string): void {
  if (el.dataset['k'] === style) return;
  el.dataset['k'] = style;
  if (style === 'sword') el.innerHTML = `<span class="s0">${swordSvg('#3a3f55')}</span><span class="s1">${swordSvg('currentColor')}</span>`;
  else el.innerHTML = style === 'brackets' ? '<i></i><i></i>' : '<i></i>';
}

// ------------------------------------------------------------------ damage numbers

const numText = (dmg: number) => dmg.toFixed(1).replace(/\.0$/, '');
/** One damage number in the chosen style. `who`: your hit, your critical hit, or damage to you. */
export function numberEl(st: HudStyle, dmg: number, who: 'mine' | 'crit' | 'them'): HTMLElement {
  const color = who === 'crit' ? st.numCrit : who === 'them' ? st.numThem : st.numC;
  const el = h('span', { class: `dmgn n-${st.num}${who === 'crit' ? ' crit' : who === 'them' ? ' them' : ''}` });
  if (color) el.style.color = `#${color}`;
  el.style.setProperty('--ns', String(st.numS));
  if (st.num === 'heart') {
    el.innerHTML = heartSvg('full', false, st.hearts === 'bar' ? 'classic' : st.hearts, st.heartC);
    el.append(numText(dmg));
  } else el.textContent = st.num === 'minus' ? `-${numText(dmg)}` : numText(dmg);
  return el;
}

/** Where a number is `t` seconds after its hit: pixels right and down, how far it rose in the world, size and fade. */
export function numberMotion(move: string, t: number, side: number): { x: number; y: number; up: number; s: number; o: number } {
  const o = Math.min(1, (0.9 - t) * 4), still = 1 + Math.max(0, 0.25 - t) * 2;
  switch (move) {
    case 'pop': return { x: side * 0.5, y: 0, up: 0.1, s: t < 0.12 ? 0.5 + t * 7.5 : Math.max(1, 1.4 - (t - 0.12) * 3), o };
    case 'fall': return { x: side * 1.6 * t, y: -70 * t + 170 * t * t, up: 0, s: still, o };
    case 'still': return { x: side * 0.4, y: 0, up: 0, s: 1, o };
    default: return { x: side * t, y: 0, up: t * 0.6, s: still, o };
  }
}

// ------------------------------------------------------------------ combo

const FLAME = ['....#.....', '....##....', '...###....', '...####.#.', '..###+###.', '..##++###.', '.##+++####', '.##++++###', '.###++###.', '..######..'];
/** The combo counter's contents. */
export function comboParts(style: string, n: number): Node[] {
  const num = h('b', { class: 'num' }, style === 'times' ? `x${n}` : String(n));
  switch (style) {
    case 'times': return [num];
    case 'small': return [h('b', { class: 'num' }, `${n} hits`)];
    case 'badge': return [h('span', { class: 'cb' }, num)];
    case 'pips': return [h('span', { class: 'cp' }, ...Array.from({ length: Math.min(n, 8) }, () => h('i'))), num];
    case 'fire': {
      const s = h('span', { class: 'cf' });
      s.innerHTML = `<svg viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">${FLAME.map((row, y) => [...row].map((c, x) => (c === '.' ? '' : `<rect x="${x}" y="${y}" width="1" height="1" fill="${c === '+' ? '#ffd34d' : '#ff7a2a'}"/>`)).join('')).join('')}</svg>`;
      return [s, num];
    }
    default: return [num, h('span', { class: 'cw' }, 'COMBO')];
  }
}
