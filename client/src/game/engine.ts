/**
 * The 3D view shared by the menus and matches: one WebGL canvas behind the interface, the sky, clouds, lights,
 * the Low / Medium / High presets, and a frame-rate governor that lowers render sharpness for a moment when the
 * game starts to stutter (section 4: steady 60 FPS on Low on a school Chromebook).
 */
import * as THREE from 'three';
import { settings, type Quality } from '../core/settings.ts';
import { MAPS } from '../../../shared/src/world/maps.ts';
import type { MapDef } from '../../../shared/src/world/world.ts';
import { buildWorld, type WorldMeshes } from './world-mesh.ts';
import { loadAtlas, loadImage, type Atlas } from './textures.ts';

export const QUALITY: Record<Quality, { dpr: number; fog: [number, number]; clouds: boolean; particles: number; scale: number; scenery: boolean }> = {
  // Scenery past the arena is hidden on Low: its fog ends at 72 blocks, so it would barely show.
  low: { dpr: 1, fog: [36, 72], clouds: true, particles: 0.5, scale: 0.8, scenery: false },
  medium: { dpr: 1, fog: [56, 110], clouds: true, particles: 0.8, scale: 1, scenery: true },
  high: { dpr: 1.5, fog: [80, 150], clouds: true, particles: 1, scale: 1, scenery: true },
};

type Hook = (dt: number, now: number) => void;

/** A small extra 3D view drawn into a page element's box (the character on Home, the look picker). */
export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  el: HTMLElement;
  /** Draw above the page (inside cards and panels) instead of in the world canvas behind it. */
  over?: boolean;
}

class Engine {
  renderer: THREE.WebGLRenderer | null = null;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400);
  private hooks = new Set<Hook>();
  private views = new Set<View>();
  /** A see-through canvas above the page for character previews that sit inside cards; made on first use. */
  private over: THREE.WebGLRenderer | null = null;
  private overFailed = false;
  private overDrawn = false;
  /** When false the world is not drawn (a plain screen over the page background). */
  showWorld = true;
  private last = 0;
  private running = false;
  private world: { id: string; mesh: WorldMeshes; map: MapDef; own: boolean } | null = null;
  /** The shown map's far scenery and endless surface (lava sea, jungle canopy): kept while that map is shown. */
  private scenery: { id: string; far: THREE.Group; dispose(): void } | null = null;
  private worldGroup = new THREE.Group();
  readonly dynamic = new THREE.Group();
  private sky: THREE.Mesh | null = null;
  private clouds: THREE.Mesh | null = null;
  private sun: THREE.Mesh | null = null;
  // governor and frame rate
  governor = 1;
  fps = 60;
  private frames = 0;
  private fpsT = 0;
  private slowFor = 0;
  private fastFor = 0;
  private lastFrameMs = 16.7;
  private fpsEl: HTMLElement | null = null;
  failed = false;

  /** Create the canvas. Returns false when WebGL is not available (the menus still work). */
  init(): boolean {
    if (this.renderer) return true;
    try {
      const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.domElement.className = 'gfx';
      r.domElement.setAttribute('aria-hidden', 'true');
      document.body.prepend(r.domElement);
      this.renderer = r;
    } catch {
      this.failed = true;
      document.body.classList.add('no-gl');
      return false;
    }
    this.scene.add(this.worldGroup, this.dynamic);
    const amb = new THREE.AmbientLight(0xffffff, 1.0);
    const sunLight = new THREE.DirectionalLight(0xfff2dd, 1.35);
    sunLight.position.set(-0.4, 1, 0.55);
    const fill = new THREE.DirectionalLight(0xc9d6ff, 0.35);
    fill.position.set(0.5, 0.2, -0.8);
    this.scene.add(amb, sunLight, fill);
    addEventListener('resize', () => this.resize());
    settings.on((_, ch) => {
      if (ch.some((k) => ['quality', 'renderScale', 'fov', 'showFps'].includes(k))) this.applyQuality();
    });
    this.applyQuality();
    this.start();
    return true;
  }

  get quality() {
    return QUALITY[settings.s.quality];
  }

  applyQuality(): void {
    const q = this.quality;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = q.fog[0];
      this.scene.fog.far = q.fog[1];
    }
    if (this.clouds) this.clouds.visible = q.clouds;
    if (this.scenery) this.scenery.far.visible = q.scenery;
    this.camera.fov = settings.s.fov;
    this.resize();
    if (settings.s.showFps && !this.fpsEl) {
      this.fpsEl = document.createElement('div');
      this.fpsEl.className = 'fps';
      document.body.append(this.fpsEl);
    } else if (!settings.s.showFps && this.fpsEl) {
      this.fpsEl.remove();
      this.fpsEl = null;
    }
  }

  resize(): void {
    const r = this.renderer;
    if (!r) return;
    const q = this.quality;
    const ratio = Math.min(devicePixelRatio || 1, q.dpr) * settings.s.renderScale * q.scale * this.governor;
    r.setPixelRatio(Math.max(0.35, ratio));
    r.setSize(innerWidth, innerHeight, false);
    r.domElement.style.width = '100%';
    r.domElement.style.height = '100%';
    if (this.over) {
      this.over.setPixelRatio(Math.max(0.35, ratio));
      this.over.setSize(innerWidth, innerHeight, false);
    }
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
  }

  on(f: Hook): () => void {
    this.hooks.add(f);
    return () => this.hooks.delete(f);
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.lastFrameMs = now - this.last;
      this.last = now;
      for (const f of this.hooks) {
        try {
          f(dt, now);
        } catch (e) {
          console.error(e);
        }
      }
      if (this.clouds?.visible) (this.clouds.material as THREE.MeshBasicMaterial).map!.offset.x += dt * 0.0016;
      if (this.sky) this.sky.position.copy(this.camera.position);
      if (this.sun) this.sun.position.copy(this.camera.position).add(new THREE.Vector3(-150, 220, 130));
      const r = this.renderer!;
      r.setScissorTest(false);
      if (this.showWorld) r.render(this.scene, this.camera);
      else r.clear();
      this.renderViews(r, false);
      this.renderOver();
      this.measure(dt);
    };
    requestAnimationFrame(loop);
  }

  addView(v: View): () => void {
    this.views.add(v);
    return () => this.views.delete(v);
  }

  private overlay(): THREE.WebGLRenderer | null {
    if (this.over || this.overFailed) return this.over;
    try {
      const r = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance', stencil: false });
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.setClearColor(0x000000, 0);
      r.domElement.className = 'gfx-over';
      r.domElement.setAttribute('aria-hidden', 'true');
      document.body.append(r.domElement);
      this.over = r;
      this.resize();
    } catch {
      this.overFailed = true; // then these views draw in the world canvas like the rest
    }
    return this.over;
  }

  /** Character previews above the page: cleared every frame, hidden when there is nothing to draw. */
  private renderOver(): void {
    let any = false;
    for (const v of this.views) if (v.over) any = true;
    if (!any) {
      if (this.over && this.overDrawn) {
        this.over.clear();
        this.over.domElement.style.display = 'none';
        this.overDrawn = false;
      }
      return;
    }
    const o = this.overlay();
    if (!o) return;
    o.domElement.style.display = '';
    o.setScissorTest(false);
    o.clear();
    this.renderViews(o, true);
    this.overDrawn = true;
  }

  private renderViews(r: THREE.WebGLRenderer, over: boolean): void {
    if (!this.views.size) return;
    const H = innerHeight;
    // Views asking to be drawn above the page go to the overlay, unless it could not be made.
    const wantOver = (v: View) => !!v.over && !this.overFailed;
    r.autoClear = false;
    for (const v of this.views) {
      if (wantOver(v) !== over) continue;
      if (!v.el.isConnected) continue;
      const b = v.el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > H) continue;
      // Clip to the scrolling content area so the view never draws over the side bar or top bar.
      const clip = (v.el.closest('.main') ?? document.body).getBoundingClientRect();
      const x0 = Math.max(b.left, clip.left), x1 = Math.min(b.right, clip.right);
      const y0 = Math.max(b.top, clip.top), y1 = Math.min(b.bottom, clip.bottom);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      v.camera.aspect = b.width / b.height;
      v.camera.updateProjectionMatrix();
      r.setViewport(b.left, H - b.bottom, b.width, b.height);
      r.setScissor(x0, H - y1, x1 - x0, y1 - y0);
      r.setScissorTest(true);
      r.clearDepth();
      r.render(v.scene, v.camera);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
    r.autoClear = true;
  }

  /** Frame rate, and the governor: below 55 FPS for 2 s lowers sharpness; above 59 for 6 s brings it back. */
  private measure(dt: number): void {
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 0.5) {
      this.fps = this.frames / this.fpsT;
      this.frames = 0;
      this.fpsT = 0;
      if (this.fpsEl) this.fpsEl.textContent = `${Math.round(this.fps)} FPS${this.governor < 1 ? ` · ${Math.round(this.governor * 100)}%` : ''}`;
      if (!settings.s.autoLower || document.hidden) return;
      if (this.fps < 55) {
        this.slowFor += 0.5;
        this.fastFor = 0;
        if (this.slowFor >= 2 && this.governor > 0.55) {
          this.governor = Math.max(0.55, this.governor - 0.1);
          this.slowFor = 0;
          this.resize();
        }
      } else if (this.fps > 59) {
        this.fastFor += 0.5;
        this.slowFor = 0;
        if (this.fastFor >= 6 && this.governor < 1) {
          this.governor = Math.min(1, this.governor + 0.1);
          this.fastFor = 0;
          this.resize();
        }
      }
    }
    void this.lastFrameMs;
  }

  /**
   * Show a map. With only an id the engine makes and keeps its own copy (the menus). A duel passes its own map so
   * the blocks players place and break, and the water they pour, show up (see worldChanged).
   */
  async setMap(id: string, given?: MapDef): Promise<MapDef> {
    if (given ? this.world?.map === given : this.world?.id === id && this.world.own) return this.world!.map;
    const map = given ?? (MAPS[id] ?? MAPS['cloudstep']!)();
    const atlas = await loadAtlas();
    // Another call may have finished while the atlas loaded.
    if (given ? this.world?.map === given : this.world?.id === id && this.world.own) return this.world!.map;
    const mesh = buildWorld(map.world, atlas, minDrawY(map));
    if (this.world) {
      this.worldGroup.remove(this.world.mesh.group);
      this.world.mesh.dispose();
    }
    this.world = { id: map.id, mesh, map, own: !given };
    this.worldGroup.add(mesh.group);
    this.buildSky(map);
    void this.showScenery(map, atlas);
    return map;
  }

  /** Scenery has no collision and never changes, so it is built once per map shown, not per match. */
  private async showScenery(map: MapDef, atlas: Atlas): Promise<void> {
    if (this.scenery?.id === map.id) return;
    this.scenery?.dispose();
    const group = new THREE.Group();
    const far = new THREE.Group();
    far.visible = this.quality.scenery;
    group.add(far);
    const undo: (() => void)[] = [];
    const entry = {
      id: map.id,
      far,
      dispose: () => {
        this.worldGroup.remove(group);
        for (const u of undo) u();
      },
    };
    this.scenery = entry;
    this.worldGroup.add(group);
    if (map.backdrop) {
      const bd = map.backdrop();
      const mesh = buildWorld(bd.world, atlas, minDrawY(map) - bd.at[1]);
      mesh.group.position.set(bd.at[0], bd.at[1], bd.at[2]);
      far.add(mesh.group);
      undo.push(() => mesh.dispose());
    }
    if (map.plane) {
      const plane = await planeMesh(map.plane, atlas, map.world.sx / 2, map.world.sz / 2);
      const mat = plane.material as THREE.MeshBasicMaterial;
      const free = () => {
        plane.geometry.dispose();
        mat.map?.dispose();
        mat.dispose();
      };
      if (this.scenery !== entry) return free();
      group.add(plane);
      undo.push(free);
    }
  }

  /** Cells of the shown map changed (placed, broken, water flowing, the round's reset): draw them again. */
  worldChanged(cells: [number, number, number][]): void {
    if (cells.length) this.world?.mesh.update(cells);
  }

  get map(): MapDef | null {
    return this.world?.map ?? null;
  }

  private buildSky(map: MapDef): void {
    const top = new THREE.Color(map.skyTop), hor = new THREE.Color(map.skyHorizon);
    this.scene.background = hor.clone();
    this.scene.fog = new THREE.Fog(map.fog, this.quality.fog[0], this.quality.fog[1]);
    if (this.sky) this.scene.remove(this.sky);
    const g = new THREE.SphereGeometry(300, 24, 12);
    const pos = g.getAttribute('position');
    const cols: number[] = [];
    const below = hor.clone().lerp(new THREE.Color(map.below === 'lava' ? 0x3a1410 : 0x6f8fc9), 0.6);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 300;
      const c = y >= 0 ? hor.clone().lerp(top, Math.pow(y, 0.55)) : hor.clone().lerp(below, Math.min(1, -y * 2.2));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    if (!this.sun) {
      this.sun = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, depthWrite: false }));
      this.sun.renderOrder = -9;
      this.scene.add(this.sun);
    }
    this.sun.lookAt(this.camera.position);
    if (!this.clouds) {
      // Minecraft-style flat blocky clouds: a pixel pattern on one big plane, drifting slowly.
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d')!;
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const n = Math.sin(x * 0.37 + y * 0.11) + Math.sin(y * 0.29 - x * 0.07) + rnd() * 0.9;
          if (n > 1.15) {
            ctx.fillStyle = 'rgba(255,255,255,0.86)';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
      const t = new THREE.CanvasTexture(c);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(5, 5);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(24, 62, 24);
      m.renderOrder = -5;
      this.clouds = m;
      this.scene.add(m);
    }
    this.clouds.visible = this.quality.clouds;
  }
}

export const engine = new Engine();
export { THREE };

/** Blocks under the map's endless surface are never seen: the surface itself stands for them. */
function minDrawY(map: MapDef): number {
  return map.plane ? Math.floor(map.plane.y) + 1 : 0;
}

/**
 * One flat square 1200 blocks wide under the arena, tiled with a block texture (gaps in a see-through tile filled with
 * `fill`), so the lava sea or the jungle canopy runs on to the fog. Tiles line up with the block grid.
 */
async function planeMesh(p: NonNullable<MapDef['plane']>, atlas: Atlas, cx: number, cz: number): Promise<THREE.Mesh> {
  const im = await loadImage('/assets/atlas.png');
  const i = Math.max(0, atlas.tiles.indexOf(p.tile));
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = `#${p.fill.toString(16).padStart(6, '0')}`;
  g.fillRect(0, 0, 16, 16);
  g.drawImage(im, (i % atlas.cols) * 16, Math.floor(i / atlas.cols) * 16, 16, 16, 0, 0, 16, 16);
  const t = new THREE.CanvasTexture(c);
  const size = 1200;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(size, size);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t }));
  mesh.position.set(cx, p.y, cz);
  return mesh;
}
