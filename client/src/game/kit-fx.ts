/**
 * What the kits of 2026-12-23 sound and look like in a match: tridents, fireballs, TNT carts, the totem. The duel screen
 * and the watching screen both draw them from here.
 */
import type { SoundName } from '../core/sound.ts';
import type { DuelEvent } from '../../../shared/src/sim/duel.ts';
import type { Effects } from './effects.ts';

export type At = (name: SoundName, x: number, y: number, z: number, vol?: number) => void;

/** What a thrown thing sounds like when it lands in somebody; a blast has its own. */
export const LANDS: Record<string, SoundName> = { Bow: 'arrow-land', Trident: 'trident-hit' };

/** True when it was one of these things. */
export function kitFx(e: DuelEvent, at: At, fx: Effects): boolean {
  if (e.t === 'burst') {
    if (e.kind !== 'fireball') return false;
    at('explosion', e.x, e.y, e.z, 0.6);
    fx.fireBurst(e.x, e.y, e.z);
    return true;
  }
  if (e.t !== 'use') return false;
  switch (e.what) {
    case 'trident': at('trident-throw', e.x, e.y, e.z); return true;
    case 'caught': at('trident-back', e.x, e.y, e.z); return true;
    case 'dash':
      at('riptide', e.x, e.y, e.z);
      fx.dash(e.x, e.y, e.z);
      return true;
    case 'fireball': at('fireball', e.x, e.y, e.z); return true;
    case 'cart': at('cart', e.x, e.y, e.z); return true;
    case 'uncart':
      at('break-metal', e.x, e.y, e.z);
      fx.bits(e.x, e.y, e.z, [0.66, 0.69, 0.74], 14);
      return true;
    case 'drink': at('drink', e.x, e.y, e.z); return true;
    case 'snowball': at('throw', e.x, e.y, e.z); return true;
    case 'splat':
      at('snowball', e.x, e.y, e.z);
      fx.bits(e.x, e.y, e.z, [0.95, 0.98, 1], 10);
      return true;
    case 'totem':
      at('totem', e.x, e.y, e.z);
      fx.totem(e.x, e.y, e.z);
      return true;
    default:
      return false;
  }
}
