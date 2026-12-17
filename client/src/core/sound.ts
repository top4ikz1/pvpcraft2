/**
 * Sound: human-recorded CC0 sounds by Kenney (see CREDITS.md), mixed in three categories with their own volume
 * (section 24). Sounds load in the background and never hold up a screen.
 */
import { settings } from './settings.ts';

export type Cat = 'combat' | 'ui' | 'steps';

const FILES = [
  'hit', 'hit-strong', 'crit', 'swing1', 'swing2', 'death', 'hurt', 'step0', 'step1', 'step2', 'step3', 'step4', 'step5',
  'ui-hover', 'ui-click', 'ui-back', 'ui-toggle', 'ui-open', 'ui-close', 'ui-error', 'match-found', 'count', 'fight',
  'round-win', 'round-lose', 'victory', 'defeat',
  // stage 3: items, shields, blocks and blasts
  'shield-up', 'block', 'shield-break', 'bow-draw', 'bow-shoot', 'arrow-land', 'place', 'break', 'stagger', 'throw', 'eat',
  'heal', 'potion', 'bucket', 'crystal-place', 'wind-burst', 'explosion', 'smash',
  // stage 4: hit sound sets (section 22), a normal and a strong hit each
  'hit-punch', 'hit-punch-strong', 'hit-plate', 'hit-plate-strong', 'hit-wood', 'hit-wood-strong', 'hit-glass', 'hit-glass-strong',
  'hit-soft', 'hit-soft-strong',
] as const;
export type SoundName = (typeof FILES)[number];

class Sound {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private gains: Record<Cat | 'master', GainNode> | null = null;
  private lastHover = 0;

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
      master.connect(c.destination);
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
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private applyVolumes(): void {
    if (!this.gains) return;
    const s = settings.s;
    this.gains.master.gain.value = s.volMaster;
    this.gains.combat.gain.value = s.volCombat;
    this.gains.ui.gain.value = s.volUi * 0.8;
    this.gains.steps.gain.value = s.volSteps * 0.5;
  }

  load(): Promise<void> {
    if (this.loading || !this.ctx) return this.loading ?? Promise.resolve();
    const c = this.ctx;
    this.loading = Promise.all(
      FILES.map(async (f) => {
        try {
          const res = await fetch(`/assets/sounds/${f}.ogg`);
          const buf = await c.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(f, buf);
        } catch {
          /* one missing sound never stops the game */
        }
      }),
    ).then(() => undefined);
    return this.loading;
  }

  play(name: SoundName, cat: Cat, o: { vol?: number; rate?: number; pan?: number } = {}): void {
    const c = this.ctx, b = this.buffers.get(name);
    if (!c || !b || !this.gains || c.state !== 'running') return;
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = o.rate ?? 1;
    const g = c.createGain();
    g.gain.value = o.vol ?? 1;
    let node: AudioNode = g;
    if (o.pan !== undefined && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      g.connect(p);
      node = p;
    }
    src.connect(g);
    node.connect(this.gains[cat]);
    src.start();
  }

  /** A landed hit in the player's chosen hit sound set (Customize). 'classic' is the stage 2 chop. */
  hit(set: string = settings.s.hitSound, strong = false, o: { vol?: number; rate?: number; pan?: number } = {}): void {
    const base = set === 'classic' || !(FILES as readonly string[]).includes(`hit-${set}`) ? 'hit' : `hit-${set}`;
    const name = (strong ? `${base}-strong` : base) as SoundName;
    this.play(this.buffers.has(name) ? name : strong ? 'hit-strong' : 'hit', 'combat', { vol: 0.9, ...o });
  }

  ui(name: 'hover' | 'click' | 'back' | 'toggle' | 'open' | 'close' | 'error'): void {
    if (name === 'hover') {
      const now = performance.now();
      if (now - this.lastHover < 60) return;
      this.lastHover = now;
      this.play('ui-hover', 'ui', { vol: 0.35 });
      return;
    }
    this.play(`ui-${name}` as SoundName, 'ui', { vol: name === 'click' ? 0.6 : 0.7 });
  }
}

export const sound = new Sound();
