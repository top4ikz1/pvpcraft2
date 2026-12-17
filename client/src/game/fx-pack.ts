/**
 * Effect packs (section 24: "Effect packs (clean, sharp, minimal, heavy impact) chosen per player, with sliders for
 * intensity, shake, flashes, particles, slow motion and UI motion. Reduced-motion and no-flash options."). A pack sets
 * the character of the effects; the sliders scale it; Reduce motion and No flashes always win. Effects are drawing
 * only: nothing here touches the game simulation.
 */
import { settings } from '../core/settings.ts';

export type FxPack = 'clean' | 'sharp' | 'minimal' | 'heavy';

export interface PackDef {
  name: string;
  help: string;
  /** Particle count, speed and life. */
  particles: number;
  speed: number;
  life: number;
  shake: number;
  /** Impact rings on strong hits and white in kill effects. */
  flash: number;
  /** Hit-stop length. */
  hitStop: number;
}

export const PACKS: Record<FxPack, PackDef> = {
  clean: { name: 'Clean', help: 'Clear particles, a light shake and soft impact rings.', particles: 1, speed: 1, life: 1, shake: 1, flash: 0.6, hitStop: 1 },
  sharp: { name: 'Sharp', help: 'Quick, crisp bursts that are gone in a blink.', particles: 1.1, speed: 1.35, life: 0.65, shake: 0.8, flash: 1, hitStop: 0.8 },
  minimal: { name: 'Minimal', help: 'Only what you need to read the fight: fewer particles, no shake, no rings.', particles: 0.4, speed: 0.9, life: 0.8, shake: 0, flash: 0, hitStop: 0 },
  heavy: { name: 'Heavy impact', help: 'Bigger bursts, more shake and a longer hit-stop on big hits.', particles: 1.5, speed: 1.15, life: 1.15, shake: 1.6, flash: 1, hitStop: 1.5 },
};

export const isPack = (v: unknown): v is FxPack => typeof v === 'string' && v in PACKS;

export interface FxProfile {
  particles: number;
  speed: number;
  life: number;
  shake: number;
  flash: number;
  hitStop: number;
  /** 0: no final-kill replay; 1: the slowest replay. */
  slowMo: number;
}

/** The effect strengths for now, from the pack, the sliders and the accessibility switches. */
export function fxProfile(): FxProfile {
  const s = settings.s;
  const p = PACKS[s.fxPack] ?? PACKS.clean;
  const k = s.fxIntensity;
  return {
    particles: s.particles * p.particles * k,
    speed: p.speed,
    life: p.life,
    shake: s.reducedMotion ? 0 : s.shake * p.shake * k,
    flash: s.noFlash ? 0 : s.flashes * p.flash * Math.min(1, k),
    hitStop: s.hitStop && !s.reducedMotion ? p.hitStop : 0,
    slowMo: s.reducedMotion ? 0 : s.slowMo,
  };
}
