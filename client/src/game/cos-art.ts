/**
 * Pictures for the effect cosmetics on the Customize cards (section 22: every item shows what it is). Each is drawn
 * from the same source the match uses, so a card never promises something the game does not show:
 * - weapon looks and shield designs: the item sprite with the look applied (item-looks.ts);
 * - swing trails, hit particles and kill effects: the real particles (fx-styles.ts) in a small side view, moving
 *   while the card is pointed at or worn;
 * - hit sounds: the sound's own waveform;
 * - victory poses and emotes: your own character rendered in the pose;
 * - badges: a plate with the kit's item or a small pixel emblem.
 */
import * as THREE from 'three';
import { SHAPE_PIXELS, hitStyle, killStyle, trail, type Emitter, type Part } from './fx-styles.ts';
import { spritePixels, loadImage } from './textures.ts';
import { figureUrl, skinEntry } from './skin-art.ts';
import { engine } from './engine.ts';
import { PlayerModel } from './player-model.ts';
import { heldGeometry, heldLook } from './held.ts';
import { EMOTE_SECONDS, POSE_SECONDS, SHOT_AT } from './poses.ts';
import { ITEMS, KITS, isKit, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { KIT_ART } from './kit-art.ts';

const css = (w: number, h: number, cls = '') => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.className = `px art fxart ${cls}`;
  return c;
};

// ------------------------------------------------------------------ item sprites with a look
/** The weapon (or shield) sprite with a look, drawn 1:1 into a 16x16 canvas shown large and crisp. */
export function itemPicture(sprite: string, look: string): HTMLCanvasElement {
  const c = css(16, 16, 'item');
  void spritePixels(sprite, look).then(({ data, w, h }) => {
    const g = c.getContext('2d')!;
    g.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  });
  return c;
}

/** The sprite of the weapon a kit holds first (Customize shows weapon looks on it). */
export function kitWeaponSprite(kit: KitId): string {
  const k = KITS[kit];
  const id = [...k.hotbar.map((s) => s?.[0]), k.offhand?.[0]].find((i): i is ItemId => !!i && !!ITEMS[i].weapon);
  return id ? ITEMS[id].sprite : 'sword';
}

// ------------------------------------------------------------------ particles in a small side view
/** Every shape in one colour, cached as small canvases (drawn at the particle's size). */
const shapeCache = new Map<string, HTMLCanvasElement>();
function shapeCanvas(shape: number, r: number, g: number, b: number, s: number): HTMLCanvasElement {
  const key = `${shape}|${s}|${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0}`;
  let c = shapeCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = s;
    const x = c.getContext('2d')!;
    x.fillStyle = `rgb(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0})`;
    // Shrunk from 8x8: a pixel is filled when most of its part of the drawing is (a thin line keeps one pixel).
    const rows = SHAPE_PIXELS[shape]!;
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        let on = 0, all = 0;
        for (let y = Math.floor((j * 8) / s); y < Math.ceil(((j + 1) * 8) / s); y++) {
          for (let xx = Math.floor((i * 8) / s); xx < Math.ceil(((i + 1) * 8) / s); xx++) {
            all++;
            if (rows[y]![xx] === '#') on++;
          }
        }
        if (on * 2 >= all || (on > 0 && s <= 3)) x.fillRect(i, j, 1, 1);
      }
    }
    if (shapeCache.size > 400) shapeCache.clear();
    shapeCache.set(key, c);
  }
  return c;
}

interface Mini extends Part { max: number }

type Kind = 'trail' | 'hitfx' | 'kill';

/** One card's moving picture: emit, run at 20 ticks a second, start again after a pause. */
class MiniFx implements Emitter {
  ps: Mini[] = [];
  emit(p: Part): void {
    this.ps.push({ ...p, max: p.life, delay: p.delay ?? 0 });
  }
  step(k: number): void {
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i]!;
      if (p.delay && p.delay > 0) {
        p.delay -= k;
        continue;
      }
      p.life -= k;
      if (p.life <= 0) {
        this.ps.splice(i, 1);
        continue;
      }
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.z += p.vz * k;
      p.vy -= p.grav * k;
      const drag = Math.pow(0.9, k);
      p.vx *= drag;
      p.vz *= drag;
    }
  }
}

/** Scale (pixels per block), canvas size and where the ground point sits, per kind. */
const VIEW: Record<Kind, { w: number; h: number; ppb: number; ox: number; oy: number }> = {
  trail: { w: 64, h: 44, ppb: 34, ox: 30, oy: 30 },
  hitfx: { w: 64, h: 44, ppb: 30, ox: 32, oy: 40 },
  kill: { w: 64, h: 44, ppb: 12, ox: 32, oy: 41 },
};

/** The figure the hit and kill previews show behind the particles. */
const figures = new Map<string, Promise<HTMLImageElement>>();
function figure(skin: string): Promise<HTMLImageElement> {
  let p = figures.get(skin);
  if (!p) {
    p = loadImage(figureUrl(skin));
    if (figures.size > 20) figures.clear();
    figures.set(skin, p);
  }
  return p;
}

/** The tick a kill effect is at its fullest, for its still picture (7 when not listed). */
const STILL_AT: Record<string, number> = {
  finale: 14, bosskey: 9, iceburst: 10, supernova: 13, rainbow: 12, tornado: 9, tentacles: 8, fountain: 13, cubes: 7, splash: 8, moths: 10,
  burst: 4, lightning: 3, firework: 10, souls: 12, hearts: 14, bubbles: 13, snowfall: 15, notes: 11, rings: 8, ash: 12, geyser: 9, coins: 9, vortex: 8, pillar: 3, confetti: 9, petals: 9,
};

const fire = (kind: Kind, id: string, m: MiniFx, accent: string) => {
  if (kind === 'trail') {
    // A swing seen from the front: from upper right down to lower left.
    const arc: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, a = -0.4 + t * 2.3;
      arc.push([Math.cos(a) * 0.62, Math.sin(a) * 0.5 - 0.05, 0]);
    }
    trail(id, m, arc, 1.6, accent);
  } else if (kind === 'hitfx') hitStyle(id, m, 0, 0.95, 0, 7, accent);
  else killStyle(id, m, 0, 0, 0, true);
};

/**
 * A moving picture of a trail, hit or kill effect. It plays while `live()` says so (the card is pointed at or worn)
 * and otherwise rests on a still frame from the middle of the effect.
 */
export function fxPicture(kind: Kind, id: string, o: { skin: string; weapon: string; accent: string; live: () => boolean; weaponLook?: string }): HTMLCanvasElement {
  const v = VIEW[kind];
  const c = css(v.w, v.h, kind);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  let fig: HTMLImageElement | null = null;
  let sword: HTMLCanvasElement | null = null;
  if (kind !== 'trail') void figure(o.skin).then((im) => (fig = im)).catch(() => undefined);
  else void spritePixels(o.weapon, o.weaponLook ?? '').then(({ data, w, h }) => {
    sword = document.createElement('canvas');
    sword.width = w;
    sword.height = h;
    sword.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  });
  const m = new MiniFx();
  // A still frame where the effect is at its fullest.
  const stillAt = kind === 'trail' ? 4 : kind === 'hitfx' ? 2 : STILL_AT[id.split('~')[0]!] ?? 7;
  const draw = () => {
    g.clearRect(0, 0, v.w, v.h);
    if (kind === 'kill') {
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(4, v.oy, v.w - 8, 1);
    }
    if (fig && kind !== 'trail') {
      // The player who was hit, faint, so the particles read on top.
      const fh = kind === 'hitfx' ? 46 : 21, fw = Math.round((fh * fig.width) / fig.height);
      g.globalAlpha = kind === 'kill' ? 0.16 : 0.3;
      g.drawImage(fig, Math.round(v.ox - fw / 2), v.oy - fh + (kind === 'hitfx' ? 8 : 0), fw, fh);
      g.globalAlpha = 1;
    }
    if (sword) g.drawImage(sword, v.ox - 26, v.oy - 2, 16, 16);
    for (const p of m.ps) {
      if (p.delay && p.delay > 0) continue;
      const f = Math.min(1, p.life / (p.max * 0.5));
      const k = 0.6 + 0.4 * f;
      const s = Math.max(kind === 'hitfx' ? 3 : 2, Math.min(8, Math.round(p.size * (kind === 'kill' ? 40 : 50) * (0.5 + 0.5 * f))));
      // Seen a little from above, so rings on the ground read as rings.
      const x = Math.round(v.ox + (p.x + p.z * 0.35) * v.ppb - s / 2), y = Math.round(v.oy - (p.y - p.z * 0.3) * v.ppb - s / 2);
      g.drawImage(shapeCanvas(p.shape, p.r * k, p.g * k, p.b * k, s), x, y);
    }
  };
  const still = () => {
    m.ps = [];
    fire(kind, id, m, o.accent);
    for (let i = 0; i < stillAt; i++) m.step(1);
    draw();
  };
  // Draw the still frame once the figure or sword has loaded too.
  still();
  setTimeout(() => c.isConnected && !o.live() && still(), 250);
  let raf = 0, last = 0, rest = 0;
  const loop = (now: number) => {
    if (!c.isConnected) return void (raf = 0);
    if (!o.live() && m.ps.length === 0) {
      raf = 0;
      still();
      return;
    }
    const k = Math.min(3, ((now - (last || now)) / 1000) * 20);
    last = now;
    m.step(k);
    if (m.ps.length === 0) {
      rest += k;
      if (rest > 8 && o.live()) {
        rest = 0;
        fire(kind, id, m, o.accent);
      }
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  const play = () => {
    if (raf || matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduced')) return;
    m.ps = [];
    fire(kind, id, m, o.accent);
    last = 0;
    rest = 0;
    raf = requestAnimationFrame(loop);
  };
  (c as HTMLCanvasElement & { play?: () => void }).play = play;
  queueMicrotask(() => o.live() && play());
  return c;
}

// ------------------------------------------------------------------ hit sounds: the waveform
const waves = new Map<string, Promise<number[]>>();
function waveform(file: string): Promise<number[]> {
  let p = waves.get(file);
  if (!p) {
    p = fetch(`/assets/sounds/${file}.ogg`)
      .then((r) => r.arrayBuffer())
      .then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b))
      .then((buf) => {
        const d = buf.getChannelData(0);
        // Peaks of the first 0.3 s in 20 bars.
        const n = 20, len = Math.min(d.length, Math.round(buf.sampleRate * 0.3)), per = Math.max(1, Math.floor(len / n));
        const peaks: number[] = [];
        for (let i = 0; i < n; i++) {
          let m = 0;
          for (let j = i * per; j < (i + 1) * per && j < d.length; j++) m = Math.max(m, Math.abs(d[j]!));
          peaks.push(m);
        }
        const top = Math.max(0.0001, ...peaks);
        return peaks.map((x) => x / top);
      });
    waves.set(file, p);
  }
  return p;
}

/** The hit sound's waveform as pixel bars (normal hit above, strong hit below). */
export function soundPicture(set: string, accent: string): HTMLCanvasElement {
  const c = css(48, 32, 'wave');
  const g = c.getContext('2d')!;
  const base = set === 'classic' ? 'hit' : `hit-${set}`;
  const bars = (peaks: number[], y0: number, hgt: number, col: string) => {
    g.fillStyle = col;
    peaks.forEach((p, i) => {
      const hh = Math.max(1, Math.round(p * hgt));
      g.fillRect(4 + i * 2, y0 + Math.round((hgt - hh) / 2), 1, hh);
    });
  };
  void Promise.all([waveform(base), waveform(`${base}-strong`).catch(() => [] as number[])]).then(([a, b]) => {
    bars(a, 3, 12, `#${accent}`);
    bars(b, 17, 12, 'rgba(233,237,245,0.75)');
  }).catch(() => undefined);
  return c;
}

// ------------------------------------------------------------------ badges
interface Emblem {
  rows: string[];
  cols: Record<string, string>;
  /** Number under the drawing. */
  n?: string;
}
/** Metal rims, from easy to hard to earn; a badge without one has your accent color. */
const RIM = { bronze: 'c98a5a', silver: 'c9d2e0', gold: 'f2c53d', diamond: '5ad8e0' };
const RIMS: Record<string, keyof typeof RIM> = {
  tutorial: 'bronze', lessons: 'silver', botslayer: 'gold', win1: 'bronze', win10: 'silver', win50: 'gold', win100: 'diamond', streak5: 'silver', streak10: 'diamond',
  crit: 'silver', combo: 'silver', guard: 'silver', axe: 'silver', mace: 'silver', arrow: 'silver', blast: 'silver', maps: 'gold', bots: 'gold',
  rank25: 'gold', scroll: 'silver', calendar: 'silver', ladder: 'gold', boss: 'gold', team: 'silver', last: 'silver', flag: 'silver', bed: 'silver', lvl10: 'bronze', lvl25: 'silver', lvl50: 'gold',
};
/** Badges for tiers: the crest itself. */
const CREST: Record<string, string> = Object.fromEntries([1, 2, 3, 4, 5].flatMap((n) => [[`ht${n}`, `crest-${n}h`], [`lt${n}`, `crest-${n}l`]]));
/** Badges that show an item from the game. */
const BADGE_ITEM: Record<string, string> = { guard: 'shield', axe: 'axe', mace: 'mace', arrow: 'bow', blast: 'crystal' };
const CUP = ['a.######.a..', 'aa######aa..', '.a######a...', '..a####a....', '....##......', '..######....'];
const FLAME = ['.....#......', '....##..#...', '...####.#...', '..###a##....', '..##aaa##...', '...#aaa#....'];
const cup = (n: string): Emblem => ({ rows: CUP, cols: { '#': 'f2c53d', a: 'c08a1e' }, n });
const flame = (n: string): Emblem => ({ rows: FLAME, cols: { '#': 'f0742a', a: 'ffd36a' }, n });
const DIGITS: Record<string, string[]> = { 0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'], 5: ['###', '#..', '###', '..#', '###'] };

const STARS = ['.....##.....', '....####....', '.##########.', '..########..', '...######...', '..###..###..'];
const star = (n: string): Emblem => ({ rows: STARS, cols: { '#': '8ae05a' }, n });
const EMBLEMS: Record<string, Emblem> = {
  lvl10: star('10'), lvl25: star('25'), lvl50: star('50'),
  rank25: { rows: ['............', '.g........g.', '.gg......gg.', '..gg.##.gg..', '.g.######.g.', '.gg#aaaa#gg.', '..g#aaaa#g..', '...######...', '....####....', '.....##.....'], cols: { g: 'e8c040', '#': 'c9d2e0', a: '4c8dff' } },
  scroll: { rows: ['............', '..wwwwwww...', '.w.wwwwwww..', '.w.wlllww...', '...wwwwww...', '...wllllw...', '...wwwwww...', '..wwwwwww.w.', '..wwwwwww.w.', '...wwwwwww..'], cols: { w: 'f0e2bc', l: '9a7f50' } },
  calendar: { rows: ['..r......r..', '.rrrrrrrrrr.', '.rrrrrrrrrr.', '.wwwwwwwwww.', '.wgwgwgwgww.', '.wwwwwwwwww.', '.wgwgwgwwww.', '.wwwwwwwwww.', '............', '............'], cols: { r: 'e8504a', w: 'f2f4f8', g: '3f9a4a' } },
  ladder: { rows: ['..b......b..', '..bbbbbbbb..', '..b......b..', '..bbbbbbbb..', '..b......b..', '..bbbbbbbb..', '..b......b..', '..bbbbbbbb..', '..b......b..', '............'], cols: { b: 'd99a4a' } },
  boss: { rows: ['h..........h', 'hh........hh', '.hh.rrrr.hh.', '..rrrrrrrr..', '..rrrrrrrr..', '..ryyrryyr..', '..rryrryrr..', '..rrrrrrrr..', '...rwrrwr...', '....rrrr....'], cols: { h: 'f0e6d0', r: 'c8303a', y: 'ffe04a', w: 'ffffff' } },
  team: { rows: ['............', '...bb..rr...', '...bb..rr...', '..bbbbrrrr..', '.bbbbbrrrrr.', '.b.bb..rr.r.', '...bb..rr...', '..b..br..r..', '..b..br..r..', '............'], cols: { b: '4c8dff', r: 'ff5a5f' } },
  last: { rows: ['............', '#....##....#', '##..####..##', '###.####.###', '############', '#a##aa##a###', '############', '.##########.', '............', '............'], cols: { '#': 'f2c53d', a: 'e8505a' } },
  flag: { rows: ['..p.........', '..prrrrrrr..', '..prrrrrrrr.', '..prrrrrrr..', '..prrrrrr...', '..prrrrrrr..', '..p.........', '..p.........', '..p.........', '.ppp........'], cols: { p: 'c9ced6', r: 'e8404e' } },
  bed: { rows: ['............', '............', '.w..........', '.wwwrrrrrrr.', '.wwwrrrrrrr.', '.wwwrrrrrrr.', '.bbbbbbbbbb.', '.b........b.', '............', '............'], cols: { w: 'f2f2f2', r: 'd8303e', b: '8a5a32' } },
  paw: { rows: ['............', '...##..##...', '...##..##...', '.##......##.', '.##.####.##.', '...######...', '..########..', '..########..', '...##..##...', '............'], cols: { '#': 'f0a86a' } },
  bolt: { rows: ['......####..', '.....####...', '....####....', '...#######..', '..#######...', '.....###....', '....###.....', '...###......', '...#........', '............'], cols: { '#': 'ffd84a' } },
  gem: { rows: ['............', '...ccccccc..', '..cwwcccccc.', '.cwwccccccc.', '.ccccccccdd.', '..ccccccdd..', '...ccccdd...', '....ccdd....', '.....cd.....', '............'], cols: { c: '4adcf0', w: 'e0fcff', d: '1f9ab8' } },
  skull: { rows: ['...######...', '..########..', '.##########.', '.##..##..##.', '.##..##..##.', '.####..####.', '..########..', '...#.##.#...', '...#.##.#...', '............'], cols: { '#': 'f0ece4' } },
  duck: { rows: ['............', '.....yyyy...', '....yykyy...', '....yyyyooo.', '....yyyyoo..', '.y...yyy....', '.yyyyyyyyy..', '.yyyyyyyyy..', '..yyyyyyy...', '............'], cols: { y: 'ffd84a', k: '1c1c22', o: 'ff8a2a' } },
  crown: { rows: ['............', '.#...##...#.', '.##..##..##.', '.###.##.###.', '.##########.', '.##r##b##r#.', '.##########.', '.aaaaaaaaaa.', '............', '............'], cols: { '#': 'ffd84a', a: 'c8901e', r: 'ff4a5a', b: '4c8dff' } },
  snowflake: { rows: ['.....ww.....', '..w..ww..w..', '...w.ww.w...', '....wwww....', '.wwwwwwwwww.', '.wwwwwwwwww.', '....wwww....', '...w.ww.w...', '..w..ww..w..', '.....ww.....'], cols: { w: 'bfe9ff' } },
  cog: { rows: ['....#..#....', '..#.####.#..', '...######...', '.####..####.', '..##....##..', '..##....##..', '.####..####.', '...######...', '..#.####.#..', '....#..#....'], cols: { '#': 'e0a24a' } },
  anchor: { rows: ['.....##.....', '....#..#....', '.....##.....', '...######...', '.....##.....', '.....##.....', '.#...##...#.', '.##..##..##.', '..########..', '....####....'], cols: { '#': '4fe0c8' } },
  comet: { rows: ['.........ww.', '........www.', '.......www..', '..b...www...', '...b.www....', '....wwww....', '..bwwww.....', '...wwyy.....', '..wyyy......', '..wyy.......'], cols: { w: 'c8a0ff', y: 'fff2c0', b: '6a4ae0' } },
  win1: cup('1'), win10: cup('10'), win50: cup('50'), win100: cup('100'), streak5: flame('5'), streak10: flame('10'),
  heart: { rows: ['............', '..##....##..', '.#aa#..####.', '.#a########.', '.##########.', '..########..', '...######...', '....####....', '.....##.....', '............'], cols: { '#': 'e8405e', a: 'ff9aac' } },
  smile: { rows: ['...######...', '..########..', '.###a##a###.', '.###a##a###.', '.##########.', '.##a####a##.', '.###aaaa###.', '..########..', '...######...', '............'], cols: { '#': 'ffd84a', a: '4a3410' } },
  crit: { rows: ['.....##.....', '.....##.....', '....####....', '.####aa####.', '.####aa####.', '....####....', '.....##.....', '.....##.....', '............', '............'], cols: { '#': 'ffe27a', a: 'ffffff' } },
  combo: { rows: ['..#...b...c.', '.##..bb..cc.', '.#..bb..cc..', '##..b...c...', '#..bb..cc...', '#..b...c....', '..bb..cc....', '..b...c.....', '............', '............'], cols: { '#': 'ff6a5a', b: 'ffb04a', c: 'ffe27a' } },
  maps: { rows: ['...wwggww...', '..wggggwww..', '.wwgggwwggw.', '.wwwggwwggg.', '.wwwwgwwwgg.', '.wggwwwwwww.', '.wgggwwggww.', '..wggwwggw..', '...wwwwww...', '............'], cols: { w: '3a86d8', g: '6ac04a' } },
  bots: { rows: ['............', '....g..g....', '..gggggggg..', '..g##gg##g..', '..g##gg##g..', '..gggggggg..', '..g.gggg.g..', '..gg....gg..', '...gggggg...', '............'], cols: { g: 'a7afba', '#': '4fe6cf' } },
  tutorial: { // a graduation cap
    rows: ['............', '.....##.....', '...######...', '.##########.', '...######...', '....#aa#t...', '....####t...', '........t...', '.......ttt..', '............'],
    cols: { '#': '2b3142', a: '3d4459', t: 'f5c542' },
  },
  lessons: { // an open book
    rows: ['............', '.ppp....ppp.', 'pwwwp..pwwwp', 'pwllp..pwllp', 'pwwwpp.pwwwp', 'pwllpppplwwp', 'pwwwwwwwwwwp', '.pppp..pppp.', '............'],
    cols: { p: '7a4a2a', w: 'f2ead8', l: 'a8a08c' },
  },
  botslayer: { // a bot head with two crossed swords behind
    rows: ['s..........s', '.s........s.', '..s######s..', '...#gggg#...', '...#e##e#...', '...#gggg#...', '...#g##g#...', '..s######s..', '.s........s.', 's..........s'],
    cols: { s: '4fe6cf', '#': '596270', g: 'a7afba', e: 'ff5a5f' },
  },
};

/** A badge: a plate with the kit's item, or a small emblem. */
export function badgePicture(id: string, accent: string): HTMLCanvasElement {
  const c = css(24, 24, 'badge');
  const g = c.getContext('2d')!;
  if (CREST[id]) {
    void loadImage(`/assets/ui/${CREST[id]}.png`).then((im) => {
      g.imageSmoothingEnabled = false;
      const k = Math.min(24 / im.width, 24 / im.height), w = Math.round(im.width * k), hh = Math.round(im.height * k);
      g.drawImage(im, Math.round((24 - w) / 2), Math.round((24 - hh) / 2), w, hh);
    }).catch(() => undefined);
    return c;
  }
  // The plate: a little shield shape with a metal rim, or one in the accent colour.
  g.fillStyle = `#${RIMS[id] ? RIM[RIMS[id]!] : accent}`;
  g.fillRect(3, 1, 18, 16);
  g.fillRect(5, 17, 14, 3);
  g.fillRect(8, 20, 8, 2);
  g.fillRect(11, 22, 2, 1);
  g.fillStyle = '#121826';
  g.fillRect(4, 2, 16, 15);
  g.fillRect(6, 17, 12, 2);
  g.fillRect(9, 19, 6, 2);
  const kit = id.startsWith('kit_') ? (id.slice(4) as KitId) : null;
  const sprite = (kit && KIT_ART[kit]) || BADGE_ITEM[id];
  if (sprite) {
    void spritePixels(sprite, '').then(({ data, w, h }) => {
      const t = document.createElement('canvas');
      t.width = w;
      t.height = h;
      t.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
      g.drawImage(t, 4, 2, 16, 16);
    });
    return c;
  }
  const e = EMBLEMS[id];
  if (e) {
    e.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const col = e.cols[ch];
      if (!col) return;
      g.fillStyle = `#${col}`;
      g.fillRect(6 + x, (e.n ? 3 : 4) + y, 1, 1);
    }));
    if (e.n) {
      // The number under the drawing, centred.
      const w = e.n.length * 4 - 1;
      g.fillStyle = '#ffffff';
      [...e.n].forEach((d, i) => DIGITS[d]!.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && g.fillRect(12 - Math.ceil(w / 2) + i * 4 + x, 11 + y, 1, 1))));
    }
  }
  return c;
}

/** Badges drawn here (a test checks the catalog has each, and the other way round). */
export const DRAWN_BADGES = [...Object.keys(EMBLEMS), ...Object.keys(CREST), ...Object.keys(BADGE_ITEM), ...Object.keys(KIT_ART).filter(isKit).map((k) => `kit_${k}`)];

// ------------------------------------------------------------------ poses and emotes: your character, rendered
const shots = new Map<string, Promise<string>>();

/**
 * Your character in a victory pose or partway through an emote, rendered once into a picture with the 3D model the
 * game uses (so the card matches the preview). `size`: how many times larger than a card's picture. Empty when WebGL is off.
 */
export function poseShot(skin: string, gear: string, held: ItemId | null, id: string, kind: 'pose' | 'emote', size = 1): Promise<string> {
  const key = `${skin}|${gear}|${held}|${id}|${kind}|${size}`;
  let p = shots.get(key);
  if (!p) {
    p = render(skin, gear, held, id, kind, size).catch(() => '');
    if (shots.size > 60) shots.clear();
    shots.set(key, p);
  }
  return p;
}

async function render(skin: string, gear: string, held: ItemId | null, id: string, kind: 'pose' | 'emote', size: number): Promise<string> {
  if (!engine.init()) return '';
  const r = engine.renderer!;
  const g = gearOf(gear);
  // Load what the model needs first, so the one picture has the skin and the item.
  if (held) await heldGeometry(held, heldLook(g, held));
  await Promise.race([skinEntry(skin, true).ready, new Promise((res) => setTimeout(res, 1500))]);
  const model = new PlayerModel(skin, null, true);
  model.setGear(gear);
  model.setItems(held, null);
  await new Promise((res) => setTimeout(res, 0));
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.05));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.5);
  key.position.set(-0.5, 1, 1.1);
  scene.add(key, model.root);
  const W = 72 * size, H = 96 * size;
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  cam.position.set(0, 1.05, 5.2);
  cam.lookAt(0, 0.92, 0);
  const t = kind === 'pose' ? POSE_SECONDS * 0.6 : SHOT_AT[id] ?? EMOTE_SECONDS * 0.3;
  model.update({ x: 0, y: 0, z: 0, yaw: -22, pitch: 4, moving: false, attack: 0, crouch: false, age: 0, hurt: 0, dead: false, dt: 1, groundY: 0, visible: true, act: { id, t } });
  model.bodyYaw = -22;
  model.update({ x: 0, y: 0, z: 0, yaw: -22, pitch: 4, moving: false, attack: 0, crouch: false, age: 0, hurt: 0, dead: false, dt: 1, groundY: 0, visible: true, act: { id, t } });
  const rt = new THREE.WebGLRenderTarget(W, H);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevAlpha = r.getClearAlpha(), prevColor = r.getClearColor(new THREE.Color());
  const prevTarget = r.getRenderTarget();
  r.setScissorTest(false);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, 0);
  r.clear();
  r.render(scene, cam);
  const buf = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, buf);
  r.setRenderTarget(prevTarget);
  r.setClearColor(prevColor, prevAlpha);
  rt.dispose();
  model.dispose();
  // WebGL rows run bottom to top.
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const img = new ImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c.toDataURL();
}
