// place.js - the desert around the track: dunes, far hills, the fort, a village, stands, trees, barriers and dust.
// Everything is our own design. The fort is inspired by the hill forts of Rajasthan, but copies none of them.
// Nothing solid stands closer than 36 metres to the middle of the road: a car that goes further out is put back first.

import * as THREE from '../lib/three.module.min.js';
import { hills, canvas, picture, random, SUN, HAZE } from './tools.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

export const FORT = { x: 1035, z: 30, high: 74, wide: 250 };          // straight ahead of the start
export const VILLAGE = { x: 152, z: 308, wide: 105 };         // straight ahead after corner 7

// ===== SHAPE OF THE LAND =====

const S = 256, soft = hills(S, S, 4, 4, 4, 301), rough = hills(S, S, 4, 4, 5, 77);
function wave(map, x, z, size) {                                        // a soft random height that repeats after size metres
  const u = ((x / size) % 1 + 1) % 1 * S, v = ((z / size) % 1 + 1) % 1 * S, x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
  const x1 = (x0 + 1) % S, y1 = (y0 + 1) % S;
  return lerp(lerp(map[y0 * S + x0], map[y0 * S + x1], fx), lerp(map[y1 * S + x0], map[y1 * S + x1], fx), fy);
}

// Wind builds dunes with a long gentle side and a short steep side.
function dune(x, z, length, bend) {
  const u = (x * 0.8 + z * 0.6) / length + (wave(soft, x + bend, z, 1500) - 0.47) * 5, p = u - Math.floor(u);
  return p < 0.8 ? smooth(p / 0.8) ** 1.25 : 1 - smooth((p - 0.8) / 0.2) ** 0.8;
}

export function makeLand(track) {
  const px = [], pz = [];
  for (let i = 0; i < track.count; i += 4) { px.push(track.x[i]); pz.push(track.z[i]); }
  const toRoad = (x, z) => {
    let best = 1e12;
    for (let i = 0; i < px.length; i++) { const d = (x - px[i]) ** 2 + (z - pz[i]) ** 2; if (d < best) best = d; }
    return Math.sqrt(best);
  };
  const inside = (x, z) => {
    let odd = false;
    for (let i = 0, j = px.length - 1; i < px.length; j = i++) if ((pz[i] > z) !== (pz[j] > z) && x < ((px[j] - px[i]) * (z - pz[i])) / (pz[j] - pz[i]) + px[i]) odd = !odd;
    return odd;
  };
  const height = (x, z, d = toRoad(x, z)) => {
    if (d < 44) return -1.5;
    const inner = inside(x, z), near = smooth((d - 44) / (inner ? 120 : 85));
    const big = dune(x, z, 290, 0) * (11 + 40 * wave(soft, x, z, 1900) ** 1.4), small = dune(x + 40, z - 90, 92, 300) * 4;
    let h = (big * (inner ? 0.36 : 1 + smooth((d - 200) / 500) * 1.1) + small * (inner ? 0.6 : 1)) * near;
    const fort = Math.hypot(x - FORT.x, z - FORT.z), home = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    h *= smooth((home - VILLAGE.wide * 0.9) / 80);                      // flat ground for the village
    if (z < 0 && x > -260 && x < 130) h *= smooth((-z - 90) / 90);       // and for the stands
    h *= 0.35 + 0.65 * smooth((fort - FORT.wide) / 200);
    return h - 0.7;
  };
  return { toRoad, inside, height };
}

function makeDunes(land, sandMap) {
  const group = new THREE.Group(), cell = 15, x0 = -1250, z0 = -900, nx = 181, nz = 181, step = 30;
  const h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = land.height(x0 + i * cell, z0 + j * cell);
  // The land is made of blocks. Far blocks use half the points, so on every block edge the points between must lie on a straight line.
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (j % step === 0 && i % 2) h[j * nx + i] = (h[j * nx + i - 1] + h[j * nx + i + 1]) / 2;
    if (i % step === 0 && j % 2) h[j * nx + i] = (h[(j - 1) * nx + i] + h[(j + 1) * nx + i]) / 2;
  }
  const at = (i, j) => h[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)];
  // Light: how much each spot faces the sun, and whether a dune in front takes the sun away.
  const light = new Float32Array(nx * nz), flat = Math.hypot(SUN.x, SUN.z), sx = SUN.x / flat, sz = SUN.z / flat, rise = (SUN.y / flat) * cell;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const here = at(i, j);
    if (here < -0.6 && at(i + 1, j) < -0.6 && at(i, j + 1) < -0.6) { light[j * nx + i] = 1; continue; }
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), l = Math.hypot(gx, 1, gz);
    let sun = Math.max(0, (-gx * SUN.x + SUN.y - gz * SUN.z) / l);
    for (let k = 1; k < 9 && sun > 0; k++) {
      const over = at(Math.round(i + sx * k), Math.round(j + sz * k)) - (here + rise * k);
      if (over > 0) sun *= Math.max(0, 1 - over / 2.5);
    }
    light[j * nx + i] = 0.36 + sun * (0.64 / SUN.y);
  }
  const map = sandMap.clone();
  map.offset.set(0, 0);
  const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, toneMapped: false });
  // Dunes are far away, so one look at the picture is enough (the flat sand takes two). That saves a slow phone work.
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv * 0.31).rgb * 1.24;');
  };
  for (let bj = 0; bj < nz - 1; bj += step) for (let bi = 0; bi < nx - 1; bi += step) {   // in blocks, so the phone skips what is behind you
    const away = land.toRoad(x0 + (bi + step / 2) * cell, z0 + (bj + step / 2) * cell), skip = away > 620 ? 2 : 1;
    const w = step / skip + 1, pos = [], uv = [], col = [], index = [];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const q = (bj + j * skip) * nx + bi + i * skip, x = x0 + (bi + i * skip) * cell, z = z0 + (bj + j * skip) * cell, l = light[q];
      pos.push(x, h[q], z);
      uv.push(x / 11, z / 11);
      const cold = clamp((1 - l) * 0.7, 0, 0.42), k = l * (0.86 + 0.3 * wave(rough, x, z, 420));   // shadows are a little bluer
      col.push(k * (1 - cold * 0.35), k * (1 - cold * 0.12), k * (1 + cold * 0.55));
      if (i < w - 1 && j < w - 1) {
        const p = j * w + i, r = q + skip * nx;
        if (h[q] > -0.65 || h[q + skip] > -0.65 || h[r] > -0.65 || h[r + skip] > -0.65) index.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
      }
    }
    if (!index.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    group.add(new THREE.Mesh(g, mat));
  }
  return group;
}

// Blue hills far away. They move with the camera, so they always stay at the horizon.
function makeFarHills() {
  const group = new THREE.Group(), haze = new THREE.Color(HAZE);
  [[2650, 330, 5, 0.42, '#8b8fa0'], [2350, 190, 9, 0.6, '#a08f86']].forEach(([far, high, seed, strong, color], n) => {
    const steps = 220, pos = [], col = [], index = [], top = haze.clone().lerp(new THREE.Color(color), strong);
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2, u = (i % steps) / steps;
      const ridge = wave(rough, u * 1000, seed * 37, 1000) * 1.5 - 0.28 + (wave(rough, u * 4000, seed * 71, 1000) - 0.47) * 0.35;
      pos.push(Math.sin(a) * far, -30, Math.cos(a) * far, Math.sin(a) * far, 14 + Math.max(0, ridge) * high, Math.cos(a) * far);
      col.push(haze.r, haze.g, haze.b, top.r, top.g, top.b);
      if (i < steps) { const p = i * 2; index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.renderOrder = 15 - n;
    group.add(m);
  });
  return group;
}

// ===== BUILDING =====
// Collects coloured shapes into one mesh.

class Pile {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.index = []; }

  add(g, color, m) {
    if (m) g.applyMatrix4(m);
    const base = this.pos.length / 3, c = new THREE.Color(color), n = g.attributes.position.count;
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    for (const v of g.attributes.uv.array) this.uv.push(v);
    for (let i = 0; i < n; i++) this.col.push(c.r, c.g, c.b);
    if (g.index) for (const i of g.index.array) this.index.push(base + i); else for (let i = 0; i < n; i++) this.index.push(base + i);
    return this;
  }

  // A box standing on y. The picture is laid on by size: one picture every (tx, ty) metres. plain = no picture.
  box(x, y, z, w, h, d, color, { turn = 0, tx = 10, ty = 8, plain = false } = {}) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = i >> 2, side = face < 2 ? d : w, tall = face === 2 || face === 3 ? 0 : h;
      uv.setXY(i, plain || !tall ? 0.004 : (uv.getX(i) * Math.max(1, Math.round(side / tx))), plain || !tall ? 0.004 : uv.getY(i) * Math.max(1, Math.round(h / ty)));
    }
    g.translate(0, y + h / 2, 0);
    if (turn) g.rotateY(turn);
    return this.add(g.translate(x, 0, z), color);
  }

  round(x, y, z, low, top, h, color, { sides = 12, tx = 10, ty = 8, plain = false, open = false } = {}) {
    const g = new THREE.CylinderGeometry(top, low, h, sides, 1, open), uv = g.attributes.uv, wrap = (sides + 1) * 2;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, plain || i >= wrap ? 0.004 : uv.getX(i) * Math.max(1, Math.round((low * 6.3) / tx)), plain || i >= wrap ? 0.004 : uv.getY(i) * Math.max(1, Math.round(h / ty)));
    return this.add(g.translate(x, y + h / 2, z), color);
  }

  dome(x, y, z, r, color, tall = 1, sides = 14) {                          // onion dome with a small point
    const shape = sides > 8 ? [[1, 0], [1.05, 0.16], [1.02, 0.36], [0.88, 0.6], [0.62, 0.84], [0.3, 1.02], [0.1, 1.14], [0.05, 1.3], [0, 1.42]] : [[1, 0], [1.03, 0.3], [0.7, 0.78], [0.12, 1.1], [0, 1.42]];
    const line = shape.map(([a, b]) => new THREE.Vector2(a * r, b * r * tall));
    const g = new THREE.LatheGeometry(line, sides);
    g.attributes.uv.array.fill(0.004);
    return this.add(g.translate(x, y, z), color);
  }

  // Chhatri: a small open pavilion with pillars and a dome. far = simpler, for places nobody comes close to.
  chhatri(x, y, z, r, color, domeColor, pillars = 6, far = false) {
    this.round(x, y, z, r * 1.15, r * 1.15, r * 0.22, color, { sides: far ? 6 : 8, plain: true, open: far });
    for (let i = 0; i < pillars; i++) {
      const a = (i / pillars) * Math.PI * 2;
      this.round(x + Math.cos(a) * r * 0.86, y + r * 0.2, z + Math.sin(a) * r * 0.86, r * 0.1, r * 0.09, r * 1.5, color, { sides: far ? 3 : 5, plain: true, open: true });
    }
    this.round(x, y + r * 1.66, z, r * 1.34, r * 1.02, r * 0.2, color, { sides: far ? 8 : 12, plain: true });
    return this.dome(x, y + r * 1.84, z, r * 0.92, domeColor, 1, far ? 7 : 12);
  }

  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.index);
    return new THREE.Mesh(g, material);
  }
}

// Walls of big stones.
function stonePicture() {
  const [c, g] = canvas(256, 256), n = hills(256, 256, 4, 4, 5, 143), rnd = random(17), img = g.createImageData(256, 256), d = img.data;
  const row = 32, tone = Array.from({ length: 64 }, () => 0.86 + rnd() * 0.24);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = y * 256 + x, r = y >> 5, shift = (r % 2) * 32, b = ((x + shift) >> 6) % 4;
    const joint = y % row < 2 || (x + shift) % 64 < 2 ? 0.66 : 1, v = 255 * clamp(tone[r * 8 + b] * (0.72 + n[i] * 0.5) * joint, 0, 1);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 252, 4, 4);
  return picture(c);
}

// A palace front: rows of arched windows and small balconies.
function palacePicture() {
  const [c, g] = canvas(256, 256), n = hills(256, 256, 3, 3, 5, 91), img = g.createImageData(256, 256), d = img.data;
  for (let i = 0; i < 65536; i++) { const v = 255 * clamp(0.74 + n[i] * 0.4, 0, 1); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const arch = (x, y, w, h, color) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h * 0.6);
    g.quadraticCurveTo(x - w / 2, y - h * 0.9, x, y - h); g.quadraticCurveTo(x + w / 2, y - h * 0.9, x + w / 2, y - h * 0.6); g.lineTo(x + w / 2, y); g.fill();
  };
  for (let r = 0; r < 2; r++) {
    const y = 118 + r * 128;
    g.fillStyle = 'rgba(70,40,20,.5)'; g.fillRect(0, y - 116, 256, 5);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(0, y - 122, 256, 6); g.fillRect(0, y - 8, 256, 4);
    for (let i = 0; i < 4; i++) {
      const x = 32 + i * 64, big = (i + r) % 2 === 0;
      arch(x, y - 14, big ? 42 : 26, big ? 84 : 58, 'rgba(255,255,255,.8)');
      arch(x, y - 16, big ? 32 : 18, big ? 74 : 48, '#3a2415');
      if (big) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x - 25, y - 40, 50, 6); g.fillStyle = 'rgba(60,34,16,.55)'; g.fillRect(x - 25, y - 34, 50, 4); for (let k = -20; k <= 20; k += 8) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + k - 1, y - 40, 2, 24); } }
    }
  }
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 252, 4, 4);
  return picture(c);
}

function rockHill(x, z, wide, high, flatTop) {
  const around = 72, rings = 16, pos = [], col = [], index = [], uv = [], stone = new THREE.Color('#a5754a'), dark = new THREE.Color('#7a5535'), mix = new THREE.Color();
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= around; i++) {
    const a = ((i % around) / around) * Math.PI * 2, t = r / rings, far = lerp(flatTop, wide, t ** 1.15);
    const crag = (wave(rough, Math.cos(a) * 900 + far * 6, Math.sin(a) * 900 + far * 3, 1000) - 0.47) * 2;
    const h = t < 0.02 ? high : high * (1 - smooth(t) ** 0.85) + crag * high * 0.34 * Math.sin(Math.min(1, t * 1.25) * Math.PI) - t * 6;
    const push = 1 + crag * 0.16 * smooth(t * 3);
    pos.push(x + Math.cos(a) * far * push, h, z + Math.sin(a) * far * push);
    mix.copy(dark).lerp(stone, clamp(0.55 + crag * 0.8, 0, 1)).lerp(new THREE.Color('#cfa468'), smooth((t - 0.62) / 0.38));
    col.push(mix.r, mix.g, mix.b);
    uv.push((i / around) * 26, t * 8);
    if (r < rings && i < around) { const p = r * (around + 1) + i; index.push(p, p + 1, p + around + 1, p + 1, p + around + 2, p + around + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const f = g.toNonIndexed();                                             // hard edges look like broken rock
  f.computeVertexNormals();
  return f;
}

function makeFort(mats) {
  const group = new THREE.Group(), { x, z, high: H, wide } = FORT, walls = new Pile(), palace = new Pile(), rnd = random(29);
  const sand = '#d99a5b', light = '#e8b679', deep = '#c07f45', white = '#f1dcc0';
  group.add(new THREE.Mesh(rockHill(x, z, wide, H, 92), mats.rock));

  // Outer wall with round towers. The side to the track is the tallest.
  const n = 14, ring = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, r = 88 + (i % 3) * 5;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r * 1.08, 0.5 - 0.5 * Math.cos(a)];
  });
  ring.forEach(([ax, az, front], i) => {
    const [bx, bz, front2] = ring[(i + 1) % n], len = Math.hypot(bx - ax, bz - az), turn = -Math.atan2(bz - az, bx - ax);
    const tall = 15 + 7 * (front + front2) / 2, low = H - 26;
    walls.box((ax + bx) / 2, low, (az + bz) / 2, len, tall + 26, 5, sand, { turn, tx: 14, ty: 14 });
    for (let k = 0; k < len / 4.4; k++) {                                   // teeth on top of the wall
      const t = (k + 0.5) / (len / 4.4);
      walls.box(lerp(ax, bx, t), H + tall, lerp(az, bz, t), 2.5, 2.6, 2.2, light, { turn, plain: true });
    }
    const r = 9 + front * 3.5, top = tall + 6 + front * 5;
    walls.round(ax, low, az, r * 1.22, r, top + 26, sand, { sides: 14, tx: 14, ty: 14 });
    walls.round(ax, H + top - 3.4, az, r * 1.02, r * 1.12, 3.4, light, { sides: 14, plain: true });
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; walls.box(ax + Math.cos(a) * r, H + top, az + Math.sin(a) * r, 2.3, 2.7, 2.3, light, { turn: -a, plain: true }); }
    if (i % 2 === 1) walls.chhatri(ax, H + top, az, 4.6, light, white, 4, true);
  });

  // The palace: blocks that step up towards the middle, each with an edge, corner pavilions and domes.
  const block = (bx, bz, w, d, base, h, color, corners = true) => {
    palace.box(x + bx, H + base, z + bz, w, h, d, color, { tx: 17, ty: 15 });
    palace.box(x + bx, H + base + h, z + bz, w + 2.4, 1.3, d + 2.4, white, { plain: true });
    palace.box(x + bx, H + base + h + 1.3, z + bz, w + 0.6, 1.7, d + 0.6, light, { plain: true });
    if (corners) for (const a of [-1, 1]) for (const b of [-1, 1]) palace.chhatri(x + bx + a * (w / 2 - 3), H + base + h + 2.6, z + bz + b * (d / 2 - 3), 2.8, light, white, 4, true);
  };
  block(-34, -34, 44, 34, 0, 34, light);
  block(-38, 16, 38, 48, 0, 27, sand);
  block(-8, -8, 46, 58, 0, 46, light);
  block(6, -40, 40, 30, 0, 38, deep);
  block(22, 24, 44, 46, 0, 36, sand);
  block(-2, 48, 36, 24, 0, 30, light);
  block(-6, -10, 26, 30, 46, 14, white, false);
  palace.round(x - 6, H + 60, z - 10, 10.5, 10.5, 4, white, { sides: 16, plain: true });
  palace.dome(x - 6, H + 64, z - 10, 10.5, white, 1.05, 18);
  for (const [cx, cz] of [[-15, -21], [3, -21], [-15, 1], [3, 1]]) palace.chhatri(x + cx, H + 61, z + cz, 3.2, light, white, 4, true);
  // Gate towards the track.
  palace.box(x - 92, H - 12, z + 2, 12, 34, 26, deep, { tx: 13, ty: 17 });
  palace.box(x - 98.4, H - 12, z + 2, 0.8, 19, 11, '#2c1a0e', { plain: true });
  for (const s of [-9, 9]) palace.chhatri(x - 92, H + 22, z + 2 + s, 3.4, light, white, 4, true);
  // Flags.
  const flags = new Pile();
  for (const [fx, fz, up] of [[-6, -10, 79], [-34, -34, 41], [22, 24, 43], [-92, 2, 30]]) {
    flags.box(x + fx, H + up - 4, z + fz, 0.45, 18, 0.45, '#5a4632', { plain: true });
    const t = new THREE.BufferGeometry();
    t.setAttribute('position', new THREE.Float32BufferAttribute([x + fx, H + up + 14, z + fz, x + fx, H + up + 7, z + fz, x + fx + 3 - rnd() * 6, H + up + 10.5, z + fz + 12], 3));
    t.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    t.computeVertexNormals();
    flags.add(t, '#f28a1c');
  }
  group.add(walls.mesh(mats.stone), palace.mesh(mats.palace), flags.mesh(mats.plain));
  return group;
}

// ===== VILLAGE AND PAVILIONS =====

function housePicture() {
  const [c, g] = canvas(256, 128), n = hills(256, 128, 6, 3, 5, 55), img = g.createImageData(256, 128), d = img.data;
  for (let i = 0; i < 32768; i++) { const v = 255 * clamp(0.8 + n[i] * 0.3, 0, 1); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(80,52,30,.35)'; g.fillRect(0, 112, 256, 16);
  const hole = (x, y, w, h) => { g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = '#33241a'; g.fillRect(x, y, w, h); };
  hole(26, 58, 26, 62); hole(84, 44, 20, 26); hole(132, 44, 20, 26); hole(192, 58, 26, 62); hole(232, 30, 14, 16);
  g.fillStyle = 'rgba(120,70,30,.8)'; g.fillRect(27, 60, 12, 60); g.fillRect(193, 60, 12, 60);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 124, 3, 4);
  return picture(c);
}

function makeVillage(mats, land) {
  const p = new Pile(), rnd = random(61), taken = [];
  const paint = ['#5f95d8', '#4f86cf', '#7fb0e6', '#5f95d8', '#f0e6d2', '#e9d2a8', '#e2a985', '#d88f78', '#4a7fc6', '#f0e6d2'];
  for (let tries = 0; tries < 900 && taken.length < 62; tries++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * VILLAGE.wide * 0.82, x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r;
    const w = 7 + rnd() * 7, d = 6 + rnd() * 6;
    if (r < 13 || taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < (q[2] + Math.max(w, d)) * 0.62)) continue;
    taken.push([x, z, Math.max(w, d)]);
    const color = paint[Math.floor(rnd() * paint.length)], h = 3.6 + (rnd() < 0.45 ? 3.4 : 0) + (rnd() < 0.14 ? 3.4 : 0), turn = Math.round(rnd() * 3) * 0.3 + 0.2;
    p.box(x, -0.2, z, w, h, d, color, { turn, tx: 8, ty: 3.5 });
    p.box(x, h - 0.2, z, w + 0.4, 0.7, d + 0.4, '#efe4d0', { turn, plain: true });
    if (rnd() < 0.5) p.box(x + 1, h + 0.4, z, w * 0.4, 2.4, d * 0.45, color, { turn, tx: 8, ty: 3.5 });
  }
  // A white temple in the middle.
  p.box(VILLAGE.x, 0, VILLAGE.z, 13, 2, 13, '#efe6d6', { plain: true });
  p.box(VILLAGE.x, 2, VILLAGE.z, 8.5, 6, 8.5, '#f6efe2', { tx: 8, ty: 6 });
  for (let i = 0; i < 5; i++) p.round(VILLAGE.x, 8 + i * 2.7, VILLAGE.z, 5.2 - i * 0.85, 4.4 - i * 0.85, 2.8, '#f6efe2', { sides: 10, plain: true });
  p.dome(VILLAGE.x, 21.4, VILLAGE.z, 1.1, '#f0b429');
  // Pavilions near the track, so corners look different from each other.
  const row = [[70, 118, 5.2], [92, 126, 4.2], [54, 138, 4.2], [-30, 818, 5], [-14, 838, 4], [-640, 196, 5], [-652, 220, 4], [880, 742, 5], [896, 764, 4]];
  for (const [x, z, r] of row) if (land.toRoad(x, z) > 40 + r) p.chhatri(x, Math.max(0, land.height(x, z)) - 0.1, z, r, '#dca066', '#f3e2c8', 8);
  return p.mesh(mats.house);
}

// ===== STANDS, WALLS AND FLAGS =====

function crowdPicture() {                                                  // rows of people with bright turbans and scarves
  const [c, g] = canvas(1024, 256), rnd = random(83), bright = ['#f28a1c', '#e8412f', '#f7c52b', '#e85a9b', '#f5f0e6', '#2f7fd6', '#3aa35c', '#f28a1c', '#c93b2b', '#7a4fc0'];
  g.fillStyle = '#4b4a50'; g.fillRect(0, 0, 1024, 256);
  for (let r = 0; r < 12; r++) {
    const y = 10 + r * 21;
    g.fillStyle = r % 2 ? '#63636b' : '#5a5a62'; g.fillRect(0, y + 8, 1024, 13);
    for (let x = 5; x < 1024; x += 11.4) {
      if (rnd() < 0.13) continue;
      const px = x + (rnd() - 0.5) * 4, py = y + (rnd() - 0.5) * 3, shirt = bright[Math.floor(rnd() * bright.length)], hat = bright[Math.floor(rnd() * bright.length)];
      g.fillStyle = shirt; g.fillRect(px - 4.2, py + 4, 8.4, 11);
      if (rnd() < 0.2) { g.fillRect(px - 6, py - 4, 2.4, 10); g.fillRect(px + 3.6, py - 4, 2.4, 10); }
      g.fillStyle = '#7c4f33'; g.beginPath(); g.arc(px, py + 1, 3.1, 0, 7); g.fill();
      if (rnd() < 0.6) { g.fillStyle = hat; g.beginPath(); g.ellipse(px, py - 1.4, 3.9, 2.5, 0, 0, 7); g.fill(); } else { g.fillStyle = '#1d1512'; g.beginPath(); g.arc(px, py - 0.6, 3, Math.PI, 0); g.fill(); }
    }
  }
  g.fillStyle = '#ffffff'; g.fillRect(0, 250, 8, 6);
  return picture(c);
}

function makeStands(mats) {
  const group = new THREE.Group(), frame = new Pile(), people = new Pile();
  const stand = (x, z, long, face) => {                                    // face: 1 looks to +z, -1 looks to -z
    const deep = 15, high = 9, low = 1.8;
    const g = new THREE.BufferGeometry(), a = x - (long / 2) * face, b = x + (long / 2) * face, turns = long / 46;
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, low, z, b, low, z, b, low + high, z - deep * face, a, low + high, z - deep * face], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.03, turns, 0.03, turns, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    people.add(g, '#ffffff');
    frame.box(x, 0, z + 0.2 * face, long, low + 0.5, 0.4, '#1a4fd6', { plain: true });
    frame.box(x, 0, z - deep * face, long, low + high + 5, 0.4, '#cfd4dc', { plain: true });
    for (const s of [-1, 1]) frame.box(x + (s * long) / 2, 0, z - (deep / 2) * face, 0.4, low + high * 0.55, deep, '#aab1bd', { plain: true });
    frame.box(x, low + high + 5, z - deep * 0.46 * face, long + 2, 0.35, deep * 1.12, '#f1e6d2', { plain: true });
    for (let k = 0; k <= long / 11.5; k++) frame.box(x - long / 2 + k * 11.5, 0, z - deep * 0.72 * face, 0.35, low + high + 5, 0.35, '#8f98a6', { plain: true });
    for (let k = 0; k < long / 5.75; k++) frame.box(x - long / 2 + (k + 0.5) * 5.75, low + high + 3.7, z + deep * 0.09 * face, 5.75, 1.3, 0.15, ['#f28a1c', '#f7c52b', '#1a4fd6', '#e85a9b'][k % 4], { plain: true });
  };
  for (const x of [-190, -139, -88, -37]) stand(x, -40, 46, 1);
  stand(-262, 40, 69, -1);
  stand(560, -42, 46, 1);
  group.add(frame.mesh(mats.plain), people.mesh(mats.crowd));
  return group;
}

function tyrePicture() {
  const [c, g] = canvas(128, 64);
  g.fillStyle = '#15161a'; g.fillRect(0, 0, 128, 64);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
    const x = 10.7 + i * 21.3, y = 8 + r * 16;
    g.fillStyle = r === 1 ? '#f0b429' : r === 2 ? '#2456d8' : '#33363e'; g.beginPath(); g.ellipse(x, y, 9.6, 6.6, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x - 7, y - 5.4, 14, 1.6);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x - 9, y + 3.4, 18, 3);
  }
  return picture(c);
}
function wallPicture() {
  const [c, g] = canvas(512, 64);
  g.fillStyle = '#e6dcc8'; g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#0b2f9e'; g.fillRect(0, 6, 256, 46); g.fillStyle = '#f7b500'; g.fillRect(256, 6, 256, 46);
  g.font = '600 46px Teko, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f7b500'; g.fillText('MARWAR RING', 128, 32); g.fillStyle = '#0b2f9e'; g.fillText('MARWAR RING', 384, 32);
  g.fillStyle = 'rgba(80,60,40,.35)'; g.fillRect(0, 54, 512, 10);
  return picture(c);
}

function makeBarriers(track, land) {
  const group = new THREE.Group(), tyres = [], walls = [], n = track.count, away = 37;
  const spot = (i, right) => [track.x[i] - track.dirZ[i] * right, track.z[i] + track.dirX[i] * right, Math.atan2(track.dirX[i], track.dirZ[i])];
  const free = (x, z) => land.toRoad(x, z) > away - 1.6;                    // not on another part of the track
  for (let i = 0; i < n; i++) {
    let bend = 0;
    for (let k = -14; k <= 6; k++) bend += track.bend[(i + k + n) % n];
    if (Math.abs(bend) > 0.045) { const [x, z, a] = spot(i, bend > 0 ? -away : away); if (free(x, z)) tyres.push([x, z, a]); }
    if (Math.abs(track.z[i]) < 0.5 && i % 2 === 0) for (const s of [-1, 1]) { const [x, z, a] = spot(i, s * (away - 0.6)); if (free(x, z)) walls.push([x, z, a]); }
  }
  const make = (list, w, h, l, map, turnsU) => {
    const g = new THREE.BoxGeometry(w, h, l), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) if (i < 8) uv.setX(i, uv.getX(i) * turnsU); else if (i < 16) uv.setXY(i, 0.01, 0.02);
    const m = new THREE.InstancedMesh(g.translate(0, h / 2, 0), new THREE.MeshLambertMaterial({ map }), list.length), o = new THREE.Object3D();
    list.forEach(([x, z, a], i) => { o.position.set(x, 0, z); o.rotation.y = a; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false;
    group.add(m);
  };
  make(tyres, 1.1, 1.25, 4.4, tyrePicture(), 1);
  make(walls, 0.35, 1.15, 8.05, wallPicture(), 1);
  return group;
}

// ===== PLANTS, CAMELS AND FLAGS =====
// Flat pictures. Trees and bushes are two crossed pictures, so they look full from every side.

function plantPicture() {                                                  // left to right: khejri tree, bush, dry grass, camel
  const [c, g] = canvas(1024, 256), rnd = random(19);
  const leaf = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, r * 1.35, r, rnd() * 3, 0, 7); g.fill(); };
  // tree
  g.strokeStyle = '#5a4129'; g.lineCap = 'round';
  const branch = (x, y, a, len, w) => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (rnd() - 0.5) * len * 0.3, (y + y2) / 2, x2, y2); g.stroke();
    if (w > 2.4) for (let k = 0; k < 3; k++) branch(x2, y2, a + (rnd() - 0.5) * 1.7, len * (0.55 + rnd() * 0.25), w * 0.62);
  };
  branch(128, 254, -1.62, 70, 13); branch(130, 200, -2.3, 48, 7); branch(130, 196, -0.8, 48, 7);
  for (let i = 0; i < 620; i++) {
    const a = rnd() * 7, r = Math.sqrt(rnd()), x = 128 + Math.cos(a) * r * 112, y = 86 + Math.sin(a) * r * 56 + Math.abs(x - 128) * 0.16, up = (86 - y) / 60;
    leaf(x, y, 3 + rnd() * 5, ['#4d5b2a', '#5d6d32', '#6f7f3c', '#87924a'][clamp(Math.floor(1.4 + up * 1.6 + rnd() * 1.4), 0, 3)]);
  }
  // bush
  g.strokeStyle = '#6a5233';
  for (let i = 0; i < 26; i++) { g.lineWidth = 1.6; g.beginPath(); g.moveTo(384 + (rnd() - 0.5) * 20, 254); g.lineTo(384 + (rnd() - 0.5) * 190, 150 + rnd() * 70); g.stroke(); }
  for (let i = 0; i < 420; i++) { const a = Math.PI + rnd() * Math.PI, r = Math.sqrt(rnd()); leaf(384 + Math.cos(a) * r * 106, 252 + Math.sin(a) * r * 104, 3 + rnd() * 4.5, ['#5a6130', '#6d7239', '#858446', '#9a9456'][Math.floor(rnd() * 4)]); }
  // dry grass
  for (let i = 0; i < 230; i++) { g.strokeStyle = ['#b99a55', '#cdb06a', '#a58645', '#8f7a3e'][Math.floor(rnd() * 4)]; g.lineWidth = 1.4 + rnd() * 1.6; const x = 640 + (rnd() - 0.5) * 90; g.beginPath(); g.moveTo(x, 255); g.quadraticCurveTo(x + (x - 640) * 0.4, 200, x + (x - 640) * 1.3 + (rnd() - 0.5) * 30, 118 + rnd() * 90); g.stroke(); }
  // camel, walking to the left, with a bright blanket
  const body = '#a87a4a', shade = '#8a6239';
  g.strokeStyle = shade; g.lineWidth = 9;
  for (const [x, y] of [[862, 252], [948, 252]]) { g.beginPath(); g.moveTo(x + 12, 170); g.lineTo(x + 14, 212); g.lineTo(x + 4, y); g.stroke(); }
  g.fillStyle = body; g.beginPath(); g.moveTo(846, 150); g.bezierCurveTo(850, 118, 880, 118, 892, 104); g.bezierCurveTo(904, 82, 924, 84, 934, 106); g.bezierCurveTo(948, 116, 972, 118, 976, 146); g.bezierCurveTo(976, 184, 940, 180, 912, 184); g.bezierCurveTo(880, 188, 848, 188, 846, 150); g.fill();
  g.strokeStyle = body; g.lineWidth = 17; g.beginPath(); g.moveTo(858, 152); g.bezierCurveTo(826, 176, 816, 130, 812, 88); g.stroke();
  g.beginPath(); g.ellipse(797, 78, 22, 11, -0.12, 0, 7); g.fillStyle = body; g.fill(); g.beginPath(); g.ellipse(818, 66, 5, 8, 0.4, 0, 7); g.fill();
  g.lineWidth = 10;
  for (const [x, y] of [[850, 252], [966, 252]]) { g.beginPath(); g.moveTo(x + 14, 166); g.lineTo(x + 4, 210); g.lineTo(x - 2, y); g.stroke(); }
  g.fillStyle = '#d6402e'; g.beginPath(); g.moveTo(886, 112); g.quadraticCurveTo(912, 72, 942, 112); g.lineTo(946, 152); g.lineTo(884, 154); g.fill();
  g.fillStyle = '#f7c52b'; g.fillRect(884, 144, 62, 6); g.fillRect(886, 122, 58, 4);
  return picture(c, false);
}

function makePlants(land, track) {
  const group = new THREE.Group(), rnd = random(207);
  const mat = new THREE.MeshBasicMaterial({ map: plantPicture(), alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false, color: '#f4e6cf' });
  const cross = (u0, u1, wide, high, planes) => {
    const pos = [], uv = [], index = [];
    for (let k = 0; k < planes; k++) {
      const a = (k / planes) * Math.PI, c = (Math.cos(a) * wide) / 2, s = (Math.sin(a) * wide) / 2, b = pos.length / 3;
      pos.push(-c, 0, -s, c, 0, s, c, high, s, -c, high, -s);
      uv.push(u0, 0.004, u1, 0.004, u1, 0.996, u0, 0.996);
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  };
  const o = new THREE.Object3D(), shadows = [];
  const plant = (shape, count, min, max, small, big, shadow) => {
    const list = [];
    for (let tries = 0; tries < count * 30 && list.length < count; tries++) {
      const i = Math.floor(rnd() * track.count), right = (rnd() < 0.5 ? -1 : 1) * lerp(min, max, rnd() ** 1.6);
      const x = track.x[i] - track.dirZ[i] * right, z = track.z[i] + track.dirX[i] * right;
      if (land.toRoad(x, z) < min - 2 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.wide * 0.8 || (z < -30 && z > -66 && x > -230 && x < 600) || (z > 30 && z < 64 && x < -220 && x > -305)) continue;
      const y = Math.max(0, land.height(x, z));
      if (y > 9) continue;
      list.push([x, y, z, lerp(small, big, rnd())]);
    }
    const m = new THREE.InstancedMesh(shape, mat, list.length);
    list.forEach(([x, y, z, s], i) => {
      o.position.set(x, y - 0.08, z); o.rotation.set(0, rnd() * 3, 0); o.scale.setScalar(s); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      const t = 0.8 + rnd() * 0.3; m.setColorAt(i, new THREE.Color(t, t, t));
      if (y < 0.05) shadows.push([x, z, s * shadow]);
    });
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  plant(cross(0.002, 0.248, 7.6, 7.4, 3), 110, 40, 210, 0.7, 1.35, 3.4);
  plant(cross(0.252, 0.498, 2.6, 1.5, 2), 300, 17, 150, 0.6, 1.5, 1.2);
  plant(cross(0.53, 0.72, 0.9, 0.95, 2), 420, 11, 60, 0.6, 1.4, 0.4).userData.small = true;

  // Soft shadows on the ground, stretched away from the sun.
  const [sc, sg] = canvas(64, 64), r = sg.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(30,18,8,.6)'); r.addColorStop(0.6, 'rgba(30,18,8,.4)'); r.addColorStop(1, 'rgba(30,18,8,0)');
  sg.fillStyle = r; sg.fillRect(0, 0, 64, 64);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: picture(sc, false), transparent: true, depthWrite: false, toneMapped: false }), shadows.length);
  shadows.forEach(([x, z, s], i) => {
    o.position.set(x - SUN.x * s * 1.2, 0, z - SUN.z * s * 1.2); o.rotation.set(0, Math.atan2(SUN.x, SUN.z), 0); o.scale.set(s * 1.7, 1, s * 3.2); o.updateMatrix(); shade.setMatrixAt(i, o.matrix);
  });
  shade.renderOrder = -2.5;
  shade.frustumCulled = false;
  shade.userData.small = true;
  group.add(shade);

  // Camels walk in a line on the sand between the start straight and the village, and outside corner 9.
  const camel = cross(0.752, 0.998, 3.3, 3.3, 1), herd = [];
  for (let i = 0; i < 6; i++) herd.push([-60 + i * 7.5, 232 + Math.sin(i) * 2, 0.25]);
  for (let i = 0; i < 5; i++) herd.push([-470 + i * 7, 402 + i * 2.4, -0.3]);
  for (let i = 0; i < 5; i++) herd.push([706 + i * 3, 190 - i * 7.5, 1.3]);
  const cm = new THREE.InstancedMesh(camel, mat, herd.length);
  herd.forEach(([x, z, a], i) => { o.position.set(x, Math.max(0, land.height(x, z)) - 0.05, z); o.rotation.set(0, a, 0); o.scale.setScalar(0.9 + (i % 3) * 0.08); o.updateMatrix(); cm.setMatrixAt(i, o.matrix); });
  cm.frustumCulled = false;
  group.add(cm);

  // Bright flags along the start straight.
  const flag = new THREE.BufferGeometry(), poles = [], tone = ['#f28a1c', '#f7c52b', '#1a4fd6', '#e85a9b', '#e8412f'];
  const P = [[-0.04, 0], [0.04, 0], [0.04, 7.4], [-0.04, 7.4]], idx = [0, 1, 2, 0, 2, 3, 4, 5, 6];
  flag.setAttribute('position', new THREE.Float32BufferAttribute([...P.flatMap(([a, b]) => [a, b, 0]), 0.04, 7.3, 0, 0.04, 4.9, 0, 2.7, 6.1, 0.3], 3));
  flag.setIndex(idx);
  for (let x = -330; x <= 430; x += 19) for (const s of [-1, 1]) if (land.toRoad(x, s * 38.4) > 36 && !(s < 0 && x > -218 && x < -10) && !(s > 0 && x > -300 && x < -224)) poles.push([x, s * 38.4]);
  const fm = new THREE.InstancedMesh(flag, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), poles.length);
  poles.forEach(([x, z], i) => { o.position.set(x, 0, z); o.rotation.set(0, -0.35 + (i % 5) * 0.08, 0); o.scale.setScalar(1); o.updateMatrix(); fm.setMatrixAt(i, o.matrix); fm.setColorAt(i, new THREE.Color(tone[i % 5])); });
  fm.frustumCulled = false;
  group.add(fm);
  return group;
}

// ===== DUST =====
// Small clouds behind the wheels when the car drives on sand.

function makeDust() {
  const many = 84, pos = new Float32Array(many * 3), look = new Float32Array(many * 2), life = new Float32Array(many).fill(9), speed = new Float32Array(many * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('look', new THREE.BufferAttribute(look, 2));              // size, strength
  const [c, k] = canvas(64, 64), r = k.createRadialGradient(32, 32, 1, 32, 32, 31);
  r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.5, 'rgba(255,255,255,.38)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  k.fillStyle = r; k.fillRect(0, 0, 64, 64);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: picture(c, false) }, tint: { value: new THREE.Color().setRGB(0.95, 0.84, 0.65) }, scale: { value: 500 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec2 look; varying float a; uniform float scale; void main(){ a = look.y; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(look.x * scale / -p.z, 420.); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 tint; varying float a; void main(){ if (a < .01) discard; float m = texture2D(map, gl_PointCoord).a * a; gl_FragColor = vec4(tint, m); }',
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  const rnd = random(5);
  let next = 0;
  const wait = [];
  return {
    points,
    clear() { life.fill(9); look.fill(0); g.attributes.look.needsUpdate = true; },
    // who: number of the car. blow: 0 to 1, how much dust this car makes now
    blow(dt, who, blow, x, z, heading, pace) {
      wait[who] = Math.max(0, wait[who] || 0) - dt;
      const fx = Math.sin(heading), fz = Math.cos(heading);
      while (blow > 0.05 && wait[who] <= 0) {
        wait[who] += who ? 0.05 : 0.022;                                   // your own car gets the most
        for (const side of [-0.8, 0.8]) {
          const i = next; next = (next + 1) % many;
          life[i] = 0;
          pos[i * 3] = x - fx * 2 - fz * side; pos[i * 3 + 1] = 0.3; pos[i * 3 + 2] = z - fz * 2 + fx * side;
          // The air behind the car pulls the dust along.
          speed[i * 3] = fx * pace * 0.86 + (rnd() - 0.5) * 3; speed[i * 3 + 1] = 0.9 + rnd() * 1.8; speed[i * 3 + 2] = fz * pace * 0.86 + (rnd() - 0.5) * 3;
          look[i * 2] = blow;
        }
      }
    },
    move(dt, pixels) {
      mat.uniforms.scale.value = pixels;
      let alive = false;
      for (let i = 0; i < many; i++) {
        if (life[i] > 1) { look[i * 2 + 1] = 0; continue; }
        alive = true;
        life[i] += dt / 1.15;
        for (let k2 = 0; k2 < 3; k2++) { pos[i * 3 + k2] += speed[i * 3 + k2] * dt; speed[i * 3 + k2] *= 1 - 1.1 * dt; }
        look[i * 2] = 1 + life[i] * 4.2;
        look[i * 2 + 1] = 0.62 * Math.max(0, 1 - life[i]) * Math.min(1, 0.25 + life[i] * 12);
      }
      points.visible = alive;
      g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true;
    },
  };
}

// ===== ALL TOGETHER =====

export function makePlace(track, sandMap) {
  const land = makeLand(track), group = new THREE.Group();
  const mats = {
    stone: new THREE.MeshLambertMaterial({ map: stonePicture(), vertexColors: true }),
    palace: new THREE.MeshLambertMaterial({ map: palacePicture(), vertexColors: true }),
    house: new THREE.MeshLambertMaterial({ map: housePicture(), vertexColors: true }),
    rock: new THREE.MeshLambertMaterial({ vertexColors: true }),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    crowd: new THREE.MeshBasicMaterial({ map: crowdPicture(), vertexColors: true, toneMapped: false, color: '#d8cfc4' }),
  };
  const far = makeFarHills(), dust = makeDust();
  group.add(makeDunes(land, sandMap), makeFort(mats), makeVillage(mats, land), makeStands(mats), makeBarriers(track, land), makePlants(land, track), far, dust.points);
  return { group, dust, land, follow(camera) { far.position.set(camera.position.x, 0, camera.position.z); } };
}
