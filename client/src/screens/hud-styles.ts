/**
 * Settings, HUD style (section 22: "HUD editor", "Crosshair editor"; owner 2026-12-10: "an INSANE customization of like
 * EVERYTHING in the game"): how each part of the in-game display looks. On top the real display (game/hud.ts) fights a
 * round by itself, then whole styles to start from, then a tile for every heart, hotbar, attack charge, hit marker,
 * damage number, combo and score, each drawn by the same code as in a match. The display editor (settings-tools.ts)
 * shows the same tiles for the part you pick there.
 */
import { h, btn, clear, item } from '../core/dom.ts';
import { settings, type Settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { CROSS_DEFAULT, cleanCross, cleanLayout, crossSvg, HUD_PARTS, type HudLayout, type HudPart } from '../core/custom.ts';
import {
  BAR_STYLES, CHARGE_STYLES, COMBO_STYLES, HEART_SHAPES, HUD_SETS, HUD_SIZE_MAX, HUD_SIZE_MIN, HUD_STYLE_DEFAULT, MARK_STYLES, NUM_MOVES, NUM_STYLES, POINTERS,
  SCORE_STYLES, SEL_STYLES, STYLE_COLORS, cleanHudStyle, type HudSet, type HudStyle, type Opt,
} from '../core/hud-style.ts';
import { comboParts, fillCharge, heartRow, markColor, markSvg, numberEl, numberMotion } from '../game/hud-art.ts';
import { pointerSvg } from '../core/pointer.ts';
import { ITEMS } from '../../../shared/src/config/game.ts';
import { crossTools, rangeCtl, sampleHud, srow, swatchCtl } from './settings-tools.ts';

const style = () => settings.s.hudStyle;
function setStyle(p: Partial<HudStyle>): void {
  settings.set('hudStyle', cleanHudStyle({ ...style(), ...p }));
}

type StyleKey = 'hearts' | 'bar' | 'sel' | 'charge' | 'mark' | 'num' | 'numMove' | 'combo' | 'score';
const LISTS: Record<StyleKey, { list: Opt[]; label: string }> = {
  hearts: { list: HEART_SHAPES, label: 'Heart shape' },
  bar: { list: BAR_STYLES, label: 'Hotbar' },
  sel: { list: SEL_STYLES, label: 'Held item frame' },
  charge: { list: CHARGE_STYLES, label: 'Attack charge' },
  mark: { list: MARK_STYLES, label: 'Hit marker' },
  num: { list: NUM_STYLES, label: 'Damage numbers' },
  numMove: { list: NUM_MOVES, label: 'How numbers move' },
  combo: { list: COMBO_STYLES, label: 'Combo counter' },
  score: { list: SCORE_STYLES, label: 'Score' },
};

/** The colour a display part has in the layout, as the CSS variable its parts read. */
const partColor = (id: HudPart): string => {
  const p = HUD_PARTS.find((x) => x.id === id)!, c = settings.s.hudLayout[id]?.c;
  return p.color && c ? `${p.color.v}:#${c}` : '';
};

/** A tiny piece of the real display showing one style; `st` is the whole style it belongs to. */
function mini(key: StyleKey, st: HudStyle): HTMLElement {
  const box = h('span', { class: 'hud hsmini', 'aria-hidden': 'true', 'data-bar': st.bar, 'data-sel': st.sel, 'data-combo': st.combo, 'data-score': st.score });
  const cross = () => {
    const x = h('span', { class: 'xh' });
    x.innerHTML = crossSvg({ ...cleanCross(settings.s.cross), size: 12 });
    return x;
  };
  switch (key) {
    case 'hearts': {
      const e = h('span', { class: 'hearts' });
      e.innerHTML = `<span class="hrow">${heartRow(5, 0, st.hearts, st.heartC, 4)}</span>`;
      box.append(e);
      break;
    }
    case 'bar': case 'sel': {
      const slot = (on: boolean, name: string) => h('span', { class: `slot${on ? ' on' : ''}` }, item(name));
      box.append(h('span', { class: 'bar6', style: partColor('hotbar') }, slot(true, ITEMS.diamond_sword.sprite), slot(false, ITEMS.golden_apple.sprite)));
      box.classList.add('dark');
      break;
    }
    case 'charge': {
      const e = h('span', { class: 'charge', style: `${partColor('charge')};--c:.65` });
      fillCharge(e, st.charge);
      box.append(...(st.charge === 'hotbar' ? [] : [cross()]), e);
      break;
    }
    case 'mark': {
      const e = h('span', { class: 'hitm', style: `--ms:${Math.min(1.4, st.markS)}` });
      e.innerHTML = markSvg(st.mark, markColor(st, false));
      box.append(cross(), e);
      break;
    }
    case 'num': case 'numMove': box.append(numberEl({ ...st, numS: 1 }, 4.5, 'crit')); break;
    case 'combo': box.append(h('span', { class: 'combo', style: partColor('combo') }, ...comboParts(st.combo, 4))); break;
    case 'score':
      box.append(h('span', { class: 'score', style: `${partColor('score')};${partColor('target')}` },
        h('div', { class: 'you' }, h('span', { class: 'pts num' }, '2')),
        h('div', { class: 'mid' }, h('span', { class: 'rt' }, 'Round 4'), h('span', { class: 'pips' }, h('i', { class: 'b' }), h('i', { class: 'b' }), h('i'), h('span', { class: 'gap' }), h('i', { class: 'r' }), h('i'), h('i'))),
        h('div', { class: 'them' }, h('span', { class: 'pts num' }, '1'))));
  }
  return box;
}

/** Runs `f` again whenever one of these settings changes, for as long as `el` is on the page. */
function follow(el: HTMLElement, keys: (keyof Settings)[], f: () => void): void {
  let was = false;
  const unsub = settings.on((_, ch) => {
    if (el.isConnected) was = true;
    else if (was) return void unsub();
    if (keys.some((k) => ch.includes(k))) f();
  });
  f();
}

/** One tile per style of a part. The tiles stay the same buttons (and keep their focus); their pictures follow your colours. */
export function styleTiles(key: StyleKey): HTMLElement {
  const box = h('div', { class: 'hstiles', role: 'radiogroup', 'aria-label': LISTS[key].label, 'data-style': key });
  const tiles = LISTS[key].list.map((o) => {
    const pic = h('span');
    const b = h('button', { class: 'hstile', type: 'button', role: 'radio', 'data-id': o.id }, pic, h('span', null, o.label));
    b.addEventListener('click', () => {
      sound.ui('toggle');
      setStyle({ [key]: o.id });
    });
    box.append(b);
    return { o, b, pic };
  });
  follow(box, ['hudStyle', 'hudLayout', 'cross', 'gear'], () => {
    for (const { o, b, pic } of tiles) {
      const on = style()[key] === o.id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      pic.replaceChildren(mini(key, { ...style(), [key]: o.id }));
    }
  });
  return box;
}

/** The tiles that belong to a part of the display editor. */
export function partStyles(id: HudPart): HTMLElement[] {
  const keys: Partial<Record<HudPart, StyleKey[]>> = { hearts: ['hearts'], hotbar: ['bar', 'sel'], charge: ['charge'], combo: ['combo'], score: ['score'] };
  return (keys[id] ?? []).map((k) => h('div', { class: 'herow col' }, h('span', null, LISTS[k].label), styleTiles(k)));
}

type ColorKey = 'heartC' | 'oppC' | 'markC' | 'markCrit' | 'numC' | 'numCrit' | 'numThem';
/** A colour row. `own`: the part's own colour, or '' where the first swatch follows something else. */
function colorRow(key: ColorKey, label: string, help: string, own: () => string): HTMLElement {
  const box = h('div');
  follow(box, ['hudStyle'], () => {
    const v = style()[key];
    box.replaceChildren(srow(label, help, swatchCtl(label, v, own(), (c) => { sound.ui('toggle'); setStyle({ [key]: c }); }, STYLE_COLORS), v ? () => setStyle({ [key]: '' }) : null, key));
  });
  return box;
}

/** A colour that lives in the layout (the same one the display editor changes). */
function layoutColorRow(id: HudPart, label: string, help: string): HTMLElement {
  const box = h('div'), def = HUD_PARTS.find((p) => p.id === id)!.color!.def;
  follow(box, ['hudLayout'], () => {
    const v = settings.s.hudLayout[id]?.c ?? '';
    const set = (c: string) => {
      const next = { ...settings.s.hudLayout[id] };
      if (c) next.c = c;
      else delete next.c;
      settings.set('hudLayout', cleanLayout({ ...settings.s.hudLayout, [id]: next }));
    };
    box.replaceChildren(srow(label, help, swatchCtl(label, v, def, (c) => { sound.ui('toggle'); set(c); }), v ? () => set('') : null, `layout-${id}`));
  });
  return box;
}

function sizeRow(key: 'markS' | 'numS', label: string, help: string): HTMLElement {
  const box = h('div');
  const draw = () => box.replaceChildren(srow(label, help,
    rangeCtl(label, HUD_SIZE_MIN * 100, HUD_SIZE_MAX * 100, 5, Math.round(style()[key] * 100), (v) => `${v}%`, (v) => setStyle({ [key]: v / 100 })),
    () => { setStyle({ [key]: 1 }); draw(); }, key, () => style()[key] !== 1));
  draw();
  return box;
}

/** Put a whole style on: its parts, their colours and the crosshair. Where each part sits stays yours. */
export function applySet(s: HudSet): void {
  const layout: HudLayout = { ...settings.s.hudLayout };
  for (const id of ['hotbar', 'charge', 'combo'] as const) {
    const next = { ...layout[id] };
    delete next.c;
    if (s.colors?.[id]) next.c = s.colors[id]!;
    layout[id] = next;
  }
  settings.patch({
    hudStyle: cleanHudStyle({ ...HUD_STYLE_DEFAULT, ...s.style }), hudLayout: cleanLayout(layout),
    cross: cleanCross({ ...CROSS_DEFAULT, ...s.cross, px: settings.s.cross.px }),
  });
}
const isSet = (s: HudSet) => JSON.stringify(style()) === JSON.stringify(cleanHudStyle({ ...HUD_STYLE_DEFAULT, ...s.style }));

/** Whole styles to start from. */
export function setTiles(): HTMLElement {
  const box = h('div', { class: 'hstiles', role: 'group', 'aria-label': 'Ready-made styles', 'data-style': 'set' });
  const tiles = HUD_SETS.map((s) => {
    const st = cleanHudStyle({ ...HUD_STYLE_DEFAULT, ...s.style });
    const pic = mini('bar', st);
    pic.classList.remove('dark');
    const bar = pic.querySelector<HTMLElement>('.bar6')!;
    if (s.colors?.hotbar) bar.style.setProperty('--hc', `#${s.colors.hotbar}`);
    else bar.style.removeProperty('--hc');
    const hearts = h('span', { class: 'hearts', style: 'top:10px' });
    hearts.innerHTML = `<span class="hrow">${heartRow(6, 0, st.hearts, st.heartC, 3)}</span>`;
    bar.style.top = '39px';
    pic.append(hearts);
    const b = h('button', { class: 'hstile', type: 'button', 'data-id': s.id }, pic, h('span', null, s.label));
    b.addEventListener('click', () => {
      sound.ui('toggle');
      applySet(s);
    });
    box.append(b);
    return { s, b };
  });
  follow(box, ['hudStyle'], () => {
    for (const { s, b } of tiles) {
      b.classList.toggle('on', isSet(s));
      b.setAttribute('aria-pressed', String(isSet(s)));
    }
  });
  return box;
}

/**
 * The real display with sample numbers, landing a hit every second and a half: the charge fills, the hit marker, the
 * number and the combo show in your styles. Reduce motion shows one still moment.
 */
export function stylePreview(): HTMLElement {
  const nums = h('div', { class: 'nums' });
  const box = h('div', { class: 'hsprev', role: 'img', 'aria-label': 'Preview of the in-game display' });
  const s = sampleHud(box);
  box.append(nums);
  s.hud.root.classList.remove('sample');
  const flying: { el: HTMLElement; at: number; dx: number; x: number; y: number; hold: boolean }[] = [];
  let hits = 0, at = performance.now(), health = 14, was = false;
  const hit = (hold = false) => {
    hits = hits >= 5 ? 1 : hits + 1;
    const crit = hits % 3 === 0;
    s.hud.hitMarker(crit);
    s.hud.combo(Math.max(2, hits));
    const spawn = (dmg: number, who: 'mine' | 'crit' | 'them', x: number, y: number) => {
      const el = numberEl(style(), dmg, who);
      nums.append(el);
      flying.push({ el, at: performance.now(), dx: (Math.random() - 0.5) * 40, x, y, hold });
    };
    spawn(crit ? 7.5 : 5, crit ? 'crit' : 'mine', 0.5, 0.36);
    if (hits % 2 === 0) spawn(3, 'them', 0.4, 0.52);
    health = health <= 5 ? 20 : health - 3;
  };
  const place = (f: (typeof flying)[number], t: number) => {
    const m = numberMotion(style().numMove, t, f.dx);
    f.el.style.transform = `translate(${(box.clientWidth * f.x + m.x).toFixed(1)}px, ${(box.clientHeight * f.y + m.y - m.up * 90).toFixed(1)}px) translate(-50%, -50%) scale(${m.s.toFixed(2)})`;
    f.el.style.opacity = m.o.toFixed(2);
  };
  // A lower preview (a small window, bigger menus) shows the same display smaller, not squeezed together.
  const fit = () => {
    const g = String(Math.min(1, box.clientHeight / 300));
    if (s.hud.root.style.getPropertyValue('--gui') !== g) s.hud.root.style.setProperty('--gui', g);
  };
  const frame = () => {
    if (!box.isConnected) {
      if (was) {
        s.dispose();
        return;
      }
    } else was = true;
    fit();
    const now = performance.now(), still = settings.s.reducedMotion;
    if (still) {
      if (!flying.some((f) => f.hold)) {
        for (const f of flying.splice(0)) f.el.remove();
        hit(true);
      }
      for (const f of flying) place(f, 0.3);
      s.fill({ charge: 0.6, myHealth: 14 });
      setTimeout(frame, 400);
      return;
    }
    const t = (now - at) / 1000;
    if (t > 1.5) {
      at = now;
      hit();
    }
    s.fill({ charge: Math.min(1, t / 1.25), myHealth: health });
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]!, life = (now - f.at) / 1000;
      if (life > 0.9 || f.hold) {
        f.el.remove();
        flying.splice(i, 1);
      } else place(f, life);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // A changed number style shows at once, not with the next hit.
  const unsub = settings.on((_, ch) => {
    if (was && !box.isConnected) return void unsub();
    if (!ch.includes('hudStyle')) return;
    for (const f of flying.splice(0)) f.el.remove();
    if (!settings.s.reducedMotion) at = Math.min(at, performance.now() - 1200);
  });
  return box;
}

/** The HUD style tab. */
export function hudStyleTools(): HTMLElement {
  const kh = (t: string) => h('h3', { class: 'kh' }, t);
  return h('div', { class: 'hstools' },
    stylePreview(),
    kh('Whole styles'), setTiles(),
    kh('Hearts'), styleTiles('hearts'),
    colorRow('heartC', 'Your hearts', 'Any color. Golden hearts from apples stay gold, or turn blue if yours are gold.', () => 'f0303f'),
    colorRow('oppC', "Opponent's hearts", 'The first one is the same as yours.', () => style().heartC || 'f0303f'),
    kh('Hotbar'), styleTiles('bar'),
    h('p', { class: 'small muted', style: 'margin:2px 0 6px' }, 'Frame round the item you hold'), styleTiles('sel'),
    layoutColorRow('hotbar', 'Frame color', 'The frame round the item you hold.'),
    kh('Attack charge'), styleTiles('charge'),
    layoutColorRow('charge', 'Charge color', 'It turns gold when a critical or sprint hit is ready.'),
    kh('Crosshair'), crossTools(),
    kh('Hit marker'), styleTiles('mark'),
    colorRow('markC', 'Hit color', 'When a normal hit lands.', () => 'ffffff'),
    colorRow('markCrit', 'Critical hit color', 'When a critical hit lands.', () => 'ffc93c'),
    sizeRow('markS', 'Marker size', 'Its middle always stays open.'),
    kh('Damage numbers'), styleTiles('num'), moveRow(),
    colorRow('numC', 'Your hits', 'Numbers for the damage you do.', () => 'ffffff'),
    colorRow('numCrit', 'Your critical hits', 'Numbers for your critical hits.', () => 'ffc93c'),
    colorRow('numThem', 'Hits on you', 'Numbers for the damage you take.', () => 'ffb3b5'),
    sizeRow('numS', 'Number size', 'How big they are.'),
    kh('Combo counter'), styleTiles('combo'),
    layoutColorRow('combo', 'Combo color', 'The number and what is round it.'),
    kh('Score'), styleTiles('score'),
    h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:10px' }, btn('Reset every style', { cls: 'ghost sm', onClick: () => applySet(HUD_SETS[0]!) })));
}

function moveRow(): HTMLElement {
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'How numbers move' });
  const bs = NUM_MOVES.map((o) => {
    const b = h('button', { type: 'button', role: 'radio' }, o.label);
    b.addEventListener('click', () => {
      sound.ui('toggle');
      setStyle({ numMove: o.id });
    });
    seg.append(b);
    return { o, b };
  });
  const box = srow('Movement', 'How a number moves after the hit.', seg, () => setStyle({ numMove: 'drift' }), 'numMove', () => style().numMove !== 'drift');
  follow(box, ['hudStyle'], () => {
    for (const { o, b } of bs) {
      b.classList.toggle('on', style().numMove === o.id);
      b.setAttribute('aria-checked', String(style().numMove === o.id));
    }
    box.querySelector<HTMLButtonElement>('.reset')!.disabled = style().numMove === 'drift';
  });
  return box;
}

/** The mouse pointer in the menus (Settings, Menus and colours). */
export function pointerTools(): HTMLElement {
  const box = h('div', { class: 'looktool' });
  const tiles = h('div', { class: 'hstiles', role: 'radiogroup', 'aria-label': 'Mouse pointer', 'data-style': 'pointer' });
  const list = POINTERS.map((o) => {
    const pic = h('span', { class: 'ptpic' });
    const b = h('button', { class: 'hstile pttile', type: 'button', role: 'radio', 'data-id': o.id }, pic, h('span', null, o.label));
    b.addEventListener('click', () => {
      sound.ui('toggle');
      settings.set('pointer', o.id);
    });
    tiles.append(b);
    return { o, b, pic };
  });
  const color = h('div');
  box.append(tiles, color);
  follow(box, ['pointer', 'pointerC'], () => {
    for (const { o, b, pic } of list) {
      const on = settings.s.pointer === o.id, p = pointerSvg(o.id, settings.s.pointerC);
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      if (p) pic.innerHTML = p.svg;
      else pic.textContent = 'As it is';
    }
    clear(color);
    if (settings.s.pointer !== 'system') color.append(srow('Pointer color', 'Its outline turns gold over anything you can click.',
      swatchCtl('Pointer color', settings.s.pointerC, 'ffffff', (c) => { sound.ui('toggle'); settings.set('pointerC', c); }, STYLE_COLORS), settings.s.pointerC ? () => settings.set('pointerC', '') : null, 'pointerC'));
  });
  return box;
}
