import { ITEMS, KITS, type KitId } from '../../../shared/src/config/game.ts';
import { asKit, type OwnKit } from '../../../shared/src/social/rules.ts';

/** The picture for each kit (its signature item, from /assets/items): kit tiles, history, results, lessons. */
export const KIT_ART: Record<KitId, string> = {
  sword: 'sword', axe_shield: 'axe', mace_spear: 'mace', uhc: 'golden-apple', pot: 'healing-potion', smp: 'pearl', crystal: 'crystal', nethop: 'sword-netherite',
  speed: 'boot', sumo: 'wrestler', bow: 'bow', trident: 'trident', fireball: 'fireball', cart: 'cart', bed: 'wool-red', custom: 'chestplate-diamond',
};

/** Each kit's colour: its slot glows in it when picked. */
export const KIT_COLOR: Record<KitId, string> = {
  sword: '#36c9f0', axe_shield: '#ff9a3c', mace_spear: '#a77bff', uhc: '#ffd23f', pot: '#ff6fb0', smp: '#2fd3a5', crystal: '#ff4fd8', nethop: '#8d3cff',
  speed: '#4aa8ff', sumo: '#ff8d7a', bow: '#d9a35a', trident: '#3fe0b4', fireball: '#ff7a1f', cart: '#ff5148', bed: '#ff6b5e', custom: '#c08bff',
};

/** Each kit in a few words. Its exact rule is KITS[id].rule. */
export const KIT_LINE: Record<KitId, string> = {
  sword: 'Sword against sword. No healing.', axe_shield: 'Block, break shields, land big crits.', mace_spear: 'Fly up on wind, smash down, again.', uhc: 'Bow, blocks and golden apples.',
  pot: 'Run fast, throw potions to heal.', smp: 'A bit of everything, and pearls.', crystal: 'Set crystals off in their face.', nethop: 'Netherite, and a totem for one more life.',
  speed: 'A sword and very fast legs.', sumo: 'Nothing hurts. Push them off.', bow: 'Endless arrows. Keep away from them.', trident: 'It flies back. Or it throws you.', fireball: 'Blow them, or yourself, into the air.', cart: 'Set a cart, shoot it, boom.', bed: 'A wooden sword and what you buy.', custom: 'A kit somebody built.',
};

/** The kit somebody built that this match (or lobby) is played with: from here on 'custom' is shown as that one. */
export function showOwnKit(own: OwnKit | undefined): void {
  if (!own) return;
  KITS.custom = asKit(own);
  KIT_ART.custom = ITEMS[own.icon].sprite;
}
