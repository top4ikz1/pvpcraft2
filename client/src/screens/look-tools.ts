/**
 * The accent colour and the menu background, in Settings > Menus and colours (owner 2026-12-15: "make the
 * customization more organized ... its very hard to find where to edit the look of the game"). They used to sit at
 * the end of Customize > Profile, among the banner and badges; everything about how the game looks is now in
 * Settings, one tab per thing, and Customize is about your character and what you wear.
 */
import { h, btn } from '../core/dom.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { themeColors } from '../core/theme.ts';
import { mapInfo } from '../game/map-info.ts';
import { ACCENTS, MENU_TIMES, type MenuTime } from '../core/custom.ts';
import { ARENAS } from '../../../shared/src/world/maps.ts';
import type { Settings } from '../core/settings.ts';

/** A settings row in the same shape as the others: name and explanation, the control, its own reset. */
function lookRow(name: string, help: string, control: HTMLElement, keys: (keyof Settings)[], isDefault: boolean): HTMLElement {
  const reset = h('button', { class: 'btn ghost sm reset', type: 'button', title: `Reset ${name.toLowerCase()} to default` }, 'Reset');
  if (isDefault) reset.setAttribute('disabled', '');
  reset.addEventListener('click', () => {
    sound.ui('back');
    settings.reset(keys);
  });
  return h('div', { class: 'srow' }, h('div', { class: 'st' }, h('b', null, name), h('span', { class: 'help' }, help)), control, reset);
}

/** Accent swatches, any colour, and a preview. Redraws itself when the colour changes. */
export function accentTools(): HTMLElement {
  const box = h('div', { class: 'looktool' });
  const draw = () => {
    box.replaceChildren();
    const cur = settings.s.accent;
    const t = themeColors(cur);
    const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Accent colour' });
    for (const c of ACCENTS) {
      const b = h('button', { class: `sw${c === cur ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(c === cur), 'aria-label': `#${c}`, style: `background:#${c}` });
      b.addEventListener('click', () => set(c));
      sw.append(b);
    }
    const any = h('input', { type: 'color', class: 'anycolor', value: `#${cur}`, 'aria-label': 'Accent: any colour', title: 'Any colour' });
    any.addEventListener('change', () => set(any.value.slice(1).toLowerCase()));
    sw.append(h('label', { class: 'anyw', title: 'Any colour' }, any, h('span', { class: 'tiny' }, 'Any')));
    box.append(
      lookRow('Accent colour', 'Buttons, tabs, sliders, outlines and highlights all use it. A dark colour is lifted until it reads well.', sw, ['accent'], cur === '4c8dff'),
      t.accent !== cur ? h('p', { class: 'small', role: 'status' }, 'Shown as ', h('span', { class: 'acc-chip', style: `background:#${t.accent}` }), ` #${t.accent}, lifted from #${cur} so it stays readable.`) : '',
      h('div', { class: 'acc-prev', 'aria-label': 'Preview' }, btn('Play', { cls: 'primary sm' }), btn('Second', { cls: 'sm' }), h('span', { class: 'pill blue' }, 'Selected'), h('span', { class: 'acc-text' }, 'Highlighted text'),
        h('div', { class: 'grow' })));
  };
  const set = (c: string) => {
    if (c === settings.s.accent) return;
    sound.ui('toggle');
    settings.set('accent', c);
  };
  const unsub = settings.on((_, ch) => {
    if (!box.isConnected) return unsub();
    if (ch.includes('accent')) draw();
  });
  draw();
  return box;
}

/** The arena behind the menus and its time of day. */
export function menuBackgroundTools(): HTMLElement {
  const box = h('div', { class: 'looktool' });
  const draw = () => {
    box.replaceChildren();
    const maps = h('div', { class: 'mbg-maps', role: 'radiogroup', 'aria-label': 'Arena behind the menus' });
    for (const id of ARENAS) {
      const m = mapInfo(id);
      const on = settings.s.menuMap === id;
      const b = h('button', { class: `mbg${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on) },
        h('img', { src: m.img, alt: '', loading: 'lazy' }), h('span', { class: 'nm' }, m.name), h('span', { class: 'tiny muted' }, m.theme));
      b.addEventListener('click', () => {
        sound.ui('toggle');
        settings.set('menuMap', id);
      });
      maps.append(b);
    }
    const time = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Time of day' });
    for (const x of MENU_TIMES) {
      const on = settings.s.menuTime === x.id;
      const b = h('button', { type: 'button', class: on ? 'on' : '', role: 'radio', 'aria-checked': String(on) }, x.label);
      b.addEventListener('click', () => {
        sound.ui('toggle');
        settings.set('menuTime', x.id as MenuTime);
      });
      time.append(b);
    }
    box.append(
      lookRow('Time of day', 'Of the arena behind the menus. The neon cities are always at night; matches are played in daylight.', time, ['menuTime'], settings.s.menuTime === 'day'),
      h('p', { class: 'small muted' }, 'Pick the arena behind the menus. It changes behind this screen as you pick.'),
      maps);
  };
  const unsub = settings.on((_, ch) => {
    if (!box.isConnected) return unsub();
    if (ch.includes('menuMap') || ch.includes('menuTime')) draw();
  });
  draw();
  return box;
}
