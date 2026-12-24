/**
 * Every player setting, its default, a one-line explanation and where it shows (section 25: Basic and Advanced, an
 * explanation, preview and reset for each). Settings are saved in the browser at once and synced to the account.
 */
import { api, getToken } from './api.ts';
import { KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { GEAR_CODE_MAX, cleanGearCode, cleanSkinCode, defaultGear, encodeGear } from '../../../shared/src/cosmetics/gear.ts';
import { LOOK_CODE_MAX } from '../../../shared/src/cosmetics/look.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import type { UnlockSeen } from '../../../shared/src/cosmetics/unlocks.ts';
import { ARENAS, DUEL_MAPS, mapsFor, HOME_MAP } from '../../../shared/src/world/maps.ts';
import { isMode, type ModeId } from '../../../shared/src/config/modes.ts';
import { SHOP_FAVS, wareOf, type WareId } from '../../../shared/src/config/bedwars.ts';
import { cleanOwnKit, type OwnKit, cleanSetup, privacyOf, type DuelSetup, type Privacy } from '../../../shared/src/social/social.ts';
import {
  BADGES_MAX, BANNER_DEFAULT, CROSS_DEFAULT, MENU_CAMS, MENU_TIMES, SHOWCASE, SHOWCASE_DEFAULT, SHOWCASE_MAX, cleanBanner, cleanCross, cleanLayout,
  cleanSlotOrder, encodeBanner, pickList, type Cross, type HudLayout, type MenuCam, type MenuTime,
} from './custom.ts';
import { HUD_STYLE_DEFAULT, POINTERS, cleanHudStyle, type HudStyle } from './hud-style.ts';
import { cleanModPrefs, modPrefs, type ModPrefs } from '../game/mod-list.ts';

export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sneak' | 'sprint' | 'attack' | 'use' | 'useAlt' | 'swap' | 'potion'
  | 'slot1' | 'slot2' | 'slot3' | 'slot4' | 'slot5' | 'slot6' | 'slot7' | 'slot8' | 'slot9' | 'shop' | 'bridge' | 'scoreboard' | 'emote' | 'chat';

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
  { id: 'slot7', label: 'Hotbar slot 7' },
  { id: 'slot8', label: 'Hotbar slot 8' },
  { id: 'slot9', label: 'Hotbar slot 9' },
  { id: 'shop', label: 'Shop (BedWars), or another kit (Capture the Flag)' },
  { id: 'bridge', label: 'Bridging help (BedWars): hold it and walk' },
  { id: 'scoreboard', label: 'Scoreboard (hold)' },
  { id: 'emote', label: 'Emotes and reactions (hold, point, let go)' },
  { id: 'chat', label: 'Chat' },
];

export const DEFAULT_KEYS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sneak: 'ShiftLeft', sprint: '',
  attack: 'Mouse0', use: 'Mouse2', useAlt: '', swap: 'KeyF', potion: 'KeyR', slot1: 'Digit1', slot2: 'Digit2', slot3: 'Digit3', slot4: 'Digit4', slot5: 'Digit5', slot6: 'Digit6', slot7: 'Digit7', slot8: 'Digit8', slot9: 'Digit9',
  shop: 'KeyE', bridge: 'KeyC', scoreboard: 'Tab', emote: 'KeyB', chat: 'Enter',
};
/** Keys for an action that is newer than your saved keys, when its own is taken already. */
const SPARE_KEYS = ['KeyQ', 'KeyG', 'KeyX', 'KeyV', 'KeyZ', 'KeyT', 'KeyH', 'KeyJ'];

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export const QUALITIES: Quality[] = ['low', 'medium', 'high', 'ultra'];

/** The world and lighting switches (docs/aaa/PLAN.md, owner 2026-12-14: "make it so u can switch, pick, and choose
 * everything"). A Graphics preset sets them all; each can then be changed on its own. */
export interface WorldFx {
  shadows: 'off' | 'soft' | 'sharp';
  /** Bloom strength; 0 is off. */
  glow: number;
  water: 'simple' | 'fancy';
  clouds: 'off' | 'flat' | 'fancy';
  sunGlow: boolean;
  waving: boolean;
  smoothLight: boolean;
  /** Smooth edges: how many samples each pixel takes along the outlines of blocks and players (MSAA). */
  antiAlias: 'off' | '2x' | '4x' | '8x';
  /** A quick extra smoothing over the finished picture (FXAA), 0 to 1. */
  soften: number;
  /** Block textures: plain pixels, or their edges smoothed near and far (gfx.ts TILE_FRAG). */
  texSmooth: 'crisp' | 'smooth';
  colour: 'natural' | 'vivid' | 'warm' | 'cool';
}
export const WORLD_FX_KEYS: (keyof WorldFx)[] = ['shadows', 'glow', 'water', 'clouds', 'sunGlow', 'waving', 'smoothLight', 'antiAlias', 'soften', 'texSmooth', 'colour'];
const WORLD_FX: Record<Quality, Omit<WorldFx, 'colour'>> = {
  low: { shadows: 'off', glow: 0, water: 'simple', clouds: 'flat', sunGlow: false, waving: false, smoothLight: true, antiAlias: 'off', soften: 0, texSmooth: 'crisp' },
  medium: { shadows: 'off', glow: 0.5, water: 'fancy', clouds: 'fancy', sunGlow: true, waving: true, smoothLight: true, antiAlias: '4x', soften: 0, texSmooth: 'smooth' },
  high: { shadows: 'soft', glow: 0.7, water: 'fancy', clouds: 'fancy', sunGlow: true, waving: true, smoothLight: true, antiAlias: '4x', soften: 0.3, texSmooth: 'smooth' },
  ultra: { shadows: 'sharp', glow: 0.8, water: 'fancy', clouds: 'fancy', sunGlow: true, waving: true, smoothLight: true, antiAlias: '8x', soften: 0.3, texSmooth: 'smooth' },
};
/** The world and lighting switches a Graphics preset sets (Colour is left as it is). */
export function presetFx(q: Quality): Partial<WorldFx> {
  return { ...WORLD_FX[q] };
}

/** A saved Customize preset (section 22: several saved presets). Presets from before 2026-12-22 hold only the first three. */
export interface Preset { name: string; skin: string; gear: string; hitSound?: string; emotes?: string[]; badges?: string[]; banner?: string }
export const PRESETS_MAX = 10;

export interface Settings {
  v: 1;
  /** Your look as a code (shared/src/cosmetics/look.ts): a premade id or parts, cape, hat, accessory, upload. */
  skin: string;
  /** Weapon look, shield, trail, hit particles, kill effect, pose, title and name color (cosmetics/gear.ts). */
  gear: string;
  presets: Preset[];
  /** The four emotes on the emote keys. */
  emotes: string[];
  /** The hit sound set you hear (section 22: hit sounds). */
  hitSound: string;
  /** Show other players' uploaded skins (section 22: let players turn off others' custom skins). */
  showCustomSkins: boolean;
  showArmor: boolean;
  /** Custom skins you hid. */
  hiddenSkins: string[];
  setupDone: boolean;
  setupStep: number;
  lastMode: 'quickduel' | 'bot';
  /** The way to play picked on Home: Quick Duel, Bot duel, Training or a custom lobby (2026-12-17 rework). */
  homeMode: 'quick' | 'team' | 'last' | 'ctf' | 'bed' | 'bot' | 'train' | 'custom';
  /** Team Fight sizes looked for, and the other ways to play ticked to look for at the same time (section 19). */
  teamSizes: ('team2' | 'team3')[];
  alsoModes: ('quick' | 'team' | 'last' | 'ctf' | 'bed')[];
  /** Which BedWars is looked for: Quick, Full, or both (section 13: the player picks). */
  bedKinds: ('bedquick' | 'bedfull')[];
  /** The starred things in the BedWars shop: its first row, on the keys 1 to 6 (section 15). */
  shopFavs: WareId[];
  /** Kit, map and rules of your last challenge or custom lobby, and whether that lobby was public. */
  duelSetup: DuelSetup;
  /** The kits you built (screens/custom-box.ts), and the last duel of your own against a bot. */
  ownKits: OwnKit[];
  botSetup: DuelSetup;
  lobbyOpen: boolean;
  /** The owner's mod menu: its key, favorites, a key per tool, saved sets and teleport spots (game/mod-list.ts). */
  modMenu: ModPrefs;
  /** On the bench of a custom lobby: its duels open by themselves. */
  benchWatch: boolean;
  /** The lesson picked under Training on Home ('' is the tutorial). */
  homeLesson: string;
  /** The kit shown on the Play screen and used for bot duels (section 20: preselected from last time). */
  lastKit: KitId;
  /** Quick Duel looks for ranked duels (sections 36, 37). */
  ranked: boolean;
  /** Tier badges beside names in a match. */
  showTiers: boolean;
  /** Show which part of the world I play from in the rankings. */
  pvRegion: boolean;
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
  /** The items you were already told you earned: your record at that moment (screens/unlock-show.ts). */
  unlockSeen: UnlockSeen | null;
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
  shadows: WorldFx['shadows'];
  glow: number;
  water: WorldFx['water'];
  clouds: WorldFx['clouds'];
  sunGlow: boolean;
  waving: boolean;
  smoothLight: boolean;
  antiAlias: WorldFx['antiAlias'];
  soften: number;
  texSmooth: WorldFx['texSmooth'];
  colour: WorldFx['colour'];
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
  // effects (section 24: effect packs and their sliders)
  fxPack: 'clean' | 'sharp' | 'minimal' | 'heavy';
  /** No longer used: since 2026-12-17 every menu has the one Forged look. Kept so older settings codes still load. */
  uiLook: 'block' | 'crafted' | 'smooth' | 'glass';
  fxIntensity: number;
  flashes: number;
  slowMo: number;
  uiMotion: number;
  /** Part 2 of the AAA look (docs/aaa/PLAN.md), each its own switch: screens coming in, buttons reacting, the menu
   *  character posing. */
  screenFx: boolean;
  btnFx: boolean;
  menuPoses: boolean;
  /** Part 3 of the AAA look (docs/aaa/PLAN.md), each its own switch: players and items in the fight. Off is
   *  Minecraft's own animation for each. Drawing only: the game never sees any of them. */
  animWalk: boolean;
  animSwing: boolean;
  animHit: boolean;
  itemSway: boolean;
  itemLight: boolean;
  hitPunch: boolean;
  killShatter: boolean;
  /** Theme accent colour (hex without #), corrected for contrast (core/theme.ts). */
  accent: string;
  // audio
  volMaster: number;
  volCombat: number;
  volUi: number;
  volSteps: number;
  /** Music in the menus and in a fight (core/music.ts), each with its volume; the songs somebody does not want. */
  musicMenu: boolean;
  musicFight: boolean;
  volMusic: number;
  volFight: number;
  songsOff: string[];
  /** Menu sound set (core/sound.ts UI_SETS). */
  uiSound: string;
  // HUD
  hudPing: boolean;
  hudDamage: boolean;
  hudCombo: boolean;
  /** Where the opponent's hearts show (owner on the Ideas board 2026-12-17). */
  oppHealthAt: 'tag' | 'top' | 'both';
  hudHitMarker: boolean;
  /** Your health as a number beside the hearts, and the keys on the hotbar (owner 2026-12-21: "rework this menu"). */
  hudHealthNum: boolean;
  hudKeys: boolean;
  hudOpacity: number;
  /** HUD layout (section 22: drag, resize, recolor, fade and hide each element); see core/custom.ts. */
  hudLayout: HudLayout;
  /** What each part of the display looks like: hearts, hotbar, charge, hit marker, numbers, combo, score (hud-style.ts). */
  hudStyle: HudStyle;
  /** The items in your hands, on your screen only: size, moved sideways and up or down, and a lower raised shield. */
  itemSize: number;
  itemX: number;
  itemY: number;
  shieldLow: number;
  /** The mouse pointer in the menus and its colour (core/pointer.ts); '' is white. */
  pointer: string;
  pointerC: string;
  /** Crosshair editor (section 22: shape, size, gap, thickness, color, outline). */
  cross: Cross;
  /** Hotbar order per kit (section 22): position i shows the kit's slot order[i]. Rearranges only. */
  slotOrder: Record<string, number[]>;
  // profile (section 22)
  /** Profile banner as a code (core/custom.ts). */
  banner: string;
  /** Up to three badges shown on the profile. */
  badges: string[];
  /** Up to four stats shown at the top of the profile. */
  showcase: string[];
  /** Menu background: the arena behind the menus and its time of day. */
  menuMap: string;
  menuTime: MenuTime;
  /** How the camera behind the menus moves. */
  menuCam: MenuCam;
  // friends and chat (sections 27, 29, 31); the server reads the pv ones
  pvRequests: Privacy['requests'];
  pvMessages: Privacy['messages'];
  pvInvites: Privacy['invites'];
  pvWatch: Privacy['watch'];
  pvHidden: boolean;
  /** The corner cards, each kind with its own switch, and one switch for quiet. */
  dnd: boolean;
  ntOnline: boolean;
  ntRequests: boolean;
  ntInvites: boolean;
  ntChat: boolean;
  ntEvents: boolean;
  ntItems: boolean;
  /** Chat and reactions while you play. */
  duelChat: boolean;
  duelReact: boolean;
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
  const q = guessQuality();
  return {
    v: 1, skin: '', gear: encodeGear(defaultGear()), presets: [], emotes: ['wave', 'clap', 'nod', 'cheer'], hitSound: 'classic', showCustomSkins: true, showArmor: true, hiddenSkins: [],
    setupDone: false, setupStep: 0, lastMode: 'quickduel', homeMode: 'quick', teamSizes: ['team2'], alsoModes: [], bedKinds: ['bedquick'], shopFavs: [...SHOP_FAVS], duelSetup: cleanSetup({ kit: 'sword', map: 'vote' }), ownKits: [], botSetup: cleanSetup({ kit: 'sword', map: 'random' }), lobbyOpen: true, modMenu: modPrefs(), benchWatch: true, homeLesson: '', lastKit: 'sword', botLevel: 1, botPick: '', botChat: true, botRecord: {}, fillBotNow: false, unlockSeen: null, ranked: true, showTiers: true, pvRegion: true,
    queueKits: ['sword'], lastMap: '', botMap: 'random', favMaps: [], tips: true, tipsSeen: [], tutorialDone: false, lessons: {},
    preset: 'mouse', sens: 1, invertY: false, toggleSprint: false, toggleSneak: false, holdAttack: false, keys: { ...DEFAULT_KEYS },
    quality: q, ...WORLD_FX[q], colour: 'natural', renderScale: 1, fov: 70, guiScale: 1, autoLower: true, viewBob: true, fovFx: 1, showFps: false,
    particles: 1, shake: 0.5, tilt: 1, hitStop: true,
    fxPack: 'clean', uiLook: 'block', fxIntensity: 1, flashes: 0.7, slowMo: 1, uiMotion: 1, screenFx: true, btnFx: true, menuPoses: true, accent: '4c8dff',
    animWalk: true, animSwing: true, animHit: true, itemSway: true, itemLight: true, hitPunch: true, killShatter: true,
    volMaster: 0.8, volCombat: 1, volUi: 0.7, volSteps: 0.6, uiSound: 'standard', musicMenu: true, musicFight: true, volMusic: 0.5, volFight: 0.35, songsOff: [],
    hudPing: true, hudDamage: true, hudCombo: true, oppHealthAt: 'tag', hudHitMarker: true, hudHealthNum: false, hudKeys: true, hudOpacity: 1, hudLayout: {}, hudStyle: { ...HUD_STYLE_DEFAULT }, itemSize: 1, itemX: 0, itemY: 0, shieldLow: 0, pointer: 'system', pointerC: '', cross: { ...CROSS_DEFAULT }, slotOrder: {},
    banner: encodeBanner(BANNER_DEFAULT), badges: [], showcase: [...SHOWCASE_DEFAULT], menuMap: HOME_MAP, menuTime: 'day', menuCam: 'fly',
    pvRequests: 'all', pvMessages: 'all', pvInvites: 'all', pvWatch: 'all', pvHidden: false,
    dnd: false, ntOnline: true, ntRequests: true, ntInvites: true, ntChat: true, ntEvents: true, ntItems: true, duelChat: true, duelReact: true,
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, noFlash: false, colorblind: 'none',
  };
}

export const PRESETS: Record<Settings['preset'], Partial<Settings>> = {
  mouse: { preset: 'mouse', sens: 1, toggleSprint: false, toggleSneak: false },
  trackpad: { preset: 'trackpad', sens: 1.5, toggleSprint: true, toggleSneak: false },
};

export type Tab = 'controls' | 'video' | 'menus' | 'effects' | 'audio' | 'hud' | 'social' | 'access';

export interface Def {
  key: keyof Settings;
  tab: Tab;
  label: string;
  help: string;
  advanced?: boolean;
  /** A heading shown above the first setting of a group. */
  group?: string;
  type: 'toggle' | 'range' | 'choice';
  min?: number;
  max?: number;
  step?: number;
  fmt?: (v: number) => string;
  choices?: { v: string; label: string }[];
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const WHO = [{ v: 'all', label: 'Everyone' }, { v: 'friends', label: 'Friends' }, { v: 'none', label: 'Nobody' }];
const side = (minus: string, plus: string) => (v: number) => (Math.abs(v) < 0.005 ? 'Middle' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? minus : plus}`);

export const DEFS: Def[] = [
  { key: 'preset', tab: 'controls', group: 'How you play', label: 'Device', help: 'Mouse or trackpad. Trackpad turns on toggle sprint and raises sensitivity.', type: 'choice',
    choices: [{ v: 'mouse', label: 'Mouse' }, { v: 'trackpad', label: 'Trackpad' }] },
  { key: 'sens', tab: 'controls', label: 'Sensitivity', help: 'How far the view turns when you move the mouse or trackpad.', type: 'range', min: 0.1, max: 3, step: 0.05, fmt: pct },
  { key: 'toggleSprint', tab: 'controls', label: 'Toggle sprint', help: 'Sprint stays on while you walk forward. The sprint key turns it off and on.', type: 'toggle' },
  { key: 'toggleSneak', tab: 'controls', label: 'Toggle sneak', help: 'Press sneak once to start, again to stop, instead of holding it.', type: 'toggle' },
  { key: 'invertY', tab: 'controls', label: 'Invert looking up and down', help: 'Moving the mouse up looks down.', type: 'toggle', advanced: true },
  { key: 'tips', tab: 'controls', label: 'Tips while you play', help: 'Short tips the first time something happens in a match, each shown once.', type: 'toggle' },
  { key: 'holdAttack', tab: 'controls', label: 'Hold to attack when charged (training only)', help: 'In training and bot practice, holding attack swings each time the charge is full. Never in matches against people.', type: 'toggle', advanced: true },

  { key: 'quality', tab: 'video', group: 'Quality', label: 'Graphics preset', help: 'Low is made for school Chromebooks. Each step up draws sharper and farther with more effects. Picking one sets every switch under World and lighting and Smooth edges; you can then change any of them.', type: 'choice',
    choices: [{ v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }, { v: 'ultra', label: 'Ultra' }] },
  { key: 'shadows', tab: 'video', group: 'World and lighting', label: 'Sun shadows', help: 'Blocks and players cast shadows from the sun. Sharp costs the most.', type: 'choice',
    choices: [{ v: 'off', label: 'Off' }, { v: 'soft', label: 'Soft' }, { v: 'sharp', label: 'Sharp' }] },
  { key: 'glow', tab: 'video', group: 'World and lighting', label: 'Glow', help: 'Glowstone, crystals, lamps and the sun glow softly. 0% is off.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'water', tab: 'video', group: 'World and lighting', label: 'Water', help: 'Fancy water ripples, reflects the sky and catches the sun.', type: 'choice',
    choices: [{ v: 'simple', label: 'Simple' }, { v: 'fancy', label: 'Fancy' }] },
  { key: 'clouds', tab: 'video', group: 'World and lighting', label: 'Clouds', help: '3D clouds are thick and blocky; flat clouds are one thin layer.', type: 'choice',
    choices: [{ v: 'off', label: 'Off' }, { v: 'flat', label: 'Flat' }, { v: 'fancy', label: '3D' }] },
  { key: 'sunGlow', tab: 'video', group: 'World and lighting', label: 'Sun halo', help: 'A soft glow round the sun and the moon.', type: 'toggle' },
  { key: 'waving', tab: 'video', group: 'World and lighting', label: 'Moving plants', help: 'Grass, flowers and ferns sway in the wind.', type: 'toggle' },
  { key: 'smoothLight', tab: 'video', group: 'World and lighting', label: 'Smooth lighting', help: 'Corners where blocks meet are a little darker, so shapes read better.', type: 'toggle' },
  { key: 'colour', tab: 'video', group: 'World and lighting', label: 'Color', help: 'The color style of the picture.', type: 'choice',
    choices: [{ v: 'natural', label: 'Natural' }, { v: 'vivid', label: 'Vivid' }, { v: 'warm', label: 'Warm' }, { v: 'cool', label: 'Cool' }] },
  { key: 'antiAlias', tab: 'video', group: 'Smooth edges', label: 'Smooth outlines', help: 'Takes the jagged steps off the outlines of blocks and players. A higher number is smoother and slower.', type: 'choice',
    choices: [{ v: 'off', label: 'Off' }, { v: '2x', label: '2x' }, { v: '4x', label: '4x' }, { v: '8x', label: '8x' }] },
  { key: 'texSmooth', tab: 'video', group: 'Smooth edges', label: 'Block textures', help: 'Smooth cleans up the pixels inside block textures and stops far ones from flickering. Crisp is the plain pixel look.', type: 'choice',
    choices: [{ v: 'crisp', label: 'Crisp' }, { v: 'smooth', label: 'Smooth' }] },
  { key: 'soften', tab: 'video', group: 'Smooth edges', label: 'Soften', help: 'A quick extra smoothing over the whole picture. More is softer.', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => (v <= 0 ? 'Off' : pct(v)) },

  { key: 'fov', tab: 'video', group: 'Camera', label: 'Field of view', help: 'How wide you see. 70 is the classic value.', type: 'range', min: 50, max: 110, step: 1, fmt: (v) => `${Math.round(v)}` },
  { key: 'viewBob', tab: 'video', group: 'Camera', label: 'View bobbing', help: 'Your view moves a little with each step.', type: 'toggle', advanced: true },
  { key: 'fovFx', tab: 'video', group: 'Camera', label: 'Sprint view widening', help: 'Your view widens a little while you sprint, like in Minecraft.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'tilt', tab: 'video', group: 'Camera', label: 'Damage tilt', help: 'Your view tilts when you are hit.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct, advanced: true },
  { key: 'autoLower', tab: 'video', group: 'Performance', label: 'Keep the frame rate steady', help: 'Lowers render sharpness and effects for a moment when the game starts to stutter.', type: 'toggle' },
  { key: 'renderScale', tab: 'video', group: 'Performance', label: 'Render sharpness', help: 'How many pixels the 3D view is drawn with. Lower is faster and blurrier. Over 100% is the smoothest picture, for a strong computer.', type: 'range', min: 0.5, max: 2, step: 0.05, fmt: pct, advanced: true },
  { key: 'showFps', tab: 'video', group: 'Performance', label: 'Show frame rate', help: 'Shows frames per second in the corner.', type: 'toggle', advanced: true },

  { key: 'guiScale', tab: 'menus', group: 'Menus', label: 'Interface size', help: 'Makes menus and the in-game display bigger or smaller.', type: 'range', min: 0.8, max: 1.4, step: 0.05, fmt: pct },
  { key: 'uiMotion', tab: 'menus', group: 'Menus', label: 'Menu motion', help: 'How much menus slide and count up. Off makes every change instant.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'screenFx', tab: 'menus', group: 'Menus', label: 'Screen changes', help: 'A new screen slides in and its panels follow one after another. Off shows it at once.', type: 'toggle' },
  { key: 'btnFx', tab: 'menus', group: 'Menus', label: 'Buttons react', help: 'Buttons lift under the mouse and flash when you click them.', type: 'toggle' },
  { key: 'menuPoses', tab: 'menus', group: 'Menus', label: 'Character poses', help: 'Your character on Home and Profile now and then does your victory pose or one of your emotes.', type: 'toggle' },

  { key: 'fxPack', tab: 'effects', group: 'Effects', label: 'Effect pack', help: 'The style of every hit, trail and kill effect. Clean, Sharp, Minimal or Heavy impact.', type: 'choice',
    choices: [{ v: 'clean', label: 'Clean' }, { v: 'sharp', label: 'Sharp' }, { v: 'minimal', label: 'Minimal' }, { v: 'heavy', label: 'Heavy impact' }] },
  { key: 'fxIntensity', tab: 'effects', label: 'Intensity', help: 'Scales particles, shake and flashes together.', type: 'range', min: 0.25, max: 1.5, step: 0.05, fmt: pct },
  { key: 'particles', tab: 'effects', label: 'Particles', help: 'How many sparks, trails and bits fly. Lower is faster on slow computers.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'shake', tab: 'effects', label: 'Screen shake', help: 'A small shake on critical hits, smashes and blasts.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'flashes', tab: 'effects', label: 'Flashes', help: 'The rings on strong hits and the white in kill effects. Never covers your opponent.', type: 'range', min: 0, max: 1, step: 0.1, fmt: pct },
  { key: 'slowMo', tab: 'effects', label: 'Final-kill slow motion', help: 'How slow the final-kill replay plays. Off skips the replay. The match itself never slows.', type: 'range', min: 0, max: 1, step: 0.1, fmt: (v) => (v <= 0 ? 'Off' : pct(v)) },
  { key: 'hitStop', tab: 'effects', label: 'Hit-stop', help: 'The picture pauses for a blink on big hits. The game itself never pauses.', type: 'toggle', advanced: true },
  { key: 'animWalk', tab: 'effects', group: 'Characters and weapons', label: 'Smooth walking', help: 'Players stride evenly even when the connection is uneven, and their bodies turn smoothly. Off is Minecraft\'s walk.', type: 'toggle' },
  { key: 'animSwing', tab: 'effects', group: 'Characters and weapons', label: 'Smooth swings and poses', help: 'Fast clicks blend into each other, and raising a shield, drawing a bow, eating and sneaking ease in instead of snapping.', type: 'toggle' },
  { key: 'animHit', tab: 'effects', group: 'Characters and weapons', label: 'Hit reactions', help: 'A player who is hit flinches away from the blow, and the red fades out instead of switching off.', type: 'toggle' },
  { key: 'itemSway', tab: 'effects', group: 'Characters and weapons', label: 'Held item weight', help: 'The items in your hands sway a little as you move and jump, then settle. Off with Reduce motion.', type: 'toggle' },
  { key: 'itemLight', tab: 'effects', group: 'Characters and weapons', label: 'Held items in world light', help: 'The items in your hands get darker at night and under a roof, like the world around you.', type: 'toggle' },
  { key: 'hitPunch', tab: 'effects', group: 'Characters and weapons', label: 'Stronger hits', help: 'A quick white flash on the player hit, and sparks thrown the way the hit went. No flashes turns the flash off.', type: 'toggle' },
  { key: 'killShatter', tab: 'effects', group: 'Characters and weapons', label: 'Kill shatter', help: 'A defeated player breaks into little blocks in the colors of their skin as they fall.', type: 'toggle' },

  { key: 'volMaster', tab: 'audio', group: 'Volume', label: 'Master volume', help: 'Everything you hear, music too.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volCombat', tab: 'audio', group: 'Volume', label: 'Combat', help: 'Swings, hits, criticals and round sounds.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volSteps', tab: 'audio', group: 'Volume', label: 'Footsteps', help: 'Your steps and your opponent\'s. Every kind of ground sounds different.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volUi', tab: 'audio', group: 'Volume', label: 'Menus', help: 'Clicks and menu sounds.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'musicMenu', tab: 'audio', group: 'Music', label: 'Music in the menus', help: 'Calm songs while you look around.', type: 'toggle' },
  { key: 'musicFight', tab: 'audio', group: 'Music', label: 'Music in a fight', help: 'Driving songs while you play.', type: 'toggle' },
  { key: 'volMusic', tab: 'audio', group: 'Music', label: 'Menu music', help: 'How loud it is.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'volFight', tab: 'audio', group: 'Music', label: 'Fight music', help: 'Keep it low to hear every step.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'uiSound', tab: 'audio', group: 'Menu sounds', label: 'Menu sounds', help: 'What buttons and switches sound like. Your hit sound is in Customize.', type: 'choice',
    choices: [{ v: 'standard', label: 'Keyboard' }, { v: 'soft', label: 'Soft' }, { v: 'crisp', label: 'Mouse' }, { v: 'glass', label: 'Glass' }, { v: 'wood', label: 'Wood' }, { v: 'pluck', label: 'Harp' }] },

  { key: 'oppHealthAt', tab: 'hud', group: 'What shows', label: "Opponent's hearts", help: 'Over their name (blocks in between hide both), in a panel at the top of the screen, or both.', type: 'choice',
    choices: [{ v: 'tag', label: 'Over their name' }, { v: 'top', label: 'At the top' }, { v: 'both', label: 'Both' }] },
  { key: 'hudDamage', tab: 'hud', label: 'Damage numbers', help: 'Shows how much each hit took off.', type: 'toggle' },
  { key: 'hudHitMarker', tab: 'hud', label: 'Hit marker', help: 'A small cross flashes on the crosshair when your hit lands.', type: 'toggle' },
  { key: 'hudCombo', tab: 'hud', label: 'Combo counter', help: 'Counts your hits in a row.', type: 'toggle' },
  { key: 'hudKeys', tab: 'hud', label: 'Keys on the hotbar', help: 'Shows which key picks each item.', type: 'toggle' },
  { key: 'hudHealthNum', tab: 'hud', label: 'Your health as a number', help: 'Adds the number beside your hearts.', type: 'toggle' },
  { key: 'hudPing', tab: 'hud', label: 'Ping', help: 'Shows the delay to the server in milliseconds.', type: 'toggle' },
  { key: 'showArmor', tab: 'hud', label: 'Armor on players', help: 'Everybody wears the armor of their kit. Off shows only their skins. The armor protects them either way.', type: 'toggle' },
  { key: 'showTiers', tab: 'hud', label: 'Tier badges', help: 'The tier beside every name in a match: over their head, in the panel and on the scoreboard.', type: 'toggle' },
  { key: 'showCustomSkins', tab: 'hud', label: "Others' custom skins", help: 'Show skins other players uploaded or drew. Off shows their parts look instead.', type: 'toggle' },
  { key: 'botChat', tab: 'hud', label: 'Bot chat', help: 'Short lines from named bots during bot duels. Bots always carry the BOT tag.', type: 'toggle' },
  { key: 'itemSize', tab: 'hud', group: 'Items in your hands', label: 'Size', help: 'How big your items look to you. Other players see them at their usual size.', type: 'range', min: 0.5, max: 1.3, step: 0.05, fmt: pct },
  { key: 'itemX', tab: 'hud', group: 'Items in your hands', label: 'Sideways', help: 'Moves your items toward the middle or out to the edge.', type: 'range', min: -0.3, max: 0.3, step: 0.02, fmt: side('in', 'out') },
  { key: 'itemY', tab: 'hud', group: 'Items in your hands', label: 'Up and down', help: 'Moves your items lower or higher on your screen.', type: 'range', min: -0.3, max: 0.2, step: 0.02, fmt: side('down', 'up') },
  { key: 'shieldLow', tab: 'hud', group: 'Items in your hands', label: 'Lower raised shield', help: 'Your raised shield covers less of your own view. It blocks the same and others see it the same.', type: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'hudOpacity', tab: 'hud', group: 'All of it', label: 'Display opacity', help: 'Fades the in-game display.', type: 'range', min: 0.4, max: 1, step: 0.05, fmt: pct, advanced: true },

  { key: 'pvRequests', tab: 'social', group: 'Who can reach you', label: 'Friend requests', help: 'Someone you gave your friend code to can always ask.', type: 'choice', choices: [{ v: 'all', label: 'Everyone' }, { v: 'none', label: 'Nobody' }] },
  { key: 'pvMessages', tab: 'social', group: 'Who can reach you', label: 'Private messages', help: 'Who can write to you. People you blocked never can.', type: 'choice', choices: WHO },
  { key: 'pvInvites', tab: 'social', group: 'Who can reach you', label: 'Challenges and invites', help: 'Who can challenge you, or invite you to a party or a lobby.', type: 'choice', choices: WHO },
  { key: 'pvWatch', tab: 'social', group: 'Who can reach you', label: 'Watching your duels', help: 'The stricter choice of the two players counts. You always see how many are watching.', type: 'choice', choices: WHO },
  { key: 'pvRegion', tab: 'social', group: 'Who can reach you', label: 'Show my region', help: 'Two letters beside your name in the rankings, such as EU. Never more than that.', type: 'toggle' },
  { key: 'pvHidden', tab: 'social', group: 'Who can reach you', label: 'Appear offline', help: 'Nobody sees that you are here or what you are doing. Only the owner does.', type: 'toggle' },
  { key: 'dnd', tab: 'social', group: 'Corner cards', label: 'Do not disturb', help: 'No cards at all. Invites and requests still wait for you in Friends.', type: 'toggle' },
  { key: 'ntInvites', tab: 'social', group: 'Corner cards', label: 'Challenges and invites', help: 'Someone challenges you, or invites you to a party or a lobby.', type: 'toggle' },
  { key: 'ntRequests', tab: 'social', group: 'Corner cards', label: 'Friend requests', help: 'Someone wants to be friends, or said yes to you.', type: 'toggle' },
  { key: 'ntOnline', tab: 'social', group: 'Corner cards', label: 'Friends coming online', help: 'A friend opens the game.', type: 'toggle' },
  { key: 'ntChat', tab: 'social', group: 'Corner cards', label: 'Private messages', help: 'Someone writes to you.', type: 'toggle' },
  { key: 'ntEvents', tab: 'social', group: 'Corner cards', label: 'News and events', help: 'An announcement from the owner, or an event that starts.', type: 'toggle' },
  { key: 'ntItems', tab: 'social', group: 'Corner cards', label: 'New items', help: 'You earned something or the owner gave you an item.', type: 'toggle' },
  { key: 'benchWatch', tab: 'social', group: 'Custom lobbies', label: 'Watch from the bench', help: 'When you sit out in a custom lobby, its duel opens for you by itself.', type: 'toggle' },
  { key: 'duelChat', tab: 'social', group: 'In a duel', label: 'Chat', help: 'What people in your duel write. Off hides it while you play.', type: 'toggle' },
  { key: 'duelReact', tab: 'social', group: 'In a duel', label: 'Reactions', help: 'GG and the other quick reactions of your opponent.', type: 'toggle' },

  { key: 'reducedMotion', tab: 'access', group: 'Seeing and moving', label: 'Reduce motion', help: 'Turns menu movement into simple fades and turns off view bobbing and shake.', type: 'toggle' },
  { key: 'noFlash', tab: 'access', label: 'No flashes', help: 'Removes the white flashes on hits and banners.', type: 'toggle' },
  { key: 'colorblind', tab: 'access', label: 'Color vision', help: 'Changes you-versus-them colors so they stay easy to tell apart.', type: 'choice',
    choices: [{ v: 'none', label: 'Default' }, { v: 'protan', label: 'Protanopia' }, { v: 'deutan', label: 'Deuteranopia' }, { v: 'tritan', label: 'Tritanopia' }] },
];

const LS_KEY = 'pvp2.settings';
/** When the last change was made that the account may not have yet ("sent" while the page closed, or not at all). */
const LATE_KEY = 'pvp2.late';
type Listener = (s: Settings, changed: (keyof Settings)[]) => void;

class SettingsStore {
  s: Settings = defaults();
  private listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;
  /** Whether this browser could keep the last change. */
  private kept = true;
  /** The rare items you have earned (set by core/account.ts). */
  earned: () => ReadonlySet<string> = () => new Set();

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
    if (this.late()) {
      // Changed here a moment ago (then reloaded), or while the server could not be reached: this copy is the newer one.
      this.push();
    } else if (remote && Object.keys(remote).length) {
      this.s = merge(remote as Partial<Settings>);
      this.saveLocal();
      this.emit(Object.keys(this.s) as (keyof Settings)[]);
    } else {
      this.push();
    }
  }

  /** Settings from a pasted code (section 22): checked like any other, laid over the current ones, then saved. */
  importFrom(p: Record<string, unknown>): void {
    const next = merge({ ...this.s, ...p } as Partial<Settings>);
    // Progress stays as it is on this account, whatever the code says.
    for (const k of ['setupDone', 'setupStep', 'tipsSeen', 'tutorialDone', 'lessons', 'botRecord', 'lastMap', 'hiddenSkins', 'modMenu', 'unlockSeen', 'pvRequests', 'pvMessages', 'pvInvites', 'pvWatch', 'pvHidden', 'pvRegion'] as const) (next as unknown as Record<string, unknown>)[k] = this.s[k];
    // A code from someone else may hold rare items you have not earned: those become the default.
    next.gear = cleanGearCode(next.gear, this.earned());
    if (next.skin) next.skin = cleanSkinCode(next.skin, 's1', this.earned());
    this.patch(next);
  }

  /** Another person's account starts here: keep what belongs to this computer (controls, video, sound, menus), not
   *  the last player's look, records and progress. */
  newPerson(): void {
    const next = defaults() as unknown as Record<string, unknown>, now = this.s as unknown as Record<string, unknown>;
    for (const d of DEFS) if (d.tab !== 'hud' && d.tab !== 'social') next[d.key] = now[d.key];
    for (const k of ['keys', 'accent', 'menuMap', 'menuTime', 'menuCam', 'pointer', 'pointerC']) next[k] = now[k];
    this.s = next as unknown as Settings;
    this.mark('');
    this.saveLocal();
    this.emit(Object.keys(this.s) as (keyof Settings)[]);
  }

  /** The owner took an item back: it comes off, if you wear it. */
  onlyEarned(): void {
    const e = this.earned();
    this.patch({ gear: cleanGearCode(this.s.gear, e), ...(this.s.skin ? { skin: cleanSkinCode(this.s.skin, 's1', e) } : {}) });
  }

  set<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.patch({ [k]: v } as Partial<Settings>);
  }

  patch(p: Partial<Settings>): void {
    // Picking a Graphics preset sets every world and lighting switch with it (unless the same patch sets them).
    if (p.quality && p.quality !== this.s.quality) p = { ...presetFx(p.quality), ...p };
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
      this.kept = true;
    } catch {
      this.kept = false; // storage full or blocked: the account copy still works
    }
  }

  /** Send to the account a moment after the last change, so dragging a slider is one request. */
  private push(): void {
    if (!getToken()) return;
    this.pending = true;
    if (this.kept) this.mark('open');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 1500);
  }

  /** `last`: the page is closing. */
  async flush(last = false): Promise<void> {
    if (!this.pending || !getToken()) return;
    this.pending = false;
    if (last) this.mark('sent');
    try {
      await api('PUT', '/api/settings', { settings: this.s }, 12_000, last);
      if (!this.pending) this.mark('');
    } catch {
      this.pending = true; // try again with the next change
    }
  }

  private mark(how: '' | 'open' | 'sent'): void {
    try {
      if (how) localStorage.setItem(LATE_KEY, `${how} ${Date.now()}`);
      else localStorage.removeItem(LATE_KEY);
    } catch {
      /* storage blocked: the account copy counts */
    }
  }
  /** Is this browser's copy newer than the account's? Not for long: you may have played on another computer since. */
  private late(): boolean {
    try {
      const [how, at] = (localStorage.getItem(LATE_KEY) ?? '').split(' ');
      return !!at && Date.now() - Number(at) < (how === 'sent' ? 15_000 : 3_600_000);
    } catch {
      return false;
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
  const keys = (p.keys as Record<string, string> | undefined) ?? {}, all = (out['keys'] = { ...DEFAULT_KEYS, ...keys }) as Record<string, string>;
  for (const a of ['shop', 'bridge']) {
    const used = Object.entries(all).filter(([k]) => k !== a).map(([, c]) => c);
    if (p.keys && !(a in keys) && used.includes(all[a]!)) all[a] = SPARE_KEYS.find((k) => !used.includes(k)) ?? '';
  }
  if (!isKit(out['lastKit'])) out['lastKit'] = 'sword';
  if (!['clean', 'sharp', 'minimal', 'heavy'].includes(out['fxPack'] as string)) out['fxPack'] = 'clean';
  if (!QUALITIES.includes(out['quality'] as Quality)) out['quality'] = d.quality;
  // Settings saved before the world and lighting switches existed take them from their own Graphics preset (Smooth
  // edges was an on/off switch until 2026-12-21: that also takes the preset's new value).
  const fx = WORLD_FX[out['quality'] as Quality] as Record<string, unknown>;
  for (const k of WORLD_FX_KEYS) if (k in fx && typeof p[k] !== typeof fx[k]) out[k] = fx[k];
  const pickOf = (k: keyof WorldFx, ok: string[]) => { if (!ok.includes(out[k] as string)) out[k] = (fx[k] ?? d[k]) as never; };
  pickOf('shadows', ['off', 'soft', 'sharp']);
  pickOf('water', ['simple', 'fancy']);
  pickOf('clouds', ['off', 'flat', 'fancy']);
  pickOf('colour', ['natural', 'vivid', 'warm', 'cool']);
  pickOf('antiAlias', ['off', '2x', '4x', '8x']);
  pickOf('texSmooth', ['crisp', 'smooth']);
  out['soften'] = Math.max(0, Math.min(1, Number(out['soften']) || 0));
  out['glow'] = Math.max(0, Math.min(1, Number(out['glow']) || 0));
  if (!['block', 'crafted', 'smooth', 'glass'].includes(out['uiLook'] as string)) out['uiLook'] = 'block';
  out['duelSetup'] = cleanSetup(p.duelSetup ?? d.duelSetup);
  out['botSetup'] = cleanSetup(p.botSetup ?? d.botSetup);
  // Every name once: a kit is known by it.
  out['ownKits'] = (Array.isArray(p.ownKits) ? p.ownKits : []).flatMap((k) => cleanOwnKit(k) ?? []).filter((k, i, l) => l.findIndex((x) => x.name === k.name) === i).slice(0, 12);
  out['modMenu'] = cleanModPrefs(p.modMenu);
  const pv = privacyOf(out);
  Object.assign(out, { pvRequests: pv.requests, pvMessages: pv.messages, pvInvites: pv.invites, pvWatch: pv.watch });
  const some = <T extends string>(v: unknown, of: readonly T[]) => of.filter((x) => Array.isArray(v) && v.includes(x));
  out['teamSizes'] = some(p.teamSizes ?? d.teamSizes, ['team2', 'team3'] as const);
  if (!(out['teamSizes'] as string[]).length) out['teamSizes'] = ['team2'];
  out['alsoModes'] = some(p.alsoModes, ['quick', 'team', 'last', 'ctf', 'bed'] as const);
  out['bedKinds'] = some(p.bedKinds ?? d.bedKinds, ['bedquick', 'bedfull'] as const);
  if (!(out['bedKinds'] as string[]).length) out['bedKinds'] = ['bedquick'];
  out['shopFavs'] = pickList(p.shopFavs ?? d.shopFavs, (id) => !!wareOf(id), 6) as WareId[];
  if (!['quick', 'team', 'last', 'ctf', 'bed', 'bot', 'train', 'custom'].includes(out['homeMode'] as string)) out['homeMode'] = out['lastMode'] === 'bot' ? 'bot' : 'quick';
  if (typeof out['homeLesson'] !== 'string') out['homeLesson'] = '';
  if (!['standard', 'soft', 'crisp', 'glass', 'wood', 'pluck'].includes(out['uiSound'] as string)) out['uiSound'] = 'standard';
  if (!/^[0-9a-f]{6}$/.test(out['accent'] as string)) out['accent'] = '4c8dff';
  out['hudLayout'] = cleanLayout(p.hudLayout);
  out['hudStyle'] = cleanHudStyle(p.hudStyle);
  const within = (k: 'itemSize' | 'itemX' | 'itemY' | 'shieldLow', lo: number, hi: number) => { const v = out[k] as number; out[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d[k]; };
  within('itemSize', 0.5, 1.3);
  within('itemX', -0.3, 0.3);
  within('itemY', -0.3, 0.2);
  within('shieldLow', 0, 1);
  if (!POINTERS.some((x) => x.id === out['pointer'])) out['pointer'] = 'system';
  if (!/^[0-9a-f]{6}$/.test(out['pointerC'] as string)) out['pointerC'] = '';
  if (!['tag', 'top', 'both'].includes(out['oppHealthAt'] as string)) out['oppHealthAt'] = 'tag';
  out['cross'] = cleanCross(p.cross);
  out['slotOrder'] = cleanSlotOrder(p.slotOrder, Object.keys(KITS));
  out['banner'] = cleanBanner(p.banner);
  // Locked ones stay in the list (your record may not have loaded yet); the profile shows the ones you have.
  out['badges'] = pickList(p.badges, (id) => !!cosItem('badge', id), BADGES_MAX);
  out['showcase'] = Array.isArray(p.showcase) ? pickList(p.showcase, (id) => SHOWCASE.some((x) => x.id === id), SHOWCASE_MAX) : [...SHOWCASE_DEFAULT];
  if (!ARENAS.includes(out['menuMap'] as string)) out['menuMap'] = HOME_MAP;
  if (!MENU_TIMES.some((t) => t.id === out['menuTime'])) out['menuTime'] = 'day';
  if (!MENU_CAMS.some((t) => t.id === out['menuCam'])) out['menuCam'] = 'fly';
  for (const k of ['queueKits', 'favMaps', 'tipsSeen', 'emotes', 'hiddenSkins', 'songsOff'] as const) {
    const v = out[k];
    out[k] = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 64) : d[k];
  }
  const pr = out['presets'];
  out['presets'] = Array.isArray(pr)
    ? pr.filter((x): x is Preset => !!x && typeof x === 'object' && typeof (x as Preset).name === 'string' && typeof (x as Preset).skin === 'string' && typeof (x as Preset).gear === 'string')
      .slice(0, PRESETS_MAX).map((x): Preset => ({
        name: x.name.slice(0, 24), skin: x.skin.slice(0, LOOK_CODE_MAX), gear: x.gear.slice(0, GEAR_CODE_MAX),
        ...(typeof x.hitSound === 'string' && cosItem('hitsound', x.hitSound) ? { hitSound: x.hitSound } : {}),
        ...(Array.isArray(x.emotes) ? { emotes: pickList(x.emotes, (id) => !!cosItem('emote', id), 4) } : {}),
        ...(Array.isArray(x.badges) ? { badges: pickList(x.badges, (id) => !!cosItem('badge', id), BADGES_MAX) } : {}),
        ...(typeof x.banner === 'string' ? { banner: cleanBanner(x.banner) } : {}),
      }))
    : [];
  const us = p.unlockSeen;
  out['unlockSeen'] = us && typeof us === 'object' && typeof us.v === 'number' && us.p && typeof us.p === 'object' && !Array.isArray(us.p)
    ? { v: us.v, p: Object.fromEntries(Object.entries(us.p).filter(([, n]) => typeof n === 'number' && Number.isFinite(n)).slice(0, 60)) }
    : null;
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
