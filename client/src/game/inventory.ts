/**
 * Items as Minecraft shows them (owner 2026-12-23: "make this game kits and the items like in minecraft"): a slot with its
 * count, the tooltip with what the item really does in this game, and a kit laid out as an inventory, armor and off-hand
 * too. Every number comes from the config, so a tooltip can never be wrong about the fight.
 */
import { h } from '../core/dom.ts';
import { APPLE, BOW, CART, CRYSTAL, DRINK, FIREBALL, GOD_APPLE, ITEMS, MACE, POTION, SHIELD, TOTEM, weaponStats, type ItemId, type Kit } from '../../../shared/src/config/game.ts';
import { TNT } from '../../../shared/src/config/bedwars.ts';
import { ARMOR_STATS, PIECES, PIECE_NAMES, armorName, armorOf, wornAt, type Material } from '../../../shared/src/config/armor.ts';

type Rarity = 'common' | 'uncommon' | 'rare' | 'epic';
/** `kind`: grey text about the item, green its numbers, blue an effect it gives, gold an enchantment. */
export type Fact = [string, 'say' | 'num' | 'gives' | 'magic'];
export interface Facts { name: string; rarity: Rarity; lines: Fact[] }

const RARITY: Partial<Record<ItemId, Rarity>> = {
  golden_apple: 'rare', god_apple: 'epic', totem: 'uncommon', trident: 'epic', riptide: 'epic', mace: 'epic', crystal: 'rare', stick: 'uncommon', netherite_sword: 'rare', netherite_axe: 'rare',
};
const hearts = (hp: number) => `${+(hp / 2).toFixed(1)} ${hp === 2 ? 'heart' : 'hearts'}`;
const secs = (t: number) => `${Math.floor(t / 1200)}:${String(Math.floor(t / 20) % 60).padStart(2, '0')}`;

/** What an item does, line by line. */
export function itemFacts(id: ItemId): Facts {
  const it = ITEMS[id], w = it.weapon ? weaponStats(id) : null, lines: Fact[] = [];
  const add = (kind: Fact[1], ...t: string[]) => t.forEach((x) => lines.push([x, kind]));
  switch (id) {
    case 'trident': add('magic', 'Loyalty: it flies back to you'); add('say', 'Hold, then let go to throw it'); break;
    case 'riptide': add('magic', 'Riptide: throws you where you look'); break;
    case 'stick': add('magic', 'Knockback II'); break;
    case 'mace': add('say', `Harder the further you fall, up to ${MACE.maxHit}`); break;
    case 'diamond_spear': add('say', 'Reaches further, weak up close'); break;
    case 'shield': add('say', 'Hold to block hits from the front', `An axe knocks it down for ${SHIELD.axeDisableTicks / 20} s`); break;
    case 'bow': add('num', `${BOW.minDamage} to ${BOW.maxDamage} arrow damage`); add('say', 'Hold for 1 second for a full draw'); break;
    case 'golden_apple': add('gives', `Regeneration II (${secs(APPLE.regenTicks)})`, `Absorption (${hearts(APPLE.absorption)})`); break;
    case 'god_apple': add('gives', `Regeneration II (${secs(GOD_APPLE.regenTicks)})`, `Absorption (${hearts(GOD_APPLE.absorption)})`); break;
    case 'healing_potion': add('gives', `Instant Health (${hearts(POTION.heal)})`); add('say', `${POTION.cooldownTicks / 20} s between two`); break;
    case 'speed_potion': add('gives', `Speed (${secs(DRINK.speedTicks)})`); add('num', `+${Math.round(DRINK.speedMul * 100 - 100)}% speed`); break;
    case 'strength_potion': add('gives', `Strength (${secs(DRINK.strengthTicks)})`); add('num', `+${DRINK.strengthAdd} attack damage`); break;
    case 'planks': case 'wool': add('say', 'To build with'); break;
    case 'tough': add('say', 'To build with, slow to break'); break;
    case 'water_bucket': add('say', 'Sets water, and takes it back'); break;
    case 'bucket': add('say', 'Takes water back'); break;
    case 'wind_charge': add('say', 'Throws everybody close away, you too'); break;
    case 'crystal': add('num', `Up to ${CRYSTAL.maxDamage} blast damage`); add('say', 'Set it, then hit it'); break;
    case 'pearl': add('say', 'Takes you where it lands'); break;
    case 'tnt': add('say', `Goes off after ${TNT.fuse / 20} s`); break;
    case 'totem': add('say', 'Held in either hand it saves you once'); add('gives', `Back up with ${hearts(TOTEM.health)}`); break;
    case 'fireball': add('num', `Up to ${FIREBALL.maxDamage} blast damage`); add('say', 'Throws them away, or you into the air'); break;
    case 'cart': add('num', `Up to ${CART.maxDamage} blast damage`); add('say', 'An arrow sets it off'); break;
    case 'snowball': add('say', 'A small push, no damage'); break;
    case 'cobweb': add('say', 'Whoever walks in gets stuck'); break;
    default: if (w?.kind === 'axe') add('say', `Knocks a shield down for ${SHIELD.axeDisableTicks / 20} s`);
  }
  if (w) add('num', `${w.damage} attack damage`, `${+(20 / w.cooldownTicks).toFixed(1)} attack speed`, ...(w.reach !== 3 ? [`${w.reach} blocks reach`] : []));
  return { name: it.name, rarity: RARITY[id] ?? 'common', lines };
}
export function pieceFacts(m: Material, i: number): Facts {
  const a = ARMOR_STATS[m];
  return {
    name: `${a.name} ${PIECE_NAMES[PIECES[i]!]}`, rarity: m === 'netherite' ? 'rare' : 'common',
    lines: [[`+${a.points[i]} armor`, 'num'], ...(a.tough ? [[`+${a.tough} armor toughness`, 'num'] as Fact] : []), ...(a.kb ? [[`+${a.kb} knockback resistance`, 'num'] as Fact] : [])],
  };
}

let tip: HTMLElement | null = null, over: Element | null = null;
const hide = () => { tip?.remove(); tip = null; over = null; };
/** Minecraft's tooltip on anything: follows the pointer, and shows beside it for the keyboard. */
export function factTip<T extends HTMLElement>(el: T, facts: () => Facts | null): T {
  const show = (x: number, y: number) => {
    if (over !== el) {
      hide();
      const f = facts();
      if (!f) return;
      over = el;
      tip = h('div', { class: `mctip r-${f.rarity}`, role: 'tooltip' }, h('b', null, f.name), ...f.lines.map(([t, k]) => h('span', { class: `f-${k}` }, t)));
      document.body.append(tip);
    }
    if (!tip) return;
    const { offsetWidth: w, offsetHeight: hh } = tip;
    tip.style.transform = `translate(${Math.round(Math.min(innerWidth - w - 6, x + 14 + w > innerWidth ? x - w - 12 : x + 14))}px, ${Math.round(Math.max(6, Math.min(innerHeight - hh - 6, y - 18)))}px)`;
  };
  el.addEventListener('pointermove', (e) => show(e.clientX, e.clientY));
  el.addEventListener('pointerleave', hide);
  el.addEventListener('pointerdown', hide);
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { const r = el.getBoundingClientRect(); show(r.right, r.top + 12); } });
  el.addEventListener('blur', hide);
  return el;
}
// Whatever it was about can be drawn again or leave at any time.
new MutationObserver(() => { if (over && !over.isConnected) hide(); }).observe(document.documentElement, { childList: true, subtree: true });

export const itemPic = (id: ItemId): HTMLElement => h('img', { class: 'px', src: `/assets/items/${ITEMS[id].sprite}.png`, alt: '', draggable: 'false' });
export const piecePic = (m: Material, i: number): HTMLElement => h('img', { class: `px${m === 'none' ? ' ghost' : ''}`, src: `/assets/items/${PIECES[i]}-${m === 'none' ? 'iron' : m}.png`, alt: '', draggable: 'false' });

/** One slot with what is in it. `note`: the number in its corner (arrows for a bow). */
export function invSlot(id: ItemId | null, n = 1, note?: string, cls = ''): HTMLElement {
  const el = h('span', { class: `hs${id ? '' : ' none'}${cls ? ` ${cls}` : ''}`, role: 'img', 'aria-label': id ? `${ITEMS[id].name}${n > 1 ? `, ${n}` : ''}` : 'Empty' }, id ? itemPic(id) : null, note ? h('i', null, note) : n > 1 ? h('i', null, String(n)) : null);
  return id ? factTip(el, () => itemFacts(id)) : el;
}
export function pieceSlot(m: Material, i: number, cls = ''): HTMLElement {
  const el = h('span', { class: `hs arm${m === 'none' ? ' none' : ''}${cls ? ` ${cls}` : ''}`, role: 'img', 'aria-label': m === 'none' ? `No ${PIECES[i]}` : pieceFacts(m, i).name }, piecePic(m, i));
  return m === 'none' ? el : factTip(el, () => pieceFacts(m, i));
}
/** The whole kit in a line: what is worn, the hotbar, the off-hand. `all`: every one of the nine slots, empty ones too. */
export function kitLine(k: Kit, all = false): HTMLElement {
  const bar = all ? Array.from({ length: 9 }, (_, i) => k.hotbar[i] ?? null) : k.hotbar.filter((s) => !!s), bow = (id: ItemId | undefined) => (id === 'bow' && k.arrows ? String(k.arrows) : undefined);
  const worn = [0, 1, 2, 3].map((i) => wornAt(k.armor, i)).map((m, i) => (m === 'none' ? null : pieceSlot(m, i))).filter((x) => !!x);
  return h('div', { class: 'khot' }, ...bar.map((s) => invSlot(s?.[0] ?? null, s?.[1] ?? 1, bow(s?.[0]))),
    k.offhand ? invSlot(k.offhand[0], k.offhand[1], bow(k.offhand[0]), 'off') : null,
    worn.length ? h('span', { class: 'kworn', role: 'group', 'aria-label': `${armorName(k.armor)}, ${armorOf(k.armor).points} of 20 armor` }, ...worn) : null);
}
