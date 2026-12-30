// tools.js - small helpers shared by world.js and place.js: random patterns, pictures and the direction of the sun.

import * as THREE from '../lib/three.module.min.js';

export const SUN = new THREE.Vector3(-0.62, 0.52, -0.46).normalize();   // late afternoon
export const HAZE = '#e9d6b0';

// ===== PATTERNS =====
// Soft random hills that repeat without a visible edge. Used for sand, road and clouds.

export function random(seed) {
  let a = seed;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
}

export function hills(w, h, cellsX, cellsY, layers, seed) {
  const out = new Float32Array(w * h);
  const rnd = random(seed);
  let power = 0.5;
  for (let layer = 0; layer < layers; layer++) {
    const cx = cellsX << layer, cy = cellsY << layer;
    if (cx > w || cy > h) break;
    const grid = Float32Array.from({ length: cx * cy }, rnd);
    const ix = new Int32Array(w), fx = new Float32Array(w);
    for (let x = 0; x < w; x++) { const v = (x / w) * cx; ix[x] = Math.floor(v); const f = v - ix[x]; fx[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < h; y++) {
      const v = (y / h) * cy, y0 = Math.floor(v), f = v - y0, fy = f * f * (3 - 2 * f);
      const a = y0 * cx, b = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < w; x++) {
        const x0 = ix[x], x1 = (x0 + 1) % cx, k = fx[x];
        const top = grid[a + x0] + (grid[a + x1] - grid[a + x0]) * k, low = grid[b + x0] + (grid[b + x1] - grid[b + x0]) * k;
        out[y * w + x] += (top + (low - top) * fy) * power;
      }
    }
    power /= 2;
  }
  return out;                                       // about 0 to 1
}

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
// sharp: how clear the picture stays when you look along it. Higher costs more on a phone.
export function picture(c, repeat = true, sharp = 4) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = sharp;
  return t;
}
export const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

// The sand picture is used at two sizes, so you don't see it repeat.
export function sandShader(s) {
  s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec3 close = texture2D(map, vMapUv).rgb;
      float wide1 = texture2D(map, vMapUv.yx * 0.093 + 0.31).g;
      diffuseColor.rgb *= close * (0.3 + 2.35 * wide1) * 0.9;`);
}
