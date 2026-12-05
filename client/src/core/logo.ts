/**
 * The PvPCraft 2 wordmark (sections 2 and 23: an original name and logo). The letters are drawn here on a pixel grid,
 * not taken from a font or from any Minecraft logo: a light stone face with a blue block edge, and a gold "2" in the
 * colours of the crest icon. It is one SVG, so it stays sharp at every size and browser zoom. One grid cell is
 * meant to be drawn at a whole number of pixels: 2 px in the side bar, 4 px on the log in screens.
 */

/** A glyph on the letter grid: capitals use rows 0-9, small letters start at row 3, the "2" reaches up to row -2. */
interface Glyph { top: number; rows: string[] }

const GLYPHS: Record<string, Glyph> = {
  P: { top: 0, rows: ['#####.', '######', '##..##', '##..##', '######', '#####.', '##....', '##....', '##....', '##....'] },
  v: { top: 3, rows: ['##..##', '##..##', '##..##', '##..##', '.####.', '.####.', '..##..'] },
  C: { top: 0, rows: ['.#####', '######', '##....', '##....', '##....', '##....', '##....', '##....', '######', '.#####'] },
  r: { top: 3, rows: ['##.##', '#####', '###..', '##...', '##...', '##...', '##...'] },
  a: { top: 3, rows: ['.####.', '....##', '.#####', '##..##', '##..##', '######', '.#####'] },
  f: { top: 0, rows: ['..###', '.####', '.##..', '#####', '#####', '.##..', '.##..', '.##..', '.##..', '.##..'] },
  t: { top: 1, rows: ['.##..', '.##..', '#####', '#####', '.##..', '.##..', '.##..', '.####', '..###'] },
  '2': { top: -2, rows: ['.######.', '########', '###..###', '##....##', '......##', '.....###', '...####.', '..####..', '.###....', '###.....', '########', '########'] },
};

/** A face colour runs top to bottom through its stops; the block edge below it gets two darker steps. */
interface Tone { stops: string[]; rTop: number; rBottom: number; side: [string, string]; shine: string }
const STONE: Tone = { stops: ['#ffffff', '#e2e9f6', '#9cb0d6'], rTop: 0, rBottom: 9, side: ['#3d62c8', '#24398a'], shine: '#ffffff' };
const GOLD: Tone = { stops: ['#fff6c4', '#ffd23a', '#e27f0c'], rTop: -2, rBottom: 9, side: ['#b5620b', '#7a3f07'], shine: '#fffbe8' };
const INK = '#06080f';
const DEPTH = 2;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const hex = (c: RGB): string => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dim = (a: RGB, f: number): RGB => [a[0] * f, a[1] * f, a[2] * f];

/** The same small grain on every load: a fixed hash of the cell, no randomness. */
function grain(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function faceColour(t: Tone, y: number): RGB {
  const p = Math.max(0, Math.min(1, (y - t.rTop) / (t.rBottom - t.rTop)));
  const seg = p * (t.stops.length - 1);
  const i = Math.min(t.stops.length - 2, Math.floor(seg));
  return mix(rgb(t.stops[i]!), rgb(t.stops[i + 1]!), seg - i);
}

let cached = '';

function build(): string {
  const key = (x: number, y: number) => `${x},${y}`;
  const face = new Map<string, Tone>();
  const word: [string, Tone][] = [...'PvPCraft'].map((c) => [c, STONE] as [string, Tone]);
  word.push(['2', GOLD]);
  let x = 1;
  for (const [c, tone] of word) {
    const g = GLYPHS[c]!;
    if (c === '2') x += 2; // a clear gap before the version number
    g.rows.forEach((row, r) => {
      for (let col = 0; col < row.length; col++) if (row[col] === '#') face.set(key(x + col, g.top + r), tone);
    });
    x += g.rows[0]!.length + 1;
  }

  // The block edge: each face cell pushes down DEPTH cells; nearer steps are lighter.
  const side = new Map<string, string>();
  for (let d = 1; d <= DEPTH; d++) {
    for (const [k, tone] of face) {
      const [cx, cy] = k.split(',').map(Number) as [number, number];
      const k2 = key(cx, cy + d);
      if (!face.has(k2) && !side.has(k2)) side.set(k2, tone.side[d - 1]!);
    }
  }

  // A one-cell dark outline around everything, so the mark reads on the bright sky and the dark menus alike.
  const solid = new Set([...face.keys(), ...side.keys()]);
  const outline = new Set<string>();
  for (const k of solid) {
    const [cx, cy] = k.split(',').map(Number) as [number, number];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const n = key(cx + dx, cy + dy);
      if (!solid.has(n)) outline.add(n);
    }
  }

  const paths = new Map<string, string[]>();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const put = (k: string, colour: string) => {
    const [cx, cy] = k.split(',').map(Number) as [number, number];
    minX = Math.min(minX, cx); minY = Math.min(minY, cy); maxX = Math.max(maxX, cx); maxY = Math.max(maxY, cy);
    let list = paths.get(colour);
    if (!list) paths.set(colour, (list = []));
    list.push(`M${cx} ${cy}h1v1h-1z`);
  };
  for (const k of outline) put(k, INK);
  for (const [k, c] of side) {
    const [cx, cy] = k.split(',').map(Number) as [number, number];
    put(k, grain(cx, cy) < 0.18 ? hex(dim(rgb(c), 0.86)) : c);
  }
  for (const [k, tone] of face) {
    const [cx, cy] = k.split(',').map(Number) as [number, number];
    let c = faceColour(tone, cy);
    // Lit from the top left: a bright rim where the face meets open space above or to the left, a darker one below
    // and to the right, and a light grain so it reads as a block texture rather than flat paint.
    if (!face.has(key(cx, cy - 1))) c = mix(c, rgb(tone.shine), 0.55);
    else if (!face.has(key(cx - 1, cy))) c = mix(c, rgb(tone.shine), 0.18);
    if (!face.has(key(cx, cy + 1))) c = dim(c, 0.86);
    else if (!face.has(key(cx + 1, cy))) c = dim(c, 0.93);
    const g = grain(cx, cy);
    if (g < 0.16) c = dim(c, 0.9);
    else if (g > 0.93) c = mix(c, rgb(tone.shine), 0.3);
    put(k, hex(c));
  }

  const w = maxX - minX + 1, hgt = maxY - minY + 1;
  let body = '';
  for (const [colour, list] of paths) body += `<path fill="${colour}" d="${list.join('')}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${hgt}" width="${w}" height="${hgt}" shape-rendering="crispEdges" role="img" aria-label="PvPCraft 2">${body}</svg>`;
}

/** The wordmark as a new SVG element; size it with CSS height (a multiple of 16 px keeps the pixels even). */
export function wordmark(cls = 'wordmark'): SVGSVGElement {
  if (!cached) cached = build();
  const t = document.createElement('template');
  t.innerHTML = cached;
  const svg = t.content.firstElementChild as SVGSVGElement;
  svg.setAttribute('class', cls);
  return svg;
}
