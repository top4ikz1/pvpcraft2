/**
 * The pixel skin editor (spec section 22: "an in-game pixel skin editor, 64x64 skin upload"). The 64x64 layout on
 * the left, your character in 3D on the right, updating as you paint. Pencil, fill, color picker, eraser (second
 * layer only: the body itself can never be see-through), mirror, undo and redo, and a file upload that opens in the
 * editor. Saving sends the skin to the server, which checks every pixel and keeps a clean copy.
 */
import * as THREE from 'three';
import { h, btn, clear } from '../core/dom.ts';
import { register, nav, toast, confirmBox } from '../core/ui.ts';
import { api, getToken } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { LOCAL_UPLOAD, dropSkinCache, setLocalSkin, skinEntry } from '../game/skin-art.ts';
import { appearanceOf, encodeAppearance } from '../../../shared/src/cosmetics/look.ts';
import { baseBoxes, boxPixels, makeSkinSafe, overlayBoxes } from '../../../shared/src/cosmetics/skin.ts';

export function openSkinEditor(o: { start?: string; upload?: boolean; onSaved?: (code: string) => void } = {}): void {
  nav.go('skineditor', { upload: !!o.upload });
}

type Tool = 'pencil' | 'fill' | 'pick' | 'erase';

/** A drawing left without saving comes back the next time the editor opens (until the page closes). */
let draft: { px: Uint8ClampedArray; slim: boolean } | null = null;

/** Which face of which box each layout pixel belongs to, for labels, mirror and fill borders. */
interface Region { name: string; x: number; y: number; w: number; h: number; base: boolean }

function regions(slim: boolean): Region[] {
  const names = ['Head', 'Body', 'Right arm', 'Left arm', 'Right leg', 'Left leg'];
  const onames = ['Hair and hat', 'Jacket', 'Right sleeve', 'Left sleeve', 'Right trouser', 'Left trouser'];
  const faces = ['top', 'bottom', 'right side', 'front', 'left side', 'back'];
  const out: Region[] = [];
  const add = (boxes: [number, number, number, number, number][], nm: string[], base: boolean) => boxes.forEach(([u, v, w, hh, d], i) => {
    const r = [[u + d, v, w, d], [u + d + w, v, w, d], [u, v + d, d, hh], [u + d, v + d, w, hh], [u + d + w, v + d, d, hh], [u + d + w + d, v + d, w, hh]];
    r.forEach(([x, y, fw, fh], j) => out.push({ name: `${nm[i]}, ${faces[j]}`, x: x!, y: y!, w: fw!, h: fh!, base }));
  });
  add(baseBoxes(slim), names, true);
  add(overlayBoxes(slim), onames, false);
  return out;
}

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
    let regs = regions(slim);
    const regionAt = (x: number, y: number) => regs.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
    let tool: Tool = 'pencil';
    let color = '#3a6ad8';
    let mirror = false;
    let layer: 'base' | 'second' = 'base';
    const history: Uint8ClampedArray[] = [];
    const future: Uint8ClampedArray[] = [];
    let dirty = false;
    ctx.cleanup(() => {
      if (dirty) draft = { px: new Uint8ClampedArray(px), slim };
    });

    // ---------------------------------------------------------------- the texture the 3D preview shows
    const texCanvas = document.createElement('canvas');
    texCanvas.width = texCanvas.height = 64;
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    ctx.cleanup(() => tex.dispose());

    // ---------------------------------------------------------------- layout
    const Z = 8; // screen pixels per skin pixel
    const board = h('canvas', { class: 'sked-board', width: 64 * Z, height: 64 * Z, 'aria-label': 'Skin layout, 64 by 64 pixels. Click or drag to paint.' });
    const g = board.getContext('2d')!;
    const where = h('div', { class: 'tiny muted sked-where' }, 'Point at a pixel to see which part it is.');
    const stage = h('div', { class: 'sked-stage' });
    const tools = h('div', { class: 'sked-tools' });
    const palette = h('div', { class: 'swatches sked-pal' });
    const fileIn = h('input', { type: 'file', accept: 'image/png', hidden: true, 'aria-label': 'Skin file' });
    const saveBtn = btn('Save and wear', { cls: 'primary', onClick: () => void saveSkin() });
    ctx.root.append(h('div', { class: 'sked' },
      h('div', { class: 'card solid sked-left' }, board, where),
      h('div', { class: 'card solid sked-right' }, stage, tools, palette,
        h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin-top:auto' }, saveBtn, btn('Upload a file', { onClick: () => fileIn.click() }),
          btn('Start from my parts look', { cls: 'ghost sm', onClick: () => void fromParts() })),
        h('p', { class: 'tiny muted' }, 'Skins are checked by the server: 64 by 64 pixels, PNG, and the head, body, arms and legs solid. Anyone can hide or report a skin they do not want to see.'),
        fileIn)));

    let view: CharacterView | null = null;
    queueMicrotask(() => {
      if (ctx.gone) return;
      view = characterView(stage, account.skin, { yaw: -30 });
      view?.setHeld(null);
      if (view) repaint();
    });
    ctx.cleanup(() => view?.dispose());

    // ---------------------------------------------------------------- drawing
    const repaint = () => {
      // board: unused layout areas hatched, second layer areas tinted, then the pixels and a grid
      g.clearRect(0, 0, board.width, board.height);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
        const r = regionAt(x, y);
        g.fillStyle = !r ? ((x + y) % 2 ? '#141a26' : '#10151f') : r.base ? '#2a3244' : (x + y) % 2 ? '#3a4256' : '#323a4c';
        g.fillRect(x * Z, y * Z, Z, Z);
        const i = (y * 64 + x) * 4;
        if (px[i + 3]! > 0) {
          g.fillStyle = `rgba(${px[i]},${px[i + 1]},${px[i + 2]},${px[i + 3]! / 255})`;
          g.fillRect(x * Z, y * Z, Z, Z);
        }
      }
      g.strokeStyle = 'rgba(255,255,255,0.06)';
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k <= 64; k++) {
        g.moveTo(k * Z + 0.5, 0); g.lineTo(k * Z + 0.5, 64 * Z);
        g.moveTo(0, k * Z + 0.5); g.lineTo(64 * Z, k * Z + 0.5);
      }
      g.stroke();
      // the faces of the layer being painted, outlined
      g.strokeStyle = 'rgba(110,163,255,0.55)';
      for (const r of regs) if (r.base === (layer === 'base')) g.strokeRect(r.x * Z + 0.5, r.y * Z + 0.5, r.w * Z - 1, r.h * Z - 1);
      // 3D preview
      const tg = texCanvas.getContext('2d')!;
      const im = tg.createImageData(64, 64);
      im.data.set(px);
      tg.putImageData(im, 0, 0);
      tex.needsUpdate = true;
      view?.model.useTexture(tex, slim);
      drawTools();
    };

    const swatches = () => {
      // the colors used most in the skin, for quick picking
      const count = new Map<string, number>();
      for (let i = 0; i < px.length; i += 4) if (px[i + 3]! > 0) {
        const c = `#${[px[i]!, px[i + 1]!, px[i + 2]!].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        count.set(c, (count.get(c) ?? 0) + 1);
      }
      return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map((e) => e[0]);
    };

    const drawTools = () => {
      clear(tools);
      const toolBtn = (t: Tool, label: string, key: string) => {
        const b = h('button', { class: `chipbtn${tool === t ? ' on' : ''}`, type: 'button', title: `${label} (${key})` }, label);
        b.addEventListener('click', () => { tool = t; sound.ui('toggle'); drawTools(); });
        return b;
      };
      const picker = h('input', { type: 'color', class: 'anycolor', value: color, 'aria-label': 'Paint color' });
      picker.addEventListener('input', () => { color = picker.value; });
      const layerSeg = h('div', { class: 'seg' });
      for (const [v, label] of [['base', 'Body'], ['second', 'Second layer']] as const) {
        const b = h('button', { type: 'button', class: layer === v ? 'on' : '', title: v === 'base' ? 'The skin itself: always solid' : 'Hair, jacket, sleeves, trousers: may be see-through' }, label);
        b.addEventListener('click', () => { layer = v; if (v === 'base' && tool === 'erase') tool = 'pencil'; repaint(); });
        layerSeg.append(b);
      }
      const armsSeg = h('div', { class: 'seg' });
      for (const [v, label] of [[true, 'Slim arms'], [false, 'Classic arms']] as const) {
        const b = h('button', { type: 'button', class: slim === v ? 'on' : '' }, label);
        b.addEventListener('click', () => {
          if (slim === v) return;
          push();
          slim = v;
          regs = regions(slim);
          makeSkinSafe(px, slim);
          repaint();
        });
        armsSeg.append(b);
      }
      const mir = h('button', { class: `chipbtn${mirror ? ' on' : ''}`, type: 'button', title: 'Paint both halves of a face at once (M)' }, 'Mirror');
      mir.addEventListener('click', () => { mirror = !mirror; drawTools(); });
      const undoB = btn('Undo', { cls: 'sm', onClick: () => doUndo() });
      undoB.disabled = !history.length;
      const redoB = btn('Redo', { cls: 'sm', onClick: () => doRedo() });
      redoB.disabled = !future.length;
      const erase = toolBtn('erase', 'Eraser', 'E');
      if (layer === 'base') {
        erase.disabled = true;
        erase.title = 'The body cannot be erased: nobody may be see-through. Switch to Second layer to erase.';
      }
      tools.append(
        h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' }, toolBtn('pencil', 'Pencil', 'B'), toolBtn('fill', 'Fill', 'G'), toolBtn('pick', 'Pick color', 'I'), erase, mir),
        h('div', { class: 'row', style: 'gap:8px;align-items:center;flex-wrap:wrap' }, h('label', { class: 'anyw' }, picker, h('span', { class: 'tiny' }, 'Color')), layerSeg, armsSeg),
        h('div', { class: 'row', style: 'gap:6px' }, undoB, redoB));
      clear(palette);
      for (const c of swatches()) {
        const b = h('button', { class: `sw${c === color ? ' on' : ''}`, type: 'button', style: `background:${c}`, 'aria-label': c });
        b.addEventListener('click', () => { color = c; drawTools(); });
        palette.append(b);
      }
      saveBtn.disabled = false;
    };

    // ---------------------------------------------------------------- painting
    const push = () => {
      history.push(new Uint8ClampedArray(px));
      if (history.length > 60) history.shift();
      future.length = 0;
      dirty = true;
    };
    const doUndo = () => {
      const p = history.pop();
      if (!p) return;
      future.push(new Uint8ClampedArray(px));
      px.set(p);
      repaint();
    };
    const doRedo = () => {
      const p = future.pop();
      if (!p) return;
      history.push(new Uint8ClampedArray(px));
      px.set(p);
      repaint();
    };
    const rgb = () => [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)] as const;
    const canPaint = (x: number, y: number) => {
      const r = regionAt(x, y);
      return !!r && r.base === (layer === 'base');
    };
    const setPx = (x: number, y: number, erase: boolean) => {
      if (!canPaint(x, y)) return;
      const i = (y * 64 + x) * 4;
      if (erase) {
        px[i + 3] = 0;
        return;
      }
      const [r, gg, b] = rgb();
      px[i] = r; px[i + 1] = gg; px[i + 2] = b; px[i + 3] = 255;
    };
    const mirrorOf = (x: number, y: number): [number, number] | null => {
      const r = regionAt(x, y);
      if (!r) return null;
      return [r.x + (r.w - 1 - (x - r.x)), y];
    };
    const paintAt = (x: number, y: number) => {
      if (tool === 'pick') {
        const i = (y * 64 + x) * 4;
        if (px[i + 3]! > 0) color = `#${[px[i]!, px[i + 1]!, px[i + 2]!].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        tool = 'pencil';
        drawTools();
        return;
      }
      if (tool === 'fill') {
        fill(x, y);
        if (mirror) {
          const m = mirrorOf(x, y);
          if (m) fill(m[0], m[1]);
        }
        return;
      }
      setPx(x, y, tool === 'erase');
      if (mirror) {
        const m = mirrorOf(x, y);
        if (m) setPx(m[0], m[1], tool === 'erase');
      }
    };
    /** Fill the touching pixels of the same color within one face. */
    const fill = (x0: number, y0: number) => {
      const r = regionAt(x0, y0);
      if (!r || !canPaint(x0, y0)) return;
      const i0 = (y0 * 64 + x0) * 4;
      const want = [px[i0], px[i0 + 1], px[i0 + 2], px[i0 + 3]].join(',');
      const seen = new Set<number>();
      const stack: [number, number][] = [[x0, y0]];
      while (stack.length) {
        const [x, y] = stack.pop()!;
        if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h || seen.has(y * 64 + x)) continue;
        seen.add(y * 64 + x);
        const i = (y * 64 + x) * 4;
        if ([px[i], px[i + 1], px[i + 2], px[i + 3]].join(',') !== want) continue;
        setPx(x, y, false);
        stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
    };

    let down = false;
    const cell = (e: PointerEvent): [number, number] => {
      const rc = board.getBoundingClientRect();
      return [Math.floor(((e.clientX - rc.left) / rc.width) * 64), Math.floor(((e.clientY - rc.top) / rc.height) * 64)];
    };
    board.addEventListener('pointerdown', (e) => {
      const [x, y] = cell(e);
      if (tool !== 'pick') push();
      down = tool === 'pencil' || tool === 'erase';
      board.setPointerCapture(e.pointerId);
      paintAt(x, y);
      repaint();
    });
    board.addEventListener('pointermove', (e) => {
      const [x, y] = cell(e);
      const r = regionAt(x, y);
      where.textContent = r ? `${r.name} (${x}, ${y})${r.base === (layer === 'base') ? '' : `: switch to ${r.base ? 'Body' : 'Second layer'} to paint here`}` : 'Not used by the skin';
      if (!down) return;
      paintAt(x, y);
      repaint();
    });
    board.addEventListener('pointerup', () => (down = false));
    board.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------------------------------------------------------------- files and saving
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
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const cg = c.getContext('2d', { willReadFrequently: true })!;
        cg.drawImage(im, 0, 0);
        push();
        px.set(cg.getImageData(0, 0, 64, 64).data);
        const filled = makeSkinSafe(px, slim);
        repaint();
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

    const fromParts = async () => {
      if (dirty && !(await confirmBox('Start again?', 'Your painting is replaced by your parts look. Undo brings it back.', 'Start again'))) return;
      push();
      const a = appearanceOf(account.skin);
      px.set(skinEntry(encodeAppearance({ ...a, upload: '' })).canvas.getContext('2d')!.getImageData(0, 0, 64, 64).data);
      repaint();
    };

    const saveSkin = async () => {
      makeSkinSafe(px, slim);
      repaint();
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const cg = c.getContext('2d')!;
      const im = cg.createImageData(64, 64);
      im.data.set(px);
      cg.putImageData(im, 0, 0);
      const dataUrl = c.toDataURL('image/png');
      const a = appearanceOf(account.skin);
      saveBtn.disabled = true;
      saveBtn.classList.add('loading');
      let id = LOCAL_UPLOAD;
      try {
        if (getToken()) {
          const r = await api<{ id: string }>('POST', '/api/skins', { png: dataUrl.split(',')[1], slim });
          id = r.id;
          setLocalSkin('');
        } else setLocalSkin(dataUrl);
      } catch (e) {
        saveBtn.disabled = false;
        saveBtn.classList.remove('loading');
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
      saveBtn.classList.remove('loading');
      await settings.flush();
      lobby.refresh();
      toast(id === LOCAL_UPLOAD ? 'Saved in this browser. It uploads when you are online and save again.' : 'Saved. Others see it in your next duel.', 'good');
      nav.back();
    };

    // keys: B pencil, G fill, I pick, E eraser, M mirror, Ctrl+Z undo, Ctrl+Y redo
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); doUndo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); doRedo(); return; }
      const map: Record<string, Tool> = { b: 'pencil', g: 'fill', i: 'pick', e: 'erase' };
      if (map[k] && !(k === 'e' && layer === 'base')) { tool = map[k]!; drawTools(); }
      if (k === 'm') { mirror = !mirror; drawTools(); }
    };
    addEventListener('keydown', onKey);
    ctx.cleanup(() => removeEventListener('keydown', onKey));
    repaint();
  },
});
