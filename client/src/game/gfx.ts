/**
 * World and lighting effects (docs/aaa/PLAN.md; owner 2026-12-14: "i want this game to look like an AAA game" and
 * "make it so u can switch, pick, and choose everything"). Each effect is its own setting:
 * - sun shadows: the world's own shading, darkened where the sun's shadow map says a face is in shadow;
 * - glow: glowing blocks are drawn brighter than white and a bloom pass spreads only that light;
 * - fancy water: ripples, the sky reflected at a low angle, a glint of the sun;
 * - moving plants: plants sway in the wind (their top corners only);
 * - 3D clouds, a sun halo, smooth edges (FXAA) and a colour style.
 * With every effect off the world draws exactly as before: plain materials and no post-processing.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { settings } from '../core/settings.ts';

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
}

export function worldFxOpts(): WorldFxOpts {
  const s = settings.s;
  return { shadows: s.shadows !== 'off', water: s.water === 'fancy', waving: s.waving, smooth: s.smoothLight, glow: s.glow > 0 };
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

/** Add the patches to a material (each keeps the chunk it replaces, so they chain). */
function patch(m: THREE.Material, parts: { shadow?: boolean; water?: boolean; wave?: boolean }): THREE.Material {
  const key = `pvp:${parts.shadow ? 's' : ''}${parts.water ? 'w' : ''}${parts.wave ? 'v' : ''}`;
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
  return {
    solid: patch(make({ map, vertexColors: true, alphaTest: 0.5 }), { shadow: o.shadows }),
    plants: patch(make({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }), { shadow: o.shadows, wave: o.waving }),
    water: patch(make({ map, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false }), { shadow: o.shadows, water: o.water }),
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

/** Glow, colour style and smooth edges. Only made when one of them is on; with all off the engine draws directly. */
export class Post {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private fxaa: FXAAPass;

  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(scene, camera));
    // Threshold 1: only what is drawn brighter than white blooms (glowing blocks, the sun), never snow or sand.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 1.0);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.fxaa = new FXAAPass();
    this.composer.addPass(this.fxaa);
  }

  /** Whether anything after drawing is on. */
  static wanted(): boolean {
    const s = settings.s;
    return s.glow > 0 || s.antiAlias || s.colour !== 'natural';
  }

  configure(): void {
    const s = settings.s;
    this.bloom.enabled = s.glow > 0;
    this.bloom.strength = 0.25 + s.glow * 0.85;
    const g = GRADE[s.colour];
    this.grade.enabled = !!g;
    if (g) {
      this.grade.uniforms['uSat']!.value = g.sat;
      this.grade.uniforms['uContrast']!.value = g.contrast;
      (this.grade.uniforms['uTint']!.value as THREE.Vector3).set(g.tint[0], g.tint[1], g.tint[2]);
    }
    this.fxaa.enabled = s.antiAlias;
  }

  setSize(w: number, h: number, ratio: number): void {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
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
