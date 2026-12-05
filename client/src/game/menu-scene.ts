/**
 * The animated 3D scenes behind and inside the menus (section 22: "an animated 3D scene with my character"):
 * Cloudstep seen from the menu camera with a slow drift, and the player's own character on a stone block,
 * breathing, looking around and now and then swinging the sword. Drag the character to turn it.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { PlayerModel } from './player-model.ts';
import { buildWorld } from './world-mesh.ts';
import { loadAtlas } from './textures.ts';
import { World, Block } from '../../../shared/src/world/world.ts';
import { settings } from '../core/settings.ts';

let drift: (() => void) | null = null;

/** Show the menu world behind the interface. Safe to call again; only one drift runs. */
export async function showMenuWorld(): Promise<void> {
  if (!engine.init()) return;
  engine.showWorld = true;
  const map = await engine.setMap('cloudstep');
  if (drift) return;
  const v = map.view;
  let t = 0;
  drift = engine.on((dt) => {
    t += dt;
    const still = settings.s.reducedMotion;
    const a = still ? 0 : Math.sin(t * 0.05) * 6;
    const yaw = ((v.yaw + a) * Math.PI) / 180;
    engine.camera.position.set(v.x + (still ? 0 : Math.sin(t * 0.04) * 1.2), v.y + (still ? 0 : Math.sin(t * 0.07) * 0.25), v.z);
    engine.camera.rotation.order = 'YXZ';
    engine.camera.rotation.set((-v.pitch * Math.PI) / 180, Math.PI - yaw, 0);
  });
}

/** The match takes the camera over. */
export function stopMenuWorld(): void {
  drift?.();
  drift = null;
}

export interface CharacterView {
  setSkin(skin: string): void;
  swing(): void;
  dispose(): void;
}

/** The player's character on a stone block, drawn into `el`. */
export function characterView(el: HTMLElement, skin: string, o: { yaw?: number; plinth?: boolean } = {}): CharacterView | null {
  if (!engine.init()) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  scene.add(new THREE.AmbientLight(0xffffff, 1.05));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.5);
  key.position.set(-0.5, 1, 1.1);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 0.9);
  rim.position.set(1, 0.6, -1);
  scene.add(key, rim);
  const plinth = o.plinth !== false;
  const base = plinth ? 1 : 0;
  if (plinth) {
    void loadAtlas().then((atlas) => {
      const w = new World(1, 1, 1);
      w.set(0, 0, 0, Block.Polished);
      const m = buildWorld(w, atlas);
      m.group.position.set(-0.5, 0, -0.5);
      scene.add(m.group);
    });
  }
  const model = new PlayerModel(skin);
  scene.add(model.root, model.shadow);
  const look = new THREE.Vector3(0, base + 0.95, 0);
  camera.position.set(0, base + 1.25, 6.2);
  camera.lookAt(look);
  let yaw = o.yaw ?? -24;
  let age = 0, swingT = -1, nextSwing = 3;
  let dragging = false, lastX = 0;
  const down = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    el.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.6;
    lastX = e.clientX;
  };
  const up = () => (dragging = false);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.style.touchAction = 'none';
  el.style.cursor = 'grab';
  const off = engine.on((dt) => {
    age += dt * 20;
    const still = settings.s.reducedMotion;
    if (!still) {
      nextSwing -= dt;
      if (nextSwing <= 0) {
        swingT = 0;
        nextSwing = 5 + Math.random() * 4;
      }
    }
    if (swingT >= 0) {
      swingT += dt * 20 / 6; // Minecraft's swing lasts 6 ticks
      if (swingT >= 1) swingT = -1;
    }
    const headYaw = still ? 0 : Math.sin(age * 0.02) * 22;
    model.update({
      x: 0, y: base, z: 0, yaw: yaw + headYaw, pitch: still ? 4 : 4 + Math.sin(age * 0.013) * 6, moving: false,
      attack: swingT > 0 ? swingT : 0, crouch: false, age, hurt: 0, dead: false, dt, groundY: base, visible: true,
    });
    model.bodyYaw = yaw;
  });
  // Drawn above the page so it shows inside cards (setup, profile), not hidden behind their panels.
  const removeView = engine.addView({ scene, camera, el, over: true });
  return {
    setSkin: (s) => model.setSkin(s),
    swing: () => (swingT = 0),
    dispose() {
      off();
      removeView();
      model.dispose();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
    },
  };
}
