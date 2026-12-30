// car.js - the racing car: smooth body, painted design, carbon parts, wheels, cockpit and driver.
// The nose points along +z, up is +y, the left side of the car is +x. Sizes are in metres.
// Everything here is our own design. No real team, sponsor or maker is copied.

import * as THREE from '../lib/three.module.min.js';

const YELLOW = '#f7b500', BLUE = '#0b2f9e', NAVY = '#07174a', CARBON = '#14161a', PALE = '#dfe8ff';
const NUMBER = '26';

// ===== BUILDING TOOLS =====

const lerp = (a, b, t) => a + (b - a) * t;
const spline = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);

export function geometry(pos, uv, index, nor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

// Joins many shapes into one, so the phone draws them in one go.
export function join(list) {
  const pos = [], nor = [], uv = [], col = [], index = [];
  for (const g of list) {
    const base = pos.length / 3, n = g.attributes.position.count;
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    if (g.attributes.uv) for (const v of g.attributes.uv.array) uv.push(v); else for (let i = 0; i < n * 2; i++) uv.push(0);
    if (g.attributes.color) for (const v of g.attributes.color.array) col.push(v); else for (let i = 0; i < n * 3; i++) col.push(1);
    if (g.index) for (const i of g.index.array) index.push(base + i); else for (let i = 0; i < n; i++) index.push(base + i);
  }
  const g = geometry(pos, uv, index, nor);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function tint(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const move = (g, x, y, z) => g.translate(x, y, z);

function mirrorX(g) {                              // the same shape for the other side of the car
  const m = g.clone();
  m.scale(-1, 1, 1);
  const p = m.attributes.position.count;
  const idx = m.index ? [...m.index.array] : [...Array(p).keys()];
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  m.setIndex(idx);
  const n = m.attributes.normal;                   // scale() already mirrored the positions; fix the normals
  const o = g.attributes.normal;
  for (let i = 0; i < p; i++) n.setXYZ(i, -o.getX(i), o.getY(i), o.getZ(i));
  return m;
}

// A smooth body through cross-sections. Each section: z, x, y, w and h (half sizes), n (2 = oval, 5 = box), top and low (narrower top or bottom).
// spot: where this body sits on the paint sheet, [left, top, right, bottom] from 0 to 1.
export function body(sections, { around = 28, between = 4, spot = [0, 0, 1, 1], open, caps = [true, true] } = {}) {
  const keys = ['z', 'x', 'y', 'w', 'h', 'n', 'top', 'low'];
  const base = { x: 0, n: 2.6, top: 1, low: 1 };
  const s = sections.map((q) => ({ ...base, ...q })).sort((a, b) => a.z - b.z);
  const rows = [];
  for (let i = 0; i < s.length - 1; i++) for (let k = 0; k < between; k++) {
    const [a, b, c, d] = [s[Math.max(0, i - 1)], s[i], s[i + 1], s[Math.min(s.length - 1, i + 2)]];
    const r = {};
    for (const key of keys) r[key] = key === 'z' ? lerp(b.z, c.z, k / between) : spline(a[key], b[key], c[key], d[key], k / between);
    rows.push(r);
  }
  rows.push(s[s.length - 1]);
  const pos = [], uv = [], index = [];
  const z0 = rows[0].z, z1 = rows[rows.length - 1].z, wide = around + 1;
  for (const r of rows) for (let i = 0; i <= around; i++) {
    const a = -Math.PI / 2 + (i / around) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a);
    const sx = Math.sign(c) * Math.abs(c) ** (2 / r.n), sy = Math.sign(t) * Math.abs(t) ** (2 / r.n);
    pos.push(r.x + r.w * sx * (sy > 0 ? lerp(1, r.top, sy) : lerp(1, r.low, -sy)), r.y + r.h * sy, r.z);
    uv.push(lerp(spot[0], spot[2], (r.z - z0) / (z1 - z0)), 1 - lerp(spot[1], spot[3], i / around));
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < around; i++) {
    if (open && open(lerp(rows[j].z, rows[j + 1].z, 0.5), (i + 0.5) / around)) continue;
    const p = j * wide + i;
    index.push(p, p + 1, p + wide, p + 1, p + wide + 1, p + wide);
  }
  const g = geometry(pos, uv, index);
  const n = g.attributes.normal;                   // hide the seam under the car
  for (let j = 0; j < rows.length; j++) {
    const p = j * wide, q = p + around;
    const v = new THREE.Vector3(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize();
    n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z);
  }
  const parts = [g];
  caps.forEach((on, end) => {
    if (!on) return;
    const row = end ? rows.length - 1 : 0, r = rows[row], cp = [r.x, r.y, r.z], cu = [uv[row * wide * 2], uv[(row * wide + (around >> 2)) * 2 + 1]], ci = [];
    for (let i = 0; i <= around; i++) {
      const q = (row * wide + i) * 3;
      cp.push(pos[q], pos[q + 1], pos[q + 2]);
      cu.push(cu[0], cu[1]);
      if (i < around) ci.push(0, end ? i + 1 : i + 2, end ? i + 2 : i + 1);
    }
    parts.push(geometry(cp, cu, ci));
  });
  const out = parts.length > 1 ? join(parts) : g;
  out.rows = rows;
  return out;
}

// A wing across the car. shape(t) gives { x, y, z, chord, angle } for t from -1 to 1.
export function wing(shape, { across = 28, thick = 0.09, bend = 0.1, spot = [0, 0, 1, 1], steps = 7 } = {}) {
  const loop = [];
  for (let i = 0; i <= steps; i++) loop.push([i / steps, 1]);
  for (let i = steps - 1; i > 0; i--) loop.push([i / steps, -1]);
  const pos = [], uv = [], index = [], n = loop.length;
  for (let a = 0; a <= across; a++) {
    const t = -1 + (2 * a) / across, s = shape(t);
    const c = Math.cos(s.angle), d = Math.sin(s.angle);
    loop.concat([loop[0]]).forEach(([k, side], q) => {
      const back = k ** 1.4 * s.chord;                         // from the front edge to the back
      const lift = (-bend * 4 * k * (1 - k) + side * thick * Math.sqrt(k) * (1 - k) * 1.6) * s.chord;
      pos.push(s.x, s.y + back * d + lift * c, s.z - back * c + lift * d);
      uv.push(lerp(spot[0], spot[2], a / across), 1 - lerp(spot[1], spot[3], q / n));
    });
  }
  for (let a = 0; a < across; a++) for (let q = 0; q < n; q++) {
    const p = a * (n + 1) + q, r = p + n + 1;
    index.push(p, r, p + 1, p + 1, r, r + 1);
  }
  return geometry(pos, uv, index);
}

// A flat plate cut out in the side view (z, y), then moved to x.
export function plate(points, x, thick, { round = true, bulge = 0 } = {}) {
  const shape = new THREE.Shape();
  const v = points.map(([z, y]) => new THREE.Vector2(z, y));
  if (round) shape.setFromPoints(new THREE.SplineCurve([...v, v[0]]).getPoints(points.length * 5)); else shape.setFromPoints(v);
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 6 });
  g.rotateY(-Math.PI / 2);                                     // shape x -> z, depth -> -x
  g.translate(x + thick / 2, 0, 0);
  if (bulge) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bulge * Math.sin((p.getY(i) - 0.05) * 4));
    g.computeVertexNormals();
  }
  return g;
}

export function rod(a, b, r, flat = 1, sides = 8) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), sides, 1);
  g.scale(1, 1, flat);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
}
export const tube = (points, r, steps = 40, closed = false, sides = 8) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), steps, r, sides, closed);
export const ball = (x, y, z, r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z);
export const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// ===== PAINT SHEET =====
// One picture holds the design of all painted parts.

const SHEET = 1024;
const SPOT = {                                                  // left, top, right, bottom in pixels
  tub: [0, 0, 1024, 256], cover: [0, 256, 640, 512], fin: [648, 264, 1016, 376], solidBlue: [660, 400, 700, 440],
  solidYellow: [720, 400, 760, 440], solidNavy: [780, 400, 820, 440], pod: [0, 512, 1024, 768], wing: [0, 772, 1024, 892],
  halo: [0, 900, 1024, 956], flap: [0, 960, 1024, 1020],
  solidCarbon: [840, 400, 880, 440], solidGlass: [900, 400, 940, 440],
};
export const spot = (name) => SPOT[name].map((v) => v / SHEET);
export const flat = (g, name) => {                                     // one plain colour from the sheet
  const [a, b, c, d] = spot(name), n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = (a + c) / 2; uv[i * 2 + 1] = 1 - (b + d) / 2; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

// look: the colours, number and words of one car. size: pixels of the picture; the rivals need fewer.
const OURS = { main: YELLOW, second: BLUE, dark: NAVY, line: PALE, ink: NAVY, number: NUMBER, words: 'MARWAR RING', squeeze: 1.15 };
export function paintSheet(look = OURS, size = SHEET) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.scale(size / SHEET, size / SHEET);
  g.fillStyle = look.main;
  g.fillRect(0, 0, SHEET, SHEET);
  const font = (size) => { g.font = `600 ${size}px Teko, "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };

  // Draws the design for the right side, then mirrored for the left side.
  // Inside draw: x from 0 (back) to w (front), y from 0 (top of the car) to h (under the car).
  const sides = ([x0, y0, x1, y1], draw, words) => {
    const w = x1 - x0, h = (y1 - y0) / 2, mid = y0 + h;
    for (const left of [false, true]) {
      g.save();
      g.beginPath(); g.rect(x0, left ? y0 : mid, w, h); g.clip();
      g.translate(x0, mid);
      if (left) g.scale(1, -1);
      draw(w, h);
      g.restore();
      if (!words) continue;
      for (const [text, x, y, size, color, squeeze = 1] of words) {
        g.save();
        g.translate(x0 + x * w, mid + (left ? -y * h : y * h));
        if (left) g.rotate(Math.PI);
        g.scale(squeeze, 1);
        g.fillStyle = color;
        font(size);
        g.fillText(text, 0, size * 0.06);
        g.restore();
      }
    }
  };
  const area = (color, points) => {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  const seam = (points) => {
    g.strokeStyle = 'rgba(10,12,20,.45)'; g.lineWidth = 1.6;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };

  sides(SPOT.tub, (w, h) => {                                   // nose and cockpit
    area(look.second, [[0, 0], [w * 0.3, 0], [w * 0.42, h * 0.5], [w * 0.62, h * 0.66], [w, h * 0.74], [w, h], [0, h]]);
    area(look.line, [[w * 0.3, 0], [w * 0.308, 0], [w * 0.43, h * 0.48], [w * 0.62, h * 0.63], [w, h * 0.715], [w, h * 0.74], [w * 0.62, h * 0.66], [w * 0.42, h * 0.5]]);
    area(CARBON, [[0, h * 0.8], [w * 0.7, h * 0.86], [w, h * 0.9], [w, h], [0, h]]);
    area(look.second, [[w * 0.955, 0], [w, 0], [w, h], [w * 0.925, h]]);
    seam([[w * 0.64, 0], [w * 0.64, h]]);
    seam([[w * 0.45, 0], [w * 0.47, h * 0.6]]);
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(10,12,20,.4)'; g.beginPath(); g.arc(w * 0.632, h * (0.06 + i * 0.1), 1.7, 0, 7); g.fill(); }
  });
  g.save();                                                     // number on the nose, read from the front
  g.translate(790, 128);
  g.rotate(-Math.PI / 2);
  font(84);
  g.fillStyle = look.ink;
  g.fillText(look.number, 0, 6);
  g.restore();

  sides(SPOT.cover, (w, h) => {                                 // engine cover
    area(look.second, [[0, 0], [w * 0.62, 0], [w * 0.86, h], [0, h]]);
    area(look.line, [[w * 0.62, 0], [w * 0.635, 0], [w * 0.875, h], [w * 0.86, h]]);
    area(look.dark, [[0, h * 0.4], [w * 0.4, h * 0.62], [w * 0.55, h], [0, h]]);
    seam([[w * 0.5, 0], [w * 0.62, h]]);
    for (let i = 0; i < 6; i++) area('#05070d', [[w * (0.16 + i * 0.045), h * 0.2], [w * (0.185 + i * 0.045), h * 0.2], [w * (0.205 + i * 0.045), h * 0.36], [w * (0.18 + i * 0.045), h * 0.36]]);
  });

  sides(SPOT.pod, (w, h) => {                                   // side pods
    area(look.main, [[0, 0], [w, 0], [w, h], [0, h]]);
    area(look.second, [[0, 0], [w * 0.2, 0], [w * 0.52, h * 0.5], [w, h * 0.7], [w, h], [0, h]]);
    area(look.line, [[w * 0.2, 0], [w * 0.215, 0], [w * 0.53, h * 0.48], [w, h * 0.67], [w, h * 0.7], [w * 0.52, h * 0.5]]);
    area(CARBON, [[0, h * 0.82], [w, h * 0.86], [w, h], [0, h]]);
    for (let i = 0; i < 9; i++) area('#07090f', [[w * (0.36 + i * 0.03), h * 0.08], [w * (0.374 + i * 0.03), h * 0.08], [w * (0.392 + i * 0.03), h * 0.24], [w * (0.378 + i * 0.03), h * 0.24]]);
    seam([[w * 0.93, 0], [w * 0.93, h]]);
  }, [[look.words, 0.73, 0.475, 58, look.ink, look.squeeze]]);

  {                                                             // fin: right half drawn normally, used twice
    const [x0, y0, x1, y1] = SPOT.fin;
    g.fillStyle = look.main; g.fillRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
    area(look.second, [[x0 - 8, y0 - 8], [x0 + 150, y0 - 8], [x0 + 90, y1 + 8], [x0 - 8, y1 + 8]]);
    font(92); g.fillStyle = look.ink; g.fillText(look.number, x0 + 232, (y0 + y1) / 2 + 8);
  }
  for (const [name, color] of [['solidBlue', look.second], ['solidYellow', look.main], ['solidNavy', look.dark], ['solidCarbon', CARBON], ['solidGlass', '#07090f']]) {
    const [x0, y0, x1, y1] = SPOT[name];
    g.fillStyle = color; g.fillRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
  }
  {                                                             // wings: yellow in the middle, blue at the ends
    const [x0, y0, x1, y1] = SPOT.wing;
    g.fillStyle = look.main; g.fillRect(x0, y0, x1, y1 - y0);
    area(look.second, [[0, y0], [250, y0], [190, y1], [0, y1]]);
    area(look.second, [[1024, y0], [774, y0], [834, y1], [1024, y1]]);
    const [, fy0, , fy1] = SPOT.flap;
    g.fillStyle = look.second; g.fillRect(0, fy0, 1024, fy1 - fy0);
  }
  {                                                             // head guard with the name of the game
    const [x0, y0, x1, y1] = SPOT.halo;
    g.fillStyle = '#0d0f14'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function weaveSheet() {                                         // carbon fibre: small crossed threads
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = (x + y) % 2 ? 205 : 255;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x * 8, y * 8, 8, 8);
    g.fillStyle = 'rgba(0,0,0,.16)';
    if ((x + y) % 2) g.fillRect(x * 8, y * 8 + 6, 8, 2); else g.fillRect(x * 8 + 6, y * 8, 2, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const worldUv = (g, size) => {                                  // lays the carbon pattern on by position
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getY(i)) / size; uv[i * 2 + 1] = (p.getZ(i) + p.getY(i) * 0.6) / size; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};

// ===== PARTS =====

export const both = (g) => [g, mirrorX(g)];

function paintedParts() {
  const inside = (z, u) => z > -0.62 && z < 0.5 && u > 0.355 && u < 0.645;   // the cockpit opening
  const tub = body([
    { z: 3.0, y: 0.205, w: 0.085, h: 0.04, n: 2.2 }, { z: 2.86, y: 0.225, w: 0.115, h: 0.062, n: 2.3 },
    { z: 2.5, y: 0.285, w: 0.145, h: 0.092, n: 2.6 }, { z: 2.0, y: 0.37, w: 0.18, h: 0.135, n: 3, top: 0.86 },
    { z: 1.5, y: 0.425, w: 0.215, h: 0.175, n: 3.2, top: 0.84 }, { z: 1.0, y: 0.45, w: 0.265, h: 0.2, n: 3.3, top: 0.86 },
    { z: 0.5, y: 0.455, w: 0.325, h: 0.225, n: 3.6, top: 0.92 }, { z: 0.0, y: 0.45, w: 0.355, h: 0.24, n: 4, top: 0.95 },
    { z: -0.5, y: 0.45, w: 0.355, h: 0.25, n: 4, top: 0.93 }, { z: -0.95, y: 0.44, w: 0.33, h: 0.25, n: 3.4, top: 0.8 },
  ], { around: 32, between: 5, spot: spot('tub'), open: inside, caps: [false, true] });
  const cover = body([
    { z: -0.44, y: 0.93, w: 0.125, h: 0.105, n: 2.8, top: 0.75 }, { z: -0.7, y: 0.86, w: 0.17, h: 0.185, n: 2.6, top: 0.6 },
    { z: -1.1, y: 0.7, w: 0.25, h: 0.3, n: 2.4, top: 0.45 }, { z: -1.6, y: 0.53, w: 0.2, h: 0.29, n: 2.3, top: 0.4 },
    { z: -2.05, y: 0.42, w: 0.13, h: 0.2, n: 2.3, top: 0.5 }, { z: -2.36, y: 0.37, w: 0.075, h: 0.1, n: 2.4, top: 0.8 },
  ], { around: 28, between: 5, spot: spot('cover'), caps: [true, false] });
  const pod = body([
    { z: 0.46, x: 0.585, y: 0.475, w: 0.215, h: 0.125, n: 4.5, low: 0.86 }, { z: 0.2, x: 0.59, y: 0.455, w: 0.245, h: 0.165, n: 3.8, low: 0.8 },
    { z: -0.25, x: 0.565, y: 0.425, w: 0.265, h: 0.195, n: 3.3, low: 0.74 }, { z: -0.75, x: 0.49, y: 0.38, w: 0.245, h: 0.195, n: 3, low: 0.72 },
    { z: -1.25, x: 0.36, y: 0.325, w: 0.185, h: 0.16, n: 2.8, low: 0.8 }, { z: -1.8, x: 0.22, y: 0.285, w: 0.1, h: 0.1, n: 2.6 },
  ], { around: 28, between: 5, spot: spot('pod'), caps: [true, false] });
  const podRight = body([                                       // built, not mirrored, so the words read the right way
    { z: 0.46, x: -0.585, y: 0.475, w: 0.215, h: 0.125, n: 4.5, low: 0.86 }, { z: 0.2, x: -0.59, y: 0.455, w: 0.245, h: 0.165, n: 3.8, low: 0.8 },
    { z: -0.25, x: -0.565, y: 0.425, w: 0.265, h: 0.195, n: 3.3, low: 0.74 }, { z: -0.75, x: -0.49, y: 0.38, w: 0.245, h: 0.195, n: 3, low: 0.72 },
    { z: -1.25, x: -0.36, y: 0.325, w: 0.185, h: 0.16, n: 2.8, low: 0.8 }, { z: -1.8, x: -0.22, y: 0.285, w: 0.1, h: 0.1, n: 2.6 },
  ], { around: 28, between: 5, spot: spot('pod'), caps: [true, false] });

  // Fin on the engine cover, one face for each side.
  const [fa, fb, fc, fd] = spot('fin');
  const fin = [1, -1].map((s) => {
    const line = [[-0.72, 0.98, 1.02], [-1.1, 0.8, 1.0], [-1.6, 0.6, 0.95], [-2.0, 0.45, 0.88], [-2.3, 0.4, 0.8]];
    const pos = [], uv = [], index = [], nor = [];
    line.forEach(([z, low, high], i) => {
      for (const y of [low, high]) {
        pos.push(s * 0.006, y, z);
        nor.push(s, 0, 0);
        const along = (z + 2.3) / 1.58, k = s < 0 ? along : 1 - along;
        uv.push(lerp(fa, fc, k), 1 - lerp(fd, fb, (y - 0.4) / 0.64));
      }
      if (i) { const p = i * 2; index.push(...(s > 0 ? [p - 2, p, p - 1, p - 1, p, p + 1] : [p - 2, p - 1, p, p - 1, p + 1, p])); }
    });
    return geometry(pos, uv, index, nor);
  });

  // Front wing: three blades that hang down a little beside the nose.
  const dip = (t) => 0.135 - 0.045 * Math.sin(Math.min(1, Math.abs(t) * 1.5) * Math.PI) + 0.05 * Math.max(0, Math.abs(t) - 0.82) / 0.18;
  const front = [
    { back: 0, up: 0, chord: 0.27, angle: 0.07, name: 'wing' }, { back: 0.215, up: 0.035, chord: 0.18, angle: 0.34, name: 'flap' },
    { back: 0.345, up: 0.1, chord: 0.15, angle: 0.55, name: 'wing' },
  ].map((e) => wing((t) => ({
    x: t * 0.955, y: dip(t) + e.up, z: 3.0 - 0.3 * Math.abs(t) ** 1.5 - e.back,
    chord: e.chord * (1 - 0.12 * Math.abs(t)), angle: e.angle * (e.back ? 0.55 + 0.45 * Math.min(1, Math.abs(t) * 2) : 1),
  }), { across: 36, spot: spot(e.name) }));
  const frontEnd = flat(plate([[2.76, 0.07], [2.8, 0.17], [2.62, 0.3], [2.3, 0.33], [2.2, 0.24], [2.22, 0.07], [2.5, 0.055]], 0.965, 0.014, { bulge: 0.02 }), 'solidBlue');

  // Rear wing: two blades between tall end plates.
  const rear = [{ y: 0.86, z: -2.12, chord: 0.36, angle: 0.13, name: 'wing' }, { y: 0.965, z: -2.42, chord: 0.2, angle: 0.62, name: 'flap' }]
    .map((e) => wing((t) => ({ x: t * 0.585, y: e.y - 0.05 * Math.max(0, Math.abs(t) - 0.6) / 0.4, z: e.z, chord: e.chord, angle: e.angle }), { across: 22, thick: 0.1, spot: spot(e.name) }));
  const rearEnd = flat(plate([[-2.08, 0.86], [-2.14, 0.98], [-2.32, 1.07], [-2.58, 1.1], [-2.63, 0.98], [-2.6, 0.7], [-2.5, 0.5], [-2.3, 0.44], [-2.2, 0.56]], 0.595, 0.014), 'solidBlue');

  // Mirrors and the small camera on top.
  const mirror = flat(ball(0.52, 0.745, 0.5, 0.09, 1.0, 0.52, 0.55), 'solidYellow');
  const topCamera = flat(new THREE.CapsuleGeometry(0.028, 0.12, 4, 10).rotateZ(Math.PI / 2).translate(0, 1.085, -0.62), 'solidYellow');
  const headrest = both(flat(body([
    { z: -0.62, x: 0.2, y: 0.8, w: 0.075, h: 0.11, n: 3 }, { z: -0.35, x: 0.225, y: 0.765, w: 0.062, h: 0.085, n: 3 }, { z: 0.02, x: 0.255, y: 0.7, w: 0.04, h: 0.04, n: 2.6 },
  ], { around: 14 }), 'solidNavy'));
  return join([tub, cover, pod, podRight, ...fin, ...front, ...both(frontEnd), ...rear, ...both(rearEnd), ...both(mirror), topCamera, ...headrest]);
}

function carbonParts() {
  const c = (g, color = '#1b1d22') => tint(worldUv(g, 0.05), color);
  const parts = [];
  // Floor with a curved edge, then the rising part at the back.
  const outline = [[0.28, 1.25], [0.5, 1.0], [0.7, 0.55], [0.775, 0.1], [0.78, -0.75], [0.66, -1.05], [0.5, -1.3], [0.47, -1.8]];
  const shape = new THREE.Shape([...outline.map(([x, z]) => new THREE.Vector2(x, z)), ...outline.slice().reverse().map(([x, z]) => new THREE.Vector2(-x, z))]);
  const floor = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  floor.rotateX(Math.PI / 2);
  floor.scale(1, 1, 1);
  floor.translate(0, 0.085, 0);
  parts.push(c(floor));
  parts.push(...both(c(tube([[0.7, 0.1, 0.5], [0.79, 0.13, 0.1], [0.8, 0.13, -0.7], [0.68, 0.11, -1.02]], 0.012, 20), '#2b2e35')));
  const rise = (z0, y0, z1, y1, w) => {
    const g = new THREE.PlaneGeometry(w * 2, Math.hypot(z1 - z0, y1 - y0));
    g.rotateX(Math.PI / 2 + Math.atan2(y1 - y0, z0 - z1));
    return g.translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
  };
  parts.push(c(rise(-1.78, 0.07, -2.4, 0.26, 0.47)));
  for (const x of [-0.46, -0.24, 0.24, 0.46]) parts.push(c(plate([[-1.8, 0.075], [-2.4, 0.14], [-2.42, 0.27], [-2.1, 0.17]], x, 0.01, { round: false })));
  // Inside of the cockpit, and dark mouths of the air inlets.
  const hole = (x, y, z, w, h) => new THREE.CircleGeometry(1, 24).scale(w, h, 1).translate(x, y, z);
  parts.push(...both(tint(hole(0.585, 0.475, 0.466, 0.19, 0.098), '#020203')), tint(hole(0, 0.925, -0.434, 0.1, 0.08), '#020203'));
  parts.push(...both(c(tube([[0.39, 0.38, 0.47], [0.38, 0.58, 0.47], [0.58, 0.602, 0.47], [0.79, 0.58, 0.47], [0.78, 0.37, 0.47], [0.58, 0.348, 0.47]], 0.012, 30, true))));
  parts.push(c(tube([[0.105, 0.84, -0.43], [0.095, 1.0, -0.43], [0, 1.035, -0.43], [-0.095, 1.0, -0.43], [-0.105, 0.84, -0.43], [0, 0.825, -0.43]], 0.012, 30, true)));
  // Soft edge around the cockpit opening.
  parts.push(tint(tube([[0.25, 0.665, 0.36], [0.3, 0.685, 0.05], [0.31, 0.7, -0.3], [0.27, 0.7, -0.62], [0, 0.71, -0.66], [-0.27, 0.7, -0.62], [-0.31, 0.7, -0.3], [-0.3, 0.685, 0.05], [-0.25, 0.665, 0.36], [-0.13, 0.665, 0.5], [0.13, 0.665, 0.5]], 0.03, 60, true), '#0d0e11'));
  // Arms that hold the wheels, and the drive shafts.
  const arm = (a, b, r = 0.014, f = 2.2) => parts.push(...both(c(rod(a, b, r, f), '#202329')));
  arm([0.17, 0.52, 2.0], [0.72, 0.47, 1.85]); arm([0.2, 0.53, 1.42], [0.72, 0.47, 1.78]);
  arm([0.15, 0.28, 2.05], [0.72, 0.22, 1.86]); arm([0.2, 0.3, 1.38], [0.72, 0.22, 1.78]);
  arm([0.18, 0.55, 1.62], [0.7, 0.24, 1.82], 0.012, 1); arm([0.16, 0.4, 2.12], [0.72, 0.36, 1.98], 0.01, 1.4);
  arm([0.12, 0.5, -1.2], [0.64, 0.5, -1.58]); arm([0.1, 0.5, -1.95], [0.64, 0.5, -1.66]);
  arm([0.12, 0.24, -1.15], [0.64, 0.2, -1.58]); arm([0.1, 0.24, -2.0], [0.64, 0.2, -1.68]);
  arm([0.1, 0.36, -1.62], [0.64, 0.36, -1.62], 0.026, 1);
  // Head guard: a strong bow over the driver.
  parts.push(c(tube([[0.3, 0.74, -0.62], [0.355, 0.86, -0.45], [0.36, 0.945, -0.15], [0.29, 0.965, 0.17], [0.15, 0.955, 0.37], [0, 0.95, 0.43], [-0.15, 0.955, 0.37], [-0.29, 0.965, 0.17], [-0.36, 0.945, -0.15], [-0.355, 0.86, -0.45], [-0.3, 0.74, -0.62]], 0.028, 72, false, 12), '#17191e'));
  parts.push(c(rod([0, 0.94, 0.43], [0, 0.63, 0.8], 0.016, 2.4), '#17191e'));
  // Rear wing holder, lower rear blade, tail and mirror arms.
  for (const x of [-0.07, 0.07]) parts.push(c(plate([[-2.2, 0.44], [-2.36, 0.42], [-2.42, 0.84], [-2.3, 0.88], [-2.24, 0.86]], x, 0.012, { round: false })));
  parts.push(c(wing((t) => ({ x: t * 0.55, y: 0.5, z: -2.24, chord: 0.17, angle: 0.4 }), { across: 6 })));
  parts.push(c(box(0, 0.33, -2.42, 0.12, 0.14, 0.12)));
  parts.push(...both(c(rod([0.3, 0.63, 0.42], [0.47, 0.72, 0.5], 0.008, 2))));
  parts.push(c(rod([0, 0.62, 1.1], [0, 0.72, 1.1], 0.005)));
  // Seat, chest and shoulders of the driver.
  parts.push(tint(ball(0, 0.52, -0.3, 0.26, 1, 0.75, 0.6), NAVY));
  parts.push(tint(box(0, 0.32, 0.05, 0.6, 0.02, 1.1), '#08090b'));
  return join(parts);
}

function insideTub() {                                          // dark inner wall, seen through the opening
  const g = body([
    { z: -0.6, y: 0.47, w: 0.31, h: 0.22, n: 4 }, { z: 0.0, y: 0.46, w: 0.32, h: 0.215, n: 4 }, { z: 0.6, y: 0.46, w: 0.28, h: 0.195, n: 3.5 },
  ], { around: 24, open: (z, u) => u > 0.36 && u < 0.64 && z < 0.45 });
  return tint(g, '#0b0c0f');
}

// ===== WHEELS =====

function wheelShapes(half, radius) {
  const turn = (points) => new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), 40).rotateZ(-Math.PI / 2);
  const R = radius, h = half;
  const tyre = turn([
    [R * 0.66, -h * 0.9], [R * 0.7, -h * 0.97], [R * 0.8, -h], [R * 0.9, -h * 0.975], [R * 0.965, -h * 0.9], [R * 0.992, -h * 0.78], [R, -h * 0.5], [R, 0],
    [R, h * 0.5], [R * 0.992, h * 0.78], [R * 0.965, h * 0.9], [R * 0.9, h * 0.975], [R * 0.8, h], [R * 0.7, h * 0.97], [R * 0.66, h * 0.9],
  ]);
  const parts = [];
  for (const s of [1, -1]) {
    const face = (points) => { const g = turn(points.map(([r, x]) => [r, x * s])); return s > 0 ? g : flip(g); };
    parts.push(tint(face([[R * 0.665, h * 0.92], [R * 0.64, h * 0.93], [R * 0.62, h * 0.86]]), '#e2b52c'));   // bright rim edge
    parts.push(tint(face([[R * 0.62, h * 0.86], [R * 0.45, h * 0.72], [R * 0.2, h * 0.66], [R * 0.12, h * 0.78], [0.001, h * 0.8]]), '#2c2f36'));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.014, R * 0.44, R * 0.075).translate(0, R * 0.39, 0).rotateZ(-s * 0.09);
      parts.push(tint(g.translate(s * h * 0.79, 0, 0).rotateX(a), i % 5 === 0 ? '#c9ced8' : '#5b616c'));
    }
    parts.push(tint(new THREE.CylinderGeometry(R * 0.075, R * 0.09, 0.03, 6).rotateZ(-s * Math.PI / 2).translate(s * h * 0.86, 0, 0), '#d8332c'));
  }
  const marks = [];                                             // yellow marks on the side of the tyre
  for (const s of [1, -1]) for (const start of [0.25, 0.25 + Math.PI]) {
    const g = new THREE.RingGeometry(R * 0.795, R * 0.84, 26, 1, start, 2.35);
    g.rotateY((s * Math.PI) / 2);
    marks.push(g.translate(s * (h + 0.0015), 0, 0));
  }
  return { tyre, rim: join(parts), marks: join(marks) };
}
function flip(g) {
  const i = g.index.array;
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  g.computeVertexNormals();
  return g;
}

// ===== STEERING WHEEL WITH SCREEN =====

function steeringWheel(mats) {
  const group = new THREE.Group();
  const s = new THREE.Shape();
  const edge = [[-0.06, 0.082], [0.06, 0.082], [0.105, 0.078], [0.148, 0.05], [0.158, 0], [0.146, -0.055], [0.108, -0.088], [0.07, -0.07], [0, -0.066], [-0.07, -0.07], [-0.108, -0.088], [-0.146, -0.055], [-0.158, 0], [-0.148, 0.05], [-0.105, 0.078]];
  s.setFromPoints(new THREE.SplineCurve([...edge, edge[0]].map((p) => new THREE.Vector2(...p))).getPoints(80));
  for (const side of [1, -1]) {
    const h = new THREE.Path();
    h.setFromPoints(new THREE.SplineCurve([[0.092, 0.035], [0.118, 0.026], [0.124, -0.01], [0.112, -0.048], [0.088, -0.036], [0.084, 0], [0.092, 0.035]].map(([x, y]) => new THREE.Vector2(x * side, y))).getPoints(24));
    s.holes.push(h);
  }
  const plateShape = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
  const parts = [tint(worldUv(plateShape, 0.04), '#23262c')];
  for (const side of [1, -1]) parts.push(tint(tube([[side * 0.1, 0.07, 0.007], [side * 0.142, 0.045, 0.007], [side * 0.15, 0, 0.007], [side * 0.14, -0.05, 0.007], [side * 0.11, -0.08, 0.007]], 0.014, 20), '#101114'));
  const knob = (x, y, r, color) => parts.push(tint(new THREE.CylinderGeometry(r, r, 0.012, 12).rotateX(Math.PI / 2).translate(x, y, -0.008), color));
  [['#f7b500', 0.074, 0.058], ['#2a66ff', 0.074, 0.03], ['#d8332c', -0.074, 0.058], ['#e8edf7', -0.074, 0.03], ['#2fae62', 0.045, -0.047], ['#f7b500', -0.045, -0.047]].forEach(([c, x, y]) => knob(x, y, 0.0075, c));
  knob(0.016, -0.048, 0.011, '#3c414b'); knob(-0.016, -0.048, 0.011, '#3c414b');
  const wheel = new THREE.Mesh(join(parts), mats.solid);
  group.add(wheel);

  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const screen = new THREE.CanvasTexture(c);
  screen.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.118, 0.074), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }));
  face.rotation.y = Math.PI;
  face.position.set(0, 0.018, -0.0052);
  group.add(face);

  const gloves = [1, -1].map((side) => {
    const g = new THREE.Mesh(join([
      tint(ball(side * 0.15, 0.0, -0.004, 0.034, 0.85, 1.25, 0.95), BLUE), tint(ball(side * 0.13, 0.034, -0.02, 0.013, 1.9, 0.9, 0.9), BLUE),
      tint(ball(side * 0.158, -0.02, -0.018, 0.022, 1, 1.2, 1), NAVY),
    ]), mats.cloth);
    group.add(g);
    return g;
  });
  return { group, screen, canvas: c, gloves };
}

// Gear, speed and shift lights on the screen of the steering wheel.
function drawScreen(part, gear, kmh, revs) {
  const g = part.canvas.getContext('2d'), w = 256, h = 160;
  g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i / 12 < revs ? (i < 5 ? '#2fd07a' : i < 9 ? '#f7b500' : '#4c86ff') : '#1c212b';
    g.beginPath(); g.arc(20 + i * 19.6, 15, 7.5, 0, 7); g.fill();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f7b500'; g.font = '600 122px Teko, "Arial Narrow", sans-serif'; g.fillText(gear, 128, 103);
  g.fillStyle = '#b9d2ff'; g.font = '600 48px Teko, "Arial Narrow", sans-serif'; g.fillText(kmh, 48, 88);
  g.font = '500 22px Teko, "Arial Narrow", sans-serif'; g.fillText('km/h', 48, 120);
  g.strokeStyle = '#27406f'; g.lineWidth = 2; g.strokeRect(92, 34, 72, 116);
  g.fillStyle = '#16315f'; g.fillRect(180, 60, 60, 74);
  g.fillStyle = '#4c86ff'; g.fillRect(180, 60 + 74 * (1 - revs), 60, 74 * revs);
  part.screen.needsUpdate = true;
}

// ===== THE WHOLE CAR =====

export function makeCar() {
  const rough = { envMapIntensity: 1 };
  const mats = {
    paint: new THREE.MeshStandardMaterial({ map: paintSheet(), roughness: 0.24, metalness: 0.05, side: THREE.DoubleSide, ...rough }),
    carbon: new THREE.MeshStandardMaterial({ map: weaveSheet(), vertexColors: true, roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide, ...rough }),
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1, ...rough }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, ...rough }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75, side: THREE.DoubleSide, ...rough }),
    rubber: new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.78, metalness: 0, ...rough }),
    mark: new THREE.MeshStandardMaterial({ color: '#e9b200', roughness: 0.8, metalness: 0, ...rough }),
    glass: new THREE.MeshStandardMaterial({ color: '#0a0d14', roughness: 0.06, metalness: 0.6, ...rough }),
    light: new THREE.MeshBasicMaterial({ color: '#ff2a1f', toneMapped: false }),
  };

  const group = new THREE.Group(), chassis = new THREE.Group();
  group.add(chassis);
  const add = (g, m, to = chassis) => { const mesh = new THREE.Mesh(g, m); to.add(mesh); return mesh; };

  const casts = [add(paintedParts(), mats.paint), add(carbonParts(), mats.carbon)];
  add(insideTub(), mats.cloth).material = Object.assign(mats.cloth.clone(), { side: THREE.BackSide });
  add(join([box(0, 0.36, -2.485, 0.05, 0.1, 0.012), box(0.6, 0.72, -2.612, 0.012, 0.18, 0.008), box(-0.6, 0.72, -2.612, 0.012, 0.18, 0.008)]), mats.light);
  add(join(both(new THREE.CircleGeometry(1, 20).scale(0.074, 0.036, 1).rotateY(Math.PI).translate(0.52, 0.745, 0.449))), mats.glass);

  // Driver
  const head = new THREE.Group();
  const helmet = add(join([
    tint(ball(0, 0, 0, 0.13, 0.95, 1.05, 1.12), YELLOW),
    tint(new THREE.SphereGeometry(0.1315, 18, 4, 0, Math.PI * 2, 0.0, 0.62).scale(0.95, 1.05, 1.12), BLUE),
    tint(new THREE.TorusGeometry(0.11, 0.022, 8, 24).rotateX(Math.PI / 2).scale(0.95, 1, 1.12).translate(0, -0.095, 0), NAVY),
  ]), mats.solid, head);
  add(new THREE.SphereGeometry(0.1335, 20, 6, Math.PI * 0.1, Math.PI * 0.8, 1.22, 0.6).scale(0.95, 1.05, 1.12), mats.glass, head);
  head.position.set(0, 0.855, -0.2);
  chassis.add(head);
  casts.push(helmet);

  const hands = steeringWheel(mats);
  hands.group.position.set(0, 0.675, 0.235);
  hands.group.rotation.x = 0.42;
  const turner = new THREE.Group();
  hands.group.add(turner);
  for (const child of [...hands.group.children]) if (child !== turner) turner.add(child);
  chassis.add(hands.group);
  const elbows = [1, -1].map((s) => new THREE.Vector3(s * 0.24, 0.5, -0.12));
  const arms = elbows.map(() => add(tint(new THREE.CylinderGeometry(0.036, 0.05, 1, 12), NAVY), mats.cloth));

  // Wheels
  const wheels = [];
  const frontShape = wheelShapes(0.155, 0.35), rearShape = wheelShapes(0.205, 0.36);
  for (const [x, z, front] of [[0.85, 1.82, true], [-0.85, 1.82, true], [0.8, -1.62, false], [-0.8, -1.62, false]]) {
    const shape = front ? frontShape : rearShape, radius = front ? 0.35 : 0.36;
    const hub = new THREE.Group(), spin = new THREE.Group();
    const tyre = add(shape.tyre, mats.rubber, spin);
    add(shape.rim, mats.metal, spin);
    add(shape.marks, mats.mark, spin);
    hub.add(spin);
    hub.position.set(x, radius, z);
    group.add(hub);
    casts.push(tyre);
    if (front) {                                                // small guide blade over the tyre
      const pos = [], uv = [], index = [], s = Math.sign(x);
      for (let i = 0; i <= 12; i++) {
        const a = 0.5 + (i / 12) * 1.9, r = 0.388 + 0.02 * Math.sin((i / 12) * Math.PI);
        for (const w of [-0.15, -0.05]) pos.push(s * w, Math.sin(a) * r, Math.cos(a) * r);
        uv.push(0, 0, 0, 0);
        if (i) { const p = i * 2; index.push(p - 2, p - 1, p, p - 1, p + 1, p); }
      }
      add(flat(geometry(pos, uv, index), 'solidBlue'), mats.paint, hub);
    }
    wheels.push({ hub, spin, radius, front });
  }

  // Shadow: the car pressed flat onto the ground, away from the sun. Cheap and sharp.
  const shade = shadeMaterial();
  const shadow = new THREE.Group();
  const shadowOf = casts.map((mesh) => {
    const s = new THREE.Mesh(mesh.geometry, shade);
    s.matrixAutoUpdate = false;
    s.frustumCulled = false;
    s.renderOrder = 2;
    shadow.add(s);
    return s;
  });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 6.0), new THREE.MeshBasicMaterial({ map: softPatch(), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  under.rotation.x = -Math.PI / 2;
  under.position.set(0, 0.006, 0.2);
  under.renderOrder = 1;
  group.add(under);

  let seen = '';
  const up = new THREE.Vector3(0, 1, 0), hand = new THREE.Vector3(), dir = new THREE.Vector3();
  return {
    group, chassis, wheels, shadow, head, mats,
    // steer: -1 to 1 (plus is right). rolled: metres the wheels have turned. lean and dive: small body movements.
    pose({ x, z, heading, steer = 0, rolled = 0, lean = 0, dive = 0, lift = 0 }) {
      group.position.set(x, 0, z);
      group.rotation.y = heading;
      chassis.rotation.set(dive, 0, lean);
      chassis.position.y = lift;
      for (const w of wheels) {
        w.spin.rotation.x = (rolled / w.radius) % (Math.PI * 2);
        if (w.front) w.hub.rotation.y = -steer * 0.3;
      }
      turner.rotation.z = steer * 1.35;
      hands.group.updateMatrix();
      arms.forEach((arm, i) => {
        const s = i ? -1 : 1, a = steer * 1.35;
        hand.set(Math.cos(a) * s * 0.152, Math.sin(a) * s * 0.152, -0.03).applyMatrix4(hands.group.matrix);
        dir.copy(hand).sub(elbows[i]);
        arm.position.copy(elbows[i]).addScaledVector(dir, 0.5);
        arm.scale.y = dir.length();
        arm.quaternion.setFromUnitVectors(up, dir.normalize());
      });
    },
    // sun: direction to the sun. Presses every part that throws a shadow onto the ground.
    castShadow(sun) {
      group.updateMatrixWorld(true);
      const press = pressFlat(sun);
      shadowOf.forEach((s, i) => { s.matrix.multiplyMatrices(press, casts[i].matrixWorld); s.matrixWorldNeedsUpdate = true; });
    },
    screen(gear, kmh, revs) {
      const now = `${gear}|${kmh}|${Math.round(revs * 12)}`;
      if (now !== seen) { seen = now; drawScreen(hands, gear, kmh, revs); }
    },
    // For slow phones: the same car with a simpler, cheaper way of catching light.
    simplify() {
      group.traverse((m) => {
        if (!m.material?.isMeshStandardMaterial) return;
        const { map, color, vertexColors, side } = m.material;
        m.material = new THREE.MeshLambertMaterial({ map, color, vertexColors, side });
      });
    },
  };
}

// The dark colour of a shadow. A point of the ground that is already dark doesn't get darker (stencil).
export const shadeMaterial = () => new THREE.MeshBasicMaterial({
  color: '#120c06', transparent: true, opacity: 0.52, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false, fog: false,
  stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilFuncMask: 0x7f, stencilZPass: THREE.IncrementStencilOp,
});
// Presses a shape flat onto the ground, away from the sun.
export const pressFlat = (sun) => new THREE.Matrix4().set(1, -sun.x / sun.y, 0, 0, 0, 0, 0, 0.004, 0, -sun.z / sun.y, 1, 0, 0, 0, 0, 1);

export function softPatch() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(6px)';
  g.fillStyle = 'rgba(10,7,4,.8)';
  g.fillRect(17, 14, 30, 100);
  g.fillRect(9, 20, 9, 20); g.fillRect(46, 20, 9, 20); g.fillRect(9, 88, 10, 22); g.fillRect(45, 88, 10, 22);
  return new THREE.CanvasTexture(c);
}
