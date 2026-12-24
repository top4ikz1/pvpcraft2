/**
 * The trident as a thing in the world (owner 2026-12-23: "they are long and thin", then "lifeless and weird"): a long thin
 * shaft with a dark wrapped grip, a gold collar with a glowing gem, a leaf-shaped blade and two curved points with barbs.
 * Every pixel of it has its own tone, a sheen runs along it and the gem breathes. Units are pixels; it stands along +y with
 * its points up and the place where a hand holds it at 0. Our own drawing.
 */
import * as THREE from 'three';
import { settings } from '../core/settings.ts';

interface Tones { low: number; high: number; wrap: [number, number]; gold: [number, number, number]; head: [number, number, number, number]; gem: number; sheen: number }
const SEA: Tones = { low: 0x00a8b4, high: 0x5cf7dc, wrap: [0xe9e2c6, 0xffffff], gold: [0xfff0a0, 0xffc928, 0xe08e10], head: [0x00c49a, 0x1cf0bc, 0x86ffe0, 0xffffff], gem: 0xc8fff6, sheen: 0xd8fff6 };
const WATER: Tones = { low: 0x1f66ff, high: 0x86c8ff, wrap: [0xdfe8ff, 0xffffff], gold: [0xffffff, 0xd9e8ff, 0x9dbcff], head: [0x1078ff, 0x34a8ff, 0xa4e0ff, 0xffffff], gem: 0xe6fbff, sheen: 0xe2f6ff };

/** From the end of the shaft to its collar, and where the hand is on it. */
const SHAFT = 24, HAND = 11;
/** From the hand to the longest point. */
export const TRIDENT_TIP = SHAFT + 9.6 - HAND;

/** The same grain every time. */
const grain = (a: number, b: number, c: number) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };

const made = new Map<boolean, THREE.BufferGeometry>();
export function tridentGeometry(water: boolean): THREE.BufferGeometry {
  const was = made.get(water);
  if (was) return was;
  const t = water ? WATER : SEA, pos: number[] = [], nrm: number[] = [], col: number[] = [], glow: number[] = [], c = new THREE.Color(), c2 = new THREE.Color();
  /** A box round (x, y, z), turned by `turn` about its own axis, each face with its own grain; `g` 0..1 glows. */
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex: number | THREE.Color, o: { turn?: number; lean?: number; g?: number; grain?: number } = {}) => {
    const b = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (o.turn) b.rotateY(o.turn);
    if (o.lean) b.rotateZ(o.lean);
    b.translate(x, y - HAND, z);
    const p = b.getAttribute('position').array as Float32Array, n = b.getAttribute('normal').array as Float32Array;
    if (typeof hex === 'number') c.setHex(hex); else c.copy(hex);
    for (let f = 0; f < p.length / 18; f++) {
      const k0 = 1 + (grain(x * 3 + f, y * 5, z + f * 7) - 0.5) * (o.grain ?? 0.22);
      for (let v = 0; v < 6; v++) {
        const i = f * 18 + v * 3;
        pos.push(p[i]!, p[i + 1]!, p[i + 2]!);
        nrm.push(n[i]!, n[i + 1]!, n[i + 2]!);
        // Lit from the front and above, as the flat items are drawn.
        const k = k0 * (n[i + 1]! > 0.5 ? 1.1 : Math.abs(n[i]!) > 0.7 ? 0.88 : 1);
        col.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k));
        glow.push(o.g ?? 0);
      }
    }
    b.dispose();
  };
  const mix = (a: number, b: number, f: number) => c2.setHex(a).lerp(new THREE.Color(b), f).clone();

  // The foot, the shaft (darker below, lighter above), and the grip wound with a strap.
  box(0, 0.3, 0, 0.7, 0.8, 0.7, t.gold[2]!, { turn: Math.PI / 4 });
  box(0, 1.1, 0, 1.3, 0.9, 1.3, t.gold[1]!);
  for (let y = 2; y < SHAFT; y++) {
    const grip = y >= 7 && y <= 14;
    if (grip) box(0, y, 0, 1.16, 1, 1.16, t.wrap[(y + (y >> 1)) % 2]!, { grain: 0.3 });
    else box(0, y, 0, 0.92, 1, 0.92, mix(t.low, t.high, y / SHAFT));
  }
  for (const y of [6.4, 14.9]) box(0, y, 0, 1.36, 0.6, 1.36, t.gold[1]!);
  // The collar opens like a cup and holds the gem.
  box(0, SHAFT, 0, 1.4, 0.8, 1.4, t.gold[2]!);
  box(0, SHAFT + 0.7, 0, 1.8, 0.7, 1.5, t.gold[1]!);
  box(0, SHAFT + 1.3, 0, 2.4, 0.6, 1.3, t.gold[0]!);
  box(0, SHAFT + 1.7, 0, 1.15, 1.15, 1.9, t.gem, { turn: 0, lean: Math.PI / 4, g: 1, grain: 0.05 });
  // The two curved points: out from the collar, round and up, a little inward at the end; a barb on each.
  const curve: [number, number, number, number][] = [[1.35, 1.7, 1.1, 0], [2.15, 2.15, 1.1, 0], [2.85, 2.9, 1.05, 1], [3.15, 3.85, 1, 1], [3.15, 4.85, 0.95, 2], [2.98, 5.8, 0.85, 2], [2.75, 6.65, 0.7, 2], [2.55, 7.35, 0.5, 3], [2.42, 7.95, 0.3, 3]];
  for (const s of [-1, 1]) {
    for (const [x, y, w, tone] of curve) box(s * x, SHAFT + y, 0, w, 1.05, Math.max(0.35, w * 0.9), t.head[tone]!, { g: tone === 3 ? 0.35 : 0 });
    box(s * 3.75, SHAFT + 5.1, 0, 0.6, 0.5, 0.5, t.head[2]!, { lean: s * -0.7 });
    box(s * 2.45, SHAFT + 5.4, 0, 0.5, 0.45, 0.45, t.head[1]!, { lean: s * 0.7 });
  }
  // The blade: narrow, wide, then to a point, with a ridge of light down its middle.
  const leaf: [number, number][] = [[2.6, 1], [3.5, 1.1], [4.4, 1.5], [5.3, 1.95], [6.2, 1.9], [7.1, 1.45], [7.9, 0.95], [8.6, 0.55], [9.2, 0.28]];
  leaf.forEach(([y, w], i) => {
    box(0, SHAFT + y, 0, w, 0.95, 0.55, t.head[i < 2 ? 0 : i < 6 ? 1 : 2]!);
    if (i > 0) box(0, SHAFT + y, 0, Math.max(0.26, w * 0.34), 0.95, 0.85, t.head[i > 5 ? 3 : 2]!, { g: i > 5 ? 0.4 : 0.12 });
  });

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1));
  made.set(water, out);
  return out;
}

/** The clock of the sheen, shared by every trident; whoever draws moves it on. */
const uTime = { value: 0 };
export const tridentClock = (): void => { uTime.value = settings.s.reducedMotion ? 1.3 : performance.now() / 1000; };

/** Lit like any other item, and besides: a sheen that runs up the metal now and then, and the breath of the gem. */
export function tridentMaterial(water: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }), sheen = new THREE.Color(water ? WATER.sheen : SEA.sheen);
  m.onBeforeCompile = (s) => {
    s.uniforms['uTime'] = uTime;
    s.uniforms['uSheen'] = { value: sheen };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uSheen;\nvarying float vGlow;\nvarying vec3 vAt;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float run = fract(uTime * 0.42) * 74.0 - 18.0;
        float band = exp(-pow((vAt.y + vAt.x * 0.9 - run) / 2.1, 2.0));
        float ripple = 0.5 + 0.5 * sin(vAt.y * 0.9 - uTime * 2.6 + vAt.x * 1.7);
        totalEmissiveRadiance += diffuseColor.rgb * 0.2 + uSheen * (band * 0.6 + ripple * 0.05);
        totalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.75 + 0.35 * sin(uTime * 2.4));`);
  };
  m.customProgramCacheKey = () => 'trident';
  return m;
}
