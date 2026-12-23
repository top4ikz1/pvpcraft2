/**
 * The look of every effect cosmetic (sections 22, 24, 37): swing trails, hit particles and kill effects, written once
 * and drawn two ways: as 3D particles in matches (effects.ts) and as small moving pictures on the Customize cards
 * (cos-art.ts). Particles are square-pixel shapes in Minecraft's style, small and short-lived so they never hide the
 * opponent or the crosshair (section 23). Units: blocks, ticks (20 per second).
 *
 * An effect is written "id", or "id~rrggbb" with your own color (gear.ts effectLook): every particle then takes that
 * color, lighter or darker as it was.
 */

/** Particle shapes, each an 8x8 pixel drawing ('#' filled). */
export const SHAPE = { square: 0, star: 1, shard: 2, petal: 3, ring: 4, dot: 5, streak: 6, leaf: 7, heart: 8, note: 9, coin: 10, bubble: 11, flake: 12, disc: 13 } as const;
export type Shape = (typeof SHAPE)[keyof typeof SHAPE];

export const SHAPE_PIXELS: string[][] = [
  ['........', '.######.', '.######.', '.######.', '.######.', '.######.', '.######.', '........'],
  ['...##...', '...##...', '..####..', '########', '########', '..####..', '...##...', '...##...'],
  ['......##', '.....###', '....###.', '...###..', '..###...', '.###....', '###.....', '##......'],
  ['........', '..###...', '.#####..', '.######.', '..######', '...#####', '....###.', '........'],
  ['.######.', '##....##', '#......#', '#......#', '#......#', '#......#', '##....##', '.######.'],
  ['........', '........', '........', '...##...', '...##...', '........', '........', '........'],
  ['........', '........', '........', '########', '########', '........', '........', '........'],
  ['...##...', '..####..', '.######.', '########', '.######.', '..####..', '...##...', '........'],
  ['........', '.##..##.', '########', '########', '.######.', '..####..', '...##...', '........'],
  ['....###.', '....####', '....#..#', '....#...', '....#...', '.####...', '#####...', '.###....'],
  ['..####..', '.######.', '##....##', '##.##.##', '##.##.##', '##....##', '.######.', '..####..'],
  ['..####..', '.#....#.', '#.##...#', '#.#....#', '#......#', '#......#', '.#....#.', '..####..'],
  ['#..##..#', '.#.##.#.', '..####..', '########', '########', '..####..', '.#.##.#.', '#..##..#'],
  ['........', '..####..', '.######.', '.######.', '.######.', '.######.', '..####..', '........'],
];

/** One particle. `delay` holds it back for a few ticks (a trail drawn along the swing). */
export interface Part {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  life: number; r: number; g: number; b: number; size: number; grav: number; shape: Shape; delay?: number;
}

/** Where particles go: the match's particle system, or a Customize card. */
export interface Emitter {
  emit(p: Part): void;
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Splits "id~rrggbb" and gives the particles that color: the bright ones a lighter shade of it, the dark ones a darker one. */
function inColor(code: string, e: Emitter): [string, Emitter] {
  const [id = '', own = ''] = code.split('~');
  if (!own) return [id, e];
  const c = hex(own);
  return [id, {
    emit(p) {
      const l = 0.3 * p.r + 0.55 * p.g + 0.15 * p.b, k = 0.5 + 0.6 * l, white = Math.max(0, l - 0.8) * 2;
      const f = (v: number) => Math.min(1, v * k + (1 - Math.min(1, v * k)) * white);
      e.emit({ ...p, r: f(c[0]), g: f(c[1]), b: f(c[2]) });
    },
  }];
}
/** Colours round the wheel, for confetti and the rainbow. */
const WHEEL = ['ff5a5a', 'ff9a3a', 'ffe14a', '6ae05a', '4ad0e8', '5a8aff', 'b06aff', 'ff7ac8'];

interface Burst {
  n: number;
  colors: string[];
  shape: Shape | Shape[];
  speed?: number;
  up?: number;
  life?: [number, number];
  size?: [number, number];
  grav?: number;
  spread?: number;
  /** Fly only sideways (a flat ring). */
  flat?: boolean;
}

/** A spray of particles out of one point. */
export function burst(e: Emitter, x: number, y: number, z: number, o: Burst): void {
  const cols = o.colors.map(hex);
  const sp = o.speed ?? 0.12, up = o.up ?? 0.1, spread = o.spread ?? 0.3;
  for (let i = 0; i < o.n; i++) {
    const a = Math.random() * Math.PI * 2, v = sp * rnd(0.5, 1.2);
    const el = o.flat ? 0 : rnd(-0.3, 1);
    const c = pick(cols);
    const k = rnd(0.88, 1.08);
    e.emit({
      x: x + rnd(-0.5, 0.5) * spread, y: y + rnd(-0.5, 0.5) * spread, z: z + rnd(-0.5, 0.5) * spread,
      vx: Math.cos(a) * v, vy: o.flat ? rnd(0, 0.02) : up * el + rnd(0, up * 0.4), vz: Math.sin(a) * v,
      life: rnd(...(o.life ?? [8, 14])), r: Math.min(1, c[0] * k), g: Math.min(1, c[1] * k), b: Math.min(1, c[2] * k),
      size: rnd(...(o.size ?? [0.07, 0.11])), grav: o.grav ?? 0.02, shape: Array.isArray(o.shape) ? pick(o.shape) : o.shape,
    });
  }
}

// ------------------------------------------------------------------ swing trails
interface TrailStyle {
  colors: string[];
  shape: Shape | Shape[];
  /** Particles along the arc. */
  n: number;
  life: [number, number];
  size: [number, number];
  grav: number;
  /** Random drift speed. */
  drift: number;
  /** Colours in order along the arc instead of mixed. */
  along?: boolean;
  /** Particles grow toward the end of the swing (a comet's head). */
  grow?: boolean;
}

export const TRAILS: Record<string, TrailStyle | null> = {
  none: null,
  clean: { colors: ['f4f7ff', 'dfe8ff'], shape: SHAPE.square, n: 16, life: [3, 4.5], size: [0.045, 0.06], grav: 0, drift: 0.002 },
  ember: { colors: ['ffb347', 'ff7a2a', 'ffd36a'], shape: SHAPE.square, n: 14, life: [6, 10], size: [0.04, 0.065], grav: -0.004, drift: 0.012 },
  frost: { colors: ['d8f1ff', 'a9dcff', 'ffffff'], shape: [SHAPE.star, SHAPE.dot], n: 12, life: [7, 11], size: [0.05, 0.075], grav: 0.003, drift: 0.008 },
  leaf: { colors: ['5fae3e', '3f8f34', '8fcf55'], shape: SHAPE.leaf, n: 10, life: [8, 12], size: [0.055, 0.075], grav: 0.004, drift: 0.012 },
  spark: { colors: ['fff27a', 'ffe14a', 'ffffff'], shape: SHAPE.streak, n: 12, life: [2.5, 4], size: [0.05, 0.07], grav: 0, drift: 0.03 },
  ink: { colors: ['3d2a63', '5b3a8f', '271c40'], shape: [SHAPE.petal, SHAPE.square], n: 14, life: [5, 8], size: [0.06, 0.085], grav: 0.002, drift: 0.004 },
  star: { colors: ['ffe8a0', 'ffffff', 'c9d8ff'], shape: [SHAPE.star, SHAPE.dot], n: 14, life: [7, 12], size: [0.05, 0.08], grav: -0.001, drift: 0.006 },
  petal: { colors: ['f6a9c4', 'f28bb0', 'ffd3e2'], shape: SHAPE.petal, n: 11, life: [9, 13], size: [0.055, 0.075], grav: 0.003, drift: 0.01 },
  bubble: { colors: ['bfe9ff', '8fd4ff', 'ffffff'], shape: SHAPE.bubble, n: 9, life: [9, 14], size: [0.06, 0.09], grav: -0.004, drift: 0.008 },
  ribbon: { colors: ['ffffff', 'eef2ff'], shape: SHAPE.square, n: 26, life: [4, 5], size: [0.07, 0.08], grav: 0, drift: 0 },
  smoke: { colors: ['8d939d', 'b0b5bd', '6f757f'], shape: SHAPE.disc, n: 14, life: [7, 11], size: [0.07, 0.1], grav: -0.003, drift: 0.006 },
  note: { colors: ['7cc4ff', 'ff8ac2', 'ffe14a'], shape: SHAPE.note, n: 7, life: [9, 13], size: [0.08, 0.1], grav: -0.002, drift: 0.008 },
  heart: { colors: ['ff5a7a', 'ff8aa6', 'e83a5e'], shape: SHAPE.heart, n: 9, life: [8, 12], size: [0.065, 0.085], grav: -0.002, drift: 0.008 },
  snow: { colors: ['ffffff', 'e6f4ff'], shape: [SHAPE.flake, SHAPE.dot], n: 12, life: [9, 14], size: [0.06, 0.08], grav: 0.005, drift: 0.006 },
  ash: { colors: ['3a332f', '5a4e48', 'ff8a3a', '3a332f'], shape: [SHAPE.petal, SHAPE.square], n: 14, life: [7, 12], size: [0.05, 0.07], grav: -0.002, drift: 0.01 },
  pixel: { colors: ['@', '@', 'ffffff'], shape: SHAPE.square, n: 14, life: [5, 9], size: [0.045, 0.065], grav: 0.002, drift: 0.012 },
  rainbow: { colors: WHEEL, shape: SHAPE.square, n: 24, life: [4.5, 6], size: [0.055, 0.07], grav: 0, drift: 0.001, along: true },
  gold: { colors: ['ffe27a', 'f5c542', 'fff6cf'], shape: [SHAPE.dot, SHAPE.star], n: 20, life: [6, 11], size: [0.05, 0.075], grav: 0.003, drift: 0.008 },
  comet: { colors: ['5a8aff', '9ad4ff', 'ffffff'], shape: SHAPE.disc, n: 22, life: [3.5, 6], size: [0.035, 0.05], grav: 0, drift: 0.002, along: true, grow: true },
};

/** Every style drawn here (a test checks the catalog has each, and the other way round). */
export const DRAWN_TRAILS = Object.keys(TRAILS);
export const DRAWN_HITS = ['sparks', 'stars', 'shards', 'puff', 'pixels', 'petals', 'hearts', 'bubbles', 'snow', 'leaves', 'notes', 'embers', 'ink', 'confetti', 'rings', 'coins'];
export const DRAWN_KILLS = [
  'burst', 'shatter', 'firework', 'smoke', 'lightning', 'leaves', 'souls', 'confetti', 'hearts', 'bubbles', 'snowfall', 'petals', 'notes', 'rings', 'ash', 'geyser', 'coins', 'vortex', 'pillar',
];

/** Particles along a swing arc (points in order, from where the swing starts); the arc fills in over 3 ticks. */
export function trail(code: string, to: Emitter, arc: [number, number, number][], scale = 1, accent = '4d8df0'): void {
  const [id, e] = inColor(code, to);
  const t = TRAILS[id];
  if (!t || arc.length < 2) return;
  const cols = t.colors.map((c) => hex(c === '@' ? accent : c));
  for (let i = 0; i < t.n; i++) {
    const u = (i + Math.random() * 0.6) / t.n;
    const f = u * (arc.length - 1), j = Math.min(arc.length - 2, Math.floor(f)), w = f - j;
    const p = arc[j]!, q = arc[j + 1]!;
    const c = t.along ? cols[Math.min(cols.length - 1, Math.floor(u * cols.length))]! : pick(cols);
    e.emit({
      x: p[0] + (q[0] - p[0]) * w, y: p[1] + (q[1] - p[1]) * w, z: p[2] + (q[2] - p[2]) * w,
      vx: rnd(-1, 1) * t.drift, vy: rnd(-1, 1) * t.drift, vz: rnd(-1, 1) * t.drift,
      life: rnd(...t.life), r: c[0], g: c[1], b: c[2], size: rnd(...t.size) * scale * (t.grow ? 0.7 + u * 1.5 : 1), grav: t.grav,
      shape: Array.isArray(t.shape) ? pick(t.shape) : t.shape, delay: u * 3,
    });
  }
}

// ------------------------------------------------------------------ hit particles
/** `accent`: the hitter's accent colour (Pixels uses it). */
export function hitStyle(code: string, to: Emitter, x: number, y: number, z: number, dmg: number, accent = '4d8df0'): void {
  const [id, e] = inColor(code, to);
  const n = Math.min(14, 3 + dmg);
  switch (id) {
    case 'hearts':
      burst(e, x, y, z, { n: Math.ceil(n * 0.6), colors: ['ff4a6a', 'ff7a92', 'e02a4e'], shape: SHAPE.heart, speed: 0.07, up: 0.14, life: [9, 14], size: [0.09, 0.12], grav: 0.008, spread: 0.45 });
      return;
    case 'bubbles':
      burst(e, x, y, z, { n: Math.ceil(n * 0.7), colors: ['bfe9ff', '8fd4ff', 'ffffff'], shape: SHAPE.bubble, speed: 0.06, up: 0.06, life: [11, 17], size: [0.08, 0.12], grav: -0.006, spread: 0.5 });
      return;
    case 'snow':
      burst(e, x, y, z, { n, colors: ['ffffff', 'e4f2ff', 'cfe6fa'], shape: [SHAPE.flake, SHAPE.disc, SHAPE.dot], speed: 0.09, up: 0.1, life: [9, 15], size: [0.07, 0.1], grav: 0.014, spread: 0.45 });
      return;
    case 'leaves':
      burst(e, x, y, z, { n: Math.ceil(n * 0.8), colors: ['5fae3e', '3f8f34', '8fcf55'], shape: SHAPE.leaf, speed: 0.09, up: 0.12, life: [11, 17], size: [0.08, 0.1], grav: 0.01, spread: 0.45 });
      return;
    case 'notes':
      burst(e, x, y, z, { n: Math.ceil(n * 0.5), colors: ['7cc4ff', 'ff8ac2', 'ffe14a', '8fe07a'], shape: SHAPE.note, speed: 0.07, up: 0.13, life: [11, 16], size: [0.1, 0.13], grav: 0.002, spread: 0.45 });
      return;
    case 'embers':
      burst(e, x, y, z, { n, colors: ['ffb347', 'ff7a2a', 'ffd36a', 'e8501e'], shape: [SHAPE.square, SHAPE.dot], speed: 0.1, up: 0.13, life: [8, 14], size: [0.06, 0.09], grav: 0.004, spread: 0.4 });
      return;
    case 'ink':
      burst(e, x, y, z, { n, colors: ['2a1c48', '4a2f7a', '17102a'], shape: [SHAPE.disc, SHAPE.petal], speed: 0.1, up: 0.12, life: [8, 14], size: [0.07, 0.11], grav: 0.03, spread: 0.4 });
      return;
    case 'confetti':
      burst(e, x, y, z, { n, colors: WHEEL, shape: [SHAPE.square, SHAPE.streak], speed: 0.13, up: 0.15, life: [10, 16], size: [0.06, 0.09], grav: 0.018, spread: 0.4 });
      return;
    case 'rings':
      burst(e, x, y, z, { n: Math.ceil(n * 0.45), colors: ['ffffff', 'cfe2ff', 'ffe9a8'], shape: SHAPE.ring, speed: 0.06, up: 0.05, life: [5, 9], size: [0.12, 0.2], grav: 0, spread: 0.5 });
      return;
    case 'coins':
      burst(e, x, y, z, { n: Math.ceil(n * 0.6), colors: ['f5c542', 'ffe27a', 'd99a1e'], shape: SHAPE.coin, speed: 0.1, up: 0.17, life: [11, 17], size: [0.09, 0.12], grav: 0.03, spread: 0.35 });
      return;
    case 'stars':
      burst(e, x, y, z, { n: Math.ceil(n * 0.8), colors: ['ffe27a', 'fff6cf', 'ffc94a'], shape: SHAPE.star, speed: 0.09, up: 0.14, life: [7, 12], size: [0.08, 0.11], grav: 0.02, spread: 0.4 });
      return;
    case 'shards':
      burst(e, x, y, z, { n, colors: ['d9f4ff', 'a9dfff', 'ffffff'], shape: SHAPE.shard, speed: 0.15, up: 0.12, life: [6, 10], size: [0.07, 0.1], grav: 0.035, spread: 0.35 });
      return;
    case 'puff':
      burst(e, x, y, z, { n: Math.ceil(n * 0.7), colors: ['e9e6df', 'd4d0c8', 'f7f5f0'], shape: SHAPE.square, speed: 0.05, up: 0.05, life: [10, 16], size: [0.12, 0.18], grav: -0.003, spread: 0.45 });
      return;
    case 'pixels':
      burst(e, x, y, z, { n, colors: [accent, accent, 'ffffff'], shape: SHAPE.square, speed: 0.11, up: 0.12, life: [8, 13], size: [0.07, 0.1], grav: 0.03, spread: 0.4 });
      return;
    case 'petals':
      burst(e, x, y, z, { n: Math.ceil(n * 0.8), colors: ['f6a9c4', 'f28bb0', 'ffd3e2'], shape: SHAPE.petal, speed: 0.07, up: 0.1, life: [12, 18], size: [0.08, 0.11], grav: 0.006, spread: 0.45 });
      return;
    default:
      // Sparks (default): Minecraft's dark red damage bits, plus a few short white sparks.
      burst(e, x, y, z, { n, colors: ['6b0d0f', '7d1114', '5a0a0c'], shape: SHAPE.square, speed: 0.08, up: 0.12, life: [8, 16], size: [0.08, 0.1], grav: 0.025, spread: 0.45 });
      burst(e, x, y, z, { n: 4, colors: ['ffffff', 'fff2d0'], shape: SHAPE.streak, speed: 0.2, up: 0.08, life: [2, 4], size: [0.05, 0.07], grav: 0, spread: 0.2 });
  }
}

// ------------------------------------------------------------------ kill effects
/** The kill effect at the feet (x, y, z) of the player who fell. `bright` false leaves out white flashes (No flashes). */
export function killStyle(code: string, to: Emitter, x: number, y: number, z: number, bright = true): void {
  const [id, e] = inColor(code, to);
  /** One particle of colour `c`. */
  const one = (c: string, p: Omit<Part, 'r' | 'g' | 'b'>) => {
    const k = hex(c);
    e.emit({ ...p, r: k[0], g: k[1], b: k[2] });
  };
  switch (id) {
    case 'confetti':
      // Two pops of coloured paper that flutter down.
      for (const side of [-0.35, 0.35]) burst(e, x + side, y + 1.1, z, { n: 20, colors: WHEEL, shape: [SHAPE.square, SHAPE.streak, SHAPE.petal], speed: 0.13, up: 0.24, life: [18, 28], size: [0.07, 0.1], grav: 0.016, spread: 0.2 });
      return;
    case 'hearts':
      for (let i = 0; i < 14; i++) {
        one(pick(['ff4a6a', 'ff7a92', 'ffa6b8']), { x: x + rnd(-0.5, 0.5), y: y + rnd(0.2, 1.5), z: z + rnd(-0.5, 0.5), vx: rnd(-0.01, 0.01), vy: rnd(0.03, 0.05), vz: rnd(-0.01, 0.01), life: rnd(18, 28), size: rnd(0.11, 0.16), grav: 0, shape: SHAPE.heart, delay: rnd(0, 7) });
      }
      return;
    case 'bubbles':
      for (let i = 0; i < 24; i++) {
        one(pick(['bfe9ff', '8fd4ff', 'ffffff']), { x: x + rnd(-0.4, 0.4), y: y + rnd(0, 0.8), z: z + rnd(-0.4, 0.4), vx: rnd(-0.012, 0.012), vy: rnd(0.04, 0.08), vz: rnd(-0.012, 0.012), life: rnd(16, 28), size: rnd(0.08, 0.15), grav: -0.001, shape: SHAPE.bubble, delay: i * 0.5 });
      }
      return;
    case 'snowfall':
      for (let i = 0; i < 34; i++) {
        one(pick(['ffffff', 'e4f2ff', 'cfe6fa']), { x: x + rnd(-0.9, 0.9), y: y + rnd(2.2, 3.2), z: z + rnd(-0.9, 0.9), vx: rnd(-0.01, 0.01), vy: rnd(-0.09, -0.05), vz: rnd(-0.01, 0.01), life: rnd(20, 30), size: rnd(0.07, 0.11), grav: 0, shape: pick([SHAPE.flake, SHAPE.dot, SHAPE.disc]), delay: rnd(0, 9) });
      }
      return;
    case 'petals':
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        one(pick(['f6a9c4', 'f28bb0', 'ffd3e2']), { x: x + Math.cos(a) * 0.3, y: y + 0.9 + rnd(-0.1, 0.1), z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * 0.09, vy: rnd(0.05, 0.09), vz: Math.sin(a) * 0.09, life: rnd(18, 26), size: rnd(0.08, 0.11), grav: 0.008, shape: SHAPE.petal });
      }
      return;
    case 'notes':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 3, r = 0.55;
        one(pick(['7cc4ff', 'ff8ac2', 'ffe14a', '8fe07a']), { x: x + Math.cos(a) * r, y: y + 0.3 + (i / 12) * 1.5, z: z + Math.sin(a) * r, vx: -Math.sin(a) * 0.02, vy: 0.025, vz: Math.cos(a) * 0.02, life: rnd(16, 24), size: rnd(0.13, 0.17), grav: 0, shape: SHAPE.note, delay: i * 1 });
      }
      return;
    case 'rings':
      // Rings of light climb the body one after another.
      for (let k = 0; k < 4; k++) for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        one(bright ? pick(['ffffff', 'cfe2ff']) : '9ec4ff', { x: x + Math.cos(a) * 0.55, y: y + 0.15 + k * 0.5, z: z + Math.sin(a) * 0.55, vx: 0, vy: 0.02, vz: 0, life: 8, size: 0.07, grav: 0, shape: SHAPE.square, delay: k * 3 });
      }
      return;
    case 'ash':
      for (let i = 0; i < 30; i++) {
        one(pick(['3a332f', '5a4e48', '3a332f', 'ff8a3a']), { x: x + rnd(-0.4, 0.4), y: y + rnd(0.1, 1.8), z: z + rnd(-0.4, 0.4), vx: rnd(0.005, 0.03), vy: rnd(0.02, 0.05), vz: rnd(-0.015, 0.015), life: rnd(18, 30), size: rnd(0.08, 0.13), grav: 0, shape: pick([SHAPE.petal, SHAPE.square]), delay: rnd(0, 6) });
      }
      return;
    case 'geyser':
      // A jet of water: up fast in the middle, then falling round the edge.
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2, out = rnd(0.01, 0.06);
        one(pick(['5ab4f0', '9adcff', 'e8f8ff', '3a8ad8']), { x: x + rnd(-0.12, 0.12), y: y + 0.1, z: z + rnd(-0.12, 0.12), vx: Math.cos(a) * out, vy: rnd(0.24, 0.4), vz: Math.sin(a) * out, life: rnd(16, 24), size: rnd(0.08, 0.13), grav: 0.028, shape: pick([SHAPE.disc, SHAPE.square]), delay: rnd(0, 7) });
      }
      return;
    case 'coins':
      burst(e, x, y + 1, z, { n: 26, colors: ['f5c542', 'ffe27a', 'd99a1e'], shape: SHAPE.coin, speed: 0.11, up: 0.26, life: [20, 30], size: [0.11, 0.15], grav: 0.032, spread: 0.4 });
      return;
    case 'vortex':
      // Bits spin round the body and are pulled in and up.
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 6, r = 1.1 - (i / 40) * 0.7;
        one(pick(['b9a4ff', '7a6ad8', 'e6dcff']), { x: x + Math.cos(a) * r, y: y + 0.15 + (i / 40) * 1.7, z: z + Math.sin(a) * r, vx: -Math.sin(a) * 0.09 - Math.cos(a) * 0.045, vy: 0.02, vz: Math.cos(a) * 0.09 - Math.sin(a) * 0.045, life: rnd(9, 13), size: rnd(0.07, 0.1), grav: -0.002, shape: pick([SHAPE.square, SHAPE.disc]), delay: i * 0.25 });
      }
      return;
    case 'pillar':
      // A thin pillar of light, four blocks tall, that fades from the bottom.
      for (let i = 0; i < 40; i++) {
        const f = i / 40;
        one(bright ? pick(['fff6d0', 'ffffff', 'ffe9a0']) : 'ffe9a0', { x: x + rnd(-0.05, 0.05), y: y + f * 4, z: z + rnd(-0.05, 0.05), vx: 0, vy: 0.015, vz: 0, life: 7 + f * 9, size: 0.13, grav: 0, shape: SHAPE.square, delay: f * 2.5 });
      }
      burst(e, x, y + 0.1, z, { n: 14, colors: ['ffe9a0'], shape: SHAPE.star, speed: 0.12, life: [7, 11], size: [0.07, 0.1], grav: 0, spread: 0.2, flat: true });
      return;
    case 'shatter':
      // Blocky shards fall away from the body.
      for (let i = 0; i < 26; i++) {
        burst(e, x, y + rnd(0.2, 1.7), z, { n: 1, colors: ['b9bec7', '8d939d', 'dfe3e9'], shape: SHAPE.square, speed: 0.1, up: 0.12, life: [14, 22], size: [0.12, 0.2], grav: 0.04, spread: 0.6 });
      }
      return;
    case 'firework': {
      // A rocket goes up two blocks, then bursts into coloured stars.
      const cols = pick([['ff5a5a', 'ffd36a'], ['6ad1ff', 'ffffff'], ['9b7bff', 'ff8ad8'], ['6aff9b', 'fff27a']]);
      for (let i = 0; i < 8; i++) e.emit({ x, y: y + 0.3 + i * 0.25, z, vx: 0, vy: 0.02, vz: 0, life: 4, r: 1, g: 0.85, b: 0.5, size: 0.06, grav: 0, shape: SHAPE.dot, delay: i * 0.8 });
      const top = y + 2.4;
      const c = cols.map(hex);
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * Math.PI * 2, el = Math.acos(rnd(-1, 1)), v = rnd(0.12, 0.17);
        const k = pick(c);
        e.emit({ x, y: top, z, vx: Math.cos(a) * Math.sin(el) * v, vy: Math.cos(el) * v, vz: Math.sin(a) * Math.sin(el) * v, life: rnd(12, 18), r: k[0], g: k[1], b: k[2], size: rnd(0.07, 0.1), grav: 0.006, shape: SHAPE.star, delay: 7 });
      }
      return;
    }
    case 'smoke':
      for (let i = 0; i < 30; i++) {
        const g = rnd(0.42, 0.62);
        e.emit({ x: x + rnd(-0.5, 0.5), y: y + rnd(0, 1.8), z: z + rnd(-0.5, 0.5), vx: rnd(-0.02, 0.02), vy: rnd(0.02, 0.05), vz: rnd(-0.02, 0.02), life: rnd(18, 30), r: g, g, b: g * 1.02, size: rnd(0.2, 0.3), grav: -0.002, shape: SHAPE.square });
      }
      return;
    case 'lightning': {
      // A short jagged bolt from four blocks up, then a ring on the ground.
      let bx = x, bz = z;
      const col = bright ? hex('f4f8ff') : hex('9ec4ff');
      for (let i = 0; i < 18; i++) {
        const by = y + 4.2 - i * 0.24;
        if (i % 3 === 0) {
          bx += rnd(-0.18, 0.18);
          bz += rnd(-0.18, 0.18);
        }
        e.emit({ x: bx, y: by, z: bz, vx: 0, vy: 0, vz: 0, life: rnd(5, 7), r: col[0], g: col[1], b: col[2], size: 0.11, grav: 0, shape: SHAPE.square, delay: i * 0.12 });
      }
      burst(e, x, y + 0.1, z, { n: 16, colors: bright ? ['cfe2ff', 'ffffff'] : ['9ec4ff'], shape: SHAPE.streak, speed: 0.16, life: [4, 7], size: [0.05, 0.07], grav: 0, spread: 0.2, flat: true });
      return;
    }
    case 'leaves':
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 4, r = 0.3 + (i / 26) * 0.5;
        const c = hex(pick(['5fae3e', '3f8f34', '8fcf55', 'c9a24a']));
        e.emit({ x: x + Math.cos(a) * r, y: y + 0.2 + (i / 26) * 1.6, z: z + Math.sin(a) * r, vx: -Math.sin(a) * 0.04, vy: 0.015, vz: Math.cos(a) * 0.04, life: rnd(14, 22), r: c[0], g: c[1], b: c[2], size: rnd(0.07, 0.09), grav: 0.003, shape: SHAPE.leaf, delay: i * 0.2 });
      }
      return;
    case 'souls':
      for (let i = 0; i < 12; i++) {
        const c = hex(pick(['bff4ff', '8fe3f0', 'e6fbff']));
        e.emit({ x: x + rnd(-0.4, 0.4), y: y + rnd(0.3, 1.4), z: z + rnd(-0.4, 0.4), vx: rnd(-0.008, 0.008), vy: rnd(0.025, 0.04), vz: rnd(-0.008, 0.008), life: rnd(26, 36), r: c[0], g: c[1], b: c[2], size: rnd(0.08, 0.12), grav: -0.0005, shape: pick([SHAPE.petal, SHAPE.dot]), delay: rnd(0, 8) });
      }
      return;
    default:
      // Burst (default): a quick flat ring of sparks round the body.
      burst(e, x, y + 0.9, z, { n: 24, colors: bright ? ['ffffff', 'ffe9a8'] : ['ffe9a8', 'f0c050'], shape: SHAPE.square, speed: 0.3, life: [6, 10], size: [0.06, 0.09], grav: 0, spread: 0.2, flat: true });
  }
}

/** The ring that shows where a strong hit landed (impact flash). Hollow, so it never covers the target. */
export function impactRing(e: Emitter, x: number, y: number, z: number, strength: number): void {
  if (strength <= 0) return;
  e.emit({ x, y, z, vx: 0, vy: 0, vz: 0, life: 3, r: 1, g: 1, b: 1, size: 0.28 + 0.25 * strength, grav: 0, shape: SHAPE.ring });
}
