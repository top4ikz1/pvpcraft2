/**
 * World and lighting effects (docs/aaa/PLAN.md; owner 2026-12-14: "i want this game to look like an AAA game" and
 * "make it so u can switch, pick, and choose everything"). Each effect is its own setting:
 * - sun shadows: the world's own shading, darkened where the sun's shadow map says a face is in shadow;
 * - glow: glowing blocks are drawn brighter than white and a bloom pass spreads only that light;
 * - fancy water: ripples, the sky reflected at a low angle, a glint of the sun;
 * - moving plants: plants sway in the wind (their top corners only);
 * - 3D clouds, a sun halo and a colour style;
 * - smooth edges: more samples along outlines (MSAA), smoothed block textures (TILE_FRAG) and a soften pass (FXAA).
 * With every effect off the world draws exactly as before: plain materials and no post-processing.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { settings } from '../core/settings.ts';
import { NIGHT_BLOOM } from './night-light.ts';

/** Values shared by every patched material, updated once a frame by the engine. */
export const fxUniforms = {
  uTime: { value: 0 },
  /** Towards the sun, in world space. */
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** Towards the sun, in view space (for the shadow test's facing). */
  uSunView: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
  uSkyTop: { value: new THREE.Color(0x6f8fc9) },
  uSkyHor: { value: new THREE.Color(0xcfe2f2) },
  /** How bright a sunlit face is when it is in shadow. */
  uShadow: { value: 0.52 },
};

/** How the world's materials are made: from the settings, so a change rebuilds the world (engine.refreshWorld). */
export interface WorldFxOpts {
  shadows: boolean;
  water: boolean;
  waving: boolean;
  smooth: boolean;
  /** Glowing blocks drawn brighter than white (for the bloom pass). */
  glow: boolean;
  /** Smoothed block textures (TILE_FRAG). */
  tex?: boolean;
  /** Smooth outlines are on (engine: the picture is drawn with several samples a pixel). */
  edges?: boolean;
}

export function worldFxOpts(): WorldFxOpts {
  const s = settings.s;
  return { shadows: s.shadows !== 'off', water: s.water === 'fancy', waving: s.waving, smooth: s.smoothLight, glow: s.glow > 0, tex: s.texSmooth === 'smooth', edges: s.antiAlias !== 'off' };
}

/** How much brighter than white glowing blocks are drawn when glow is on. */
export const GLOW_BOOST = 1.9;

type Shader = THREE.WebGLProgramParametersWithUniforms;

const SHADOW_FRAG = /* glsl */ `
float pvpSh = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  pvpSh = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
#endif
// Faces turned away from the sun are already shaded darker; only faces that would be sunlit are darkened.
float pvpFacing = smoothstep( 0.0, 0.2, dot( normal, uSunView ) );
outgoingLight = diffuseColor.rgb * mix( 1.0, uShadow, ( 1.0 - pvpSh ) * pvpFacing );
`;

const WATER_FRAG = /* glsl */ `
{
  vec3 V = normalize( cameraPosition - vPvpW );
  float up = abs( normalize( cross( dFdx( vPvpW ), dFdy( vPvpW ) ) ).y );
  float t = uTime;
  float w1 = sin( vPvpW.x * 1.9 + t * 1.4 ) * sin( vPvpW.z * 1.6 - t * 1.1 );
  float w2 = sin( ( vPvpW.x - vPvpW.z ) * 3.3 + t * 2.2 );
  float wave = w1 * 0.6 + w2 * 0.4;
  vec3 Nw = normalize( vec3( wave * 0.09, 1.0, w1 * 0.09 ) );
  float fres = pow( 1.0 - clamp( dot( V, Nw ), 0.0, 1.0 ), 3.0 );
  vec3 R = reflect( -V, Nw );
  vec3 sky = mix( uSkyHor, uSkyTop, clamp( R.y * 1.6, 0.0, 1.0 ) );
  vec3 lit = outgoingLight * ( 1.0 + 0.08 * wave );
  lit = mix( lit, sky, up * clamp( 0.16 + 0.7 * fres, 0.0, 0.85 ) );
  float spec = pow( max( dot( R, uSunDir ), 0.0 ), 260.0 );
  outgoingLight = lit + uSunCol * spec * 0.7 * up;
  diffuseColor.a = mix( diffuseColor.a, 0.94, fres * up );
}
`;

const WAVE_VERT = /* glsl */ `
{
  vec4 pvpW = modelMatrix * vec4( transformed, 1.0 );
  float pvpT = uTime * 1.6 + pvpW.x * 0.35 + pvpW.z * 0.27;
  transformed.x += sway * ( sin( pvpT ) * 0.07 + sin( pvpT * 2.3 ) * 0.025 );
  transformed.z += sway * cos( pvpT * 0.8 ) * 0.05;
}
`;

/**
 * Smooth block textures (owner 2026-12-17: "right now u can see the pixels in the game like the outlines of blocks").
 * Near: each texture pixel stays a flat square, and only its border is blended, over one screen pixel. Far: up to four
 * samples along the direction the surface runs away in, from the smaller copies of the tile (textures.ts), so
 * floors and walls keep their detail and do not flicker. Every sample stays inside its own tile, so no neighbour
 * tile's colour ever shows at a block's border.
 */
const TILE_FRAG = /* glsl */ `
#ifdef USE_MAP
{
  vec2 grid = vec2( textureSize( map, 0 ) ) / 16.0;
  vec2 tile = vPvpTile;
  vec2 g = vMapUv * grid;
  vec2 p = ( g - tile ) * 16.0;
  vec2 dx = dFdx( g ) * 16.0, dy = dFdy( g ) * 16.0;
  float lx = dot( dx, dx ), ly = dot( dy, dy );
  vec2 run = lx > ly ? dx : dy;
  float far = sqrt( max( lx, ly ) ), near = sqrt( min( lx, ly ) );
  vec4 texel;
  if ( far <= 1.0 ) {
    vec2 w = clamp( abs( dx ) + abs( dy ), vec2( 1e-4 ), vec2( 1.0 ) );
    vec2 q = floor( p + 0.5 );
    p = q + clamp( ( p - q ) / w, -0.5, 0.5 );
    texel = textureLod( map, ( tile + clamp( p, 0.5, 15.5 ) / 16.0 ) / grid, 0.0 );
  } else {
    // A little sharper than the exact size, so a block keeps its pixel look at fighting distance.
    float lod = clamp( log2( max( near, far * 0.25 ) ) - 0.9, 0.0, 4.0 );
    float inset = min( 0.5 * exp2( ceil( lod ) ), 8.0 );
    texel = vec4( 0.0 );
    for ( int i = 0; i < 4; i ++ ) {
      vec2 at = p + run * ( ( float( i ) + 0.5 ) * 0.25 - 0.5 );
      texel += 0.25 * textureLod( map, ( tile + clamp( at, inset, 16.0 - inset ) / 16.0 ) / grid, lod );
    }
    // Averaged thin strands (vines, grass) fall under the cut-out line; this keeps them.
    texel.a = min( 1.0, texel.a * ( 1.35 + 0.25 * lod ) );
  }
  diffuseColor *= texel;
}
#endif
`;

/**
 * Plain pixels with Smooth outlines on: along an outline a pixel's centre can lie just outside the face, and its
 * texture place just outside the tile; held inside, it cannot pick up a neighbour tile's colour as a stray dot.
 */
const TILE_FRAG_CRISP = /* glsl */ `
#ifdef USE_MAP
{
  vec2 grid = vec2( textureSize( map, 0 ) ) / 16.0;
  diffuseColor *= texture2D( map, ( vPvpTile + clamp( vMapUv * grid - vPvpTile, 0.002, 0.998 ) ) / grid );
}
#endif
`;

/** Add the patches to a material (each keeps the chunk it replaces, so they chain). */
function patch(m: THREE.Material, parts: { shadow?: boolean; water?: boolean; wave?: boolean; tex?: 'smooth' | 'crisp' | null; grid?: THREE.Vector2 }): THREE.Material {
  const key = `pvp:${parts.shadow ? 's' : ''}${parts.water ? 'w' : ''}${parts.wave ? 'v' : ''}${parts.tex === 'smooth' ? 't' : parts.tex ? 'c' : ''}`;
  if (key === 'pvp:') return m;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh: Shader) => {
    Object.assign(sh.uniforms, fxUniforms);
    const head = 'uniform float uTime;\nuniform vec3 uSunDir;\nuniform vec3 uSunView;\nuniform vec3 uSunCol;\nuniform vec3 uSkyTop;\nuniform vec3 uSkyHor;\nuniform float uShadow;\n';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${head}${parts.water ? 'varying vec3 vPvpW;\n' : ''}${parts.wave ? 'attribute float sway;\n' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${head}${parts.water ? 'varying vec3 vPvpW;\n' : ''}`);
    if (parts.wave) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${WAVE_VERT}`);
    // World meshes carry no normals; the shadow lookup normalizes one, and a zero vector would turn every shadow
    // coordinate into NaN (no shadows at all). Give it a valid direction (the normal bias is 0, so it moves nothing).
    if (parts.shadow) sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', 'transformedNormal = normalize( transformedNormal + vec3( 0.0, 1e-4, 0.0 ) );\n#include <shadowmap_vertex>');
    if (parts.water) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPvpW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    if (parts.tex) {
      // Which tile a face shows, the same for all its pixels (every corner lies a hair inside its tile).
      sh.uniforms['uGrid'] = { value: parts.grid };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uGrid;\nflat varying vec2 vPvpTile;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPvpTile = floor( vMapUv * uGrid );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec2 vPvpTile;')
        .replace('#include <map_fragment>', parts.tex === 'smooth' ? TILE_FRAG : TILE_FRAG_CRISP);
    }
    let frag = '';
    if (parts.shadow) frag += SHADOW_FRAG;
    if (parts.water) frag += WATER_FRAG;
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${frag}\n#include <opaque_fragment>`);
  };
  return m;
}

/** The world's three materials for these options. */
export function worldMaterials(map: THREE.Texture, o: WorldFxOpts): { solid: THREE.Material; plants: THREE.Material; water: THREE.Material } {
  const make = (p: THREE.MeshBasicMaterialParameters) =>
    // Shadows need a lit material for the shadow map; its own lighting is replaced by the world's shading.
    o.shadows ? new THREE.MeshLambertMaterial({ ...(p as THREE.MeshLambertMaterialParameters), flatShading: true }) : new THREE.MeshBasicMaterial(p);
  const im = map.image as { width: number; height: number };
  const tex = o.tex ? 'smooth' as const : o.edges ? 'crisp' as const : null;
  const t = { shadow: o.shadows, tex, grid: new THREE.Vector2(im.width / 16, im.height / 16) };
  // Leaves, grass and glass panes: their cut-out edges take part in Smooth outlines too.
  const cut = { map, vertexColors: true, alphaTest: 0.5, alphaToCoverage: !!(o.tex && o.edges) };
  return {
    solid: patch(make(cut), t),
    plants: patch(make({ ...cut, side: THREE.DoubleSide }), { ...t, wave: o.waving }),
    water: patch(make({ map, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false }), { ...t, water: o.water }),
  };
}

/** The endless sea under a map gets the same ripples and reflections when water is fancy. */
export function patchSea(m: THREE.Material): void {
  patch(m, { water: true });
  m.needsUpdate = true;
}

// ------------------------------------------------------------------ the picture after drawing: glow, colour, edges

const GRADE = {
  natural: null,
  vivid: { sat: 1.25, contrast: 1.08, tint: [1, 1, 1] },
  warm: { sat: 1.06, contrast: 1.03, tint: [1.06, 1.0, 0.9] },
  cool: { sat: 1.0, contrast: 1.03, tint: [0.92, 0.98, 1.07] },
} as const;

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1 }, uContrast: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uSat; uniform float uContrast; uniform vec3 uTint; varying vec2 vUv;
void main() {
  vec4 c = texture2D( tDiffuse, vUv );
  float l = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 col = mix( vec3( l ), c.rgb, uSat );
  col = ( col - 0.18 ) * uContrast + 0.18;
  gl_FragColor = vec4( max( col * uTint, 0.0 ), c.a );
}`,
};

/**
 * Soften: three's FXAA mixed with the untouched picture, by the Soften slider. It reads the picture inside a loop, where
 * Windows graphics drivers warn that a plain texture() may pick a wrong detail level; the picture has only one, so ask
 * for exactly that.
 */
const SoftenShader = {
  uniforms: { ...FXAAShader.uniforms, uAmount: { value: 1 } },
  vertexShader: FXAAShader.vertexShader,
  fragmentShader: FXAAShader.fragmentShader.replace('uniform vec2 resolution;', 'uniform vec2 resolution;\nuniform float uAmount;').replace('texture( tex2D, uv )', 'textureLod( tex2D, uv, 0.0 )')
    .replace(/gl_FragColor = ApplyFXAA\([^;]*;/, 'gl_FragColor = mix( texture2D( tDiffuse, vUv ), ApplyFXAA( tDiffuse, resolution.xy, vUv ), uAmount );'),
};

const EDGE_SAMPLES = { off: 0, '2x': 2, '4x': 4, '8x': 8 } as const;

/** The most samples (up to `want`) this computer can draw a picture of this kind with. */
export function edgeSamples(r: THREE.WebGLRenderer, half: boolean, want: number): number {
  if (!want) return 0;
  const gl = r.getContext() as WebGL2RenderingContext;
  const can = gl.getInternalformatParameter(gl.RENDERBUFFER, half ? gl.RGBA16F : gl.SRGB8_ALPHA8, gl.SAMPLES) as Int32Array | null;
  return Math.max(0, ...[...(can ?? [])].filter((n) => n <= want));
}

/**
 * Glow, colour style and smooth edges. Only made when one of them is on; with all off the engine draws directly.
 * The scene is drawn into a picture with several samples a pixel (Smooth outlines), then goes through the passes that
 * are on. Without glow or a colour style a plain 8-bit picture is enough, which costs a slow computer much less.
 */
export class Post {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private soften: ShaderPass;
  /** What the pictures were made for: a change of this needs a new Post. */
  readonly key = Post.wantedKey();

  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const s = settings.s;
    const half = Post.half();
    const target = new THREE.WebGLRenderTarget(4, 4, half ? { type: THREE.HalfFloatType } : { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
    this.composer = new EffectComposer(r, target);
    // The scene is always drawn into the second picture (see render); only that one needs the samples.
    this.composer.renderTarget2.samples = edgeSamples(r, half, EDGE_SAMPLES[s.antiAlias]);
    this.composer.addPass(new RenderPass(scene, camera));
    // Threshold 1: only what is drawn brighter than white blooms (glowing blocks, the sun), never snow or sand.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 1.0);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.soften = new ShaderPass(SoftenShader);
    this.composer.addPass(this.soften);
  }

  /** Whether anything after drawing is on. */
  static wanted(): boolean {
    const s = settings.s;
    return Post.half() || s.antiAlias !== 'off' || s.soften > 0;
  }

  /** Glow and colour styles work past white, so they need the finer picture. */
  private static half(): boolean {
    return settings.s.glow > 0 || settings.s.colour !== 'natural';
  }

  static wantedKey(): string {
    return `${Post.half() ? 'half' : 'byte'} ${settings.s.antiAlias}`;
  }

  configure(night: boolean): void {
    const s = settings.s;
    this.bloom.enabled = s.glow > 0;
    this.bloom.strength = (0.25 + s.glow * 0.85) * (night ? NIGHT_BLOOM : 1);
    const g = GRADE[s.colour];
    this.grade.enabled = !!g;
    if (g) {
      this.grade.uniforms['uSat']!.value = g.sat;
      this.grade.uniforms['uContrast']!.value = g.contrast;
      (this.grade.uniforms['uTint']!.value as THREE.Vector3).set(g.tint[0], g.tint[1], g.tint[2]);
    }
    this.soften.enabled = s.soften > 0;
    this.soften.uniforms['uAmount']!.value = s.soften;
  }

  setSize(w: number, h: number, ratio: number): void {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    (this.soften.uniforms['resolution']!.value as THREE.Vector2).set(1 / Math.max(1, w * ratio), 1 / Math.max(1, h * ratio));
  }

  render(dt: number): void {
    // Passes swap the two pictures; start every frame the same way round.
    this.composer.writeBuffer = this.composer.renderTarget1;
    this.composer.readBuffer = this.composer.renderTarget2;
    this.composer.render(dt);
  }

  dispose(): void {
    for (const p of this.composer.passes) p.dispose();
    this.composer.dispose();
  }
}

/**
 * Smooth outlines for the character previews that are drawn straight onto the page's canvas: each is drawn into its
 * own small picture with several samples a pixel, then laid over the canvas with its soft edges.
 */
export class SmoothViews {
  private pics = new Map<object, THREE.WebGLRenderTarget>();
  private quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { map: { value: null } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    // The picture holds colour times coverage; the screen's colour curve applies to the colour alone.
    fragmentShader: /* glsl */ `
uniform sampler2D map; varying vec2 vUv;
void main() {
  vec4 c = texture2D( map, vUv );
  gl_FragColor = vec4( c.a > 0.0 ? min( c.rgb / c.a, 1.0 ) : vec3( 0.0 ), c.a );
  #include <colorspace_fragment>
}`,
    transparent: true, depthTest: false, depthWrite: false,
  }));

  /** Draw `scene` for `key` at this size, then show it in the renderer's present viewport and scissor (`place`). */
  draw(r: THREE.WebGLRenderer, key: object, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, place: () => void): void {
    let p = this.pics.get(key);
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    if (!p) {
      const samples = edgeSamples(r, false, EDGE_SAMPLES[settings.s.antiAlias]);
      p = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, samples });
      this.pics.set(key, p);
    } else if (p.width !== W || p.height !== H) p.setSize(W, H);
    const col = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setRenderTarget(p);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.setClearColor(col, alpha);
    place();
    (this.quad.material as THREE.ShaderMaterial).uniforms['map']!.value = p.texture;
    this.quad.render(r);
  }

  forget(key: object): void {
    this.pics.get(key)?.dispose();
    this.pics.delete(key);
  }

  dispose(): void {
    for (const k of [...this.pics.keys()]) this.forget(k);
  }
}

// ------------------------------------------------------------------ sky: 3D clouds and the sun halo

/** The cloud pattern: the same cells the flat clouds draw, as a 64 x 64 grid. */
export function cloudCells(): boolean[] {
  const out: boolean[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const n = Math.sin(x * 0.37 + y * 0.11) + Math.sin(y * 0.29 - x * 0.07) + rnd() * 0.9;
      out.push(n > 1.15);
    }
  }
  return out;
}

/** Thick blocky clouds (each cell 8 x 4 x 8 blocks), 2 x 2 copies of the pattern; the engine moves them along. */
export function fancyClouds(): THREE.Mesh {
  const cells = cloudCells();
  const at = (x: number, z: number) => cells[((z % 64) + 64) % 64 * 64 + (((x % 64) + 64) % 64)]!;
  const C = 8, H = 4, SPAN = 64 * C;
  const pos: number[] = [], col: number[] = [];
  const face = (pts: number[][], k: number) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...(pts[i] as [number, number, number]));
      col.push(k, k, k);
    }
  };
  for (let tz = -1; tz < 1; tz++) {
    for (let tx = -1; tx < 1; tx++) {
      for (let z = 0; z < 64; z++) {
        for (let x = 0; x < 64; x++) {
          if (!at(x, z)) continue;
          const x0 = tx * SPAN + x * C, z0 = tz * SPAN + z * C, x1 = x0 + C, z1 = z0 + C;
          face([[x0, H, z0], [x0, H, z1], [x1, H, z1], [x1, H, z0]], 1);
          face([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], 0.7);
          if (!at(x - 1, z)) face([[x0, 0, z0], [x0, 0, z1], [x0, H, z1], [x0, H, z0]], 0.84);
          if (!at(x + 1, z)) face([[x1, 0, z1], [x1, 0, z0], [x1, H, z0], [x1, H, z1]], 0.84);
          if (!at(x, z - 1)) face([[x1, 0, z0], [x0, 0, z0], [x0, H, z0], [x1, H, z0]], 0.9);
          if (!at(x, z + 1)) face([[x0, 0, z1], [x1, 0, z1], [x1, H, z1], [x0, H, z1]], 0.9);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, depthWrite: true }));
  m.renderOrder = -5;
  m.frustumCulled = false;
  m.userData['span'] = SPAN;
  return m;
}

/** A soft glow round the sun or moon, drawn additively. */
export function sunHalo(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.42)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  s.scale.set(150, 150, 1);
  s.renderOrder = -8;
  return s;
}
