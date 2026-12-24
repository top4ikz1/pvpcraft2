/**
 * A character's look (spec section 22, Character): mix-and-match parts with colors, classic or slim arms, a cape,
 * a hat and an accessory, or an uploaded 64x64 skin. The whole look travels as one short code so the server can check
 * it and other players see the same character. Cosmetics are drawn only: nothing here reaches the simulation, so no
 * cosmetic can change a hitbox.
 */

export const HAIR_STYLES = ['short', 'fringe', 'long', 'buzz', 'spiky', 'curly', 'bun', 'mohawk', 'sidepart', 'bald',
  'ponytail', 'braids', 'afro', 'undercut', 'bowl', 'messy', 'pigtails', 'wavy'] as const;
export const FACE_STYLES = ['plain', 'smile', 'freckles', 'stern', 'blush', 'sleepy',
  'beard', 'stubble', 'mustache', 'grin', 'scar', 'eyepatch', 'paint', 'bandage'] as const;
export const TOP_STYLES = ['tee', 'hoodie', 'jacket', 'armor', 'sweater', 'vest', 'robe', 'tank',
  'striped', 'overalls', 'suit', 'raglan', 'jersey', 'poncho', 'flannel', 'puffer'] as const;
export const BOTTOM_STYLES = ['pants', 'jeans', 'shorts', 'cargo', 'skirt', 'track', 'patched', 'leggings', 'camo'] as const;
export const SHOE_STYLES = ['sneakers', 'boots', 'hightops', 'sandals', 'plain', 'runners', 'rain', 'wraps', 'slippers'] as const;
export const CAPES = ['none', 'cloth', 'checker', 'frost', 'leaf', 'ember', 'royal', 'starry',
  'bands', 'cross', 'chevron', 'heart', 'waves', 'bolt', 'sun', 'sunset', 'diamond', 'halves', 'honey', 'bricks', 'moon',
  'blizzard', 'clockface', 'kraken', 'nebula', 'skull', 'swords', 'paw', 'eye', 'camo', 'circuit', 'feather', 'rainbow', 'scales', 'wyvern', 'laurels'] as const;
export const HATS = ['none', 'cap', 'beanie', 'strawhat', 'headband', 'crown',
  'tophat', 'cowboy', 'chef', 'miner', 'beret', 'party', 'wizard', 'flowers', 'catears', 'halo', 'horns', 'pirate', 'fisher', 'fedora',
  'earmuffs', 'goggles', 'shark', 'antenna', 'viking', 'sombrero', 'bunny', 'mushroom', 'propeller', 'laurel', 'santa', 'cake', 'dragon'] as const;
export const ACCS = ['none', 'scarf', 'backpack', 'glasses', 'headphones', 'pouch',
  'shades', 'quiver', 'wings', 'medal', 'sash', 'pads', 'satchel', 'bowtie', 'mask', 'lantern', 'flower', 'tail',
  'jetpack', 'guitar', 'bell', 'shell', 'butterfly', 'dragonw', 'scroll', 'plush'] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type FaceStyle = (typeof FACE_STYLES)[number];
export type TopStyle = (typeof TOP_STYLES)[number];
export type BottomStyle = (typeof BOTTOM_STYLES)[number];
export type ShoeStyle = (typeof SHOE_STYLES)[number];
export type CapeId = (typeof CAPES)[number];
export type HatId = (typeof HATS)[number];
export type AccId = (typeof ACCS)[number];

/** Colors are 6-digit lowercase hex without '#'. */
export interface Look {
  arms: 'slim' | 'classic';
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  face: FaceStyle;
  top: TopStyle;
  topColor: string;
  /** Second color of the top: a jacket's shirt, a hoodie's strings, armor's metal, a sweater's band. */
  detail: string;
  bottom: BottomStyle;
  bottomColor: string;
  shoes: ShoeStyle;
  shoeColor: string;
  sole: string;
}

/** Your own colors on what you wear (6 hex digits), or '' for the item's own colors. */
export interface WearColors {
  /** The cape's cloth and its pattern. */
  capeC: string;
  capeC2: string;
  hatC: string;
  accC: string;
}

export interface Appearance extends WearColors {
  look: Look;
  /** An uploaded or edited skin (its server id, 16 hex digits), drawn instead of the parts; '' for none. */
  upload: string;
  cape: CapeId;
  hat: HatId;
  acc: AccId;
}

export const NO_WEAR_COLORS: WearColors = { capeC: '', capeC2: '', hatC: '', accC: '' };

const L = (arms: Look['arms'], skin: string, hair: string, hairStyle: HairStyle, eyes: string, face: FaceStyle, top: TopStyle, topColor: string,
  detail: string, bottom: BottomStyle, bottomColor: string, shoes: ShoeStyle, shoeColor: string, sole: string): Look =>
  ({ arms, skin, hair, hairStyle, eyes, face, top, topColor, detail, bottom, bottomColor, shoes, shoeColor, sole });

/**
 * The premade characters. s1 to s8 are the looks approved in stage 1 (same colors and parts); s9 to s24 came with
 * stage 3, s25 to s40 with stage 4, s41 to s60 with stage 8. Names and which ones are earned live in the catalog.
 */
export const PREMADE: Look[] = [
  L('slim', 'e0ac7e', '3a2414', 'fringe', '4a6fa8', 'plain', 'jacket', '2f5fbf', 'e9e5da', 'pants', '2a2f3d', 'sneakers', '2b2b31', 'd9d4ca'),
  L('slim', 'a8714a', '1b1410', 'short', '4a2e1a', 'plain', 'hoodie', 'd9822b', 'f3f3f3', 'pants', '2d3b52', 'sneakers', '1c1c22', 'e0e0e0'),
  L('slim', 'f1c7a0', 'b0562a', 'long', '3d6b3a', 'plain', 'hoodie', '3f8f5a', 'e7f0e2', 'pants', '3b3330', 'sneakers', '4a3322', '2a2220'),
  L('slim', 'c98d62', '0f0d0c', 'buzz', '3a2616', 'plain', 'armor', 'aeb4bd', 'c9ced6', 'pants', '3a4152', 'sneakers', '5a6270', '2a2a2e'),
  L('slim', 'e8b48c', 'e3b347', 'long', '2f7d4f', 'plain', 'jacket', '8a3fb8', '1f1a26', 'pants', '22222a', 'sneakers', '2b2b31', 'e6e1d8'),
  L('slim', '8a5a3c', '241812', 'fringe', '2a1a10', 'plain', 'tee', 'c23b3b', 'e8e8e8', 'pants', '2c3442', 'sneakers', 'e9e9e9', 'bdbdbd'),
  L('slim', 'f0c29a', '6b4a2b', 'short', '5a7fa8', 'plain', 'jacket', '2b9aa0', 'f2efe6', 'pants', '414a58', 'sneakers', '2b2b31', 'd9d4ca'),
  L('slim', 'd9a073', 'd8d0c4', 'buzz', '6a5a8a', 'plain', 'hoodie', '2e2f38', 'f5c542', 'pants', '1f2028', 'sneakers', 'f2f2f2', 'c9c9c9'),
  L('classic', 'c68a5e', '2a1c12', 'spiky', '3a2a1a', 'smile', 'tank', 'f0f0ec', 'd94a3a', 'shorts', '2b4f8f', 'sneakers', 'd94a3a', 'f2f2f2'),
  L('classic', 'b98058', '5a3a22', 'short', '2f4a2a', 'stern', 'vest', '5b3b25', 'd9cfb8', 'cargo', '4f5a3a', 'boots', '4a3020', '2a1d14'),
  L('slim', 'f2d2b4', '2b2420', 'sidepart', '3e5a7a', 'plain', 'robe', '3b4a7a', 'd9b44a', 'pants', '2a2e44', 'plain', '3a2c22', '1e1814'),
  L('slim', 'eac0a0', 'f0ead8', 'bun', '6f8fb8', 'blush', 'sweater', 'dbe6f0', '5b88c4', 'skirt', '3a4a6a', 'boots', 'e8e4dc', '8a8f9a'),
  L('classic', '7a4c30', '15110e', 'mohawk', '2a1a10', 'stern', 'hoodie', '23262e', 'e24a4a', 'jeans', '35486a', 'hightops', 'e24a4a', 'f2f2f2'),
  L('slim', 'f3cfae', 'c4642c', 'curly', '4a7a3a', 'freckles', 'tee', 'f2c53d', '3a3a3a', 'shorts', '6a8a4a', 'sandals', '7a5232', 'c9a37a'),
  L('classic', 'd7a27a', '3b2a1e', 'short', '3a5a8a', 'stern', 'jacket', '22304f', 'd9b44a', 'pants', '1d2438', 'boots', '23201e', '141210'),
  L('slim', '9a6440', '1e1612', 'curly', '3a2416', 'smile', 'vest', '3f7a4a', 'efe6d0', 'jeans', '3e5274', 'sneakers', 'f0f0f0', '6aa86a'),
  L('slim', 'f5d6bc', '8f5a2e', 'long', '4a6a3a', 'sleepy', 'sweater', 'c45a6a', 'f2e2c4', 'pants', '4a3a36', 'plain', '3a2a24', '1e1614'),
  L('classic', 'e2b48c', 'a01e1e', 'spiky', '2a2a2a', 'plain', 'jacket', '1c1c22', 'c8262a', 'jeans', '24242c', 'hightops', 'f2f2f2', '1c1c22'),
  L('classic', '6b4028', '0e0b09', 'buzz', '24160e', 'smile', 'tee', '2a8a8a', 'f2f2f2', 'cargo', '6a5a40', 'sneakers', '3a3a40', 'e8e8e8'),
  L('slim', 'ebc39d', 'e6d06a', 'fringe', '3a6aa8', 'plain', 'armor', 'c9a24a', 'e8c860', 'pants', '3a2a1a', 'boots', '6a4a2a', '2a1d14'),
  L('slim', 'c99470', '2e2238', 'bun', '6a4a8a', 'plain', 'robe', '5a2f7a', 'c9a2e8', 'skirt', '2e2238', 'plain', '2a2030', '141018'),
  L('classic', 'dcae86', '1b1b22', 'sidepart', '2a2a3a', 'stern', 'armor', '3a3e48', '5a606e', 'pants', '22252c', 'boots', '2a2c32', '111215'),
  L('classic', 'f0c8a4', 'c43a1a', 'mohawk', '3a5a2a', 'freckles', 'armor', '8a2a1a', 'e86a2a', 'pants', '3a1e16', 'boots', '2a1a14', '120c0a'),
  L('slim', 'e6b896', 'f2f2f2', 'long', '4a8ac4', 'plain', 'robe', 'f2f2f2', 'd9b44a', 'pants', 'd8d8e0', 'plain', 'e0d8c4', 'b8a888'),
  L('classic', 'd9a073', '3a2414', 'short', '4a2e1a', 'stubble', 'overalls', '3d5a8a', 'c8b48a', 'pants', '3d5a8a', 'boots', '4a3020', '2a1d14'),
  L('classic', 'c98d62', '1b1410', 'long', '3a2616', 'eyepatch', 'striped', 'c23b3b', 'f0ece4', 'patched', '2e2f38', 'boots', '3a2418', '1c120c'),
  L('slim', 'f0c29a', '5a3a22', 'bun', '3e5a7a', 'smile', 'suit', 'eeeeea', 'c23b3b', 'pants', '2a2a30', 'plain', '1c1c20', '3a3a40'),
  L('classic', 'b98058', '15110e', 'buzz', '3a2616', 'plain', 'raglan', '1f6f8a', '16222c', 'leggings', '16222c', 'plain', 'f2c53d', 'c9a02a'),
  L('slim', 'f1c7a0', 'e3b347', 'ponytail', '4a6a3a', 'blush', 'overalls', 'e8b83a', 'f6f1e2', 'pants', 'e8b83a', 'rain', '3a3a40', '1e1e22'),
  L('slim', '8a5a3c', '15110e', 'braids', '2a1a10', 'plain', 'robe', '1c2350', 'e8c860', 'pants', '141a3a', 'plain', '2a2a4a', '14142a'),
  L('classic', 'e2b48c', '6b4a2b', 'sidepart', '5a7fa8', 'mustache', 'puffer', '6a4a2a', 'e8dcc0', 'cargo', '6a5a40', 'boots', '3a2a1e', '1e1610'),
  L('slim', 'c68a5e', '5a3a22', 'wavy', '3d6b3a', 'plain', 'poncho', '3f6a3a', 'b8924a', 'leggings', '3a3226', 'wraps', '6a5230', '4a3a24'),
  L('classic', '9a6440', '1e1612', 'bald', '3a2416', 'beard', 'vest', '4a3222', 'c8bca4', 'pants', '33302e', 'boots', '2a2622', '14110f'),
  L('classic', 'f3cfae', 'c4642c', 'messy', '4a7a3a', 'grin', 'flannel', 'b8402e', '1c1c22', 'patched', '35486a', 'hightops', 'f2f2f2', 'd94a3a'),
  L('slim', 'd7a27a', '2a1c12', 'bald', '3a2a1a', 'sleepy', 'poncho', 'd9822b', 'f2c53d', 'skirt', 'c8701e', 'sandals', '8a5a32', 'c9a37a'),
  L('slim', 'e8b48c', '3a2414', 'sidepart', '3e5a7a', 'stern', 'jacket', 'a08658', '3a2e22', 'pants', '4a3e2e', 'plain', '2e2218', '18120c'),
  L('classic', '7a4c30', '0e0b09', 'undercut', '2a1a10', 'paint', 'jersey', 'd8283c', 'f2f2f2', 'track', '22222a', 'runners', 'f2f2f2', 'd8283c'),
  L('classic', 'eac0a0', 'b0562a', 'bowl', '6f8fb8', 'freckles', 'flannel', 'a83a2e', 'f0e2c0', 'jeans', '4a628c', 'boots', '6a4a2a', '2a1d14'),
  L('slim', 'f5d6bc', 'e6d06a', 'pigtails', '3a6aa8', 'smile', 'striped', '2b4f8f', 'f4f4f2', 'skirt', '22304f', 'plain', 'f2f2f2', 'c9c9c9'),
  L('classic', 'a8714a', '2e2238', 'messy', '6a4a8a', 'bandage', 'puffer', '2f9a92', 'f2c53d', 'track', '2e2238', 'boots', '3a3a48', '1c1c24'),
  // Stage 8: bought with coins, or earned.
  L('classic', 'e8b48c', '3a2414', 'short', '3a6aa8', 'smile', 'puffer', 'f2f4f8', 'd9542b', 'track', 'e4e8f0', 'boots', 'c9ced6', '7c8698'),
  L('classic', 'f0c8a4', 'c4642c', 'braids', '3a6a8a', 'beard', 'armor', '6a4a2e', 'aeb4bd', 'pants', '4a3626', 'boots', '3a2a1e', '1c140e'),
  L('classic', 'd9a073', '15110e', 'bun', '2a1a10', 'stern', 'robe', '1f2a4a', 'd8283c', 'leggings', '15192a', 'sandals', 'c9a37a', '7a5232'),
  L('slim', 'f2f2f2', '15110e', 'sidepart', 'd8283c', 'sleepy', 'suit', '15151c', 'c8262a', 'pants', '15151c', 'plain', '0e0e12', '2a2a30'),
  L('classic', '9fb0c0', '3a3e48', 'bald', '4fe6cf', 'plain', 'armor', '7c8698', '4fe6cf', 'pants', '5c6472', 'boots', '3a3e48', '22252c'),
  L('slim', '8a5a3c', '15110e', 'curly', '2a1a10', 'grin', 'jersey', '2f9a4a', 'f2c53d', 'shorts', 'f2f2f2', 'runners', '2f9a4a', 'f2f2f2'),
  L('classic', 'c98d62', '2a1c12', 'buzz', '3a2616', 'mustache', 'jacket', 'c23b3b', 'f2c53d', 'cargo', '2e3038', 'boots', '1c1c20', 'f2c53d'),
  L('slim', 'f5d6bc', '5a3a8a', 'pigtails', '7a4ac0', 'blush', 'striped', 'ff8ac2', 'ffffff', 'skirt', '7a4ac0', 'hightops', 'ffffff', 'ff8ac2'),
  L('classic', 'a8c88a', '2e4a24', 'messy', 'd8283c', 'scar', 'flannel', '4a5a6a', '2a323c', 'patched', '3a3a5a', 'plain', '3a2c22', '1c140e'),
  L('slim', 'eac0a0', 'f0f4fa', 'long', '5ad0ff', 'plain', 'robe', '9ad4ff', 'ffffff', 'skirt', 'd8f1ff', 'boots', 'ffffff', '9ad4ff'),
  L('classic', '7a4c30', '0e0b09', 'mohawk', '2a1a10', 'paint', 'vest', 'b8402e', 'f2c53d', 'leggings', '6a4a2a', 'wraps', 'c8a878', '6a4a2a'),
  L('slim', 'd7a27a', '2ad0c0', 'undercut', '2ad0c0', 'grin', 'hoodie', '1c1c26', 'ff4ab0', 'track', '1c1c26', 'hightops', 'ff4ab0', '2ad0c0'),
  L('classic', 'e2b48c', 'd8d0c4', 'bald', '5a7fa8', 'beard', 'suit', '2a3a5a', 'd9b44a', 'pants', '1d2438', 'plain', '15151c', '2a2a30'),
  L('slim', 'c68a5e', '1e1612', 'ponytail', '3a2416', 'smile', 'tank', '1f6f8a', 'f2f2f2', 'leggings', '16222c', 'runners', 'f2c53d', 'ffffff'),
  L('classic', 'f0c29a', 'e24a2a', 'afro', '4a7a3a', 'paint', 'overalls', 'd8283c', 'f2c53d', 'track', '4c8dff', 'hightops', 'f2c53d', 'd8283c'),
  L('slim', 'b98058', '15110e', 'wavy', '6a4a8a', 'stern', 'jacket', '1c1c22', '8a2ad0', 'leggings', '1c1c22', 'boots', '2a2030', '8a2ad0'),
  L('classic', 'dcae86', '6b4a2b', 'short', '3a5a2a', 'bandage', 'poncho', 'c8a878', '7a5232', 'cargo', '6a5a40', 'boots', '4a3020', '2a1d14'),
  L('classic', '6b4028', 'f2c53d', 'braids', '24160e', 'plain', 'armor', 'd9a62b', 'ffec92', 'pants', '7a1f2a', 'boots', 'd9a62b', '7a5210'),
  L('slim', 'e6d8ff', 'b08cff', 'long', 'ffffff', 'plain', 'robe', '2a1f5a', 'ffd36a', 'skirt', '1c1440', 'plain', 'b08cff', 'ffd36a'),
  L('classic', 'c98d62', '15110e', 'undercut', '2a1a10', 'stern', 'armor', '1f2330', 'ffc83a', 'pants', '15182a', 'boots', 'ffc83a', '7a5210'),
];

/** What a premade character wears besides its clothes. Only free hats and accessories, so a look never needs two unlocks. */
export const PREMADE_WEAR: Record<string, Partial<Pick<Appearance, 'cape' | 'hat' | 'acc' | keyof WearColors>>> = {
  s25: { hat: 'miner' },
  s26: { hat: 'headband' },
  s27: { hat: 'chef' },
  s29: { hat: 'strawhat' },
  s30: { acc: 'glasses' },
  s31: { acc: 'scarf', accC: 'e8dcc0' },
  s32: { acc: 'satchel' },
  s34: { hat: 'beanie', hatC: '2b2b33' },
  s36: { hat: 'fedora' },
  s37: { acc: 'headphones', accC: 'ff5a5a' },
  s38: { hat: 'strawhat', hatC: '3d5a8a' },
  s39: { acc: 'bowtie', accC: 'c23b3b' },
  s40: { hat: 'beanie', hatC: 'f2c53d', acc: 'shades' },
  s41: { acc: 'headphones', accC: 'd9542b' },
  s43: { hat: 'headband', hatC: 'd8283c' },
  s44: { cape: 'cloth', capeC: '1c1c22', capeC2: 'c8262a' },
  s47: { hat: 'miner', hatC: 'c23b3b' },
  s50: { cape: 'frost', capeC: 'd8f1ff', capeC2: '7cc8ff' },
  s52: { acc: 'headphones', accC: 'ff4ab0' },
  s53: { hat: 'tophat', hatC: '1d2438', acc: 'bowtie', accC: 'd9b44a' },
  s54: { acc: 'shades' },
  s57: { hat: 'fedora', hatC: '7a5232', acc: 'satchel' },
  s58: { cape: 'cloth', capeC: '7a1f2a', capeC2: 'd9a62b' },
  s60: { cape: 'cloth', capeC: '15182a', capeC2: 'ffc83a' },
};

export const PREMADE_IDS = PREMADE.map((_, i) => `s${i + 1}`);

export function premadeLook(id: string): Look | null {
  const m = /^s(\d{1,2})$/.exec(id);
  if (!m) return null;
  return PREMADE[Number(m[1]) - 1] ?? null;
}

/** The premade character this look is, or '' when it is your own mix. */
export function premadeOf(look: Look): string {
  const i = PREMADE.findIndex((p) => (Object.keys(p) as (keyof Look)[]).every((k) => p[k] === look[k]));
  return i < 0 ? '' : `s${i + 1}`;
}

const WEAR_PARTS = [['cape', ['capeC', 'capeC2']], ['hat', ['hatC']], ['acc', ['accC']]] as const;

/** Put a premade character on. Your cape, hat and accessory stay, except the ones the last premade came with. */
export function wearPremade(a: Appearance, id: string): Appearance {
  const next = premadeLook(id);
  if (!next) return a;
  const had = PREMADE_WEAR[premadeOf(a.look)], now = PREMADE_WEAR[id];
  const out: Record<string, unknown> = { ...a, upload: '', look: { ...next } };
  for (const [part, colors] of WEAR_PARTS) {
    const cameWithLast = had?.[part] !== undefined && a[part] === had[part] && colors.every((c) => a[c] === (had[c] ?? ''));
    if (now?.[part] === undefined && !cameWithLast) continue;
    out[part] = now?.[part] ?? 'none';
    for (const c of colors) out[c] = now?.[c] ?? '';
  }
  return out as unknown as Appearance;
}

export function defaultAppearance(premade = 's1'): Appearance {
  return { look: { ...(premadeLook(premade) ?? PREMADE[0]!) }, upload: '', cape: 'none', hat: 'none', acc: 'none', ...NO_WEAR_COLORS, ...PREMADE_WEAR[premade] };
}

const HEX = /^[0-9a-f]{6}$/;
const UPLOAD = /^[0-9a-f]{16}$/;
const has = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);

/**
 * The code: "a1" then the fields joined by '.', for example
 * a1.s.e0ac7e.3a2414.fringe.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none.
 * The 19th field is the uploaded skin's id or empty. Four more follow only when something worn has its own colors:
 * cape, cape pattern, hat, accessory. A bare premade id (s1..s60) is a code too.
 */
export function encodeAppearance(a: Appearance): string {
  const l = a.look;
  const f = ['a1', l.arms === 'classic' ? 'c' : 's', l.skin, l.hair, l.hairStyle, l.eyes, l.face, l.top, l.topColor, l.detail, l.bottom, l.bottomColor,
    l.shoes, l.shoeColor, l.sole, a.cape, a.hat, a.acc, a.upload];
  const own = [a.capeC, a.capeC2, a.hatC, a.accC];
  return (own.some((c) => c) ? [...f, ...own] : f).join('.');
}

/** Longest look code either side reads (every field at its longest is shorter; a test checks). */
export const LOOK_CODE_MAX = 200;

/** Read a code; null when it is not a valid one. Never throws. */
export function parseAppearance(code: unknown): Appearance | null {
  if (typeof code !== 'string' || code.length > LOOK_CODE_MAX) return null;
  const pre = premadeLook(code);
  if (pre) return defaultAppearance(code);
  const f = code.split('.');
  if ((f.length !== 19 && f.length !== 23) || f[0] !== 'a1') return null;
  const [, arms, skin, hair, hairStyle, eyes, face, top, topColor, detail, bottom, bottomColor, shoes, shoeColor, sole, cape, hat, acc, upload] = f as string[] as [
    string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string];
  if (arms !== 's' && arms !== 'c') return null;
  for (const c of [skin, hair, eyes, topColor, detail, bottomColor, shoeColor, sole]) if (!HEX.test(c)) return null;
  if (!has(HAIR_STYLES, hairStyle) || !has(FACE_STYLES, face) || !has(TOP_STYLES, top) || !has(BOTTOM_STYLES, bottom) || !has(SHOE_STYLES, shoes)) return null;
  if (!has(CAPES, cape) || !has(HATS, hat) || !has(ACCS, acc)) return null;
  if (upload !== '' && !UPLOAD.test(upload)) return null;
  const [capeC = '', capeC2 = '', hatC = '', accC = ''] = f.slice(19);
  for (const c of [capeC, capeC2, hatC, accC]) if (c !== '' && !HEX.test(c)) return null;
  return {
    look: { arms: arms === 'c' ? 'classic' : 'slim', skin, hair, hairStyle, eyes, face, top, topColor, detail, bottom, bottomColor, shoes, shoeColor, sole },
    upload, cape, hat, acc, capeC, capeC2, hatC, accC,
  };
}

/** Always an appearance: a bad or missing code falls back to a premade look. */
export function appearanceOf(code: unknown, fallback = 's1'): Appearance {
  return parseAppearance(code) ?? defaultAppearance(fallback);
}

/** A random look from the parts and colors that read well together ("Randomize look", section 27). */
export function randomLook(rand: () => number): Look {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const skins = ['f5d6bc', 'f0c29a', 'e8b48c', 'e0ac7e', 'd9a073', 'c98d62', 'b98058', 'a8714a', '8a5a3c', '6b4028'];
  const hairs = ['15110e', '2a1c12', '3a2414', '5a3a22', '8f5a2e', 'b0562a', 'c4642c', 'e3b347', 'd8d0c4', 'f0ead8', '2e2238'];
  const eyes = ['3a2616', '4a2e1a', '2f7d4f', '3d6b3a', '4a6fa8', '3a5a8a', '6a5a8a', '5a7fa8'];
  const cloth = ['2f5fbf', 'd9822b', '3f8f5a', '8a3fb8', 'c23b3b', '2b9aa0', '2e2f38', 'f2c53d', '5b3b25', 'dbe6f0', 'c45a6a', '22304f', 'f0f0ec', '3b4a7a', '2a8a8a'];
  const dark = ['2a2f3d', '2d3b52', '3b3330', '22222a', '414a58', '35486a', '4f5a3a', '6a5a40', '1d2438', '3a4a6a'];
  const light = ['f3f3f3', 'e9e5da', 'f5c542', 'd9b44a', 'e24a4a', '5b88c4', 'efe6d0', 'c8262a'];
  const top = pick(TOP_STYLES);
  return {
    arms: rand() < 0.5 ? 'slim' : 'classic', skin: pick(skins), hair: pick(hairs), hairStyle: pick(HAIR_STYLES.filter((h) => h !== 'bald')), eyes: pick(eyes),
    face: pick(FACE_STYLES), top, topColor: top === 'armor' ? pick(['aeb4bd', '8a8f9a', 'c9a24a']) : pick(cloth), detail: top === 'armor' ? pick(['c9ced6', 'e8c860']) : pick(light),
    bottom: pick(BOTTOM_STYLES), bottomColor: pick(dark), shoes: pick(SHOE_STYLES), shoeColor: pick(['2b2b31', 'e9e9e9', '4a3322', '1c1c22', 'd94a3a', '5a6270']),
    sole: pick(['d9d4ca', 'e0e0e0', '2a2220', '2a2a2e', 'bdbdbd', 'f2f2f2']),
  };
}
