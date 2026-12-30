// world.js - everything around the car: sky, sunlight, road, sand, boards, start frame and the garage.
// The desert is flat in this version, so the ground is painted in order: sand, road, marks, lines.

import * as THREE from '../lib/three.module.min.js';
import { RACE, TRACK } from './tuning.js';
import { brakePlaces } from './sim.js';
import { hills, canvas, picture, rgb, random, SUN, HAZE, sandShader } from './tools.js';
import { makePlace } from './place.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function sandPicture() {
  const S = 512, high = hills(S, S, 4, 4, 6, 41), wave = hills(S, S, 3, 3, 3, 97);
  const land = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const ripple = Math.sin(((x * 0.35 + y) / S) * Math.PI * 2 * 20 + wave[i] * 16);   // wind lines
    land[i] = high[i] * 5.5 + ripple * 0.16 * clamp(wave[i] * 2.4 - 0.5, 0, 1);
  }
  const [c, g] = canvas(S, S), img = g.createImageData(S, S), d = img.data, base = rgb('#cfa468');
  const grit = random(5);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const dx = land[y * S + ((x + 1) % S)] - land[y * S + ((x + S - 1) % S)];
    const dy = land[((y + 1) % S) * S + x] - land[((y + S - 1) % S) * S + x];
    const light = 1 + dx * 0.75 + dy * 0.55 + (high[i] - 0.5) * 0.3 + (grit() - 0.5) * 0.09;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = base[k] * light;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const rnd = random(77);
  for (let i = 0; i < 240; i++) {                    // small stones
    const x = rnd() * S, y = rnd() * S, r = 0.5 + rnd() ** 5 * 2.4;
    g.fillStyle = 'rgba(70,48,26,.5)'; g.beginPath(); g.ellipse(x + r * 0.7, y + r * 0.5, r * 1.3, r * 0.8, 0.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(232,205,160,.8)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return picture(c, true, 2);
}

// The road: across the picture is across the road, down the picture is along it (24 metres).
function roadPicture() {
  const S = 1024, [c, g] = canvas(S, S), img = g.createImageData(S, S), d = img.data;
  const half = S / 2, big = hills(half, half, 3, 3, 4, 12), long = hills(half, half, 64, 2, 2, 19), rnd = random(3);
  const speck = Float32Array.from({ length: 65537 }, () => (rnd() - 0.5) * 38);   // a prime-like length hides the repeat
  for (let i = 0; i < S * S; i++) {
    const k = (i >> 11) * half + ((i % S) >> 1);       // the soft patterns need only half the detail
    const v = 96 + (big[k] - 0.47) * 34 + (long[k] - 0.37) * 20 + speck[i % 65537];
    d[i * 4] = v * 1.02; d[i * 4 + 1] = v * 0.985; d[i * 4 + 2] = v * 0.95; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 2600; i++) {                   // bright little stones in the asphalt
    const v = 130 + rnd() * 70;
    g.fillStyle = `rgba(${v},${v * 0.97},${v * 0.92},.45)`;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
  g.lineCap = 'round';
  const crack = (x, y, dx, dy, n, width) => {
    g.strokeStyle = 'rgba(28,26,26,.34)'; g.lineWidth = width;
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < n; i++) { x += dx + (rnd() - 0.5) * 9; y += dy + (rnd() - 0.5) * 9; g.lineTo(x, y); }
    g.stroke();
  };
  crack(300, 90, 2, 11, 24, 1.5); crack(720, 520, -2, 10, 30, 1.3); crack(560, 800, 11, 2, 14, 1.2);
  g.fillStyle = 'rgba(46,44,44,.2)'; g.fillRect(150, 610, 170, 205);                 // a repaired patch
  g.strokeStyle = 'rgba(30,28,28,.35)'; g.lineWidth = 2.5; g.strokeRect(150, 610, 170, 205);
  g.strokeStyle = 'rgba(30,28,28,.35)'; g.lineWidth = 3;                              // seam where two lanes of asphalt meet
  g.beginPath(); g.moveTo(512, 0); g.lineTo(512, S); g.stroke();
  g.beginPath(); g.moveTo(0, 2); g.lineTo(S, 2); g.stroke();
  return picture(c);
}

function driftPicture() {                            // sand blown onto the edge of the road
  const W = 128, H = 512, [c, g] = canvas(W, H), img = g.createImageData(W, H), d = img.data;
  const n = hills(W, H, 4, 16, 5, 61), base = rgb('#cfa468'), rnd = random(8);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, edge = x / W;
    const l = 0.92 + (n[i] - 0.5) * 0.3 + (rnd() - 0.5) * 0.1;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = base[k] * l;
    d[i * 4 + 3] = 255 * clamp((edge * 1.5 - 0.62 + (n[i] - 0.47) * 1.5) * 3.2, 0, 1) * clamp((1 - edge) * 9, 0, 1);
  }
  g.putImageData(img, 0, 0);
  return picture(c);
}

function wornPicture() {                             // paint with small worn spots
  const [c, g] = canvas(64, 512), rnd = random(23);
  g.fillStyle = '#efe9da'; g.fillRect(0, 0, 64, 512);
  const n = hills(64, 512, 4, 24, 4, 33), img = g.getImageData(0, 0, 64, 512);
  for (let i = 0; i < 64 * 512; i++) img.data[i * 4 + 3] = 255 * clamp(1.45 - Math.max(0, n[i] - 0.5) * 6 - rnd() * 0.35, 0.12, 1);
  g.putImageData(img, 0, 0);
  return picture(c);
}

// The sky, as one wide picture around the viewer. The lower part is only for reflections.
function skyPicture() {
  const W = 1024, H = 256, [c, g] = canvas(W, H), img = g.createImageData(W, H), d = img.data;
  const cloud = hills(W, H, 6, 5, 6, 150);
  const top = rgb('#2d6fb6'), mid = rgb('#86b6dc'), low = rgb(HAZE), sunAt = Math.atan2(SUN.x, SUN.z), sunUp = Math.asin(SUN.y);
  const across = Float32Array.from({ length: W }, (_, x) => Math.cos((x / W) * Math.PI * 2 - Math.PI - sunAt));
  for (let y = 0; y < H; y++) {
    const up = (1 - y / H) * (Math.PI / 2), t = up / (Math.PI / 2);
    const s1 = Math.sin(up) * Math.sin(sunUp), s2 = Math.cos(up) * Math.cos(sunUp);
    for (let x = 0; x < W; x++) {
      const i = y * W + x, near = s1 + s2 * across[x];
      const k1 = clamp(t / 0.2, 0, 1), k2 = clamp((t - 0.12) / 0.6, 0, 1);
      const glow = Math.max(0, near) ** 28 * 0.75 + Math.max(0, near) ** 5 * 0.2;
      const thin = clamp((cloud[i] - 0.5) * 3.4, 0, 1) * clamp(t * 7, 0, 1) * clamp(1.5 - t * 1.6, 0, 1) * 0.62;
      for (let k = 0; k < 3; k++) {
        let v = lerp(lerp(low[k], mid[k], k1 ** 0.8), top[k], k2);
        v = lerp(v, [255, 248, 236][k], thin);
        v = lerp(v, [255, 244, 214][k], clamp(glow, 0, 1));
        d[i * 4 + k] = v;
      }
      d[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// ===== LIGHT FROM ALL SIDES =====
// Turns the sky into soft reflections, so paint and carbon look real.

export function outdoorLight(renderer, sky) {
  const [c, g] = canvas(512, 256);
  g.save();                                           // reflections read the picture the other way round
  g.translate(512 * 1.25, 0); g.scale(-1, 1);
  g.drawImage(sky, 0, 0, 512, 128); g.drawImage(sky, 512, 0, 512, 128);
  g.restore();
  const grd = g.createLinearGradient(0, 128, 0, 256);
  grd.addColorStop(0, '#d9b57c'); grd.addColorStop(0.18, '#a98a60'); grd.addColorStop(0.4, '#6f665a'); grd.addColorStop(1, '#5b5650');
  g.fillStyle = grd; g.fillRect(0, 128, 512, 128);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const maker = new THREE.PMREMGenerator(renderer);
  const out = maker.fromEquirectangular(t).texture;
  t.dispose(); maker.dispose();
  return out;
}

// ===== THE RACING LINE =====
// Cars leave dark rubber where they drive. This finds the smoothest way round the lap.

function racingLine(track) {
  const n = track.count, room = track.half - 1.7, off = new Float32Array(n);
  const nx = track.dirZ.map((v) => -v), nz = track.dirX;
  for (let round = 0; round < 500; round++) {
    for (let i = round % 2; i < n; i += 2) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const mx = (track.x[a] + nx[a] * off[a] + track.x[b] + nx[b] * off[b]) / 2 - track.x[i];
      const mz = (track.z[a] + nz[a] * off[a] + track.z[b] + nz[b] * off[b]) / 2 - track.z[i];
      off[i] = clamp(lerp(off[i], mx * nx[i] + mz * nz[i], 0.9), -room, room);
    }
  }
  return off;
}

// ===== ROAD AND SURROUNDINGS =====

// Drawing order: solid things first, then the road, then sand, the sky last. The phone skips everything that is hidden behind something.
const layer = (options) => new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, ...options });
const pressed = () => new THREE.MeshBasicMaterial({
  color: '#120c06', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
  stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: 0x7f, stencilZPass: THREE.IncrementStencilOp,
});
const press = new THREE.Matrix4().set(1, -SUN.x / SUN.y, 0, 0, 0, 0, 0, 0, 0, -SUN.z / SUN.y, 1, 0, 0, 0, 0, 1);

function kerbPicture() {                                  // two metres red, two metres white, with tyre marks
  const [c, g] = canvas(64, 256), rnd = random(47);
  g.fillStyle = '#c8281f'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#ece4d6'; g.fillRect(0, 128, 64, 128);
  for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, i * 32, 64, 5); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, i * 32 + 6, 64, 5); }   // saw-tooth steps
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '30,24,22' : '205,160,100'},${0.05 + rnd() * 0.16})`; g.fillRect(rnd() * 60, rnd() * 256, 2 + rnd() * 12, 2 + rnd() * 26); }
  const t = picture(c);
  return t;
}

// Kerbs stand on the inside of corners and where cars run wide after them. sim.js knows the same places (track.kerbL, track.kerbR).
function makeKerbs(track) {
  const pos = [], uv = [], col = [], index = [], half = track.half, wide = TRACK.kerbWide;
  const profile = [[-0.1, 0.012, 0, 0.9], [0.3, 0.055, 0.2, 1.06], [wide - 0.35, 0.09, 0.85, 1], [wide, 0, 1, 0.6]];
  for (const [flags, side] of [[track.kerbL, -1], [track.kerbR, 1]]) for (let i = 0; i < track.count; i++) {
    if (!flags[i]) continue;
    const base = pos.length / 3;
    for (const k of [i, (i + 1) % track.count]) {
      const p = (k + track.count - 1) % track.count, dx = track.dirX[p] + track.dirX[k], dz = track.dirZ[p] + track.dirZ[k], l = Math.hypot(dx, dz);
      // The ends go down to the road, so a wheel never meets a step.
      const end = !flags[(k + track.count - 1) % track.count] || !flags[k] ? 0 : 1, v = (k === i ? track.at[i] : track.at[i] + track.len[i]) / 4;
      for (const [out, high, u, l2] of profile) {
        const s = side * (half + out);
        pos.push(track.x[k] - (dz / l) * s, high * end + 0.004, track.z[k] + (dx / l) * s);
        uv.push(u, v);
        const light = l2 * (side > 0 === (out > 0.2) ? 0.97 : 1.03);
        col.push(light, light, light);
      }
    }
    for (let j = 0; j < 3; j++) index.push(base + j, base + j + 1, base + 4 + j, base + j + 1, base + 5 + j, base + 4 + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: kerbPicture(), vertexColors: true, toneMapped: false, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}

function makeRoad(track) {
  const group = new THREE.Group(), n = track.count;
  const side = Array.from({ length: n }, (_, i) => {   // average direction at each point, so there are no gaps
    const p = (i + n - 1) % n, dx = track.dirX[p] + track.dirX[i], dz = track.dirZ[p] + track.dirZ[i], l = Math.hypot(dx, dz);
    return [-dz / l, dx / l];
  });
  // A long ribbon. columns: list of [metres right of the middle, u]. colorOf(i, column) gives [r, g, b, a].
  const ribbon = (columns, order, material, metres, colorOf, middle = () => 0) => {
    const pos = [], uv = [], col = [], index = [], w = columns.length;
    const turns = Math.max(1, Math.round(track.length / metres));
    for (let i = 0; i <= n; i++) {
      const k = i % n, v = ((i === n ? track.length : track.at[i]) / track.length) * turns;
      columns.forEach(([right, u], j) => {
        const s = right + middle(k);
        pos.push(track.x[k] + side[k][0] * s, 0, track.z[k] + side[k][1] * s);
        uv.push(u, v);
        col.push(...colorOf(k, j, s));
        if (i < n && j < w - 1) { const p = i * w + j; index.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    // Cut into pieces of about 800 metres, so the phone skips the road behind you.
    const blocks = 5, per = index.length / n;
    for (let b = 0; b < blocks; b++) {
      const from = Math.floor((n * b) / blocks), to = Math.floor((n * (b + 1)) / blocks), part = new THREE.BufferGeometry(), box = new THREE.Box3();
      for (const name of ['position', 'uv', 'color']) part.setAttribute(name, g.attributes[name]);
      part.setIndex(index.slice(from * per, to * per));
      for (let i = from; i <= to; i++) box.expandByPoint(new THREE.Vector3(track.x[i % n], 0, track.z[i % n]));
      part.boundingSphere = box.expandByScalar(18).getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(part, material);
      m.renderOrder = order;
      group.add(m);
    }
  };

  const half = track.half, line = racingLine(track);
  // How hard cars push here: braking before a corner and turning in it leave the most rubber.
  const push = Array.from({ length: n }, (_, i) => {
    let most = 0;
    for (let k = 0; k < 30; k++) most = Math.max(most, Math.abs(track.bend[(i + k) % n]) * (1 - k / 34));
    return clamp(most * 52, 0, 1);
  });

  const packed = new THREE.Color('#a98251');
  for (const s of [-1, 1]) ribbon([[s * (half - 0.3), 0], [s * (half + 3), 0], [s * (half + 9), 0]], -8, layer({ transparent: true }), 20,
    (i, j) => [packed.r, packed.g, packed.b, j < 2 ? 0.45 : 0]);
  const columns = Array.from({ length: 9 }, (_, j) => [lerp(-half, half, j / 8), j / 8]);
  // The road leaves a mark (0x80) on every point it paints. The sand comes after it and skips these points.
  ribbon(columns, 9, layer({ map: roadPicture(), stencilWrite: true, stencilRef: 0x80, stencilWriteMask: 0x80, stencilZPass: THREE.ReplaceStencilOp }), 24, (i, j, s) => {
    const far = Math.abs(s - line[i]), dark = 1 - 0.34 * Math.exp(-(far * far) / 5) * (0.45 + 0.55 * push[i]);
    const dusty = 1 + 0.12 * clamp((Math.abs(s) - half + 3) / 3, 0, 1);
    return [dark * dusty, dark * dusty * 0.995, dark * dusty * 0.985, 1];
  });
  for (const s of [-1, 1]) {                          // two dark tyre tracks on the racing line
    ribbon([[s * 0.78 - 0.24, 0], [s * 0.78 - 0.1, 0], [s * 0.78 + 0.1, 0], [s * 0.78 + 0.24, 0]], -6, layer({ transparent: true }), 20,
      (i, j) => [0.012, 0.011, 0.012, j === 1 || j === 2 ? 0.1 + 0.42 * push[i] : 0], (i) => line[i]);
    ribbon([[s * (half - 0.75), 0], [s * (half - 0.4), 1]], -5, layer({ map: wornPicture(), transparent: true }), 16, () => [1, 1, 1, 1]);
    ribbon([[s * (half - 1.5), 0], [s * (half + 2.2), 1]], -4, layer({ map: driftPicture(), transparent: true }), 15, () => [1, 1, 1, 1]);
  }

  // Start line and the box where the car waits.
  const pos = [], col = [];
  const spot = (metres, right) => {
    let i = 0;
    const want = ((metres % track.length) + track.length) % track.length;
    while (i < n - 1 && track.at[i + 1] <= want) i++;
    const a = want - track.at[i];
    return [track.x[i] + track.dirX[i] * a - track.dirZ[i] * right, 0, track.z[i] + track.dirZ[i] * a + track.dirX[i] * right];
  };
  const patch = (m0, m1, s0, s1, v) => {
    const [a, b, c, d] = [spot(m0, s0), spot(m0, s1), spot(m1, s1), spot(m1, s0)];
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(v, v * 0.98, v * 0.92); }
  };
  const squares = 20, size = (half * 2 - 1.6) / squares;
  for (let row = 0; row < 3; row++) for (let i = 0; i < squares; i++) {
    const s = -half + 0.8 + i * size;
    patch(row * size, (row + 1) * size, s, s + size, (row + i) % 2 ? 0.012 : 0.78);
  }
  const front = -RACE.gridBehindLine + 3.5;
  patch(front, front + 0.18, -1.35, 1.35, 0.78);
  patch(front - 1.5, front, -1.35, -1.17, 0.78);
  patch(front - 1.5, front, 1.17, 1.35, 0.78);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const paint = new THREE.Mesh(g, layer({ transparent: true, opacity: 0.92 }));
  paint.renderOrder = -3;
  paint.frustumCulled = false;
  group.add(paint);
  return group;
}

// Joins boxes with a colour each into one shape.
function boxes(list) {
  const pos = [], nor = [], uv = [], col = [], index = [];
  for (const [x, y, z, w, h, d, color, uvs, rot] of list) {
    const b = new THREE.BoxGeometry(w, h, d), c = new THREE.Color(color), base = pos.length / 3;
    if (rot) b.rotateZ(rot);
    b.translate(x, y, z);
    pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array);
    for (let i = 0; i < 24; i++) {
      const front = i >= 16;                          // the two big faces carry the picture, the rest one plain spot
      const [u0, v0, u1, v1] = uvs || [0.01, 0.01, 0.01, 0.01];
      uv.push(front && uvs ? lerp(u0, u1, b.attributes.uv.getX(i)) : 0.01, front && uvs ? lerp(v0, v1, b.attributes.uv.getY(i)) : 0.01);
      col.push(c.r, c.g, c.b);
    }
    for (const i of b.index.array) index.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

function arrowPicture() {                             // left half: arrows to the right. right half: arrows to the left
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#0b2f9e'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#f7b500';
  for (const [x0, d] of [[0, 1], [256, -1]]) for (let i = 0; i < 3; i++) {
    const x = x0 + 60 + i * 66;
    g.beginPath();
    [[-26, 20], [4, 20], [32, 64], [4, 108], [-26, 108], [2, 64]].forEach(([a, b], k) => (k ? g.lineTo(x + a * d, b) : g.moveTo(x + a * d, b)));
    g.fill();
  }
  g.strokeStyle = '#dfe8ff'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 122); g.strokeRect(259, 3, 250, 122);
  g.fillStyle = '#ffffff'; g.fillRect(0, 118, 12, 10);  // plain corner for the parts without a picture
  return picture(c, false);
}

function numberPicture() {                            // 150, 100 and 50 metres to the corner
  const [c, g] = canvas(384, 128);
  g.fillStyle = '#efe9da'; g.fillRect(0, 0, 384, 128);
  ['150', '100', '50'].forEach((word, i) => {
    g.fillStyle = '#0b2f9e'; g.fillRect(i * 128 + 5, 5, 118, 118);
    g.fillStyle = '#f7b500'; g.font = '600 92px Teko, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(word, i * 128 + 64, 72);
  });
  g.fillStyle = '#ffffff'; g.fillRect(0, 122, 6, 6);
  return picture(c, false);
}

function namePicture() {
  const [c, g] = canvas(1024, 128);
  g.fillStyle = '#0b2f9e'; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#f7b500'; g.font = '600 118px Teko, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('MARWAR RING', 512, 73);
  for (const x of [120, 904]) for (let i = 0; i < 12; i++) { g.fillStyle = (i + (i >> 2)) % 2 ? '#10131a' : '#efe9da'; g.fillRect(x - 64 + (i % 4) * 32, 16 + (i >> 2) * 32, 32, 32); }
  g.fillStyle = '#ffffff'; g.fillRect(0, 118, 14, 10);
  return picture(c, false);
}

function makeStartFrame(track) {
  const h = track.half, steel = '#7d8590', list = [];
  for (const s of [-1, 1]) {                          // two lattice towers
    const x = s * (h + 2.4);
    for (const a of [-0.35, 0.35]) for (const b of [-0.35, 0.35]) list.push([x + a, 3.6, b, 0.09, 7.2, 0.09, steel]);
    for (let y = 0; y < 7; y++) for (const b of [-0.35, 0.35]) list.push([x, y + 0.5, b, 1.2, 0.05, 0.05, steel, null, y % 2 ? 0.95 : -0.95]);
    list.push([x, 0.15, 0, 1.5, 0.3, 1.5, '#8d8478']);
  }
  const wide = h * 2 + 5.5;
  for (const [y, z] of [[5.7, -0.35], [5.7, 0.35], [7.2, -0.35], [7.2, 0.35]]) list.push([0, y, z, wide, 0.09, 0.09, steel]);
  list.push([0, 6.45, 0, h * 2 + 3.6, 1.5, 0.5, '#ffffff', [0, 0, 1, 1]]);
  list.push([0, 5.15, -0.3, 4.6, 0.7, 0.24, '#15171c']);
  const g = boxes(list);
  const mat = new THREE.MeshLambertMaterial({ map: namePicture(), vertexColors: true });
  const group = new THREE.Group();
  const frame = new THREE.Mesh(g, mat);
  group.add(frame);
  const lamps = Array.from({ length: 5 }, (_, i) => {   // the five start lights
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: '#2a0a08', toneMapped: false }));
    m.position.set((2 - i) * 0.86, 5.15, -0.43);
    group.add(m);
    return m;
  });
  // A little after the line, so the driver on the grid can see the name and the lights.
  group.position.set(track.x[4], 0, track.z[4]);
  group.rotation.y = Math.atan2(track.dirX[4], track.dirZ[4]);
  group.updateMatrixWorld(true);
  const shadow = new THREE.Mesh(g, pressed());
  shadow.matrixAutoUpdate = false;
  shadow.matrix.multiplyMatrices(press, frame.matrixWorld);
  shadow.renderOrder = -2;
  shadow.frustumCulled = false;
  return { group, shadow, lights(on) { lamps.forEach((m, i) => m.material.color.set(i < on ? '#ff2a1f' : '#2a0a08')); } };
}

function makeSigns(track) {
  const half = track.half, places = { right: [], left: [], post: [], m150: [], m100: [], m50: [] };
  for (let i = 4; i < track.count - 2; i++) {
    let bend = 0;
    for (let k = -2; k <= 2; k++) bend += track.bend[(i + k + track.count) % track.count] / 5;
    const heading = Math.atan2(track.dirX[i], track.dirZ[i]);
    const put = (kind, right, turn = 0) => places[kind].push({ kind, i, heading: heading + turn, down: false, x: track.x[i] - track.dirZ[i] * right, z: track.z[i] + track.dirX[i] * right });
    if (Math.abs(bend) > 1 / 260) {
      if (i % 3 === 0) put(bend > 0 ? 'right' : 'left', bend > 0 ? -half - 4.2 : half + 4.2, bend > 0 ? 0.25 : -0.25);
    } else if (i % 6 === 0) { put('post', -half - 2.8); put('post', half + 2.8); }
  }
  for (const corner of brakePlaces(track)) for (const metres of [150, 100, 50]) {
    const want = (corner.at - metres + track.length) % track.length;
    let i = 0;
    while (i < track.count - 1 && track.at[i + 1] <= want) i++;
    const heading = Math.atan2(track.dirX[i], track.dirZ[i]);
    for (const right of [-half - 3, half + 3]) places[`m${metres}`].push({ kind: 'post', i, heading, down: false, x: track.x[i] - track.dirZ[i] * right, z: track.z[i] + track.dirX[i] * right });
  }
  const group = new THREE.Group(), all = [];
  const mat = new THREE.MeshLambertMaterial({ map: arrowPicture(), vertexColors: true });
  const numbers = new THREE.MeshLambertMaterial({ map: numberPicture(), vertexColors: true });
  const legs = [[-1.4, 0.4, 0, 0.1, 0.8, 0.1, '#6b717c'], [1.4, 0.4, 0, 0.1, 0.8, 0.1, '#6b717c']];
  // The driver looks at the back face of the board, so its picture is turned round there.
  const shapes = {
    right: boxes([[0, 1.75, 0, 3.7, 1.9, 0.1, '#ffffff', [0, 0, 0.5, 1]], ...legs]),
    left: boxes([[0, 1.75, 0, 3.7, 1.9, 0.1, '#ffffff', [0.5, 0, 1, 1]], ...legs]),
    post: boxes([[0, 0.5, 0, 0.13, 1.0, 0.09, '#efe9da'], [0, 0.82, 0, 0.14, 0.16, 0.1, '#1a1c21'], [0, 0.82, -0.055, 0.07, 0.1, 0.01, '#f7b500']]),
  };
  ['m150', 'm100', 'm50'].forEach((name, i) => {
    shapes[name] = boxes([[0, 2.0, 0, 1.8, 1.8, 0.08, '#ffffff', [i / 3, 0, (i + 1) / 3, 1]], [0, 0.6, 0, 0.12, 1.2, 0.08, '#6b717c']]);
  });
  const dummy = new THREE.Object3D();
  for (const kind of Object.keys(places)) {
    const list = places[kind], m = new THREE.InstancedMesh(shapes[kind], kind[0] === 'm' ? numbers : mat, list.length);
    const shade = new THREE.InstancedMesh(shapes[kind], pressed(), list.length);
    shade.instanceMatrix = m.instanceMatrix;
    shade.matrixAutoUpdate = false;
    shade.matrix.copy(press);
    shade.renderOrder = -2;
    m.frustumCulled = shade.frustumCulled = false;
    shade.userData.small = true;
    const set = (n) => {
      const p = list[n];
      dummy.position.set(p.x, p.down ? 0.06 : 0, p.z);
      dummy.rotation.set(p.down ? 1.5 : 0, p.heading, 0, 'YXZ');
      dummy.updateMatrix();
      m.setMatrixAt(n, dummy.matrix);
      m.instanceMatrix.needsUpdate = true;
    };
    list.forEach((p, n) => { set(n); all.push([p, () => set(n)]); });
    group.add(shade, m);
  }
  return {
    group,
    standUp() { for (const [p, set] of all) if (p.down) { p.down = false; set(); } },
    touch(x, z, index) {                              // the car knocks signs over; it doesn't slow down
      for (const [p, set] of all) {
        if (p.down || Math.abs(p.i - index) > 6) continue;
        const reach = p.kind === 'post' ? 1.2 : 2.4;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < reach * reach) { p.down = true; set(); }
      }
    },
  };
}

export function makeWorld(renderer, track) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HAZE, 240, 2500);
  scene.background = new THREE.Color(HAZE);
  const skyCanvas = skyPicture();
  scene.environment = outdoorLight(renderer, skyCanvas);
  scene.environmentIntensity = 0.85;

  // Sky: the upper half of a ball around the camera.
  const skyMap = picture(skyCanvas, false);
  skyMap.wrapS = THREE.RepeatWrapping;
  const ball = new THREE.SphereGeometry(3000, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2 + 0.02);
  const p = ball.attributes.position, uv = ball.attributes.uv;
  for (let i = 0; i < p.count; i++) {                 // match the picture: angle around, height up
    const up = Math.max(0, Math.asin(clamp(p.getY(i) / 3000, -1, 1)));
    uv.setY(i, clamp(up / (Math.PI / 2), 0.004, 0.996));
    uv.setX(i, uv.getX(i) + 0.25);                    // the ball starts a quarter turn later than the picture
  }
  const dome = new THREE.Mesh(ball, new THREE.MeshBasicMaterial({ map: skyMap, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  dome.renderOrder = 20;
  dome.frustumCulled = false;
  scene.add(dome);
  const [gc, gg] = canvas(128, 128);
  const glow = gg.createRadialGradient(64, 64, 2, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,255,250,1)'); glow.addColorStop(0.12, 'rgba(255,250,228,.95)'); glow.addColorStop(0.24, 'rgba(255,238,196,.35)'); glow.addColorStop(1, 'rgba(255,232,180,0)');
  gg.fillStyle = glow; gg.fillRect(0, 0, 128, 128);
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: picture(gc, false), fog: false, depthWrite: false, toneMapped: false }));
  sunDisc.scale.setScalar(830);
  sunDisc.renderOrder = -9.5;
  scene.add(sunDisc);

  // Sand: one picture used at two sizes, so you don't see it repeat.
  const tile = 11, wide = 5400, sandMap = sandPicture();
  const sandMat = new THREE.MeshBasicMaterial({ map: sandMap, depthWrite: false, toneMapped: false, stencilWrite: true, stencilRef: 0x80, stencilFuncMask: 0x80, stencilFunc: THREE.NotEqualStencilFunc });
  sandMat.onBeforeCompile = sandShader;
  const plane = new THREE.PlaneGeometry(wide, wide).rotateX(-Math.PI / 2);
  const puv = plane.attributes.uv, pp = plane.attributes.position;
  for (let i = 0; i < 4; i++) puv.setXY(i, pp.getX(i) / tile, pp.getZ(i) / tile);
  const sand = new THREE.Mesh(plane, sandMat);
  sand.renderOrder = 10;
  sand.frustumCulled = false;
  scene.add(sand);

  const frame = makeStartFrame(track), signs = makeSigns(track);
  const place = makePlace(track, sandMap);
  scene.add(makeRoad(track), makeKerbs(track), frame.shadow, frame.group, signs.group, place.group);

  const sun = new THREE.DirectionalLight('#ffe7bd', 3.4);
  sun.position.copy(SUN);
  scene.add(sun, new THREE.HemisphereLight('#cfe2f5', '#c79a5f', 0.9));

  return {
    scene, signs, lights: frame.lights, dust: place.dust, land: place.land,
    simplify() { scene.traverse((o) => { if (o.userData.small) o.visible = false; }); },   // for slow phones: no grass, no small shadows
    follow(camera) {
      place.follow(camera);
      dome.position.set(camera.position.x, 0, camera.position.z);
      sunDisc.position.copy(camera.position).addScaledVector(SUN, 2900);
      // The sand moves with the camera and its picture moves back, so it looks endless.
      sandMap.offset.set(camera.position.x / tile, camera.position.z / tile);
      sand.position.set(camera.position.x, 0, camera.position.z);
    },
  };
}

// ===== GARAGE =====
// The start screen: the car on a polished floor in front of three Rajasthani arches at sunset.

export function makeGarage(renderer, makeMirror) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0c12');
  scene.fog = new THREE.Fog('#0a0c12', 9, 24);

  // Light bars on the ceiling. They are what you see shining in the paint.
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(18, 7, 18).translate(0, 3, 0), new THREE.MeshBasicMaterial({ color: '#0d0f15', side: THREE.BackSide })));
  const glowBox = (x, y, z, w, h, d, color, power) => {
    const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(power);
    room.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(x, y, z), m));
  };
  for (let i = 0; i < 4; i++) glowBox(-4.2 + i * 2.8, 5.6, 0, 0.5, 0.1, 11, '#eaf1ff', 11);
  glowBox(0, 1.8, -8.8, 12, 3.2, 0.1, '#ff9a45', 2.2);
  glowBox(-8.8, 1.6, 2, 0.1, 1.2, 9, '#3a66ff', 1.6);
  glowBox(0, -0.4, 0, 18, 0.1, 18, '#15181f', 1);
  const maker = new THREE.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.025, 0.1, 40).texture;
  maker.dispose();
  scene.environmentIntensity = 0.9;

  // Back wall of sandstone with cusped arches cut out.
  const wall = new THREE.Shape([[-24, -0.02], [24, -0.02], [24, 6.2], [-24, 6.2]].map((q) => new THREE.Vector2(...q)));
  const arch = (cx, half, spring) => {
    const pts = [[cx - half, 0.35], [cx + half, 0.35], [cx + half, spring]];
    const steps = 72;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI, leaf = Math.abs(Math.sin(a * 4.5 + (Math.PI / 4) * 0));
      const r = half * (0.8 + 0.2 * leaf ** 0.55), peak = 1.12 + 0.2 * Math.exp(-(((a - Math.PI / 2) / 0.16) ** 2));
      pts.push([cx + Math.cos(a) * r, spring + Math.sin(a) * r * peak]);
    }
    pts.push([cx - half, spring]);
    const path = new THREE.Path();
    path.setFromPoints(pts.map((q) => new THREE.Vector2(...q)));
    return path;
  };
  for (const cx of [-16.8, -12.6, -8.4, -4.2, 0, 4.2, 8.4, 12.6, 16.8]) wall.holes.push(arch(cx, 1.45, 2.1));
  const stone = new THREE.ExtrudeGeometry(wall, { depth: 0.7, bevelEnabled: false });
  const [sc, sg] = canvas(256, 256), sh = hills(256, 256, 4, 4, 5, 71), si = sg.createImageData(256, 256), sb = rgb('#c98f58');
  for (let i = 0; i < 65536; i++) {
    const y = i >> 8, x = i & 255, joint = y % 64 < 2 || (x + ((y >> 6) % 2) * 64) % 128 < 2 ? 0.62 : 1;
    for (let k = 0; k < 3; k++) si.data[i * 4 + k] = sb[k] * (0.7 + sh[i] * 0.6) * joint;
    si.data[i * 4 + 3] = 255;
  }
  sg.putImageData(si, 0, 0);
  const stoneMap = picture(sc);
  stoneMap.repeat.set(0.5, 0.5);
  const back = new THREE.Mesh(stone, new THREE.MeshStandardMaterial({ map: stoneMap, roughness: 0.9, envMapIntensity: 0.35 }));
  back.position.z = -6.6;

  const [kc, kg] = canvas(16, 256), dusk = kg.createLinearGradient(0, 0, 0, 256);  // sunset behind the arches
  dusk.addColorStop(0, '#1b2a5e'); dusk.addColorStop(0.45, '#8a5a86'); dusk.addColorStop(0.72, '#f08a3e'); dusk.addColorStop(0.86, '#ffd27a'); dusk.addColorStop(0.865, '#6d4326'); dusk.addColorStop(1, '#3a2415');
  kg.fillStyle = dusk; kg.fillRect(0, 0, 16, 256);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(64, 8).translate(0, 4, -9.5), new THREE.MeshBasicMaterial({ map: picture(kc, false), fog: false, toneMapped: false }));

  // Ceiling bars you can see.
  const bars = new THREE.Mesh(boxes(Array.from({ length: 4 }, (_, i) => [-4.2 + i * 2.8, 5.0, -1, 0.22, 0.05, 9, '#ffffff'])), new THREE.MeshBasicMaterial({ color: '#f2f6ff', toneMapped: false, fog: false }));

  // Polished floor: the car is drawn once more upside down below it, and the floor covers it halfway.
  const [fc, fg] = canvas(512, 512), fh = hills(512, 512, 3, 3, 6, 88), fi = fg.createImageData(512, 512);
  for (let i = 0; i < 262144; i++) {
    const v = 26 + fh[i] * 34, y = i >> 9, x = i & 511, j = y % 256 < 2 || x % 256 < 2 ? 0.55 : 1;
    fi.data[i * 4] = v * j; fi.data[i * 4 + 1] = v * 1.02 * j; fi.data[i * 4 + 2] = v * 1.1 * j;
    fi.data[i * 4 + 3] = 178 + fh[i] * 70;
  }
  fg.putImageData(fi, 0, 0);
  const floorMap = picture(fc);
  floorMap.repeat.set(9, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(54, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorMap, transparent: true, roughness: 0.32, metalness: 0.1, envMapIntensity: 0.7 }));
  floor.renderOrder = 1;
  const glowLow = sky.clone();
  glowLow.scale.y = -1;
  const backLow = back.clone();
  backLow.scale.y = -1;

  const key = new THREE.SpotLight('#fff1d8', 250, 24, 0.75, 0.7);
  key.position.set(3.5, 6.5, 5.5);
  const cool = new THREE.SpotLight('#7ea2ff', 90, 20, 0.9, 0.9);
  cool.position.set(-6, 5, 3);
  const warm = new THREE.PointLight('#ff9b4a', 30, 14);
  warm.position.set(0, 2.2, -5.0);
  scene.add(sky, glowLow, back, backLow, bars, floor, key, key.target, cool, cool.target, warm);
  scene.add(makeMirror());
  return { scene };
}
