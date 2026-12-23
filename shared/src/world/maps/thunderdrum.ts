/**
 * Thunder Drum (a temple in the clouds), sumo arena, 2026-12-23 (the Sumo kit, docs/kits/PLAN.md).
 *
 * You fight on the skin of a giant taiko drum: a pale disc 17 across with a red and black sign of three commas in the
 * middle, and nothing round it. The drum stands on a carved frame on a rock with a small temple yard: lanterns, red gates,
 * cherry trees, two drumsticks as long as trees leaning against it. Whoever is off the skin is out. Starts 9 apart.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, cherryTree, floatIsland, scenery, twin } from '../mapkit.ts';
import { disc, sweep } from './propkit.ts';

const S = 64, HEIGHT = 56, G = 34, C = S / 2, R = 8.5;
const YARD = 17;

export function thunderDrum(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  // The skin: a thin dark line near the edge, and two commas chasing each other (the same after a half turn).
  disc(C, C, R, (x, z, d) => {
    if (z >= C) return;
    const px = x + 0.5 - C, pz = z + 0.5 - C, a = Math.atan2(pz, px);
    const swirl = ((a / Math.PI + d * 0.16 + 4) % 2);
    const mark = d < 4.6 && swirl < 1;
    twin(g, x, G, z, d > R - 1.3 ? Block.RedPlanks : d > R - 2.4 ? Block.WoolBlack : mark ? Block.WoolRed : Block.Bone);
  });
  // The barrel: wider in the middle but never wider than the skin (no ledge to land on), red lacquer, gold bands and studs.
  for (let y = G - 1; y > G - 12; y--) {
    const k = (G - 6 - y) / 6, r = R - 1.9 + 1.7 * (1 - k * k), band = y === G - 2 || y === G - 10, stud = y === G - 1 || y === G - 11;
    disc(C, C, r, (x, z, d) => {
      if (z >= C || d < r - 2.2) return;
      const a = Math.atan2(z + 0.5 - C, x + 0.5 - C);
      twin(g, x, y, z, stud && Math.floor(a * 9) % 2 === 0 && d > r - 1.2 ? Block.Gold : band ? Block.Gold : Block.RedPlanks);
    });
  }
  // The frame it hangs in: four carved posts with gold caps, and rails between them.
  for (const [x, z] of [[C - 12, C - 7], [C + 10, C - 7]] as const) {
    box(g, x, YARD, z, x + 1, G - 8, z + 1, Block.SpruceLog);
    box(g, x, G - 7, z, x + 1, G - 7, z + 1, Block.Gold);
  }
  for (const y of [YARD + 3, G - 9]) box(g, C - 12, y, C - 7, C + 11, y, C - 7, Block.SprucePlanks);
  // The rock it stands on, with a paved yard.
  floatIsland(g, C, YARD - 1, C, 19, 13, 611);
  disc(C, C, 13.5, (x, z, d) => { if (z < C) twin(g, x, YARD - 1, z, d > 12.3 ? Block.Polished : hash2(x, z, 612) < 0.2 ? Block.MossyBricks : Block.StoneBricks); });
  // A drumstick on each side, its head on the ground and its end against the frame.
  sweep(g, [[C - 15, YARD + 1, C + 6], [C - 11.5, G - 7, C - 5]], (t) => (t < 0.16 ? 1.9 : 0.9), Block.LightPlanks, false);
  // Lanterns on posts, and a red gate before and behind.
  for (const [x, z] of [[C - 6, C - 14], [C + 5, C - 14]] as const) {
    box(g, x, YARD, z, x, YARD + 2, z, Block.SpruceLog);
    twin(g, x, YARD + 3, z, Block.Lamp);
    twin(g, x, YARD + 4, z, Block.RedPlanks);
  }
  for (const x of [C - 4, C + 3]) box(g, x, YARD, C - 17, x, YARD + 6, C - 17, Block.RedPlanks);
  box(g, C - 6, YARD + 7, C - 17, C + 5, YARD + 7, C - 17, Block.RedPlanks);
  box(g, C - 5, YARD + 5, C - 17, C + 4, YARD + 5, C - 17, Block.RedPlanks);
  box(g, C - 7, YARD + 8, C - 17, C + 6, YARD + 8, C - 17, Block.WoolBlack);
  cherryTree(g, C + 15, YARD, C - 5, 7, 613);

  return {
    id: 'thunder_drum', name: 'Thunder Drum', theme: 'Sumo', world: w,
    spawns: [{ x: C, y: G + 1, z: C - 4.5, yaw: 0 }, { x: C, y: G + 1, z: C + 4.5, yaw: 180 }],
    view: { x: C + 19, y: G + 13, z: C - 21, yaw: 42, pitch: 31 },
    skyTop: 0x4a6fc4, skyHorizon: 0xffc9b0, fog: 0xf6cfc0, voidY: G - 1.5, below: 'void',
    notes: {
      size: '17 blocks across (a 64 x 64 world)',
      hazards: 'The edge of the drum on every side: whoever is off it is out',
      features: 'Only for Sumo. The flat skin of a giant drum with a red mark in the middle; below it, out of reach, a temple yard with lanterns, gates, cherry trees and two giant drumsticks',
    },
    backdrop: peaks,
  } as MapDef;
}

/** More rocks in the clouds, each with a tree or a gate. */
function peaks(): Backdrop {
  const { g, done } = scenery(S, 72, 80);
  for (let i = 0; i < 8; i++) {
    const a = ((i + hash2(i, 1, 621) * 0.5) / 8) * Math.PI, d = 50 + hash2(i, 2, 622) * 26, r = 6 + hash2(i, 3, 623) * 6;
    const x = Math.round(C + Math.cos(a) * d), z = Math.round(C - Math.sin(a) * d), y = Math.round(14 + hash2(i, 4, 624) * 26);
    floatIsland(g, x, y, z, r, 9, 630 + i);
    if (i % 3) cherryTree(g, x, y + 1, z, 6, 640 + i);
    else {
      for (const k of [-3, 3]) box(g, x + k, y + 1, z, x + k, y + 6, z, Block.RedPlanks);
      box(g, x - 5, y + 7, z, x + 5, y + 7, z, Block.RedPlanks);
    }
  }
  return done();
}
