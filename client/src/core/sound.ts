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
  'hit-bell', 'hit-bell-strong', 'hit-stomp', 'hit-stomp-strong', 'hit-tin', 'hit-tin-strong', 'hit-click', 'hit-click-strong',
  'hit-slice', 'hit-slice-strong', 'hit-arcade', 'hit-arcade-strong', 'hit-pop', 'hit-pop-strong',
  // menu sound sets
  'ui-soft-hover', 'ui-soft-back', 'ui-crisp-hover', 'ui-glass-click', 'ui-glass-back', 'ui-glass-toggle', 'ui-pluck-click', 'ui-pluck-back', 'ui-pluck-toggle',
] as const;
export type SoundName = (typeof FILES)[number];

type UiSound = 'hover' | 'click' | 'back' | 'toggle' | 'open' | 'close' | 'error';
/** Menu sound sets (Settings, Audio): what each replaces, with its volume; the rest is the standard set's. */
export const UI_SETS: Record<string, { label: string; use: Partial<Record<UiSound, [SoundName, number]>> }> = {
  standard: { label: 'Standard', use: {} },
  soft: { label: 'Soft', use: { hover: ['ui-soft-hover', 0.3], click: ['hit-pop', 0.45], back: ['ui-soft-back', 0.4], toggle: ['bucket', 0.4] } },
  crisp: { label: 'Crisp', use: { hover: ['ui-crisp-hover', 0.25], click: ['hit-click', 0.5], back: ['hit-click-strong', 0.45], toggle: ['count', 0.5] } },
  glass: { label: 'Glass', use: { click: ['ui-glass-click', 0.5], back: ['ui-glass-back', 0.5], toggle: ['ui-glass-toggle', 0.45] } },
  wood: { label: 'Wood', use: { hover: ['ui-soft-hover', 0.3], click: ['hit-wood', 0.5], back: ['hit-wood-strong', 0.45], toggle: ['hit-wood', 0.4] } },
  pluck: { label: 'Pluck', use: { click: ['ui-pluck-click', 0.45], back: ['ui-pluck-back', 0.45], toggle: ['ui-pluck-toggle', 0.45] } },
};

class Sound {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  /** Where each recording can first be heard, in seconds: it plays from there, so a hit sounds the moment it lands. */
  private from = new Map<string, number>();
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
          this.from.set(f, firstSound(buf));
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
    src.start(0, this.from.get(name) ?? 0);
  }

  /** A landed hit in the player's chosen hit sound set (Customize). 'classic' is the stage 2 chop. */
  hit(set: string = settings.s.hitSound, strong = false, o: { vol?: number; rate?: number; pan?: number } = {}): void {
    const base = set === 'classic' || !(FILES as readonly string[]).includes(`hit-${set}`) ? 'hit' : `hit-${set}`;
    const name = (strong ? `${base}-strong` : base) as SoundName;
    this.play(this.buffers.has(name) ? name : strong ? 'hit-strong' : 'hit', 'combat', { vol: 0.9, ...o });
  }

  ui(name: UiSound, set = settings.s.uiSound): void {
    if (name === 'hover') {
      const now = performance.now();
      if (now - this.lastHover < 60) return;
      this.lastHover = now;
    }
    const own = UI_SETS[set]?.use[name];
    this.play(own?.[0] ?? (`ui-${name}` as SoundName), 'ui', { vol: own?.[1] ?? (name === 'hover' ? 0.35 : name === 'click' ? 0.6 : 0.7) });
  }
}

/** The first moment a recording is louder than a twentieth of its peak, less 3 ms so its attack stays whole. */
function firstSound(b: AudioBuffer): number {
  const d = b.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]!));
  let i = 0;
  while (i < d.length && Math.abs(d[i]!) < peak * 0.05) i++;
  return Math.max(0, i / b.sampleRate - 0.003);
}

export const sound = new Sound();
