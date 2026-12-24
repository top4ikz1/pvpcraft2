/**
 * Armor as in Minecraft (owner 2026-12-23: "add like armor ... like in minecraft"): four pieces, each of its own material,
 * with Minecraft's armor points, toughness and knockback resistance, and Minecraft's formula for what they take off a hit.
 * What somebody wears is written as four letters, helmet first: "dddd" is all diamond, "-iii" iron without a helmet.
 */
export const MATERIALS = ['none', 'leather', 'chain', 'gold', 'iron', 'diamond', 'netherite'] as const;
export type Material = (typeof MATERIALS)[number];
export const PIECES = ['helmet', 'chestplate', 'leggings', 'boots'] as const;
export type Piece = (typeof PIECES)[number];
export const PIECE_NAMES: Record<Piece, string> = { helmet: 'Helmet', chestplate: 'Chestplate', leggings: 'Leggings', boots: 'Boots' };
const LETTERS = '-lcgidn';
export type ArmorCode = string;

/** Minecraft's numbers: points for each piece, toughness and knockback resistance for every piece worn. */
export const ARMOR_STATS: Record<Material, { name: string; points: readonly [number, number, number, number]; tough: number; kb: number }> = {
  none: { name: 'No', points: [0, 0, 0, 0], tough: 0, kb: 0 },
  leather: { name: 'Leather', points: [1, 3, 2, 1], tough: 0, kb: 0 },
  chain: { name: 'Chainmail', points: [2, 5, 4, 1], tough: 0, kb: 0 },
  gold: { name: 'Golden', points: [2, 5, 3, 1], tough: 0, kb: 0 },
  iron: { name: 'Iron', points: [2, 6, 5, 2], tough: 0, kb: 0 },
  diamond: { name: 'Diamond', points: [3, 8, 6, 3], tough: 2, kb: 0 },
  netherite: { name: 'Netherite', points: [3, 8, 6, 3], tough: 3, kb: 0.1 },
};
export const NO_ARMOR: ArmorCode = '----';

/** What is worn in place 0 (helmet) to 3 (boots). */
export const wornAt = (code: ArmorCode, i: number): Material => MATERIALS[Math.max(0, LETTERS.indexOf(code[i] ?? '-'))]!;
/** The same armor with another material in this place. */
export const withPiece = (code: ArmorCode, i: number, m: Material): ArmorCode => [0, 1, 2, 3].map((k) => (k === i ? LETTERS[MATERIALS.indexOf(m)] : code[k] ?? '-')).join('');
export const fullSet = (m: Material): ArmorCode => LETTERS[MATERIALS.indexOf(m)]!.repeat(4);
/** Four letters that mean something, whatever came in. */
export const cleanArmor = (v: unknown): ArmorCode => (typeof v === 'string' && v.length === 4 && [...v].every((c) => LETTERS.includes(c)) ? v : NO_ARMOR);

const sums = new Map<ArmorCode, { points: number; tough: number; kb: number }>();
export function armorOf(code: ArmorCode): { points: number; tough: number; kb: number } {
  let s = sums.get(code);
  if (!s) {
    s = { points: 0, tough: 0, kb: 0 };
    for (let i = 0; i < 4; i++) {
      const a = ARMOR_STATS[wornAt(code, i)], on = a.points[i]! > 0;
      s.points += a.points[i]!;
      if (on) { s.tough += a.tough; s.kb = Math.round((s.kb + a.kb) * 100) / 100; }
    }
    sums.set(code, s);
  }
  return s;
}
/** What is left of a hit of this much (Minecraft: getDamageAfterAbsorb). */
export function throughArmor(dmg: number, code: ArmorCode): number {
  const { points, tough } = armorOf(code);
  return dmg * (1 - Math.min(20, Math.max(points * 0.2, points - dmg / (2 + tough / 4))) / 25);
}
/** "Diamond armor", "Iron armor, no helmet", "Diamond and iron armor". */
export function armorName(code: ArmorCode): string {
  const worn = [0, 1, 2, 3].map((i) => wornAt(code, i)), on = worn.filter((m) => m !== 'none'), kinds = [...new Set(on)];
  if (!on.length) return 'No armor';
  if (kinds.length === 1) return `${ARMOR_STATS[kinds[0]!].name} armor${on.length === 4 ? '' : on.length === 1 ? `: ${PIECES[worn.findIndex((m) => m !== 'none')]} only` : `, no ${PIECES.filter((_, i) => worn[i] === 'none').join(' or ')}`}`;
  return `${kinds.map((k, i) => (i ? ARMOR_STATS[k].name.toLowerCase() : ARMOR_STATS[k].name)).join(' and ')} armor`;
}
/** For the network: under 2401. */
export const packArmor = (code: ArmorCode): number => [0, 1, 2, 3].reduce((n, i) => n * 7 + Math.max(0, LETTERS.indexOf(code[i] ?? '-')), 0);
export const unpackArmor = (n: number): ArmorCode => [343, 49, 7, 1].map((d) => LETTERS[Math.floor(n / d) % 7]!).join('');
