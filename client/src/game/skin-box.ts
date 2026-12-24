/**
 * Boxes with Minecraft's skin UVs, for the parts of a player (player-model.ts) and the armor over them (armor-model.ts).
 */
import * as THREE from 'three';

/** Box geometry with Minecraft skin UVs: texture offset (u, v), size w x h x d, faces as seen from outside. */
export function skinBox(u: number, v: number, w: number, h: number, d: number, lo: [number, number, number], inflate = 0, texW = 64, texH = 64): THREE.BufferGeometry {
  const [x0, y0, z0] = [lo[0] - inflate, lo[1] - inflate, lo[2] - inflate];
  const [x1, y1, z1] = [lo[0] + w + inflate, lo[1] + h + inflate, lo[2] + d + inflate];
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [];
  const face = (c: number[][], n: number[], px: number, py: number, pw: number, ph: number) => {
    const ua = px / texW, ub = (px + pw) / texW, va = 1 - (py + ph) / texH, vb = 1 - py / texH;
    const uvs = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...(c[i] as [number, number, number]));
      uv.push(...(uvs[i] as [number, number]));
      nrm.push(...(n as [number, number, number]));
    }
  };
  // Corners: bottom-left, bottom-right, top-right, top-left as seen from outside (the model faces +z).
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], u + d, v + d, w, h); // front
  face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], u + d + w + d, v + d, w, h); // back
  face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], u, v + d, d, h); // right side (-x)
  face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], u + d + w, v + d, d, h); // left side (+x)
  face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], u + d, v, w, d); // top
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], u + d + w, v, w, d); // bottom
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}
