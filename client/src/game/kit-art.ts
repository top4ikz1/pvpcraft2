import type { KitId } from '../../../shared/src/config/game.ts';

/** The picture for each kit (its signature item, from /assets/items): kit tiles, history, results, lessons. */
export const KIT_ART: Record<KitId, string> = {
  sword: 'sword', axe_shield: 'axe', mace_spear: 'mace', uhc: 'bow', pot: 'healing-potion', smp: 'golden-apple', crystal: 'crystal', nethop: 'sword-netherite',
};
