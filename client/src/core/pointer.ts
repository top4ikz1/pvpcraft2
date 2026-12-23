/**
 * The mouse pointer in the menus (Settings, Menus and colours): your computer's own, or one of six pixel pointers in any
 * colour, all my own drawings. Over anything you can click its outline turns gold, like the frame round a chosen button.
 * Text boxes keep the usual text cursor. CSS reads --cur and --curp; with your computer's pointer neither is set.
 */
import { settings } from './settings.ts';
import { mixHex } from './hud-style.ts';

/** f colour, l light, d dark, w wood, g gold; the outline is added round it. `at` is the pixel that points. */
const ART: Record<string, { px: string[]; at: [number, number] }> = {
  arrow: { at: [0, 0], px: ['f..........', 'ff.........', 'lff........', 'lfff.......', 'lffff......', 'lfffff.....', 'lffffff....', 'lfffffff...', 'lffffffff..', 'lfffffd....', 'lff.fffd...', 'ld...ffd...', 'd....ddd...'] },
  sword: { at: [0, 0], px: ['ff...........', 'lff..........', '.lff.........', '..lff........', '...lff.......', '....lff......', '.....lff.....', '......lff..g.', '.......lffg..', '........fgg..', '.......gg.w..', '......g....w.', '............g'] },
  glove: { at: [4, 0], px: ['...ff.......', '...lf.......', '...lf.......', '...lfdff....', '...lfdffdff.', 'ff.lfdffdffd', 'lfflfffffffd', '.lfffffffffd', '..lffffffffd', '...lffffffd.', '....lfffffd.', '....gggggg..'] },
  cross: { at: [6, 6], px: ['......f......', '......f......', '......f......', '......f......', '.............', '.............', 'ffff..f..ffff', '.............', '.............', '......f......', '......f......', '......f......', '......f......'] },
  shard: { at: [0, 0], px: ['ll.........', 'lffl.......', '.lfffl.....', '.lfffffl...', '..lfffffd..', '..lffffddd.', '...lffdd...', '...lfdd....', '....fd.....', '.....d.....'] },
  wand: { at: [3, 3], px: ['...l.........', '...f.........', '..lff........', 'lfffffd......', '..ffd........', '...f.w.......', '...d..w......', '.......w.....', '........w....', '.........w...', '..........w..', '...........g.'] },
};

/** The pointer as an SVG picture, two screen pixels to one of its own. */
export function pointerSvg(id: string, color: string, over = false): { svg: string; x: number; y: number } | null {
  const a = ART[id];
  if (!a) return null;
  const c = color || 'ffffff';
  const tone: Record<string, string> = { f: `#${c}`, l: `#${mixHex(c, 'ffffff', 0.6)}`, d: `#${mixHex(c, '000000', 0.3)}`, w: '#8a5a36', g: '#ffc93c' };
  const W = Math.max(...a.px.map((r) => r.length)), H = a.px.length;
  const at = (x: number, y: number) => { const v = a.px[y]?.[x]; return v && v !== '.' ? v : ''; };
  let r = '';
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    const v = at(x, y);
    const fill = v ? tone[v]! : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => at(x + i!, y + j!)) ? (over ? '#ffc93c' : '#0b0c12') : '';
    if (fill) r += `<rect x="${(x + 1) * 2}" y="${(y + 1) * 2}" width="2" height="2" fill="${fill}"/>`;
  }
  const w = (W + 2) * 2, h = (H + 2) * 2;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${r}</svg>`, x: (a.at[0] + 1) * 2, y: (a.at[1] + 1) * 2 };
}

let now = '';
export function applyPointer(): void {
  const { pointer, pointerC } = settings.s;
  const key = `${pointer}:${pointerC}`;
  if (key === now) return;
  now = key;
  const st = document.documentElement.style;
  for (const [v, over, rest] of [['--cur', false, 'auto'], ['--curp', true, 'pointer']] as const) {
    const p = pointerSvg(pointer, pointerC, over);
    if (p) st.setProperty(v, `url("data:image/svg+xml,${encodeURIComponent(p.svg)}") ${p.x} ${p.y}, ${rest}`);
    else st.removeProperty(v);
  }
}
