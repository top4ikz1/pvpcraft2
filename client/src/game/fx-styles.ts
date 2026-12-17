/**
 * The look of every effect cosmetic (sections 22, 24, 37): swing trails, hit particles and kill effects, written once
 * and drawn two ways: as 3D particles in matches (effects.ts) and as small moving pictures on the Customize cards
 * (cos-art.ts). Particles are square-pixel shapes in Minecraft's style, small and short-lived so they never hide the
 * opponent or the crosshair (section 23). Units: blocks, ticks (20 per second).
 */

/** Particle shapes, each an 8x8 pixel drawing ('#' filled). */
export const SHAPE = { square: 0, star: 1, shard: 2, petal: 3, ring: 4, dot: 5, streak: 6, leaf: 7 } as const;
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
};

/** Particles along a swing arc (points in order, from where the swing starts); the arc fills in over 3 ticks. */
export function trail(id: string, e: Emitter, arc: [number, number, number][], scale = 1): void {
  const t = TRAILS[id];
  if (!t || arc.length < 2) return;
  const cols = t.colors.map(hex);
  for (let i = 0; i < t.n; i++) {
    const u = (i + Math.random() * 0.6) / t.n;
    const f = u * (arc.length - 1), j = Math.min(arc.length - 2, Math.floor(f)), w = f - j;
    const p = arc[j]!, q = arc[j + 1]!;
    const c = pick(cols);
    e.emit({
      x: p[0] + (q[0] - p[0]) * w, y: p[1] + (q[1] - p[1]) * w, z: p[2] + (q[2] - p[2]) * w,
      vx: rnd(-1, 1) * t.drift, vy: rnd(-1, 1) * t.drift, vz: rnd(-1, 1) * t.drift,
      life: rnd(...t.life), r: c[0], g: c[1], b: c[2], size: rnd(...t.size) * scale, grav: t.grav,
      shape: Array.isArray(t.shape) ? pick(t.shape) : t.shape, delay: u * 3,
    });
  }
}

// ------------------------------------------------------------------ hit particles
/** `accent`: the hitter's accent colour (Pixels uses it). */
export function hitStyle(id: string, e: Emitter, x: number, y: number, z: number, dmg: number, accent = '4d8df0'): void {
  const n = Math.min(14, 3 + dmg);
  switch (id) {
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
export function killStyle(id: string, e: Emitter, x: number, y: number, z: number, bright = true): void {
  switch (id) {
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
