/**
 * What one setting looks like, everywhere it is shown (owner 2026-12-23, about the plain rows: "rework these parts of the
 * game because they are WAY too plain"): its own picture, its name and what it does, the control, and a small arrow that puts
 * it back. Choices that change how the game looks are cards with the real game on them (tools/settings_pictures.mjs).
 */
import { h, icon, item } from '../core/dom.ts';

/** 'name' is a menu icon, 'i:name' an item. */
const ART: Record<string, string> = {
  // controls
  preset: 'mouse', sens: 'target', toggleSprint: 'run', toggleSneak: 'i:boot', invertY: 'updown', tips: 'bulb', holdAttack: 'swords',
  // graphics
  quality: 'star', shadows: 'shade', glow: 'bulb', water: 'i:water-bucket', clouds: 'cloud', sunGlow: 'sun', waving: 'plant', smoothLight: 'corner', colour: 'palette', antiAlias: 'stairs', texSmooth: 'i:planks', soften: 'blur',
  fov: 'eye', viewBob: 'i:boot', fovFx: 'run', tilt: 'tilt', autoLower: 'gauge', renderScale: 'pixels', showFps: 'fps',
  // menus
  guiScale: 'resize', uiMotion: 'motion', screenFx: 'slide', btnFx: 'press', menuPoses: 'pose', accent: 'palette', menuCam: 'camera', menuTime: 'moon', pointer: 'press',
  // effects
  fxPack: 'spark', fxIntensity: 'fire', particles: 'dots', shake: 'shake', flashes: 'bolt', slowMo: 'clock', hitStop: 'pause', animWalk: 'run', animSwing: 'i:sword', animHit: 'hurt', itemSway: 'i:mace', itemLight: 'moon', hitPunch: 'hand', killShatter: 'pixels',
  // sound
  showTiers: 'crown', pvRegion: 'signal',
  volMaster: 'speaker', volCombat: 'swords', volSteps: 'i:boot', volUi: 'press', uiSound: 'keyboard', musicMenu: 'note', musicFight: 'note', volMusic: 'speaker', volFight: 'speaker',
  // the display
  oppHealthAt: 'heart', hudDamage: 'number', hudHitMarker: 'marker', hudCombo: 'combo', hudKeys: 'keycap', hudHealthNum: 'twenty', hudPing: 'signal', showArmor: 'i:chestplate-diamond', showCustomSkins: 'head', botChat: 'bot',
  itemSize: 'resize', itemX: 'leftright', itemY: 'updown', shieldLow: 'i:shield', hudOpacity: 'ghost', layout: 'picture',
  // people
  pvRequests: 'addfriend', pvMessages: 'chat', pvInvites: 'swords', pvWatch: 'eye', pvHidden: 'ghost', dnd: 'mute', ntInvites: 'horn', ntRequests: 'addfriend', ntOnline: 'people', ntChat: 'chat', ntEvents: 'calendar', ntItems: 'gift', benchWatch: 'camera', duelChat: 'chat', duelReact: 'smile',
  // access
  reducedMotion: 'motion', noFlash: 'bolt', colorblind: 'palette',
  // the crosshair and the style of the display, by what the row says
  Shape: 'target', Size: 'resize', Gap: 'leftright', Thickness: 'updown', Color: 'palette', Outline: 'corner', Solid: 'ghost', Movement: 'motion', 'Pointer color': 'palette',
};
export const GROUP_ART: Record<string, string> = {
  Quality: 'star', 'World and lighting': 'sun', 'Smooth edges': 'stairs', Camera: 'camera', Performance: 'gauge', Menus: 'list', Effects: 'spark', 'Characters and weapons': 'i:sword', Volume: 'speaker', Music: 'note', 'Menu sounds': 'keyboard',
  'What shows': 'eye', 'Items in your hands': 'hand', 'All of it': 'ghost', 'Who can reach you': 'people', 'Corner cards': 'bell', 'Custom lobbies': 'door', 'In a duel': 'swords', Keys: 'keycap', 'Hotbar order': 'chest', Colors: 'palette', 'Mouse pointer': 'press', 'Menu background': 'picture',
  Layout: 'picture', 'How you play': 'mouse', 'Seeing and moving': 'eye',
};
export const art = (name: string): HTMLElement => (name.startsWith('i:') ? item(name.slice(2), 'px ico') : icon(name));
export const artOf = (key: string, label = ''): string => ART[key] ?? ART[label] ?? (/heart/i.test(label) ? 'heart' : /colou?r/i.test(label) ? 'palette' : 'gear');

/** Settings whose choices are shown as pictures of the game (assets/set-<key>-<choice>.webp), and those shown as icons. */
export const PICS = new Set(['quality', 'shadows', 'water', 'clouds', 'colour', 'antiAlias', 'texSmooth', 'fxPack', 'oppHealthAt']);
export const CHOICE_ART: Record<string, Record<string, string>> = {
  preset: { mouse: 'mouse', trackpad: 'press' },
  uiSound: { standard: 'keyboard', soft: 'cloud', crisp: 'mouse', glass: 'crystal', wood: 'i:planks', pluck: 'note' },
  pvRequests: { all: 'people', none: 'none' }, pvMessages: { all: 'people', friends: 'addfriend', none: 'none' }, pvInvites: { all: 'people', friends: 'addfriend', none: 'none' }, pvWatch: { all: 'people', friends: 'addfriend', none: 'none' },
};

export interface RowParts { key?: string; tool?: string; label: string; help: string; control: HTMLElement; reset: HTMLElement; kind?: 'toggle' | 'range' | 'choice' | 'cards'; advanced?: boolean; pic?: string }
export function settingRow(o: RowParts): HTMLElement {
  return h('div', { class: `srow k-${o.kind ?? 'any'}`, 'data-key': o.key ?? null, 'data-tool': o.tool ?? null },
    h('span', { class: 'itile sico' }, art(o.pic ?? artOf(o.key ?? o.tool ?? '', o.label))),
    h('div', { class: 'st' }, h('b', null, o.label, o.advanced ? h('span', { class: 'adv' }, 'Advanced') : null), h('span', { class: 'help' }, o.help)),
    o.control, o.reset);
}
export const resetButton = (label: string): HTMLButtonElement => h('button', { class: 'reset', type: 'button', title: `Put ${label.toLowerCase()} back`, 'aria-label': `Reset ${label.toLowerCase()} to default` }, icon('undo')) as HTMLButtonElement;

/** A group of settings: its name with a picture, then its rows, two beside each other where there is room. */
export function settingGroup(name: string, ...rows: (Node | null)[]): HTMLElement {
  return h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, art(GROUP_ART[name] ?? 'gear')), name), h('div', { class: 'sgrid' }, ...rows));
}
