/**
 * The 3D view shared by the menus and matches: one WebGL canvas behind the interface, the sky, clouds, lights,
 * the Low / Medium / High presets, and a frame-rate governor that lowers render sharpness for a moment when the
 * game starts to stutter (section 4: steady 60 FPS on Low on a school Chromebook).
 */
import * as THREE from 'three';
import { settings, type Quality } from '../core/settings.ts';
import type { MenuTime } from '../core/custom.ts';
import { mapOf } from '../../../shared/src/world/maps.ts';
import type { Backdrop, Base, MapDef } from '../../../shared/src/world/world.ts';
import { GoalThings } from './goal-things.ts';
import { buildWorldAsync, type WorldMeshes } from './world-mesh.ts';
import { loadAtlas, loadImage, type Atlas } from './textures.ts';
import { Post, SmoothViews, fancyClouds, fxUniforms, patchSea, sunHalo, worldFxOpts } from './gfx.ts';

/** Settings that change how the world's meshes are built: a change rebuilds them. */
const REBUILD_KEYS = ['shadows', 'water', 'waving', 'smoothLight', 'texSmooth'];

/** Hundreds of pieces that never move: their places are worked out once, not again in every frame. */
function still<T extends THREE.Object3D>(o: T): T {
  o.updateMatrixWorld(true);
  o.updateMatrixWorld = () => {};
  return o;
}

export const QUALITY: Record<Quality, { dpr: number; fog: [number, number]; clouds: boolean; particles: number; scale: number; scenery: boolean }> = {
  // Scenery past the arena is hidden on Low: its fog ends at 72 blocks, so it would barely show.
  low: { dpr: 1, fog: [36, 72], clouds: true, particles: 0.5, scale: 0.8, scenery: false },
  // Medium draws every pixel of a screen Windows shows at 125% or 150%: at 1 the picture was stretched and blocky.
  medium: { dpr: 1.5, fog: [56, 110], clouds: true, particles: 0.8, scale: 1, scenery: true },
  high: { dpr: 1.5, fog: [80, 150], clouds: true, particles: 1, scale: 1, scenery: true },
  ultra: { dpr: 2, fog: [96, 180], clouds: true, particles: 1, scale: 1, scenery: true },
};

type Hook = (dt: number, now: number) => void;

/** A small extra 3D view drawn into a page element's box (the character on Home, the look picker). */
export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  el: HTMLElement;
  /** Draw above the page (inside cards and panels) instead of in the world canvas behind it. */
  over?: boolean;
  /**
   * Draw at least this many box heights wide, past the box's sides when it is narrower: what a character holds is never
   * cut off (owner 2026-12-23: "i want to fully see the thing"). It ends at the card or stage the box is in.
   */
  wide?: number;
}

class Engine {
  renderer: THREE.WebGLRenderer | null = null;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 400);
  private hooks = new Set<Hook>();
  private views = new Set<View>();
  private smoothViews = new SmoothViews();
  /** A see-through canvas above the page for character previews that sit inside cards; made on first use. */
  private over: THREE.WebGLRenderer | null = null;
  private overFailed = false;
  private overDrawn = false;
  /** When false the world is not drawn (a plain screen over the page background). */
  showWorld = true;
  /**
   * A loading screen covers the whole view: nothing 3D is drawn, so the loading bar keeps moving, and the frame-rate
   * checks wait (2026-12-15). The canvas keeps its last picture underneath.
   */
  covered = false;
  private last = 0;
  private running = false;
  private world: { id: string; mesh: WorldMeshes; map: MapDef; own: boolean } | null = null;
  /** The shown map's far scenery and endless surface (lava sea, jungle canopy): kept while that map is shown. */
  private scenery: { id: string; far: THREE.Group; back?: Backdrop; dispose(): void } | null = null;
  private worldGroup = new THREE.Group();
  readonly dynamic = new THREE.Group();
  private sky: THREE.Mesh | null = null;
  private clouds: THREE.Mesh | null = null;
  private sun: THREE.Mesh | null = null;
  private stars: THREE.Points | null = null;
  private amb: THREE.AmbientLight | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  /** World and lighting effects (gfx.ts): glow, colour and smooth edges after drawing; 3D clouds; the sun halo. */
  private post: Post | null = null;
  private cloud3d: THREE.Mesh | null = null;
  private halo: THREE.Sprite | null = null;
  private frameNo = 0;
  /** Counts setMap calls: only the newest one may change the shown world. */
  private mapReq = 0;
  /** A map being built a little each frame, and the cells that changed in it meanwhile (applied when it is done). */
  private building: { map: MapDef; cells: [number, number, number][] } | null = null;
  /** Counts world rebuilds after a settings change: only the newest one is put on screen. */
  private refreshReq = 0;
  /** Towards the sun (or moon) in world space; also the shadows' direction. */
  private sunDir = new THREE.Vector3(-0.5, 0.73, 0.43).normalize();
  /** Time of day of the menu background (section 22). Matches always use the map's own daylight. */
  private tod: MenuTime = 'day';
  // governor and frame rate
  governor = 1;
  fps = 60;
  private frames = 0;
  private fpsT = 0;
  private slowFor = 0;
  private fastFor = 0;
  /**
   * The governor may not go back above this until `capUntil` (ms): raising it there made the frame rate drop again, and
   * going up and down every few seconds showed as the picture pulsing between sharp and blurry (owner 2026-12-15:
   * "theres like flickering").
   */
  private cap = 1;
  private capUntil = 0;
  private raisedAt = -1e9;
  private sizeKey = '';
  /** The governor changed the resolution: resize before the next frame is drawn (resizing clears the picture). */
  private resizeNext = false;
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
    this.scene.add(amb, sunLight, fill, sunLight.target);
    this.renderer!.shadowMap.type = THREE.PCFShadowMap;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 320;
    sunLight.shadow.bias = -0.0004;
    this.amb = amb;
    this.sunLight = sunLight;
    this.fillLight = fill;
    this.applyLight();
    addEventListener('resize', () => this.resize());
    let glowOn = settings.s.glow > 0;
    let edgesOn = settings.s.antiAlias !== 'off';
    settings.on((_, ch) => {
      if (ch.some((k) => ['quality', 'renderScale', 'fov', 'showFps'].includes(k))) this.applyQuality();
      // Glow going on or off changes how bright glowing blocks are built; moving the slider does not.
      const glowFlip = glowOn !== settings.s.glow > 0;
      glowOn = settings.s.glow > 0;
      const edgesFlip = edgesOn !== (settings.s.antiAlias !== 'off');
      edgesOn = settings.s.antiAlias !== 'off';
      if (ch.includes('antiAlias')) this.smoothViews.dispose();
      // The canvas above the page is made again with or without smooth edges (it is made on its first use).
      if (edgesFlip && this.over) {
        this.over.dispose();
        this.over.forceContextLoss();
        this.over.domElement.remove();
        this.over = null;
      }
      if (glowFlip || edgesFlip || ch.some((k) => REBUILD_KEYS.includes(k))) this.refreshWorld();
      if (ch.some((k) => ['shadows', 'glow', 'antiAlias', 'soften', 'colour', 'clouds', 'sunGlow'].includes(k))) this.applyFx();
    });
    this.applyQuality();
    this.applyFx();
    this.start();
    return true;
  }

  get quality() {
    return QUALITY[settings.s.quality];
  }

  /**
   * The fog for this quality on this map: never so close that a player at one spawn cannot see the other spawn,
   * so the big maps stay fair on Low (their spawns are further apart than Low's fog).
   */
  private fogRange(map = this.world?.map): [number, number] {
    const q = this.quality.fog;
    if (!map || map.spawns.length < 2) return q;
    const [a, b] = map.spawns as [MapDef['spawns'][0], MapDef['spawns'][0]];
    const far = Math.max(q[1], Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) + 24);
    return [Math.max(q[0], far * 0.5), far];
  }

  applyQuality(): void {
    const q = this.quality;
    if (this.scene.fog instanceof THREE.Fog) [this.scene.fog.near, this.scene.fog.far] = this.fogRange();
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
    // Resizing clears the canvas and its buffers: only when something really changed.
    const key = `${ratio.toFixed(3)} ${innerWidth}x${innerHeight} ${this.post ? 1 : 0} ${this.over ? 1 : 0}`;
    if (key === this.sizeKey) return;
    this.sizeKey = key;
    r.setPixelRatio(Math.max(0.35, ratio));
    r.setSize(innerWidth, innerHeight, false);
    r.domElement.style.width = '100%';
    r.domElement.style.height = '100%';
    this.post?.setSize(innerWidth, innerHeight, Math.max(0.35, ratio));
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
      // Until 2026-12-22 this ran at the end of a frame and left it black: a flicker on every step.
      if (this.resizeNext) {
        this.resizeNext = false;
        this.resize();
      }
      for (const f of this.hooks) {
        try {
          f(dt, now);
        } catch (e) {
          console.error(e);
        }
      }
      if (this.clouds?.visible) (this.clouds.material as THREE.MeshBasicMaterial).map!.offset.x += dt * 0.0016;
      if (this.cloud3d?.visible) {
        // Drift along x at the flat clouds' speed, wrapping by one pattern width round the camera.
        const span = this.cloud3d.userData['span'] as number;
        this.cloud3d.userData['off'] = ((this.cloud3d.userData['off'] as number ?? 0) + dt * 1.2) % span;
        const base = Math.floor(this.camera.position.x / span) * span + span / 2;
        this.cloud3d.position.x = base + (this.cloud3d.userData['off'] as number);
        this.cloud3d.position.z = Math.floor(this.camera.position.z / span) * span + span / 2;
      }
      if (this.world?.own && this.showWorld) this.things?.still(now / 1000);
      if (this.sky) this.sky.position.copy(this.camera.position);
      if (this.sun) this.sun.position.copy(this.camera.position).addScaledVector(this.sunDir, this.time === 'sunset' ? 290 : 272);
      if (this.halo) this.halo.position.copy(this.sun?.position ?? this.camera.position);
      if (this.stars) this.stars.position.copy(this.camera.position);
      if (this.covered) return;
      this.frameFx(dt);
      const r = this.renderer!;
      r.setScissorTest(false);
      if (this.showWorld && this.post) this.post.render(dt);
      else if (this.showWorld) r.render(this.scene, this.camera);
      else r.clear();
      this.renderViews(r, false);
      this.renderOver();
      this.measure(dt);
    };
    requestAnimationFrame(loop);
  }

  addView(v: View): () => void {
    this.views.add(v);
    return () => {
      this.smoothViews.forget(v);
      this.views.delete(v);
    };
  }

  private overlay(): THREE.WebGLRenderer | null {
    if (this.over || this.overFailed) return this.over;
    try {
      const r = new THREE.WebGLRenderer({ antialias: settings.s.antiAlias !== 'off', alpha: true, powerPreference: 'high-performance', stencil: false });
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
      const box = v.el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2 || box.bottom < 0 || box.top > H) continue;
      const more = Math.max(0, box.height * (v.wide ?? 0) - box.width) / 2;
      const b = { left: box.left - more, right: box.right + more, width: box.width + more * 2, top: box.top, bottom: box.bottom, height: box.height };
      // Clip to the scrolling content area so the view never draws over the side bar or top bar.
      const clip = (v.el.closest('.main') ?? document.body).getBoundingClientRect(), own = more ? v.el.closest('.card, .rstage')?.getBoundingClientRect() : undefined;
      const x0 = Math.max(b.left, clip.left, own?.left ?? -1e9), x1 = Math.min(b.right, clip.right, own?.right ?? 1e9);
      const y0 = Math.max(b.top, clip.top), y1 = Math.min(b.bottom, clip.bottom);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      v.camera.aspect = b.width / b.height;
      v.camera.updateProjectionMatrix();
      const place = () => {
        r.setViewport(b.left, H - b.bottom, b.width, b.height);
        r.setScissor(x0, H - y1, x1 - x0, y1 - y0);
        r.setScissorTest(true);
      };
      if (!over && settings.s.antiAlias !== 'off') {
        const k = r.getPixelRatio();
        this.smoothViews.draw(r, v, v.scene, v.camera, b.width * k, b.height * k, place);
        continue;
      }
      place();
      r.clearDepth();
      r.render(v.scene, v.camera);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
    r.autoClear = true;
  }

  /** Frame rate, and the governor: below 55 FPS for 2 s lowers sharpness; above 59 for 6 s brings it back. */
  /**
   * Get a new arena onto the graphics card behind a loading screen, so its first frame does not stall: the shaders
   * are compiled (in the background where the browser can), then the arena's pieces are drawn a few per frame into a
   * tiny picture nobody sees, which is what hands their shapes to the graphics card. Measured 2026-12-15: the first
   * frame of an arena took 774 ms (68 pieces at once); now the pieces go over several short frames and the loading
   * bar keeps moving.
   */
  async warm(onProgress?: (f: number) => void): Promise<void> {
    const r = this.renderer;
    if (!r) return;
    try {
      // In the background where the browser can; elsewhere at once, still behind the loading screen.
      if (r.extensions.has('KHR_parallel_shader_compile')) await r.compileAsync(this.scene, this.camera);
      else r.compile(this.scene, this.camera);
    } catch {
      // Compiling happens on the first frame instead.
    }
    // Everything drawn: the arena's pieces, and the players, held items, sky and scenery (measured: drawing those all
    // in the first step alone blocked the page for 1.2 s in a test).
    const parts: THREE.Mesh[] = [];
    this.scene.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh || (o as unknown as THREE.Points).isPoints || (o as unknown as THREE.Line).isLine) parts.push(o as THREE.Mesh);
    });
    if (!parts.length) return;
    const culled = parts.map((m) => m.frustumCulled);
    for (const m of parts) {
      m.visible = false;
      m.frustumCulled = false;
    }
    // A render target gives the shaders the post-processing path uses; the plain path draws into one canvas pixel.
    const tiny = this.post ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) : null;
    const frame = () => new Promise<void>((res) => requestAnimationFrame(() => res()));
    let n = 1;
    try {
      for (let i = 0; i < parts.length; ) {
        const batch = parts.slice(i, i + n);
        for (const m of batch) m.visible = true;
        const t = performance.now();
        if (tiny) {
          r.setRenderTarget(tiny);
          r.render(this.scene, this.camera);
          r.setRenderTarget(null);
        } else {
          r.setScissor(0, 0, 1, 1);
          r.setScissorTest(true);
          r.render(this.scene, this.camera);
          r.setScissorTest(false);
        }
        const ms = performance.now() - t;
        for (const m of batch) m.visible = false;
        i += batch.length;
        onProgress?.(i / parts.length);
        // About a frame's worth of work at a time.
        n = ms < 8 ? n * 2 : ms > 24 ? Math.max(1, n >> 1) : n;
        await frame();
      }
    } finally {
      parts.forEach((m, k) => {
        m.visible = true;
        m.frustumCulled = culled[k]!;
      });
      tiny?.dispose();
    }
  }

  private measure(dt: number): void {
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 0.5) {
      this.fps = this.frames / this.fpsT;
      this.frames = 0;
      this.fpsT = 0;
      if (this.fpsEl) this.fpsEl.textContent = `${Math.round(this.fps)} FPS${this.governor < 1 ? ` · ${Math.round(this.governor * 100)}%` : ''}`;
      if (!settings.s.autoLower || document.hidden) return;
      const now = performance.now();
      if (this.fps < 52) {
        this.slowFor += 0.5;
        this.fastFor = 0;
        if (this.slowFor >= 3 && this.governor > 0.55) {
          // Too slow right after going up: that step was too far; stay below it for two minutes.
          if (now - this.raisedAt < 15000) {
            this.cap = this.governor - 0.1;
            this.capUntil = now + 120000;
          }
          this.governor = Math.max(0.55, +(this.governor - 0.1).toFixed(2));
          this.slowFor = 0;
          this.resizeNext = true;
        }
      } else if (this.fps > 58) {
        this.fastFor += 0.5;
        this.slowFor = 0;
        const top = now < this.capUntil ? this.cap : 1;
        if (this.fastFor >= 10 && this.governor < top - 0.001) {
          this.governor = Math.min(top, +(this.governor + 0.1).toFixed(2));
          this.fastFor = 0;
          this.raisedAt = now;
          this.resizeNext = true;
        }
      } else {
        this.slowFor = Math.max(0, this.slowFor - 0.5);
        this.fastFor = 0;
      }
    }
    void this.lastFrameMs;
  }

  /**
   * Show a map. With only an id the engine makes and keeps its own copy (the menus). A duel passes its own map so
   * the blocks players place and break, and the water they pour, show up (see worldChanged).
   */
  /** The arena drawn now is out of date: the next setMap builds it again (it stays on screen until then). */
  dropMap(): void {
    this.stale = true;
  }
  private stale = false;
  /** Flags, beds and gems of the shown arena; the match moves them (frame), in the menus they stand in their places. */
  things: GoalThings | null = null;
  /** `bases`: the ones in play, for a match of two teams on an arena for four. */
  async setMap(id: string, given?: MapDef, onProgress?: (f: number) => void, bases?: Base[]): Promise<MapDef> {
    if (!this.stale && (given ? this.world?.map === given : this.world?.id === id && this.world.own)) {
      onProgress?.(1);
      return this.world!.map;
    }
    const again = this.stale;
    this.stale = false;
    const req = ++this.mapReq;
    const map = given ?? mapOf(id);
    const atlas = await loadAtlas();
    // Another call may have finished while the atlas loaded, or a newer one was made (the newest wins: a menu map
    // still loading must not replace the duel's world).
    if (!again && (given ? this.world?.map === given : this.world?.id === id && this.world.own)) return this.world!.map;
    if (req !== this.mapReq) return map;
    // Built a few milliseconds at a time (no freeze); the old world stays on screen until the new one is ready.
    const building = { map, cells: [] as [number, number, number][] };
    this.building = building;
    const mesh = await buildWorldAsync(map.world, atlas, minDrawY(map), map.night ? 'night' : 'day', worldFxOpts(), onProgress);
    if (this.building === building) this.building = null;
    if (req !== this.mapReq) {
      mesh.dispose();
      return map;
    }
    if (building.cells.length) mesh.update(building.cells);
    if (this.world) {
      this.worldGroup.remove(this.world.mesh.group);
      this.world.mesh.dispose();
    }
    this.world = { id: map.id, mesh, map, own: !given };
    this.worldGroup.add(still(mesh.group));
    // Flags, beds and gems, in the arenas that have them.
    this.things?.dispose();
    this.things = map.bases ? new GoalThings(map, bases ?? map.bases) : null;
    if (this.things) {
      this.things.still(0);
      this.dynamic.add(this.things.group);
    }
    this.buildSky(map);
    void this.showScenery(map, atlas);
    return map;
  }

  /** Is there a block here, of the arena or of the scenery round it (for the camera behind the menus)? */
  solidAt(x: number, y: number, z: number): boolean {
    const w = this.world?.map.world, b = this.scenery?.back;
    return !!w?.solid(Math.floor(x), Math.floor(y), Math.floor(z)) || !!b?.world.solid(Math.floor(x) - b.at[0], Math.floor(y) - b.at[1], Math.floor(z) - b.at[2]);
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
    const entry: { id: string; far: THREE.Group; back?: Backdrop; dispose(): void } = {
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
      const bd = entry.back = map.backdrop();
      // Far scenery never takes shadows (it is outside the shadow map) and never sways; built between frames too.
      const mesh = await buildWorldAsync(bd.world, atlas, minDrawY(map) - bd.at[1], map.night ? 'night-sky' : 'day', { ...worldFxOpts(), shadows: false, waving: false });
      if (this.scenery !== entry) return mesh.dispose();
      mesh.group.position.set(bd.at[0], bd.at[1], bd.at[2]);
      far.add(still(mesh.group));
      undo.push(() => mesh.dispose());
    }
    if (map.plane) {
      const plane = await planeMesh(map.plane, atlas, map.world.sx / 2, map.world.sz / 2);
      const mat = plane.material as THREE.MeshBasicMaterial;
      if (map.plane.tile === 'water' && settings.s.water === 'fancy') patchSea(mat);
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

  /** A world and lighting switch that changes how meshes are built changed: build the shown map's meshes again. */
  private refreshWorld(): void {
    const cur = this.world;
    if (!cur) return;
    const r = ++this.refreshReq;
    void loadAtlas().then(async (atlas) => {
      if (this.world !== cur) return;
      // The old meshes stay on screen while the new ones are built between frames (no freeze on a settings change).
      const building = { map: cur.map, cells: [] as [number, number, number][] };
      this.building = building;
      const mesh = await buildWorldAsync(cur.map.world, atlas, minDrawY(cur.map), cur.map.night ? 'night' : 'day', worldFxOpts());
      if (this.building === building) this.building = null;
      if (this.world !== cur || r !== this.refreshReq) return mesh.dispose();
      if (building.cells.length) mesh.update(building.cells);
      this.worldGroup.remove(cur.mesh.group);
      cur.mesh.dispose();
      cur.mesh = mesh;
      this.worldGroup.add(still(cur.mesh.group));
      this.scenery?.dispose();
      this.scenery = null;
      void this.showScenery(cur.map, atlas);
    });
  }

  /** Shadows, the after-drawing effects, the cloud style and the sun halo, from the settings. */
  private applyFx(): void {
    const r = this.renderer;
    if (!r || !this.sunLight) return;
    const s = settings.s;
    const shadows = s.shadows !== 'off';
    r.shadowMap.enabled = shadows;
    this.sunLight.castShadow = shadows;
    if (shadows) {
      const size = s.shadows === 'sharp' ? 2048 : 1024;
      const R = s.shadows === 'sharp' ? 40 : 44;
      const sh = this.sunLight.shadow;
      if (sh.mapSize.x !== size) {
        sh.mapSize.set(size, size);
        sh.map?.dispose();
        sh.map = null;
      }
      sh.radius = s.shadows === 'sharp' ? 1 : 3;
      const cam = sh.camera;
      [cam.left, cam.right, cam.top, cam.bottom] = [-R, R, R, -R];
      cam.updateProjectionMatrix();
    }
    if (Post.wanted()) {
      if (this.post && this.post.key !== Post.wantedKey()) {
        this.post.dispose();
        this.post = null;
      }
      if (!this.post) {
        this.post = new Post(r, this.scene, this.camera);
        this.sizeKey = '';
      }
      this.post.configure(this.time === 'night');
    } else if (this.post) {
      this.post.dispose();
      this.post = null;
    }
    const space = !!this.world?.map.space || !!this.world?.map.indoors; // no clouds there
    if (this.clouds) this.clouds.visible = s.clouds === 'flat' && !space;
    if (s.clouds === 'fancy' && !this.cloud3d) {
      this.cloud3d = fancyClouds();
      this.scene.add(this.cloud3d);
      if (this.clouds) this.cloud3d.position.y = this.clouds.position.y;
    }
    if (this.cloud3d) this.cloud3d.visible = s.clouds === 'fancy' && !space;
    if (s.sunGlow && !this.halo) {
      this.halo = sunHalo();
      this.scene.add(this.halo);
    }
    if (this.halo) this.halo.visible = s.sunGlow;
    this.resize();
    this.applyLight();
  }

  /** Once a frame: the shared shader values, and the shadow box kept round the camera. */
  private frameFx(dt: number): void {
    fxUniforms.uTime.value += dt;
    fxUniforms.uSunDir.value.copy(this.sunDir);
    fxUniforms.uSunView.value.copy(this.sunDir).transformDirection(this.camera.matrixWorldInverse);
    const light = this.sunLight;
    if (!light?.castShadow) return;
    // The shadow box sits a little ahead of the camera, snapped to whole shadow texels so edges do not crawl.
    const cam = light.shadow.camera;
    const step = (cam.right - cam.left) / light.shadow.mapSize.x;
    const ahead = new THREE.Vector3();
    this.camera.getWorldDirection(ahead);
    ahead.y = 0;
    const c = this.camera.position.clone().addScaledVector(ahead.normalize(), (cam.right - cam.left) * 0.25);
    c.set(Math.round(c.x / step) * step, Math.round(c.y / step) * step, Math.round(c.z / step) * step);
    light.target.position.copy(c);
    light.position.copy(c).addScaledVector(this.sunDir, 150);
    light.target.updateMatrixWorld();
    // Players and items cast shadows too (checked every few frames: they come and go).
    if (++this.frameNo % 15 === 0) {
      this.dynamic.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = !(m.material as THREE.Material).transparent;
      });
    }
  }

  /** Cells of the shown map changed (placed, broken, water flowing, the round's reset): draw them again. */
  worldChanged(cells: [number, number, number][]): void {
    if (!cells.length) return;
    this.world?.mesh.update(cells);
    // A map still being built gets them when it is done.
    if (this.building) this.building.cells.push(...cells);
  }

  /** The scenery round the shown arena is known (or it has none). */
  get sceneryUp(): boolean {
    return !!this.scenery?.back || !this.world?.map.backdrop;
  }
  get map(): MapDef | null {
    return this.world?.map ?? null;
  }

  /** The time of day shown: a night map is always night, other maps follow the menu setting. */
  private get time(): MenuTime {
    return this.forced ?? (this.world?.map.night ? 'night' : this.tod);
  }
  /** Another time of day in a duel, for the owner's pictures (mod menu); null follows the map again. */
  private forced: MenuTime | null = null;
  forceTime(t: MenuTime | null): void {
    if (this.forced === t) return;
    this.forced = t;
    if (this.world) this.buildSky(this.world.map);
    this.applyLight();
  }

  /** The time of day shown now (the held items take its light, view-model.ts). */
  get dayTime(): MenuTime {
    return this.time;
  }

  /** Set the menu background's time of day (sunset and night only ever show behind the menus). */
  setTime(t: MenuTime): void {
    if (this.tod === t) return;
    this.tod = t;
    if (this.world) this.buildSky(this.world.map);
    this.applyLight();
  }

  private applyLight(): void {
    // [ambient colour, strength, sun colour, strength, fill colour, strength, sun height]
    const L = ({
      day: [0xffffff, 1.0, 0xfff2dd, 1.35, 0xc9d6ff, 0.35, 1],
      sunset: [0xffd2b8, 0.78, 0xffa060, 1.2, 0x8a7ad0, 0.4, 0.28],
      night: [0x8ea2d6, 0.46, 0xbfd0ff, 0.45, 0x4a5a90, 0.25, 0.8],
    } as const)[this.time];
    if (!this.amb || !this.sunLight || !this.fillLight) return;
    this.amb.color.setHex(L[0]);
    this.amb.intensity = L[1];
    this.sunLight.color.setHex(L[2]);
    this.sunLight.intensity = L[3];
    this.sunDir.copy(this.time === 'sunset' ? new THREE.Vector3(-230, 40, 170) : new THREE.Vector3(-150, 220, 130)).normalize();
    if (!this.sunLight.castShadow) this.sunLight.position.set(-0.4, L[6], 0.55);
    fxUniforms.uSunCol.value.setHex(L[2]);
    fxUniforms.uShadow.value = this.time === 'night' ? 0.8 : this.time === 'sunset' ? 0.62 : 0.52;
    this.fillLight.color.setHex(L[4]);
    this.fillLight.intensity = L[5];
    const sunHex = this.time === 'night' ? 0xdfe6ff : this.time === 'sunset' ? 0xffc890 : 0xfff6d8;
    // With glow on the sun is drawn brighter than white, so it blooms.
    if (this.sun) (this.sun.material as THREE.MeshBasicMaterial).color.setHex(sunHex).multiplyScalar(settings.s.glow > 0 ? 3 : 1);
    if (this.halo) this.halo.material.color.setHex(sunHex).multiplyScalar(this.time === 'night' ? 0.5 : 0.9);
    if (this.cloud3d) (this.cloud3d.material as THREE.MeshBasicMaterial).color.setHex(this.time === 'night' ? 0x58648a : this.time === 'sunset' ? 0xffc8a8 : 0xffffff);
    if (this.clouds) (this.clouds.material as THREE.MeshBasicMaterial).color.setHex(this.time === 'night' ? 0x58648a : this.time === 'sunset' ? 0xffc8a8 : 0xffffff);
    if (this.stars) this.stars.visible = this.time === 'night' || !!this.world?.map.space;
    this.post?.configure(this.time === 'night');
  }

  private buildSky(map: MapDef): void {
    const tod = this.forced ?? (map.night ? 'night' : this.tod);
    // A night map lent another time of day has no day colors of its own.
    const lit = map.night && tod !== 'night';
    const top = new THREE.Color(lit ? 0x4f8fe0 : map.skyTop), hor = new THREE.Color(lit ? 0xbfdcff : map.skyHorizon);
    let fog = new THREE.Color(lit ? 0xbfd8f0 : map.fog);
    if (tod === 'sunset') {
      top.lerp(new THREE.Color(0x2c2c6a), 0.72);
      hor.lerp(new THREE.Color(0xff9150), 0.78);
      fog = fog.lerp(new THREE.Color(0xd8866a), 0.75);
    } else if (tod === 'night') {
      top.set(0x060a1a);
      hor.lerp(new THREE.Color(0x1a2848), 0.88);
      fog = fog.lerp(new THREE.Color(0x121a30), 0.9);
    }
    this.scene.background = hor.clone();
    fxUniforms.uSkyTop.value.copy(top);
    fxUniforms.uSkyHor.value.copy(hor);
    const [near, far] = this.fogRange(map);
    this.scene.fog = new THREE.Fog(fog, near, far);
    if (this.sky) this.scene.remove(this.sky);
    const g = new THREE.SphereGeometry(300, 24, 12);
    const pos = g.getAttribute('position');
    const cols: number[] = [];
    const below = hor.clone().lerp(new THREE.Color(map.space ? 0x04050d : map.below === 'lava' ? 0x3a1410 : tod === 'night' ? 0x0a1022 : 0x6f8fc9), 0.6);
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
    if (!this.stars) {
      // Stars for the night menu background: fixed points high on the sky dome.
      const pts: number[] = [];
      let seed = 3;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 420; i++) {
        const a = rnd() * Math.PI * 2, y = 0.12 + rnd() * 0.88, r = Math.sqrt(1 - y * y);
        pts.push(Math.cos(a) * r * 280, y * 280, Math.sin(a) * r * 280);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8eeff, size: 1.6, sizeAttenuation: false, fog: false, depthWrite: false }));
      this.stars.renderOrder = -9;
      this.scene.add(this.stars);
    }
    this.applyLight();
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
      m.renderOrder = -5;
      this.clouds = m;
      this.scene.add(m);
    }
    // The cloud layer floats well above the map's highest block (a tall spire or walkway never pokes through it)
    // and above the menu camera, so the menu view never looks down through it.
    const w = map.world, layer = w.sx * w.sz;
    let last = w.data.length - 1;
    while (last >= 0 && w.data[last] === 0) last--;
    const highest = Math.floor(Math.max(0, last) / layer);
    this.clouds.position.set(w.sx / 2, Math.max(62, highest + 14, map.view.y + 10), w.sz / 2);
    this.clouds.visible = settings.s.clouds === 'flat' && !map.space && !map.indoors;
    if (this.cloud3d) {
      this.cloud3d.position.y = this.clouds.position.y;
      this.cloud3d.visible = settings.s.clouds === 'fancy' && !map.space && !map.indoors;
    }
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
