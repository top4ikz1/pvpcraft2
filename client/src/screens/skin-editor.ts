/**
 * The skin editor (spec section 22: "an in-game pixel skin editor, 64x64 skin upload"), rebuilt 2026-12-22 for "make
 * the skin editor better because its really hard to edit ur skin". You paint straight on your character in 3D, or on
 * the sides of one body part shown big next to it; both show what a click will do before you click. Ready-made colors
 * and shades, a mirror that does both arms, legs and cheeks at once, fills that understand speckled cloth, and undo.
 * Saving sends the skin to the server, which checks every pixel and keeps a clean copy.
 */
import * as THREE from 'three';
import { h, btn, clear, icon } from '../core/dom.ts';
import { register, nav, toast, popup } from '../core/ui.ts';
import { api, getToken } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { SWATCH } from '../core/swatches.ts';
import { lobby } from '../net/lobby.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { skinStudio, type Focus, type Layer, type Rect, type SkinStudio } from '../game/skin-studio.ts';
import { LOCAL_UPLOAD, dropSkinCache, figureUrl, setLocalSkin, skinEntry } from '../game/skin-art.ts';
import { PREMADE_IDS, appearanceOf, encodeAppearance } from '../../../shared/src/cosmetics/look.ts';
import { cosItem, isUnlocked } from '../../../shared/src/cosmetics/catalog.ts';
import { makeSkinSafe } from '../../../shared/src/cosmetics/skin.ts';
import {
  alike, brushRect, colorAt, faceAt, fillPixels, findFace, fromHex, paint, rectPixels, shade, skinFaces, solid, speckle, toHex, twinPixel,
  type Area, type Face, type Part, type Px, type Side,
} from '../../../shared/src/cosmetics/skin-edit.ts';

export function openSkinEditor(o: { start?: string; upload?: boolean; onSaved?: (code: string) => void } = {}): void {
  nav.go('skineditor', { upload: !!o.upload });
}

type Tool = 'pencil' | 'fill' | 'light' | 'dark' | 'pick' | 'erase';
type Tab = Exclude<Focus, 'all'> | 'sheet';

const TOOLS: { id: Tool; name: string; icon: string; key: string; tip: string }[] = [
  { id: 'pencil', name: 'Pencil', icon: 'pencil', key: 'B', tip: 'Paint with your color' },
  { id: 'fill', name: 'Fill', icon: 'bucket', key: 'G', tip: 'Color a whole area in one click' },
  { id: 'light', name: 'Lighter', icon: 'sun', key: 'L', tip: 'Make pixels a little lighter' },
  { id: 'dark', name: 'Darker', icon: 'moon', key: 'D', tip: 'Make pixels a little darker, for shadows and folds' },
  { id: 'pick', name: 'Pick color', icon: 'dropper', key: 'I', tip: 'Take a color from the skin' },
  { id: 'erase', name: 'Eraser', icon: 'eraser', key: 'X', tip: 'Remove hair, jacket or sleeve pixels of the top layer' },
];
const AREAS: [Area, string, string][] = [
  ['touching', 'Touching', 'The pixels of the same color next to each other'],
  ['side', 'Whole side', 'This side of the body part'],
  ['part', 'Whole part', 'Every side of the head, body, arm or leg'],
  ['everywhere', 'Everywhere', 'Every pixel of that color on the skin'],
];
const LAYERS: [Layer, string, string][] = [
  ['see', 'What I see', 'Paints whatever you point at: skin, hair or clothes.'],
  ['skin', 'Skin', 'Hides the top layer and paints the skin under it.'],
  ['top', 'Top layer', 'Adds hair, a jacket or sleeves that stick out a little. The eraser removes them.'],
];
const TABS: [Tab, string][] = [['head', 'Head'], ['body', 'Body'], ['arms', 'Arms'], ['legs', 'Legs'], ['sheet', 'Whole skin']];
const PART_NAME: Record<Part, string> = { head: 'Head', body: 'Body', rarm: 'Right arm', larm: 'Left arm', rleg: 'Right leg', lleg: 'Left leg' };
const PART_TAB: Record<Part, Tab> = { head: 'head', body: 'body', rarm: 'arms', larm: 'arms', rleg: 'legs', lleg: 'legs' };
/** Where the character turns to when a side is painted in the big view (degrees; tilt from above). */
const TURN: Record<Side, [number, number]> = { front: [-20, 6], left: [70, 6], back: [160, 6], right: [-70, 6], top: [-20, 62], bottom: [-20, -62] };
const PALETTE: [string, string[]][] = [
  ['Skin', ['fbe4d0', ...SWATCH.skin.filter((_, i) => i % 2 === 0), 'a8714a', '4a2a1a']],
  ['Hair', ['15110e', '3a2414', '5a3a22', '8f5a2e', 'c4642c', 'e3b347', 'f0ead8', 'a01e1e']],
  ['Clothes', ['f4f6fa', '9aa3b5', '4a5163', '1c1f2a', 'e0403c', 'f0802c', 'f6c53b', '7ecb3a', '2f8f4e', '2bb8b0', '3a8bff', '2a4bb8', '7a3fd0', 'd84fc0', 'ff8fb8', '6b4526']],
];

function sideName(part: Part, side: Side): string {
  if (part === 'head' || part === 'body') return { front: 'Front', back: 'Back', right: 'Right side', left: 'Left side', top: 'Top', bottom: 'Bottom' }[side];
  if (side === 'top') return part.endsWith('arm') ? 'Shoulder' : 'Top';
  if (side === 'bottom') return part.endsWith('arm') ? 'Hand' : 'Foot';
  if (side === 'front' || side === 'back') return side === 'front' ? 'Front' : 'Back';
  return (part[0] === 'r') === (side === 'right') ? 'Outside' : 'Inside';
}

/** A drawing left without saving comes back the next time the editor opens (until the page closes). */
let draft: { px: Uint8ClampedArray; slim: boolean } | null = null;
/** Kept while the page is open, so leaving and coming back does not reset the tools. */
const keep = { color: '#3a8bff', size: 1, area: 'touching' as Area, mirror: true, speckled: false, shading: true, recent: [] as string[] };

/** One side of a part in the big view: where it is drawn, in window pixels inside the board. */
interface Spot { f: Face; x: number; y: number }

register({
  id: 'skineditor',
  title: 'Skin editor',
  icon: 'tunic',
  layout: 'menu',
  nav: 'customize',
  auth: true,
  render(ctx) {
    void showMenuWorld();
    const start = appearanceOf(account.skin);
    let slim = draft ? draft.slim : start.look.arms !== 'classic';
    // Start from an unsaved drawing, or from what you wear now (your parts look, or your custom skin once loaded).
    const px = draft ? new Uint8ClampedArray(draft.px) : new Uint8ClampedArray(skinEntry(account.skin).canvas.getContext('2d')!.getImageData(0, 0, 64, 64).data);
    if (draft) queueMicrotask(() => toast('Your unsaved drawing is back.'));
    draft = null;
    let faces = skinFaces(slim);
    let tool: Tool = 'pencil';
    let before: Tool = 'pencil'; // the tool to go back to after picking a color
    let layer: Layer = 'see';
    let tab: Tab = 'head';
    const hidden = new Set<Part>();
    const history: { px: Uint8ClampedArray; slim: boolean }[] = [];
    const future: typeof history = [];
    let dirty = false;
    ctx.cleanup(() => {
      if (dirty) draft = { px: new Uint8ClampedArray(px), slim };
    });

    // ---------------------------------------------------------------- the texture the 3D character shows
    const texCanvas = h('canvas', { width: 64, height: 64 });
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    ctx.cleanup(() => tex.dispose());

    // ---------------------------------------------------------------- layout
    const bar = h('div', { class: 'card solid sked-bar', role: 'toolbar', 'aria-label': 'Painting tools' });
    const stage = h('div', { class: 'sked-stage', 'aria-label': 'Your character. Click or drag on it to paint, drag beside it to turn.' });
    const under = h('div', { class: 'sked-under' });
    const tabsEl = h('div', { class: 'sked-tabs', role: 'tablist', 'aria-label': 'Body part' });
    const board = h('canvas', { class: 'sked-board', 'aria-label': 'The sides of this body part. Click or drag to paint.' });
    const labels = h('div', { class: 'sked-labels', 'aria-hidden': 'true' });
    const boardBox = h('div', { class: 'sked-boardbox' }, board, labels);
    const where = h('div', { class: 'sked-where' });
    const colors = h('div', { class: 'sked-colors' });
    const fileIn = h('input', { type: 'file', accept: 'image/png', hidden: true, 'aria-label': 'Skin file' });
    const saveBtn = btn('Save and wear', { cls: 'primary', onClick: () => saveSkin() });
    ctx.root.append(h('div', { class: 'sked' }, bar,
      h('div', { class: 'card solid sked-3d' }, stage, under),
      h('div', { class: 'card solid sked-big' }, tabsEl, boardBox, where),
      h('div', { class: 'card solid sked-right' }, colors,
        h('div', { class: 'sked-file' }, saveBtn,
          btn('Upload a file', { cls: 'sm', title: 'A 64 by 64 pixel PNG skin', onClick: () => fileIn.click() }),
          btn('Start from', { cls: 'sm', title: 'Your look, a ready-made skin, or a blank one', onClick: () => startFrom() })),
        fileIn)));

    let studio: SkinStudio | null = null;
    queueMicrotask(() => {
      if (ctx.gone) return;
      studio = skinStudio(stage);
      show();
    });
    ctx.cleanup(() => studio?.dispose());

    // ---------------------------------------------------------------- what the tools do
    const other = (f: Face, x: number, y: number, top: boolean): Px => {
      const g = findFace(faces, f.part, f.side, top);
      return [g.x + x - f.x, g.y + y - f.y];
    };
    /** With "What I see": the outer pixel where there is one, else the skin under it. */
    const seen = (img: Uint8ClampedArray, [x, y]: Px): Px => {
      if (layer !== 'see' || tab === 'sheet') return [x, y];
      const f = faceAt(faces, x, y)!;
      const t = other(f, x, y, true);
      return solid(img, ...t) ? t : other(f, x, y, false);
    };
    const twins = (list: Px[]): Px[] => {
      if (!keep.mirror) return list;
      const have = new Set(list.map(([x, y]) => y * 64 + x));
      return [...list, ...list.map(([x, y]) => twinPixel(faces, x, y)!).filter(([x, y]) => !have.has(y * 64 + x))];
    };
    /** Use the current tool at a pixel of `img`. `done` holds the pixels this stroke already lightened or darkened. */
    const apply = (img: Uint8ClampedArray, x: number, y: number, done = new Set<number>()): void => {
      const f = faceAt(faces, x, y);
      if (!f || tool === 'pick') return;
      const c = fromHex(keep.color);
      if (tool === 'fill') {
        const all = new Map<number, Px>();
        for (const [sx, sy] of twins([[x, y]])) for (const p of fillPixels(img, faces, sx, sy, keep.area)) all.set(p[1] * 64 + p[0], p);
        paint(img, [...all.values()], c, keep.shading);
        return;
      }
      for (const p of twins(rectPixels(brushRect(f, x, y, keep.size)))) {
        const [qx, qy] = seen(img, p);
        const i = (qy * 64 + qx) * 4;
        if (tool === 'erase') {
          if (faceAt(faces, qx, qy)!.top) img[i + 3] = 0;
        } else if (tool === 'pencil') paint(img, [[qx, qy]], keep.speckled ? speckle(c, qx, qy) : c);
        else if (solid(img, qx, qy) && !done.has(i)) {
          done.add(i);
          paint(img, [[qx, qy]], shade(colorAt(img, qx, qy), tool === 'light' ? 0.1 : -0.1));
        }
      }
    };

    // ---------------------------------------------------------------- showing it
    /** The pixel under the pointer, while a mouse or pen is over the character or the big view. */
    let hover: Px | null = null;
    const show = () => {
      // Both views show the skin as it would be after a click here.
      let img = px;
      let rects: Rect[] = [];
      const f = hover && faceAt(faces, ...hover);
      if (hover && f) {
        img = new Uint8ClampedArray(px);
        if (!stroke) apply(img, ...hover);
        const size = tool === 'fill' || tool === 'pick' ? 1 : keep.size;
        const r = brushRect(f, hover[0], hover[1], size);
        rects = [r];
        if (keep.mirror && tool !== 'pick') {
          const [a, b] = [twinPixel(faces, r.x, r.y)!, twinPixel(faces, r.x + r.w - 1, r.y + r.h - 1)!];
          rects.push({ x: Math.min(a[0], b[0]), y: a[1], w: r.w, h: r.h });
        }
      }
      const tg = texCanvas.getContext('2d')!;
      const im = tg.createImageData(64, 64);
      im.data.set(img);
      tg.putImageData(im, 0, 0);
      tex.needsUpdate = true;
      studio?.show(tex, slim, hidden, layer !== 'skin');
      studio?.mark(rects);
      drawBoard(img, rects);
      sayWhere(f ?? null);
    };

    const sayWhere = (f: Face | null) => {
      const both = keep.mirror && tool !== 'pick' ? ' and the same place on the other side' : '';
      const does: Record<Tool, string> = {
        pencil: `paints here${both}`, fill: `fills ${AREAS.find((a) => a[0] === keep.area)![1].toLowerCase()}${both}`, light: `makes this lighter${both}`,
        dark: `makes this darker${both}`, pick: 'takes this color', erase: f?.top ? `erases this${both}` : 'does nothing here: the skin itself stays solid, so nobody is see-through',
      };
      where.textContent = f ? `${PART_NAME[f.part]}, ${sideName(f.part, f.side).toLowerCase()}${f.top ? ', top layer' : ''}. A click ${does[tool]}.`
        : 'Click or drag on your character to paint. Drag beside it to turn.';
    };

    // ---------------------------------------------------------------- the big view of one body part
    let spots: Spot[] = [];
    let cell = 16;
    let dpr = 1;
    const LAB = 20; // height of a line of labels
    const layoutBoard = () => {
      const W = boardBox.clientWidth, H = boardBox.clientHeight;
      if (W < 40 || H < 40) return;
      dpr = Math.max(1, devicePixelRatio || 1);
      spots = [];
      clear(labels);
      let w = 64, hh = 64;
      if (tab === 'sheet') {
        cell = Math.max(5, Math.floor(Math.min(W / 64, H / 64) * dpr) / dpr);
        spots = faces.map((f) => ({ f, x: f.x * cell, y: f.y * cell }));
        w = hh = 64 * cell;
      } else {
        // Rows of sides. Arms and legs show both, the right one on the left as you face the character.
        const G = 0.8, top = layer === 'top';
        const parts: Part[] = tab === 'head' ? ['head'] : tab === 'body' ? ['body'] : tab === 'arms' ? ['rarm', 'larm'] : ['rleg', 'lleg'];
        const rows: Side[][] = tab === 'head' ? [['right', 'front', 'left'], ['top', 'back', 'bottom']] : [['right', 'front', 'left', 'back'], ['top', 'bottom']];
        const face = (p: Part, s: Side) => findFace(faces, p, s, top);
        const rowW = (p: Part, r: Side[]) => r.reduce((a, s) => a + face(p, s).w, 0) + G * (r.length - 1);
        const partW = (p: Part) => Math.max(...rows.map((r) => rowW(p, r)));
        const cellsW = parts.reduce((a, p) => a + partW(p), 0) + 2.4 * (parts.length - 1);
        const cellsH = rows.reduce((a, r) => a + Math.max(...r.map((s) => face(parts[0]!, s).h)), 0);
        const head = parts.length > 1 ? LAB : 0, gap = 8;
        cell = Math.max(8, Math.floor(Math.min(W / cellsW, (H - head - rows.length * LAB - gap) / cellsH)));
        let left = 0;
        for (const p of parts) {
          if (head) labels.append(h('b', { style: `left:${left * cell}px;top:0;width:${partW(p) * cell}px` }, PART_NAME[p]));
          let y = head;
          for (const r of rows) {
            let x = left;
            for (const s of r) {
              const f = face(p, s);
              const wide = f.w * cell;
              labels.append(h('span', { style: `left:${x * cell}px;top:${y}px;width:${wide}px` }, sideName(p, s)));
              spots.push({ f, x: x * cell, y: y + LAB });
              x += f.w + G;
            }
            y += LAB + Math.max(...r.map((s) => face(p, s).h)) * cell + gap;
          }
          hh = y - gap;
          left += partW(p) + 2.4;
        }
        w = cellsW * cell;
      }
      board.width = Math.round(w * dpr);
      board.height = Math.round(hh * dpr);
      for (const el of [board, labels]) {
        el.style.width = `${w}px`;
        el.style.height = `${hh}px`;
      }
    };

    const g = board.getContext('2d')!;
    const drawBoard = (img: Uint8ClampedArray, rects: Rect[]) => {
      g.clearRect(0, 0, board.width, board.height);
      const R = (v: number) => Math.round(v * dpr);
      const box = (x: number, y: number, w: number, hh: number, style: string) => {
        g.fillStyle = style;
        g.fillRect(R(x), R(y), R(x + w) - R(x), R(y + hh) - R(y));
      };
      const css = (x: number, y: number) => {
        const i = (y * 64 + x) * 4;
        return `rgb(${img[i]},${img[i + 1]},${img[i + 2]})`;
      };
      const line = Math.max(1, Math.round(dpr));
      for (const { f, x, y } of spots) {
        for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) {
          const cx = x + i * cell, cy = y + j * cell;
          const base = f.top ? other(f, f.x + i, f.y + j, false) : ([f.x + i, f.y + j] as Px);
          const over = f.top ? ([f.x + i, f.y + j] as Px) : other(f, f.x + i, f.y + j, true);
          const checker = (i + j) % 2 ? '#262c3d' : '#2f3649';
          if (tab === 'sheet') box(cx, cy, cell, cell, solid(img, f.x + i, f.y + j) ? css(f.x + i, f.y + j) : checker);
          else if (layer === 'top') {
            box(cx, cy, cell, cell, solid(img, ...over) ? css(...over) : checker);
            // The skin under an empty spot shows faintly, so you see where you are.
            if (!solid(img, ...over)) {
              g.globalAlpha = 0.28;
              box(cx, cy, cell, cell, css(...base));
              g.globalAlpha = 1;
            }
          } else box(cx, cy, cell, cell, css(...(layer === 'see' && solid(img, ...over) ? over : base)));
        }
        g.fillStyle = 'rgba(0,0,0,0.2)';
        for (let i = 1; i < f.w; i++) g.fillRect(R(x + i * cell), R(y), line, R(y + f.h * cell) - R(y));
        for (let j = 1; j < f.h; j++) g.fillRect(R(x), R(y + j * cell), R(x + f.w * cell) - R(x), line);
        if (tab === 'sheet') {
          g.strokeStyle = f.top ? 'rgba(246,185,59,0.5)' : 'rgba(120,170,255,0.6)';
          g.lineWidth = line;
          g.strokeRect(R(x) + line / 2, R(y) + line / 2, R(f.w * cell) - line, R(f.h * cell) - line);
        }
      }
      // The brush: a white frame with a black one around it, so it shows on any color.
      for (const r of rects) {
        const f = faceAt(faces, r.x, r.y);
        const s = f && spots.find((q) => q.f.part === f.part && q.f.side === f.side && (tab !== 'sheet' || q.f.top === f.top));
        if (!f || !s) continue;
        const x = R(s.x + (r.x - f.x) * cell), y = R(s.y + (r.y - f.y) * cell), w = R(r.w * cell), hh = R(r.h * cell);
        g.lineWidth = 2 * line;
        g.strokeStyle = '#000';
        g.strokeRect(x - line, y - line, w + 2 * line, hh + 2 * line);
        g.strokeStyle = '#fff';
        g.strokeRect(x + line, y + line, w - 2 * line, hh - 2 * line);
      }
    };
    const pickBoard = (cx: number, cy: number): Px | null => {
      const b = board.getBoundingClientRect();
      const k = b.width ? (board.width / dpr) / b.width : 1;
      const x = (cx - b.left) * k, y = (cy - b.top) * k;
      const s = spots.find((q) => x >= q.x && y >= q.y && x < q.x + q.f.w * cell && y < q.y + q.f.h * cell);
      if (!s) return null;
      const p: Px = [s.f.x + Math.floor((x - s.x) / cell), s.f.y + Math.floor((y - s.y) / cell)];
      return seen(px, p);
    };
    const pick3d = (cx: number, cy: number): Px | null => studio?.pick(cx, cy, layer, (x, y) => solid(px, x, y)) ?? null;

    // ---------------------------------------------------------------- painting with the pointer
    let stroke: { pick: (x: number, y: number) => Px | null; x: number; y: number; step: number; done: Set<number>; last: string } | null = null;
    const push = () => {
      history.push({ px: new Uint8ClampedArray(px), slim });
      if (history.length > 80) history.shift();
      future.length = 0;
      dirty = true;
    };
    const remember = () => {
      if (tool !== 'pencil' && tool !== 'fill') return;
      keep.recent = [keep.color, ...keep.recent.filter((c) => c !== keep.color)].slice(0, 8);
    };
    const begin = (e: PointerEvent, pick: (x: number, y: number) => Px | null, step: number): boolean => {
      const p = pick(e.clientX, e.clientY);
      if (!p) return false;
      hover = e.pointerType === 'touch' ? null : p;
      if (tool === 'pick' || e.altKey) {
        if (solid(px, ...p)) keep.color = toHex(colorAt(px, ...p));
        if (tool === 'pick') tool = before;
        sound.ui('toggle');
        drawAll();
        return true;
      }
      push();
      remember();
      stroke = { pick, x: e.clientX, y: e.clientY, step, done: new Set(), last: String(p) };
      apply(px, p[0], p[1], stroke.done);
      if (tool === 'fill') {
        stroke = null;
        sound.ui('toggle');
      }
      return true;
    };
    /** Paint everything between the last place of the pointer and this one: a quick drag leaves no gaps. */
    const strokeTo = (x: number, y: number) => {
      if (!stroke) return;
      const n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(x - stroke.x, y - stroke.y) / stroke.step)));
      for (let i = 1; i <= n; i++) {
        const p = stroke.pick(stroke.x + ((x - stroke.x) * i) / n, stroke.y + ((y - stroke.y) * i) / n);
        if (!p) continue;
        hover = p;
        if (String(p) === stroke.last) continue;
        stroke.last = String(p);
        apply(px, p[0], p[1], stroke.done);
      }
      stroke.x = x;
      stroke.y = y;
    };
    const end = () => {
      if (!stroke) return;
      stroke = null;
      drawColors();
      drawBar();
      show();
    };

    board.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      board.setPointerCapture(e.pointerId);
      if (!begin(e, pickBoard, cell / 2)) return;
      const f = hover && faceAt(faces, ...hover);
      if (f && tab !== 'sheet') studio?.face(...TURN[f.side]); // the character shows the side you paint
      if (!stroke) drawAll();
      else show();
    });
    board.addEventListener('pointermove', (e) => {
      if (stroke) strokeTo(e.clientX, e.clientY);
      else if (e.pointerType !== 'touch') {
        const p = pickBoard(e.clientX, e.clientY);
        if (String(p) === String(hover)) return;
        hover = p;
      }
      show();
    });
    let turning: { x: number; y: number } | null = null;
    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      if (e.button === 0 && begin(e, pick3d, 3)) {
        const f = hover && faceAt(faces, ...hover);
        if (f && tab !== 'sheet' && PART_TAB[f.part] !== tab) {
          tab = PART_TAB[f.part]; // the big view follows to the part you paint
          layoutBoard();
          drawTabs();
        }
        if (!stroke) drawAll();
        else show();
        return;
      }
      turning = { x: e.clientX, y: e.clientY };
      hover = null;
      stage.classList.add('turning');
      show();
    });
    stage.addEventListener('pointermove', (e) => {
      if (turning) {
        studio?.turnBy(-(e.clientX - turning.x) * 0.6, (e.clientY - turning.y) * 0.45);
        turning = { x: e.clientX, y: e.clientY };
        return;
      }
      if (stroke) strokeTo(e.clientX, e.clientY);
      else if (e.pointerType !== 'touch') {
        const p = pick3d(e.clientX, e.clientY);
        stage.classList.toggle('on', !!p);
        if (String(p) === String(hover)) return;
        hover = p;
      }
      show();
    });
    for (const el of [board, stage]) {
      for (const ev of ['pointerup', 'pointercancel'] as const) el.addEventListener(ev, () => {
        turning = null;
        stage.classList.remove('turning');
        end();
      });
      el.addEventListener('pointerleave', () => {
        if (stroke || !hover) return;
        hover = null;
        show();
      });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      studio?.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });

    // ---------------------------------------------------------------- the tool bar
    const setTool = (t: Tool) => {
      if (t === 'pick' && tool !== 'pick') before = tool === 'erase' ? 'pencil' : tool;
      if (t === 'erase' && layer === 'skin') layer = 'see';
      tool = t;
      sound.ui('toggle');
      drawAll();
    };
    const step = (from: typeof history, to: typeof history) => {
      const p = from.pop();
      if (!p) return;
      to.push({ px: new Uint8ClampedArray(px), slim });
      px.set(p.px);
      if (p.slim !== slim) {
        slim = p.slim;
        faces = skinFaces(slim);
        layoutBoard();
      }
      dirty = true;
      drawAll();
    };
    const tile = (name: string, ic: string, tip: string, on: boolean | null, run: () => void): HTMLButtonElement => {
      const b = h('button', { class: `sktool${on ? ' on' : ''}`, type: 'button', title: tip, 'aria-pressed': on === null ? null : String(on) }, icon(ic), h('span', null, name));
      b.addEventListener('click', run);
      return b;
    };
    const chip = (name: string, tip: string, on: boolean, run: () => void): HTMLButtonElement => {
      const b = h('button', { class: on ? 'on' : '', type: 'button', title: tip, 'aria-pressed': String(on) }, name);
      b.addEventListener('click', () => {
        run();
        sound.ui('toggle');
        drawAll();
      });
      return b;
    };
    const drawBar = () => {
      clear(bar);
      bar.append(h('div', { class: 'skgrp' }, ...TOOLS.map((t) => tile(t.name, t.icon, `${t.tip} (${t.key})`, tool === t.id, () => setTool(t.id)))));
      const opt = h('div', { class: 'skopt' });
      if (tool === 'fill') {
        opt.append(h('div', { class: 'seg' }, ...AREAS.map(([id, name, tip]) => chip(name, tip, keep.area === id, () => (keep.area = id)))),
          h('div', { class: 'seg' }, chip('Keep light and dark spots', 'Folds and shadows stay when you change the color', keep.shading, () => (keep.shading = !keep.shading))));
      } else if (tool === 'pick') opt.append(h('span', { class: 'muted' }, 'Click a pixel to take its color. Alt and a click does this with any tool.'));
      else {
        opt.append(h('div', { class: 'seg' }, h('span', { class: 'skl' }, 'Size'), ...[1, 2, 3].map((n) => chip(String(n), `${n} by ${n} pixels (${n})`, keep.size === n, () => (keep.size = n)))));
        if (tool === 'pencil') opt.append(h('div', { class: 'seg' }, chip('Speckled', 'Every pixel a tiny bit lighter or darker, like cloth', keep.speckled, () => (keep.speckled = !keep.speckled))));
      }
      const undoB = tile('Undo', 'undo', 'Undo (Ctrl+Z)', null, () => step(history, future));
      const redoB = tile('Redo', 'redo', 'Redo (Ctrl+Y)', null, () => step(future, history));
      undoB.disabled = !history.length;
      redoB.disabled = !future.length;
      bar.append(opt, h('div', { class: 'skgrp' },
        tile('Mirror', 'mirror', 'Paint both halves at once: both arms, both legs, both cheeks (M)', keep.mirror, () => { keep.mirror = !keep.mirror; sound.ui('toggle'); drawAll(); }), undoB, redoB));
    };

    // ---------------------------------------------------------------- under the character: turning, layer, parts, arms
    const drawUnder = () => {
      clear(under);
      const turn = (name: string, yaw: number) => {
        const b = h('button', { type: 'button', title: `Show the ${name.toLowerCase()}` }, name);
        b.addEventListener('click', () => studio?.face(yaw, 6));
        return b;
      };
      const zoom = (name: string, by: number, tip: string) => {
        const b = h('button', { type: 'button', title: tip, 'aria-label': tip }, name);
        b.addEventListener('click', () => studio?.zoom(by));
        return b;
      };
      const full = h('button', { type: 'button', title: 'Show the whole character' }, 'All');
      full.addEventListener('click', () => { studio?.focus('all'); studio?.face(-28, 6); });
      const doll = h('div', { class: 'skdoll', role: 'group', 'aria-label': 'Show or hide body parts' });
      for (const p of ['head', 'rarm', 'body', 'larm', 'rleg', 'lleg'] as const) {
        const b = h('button', { type: 'button', class: `p-${p}${hidden.has(p) ? ' off' : ''}`, title: `${hidden.has(p) ? 'Show' : 'Hide'} the ${PART_NAME[p].toLowerCase()}`, 'aria-label': PART_NAME[p], 'aria-pressed': String(!hidden.has(p)) });
        b.addEventListener('click', () => {
          if (!hidden.delete(p)) hidden.add(p);
          sound.ui('toggle');
          drawUnder();
          show();
        });
        doll.append(b);
      }
      const arms = h('div', { class: 'seg' }, ...([[true, 'Slim', '3 pixels wide'], [false, 'Classic', '4 pixels wide']] as const).map(([v, name, tip]) => chip(name, `Arms ${tip}`, slim === v, () => {
        if (slim === v) return;
        push();
        slim = v;
        faces = skinFaces(slim);
        makeSkinSafe(px, slim);
        layoutBoard();
      })));
      under.append(
        h('div', { class: 'seg skturn' }, turn('Front', -20), turn('Left', 70), turn('Back', 160), turn('Right', -70), full, zoom('\u2212', 1 / 1.25, 'Farther away'), zoom('+', 1.25, 'Closer')),
        h('div', { class: 'skline' }, h('span', { class: 'skl' }, 'Paint on'), h('div', { class: 'seg' }, ...LAYERS.map(([id, name, tip]) => chip(name, tip, layer === id, () => {
          layer = id;
          if (id === 'skin' && tool === 'erase') tool = 'pencil';
          layoutBoard();
        })))),
        h('p', { class: 'tiny muted' }, LAYERS.find((l) => l[0] === layer)![2]),
        h('div', { class: 'skline' }, doll, h('div', { class: 'col', style: 'gap:6px' }, h('span', { class: 'tiny muted' }, 'Click a part to hide it and reach what is behind.'), h('div', { class: 'skline' }, h('span', { class: 'skl' }, 'Arms'), arms))));
    };

    const drawTabs = () => {
      clear(tabsEl);
      for (const [id, name] of TABS) {
        const b = h('button', { class: `chipbtn${tab === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === id), title: id === 'sheet' ? 'The 64 by 64 skin file, both layers' : null }, name);
        b.addEventListener('click', () => {
          tab = id;
          studio?.focus(id === 'sheet' ? 'all' : id);
          sound.ui('toggle');
          hover = null;
          layoutBoard();
          drawAll();
        });
        tabsEl.append(b);
      }
    };

    // ---------------------------------------------------------------- colors
    const swatch = (c: string): HTMLButtonElement => {
      const b = h('button', { class: `sw${c === keep.color ? ' on' : ''}`, type: 'button', style: `background:${c}`, 'aria-label': `Color ${c}`, title: c });
      b.addEventListener('click', () => setColor(c));
      return b;
    };
    const setColor = (c: string) => {
      keep.color = c;
      if (tool !== 'fill') tool = 'pencil';
      drawAll();
    };
    /** The colors this skin uses most, very alike ones once. */
    const used = (): string[] => {
      const count = new Map<string, number>();
      for (const f of faces) for (const [x, y] of rectPixels(f)) if (solid(px, x, y)) {
        const c = toHex(colorAt(px, x, y));
        count.set(c, (count.get(c) ?? 0) + 1);
      }
      const out: string[] = [];
      for (const [c] of [...count.entries()].sort((a, b) => b[1] - a[1])) {
        if (out.length < 8 && !out.some((o) => alike(fromHex(o), fromHex(c)))) out.push(c);
      }
      return out;
    };
    const drawColors = () => {
      clear(colors);
      const picker = h('input', { type: 'color', class: 'anycolor', value: keep.color, 'aria-label': 'Any color' });
      picker.addEventListener('input', () => { keep.color = picker.value; });
      picker.addEventListener('change', () => setColor(picker.value));
      const c = fromHex(keep.color);
      const row = (name: string, list: string[]) => (list.length ? h('div', { class: 'skpal' }, h('span', { class: 'skl' }, name), h('div', { class: 'swatches' }, ...list.map(swatch))) : null);
      colors.append(
        h('div', { class: 'sknow' }, h('label', { class: 'anyw', title: 'Pick any color' }, picker, h('span', { class: 'tiny' }, 'Any color')),
          h('div', { class: 'skshades', role: 'group', 'aria-label': 'Darker and lighter' }, ...[-0.45, -0.3, -0.15, 0, 0.18, 0.36, 0.54].map((s) => swatch(toHex(shade(c, s)))))),
        ...[row('On your skin', used()), row('Used just now', keep.recent), ...PALETTE.map(([name, list]) => row(name, list.map((x) => `#${x}`)))].filter((x): x is HTMLDivElement => !!x));
    };

    const drawAll = () => {
      drawBar();
      drawUnder();
      drawTabs();
      drawColors();
      show();
    };

    // ---------------------------------------------------------------- files and saving
    const load = (data: Uint8ClampedArray): number => {
      push();
      px.set(data);
      const filled = makeSkinSafe(px, slim);
      drawAll();
      return filled;
    };
    const loadFile = async (f: File) => {
      if (f.size > 200_000) return toast('That file is too big for a skin. Skins are 64 by 64 pixels.', 'bad');
      const url = URL.createObjectURL(f);
      try {
        const im = new Image();
        im.src = url;
        await im.decode();
        if (im.naturalWidth !== 64 || im.naturalHeight !== 64) {
          toast(`Skins must be 64 by 64 pixels; this picture is ${im.naturalWidth} by ${im.naturalHeight}.`, 'bad');
          return;
        }
        const c = h('canvas', { width: 64, height: 64 });
        const cg = c.getContext('2d', { willReadFrequently: true })!;
        cg.drawImage(im, 0, 0);
        const filled = load(cg.getImageData(0, 0, 64, 64).data);
        toast(filled ? `Loaded. ${filled} see-through body pixels were filled in, so nobody is invisible.` : 'Loaded. Check it in 3D, then Save and wear.', 'good');
      } catch {
        toast('That file could not be read as a picture.', 'bad');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (f) void loadFile(f);
      fileIn.value = '';
    });
    if (ctx.params['upload']) queueMicrotask(() => fileIn.click());

    const startFrom = () => {
      const grid = h('div', { class: 'skstart' });
      const card = (name: string, art: Node, run: () => void) => {
        const b = h('button', { type: 'button', class: 'cust-item' }, art, h('b', null, name));
        b.addEventListener('click', () => {
          popup.close();
          run();
          toast(`Started from ${name}. Undo brings your drawing back.`);
        });
        grid.append(b);
      };
      const from = (code: string) => () => {
        const arms = appearanceOf(code).look.arms !== 'classic';
        push();
        slim = arms;
        faces = skinFaces(slim);
        px.set(skinEntry(code).canvas.getContext('2d')!.getImageData(0, 0, 64, 64).data);
        makeSkinSafe(px, slim);
        layoutBoard();
        drawAll();
      };
      const mine = encodeAppearance({ ...appearanceOf(account.skin), upload: '', cape: 'none', hat: 'none', acc: 'none' });
      const art = (code: string) => h('img', { class: 'art px', src: figureUrl(code), alt: '' });
      card('My look', art(mine), from(mine));
      card('Blank', h('span', { class: 'art skblank' }), () => {
        const img = new Uint8ClampedArray(64 * 64 * 4);
        for (const f of faces) if (!f.top) for (const [x, y] of rectPixels(f)) paint(img, [[x, y]], speckle([196, 202, 214], x, y));
        load(img);
      });
      for (const id of PREMADE_IDS) {
        const it = cosItem('skin', id);
        if (it && isUnlocked(it)) card(it.name, art(id), from(id));
      }
      popup.show({ title: 'Start from', body: grid, wide: true, actions: [{ label: 'Cancel', cls: 'ghost' }] });
    };

    const saveSkin = async () => {
      makeSkinSafe(px, slim);
      const c = h('canvas', { width: 64, height: 64 });
      const cg = c.getContext('2d')!;
      const im = cg.createImageData(64, 64);
      im.data.set(px);
      cg.putImageData(im, 0, 0);
      const dataUrl = c.toDataURL('image/png');
      const a = appearanceOf(account.skin);
      let id = LOCAL_UPLOAD;
      try {
        if (getToken()) {
          const r = await api<{ id: string }>('POST', '/api/skins', { png: dataUrl.split(',')[1], slim });
          id = r.id;
          setLocalSkin('');
        } else setLocalSkin(dataUrl);
      } catch (e) {
        // Offline: keep it in this browser so you can still use it; others see your parts look until it uploads.
        if ((e as { kind?: string }).kind === 'network' || (e as { kind?: string }).kind === 'timeout') {
          setLocalSkin(dataUrl);
        } else {
          toast((e as Error).message, 'bad');
          return;
        }
      }
      const code = encodeAppearance({ ...a, look: { ...a.look, arms: slim ? 'slim' : 'classic' }, upload: id });
      settings.set('skin', code);
      dropSkinCache();
      dirty = false;
      await settings.flush();
      lobby.refresh();
      toast(id === LOCAL_UPLOAD ? 'Saved in this browser. It uploads when you are online and save again.' : 'Saved. Others see it in your next duel.', 'good');
      nav.back();
    };

    // Keys: the letter on each tool, M mirror, 1 to 3 brush size, Ctrl+Z undo, Ctrl+Y redo. Not Q and E: they change menus.
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || popup.open) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k !== 'z' && k !== 'y') return;
        e.preventDefault();
        if (k === 'y' || e.shiftKey) step(future, history);
        else step(history, future);
        return;
      }
      if (e.altKey) return;
      const t = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (t) setTool(t.id);
      else if (k === 'm') { keep.mirror = !keep.mirror; drawAll(); }
      else if (k === '1' || k === '2' || k === '3') { keep.size = Number(k); drawAll(); }
    };
    addEventListener('keydown', onKey);
    ctx.cleanup(() => removeEventListener('keydown', onKey));

    const ro = new ResizeObserver(() => {
      layoutBoard();
      show();
    });
    ro.observe(boardBox);
    ctx.cleanup(() => ro.disconnect());
    drawAll();
  },
});
