/**
 * Contextual tips as you play (spec section 12): a short card the first time something happens in a duel, each tip
 * shown once, never two at a time. Settings, Controls, "Tips while you play" turns them off. The tutorial and the
 * lessons have their own instructions, so they show none.
 */
import { h, clear } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { ITEMS, KITS, type ItemId, type KitId } from '../../../shared/src/config/game.ts';

export type TipId = 'charge' | 'oppShield' | 'myShield' | 'wind' | 'bow' | 'potion' | 'apple' | 'crystal' | 'ice' | 'lava' | 'shop' | 'bridge' | 'gems' | 'cover' | 'flag' | 'pad' | 'pearl'
  | 'trident' | 'fireball' | 'cart' | 'sumo' | 'totem' | 'speed' | 'crystals';

const key = (a: keyof typeof settings.s.keys) => keyName(settings.s.keys[a]);

/** The hotbar key of the first slot holding `id` in a kit, or null. */
function slotKey(kit: KitId, id: ItemId): string | null {
  const i = KITS[kit].hotbar.findIndex((s) => s?.[0] === id);
  return i < 0 ? null : key(`slot${i + 1}` as 'slot1');
}

function has(kit: KitId, test: (id: ItemId) => boolean): boolean {
  const k = KITS[kit];
  return k.hotbar.some((s) => !!s && test(s[0])) || (!!k.offhand && test(k.offhand[0]));
}

export function tipText(id: TipId, kit: KitId): string {
  const axe = KITS[kit].hotbar.findIndex((s) => !!s && ITEMS[s[0]].weapon === 'axe');
  switch (id) {
    case 'charge': return 'Wait for your attack charge to fill before you hit. Early hits do much less damage.';
    case 'oppShield': return axe >= 0
      ? `Their shield blocks hits from the front. Hit it with your axe (${key(`slot${axe + 1}` as 'slot1')}) to knock it down for 3 seconds.`
      : 'Their shield blocks hits from the front. Wait for them to lower it, or get round to their side.';
    case 'myShield': return `Hold ${key('use')} to raise your shield. It blocks hits from the front, but an axe knocks it down for 3 seconds.`;
    case 'wind': return has(kit, (i) => i === 'mace')
      ? `${key('use')} throws a wind charge. Throw one at your feet to fly up, then come down on them with the mace for a smash.`
      : 'A wind charge bursts where it lands and throws back everyone close to it, you too.';
    case 'bow': return `Hold ${key('use')} to draw the bow; a full draw (1 second) hits hardest. ${KITS[kit].refill?.some((r) => r.id === 'arrow') ? 'Arrows come back by themselves.' : 'Arrows are limited, so make them count.'}`;
    case 'potion': return `Low on health: press ${key('potion')} to throw a healing potion at your feet. Potions are 3 seconds apart.`;
    case 'apple': return `Low on health: take a golden apple (${slotKey(kit, 'golden_apple') ?? '?'}) and hold ${key('use')} to eat it.`;
    case 'crystal': return 'Your opponent set a crystal. A hit makes it explode and hurt everyone close: keep away from it, or pop it yourself when they stand next to it.';
    case 'trident': return `Hold ${key('use')} for half a second and let go: the trident flies, hits, and comes back to you. The blue one (${slotKey(kit, 'riptide') ?? '?'}) throws you where you look.`;
    case 'fireball': return `Throw fireballs (${slotKey(kit, 'fireball') ?? '?'}) at the ground by their feet. One at your own feet throws you into the air.`;
    case 'cart': return `Set a TNT cart (${slotKey(kit, 'cart') ?? '?'}) next to them and shoot it with your bow (${slotKey(kit, 'bow') ?? '?'}). Hit their carts with your hand to take them away.`;
    case 'sumo': return 'Nothing hurts here: whoever leaves the ring is out. Keep the middle and hit with a full charge while you sprint.';
    case 'totem': return 'The totem in your other hand saves you once: instead of dying you stand there with some health.';
    case 'speed': return 'You run faster and jump higher here. Do not stop to trade hits: run by, turn, hit, and be gone.';
    case 'crystals': return `Set a crystal (${slotKey(kit, 'crystal') ?? '?'}) next to them with ${key('use')} and hit it to make it explode. Stay as far from it as you can reach.`;
    case 'ice': return 'Ice is slippery: you keep sliding after you let go, and knockback sends you further.';
    case 'shop': return `Money comes by itself. At your base ${key('shop')} opens the shop: one click buys, and the number keys buy what you starred.`;
    case 'bridge': return `Hold ${key('bridge')} and walk: your blocks go under your feet by themselves, and you can not fall off. Jump on the spot with it to build up.`;
    case 'gems': return 'Gems float in the middle of the arena. Walk over one to take it: they buy the best things.';
    case 'cover': return 'Put blocks all round your bed. While it stands, everybody in your team comes back after 5 seconds.';
    case 'flag': return 'Walk onto their flag to take it, then bring it to your own stand. It only counts while your own flag is home.';
    case 'pad': return 'Jump pads throw you the way their arrows point, wind spots straight up. Hold sneak to walk over them.';
    case 'pearl': return 'The dotted line shows where the pearl lands, and you with it. The ring marks the spot.';
    case 'lava': return 'Lava burns 4 HP every half second. Jump out at once.';
  }
}

export class Tips {
  readonly el = h('div', { class: 'tipcard', role: 'status', 'aria-live': 'polite' });
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, private kit: KitId, private enabled: boolean) {
    parent.append(this.el);
  }

  /** Show a tip once; false when tips are off, it was shown before, or another tip is up. */
  show(id: TipId): boolean {
    const s = settings.s;
    if (!this.enabled || !s.tips || s.tipsSeen.includes(id) || this.el.classList.contains('on')) return false;
    settings.set('tipsSeen', [...s.tipsSeen, id]);
    clear(this.el);
    this.el.append(h('b', null, 'Tip'), h('span', null, tipText(id, this.kit)), h('span', { class: 'tiny dim' }, 'Turn tips off in Settings, Controls.'));
    this.el.classList.add('on');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.el.classList.remove('on'), 9000);
    return true;
  }

  /** The first tip this kit has for its own items, at the start of the first round. */
  kitIntro(): void {
    if (KITS[this.kit].push) return void this.show('sumo');
    for (const [id, tip] of [['trident', 'trident'], ['fireball', 'fireball'], ['cart', 'cart'], ['crystal', 'crystals'], ['shield', 'myShield'], ['wind_charge', 'wind'], ['totem', 'totem']] as const) if (has(this.kit, (i) => i === id) && this.show(tip)) return;
    if (KITS[this.kit].speed) this.show('speed');
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.el.remove();
  }
}
