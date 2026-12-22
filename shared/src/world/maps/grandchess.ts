/**
 * Grand Chess (dream), medium arena, 2026-12-22 (owner: replace the neon and lava maps "with something cooler").
 *
 * A giant chess board floating in the sky, 54 x 54 in a 96 x 96 world: eight by eight squares of six blocks each inside a
 * wooden frame, flat from end to end. A game is under way: six ivory and black pieces, 7 to 14 high, stand on each half,
 * far enough apart to fight between and to break a line of sight. Spawns 40 apart. The void is on every side.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scenery, twin } from '../mapkit.ts';
import { chessPiece, type Piece } from './propkit.ts';

const S = 96, HEIGHT = 48, G = 22, C = S / 2, SPAWN_Z = C - 20;
const SQ = 6, HALF = SQ * 4, FRAME = 3;

export function grandChess(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const E = HALF + FRAME;
  for (let z = C - E; z < C; z++) {
    for (let x = C - E; x < C + E; x++) {
      const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C), m = Math.max(dx, dz);
      let b: number;
      if (m < HALF) b = (Math.floor((x - C + HALF) / SQ) + Math.floor((z - C + HALF) / SQ)) % 2 === 0 ? Block.Blackstone : Block.WoolWhite;
      else if (m < HALF + 1) b = Block.Gold;
      else b = dx > HALF + 1 && dz > HALF + 1 ? Block.Gold : Block.SprucePlanks;
      twin(g, x, G, z, b);
      for (let y = G - 3; y < G; y++) twin(g, x, y, z, y === G - 2 && m > E - 1 ? Block.Gold : Block.SprucePlanks);
      // The foot under it, narrower with each step.
      for (let y = 3; y < G - 3; y++) {
        const step = Math.floor((G - 4 - y) / 2);
        const r = step < 5 ? E - 4 - step * 4 : 7 + (y < 6 ? (6 - y) * 2 : 0);
        if (m < r) twin(g, x, y, z, m > r - 1 && y % 2 === 0 ? Block.SpruceLog : Block.SprucePlanks);
      }
    }
  }
  const put = (kind: Piece, file: number, rank: number, white: boolean, face: 1 | -1 = 1) =>
    chessPiece(g, kind, C - HALF + (file + 0.5) * SQ, G, C - HALF + (rank + 0.5) * SQ, white ? Block.Bone : Block.Obsidian, white ? Block.Gold : Block.RedPlanks, 1, face);
  put('rook', 0, 0, true);
  put('knight', 6, 1, true, 1);
  put('pawn', 2, 2, true);
  put('pawn', 5, 3, false);
  put('bishop', 7, 3, false);
  put('queen', 0, 3, false);

  return {
    id: 'grand_chess',
    name: 'Grand Chess',
    theme: 'Dream',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 31, y: G + 22, z: C - 36, yaw: 40, pitch: 27 },
    skyTop: 0x4a52b8,
    skyHorizon: 0xf7c8dc,
    fog: 0xe3bcd8,
    voidY: G - 14,
    below: 'void',
    notes: {
      size: '96 x 96 blocks (the board 54 x 54)',
      hazards: 'The void on every side',
      features: 'Flat: a chess board of 64 squares, six blocks each, in a wooden frame; on each half a white rook, knight and pawn and a black pawn, bishop and queen as cover',
    },
    backdrop: chessScenery,
  };
}

/** Lost squares with a piece on them, drifting round the board. */
function chessScenery(): Backdrop {
  const { g, done } = scenery(S, 84, 88);
  const kinds: Piece[] = ['king', 'pawn', 'rook', 'knight', 'bishop', 'pawn', 'queen'];
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.25 + hash2(i, 1, 1131) * 0.5) / 7) * Math.PI, d = 72 + hash2(i, 2, 1132) * 28;
    const x = Math.round(C + Math.cos(a) * d), z = Math.round(C - Math.sin(a) * d), y = Math.round(8 + hash2(i, 3, 1133) * 38);
    const white = i % 2 === 0;
    for (let dx = -7; dx < 7; dx++) for (let dz = -7; dz < 7; dz++) {
      const m = Math.max(Math.abs(dx + 0.5), Math.abs(dz + 0.5));
      for (let k = 0; k < 4; k++) if (m < 7 - k * 1.5) twin(g, x + dx, y - k, z + dz, k === 0 && m < 6 ? (white ? Block.Blackstone : Block.WoolWhite) : Block.SprucePlanks);
    }
    chessPiece(g, kinds[i]!, x, y, z, white ? Block.Bone : Block.Obsidian, white ? Block.Gold : Block.RedPlanks, 2, hash2(i, 4, 1134) < 0.5 ? 1 : -1);
  }
  return done();
}
