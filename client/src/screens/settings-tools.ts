/**
 * Settings tools for section 22 (HUD and controls): the HUD editor (drag, resize, recolor, fade and hide each part of
 * the duel display, with reset), the crosshair editor (shape, size, gap, thickness, color, outline, or drawn), hotbar order per
 * kit (rearrange only) and the settings code (export and import all settings as one line of text).
 * The data and its checks live in core/custom.ts; the HUD editor draws the real match HUD (game/hud.ts) with sample
 * values, so what you place is exactly what you get in a duel.
 */
import { h, btn, clear, toggle, item, slider, sliderValue } from '../core/dom.ts';
import { popup, toast } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import {
  CROSS_DEFAULT, CROSS_GRID, CROSS_READY, CROSS_SHAPES, HUD_COLORS, HUD_PARTS, cleanCross, cleanLayout, cleanOrder, crossCode, crossPixels, crossSvg, crossUses, decodeSettingsCode,
  encodeSettingsCode, orderOf, type Cross, type HudLayout, type HudPart, type HudPlace,
} from '../core/custom.ts';
import { Hud } from '../game/hud.ts';
import type { Who } from '../game/hosts.ts';
import { Duel } from '../../../shared/src/sim/duel.ts';
import { HOME_MAP, mapOf } from '../../../shared/src/world/maps.ts';
import { ITEMS, KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { botById } from '../../../shared/src/bot/roster.ts';
import { partStyles } from './hud-styles.ts';

/** What a drawn crosshair starts from: a small open cross with a dot. */
const OWN_START = crossCode(['', '', '', '.......#.......', '.......#.......', '.......#.......', '', '...###.#.###...', '', '.......#.......', '.......#.......', '.......#.......', '', '', '']
  .flatMap((r) => [...r.padEnd(CROSS_GRID, '.')].map((c) => c === '#')));

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One settings row in the panel's usual look: label and help, the control, a reset button. */
export function srow(label: string, help: string, control: HTMLElement, reset: (() => void) | null, key = '', isOn: () => boolean = () => !!reset): HTMLElement {
  const r = h('button', { class: 'btn ghost sm reset', type: 'button', title: `Reset ${label.toLowerCase()} to default` }, 'Reset');
  const show = () => { r.disabled = !isOn(); };
  show();
  // A slider moves without a redraw (that would end the drag), so its row looks again after every move.
  control.addEventListener('input', show);
  if (reset) r.addEventListener('click', () => {
    sound.ui('back');
    reset();
  });
  return h('div', { class: 'srow', 'data-tool': key || null }, h('div', { class: 'st' }, h('b', null, label), h('span', { class: 'help' }, help)), control, r);
}

export function rangeCtl(label: string, min: number, max: number, step: number, value: number, fmt: (v: number) => string, on: (v: number) => void, done?: () => void): HTMLElement {
  const out = sliderValue(value, min, max, step, fmt);
  const r = slider(min, max, step, value, label);
  r.addEventListener('input', () => {
    out.textContent = fmt(Number(r.value));
    on(Number(r.value));
  });
  if (done) r.addEventListener('change', done);
  return h('div', { class: 'rangew' }, r, out);
}

/** Colour swatches with "any colour"; '' is the part's own default. */
export function swatchCtl(label: string, value: string, def: string, on: (c: string) => void, colors: string[] = HUD_COLORS): HTMLElement {
  const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
  const add = (c: string, title: string) => {
    const b = h('button', { class: `sw${c === value ? ' on' : ''}${c === '' ? ' def' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(c === value), 'aria-label': title, title: c ? null : title, style: `background:#${c || def}` });
    b.addEventListener('click', () => on(c));
    sw.append(b);
  };
  add('', 'Default');
  for (const c of colors) if (c !== def) add(c, `#${c}`);
  const any = h('input', { type: 'color', class: 'anycolor', value: `#${value || def}`, 'aria-label': `${label}: any color`, title: 'Any color' });
  any.addEventListener('change', () => on(any.value.slice(1).toLowerCase()));
  sw.append(h('label', { class: 'anyw', title: 'Any color' }, any, h('span', { class: 'tiny' }, 'Any')));
  return sw;
}

// ---------------------------------------------------------------------------------------------- HUD editor

/** The HUD section of Settings: the layout editor's entry. */
export function hudTools(): HTMLElement {
  const box = h('div', { class: 'stools' });
  const draw = () => {
    clear(box);
    const changed = Object.keys(settings.s.hudLayout).length > 0;
    box.append(
      h('h3', { class: 'kh' }, 'Layout'),
      srow('Duel display', 'Drag each part where you want it; change its size, color and opacity, or hide it.',
        btn('Edit layout', { cls: 'sm', icon: 'gear', onClick: () => openHudEditor(draw) }),
        changed ? () => {
          settings.set('hudLayout', {});
          draw();
        } : null, 'layout'));
  };
  draw();
  return box;
}

/** The real match display with sample values: the editor's and the style preview's (hud-styles.ts). */
export function sampleHud(parent: HTMLElement, layout?: HudLayout): { hud: Hud; fill(o?: { charge?: number; myHealth?: number }): void; dispose(): void } {
  const named = botById('jinx');
  const me: Who = { nick: account.user?.nick ?? 'You', username: account.user?.username ?? '', skin: account.skin, gear: '', bot: false, connected: true };
  const opp: Who = { nick: named?.name ?? 'Jinx', username: 'jinx', skin: named?.skin ?? 's2', gear: named?.gear ?? '', bot: true, connected: true };
  const hud = new Hud(parent, { who: [me, opp], me: 0, opp: 1, crowd: false, team: false, mate: (i) => i === 0 }, true);
  if (layout) hud.editLayout = layout;
  hud.sample(opp);
  // A UHC Lite duel fills the hotbar, so every slot shows.
  const duel = new Duel(mapOf(HOME_MAP), 'uhc');
  duel.score[0] = 2;
  duel.score[1] = 1;
  duel.round = 4;
  const fill = (o: { charge?: number; myHealth?: number } = {}) => {
    hud.order = orderOf(settings.s.slotOrder, 'uhc');
    hud.update(duel, {
      myHealth: o.myHealth ?? 14, myAlive: true, charge: o.charge ?? 0.55, slot: 0, oppHealth: 11, ping: 38, oppPing: 0, hurt: false, myProtected: false,
      self: duel.players[0]!, them: duel.players[1]!, bow: null,
    });
  };
  fill();
  // A settings change rebuilds the HUD's hotbar (the game refills it every frame; here it is refilled once).
  const unsub = settings.on(() => fill());
  return { hud, fill, dispose: () => { unsub(); hud.dispose(); } };
}

/** Full-screen editor over the 3D view: the real match HUD with sample values, and a panel for the part picked. */
export function openHudEditor(onClose: () => void = () => {}): void {
  if (document.querySelector('.hudedit')) return;
  sound.ui('open');
  const wrap = h('div', { class: 'hudedit', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Edit the duel display', tabindex: '-1' });
  document.body.append(wrap);
  document.body.classList.add('hud-editing');
  let work: HudLayout = cleanLayout(settings.s.hudLayout);
  const sample = sampleHud(wrap, work), hud = sample.hud;
  hud.root.classList.add('editing');

  const guideV = h('div', { class: 'hguide v' });
  const guideH = h('div', { class: 'hguide h' });
  const panel = h('div', { class: 'hepanel card' });
  wrap.append(guideV, guideH, panel);
  let sel: HudPart = 'score';

  const placeOf = (id: HudPart): HudPlace => work[id] ?? {};
  /** Change the part on screen at once (saved by save()). */
  const set = (id: HudPart, p: HudPlace) => {
    work = { ...work, [id]: { ...placeOf(id), ...p } };
    hud.editLayout = work;
    hud.applyLayout();
  };
  const save = () => {
    keep();
    drawPanel();
  };
  /** Save without making the panel again: a slider in use stays the same slider, with its focus. */
  const keep = () => {
    work = cleanLayout(work);
    hud.editLayout = work;
    settings.set('hudLayout', work);
    hud.applyLayout();
    drawList();
  };
  const isHidden = (id: HudPart) => {
    const p = HUD_PARTS.find((x) => x.id === id)!;
    return p.setting ? !settings.s[p.setting] : !!placeOf(id).hide;
  };
  const select = (id: HudPart) => {
    sel = id;
    for (const p of HUD_PARTS) hud.partEl(p.id).classList.toggle('sel', p.id === id);
    drawPanel();
  };

  // Drag: the part follows the pointer, snaps to the screen's middle lines and stays on screen.
  let drag: { id: HudPart; px: number; py: number; cx: number; cy: number; w: number; h: number; moved: boolean } | null = null;
  hud.root.addEventListener('pointerdown', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-hud]');
    if (!el || e.button !== 0) return;
    e.preventDefault();
    const id = el.dataset['hud'] as HudPart;
    if (id !== sel) select(id);
    const r = el.getBoundingClientRect(), H = hud.root.getBoundingClientRect();
    drag = { id, px: e.clientX, py: e.clientY, cx: r.left + r.width / 2 - H.left, cy: r.top + r.height / 2 - H.top, w: r.width, h: r.height, moved: false };
    el.setPointerCapture(e.pointerId);
  });
  hud.root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const H = hud.root.getBoundingClientRect();
    const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    let cx = drag.cx + dx, cy = drag.cy + dy;
    const snapX = Math.abs(cx - H.width / 2) < 10, snapY = Math.abs(cy - H.height / 2) < 10;
    if (snapX) cx = H.width / 2;
    if (snapY) cy = H.height / 2;
    cx = clamp(cx, Math.min(drag.w / 2, H.width / 2), Math.max(H.width - drag.w / 2, H.width / 2));
    cy = clamp(cy, Math.min(drag.h / 2, H.height / 2), Math.max(H.height - drag.h / 2, H.height / 2));
    guideV.classList.toggle('on', snapX);
    guideH.classList.toggle('on', snapY);
    set(drag.id, { x: cx / H.width, y: cy / H.height });
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    guideV.classList.remove('on');
    guideH.classList.remove('on');
    if (moved) save();
  };
  hud.root.addEventListener('pointerup', endDrag);
  hud.root.addEventListener('pointercancel', endDrag);

  /** Arrow keys nudge the part picked (Shift: further); Esc closes. */
  const onKey = (e: KeyboardEvent) => {
    if (popup.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || (e.target instanceof HTMLInputElement && e.target.type === 'range')) return;
    e.preventDefault();
    const el = hud.partEl(sel);
    const r = el.getBoundingClientRect(), H = hud.root.getBoundingClientRect();
    const step = e.shiftKey ? 20 : 4;
    const cx = clamp(r.left + r.width / 2 - H.left + d[0]! * step, 0, H.width), cy = clamp(r.top + r.height / 2 - H.top + d[1]! * step, 0, H.height);
    set(sel, { x: cx / H.width, y: cy / H.height });
    save();
  };
  addEventListener('keydown', onKey, true);

  const list = h('div', { class: 'heparts', role: 'listbox', 'aria-label': 'Parts of the display' });
  const drawList = () => {
    clear(list);
    for (const q of HUD_PARTS) {
      const note = isHidden(q.id) ? 'Hidden' : Object.keys(placeOf(q.id)).length ? 'Changed' : '';
      const b = h('button', { type: 'button', class: `hepart${q.id === sel ? ' on' : ''}`, role: 'option', 'aria-selected': String(q.id === sel) },
        h('span', null, q.label), h('span', { class: 'tiny muted' }, note || '\u00a0'));
      b.addEventListener('click', () => select(q.id));
      list.append(b);
    }
  };
  const drawPanel = () => {
    clear(panel);
    drawList();
    const p = HUD_PARTS.find((x) => x.id === sel)!;
    const L = placeOf(sel);
    const ctl = h('div', { class: 'hectl' },
      h('div', { class: 'herow' }, h('span', null, 'Show'), toggle(!isHidden(sel), (v) => {
        if (p.setting) settings.set(p.setting, v);
        else set(sel, { hide: !v });
        save();
      }, `Show ${p.label.toLowerCase()}`)),
      h('div', { class: 'herow' }, h('span', null, 'Size'), rangeCtl('Size', 50, 200, 5, Math.round((L.s ?? 1) * 100), (v) => `${v}%`, (v) => set(sel, { s: v / 100 }), keep)),
      h('div', { class: 'herow' }, h('span', null, 'Opacity'), rangeCtl('Opacity', 15, 100, 5, Math.round((L.o ?? 1) * 100), (v) => `${v}%`, (v) => set(sel, { o: v / 100 }), keep)),
      p.color ? h('div', { class: 'herow col' }, h('span', null, 'Color'), swatchCtl(`${p.label} color`, L.c ?? '', p.color.def, (c) => {
        const next = { ...placeOf(sel) };
        if (c) next.c = c;
        else delete next.c;
        work = { ...work, [sel]: next };
        save();
      })) : null,
      ...partStyles(sel),
      h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
        btn('Put it back', {
          cls: 'ghost sm', onClick: () => {
            const next = { ...work };
            delete next[sel];
            work = next;
            if (p.setting) settings.set(p.setting, true);
            save();
          },
        })));
    panel.append(
      h('div', { class: 'row between', style: 'gap:8px' }, h('h2', null, 'Duel display'),
        btn('Other side', { cls: 'ghost sm', title: 'Move this panel to the other side', onClick: () => void panel.classList.toggle('left') })),
      h('p', { class: 'muted small' }, 'Drag any part to move it. Pick one to change it; arrow keys nudge it.'),
      list, h('h3', null, p.label), ctl,
      h('div', { class: 'row', style: 'gap:8px;margin-top:auto;justify-content:flex-end;flex-wrap:wrap' },
        btn('Reset everything', {
          cls: 'ghost sm', onClick: () => {
            work = {};
            settings.patch({ hudLayout: {}, hudPing: true, hudCombo: true });
            hud.editLayout = work;
            hud.applyLayout();
            drawPanel();
            toast('The duel display is back to the default.');
          },
        }),
        btn('Done', { cls: 'primary sm', key: 'Esc', onClick: () => close() })));
  };

  const close = () => {
    removeEventListener('keydown', onKey, true);
    sample.dispose();
    wrap.remove();
    document.body.classList.remove('hud-editing');
    sound.ui('close');
    onClose();
  };
  select('score');
  wrap.focus();
}

// ---------------------------------------------------------------------------------------------- crosshair

/** Ready-made crosshairs, every shape, its sliders, and the one you draw. */
export function crossTools(): HTMLElement {
  const box = h('div', { class: 'xtools' });
  let mine = false;
  const setC = (p: Partial<Cross>, redraw = false) => {
    mine = !redraw;
    settings.set('cross', cleanCross({ ...settings.s.cross, ...p }));
    mine = false;
    if (redraw) draw();
    else paint();
  };
  // Three backgrounds (sky, grass, stone) and a 3x close-up, to judge how it reads.
  const prev = h('div', { class: 'xprev', role: 'img', 'aria-label': 'Crosshair preview' });
  const paint = () => {
    // Every value went through cleanCross, so the markup holds only numbers and a checked hex colour.
    const svg = crossSvg(cleanCross(settings.s.cross));
    clear(prev);
    for (const bg of ['sky', 'grass', 'stone', 'zoom']) {
      const cell = h('div', { class: `xp ${bg}` });
      cell.innerHTML = svg;
      prev.append(cell);
    }
  };
  const draw = () => {
    clear(box);
    const c = cleanCross(settings.s.cross);
    const shapes = h('div', { class: 'seg xshapes', role: 'radiogroup', 'aria-label': 'Crosshair shape' });
    for (const s of CROSS_SHAPES) {
      const b = h('button', { type: 'button', class: c.shape === s.id ? 'on' : '', role: 'radio', 'aria-checked': String(c.shape === s.id), title: s.label, 'aria-label': s.label });
      b.innerHTML = crossSvg({ ...c, a: 1, shape: s.id, size: 16, gap: Math.min(c.gap, 3), thick: 2, px: c.px || OWN_START });
      b.addEventListener('click', () => {
        sound.ui('toggle');
        // An empty drawing would be no crosshair at all: start it from a small one.
        setC({ shape: s.id, ...(s.id === 'own' && !c.px ? { px: OWN_START, size: 30 } : {}) }, true);
      });
      shapes.append(b);
    }
    const ready = h('div', { class: 'xready', role: 'group', 'aria-label': 'Ready-made crosshairs' });
    for (const r of CROSS_READY) {
      const want = cleanCross({ ...CROSS_DEFAULT, ...r.c, color: c.color, a: c.a, outline: c.outline, px: c.px });
      const pic = h('span', { class: 'xp zoomless' });
      pic.innerHTML = crossSvg({ ...want, a: 1 });
      const on = JSON.stringify(want) === JSON.stringify(c);
      const b = h('button', { type: 'button', class: `hstile${on ? ' on' : ''}`, 'aria-pressed': String(on) }, pic, h('span', null, r.label));
      b.addEventListener('click', () => {
        sound.ui('toggle');
        setC(want, true);
      });
      ready.append(b);
    }
    const uses = crossUses(c.shape);
    paint();
    box.append(prev, ready,
      srow('Shape', 'Fourteen shapes; the last one you draw yourself.', shapes, c.shape !== CROSS_DEFAULT.shape ? () => setC({ shape: CROSS_DEFAULT.shape }, true) : null),
      c.shape === 'own' ? drawTool() : '',
      srow('Size', 'How wide the whole crosshair is.', rangeCtl('Size', 6, 40, 1, c.size, (v) => `${v} px`, (v) => setC({ size: v })), () => setC({ size: CROSS_DEFAULT.size }, true), '', () => settings.s.cross.size !== CROSS_DEFAULT.size),
      !uses.gap ? '' : srow('Gap', 'Empty space in the middle.', rangeCtl('Gap', 0, 12, 1, c.gap, (v) => `${v} px`, (v) => setC({ gap: v })), () => setC({ gap: CROSS_DEFAULT.gap }, true), '', () => settings.s.cross.gap !== CROSS_DEFAULT.gap),
      !uses.thick ? '' : srow('Thickness', 'How thick the lines are.', rangeCtl('Thickness', 1, 6, 1, c.thick, (v) => `${v} px`, (v) => setC({ thick: v })), () => setC({ thick: CROSS_DEFAULT.thick }, true), '', () => settings.s.cross.thick !== CROSS_DEFAULT.thick),
      srow('Color', 'Any color; the outline keeps it visible on bright and dark ground.', swatchCtl('Crosshair color', c.color === CROSS_DEFAULT.color ? '' : c.color, CROSS_DEFAULT.color, (v) => setC({ color: v || CROSS_DEFAULT.color }, true)),
        c.color !== CROSS_DEFAULT.color ? () => setC({ color: CROSS_DEFAULT.color }, true) : null),
      srow('Outline', 'A thin dark edge around it.', toggle(c.outline, (v) => setC({ outline: v }, true), 'Crosshair outline'), c.outline !== CROSS_DEFAULT.outline ? () => setC({ outline: CROSS_DEFAULT.outline }, true) : null),
      srow('Solid', 'Lower lets you see through it.', rangeCtl('Solid', 20, 100, 5, Math.round(c.a * 100), (v) => `${v}%`, (v) => setC({ a: v / 100 })), () => setC({ a: 1 }, true), '', () => settings.s.cross.a !== 1),
    );
    box.append(h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:6px' }, btn('Reset the crosshair', { cls: 'ghost sm', onClick: () => setC({ ...CROSS_DEFAULT }, true) })));
  };
  /** Draw your own: 15 x 15 pixels. Press and drag; the first pixel decides whether you draw or rub out. */
  const drawTool = (): HTMLElement => {
    const N = CROSS_GRID, S = 16;
    const cv = h('canvas', { width: String(N * S), height: String(N * S), tabindex: '0', role: 'application', 'aria-label': 'Draw your crosshair: arrow keys move, Space draws or rubs out' });
    const g = cv.getContext('2d')!;
    let on = crossPixels(settings.s.cross.px), mirror = true, ink: boolean | null = null, cx = 7, cy = 7, keys = false;
    const paintGrid = () => {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        g.fillStyle = on[y * N + x] ? `#${settings.s.cross.color}` : (x + y) % 2 ? '#262936' : '#20232e';
        g.fillRect(x * S, y * S, S, S);
      }
      // The pixel you aim with.
      g.strokeStyle = '#ffc93c';
      g.lineWidth = 2;
      g.strokeRect(7 * S + 1, 7 * S + 1, S - 2, S - 2);
      if (keys) {
        g.strokeStyle = '#fff';
        g.strokeRect(cx * S + 3, cy * S + 3, S - 6, S - 6);
      }
    };
    const put = (x: number, y: number, v: boolean) => {
      if (x < 0 || y < 0 || x >= N || y >= N) return;
      for (const [a, b] of mirror ? [[x, y], [N - 1 - x, y], [x, N - 1 - y], [N - 1 - x, N - 1 - y]] : [[x, y]]) on[b! * N + a!] = v;
      setC({ px: crossCode(on) });
      paintGrid();
    };
    const at = (e: PointerEvent): [number, number] => {
      const r = cv.getBoundingClientRect();
      return [Math.floor(((e.clientX - r.left) / r.width) * N), Math.floor(((e.clientY - r.top) / r.height) * N)];
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      cv.setPointerCapture(e.pointerId);
      const [x, y] = at(e);
      keys = false;
      ink = !on[y * N + x];
      put(x, y, ink);
    });
    cv.addEventListener('pointermove', (e) => ink !== null && put(...at(e), ink));
    for (const t of ['pointerup', 'pointercancel'] as const) cv.addEventListener(t, () => (ink = null));
    cv.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d && e.key !== ' ') return;
      e.preventDefault();
      keys = true;
      if (d) {
        cx = clamp(cx + d[0]!, 0, N - 1);
        cy = clamp(cy + d[1]!, 0, N - 1);
        paintGrid();
      } else put(cx, cy, !on[cy * N + cx]);
    });
    paintGrid();
    const redo = (next: boolean[]) => {
      on = next;
      setC({ px: crossCode(on) });
      paintGrid();
    };
    return h('div', { class: 'xdraw' }, cv, h('div', { class: 'col', style: 'gap:10px;flex:1;min-width:180px' },
      h('b', null, 'Draw it'), h('span', { class: 'small muted' }, 'Press and drag on the squares. Start on an empty one to draw, on a filled one to rub out. The gold square is where you aim.'),
      h('label', { class: 'row small', style: 'gap:10px' }, toggle(mirror, (v) => { mirror = v; }, 'Mirror'), h('span', null, 'Mirror all four corners')),
      h('div', { class: 'row wrap', style: 'gap:8px' },
        btn('Clear', { cls: 'ghost sm', onClick: () => redo(on.map(() => false)) }),
        btn('Start again', { cls: 'ghost sm', onClick: () => redo(crossPixels(OWN_START)) }))));
  };
  // A change from elsewhere (a settings code, another computer) redraws; this panel's own slider moves do not.
  const unsub = settings.on((_, ch) => {
    if (!box.isConnected) return void unsub();
    if (ch.includes('cross') && !mine) draw();
  });
  draw();
  return box;
}

// ---------------------------------------------------------------------------------------------- hotbar order

/** Hotbar order per kit (section 22): click two slots to swap them, or drag one onto another. */
export function slotOrderTools(): HTMLElement {
  const box = h('div', { class: 'stools' });
  let kit: KitId = isKit(settings.s.lastKit) ? settings.s.lastKit : 'sword';
  let pick = -1;
  const swap = (a: number, b: number) => {
    const o = [...orderOf(settings.s.slotOrder, kit)];
    [o[a], o[b]] = [o[b]!, o[a]!];
    const next = { ...settings.s.slotOrder };
    const c = cleanOrder(o);
    if (c) next[kit] = c;
    else delete next[kit];
    pick = -1;
    sound.ui('toggle');
    settings.set('slotOrder', next);
    draw();
  };
  const draw = () => {
    clear(box);
    const order = orderOf(settings.s.slotOrder, kit);
    const kd = KITS[kit];
    const kits = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Kit' });
    for (const id of Object.keys(KITS) as KitId[]) {
      const b = h('button', { type: 'button', class: id === kit ? 'on' : '', role: 'radio', 'aria-checked': String(id === kit) }, KITS[id].name);
      b.addEventListener('click', () => {
        kit = id;
        pick = -1;
        draw();
      });
      kits.append(b);
    }
    const row = h('div', { class: 'sorder', role: 'group', 'aria-label': `${kd.name} hotbar order` });
    order.forEach((k, i) => {
      const st = kd.hotbar[k] ?? null;
      const name = st ? ITEMS[st[0]].name : 'Empty';
      const b = h('button', { type: 'button', class: `slot sob${pick === i ? ' on' : ''}`, draggable: 'true', 'aria-label': `Slot ${i + 1}: ${name}${pick === i ? ', picked' : ''}`, title: name },
        h('span', { class: 'k' }, keyName(settings.s.keys[`slot${i + 1}` as 'slot1'])),
        st ? item(ITEMS[st[0]].sprite, 'px') : null,
        st && st[1] > 1 ? h('span', { class: 'n num' }, String(st[1])) : null);
      b.addEventListener('click', () => {
        if (pick < 0) {
          pick = i;
          sound.ui('click');
          draw();
        } else if (pick === i) {
          pick = -1;
          draw();
        } else swap(pick, i);
      });
      b.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', String(i)));
      b.addEventListener('dragover', (e) => e.preventDefault());
      b.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = Number(e.dataTransfer?.getData('text/plain'));
        if (Number.isInteger(from) && from !== i && from >= 0 && from < 6) swap(from, i);
      });
      row.append(b);
    });
    const custom = !!settings.s.slotOrder[kit];
    box.append(
      h('h3', { class: 'kh' }, 'Hotbar order'),
      h('p', { class: 'help small muted', style: 'margin:0 0 8px' }, 'Saved for each kit. Click two slots to swap them, or drag one onto another. Only the order changes: the items and their stats stay the same.'),
      kits,
      h('div', { class: 'row', style: 'gap:12px;margin-top:10px;align-items:center;flex-wrap:wrap' }, row,
        btn('Reset this kit', {
          cls: 'ghost sm', onClick: () => {
            const next = { ...settings.s.slotOrder };
            delete next[kit];
            settings.set('slotOrder', next);
            draw();
          },
        })));
    if (!custom) box.querySelector<HTMLButtonElement>('.sorder + .btn')?.setAttribute('disabled', '');
  };
  draw();
  return box;
}

// ---------------------------------------------------------------------------------------------- settings code

/** Export and import every setting as one line of text (section 22). Progress and records are not in it. */
export function openSettingsCode(): void {
  const out = h('textarea', { class: 'field codebox', readonly: '', rows: '3', spellcheck: 'false', 'aria-label': 'Your settings code' });
  const inp = h('textarea', { class: 'field codebox', rows: '3', spellcheck: 'false', placeholder: 'Paste a settings code here', 'aria-label': 'Paste a settings code' });
  const err = h('div', { class: 'tiny bad', role: 'alert' });
  out.value = 'Making your code';
  void encodeSettingsCode(settings.s as unknown as Record<string, unknown>).then((c) => (out.value = c));
  const copy = btn('Copy code', {
    cls: 'sm',
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(out.value);
        toast('Settings code copied.', 'good');
      } catch {
        out.focus();
        out.select();
        toast('The code is selected: press Ctrl+C to copy it.');
      }
    },
  });
  const body = h('div', { class: 'col', style: 'gap:10px' },
    h('p', { class: 'muted small', style: 'margin:0' }, 'One line of text holding your keys, controls, video, effects, sounds, HUD layout, crosshair, hotbar orders and look. Use it on another computer or account to get the same setup. Your progress and records are not in it.'),
    h('b', null, 'Your code'), out, h('div', { class: 'row' }, copy),
    h('b', null, 'Use a code'), inp, err);
  popup.show({
    title: 'Settings code', body, wide: true,
    actions: [
      { label: 'Close', cls: 'ghost' },
      {
        label: 'Use this code', cls: 'primary',
        run: async () => {
          if (!inp.value.trim()) {
            err.textContent = 'Paste a code first.';
            return false;
          }
          const r = await decodeSettingsCode(inp.value);
          if (!r.ok) {
            err.textContent = r.error;
            return false;
          }
          settings.importFrom(r.settings);
          toast('Settings loaded from the code.', 'good');
          return true;
        },
      },
    ],
  });
}
