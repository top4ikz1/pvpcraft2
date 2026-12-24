/**
 * Sound: recordings of real things, cut and layered by tools/make_sounds.py (CREDITS.md names every one), mixed in three
 * categories with their own volume (section 24). They all sit in one file, one after the other (sound-map.ts says where), so
 * the browser fetches and unpacks once, and never holds up a screen. What you hear often has several takes: never the same
 * one twice in a row, each at a slightly different pitch, as nothing real sounds exactly the same twice.
 */
import { settings } from './settings.ts';
import { SOUNDS } from './sound-map.ts';

export type Cat = 'combat' | 'ui' | 'steps';
export type SoundName = keyof typeof SOUNDS;
export const isSound = (n: string): n is SoundName => n in SOUNDS;

type UiSound = 'hover' | 'click' | 'back' | 'toggle' | 'open' | 'close' | 'error';
/** Menu sound sets (Settings, Audio): what each replaces; the rest is the keyboard's. */
export const UI_SETS: Record<string, { label: string; use: Partial<Record<UiSound, SoundName>> }> = {
  standard: { label: 'Keyboard', use: {} },
  soft: { label: 'Soft', use: { hover: 'ui-soft-hover', click: 'ui-soft-click', back: 'ui-soft-back', toggle: 'ui-soft-click' } },
  crisp: { label: 'Mouse', use: { hover: 'ui-crisp-hover', click: 'ui-crisp-click', back: 'ui-crisp-back', toggle: 'ui-crisp-click' } },
  glass: { label: 'Glass', use: { click: 'ui-glass-click', back: 'ui-glass-back', toggle: 'ui-glass-toggle' } },
  wood: { label: 'Wood', use: { hover: 'ui-soft-hover', click: 'ui-wood-click', back: 'ui-wood-back', toggle: 'ui-wood-click' } },
  pluck: { label: 'Harp', use: { click: 'ui-pluck-click', back: 'ui-pluck-back', toggle: 'ui-pluck-toggle' } },
};

const BIG: Partial<Record<SoundName, number>> = { victory: 2600, defeat: 2400, 'round-win': 1100, 'round-lose': 1100, 'match-found': 1500, totem: 1200, fight: 700 };

export interface PlayOpts { vol?: number; rate?: number; pan?: number; /** Seconds from now. */ wait?: number }

class Sound {
  private ctx: AudioContext | null = null;
  private all: AudioBuffer | null = null;
  private loading: Promise<void> | null = null;
  private gains: Record<Cat | 'master', GainNode> | null = null;
  private lastHover = 0;
  private last = new Map<string, number>();
  private lastUi = 0;
  /** The big moments: the music makes room for them. */
  onBig: ((ms: number) => void) | null = null;
  /** Told once the browser lets us play (after the first click or key). */
  onUnlock: (() => void) | null = null;

  /** Browsers only allow sound after the first click or key press. */
  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      const c = this.ctx;
      const master = c.createGain();
      // Many hits at once are rounded off instead of crackling. No delay, unlike a compressor.
      const soft = c.createWaveShaper(), n = 1024, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
        curve[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
      }
      soft.curve = curve;
      master.connect(soft).connect(c.destination);
      const mk = () => {
        const g = c.createGain();
        g.connect(master);
        return g;
      };
      this.gains = { master, combat: mk(), ui: mk(), steps: mk() };
      this.applyVolumes();
      settings.on((_, ch) => {
        if (ch.some((k) => String(k).startsWith('vol'))) this.applyVolumes();
      });
      void this.load();
      this.onUnlock?.();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private applyVolumes(): void {
    if (!this.gains) return;
    const s = settings.s;
    this.gains.master.gain.value = s.volMaster;
    this.gains.combat.gain.value = s.volCombat;
    this.gains.ui.gain.value = s.volUi * 1.4; // 70% is as they were mixed
    this.gains.steps.gain.value = s.volSteps * 1.6;
  }

  load(): Promise<void> {
    const c = this.ctx;
    if (this.loading || !c) return this.loading ?? Promise.resolve();
    this.loading = (async () => {
      try {
        const res = await fetch('/assets/sounds/game.ogg');
        this.all = await c.decodeAudioData(await res.arrayBuffer());
      } catch {
        this.loading = null; // the next click tries again; no sound never stops the game
      }
    })();
    return this.loading;
  }

  play(name: SoundName, cat: Cat, o: PlayOpts = {}): void {
    const c = this.ctx, b = this.all;
    if (c && !b && !this.loading) void this.load();
    if (!c || !b || !this.gains || c.state !== 'running') return;
    const takes = SOUNDS[name], n = takes.length, was = this.last.get(name) ?? -1;
    const i = n < 2 ? 0 : was < 0 ? Math.floor(Math.random() * n) : (was + 1 + Math.floor(Math.random() * (n - 1))) % n;
    this.last.set(name, i);
    if (BIG[name]) this.onBig?.(BIG[name]);
    const [at, len] = takes[i]!, rate = o.rate ?? (n > 1 ? 0.97 + Math.random() * 0.06 : 1);
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b;
    src.playbackRate.value = rate;
    g.gain.value = o.vol ?? 1;
    src.connect(g);
    let node: AudioNode = g;
    if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      node = g.connect(p);
    }
    node.connect(this.gains[cat]);
    src.start(o.wait ? c.currentTime + o.wait : 0, at, len);
  }

  /** A landed hit in the player's chosen hit sound set (Customize). 'classic' is the game's own. */
  hit(set: string = settings.s.hitSound, strong = false, o: PlayOpts = {}): void {
    const own = `hit-${set}`, base = set !== 'classic' && isSound(own) ? own : 'hit', name = strong ? `${base}-strong` : base;
    this.play(isSound(name) ? name : 'hit', 'combat', o);
  }

  ui(name: UiSound, set = settings.s.uiSound): void {
    if (name === 'hover') {
      const now = performance.now();
      if (now - this.lastHover < 60) return;
      this.lastHover = now;
    } else {
      // A button that has a sound of its own (a switch, going back) makes only that one, not a click as well.
      const now = performance.now();
      if (name === 'click' && now - this.lastUi < 60) return;
      this.lastUi = now;
    }
    this.play(UI_SETS[set]?.use[name] ?? `ui-${name}`, 'ui');
  }
}

export const sound = new Sound();
