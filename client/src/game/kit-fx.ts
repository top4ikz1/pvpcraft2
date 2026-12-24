/**
 * What the kits of 2026-12-23 sound and look like in a match: tridents, fireballs, TNT carts, the totem. The duel screen
 * and the watching screen both draw them from here.
 */
import type { SoundName } from '../core/sound.ts';
import type { DuelEvent } from '../../../shared/src/sim/duel.ts';
import type { Effects } from './effects.ts';

export type At = (name: SoundName, x: number, y: number, z: number, vol?: number) => void;

/** Weapons that stick in whoever they hit; a blast does not. */
export const LANDS = ['Bow', 'Trident'];

/** True when it was one of these things. */
export function kitFx(e: DuelEvent, at: At, fx: Effects): boolean {
  if (e.t === 'burst') {
    if (e.kind !== 'fireball') return false;
    at('explosion', e.x, e.y, e.z, 0.6);
    at('wind-burst', e.x, e.y, e.z, 0.7);
    fx.fireBurst(e.x, e.y, e.z);
    return true;
  }
  if (e.t !== 'use') return false;
  switch (e.what) {
    case 'trident':
      at('throw', e.x, e.y, e.z, 1);
      at('swing2', e.x, e.y, e.z, 0.8);
      return true;
    case 'caught':
      at('hit-tin', e.x, e.y, e.z, 0.45);
      return true;
    case 'dash':
      at('wind-burst', e.x, e.y, e.z, 0.8);
      at('bucket', e.x, e.y, e.z, 0.7);
      fx.dash(e.x, e.y, e.z);
      return true;
    case 'fireball':
      at('throw', e.x, e.y, e.z, 0.9);
      at('bow-shoot', e.x, e.y, e.z, 0.5);
      return true;
    case 'cart':
      at('hit-plate', e.x, e.y, e.z, 0.7);
      at('place', e.x, e.y, e.z, 0.7);
      return true;
    case 'uncart':
      at('break', e.x, e.y, e.z, 0.8);
      at('hit-tin-strong', e.x, e.y, e.z, 0.5);
      fx.bits(e.x, e.y, e.z, [0.66, 0.69, 0.74], 14);
      return true;
    case 'drink':
      at('potion', e.x, e.y, e.z, 0.5);
      return true;
    case 'snowball':
      at('throw', e.x, e.y, e.z, 0.7);
      return true;
    case 'splat':
      at('arrow-land', e.x, e.y, e.z, 0.5);
      fx.bits(e.x, e.y, e.z, [0.95, 0.98, 1], 10);
      return true;
    case 'totem':
      at('round-win', e.x, e.y, e.z, 0.7);
      at('hit-bell-strong', e.x, e.y, e.z, 0.7);
      fx.totem(e.x, e.y, e.z);
      return true;
    default:
      return false;
  }
}
