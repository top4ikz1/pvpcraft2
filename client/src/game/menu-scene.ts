/**
 * The animated 3D scenes behind and inside the menus (section 22: "an animated 3D scene with my character"):
 * the chosen arena (section 22: menu background, Petal Garden by default) at the chosen time of day, with the camera
 * moving slowly round it (menu-cam.ts), and the player's own character on a stone block,
 * breathing, looking around and now and then swinging the sword. Drag the character to turn it.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { camAt, camPath, type CamPath } from './menu-cam.ts';
import { PlayerModel } from './player-model.ts';
import { buildWorld } from './world-mesh.ts';
import { loadAtlas } from './textures.ts';
import { World, Block } from '../../../shared/src/world/world.ts';
import { settings } from '../core/settings.ts';
import { EMOTE_SECONDS, POSE_SECONDS } from './poses.ts';
import type { ItemId } from '../../../shared/src/config/game.ts';
import { Effects } from './effects.ts';
import { fxProfile } from './fx-pack.ts';
import { accentHex } from '../core/theme.ts';
import { loading } from '../core/loading.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { account } from '../core/account.ts';

let drift: (() => void) | null = null;
/** Seconds the camera has been going round; it goes on from there when the menus come back after a match. */
let turn = 0;
let watching = false;
/** Bumped by stopMenuWorld: a menu world still loading when a match starts must not take the camera afterwards. */
let menuGen = 0;

let windowEl: HTMLElement | null = null;
/** Bring the arena into this part of the screen instead of the middle (the setup's window onto it), until it is gone. */
export function menuWindow(el: HTMLElement | null): void {
  windowEl = el;
}
function aimAtWindow(): void {
  const c = engine.camera, b = windowEl?.isConnected ? windowEl.getBoundingClientRect() : null;
  if (!b || b.width < 40) return centered();
  const W = innerWidth, H = innerHeight, x = Math.round(W / 2 - b.left - b.width / 2), y = Math.round(H / 2 - b.top - b.height / 2);
  // The arena fills about 60% of a wide screen: smaller, until it fits the window.
  const zoom = Math.min(1, b.width / (W * 0.6));
  const v = c.view;
  if (v?.enabled && v.offsetX === x && v.offsetY === y && v.fullWidth === W && v.fullHeight === H && c.zoom === zoom) return;
  c.zoom = zoom;
  c.setViewOffset(W, H, x, y, W, H);
}
function centered(): void {
  const c = engine.camera;
  if (!c.view?.enabled) return;
  c.zoom = 1;
  c.clearViewOffset();
}

/** Show the menu world behind the interface. Safe to call again; only one drift runs. */
export async function showMenuWorld(): Promise<void> {
  if (!engine.init()) {
    loading.bootDone();
    return;
  }
  const gen = menuGen;
  engine.showWorld = true;
  engine.setTime(settings.s.menuTime);
  // The start-up screen's bar follows the menu world being built, and the screen fades once it is there.
  const booting = loading.booting;
  if (booting) engine.covered = true;
  await engine.setMap(settings.s.menuMap, undefined, (f) => loading.bootProgress(0.3 + f * 0.45));
  if (booting && gen === menuGen) {
    await engine.warm((f) => loading.bootProgress(0.75 + f * 0.25));
    if (gen === menuGen) engine.covered = false;
  }
  loading.bootDone();
  // A match started while the menu map loaded (a refresh rejoining a duel, or Play pressed at once): the match keeps
  // the camera and its own world. Before 2026-12-15 the menu drift started here anyway and held the camera in the sky.
  if (gen !== menuGen) return;
  if (!watching) {
    // A new menu background shows at once while the menus are up.
    watching = true;
    settings.on((s, ch) => {
      if (!drift || !(ch.includes('menuMap') || ch.includes('menuTime'))) return;
      engine.setTime(s.menuTime);
      void engine.setMap(s.menuMap);
    });
  }
  if (drift) return;
  let path: CamPath | null = null, key = '';
  drift = engine.on((dt) => {
    aimAtWindow();
    const map = engine.map;
    if (!map) return;
    const v = map.view, how = settings.s.reducedMotion ? 'still' : settings.s.menuCam, c = engine.camera;
    c.rotation.order = 'YXZ';
    // Another arena or another way to move; the scenery round it comes a moment after the arena.
    const now = `${map.id} ${how} ${engine.sceneryUp}`;
    if (now !== key) {
      if (!key.startsWith(`${map.id} ${how} `)) turn = 0;
      key = now;
      path = how === 'still' ? null : camPath(map, (x, y, z) => engine.solidAt(x, y, z), how);
    }
    turn += Math.min(0.1, dt);
    if (!path) {
      c.position.set(v.x, v.y, v.z);
      c.rotation.set((-v.pitch * Math.PI) / 180, Math.PI - (v.yaw * Math.PI) / 180, 0);
      return;
    }
    const at = camAt(path, turn);
    c.position.set(at.x, at.y, at.z);
    c.rotation.set(at.pitch, at.yaw, 0);
  });
}

/** The match takes the camera over. */
export function stopMenuWorld(): void {
  menuGen++;
  drift?.();
  drift = null;
  centered();
  // Matches are played in daylight, except in Crystal Cavern, which is always dark (the engine reads map.night).
  engine.setTime('day');
}

export interface CharacterView {
  setSkin(skin: string): void;
  swing(): void;
  /** Play a victory pose or emote once (Customize preview, victory scene). */
  act(id: string, kind: 'pose' | 'emote'): void;
  /** What the character holds (main hand, off hand). */
  setHeld(main: ItemId | null, off?: ItemId | null): void;
  /** Turn to face this way (degrees). */
  turn(yaw: number): void;
  /** Raise the off-hand shield, its face to the viewer (Customize shows the shield designs this way). */
  block(on: boolean): void;
  /**
   * Show a cosmetic effect in the preview: a swing with its trail, hit particles in front, a strong hit (particles,
   * impact ring and a camera shake, as the effect pack and sliders set them) or a kill effect beside.
   */
  fx(kind: 'trail' | 'hitfx' | 'strong' | 'kill', id: string): void;
  readonly model: PlayerModel;
  dispose(): void;
}

/** The player's character on a stone block, drawn into `el`. */
/** A victory pose or emote of mine for the menu character (Character poses, AAA part 2): the pose and the emotes
 *  chosen in Customize, unlocked ones only, as in a duel. */
function myMove(): { id: string; kind: 'pose' | 'emote' } | null {
  const pose = gearOf(settings.s.gear).pose;
  const all = [
    ...(account.has('pose', pose) ? [{ id: pose, kind: 'pose' as const }] : []),
    ...settings.s.emotes.filter((id) => account.has('emote', id)).map((id) => ({ id, kind: 'emote' as const })),
  ];
  return all[Math.floor(Math.random() * all.length)] ?? null;
}

/**
 * The player's character on a stone block, drawn into `el`. With `poses` (Home, Profile) it now and then does the
 * player's victory pose or an emote instead of a swing, while Character poses is on.
 */
export function characterView(el: HTMLElement, skin: string, o: { yaw?: number; plinth?: boolean; poses?: boolean } = {}): CharacterView | null {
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
  let blocking = false;
  let age = 0, swingT = -1, nextSwing = 3, idle = 0;
  let act: { id: string; t: number; len: number } | null = null;
  let dragging = false, lastX = 0;
  let fx: Effects | null = null;
  // Camera shake of a strong hit (Settings preview): 0 to 1, fading out.
  let shake = 0;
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
        // Every second idle move is a pose or an emote when the view allows it (the first one stays a swing).
        const move = o.poses && settings.s.menuPoses && !act && ++idle % 2 === 0 ? myMove() : null;
        if (move) act = { id: move.id, t: 0, len: move.kind === 'pose' ? POSE_SECONDS : EMOTE_SECONDS };
        else swingT = 0;
        nextSwing = 5 + Math.random() * 4;
      }
    }
    if (act) {
      act.t += dt;
      if (act.t > act.len) act = null;
      nextSwing = Math.max(nextSwing, 2);
    }
    if (swingT >= 0) {
      swingT += dt * 20 / 6; // Minecraft's swing lasts 6 ticks
      if (swingT >= 1) swingT = -1;
    }
    const headYaw = still ? 0 : Math.sin(age * 0.02) * 22;
    model.update({
      x: 0, y: base, z: 0, yaw: yaw + headYaw, pitch: still ? 4 : 4 + Math.sin(age * 0.013) * 6, moving: false,
      attack: swingT > 0 ? swingT : 0, crouch: false, age, hurt: 0, dead: false, dt, groundY: base, visible: true,
      act: act ? { id: act.id, t: act.t } : null, using: blocking ? 'shield' : 'none', useOff: blocking,
    });
    model.bodyYaw = yaw;
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 3.5);
      const a = shake * 0.07;
      camera.position.set((Math.random() - 0.5) * a, base + 1.25 + (Math.random() - 0.5) * a, 6.2);
      camera.lookAt(look);
    } else if (camera.position.x !== 0) {
      camera.position.set(0, base + 1.25, 6.2);
      camera.lookAt(look);
    }
    if (fx) fx.frame(dt, camera, el.getBoundingClientRect().height * (engine.renderer?.getPixelRatio() ?? 1));
  });
  // Drawn above the page so it shows inside cards (setup, profile), not hidden behind their panels.
  const removeView = engine.addView({ scene, camera, el, over: true, wide: 1.05 });
  return {
    setSkin: (s) => model.setSkin(s),
    swing: () => (swingT = 0),
    act: (id, kind) => {
      act = { id, t: 0, len: kind === 'pose' ? POSE_SECONDS : EMOTE_SECONDS };
      swingT = -1;
    },
    setHeld: (main, off = null) => model.setItems(main, off),
    turn: (y) => (yaw = y),
    block: (on) => (blocking = on),
    fx(kind, id) {
      fx ??= new Effects(document.createElement('div'), scene, true);
      const r = (yaw * Math.PI) / 180, fx0 = -Math.sin(r), fz0 = Math.cos(r), rx = -Math.cos(r), rz = -Math.sin(r);
      if (kind === 'trail') {
        swingT = 0;
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, a = 0.95 - 1.7 * t, hgt = 0.32 - 0.8 * t, d = 0.95;
          pts.push([(fx0 * Math.cos(a) + rx * Math.sin(a)) * d, base + 1.5 + hgt, (fz0 * Math.cos(a) + rz * Math.sin(a)) * d]);
        }
        fx.trailArc(id, pts, 1, accentHex());
      } else if (kind === 'hitfx' || kind === 'strong') {
        swingT = 0;
        // In front of the chest, between the character and the camera.
        const strong = kind === 'strong';
        fx.hitFx(id, fx0 * 0.5, base + 1.25, 0.9, strong ? 12 : 7, accentHex());
        if (strong) {
          fx.impact(fx0 * 0.5, base + 1.25, 0.9, true);
          shake = Math.min(1, fxProfile().shake);
        }
      } else fx.killFx(id, rx * -0.8, base, rz * -0.8);
    },
    model,
    dispose() {
      off();
      fx?.dispose();
      removeView();
      model.dispose();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
    },
  };
}
