import type { KitId } from '../../../shared/src/config/game.ts';

/** The picture for each kit (its signature item, from /assets/items): kit tiles, history, results, lessons. */
export const KIT_ART: Record<KitId, string> = {
  sword: 'sword', axe_shield: 'axe', mace_spear: 'mace', uhc: 'bow', pot: 'healing-potion', smp: 'golden-apple', crystal: 'crystal', nethop: 'sword-netherite', bed: 'wool-red',
};

/** Each kit's colour: its slot glows in it when picked. */
export const KIT_COLOR: Record<KitId, string> = {
  sword: '#36c9f0', axe_shield: '#ff9a3c', mace_spear: '#a77bff', uhc: '#d9a35a', pot: '#ff6fb0', smp: '#ffd23f', crystal: '#ff4fd8', nethop: '#8d3cff', bed: '#ff6b5e',
};

/** Each kit in a few words. Its exact rule is KITS[id].rule. */
export const KIT_LINE: Record<KitId, string> = {
  sword: 'Sword against sword. No healing.', axe_shield: 'Block, break shields, land big crits.', mace_spear: 'Fly up on wind and smash down.', uhc: 'Bow, blocks and golden apples.',
  pot: 'Heal with potions in the fight.', smp: 'Golden apples and long fights.', crystal: 'Place crystals and blow them up.', nethop: 'Netherite, apples and potions.', bed: 'A wooden sword and what you buy.',
};
