/**
 * Clockface (sky), small arena, 2026-12-22 (owner: replace the neon and lava maps "with something cooler").
 *
 * The face of a giant clock lying flat in the sky: a white disc 46 across in a 64 x 64 world, with a gold rim and
 * twelve hour marks. Its two hands lie across it one block high, the only cover, round a gold hub (+2).
 * Spawns 28 apart, at twelve and at six. Gears and a pendulum hang under it, more gears turn far off. The void is on
 * every side.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scenery, twin } from '../mapkit.ts';
import { gear, sweep } from './propkit.ts';

const S = 64, HEIGHT = 48, G = 30, C = S / 2, SPAWN_Z = C - 14;
const R = 23;

export function clockface(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5 - C, pz = z + 0.5 - C, d = Math.hypot(px, pz);
      if (d >= R) continue;
      const a = Math.atan2(px, -pz) / (Math.PI * 2) + 1;
      // How far round to the nearest hour, in blocks along the circle.
      const hour = Math.round(a * 12), off = Math.abs(a * 12 - hour) / 12 * Math.PI * 2 * d;
      const quarter = hour % 3 === 0;
      let b: number = Block.WoolWhite;
      if (d >= R - 1.4) b = Block.Gold;
      else if (d >= R - 2.4) b = Block.SprucePlanks;
      else if (d >= 13.5 && d < 19 && off < (quarter ? 1.6 : 0.8)) b = quarter ? Block.Gold : Block.Obsidian;
      else if (d >= 19 && d < 20) b = Block.WoolBlue;
      else if (d < 7.5 && d >= 6.6) b = Block.Gold;
      else if (d < 6.6 && (Math.floor(a * 16) % 2 === 0)) b = Block.Bone;
      twin(g, x, G, z, b);
      for (let y = G - 3; y < G; y++) twin(g, x, y, z, d >= R - 1.4 && y === G - 2 ? Block.Gold : Block.SprucePlanks);
      // The hub, one step and then another.
      if (d < 3) twin(g, x, G + 1, z, Block.Gold);
      if (d < 1.5) twin(g, x, G + 2, z, Block.Gold);
    }
  }
  // The hands: twins of each other, pointing to four and to ten, with an arrow head.
  const ang = (4 / 12) * Math.PI * 2, ux = Math.sin(ang), uz = -Math.cos(ang);
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const px = x + 0.5 - C, pz = z + 0.5 - C, along = px * ux + pz * uz, side = Math.abs(px * uz - pz * ux);
    if (along < 2.5 || along > 17) continue;
    const wide = along > 12.5 ? (17 - along) * 0.62 : 0.95;
    if (side < wide) twin(g, x, G + 1, z, along > 12.5 ? Block.Gold : Block.Obsidian);
  }
  // The works underneath: gears of three sizes and the pendulum.
  gear(g, C, G - 5, C, 15, 'y', 2, 18, Block.Metal, Block.Gold);
  gear(g, C + 10, G - 8, C - 8, 8, 'y', 2, 11, Block.Gold, Block.Metal);
  gear(g, C, G - 11, C, 6, 'y', 2, 9, Block.Metal, Block.Gold);
  sweep(g, [[C, G - 12, C], [C, 9, C]], () => 0.9, Block.Metal, false);
  gear(g, C, 6, C, 5, 'x', 2, 1, Block.Gold, Block.Metal, false);

  return {
    id: 'clockface',
    name: 'Clockface',
    theme: 'Clockwork',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 25, y: G + 20, z: C - 30, yaw: 40, pitch: 31 },
    skyTop: 0x3d63b8,
    skyHorizon: 0xffd9a8,
    fog: 0xf3cfa6,
    voidY: G - 22,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the clock 46 across)',
      hazards: 'The void on every side',
      features: 'Flat: a clock face with a gold rim and twelve hour marks; two hands one block high lie across it as low cover, round a gold hub (+2) in the middle; gears and a pendulum underneath',
    },
    backdrop: clockScenery,
  };
}

function clockScenery(): Backdrop {
  const { g, done } = scenery(S, 84, 92);
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.3 + hash2(i, 1, 1101) * 0.4) / 9) * Math.PI, d = 56 + hash2(i, 2, 1102) * 26, r = 7 + Math.floor(hash2(i, 3, 1103) * 10);
    const axis = (['x', 'z', 'y'] as const)[i % 3]!;
    gear(g, Math.round(C + Math.cos(a) * d), Math.round(20 + hash2(i, 4, 1104) * 42), Math.round(C - Math.sin(a) * d), r, axis, 3, Math.round(r * 1.2), i % 2 ? Block.Gold : Block.Metal, i % 2 ? Block.Metal : Block.Gold);
  }
  return done();
}
