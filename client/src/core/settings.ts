/**
 * Every player setting, its default, a one-line explanation and where it shows (section 25: Basic and Advanced, an
 * explanation, preview and reset for each). Settings are saved in the browser at once and synced to the account.
 */
import { api, getToken } from './api.ts';
import { isKit, type KitId } from '../../../shared/src/config/game.ts';

export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sneak' | 'sprint' | 'attack' | 'use' | 'useAlt' | 'swap' | 'potion'
  | 'slot1' | 'slot2' | 'slot3' | 'slot4' | 'slot5' | 'slot6' | 'scoreboard';

export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'forward', label: 'Walk forward (double-tap to sprint)' },
  { id: 'back', label: 'Walk back' },
  { id: 'left', label: 'Walk left' },
  { id: 'right', label: 'Walk right' },
  { id: 'jump', label: 'Jump' },
  { id: 'sneak', label: 'Sneak' },
  { id: 'sprint', label: 'Sprint key (optional)' },
  { id: 'attack', label: 'Attack (hold to break a placed block)' },
  { id: 'use', label: 'Use or block (shield, bow, eat, place)' },
  { id: 'useAlt', label: 'Use or block, second key (for trackpads)' },
  { id: 'swap', label: 'Swap with the off-hand' },
  { id: 'potion', label: 'Throw a healing potion at your feet' },
  { id: 'slot1', label: 'Hotbar slot 1' },
  { id: 'slot2', label: 'Hotbar slot 2' },
  { id: 'slot3', label: 'Hotbar slot 3' },
  { id: 'slot4', label: 'Hotbar slot 4' },
  { id: 'slot5', label: 'Hotbar slot 5' },
  { id: 'slot6', label: 'Hotbar slot 6' },
  { id: 'scoreboard', label: 'Scoreboard (hold)' },
];

export const DEFAULT_KEYS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sneak: 'ShiftLeft', sprint: '',
  attack: 'Mouse0', use: 'Mouse2', useAlt: '', swap: 'KeyF', potion: 'KeyR', slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', slot5: 'Digit5', slot6: 'Digit6',
  scoreboard: 'Tab',
};

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  v: 1;
  skin: string;
  setupDone: boolean;
  setupStep: number;
  lastMode: 'quickduel' | 'bot';
  /** The kit shown on the Play screen and used for bot duels (section 20: preselected from last time). */
  lastKit: KitId;
  /** Kits ticked for the Quick Duel queue (section 19: tick several, the first to fill wins). */
  queueKits: string[];
  /** The map of the last duel (section 16: Quick Duel never repeats it straight away). */
  lastMap: string;
  /** Bot duel map: a map id or 'random'. */
  botMap: string;
  /** Favorite maps (section 16): starred maps are listed first, and a random bot duel map comes from them. */
  favMaps: string[];
  /** Contextual tips (section 12): on or off, and which were shown already. */
  tips: boolean;
  tipsSeen: string[];
  tutorialDone: boolean;
  /** Best result per lesson id (section 12: measurable goals). */
  lessons: Record<string, number>;
  botLevel: number;
  /** The named bot picked for bot duels (spec section 35), or empty for any bot of the level. */
  botPick: string;
  /** Bot chat lines in duels (section 34: allow muting bot chat). */
  botChat: boolean;
  /** Your record against each named bot: [your wins, their wins]. */
  botRecord: Record<string, [number, number]>;
  fillBotNow: boolean;
  // controls
  preset: 'mouse' | 'trackpad';
  sens: number;
  invertY: boolean;
  toggleSprint: boolean;
  toggleSneak: boolean;
  holdAttack: boolean;
  keys: Record<Action, string>;
  // video
  quality: Quality;
  renderScale: number;
  fov: number;
  guiScale: number;
  autoLower: boolean;
  viewBob: boolean;
  fovFx: number;
  showFps: boolean;
  particles: number;
  shake: number;
  tilt: number;
  hitStop: boolean;
  // audio
  volMaster: number;
  volCombat: number;
  volUi: number;
  volSteps: number;
  // HUD
  hudPing: boolean;
  hudDamage: boolean;
  hudCombo: boolean;
  hudHitMarker: boolean;
  hudOpacity: number;
  // accessibility
  reducedMotion: boolean;
  noFlash: boolean;
  colorblind: 'none' | 'protan' | 'deutan' | 'tritan';
}

function guessQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const weak = /CrOS/.test(navigator.userAgent) || (navigator.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  return weak ? 'low' : 'medium';
}

export function defaults(): Settings {
  return {
    v: 1, skin: '', setupDone: false, setupStep: 0, lastMode: 'quickduel', lastKit: 'sword', botLevel: 1, botPick: '', botChat: true, botRecord: {}, fillBotNow: false,
    queueKits: ['sword'], lastMap: '', botMap: 'random', favMaps: [], tips: true, tipsSeen: [], tutorialDone: false, lessons: {},
    preset: 'mouse', sens: 1, invertY: false, toggleSprint: false, toggleSneak: false, holdAttack: false, keys: { ...DEFAULT_KEYS },
    quality: guessQuality(), renderScale: 1, fov: 70, guiScale: 1, autoLower: true, viewBob: true, fovFx: 1, showFps: false,
    particles: 1, shake: 0.5, tilt: 1, hitStop: true,
    volMaster: 0.8, volCombat: 1, volUi: 0.7, volSteps: 0.6,
    hudPing: true, hudDamage: true, hudCombo: true, hudHitMarker: true, hudOpacity: 1,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, noFlash: false, colorblind: 'none',
  };
}

export const PRESETS: Record<Settings['preset'], Partial<Settings>> = {
  mouse: { preset: 'mouse', sens: 1, toggleSprint: false, toggleSneak: false },
  trackpad: { preset: 'trackpad', sens: 1.5, toggleSprint: true, toggleSneak: false },
};

export type Tab = 'controls' | 'video' | 'audio' | 'hud' | 'access';

export interface Def {
  key: keyof Settings;
  tab: Tab;
  label: string;
  help: string;
  advanced?: boolean;
  type: 'toggle' | 'range' | 'choice';
  min?: number;
  max?: number;
  step?: number;
  fmt?: (v: number) => string;
  choices?: { v: string; label: string }[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export const DEFS: Def[] = [
  { key: 'preset', tab: 'controls', label: 'Device', help: 'Mouse or trackpad. Trackpad turns on toggle sprint and raises sensitivity.', type: 'choice',
    choices: [{ v: 'mouse', label: 'Mouse' }, { v: 'trackpad', label: 'Trackpad' }] },
  { key: 'sens', tab: 'controls', label: 'Sensitivity', help: 'How far the view turns when you move the mouse or trackpad.', type: 'range', min: 0.1, max: 3, step: 0.05, fmt: pct },
  { key: 'toggleSprint', tab: 'controls', label: 'Toggle sprint', help: 'Sprint stays on while you walk forward. The sprint key turns it off and on.', type: 'toggle' },
  { key: 'toggleSneak', tab: 'controls', label: 'Toggle sneak', help: 'Press sneak once to start, again to stop, instead of holding it.', type: 'toggle' },
  { key: 'invertY', tab: 'controls', label: 'Invert looking up and down', help: 'Moving the mouse up looks down.', type: 'toggle', advanced: true },
  { key: 'tips', tab: 'controls', label: 'Tips while you play', help: 'Short tips the first time something happens in a match, each shown once.', type: 'toggle' },
  { key: 'holdAttack', tab: 'controls', label: 'Hold to attack when charged (training only)', help: 'In training and bot practice, holding attack swings each time the charge is full. Never in matches against people.', type: 'toggle', advanced: true },

  { key: 'quality', tab: 'video', label: 'Graphics', help: 'Low is made for school Chromebooks. High draws sharper and farther with more particles.', type: 'choice',
    choices: [{ v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }] },
  { key: 'fov', tab: 'video', label: 'Field of view', help: 'How wide you see. 70 is the classic value.', type: 'range', min: 50, max: 110, step: 1, fmt: (v) => `${Math.round(v)}` },
  { key: 'guiScale', tab: 'video', label: 'Interface size', help: 'Makes menus and the in-game display bigger or smaller.', type: 'range', min: 0.8, max: 1.4, step: 0.05, fmt: pct },
  { key: 'autoLower', tab: 'video', label: 'Keep the frame rate steady', help: 'Lowers render sharpness and effects for a moment when the game starts to stutter.', type: 'toggle' },
  { key: 'renderScale', tab: 'video', label: 'Render sharpness', help: 'Draws the 3D view at fewer pixels. Lower is faster and a little blurrier.', type: 'range', min: 0.5, max: 1, step: 0.05, fmt: pct, advanced: true },
  { key: 'viewBob', tab: 'video', label: 'View bobbing', help: 'Your view moves a little with each step.', type: 'toggle', advanced: true },
  { key: 'fovFx', tab: 'video', label: 'Sprint view widening', help: 'Your view widens a little while you sprint, like in Minecraft.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'particles', tab: 'video', label: 'Hit particles', help: 'How many sparks fly when a hit lands.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'tilt', tab: 'video', label: 'Damage tilt', help: 'Your view tilts when you are hit.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'shake', tab: 'video', label: 'Screen shake', help: 'A small shake on critical hits.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'hitStop', tab: 'video', label: 'Hit-stop', help: 'The picture pauses for a blink on big hits. The game itself never pauses.', type: 'toggle', advanced: true },
  { key: 'showFps', tab: 'video', label: 'Show frame rate', help: 'Shows frames per second in the corner.', type: 'toggle', advanced: true },

  { key: 'volMaster', tab: 'audio', label: 'Master volume', help: 'All game sound.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volCombat', tab: 'audio', label: 'Combat', help: 'Swings, hits, criticals and round sounds.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volUi', tab: 'audio', label: 'Menus', help: 'Clicks and menu sounds.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volSteps', tab: 'audio', label: 'Footsteps', help: 'Your steps and your opponent\'s.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },

  { key: 'hudDamage', tab: 'hud', label: 'Damage numbers', help: 'Shows how much each hit took off.', type: 'toggle' },
  { key: 'hudHitMarker', tab: 'hud', label: 'Hit marker', help: 'A small cross flashes on the crosshair when your hit lands.', type: 'toggle' },
  { key: 'hudCombo', tab: 'hud', label: 'Combo counter', help: 'Counts your hits in a row.', type: 'toggle' },
  { key: 'hudPing', tab: 'hud', label: 'Ping', help: 'Shows the delay to the server in milliseconds.', type: 'toggle' },
  { key: 'botChat', tab: 'hud', label: 'Bot chat', help: 'Short lines from named bots during bot duels. Bots always carry the BOT tag.', type: 'toggle' },
  { key: 'hudOpacity', tab: 'hud', label: 'Display opacity', help: 'Fades the in-game display.', type: 'range', min: 0.4, max: 1, step: 0.05, fmt: pct, advanced: true },

  { key: 'reducedMotion', tab: 'access', label: 'Reduce motion', help: 'Turns menu movement into simple fades and turns off view bobbing and shake.', type: 'toggle' },
  { key: 'noFlash', tab: 'access', label: 'No flashes', help: 'Removes the white flashes on hits and banners.', type: 'toggle' },
  { key: 'colorblind', tab: 'access', label: 'Colour vision', help: 'Changes you-versus-them colours so they stay easy to tell apart.', type: 'choice',
    choices: [{ v: 'none', label: 'Default' }, { v: 'protan', label: 'Protanopia' }, { v: 'deutan', label: 'Deuteranopia' }, { v: 'tritan', label: 'Tritanopia' }] },
];

const LS_KEY = 'pvp2.settings';
type Listener = (s: Settings, changed: (keyof Settings)[]) => void;

class SettingsStore {
  s: Settings = defaults();
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;

  constructor() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) this.s = merge(JSON.parse(raw) as Partial<Settings>);
    } catch {
      /* fresh defaults */
    }
  }

  /** Settings from the account win over this browser's copy (they follow the player to any computer). */
  fromServer(remote: Record<string, unknown>): void {
    if (remote && Object.keys(remote).length) {
      this.s = merge(remote as Partial<Settings>);
      this.saveLocal();
      this.emit(Object.keys(this.s) as (keyof Settings)[]);
    } else {
      this.push();
    }
  }

  set<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.patch({ [k]: v } as Partial<Settings>);
  }

  patch(p: Partial<Settings>): void {
    const changed = (Object.keys(p) as (keyof Settings)[]).filter((k) => JSON.stringify(this.s[k]) !== JSON.stringify(p[k]));
    if (!changed.length) return;
    this.s = { ...this.s, ...p };
    this.saveLocal();
    this.push();
    this.emit(changed);
  }

  reset(keys: (keyof Settings)[]): void {
    const d = defaults();
    const p: Partial<Settings> = {};
    for (const k of keys) (p as Record<string, unknown>)[k] = d[k];
    this.patch(p);
  }

  on(f: Listener): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(changed: (keyof Settings)[]): void {
    for (const f of this.listeners) {
      try {
        f(this.s, changed);
      } catch (e) {
        console.error(e);
      }
    }
  }

  private saveLocal(): void {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(this.s));
    } catch {
      /* storage full or blocked: the account copy still works */
    }
  }

  /** Send to the account a moment after the last change, so dragging a slider is one request. */
  private push(): void {
    if (!getToken()) return;
    this.pending = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 1500);
  }

  async flush(): Promise<void> {
    if (!this.pending || !getToken()) return;
    this.pending = false;
    try {
      await api('PUT', '/api/settings', { settings: this.s });
    } catch {
      this.pending = true; // try again with the next change
    }
  }
}

function merge(p: Partial<Settings>): Settings {
  const d = defaults();
  const out = { ...d } as Record<string, unknown>;
  for (const k of Object.keys(d) as (keyof Settings)[]) {
    const v = p[k];
    if (v !== undefined && typeof v === typeof d[k]) out[k] = v;
  }
  out['keys'] = { ...DEFAULT_KEYS, ...((p.keys as Record<string, string> | undefined) ?? {}) };
  if (!isKit(out['lastKit'])) out['lastKit'] = 'sword';
  for (const k of ['queueKits', 'favMaps', 'tipsSeen'] as const) {
    const v = out[k];
    out[k] = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 64) : d[k];
  }
  if (!out['lessons'] || typeof out['lessons'] !== 'object' || Array.isArray(out['lessons'])) out['lessons'] = {};
  const rec = out['botRecord'];
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) out['botRecord'] = {};
  else for (const [k, v] of Object.entries(rec as Record<string, unknown>)) if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number')) delete (rec as Record<string, unknown>)[k];
  return out as unknown as Settings;
}

export const settings = new SettingsStore();

export function keyName(code: string): string {
  if (!code) return 'Not set';
  if (code === 'Mouse0') return 'Left click';
  if (code === 'Mouse1') return 'Middle click';
  if (code === 'Mouse2') return 'Right click';
  if (code.startsWith('Mouse')) return `Mouse ${Number(code.slice(5)) + 1}`;
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const names: Record<string, string> = {
    Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt', AltRight: 'Right Alt', Tab: 'Tab', CapsLock: 'Caps Lock', Enter: 'Enter', Backquote: '`',
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  };
  return names[code] ?? code;
}
