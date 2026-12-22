/**
 * The character you paint on in the skin editor: it stands still, turns and tilts, comes closer to one body part, and
 * tells which skin pixel is under the pointer. Drawn into a page element like the other character previews.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { PlayerModel } from './player-model.ts';
import { settings } from '../core/settings.ts';
import type { Part, Px } from '../../../shared/src/cosmetics/skin-edit.ts';

/**
 * Which layer the pointer paints on. `see`: what you see (the outer layer where it is drawn, else the skin). `skin`:
 * the skin, with the outer layer hidden. `top`: the outer layer, also where it is still empty.
 */
export type Layer = 'see' | 'skin' | 'top';
/** What the camera looks at. */
export type Focus = 'all' | 'head' | 'body' | 'arms' | 'legs';
export interface Rect { x: number; y: number; w: number; h: number }

export interface SkinStudio {
  /** The skin pixel at a place in the window, or null beside the character. */
  pick(clientX: number, clientY: number, layer: Layer, solid: (x: number, y: number) => boolean): Px | null;
  show(tex: THREE.Texture, slim: boolean, hidden: ReadonlySet<Part>, topLayer: boolean): void;
  /** Turn to a side (degrees; 0 shows the front, 90 the character's left) and tilt (positive looks from above). */
  face(yaw: number, tilt?: number): void;
  turnBy(yaw: number, tilt: number): void;
  readonly yaw: number;
  readonly tilt: number;
  focus(f: Focus): void;
  zoom(by: number): void;
  /** Outline these skin rectangles on the character (the pixels about to be painted). */
  mark(rects: Rect[]): void;
  dispose(): void;
}

const PX = 0.9375 / 16; // blocks per skin pixel (player-model.ts)
/** Height of the middle, and the width and height to fit, in skin pixels. */
const VIEW: Record<Focus, [mid: number, w: number, h: number]> = {
  all: [16, 19, 36], head: [28.2, 11.5, 11.5], body: [18, 11, 15], arms: [18, 19, 15], legs: [6, 11, 15],
};
const FOV = 28;

export function skinStudio(el: HTMLElement): SkinStudio | null {
  if (!engine.init()) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
  // Even light, so a painted color looks like the color that was picked. The light stays with the camera.
  scene.add(new THREE.AmbientLight(0xffffff, 2.5));
  const key = new THREE.DirectionalLight(0xffffff, 0.75);
  key.position.set(-0.35, 0.75, 1);
  scene.add(key);
  // No hat, cape or accessory: they are worn over the skin and would be in the way.
  const model = new PlayerModel('s1', null);
  scene.add(model.root);
  let yaw = -28, tilt = 6, toYaw = yaw, toTilt = tilt;
  let mid = VIEW.all[0], dist = 0, focus: Focus = 'all', close = 1;
  const wantDist = (): number => {
    const [, w, h] = VIEW[focus];
    const aspect = Math.max(0.2, el.clientWidth / Math.max(1, el.clientHeight));
    return ((Math.max(h, w / aspect) * PX) / 2 / Math.tan((FOV * Math.PI) / 360) + 4 * PX) / close;
  };
  let meshes = model.skinMeshes();
  let hidden: ReadonlySet<Part> = new Set();
  let topOn = true;
  const applyShown = () => {
    meshes = model.skinMeshes();
    for (const m of meshes) m.mesh.visible = !hidden.has(m.part as Part) && (!m.top || topOn);
  };

  // ---- outlines around the pixels under the brush: a white line with a black one around it, so they show on any color
  const lines: THREE.LineSegments[] = [];
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true });
  const lineFor = (i: number): THREE.LineSegments => {
    if (!lines[i]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(48).fill(1, 0, 24), 3));
      lines[i] = new THREE.LineSegments(g, lineMat);
      lines[i]!.frustumCulled = false;
    }
    return lines[i]!;
  };
  /** The corners of a skin rectangle on the mesh that shows it, in that mesh's own space. */
  const place = (r: Rect): { mesh: THREE.Mesh; at: (px: number, py: number, out: number) => THREE.Vector3 } | null => {
    for (const { mesh } of meshes) {
      if (!mesh.visible) continue;
      const pos = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv'), nrm = mesh.geometry.getAttribute('normal');
      for (let i = 0; i < pos.count; i += 6) {
        // Vertices i, i + 1 and i + 2 are the bottom left, bottom right and top right corners of one side.
        const x0 = uv.getX(i) * 64, x1 = uv.getX(i + 1) * 64, y1 = (1 - uv.getY(i)) * 64, y0 = (1 - uv.getY(i + 2)) * 64;
        if (r.x < x0 - 0.01 || r.x + r.w > x1 + 0.01 || r.y < y0 - 0.01 || r.y + r.h > y1 + 0.01) continue;
        const bl = new THREE.Vector3().fromBufferAttribute(pos, i), br = new THREE.Vector3().fromBufferAttribute(pos, i + 1), tr = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
        const n = new THREE.Vector3().fromBufferAttribute(nrm, i);
        const ux = br.clone().sub(bl).divideScalar(x1 - x0), uy = br.clone().sub(tr).divideScalar(y1 - y0);
        return { mesh, at: (px, py, out) => tr.clone().addScaledVector(ux, px - x1).addScaledVector(uy, py - y0).addScaledVector(n, out) };
      }
    }
    return null;
  };

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const off = engine.on((dt) => {
    const k = settings.s.reducedMotion ? 1 : 1 - Math.pow(0.0004, dt);
    yaw += (toYaw - yaw) * k;
    tilt += (toTilt - tilt) * k;
    mid += (VIEW[focus][0] - mid) * k;
    dist = dist ? dist + (wantDist() - dist) * k : wantDist();
    model.bodyYaw = yaw;
    model.update({ x: 0, y: 0, z: 0, yaw, pitch: 0, moving: false, attack: 0, crouch: false, age: 0, hurt: 0, dead: false, dt, groundY: 0, visible: true });
    const t = (tilt * Math.PI) / 180;
    camera.position.set(0, mid * PX + Math.sin(t) * dist, Math.cos(t) * dist);
    camera.lookAt(0, mid * PX, 0);
  });
  const removeView = engine.addView({ scene, camera, el, over: true });

  return {
    pick(cx, cy, layer, solid) {
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return null;
      ndc.set(((cx - b.left) / b.width) * 2 - 1, 1 - ((cy - b.top) / b.height) * 2);
      camera.updateMatrixWorld();
      model.root.updateMatrixWorld(true);
      ray.setFromCamera(ndc, camera);
      const shown = meshes.filter((m) => m.mesh.visible && (layer !== 'top' || m.top));
      for (const hit of ray.intersectObjects(shown.map((m) => m.mesh), false)) {
        const uv = (hit.object as THREE.Mesh).geometry.getAttribute('uv');
        const i = Math.floor(hit.faceIndex! / 2) * 6;
        // Kept inside this side: at an edge the rounding could land on its neighbor in the layout.
        const x0 = Math.round(uv.getX(i) * 64), x1 = Math.round(uv.getX(i + 1) * 64), y1 = Math.round((1 - uv.getY(i)) * 64), y0 = Math.round((1 - uv.getY(i + 2)) * 64);
        const x = Math.max(x0, Math.min(x1 - 1, Math.floor(hit.uv!.x * 64))), y = Math.max(y0, Math.min(y1 - 1, Math.floor((1 - hit.uv!.y) * 64)));
        const top = shown.find((m) => m.mesh === hit.object)!.top;
        if (layer === 'see' && top && !solid(x, y)) continue; // an empty spot of the outer layer: look through it
        return [x, y];
      }
      return null;
    },
    show(tex, slim, hide, topLayer) {
      hidden = hide;
      topOn = topLayer;
      model.useTexture(tex, slim);
      applyShown();
    },
    face(y, t = 6) {
      // The short way round.
      toYaw = yaw + ((((y - yaw) % 360) + 540) % 360) - 180;
      toTilt = t;
    },
    turnBy(y, t) {
      toYaw += y;
      toTilt = Math.max(-85, Math.min(85, toTilt + t));
    },
    get yaw() { return toYaw; },
    get tilt() { return toTilt; },
    focus(f) {
      focus = f;
      close = 1;
    },
    zoom(by) {
      close = Math.max(0.75, Math.min(3, close * by));
    },
    mark(rects) {
      rects.forEach((r, n) => {
        const line = lineFor(n), p = place(r);
        line.removeFromParent();
        if (!p) return;
        const a = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        let i = 0;
        for (const [grow, out] of [[0, 0.06], [0.1, 0.05]] as const) {
          const c = [p.at(r.x - grow, r.y - grow, out), p.at(r.x + r.w + grow, r.y - grow, out), p.at(r.x + r.w + grow, r.y + r.h + grow, out), p.at(r.x - grow, r.y + r.h + grow, out)];
          for (let j = 0; j < 4; j++) for (const v of [c[j]!, c[(j + 1) % 4]!]) a.setXYZ(i++, v.x, v.y, v.z);
        }
        a.needsUpdate = true;
        p.mesh.add(line);
      });
      for (const l of lines.slice(rects.length)) l.removeFromParent();
    },
    dispose() {
      off();
      removeView();
      for (const l of lines) {
        l.removeFromParent();
        l.geometry.dispose();
      }
      lineMat.dispose();
      model.dispose();
    },
  };
}
