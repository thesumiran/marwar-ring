// screen.js - everything you see and touch: 3D picture, thumbs, menus, photo mode.
// The rules of the race are in sim.js. The numbers are in tuning.js.

import * as THREE from '../lib/three.module.min.js';
import { VERSION, RACE, TRACK, TOUCH, CAMERA, PICTURE, PHOTOS } from './tuning.js';
import {
  STEP, STEER_MAX, buildTrack, newRace, newCar, stepRace, drive, runToText, runFromText, savedInput, checkRun,
} from './sim.js';

const COLOR = {
  yellow: 0xf5c518, blue: 0x1a4fd6, darkBlue: 0x0b1b4d, tyre: 0x17181b, carbon: 0x24262b,
  road: 0x4a4b50, roadLight: 0x505157, line: 0xf3efe2, sand: 0xdcb87c, sandDark: 0xc9a468,
  skyTop: 0x2f78c4, skyMid: 0x9cc6e8, skyLow: 0xf3dfb4, rim: 0xb9bec7, light: 0xe5322d,
};

// ===== SHAPES =====
// Collects simple blocks into one mesh, so the phone draws the whole car at once.

class Blocks {
  constructor() { this.pos = []; this.nor = []; this.col = []; }

  quad(a, b, c, d, color) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    const c3 = new THREE.Color(color);
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(...p);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.col.push(c3.r, c3.g, c3.b);
    }
  }

  // A block along z that can get thinner. back and front: [middle x, bottom y, width, height]
  taper(z0, back, z1, front, color, topColor = color) {
    const ring = ([x, y, w, h], z) => [
      [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z],
    ];
    const b = ring(back, z0), f = ring(front, z1);
    this.quad(b[1], b[0], b[3], b[2], color);
    this.quad(f[0], f[1], f[2], f[3], color);
    this.quad(b[0], f[0], f[3], b[3], color);
    this.quad(f[1], b[1], b[2], f[2], color);
    this.quad(b[3], f[3], f[2], b[2], topColor);
    this.quad(b[0], b[1], f[1], f[0], color);
  }

  box(x, y, z, w, h, d, color) {
    this.taper(z - d / 2, [x, y - h / 2, w, h], z + d / 2, [x, y - h / 2, w, h], color);
  }

  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return new THREE.Mesh(g, material);
  }
}

// ===== CAR MODEL =====
// The nose points along +z. About 5.4 m long and 2 m wide.

function makeCar() {
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const { yellow, blue, darkBlue, carbon, light } = COLOR;
  const b = new Blocks();
  b.taper(-2.0, [0, 0.07, 1.3, 0.07], 1.3, [0, 0.07, 1.0, 0.07], carbon);                    // floor
  b.taper(0.55, [0, 0.16, 0.74, 0.52], 2.95, [0, 0.17, 0.26, 0.16], yellow);                 // nose
  b.taper(-0.7, [0, 0.14, 0.78, 0.52], 0.55, [0, 0.16, 0.74, 0.52], yellow, carbon);         // cockpit
  for (const s of [-1, 1]) {
    b.taper(-1.75, [s * 0.4, 0.13, 0.36, 0.26], 0.35, [s * 0.62, 0.13, 0.5, 0.5], blue);     // side pods
    b.taper(0.35, [s * 0.62, 0.2, 0.44, 0.38], 0.37, [s * 0.62, 0.2, 0.44, 0.38], carbon);   // air inlets
    b.box(s * 0.31, 0.72, 0.0, 0.1, 0.1, 1.05, darkBlue);                                    // cockpit sides
    b.box(s * 0.92, 0.24, 2.85, 0.05, 0.3, 0.62, blue);                                      // front wing ends
    b.box(s * 0.68, 0.78, -2.42, 0.05, 0.62, 0.62, blue);                                    // rear wing ends
    b.box(s * 0.55, 0.34, 1.78, 0.6, 0.04, 0.07, carbon);                                    // front arms
    b.box(s * 0.52, 0.2, 1.9, 0.6, 0.04, 0.07, carbon);
    b.box(s * 0.5, 0.36, -1.6, 0.6, 0.05, 0.09, carbon);                                     // rear arms
    b.box(s * 0.36, 0.98, 0.0, 0.06, 0.06, 0.72, carbon);                                    // head guard sides
    b.box(s * 0.55, 0.74, 0.62, 0.22, 0.1, 0.05, blue);                                      // mirrors
  }
  b.box(0, 0.98, 0.38, 0.78, 0.06, 0.07, carbon);                                            // head guard front
  b.box(0, 0.83, 0.42, 0.06, 0.3, 0.06, carbon);
  b.taper(-2.15, [0, 0.3, 0.2, 0.28], -0.6, [0, 0.4, 0.62, 0.62], yellow);                   // engine cover
  b.taper(-0.75, [0, 0.86, 0.34, 0.22], -0.5, [0, 0.82, 0.3, 0.26], blue);                   // air box
  b.taper(-2.1, [0, 0.56, 0.03, 0.26], -0.7, [0, 0.9, 0.03, 0.16], blue);                    // fin
  b.box(0, 0.13, 2.78, 1.86, 0.04, 0.34, yellow);                                            // front wing
  b.box(0, 0.2, 2.58, 1.8, 0.04, 0.2, blue);
  b.box(0, 0.98, -2.4, 1.34, 0.05, 0.36, yellow);                                            // rear wing
  b.box(0, 1.07, -2.58, 1.34, 0.12, 0.05, yellow);
  b.box(0, 0.62, -2.35, 0.08, 0.7, 0.18, carbon);
  b.box(0, 0.2, -2.1, 0.9, 0.2, 0.34, carbon);                                               // diffuser
  b.box(0, 0.4, -2.22, 0.12, 0.16, 0.05, light);                                             // rear light
  const car = new THREE.Group();
  car.add(b.mesh(paint));

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshLambertMaterial({ color: COLOR.line }));
  helmet.position.set(0, 0.84, -0.12);
  car.add(helmet);

  const wheels = [];
  const wheel = (x, z, width, radius, front) => {
    const w = new Blocks();
    const n = 18;
    const at = (i, r, sx) => {
      const a = (i / n) * Math.PI * 2;
      return [sx, Math.sin(a) * r, Math.cos(a) * r];
    };
    const h = width / 2;
    for (let i = 0; i < n; i++) {
      w.quad(at(i, radius, -h), at(i, radius, h), at(i + 1, radius, h), at(i + 1, radius, -h), i % 6 === 0 ? 0x24262a : COLOR.tyre);
      for (const s of [-1, 1]) {
        const ring = (r0, r1, c) => {
          const q = [at(i, r0, s * h), at(i, r1, s * h), at(i + 1, r1, s * h), at(i + 1, r0, s * h)];
          if (s > 0) q.reverse();
          w.quad(...q, c);
        };
        ring(radius * 0.62, radius, COLOR.tyre);
        ring(radius * 0.54, radius * 0.62, COLOR.yellow);
        ring(0, radius * 0.54, i % 6 < 3 ? COLOR.rim : COLOR.carbon);
      }
    }
    const hub = new THREE.Group();
    const spin = w.mesh(paint);
    hub.add(spin);
    hub.position.set(x, radius, z);
    car.add(hub);
    wheels.push({ hub, spin, radius, front });
  };
  wheel(0.86, 1.82, 0.32, 0.35, true);
  wheel(-0.86, 1.82, 0.32, 0.35, true);
  wheel(0.82, -1.62, 0.42, 0.36, false);
  wheel(-0.82, -1.62, 0.42, 0.36, false);

  // A soft dark patch under the car. Real shadows would cost too much on a phone.
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.filter = 'blur(7px)';
  g.fillStyle = 'rgba(20,14,8,.85)';
  g.fillRect(14, 16, 36, 96);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 6.9),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.12, 0.02, 0.15);
  shadow.renderOrder = -1;
  car.add(shadow);

  return { group: car, wheels };
}

function poseCar(model, x, z, heading, steer, rolled) {
  model.group.position.set(x, 0, z);
  model.group.rotation.y = heading;
  for (const w of model.wheels) {
    w.spin.rotation.x = (rolled / w.radius) % (Math.PI * 2);
    if (w.front) w.hub.rotation.y = -steer * 0.34;
  }
}

// ===== TRACK MODEL =====
// The ground is flat in this version, so it is painted in order: sand, road, lines.

function grain(size, low, high, dots, seed) {
  let a = seed;
  const random = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = `rgb(${high},${high},${high})`;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < dots; i++) {
    const v = Math.round(low + random() * (255 - low));
    const r = 0.6 + random() ** 4 * size * 0.09;
    const x = random() * size, y = random() * size;
    g.fillStyle = `rgba(${v},${v},${v},${r > 4 ? 0.12 : 0.55})`;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx < -r || x + dx > size + r || y + dy < -r || y + dy > size + r) continue;
      g.beginPath();
      g.ellipse(x + dx, y + dy, r * 1.6, r, 0, 0, 7);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeTrack(track) {
  const group = new THREE.Group();
  const flat = (map) => new THREE.MeshBasicMaterial({ map, vertexColors: true, depthTest: false, depthWrite: false });

  // One long ribbon of road surface, from left to right of the middle line.
  const ribbon = (left, right, order, map, tile, colorOf) => {
    const pos = [], uv = [], col = [], index = [];
    const n = track.count;
    for (let i = 0; i < n; i++) {
      const c = new THREE.Color(colorOf(i));
      const base = pos.length / 3;
      for (const k of [i, (i + 1) % n]) {
        const p = (k + n - 1) % n;                       // average direction, so the ribbon has no gaps
        let dx = track.dirX[p] + track.dirX[k], dz = track.dirZ[p] + track.dirZ[k];
        const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        for (const side of [left, right]) {
          const x = track.x[k] - dz * side, z = track.z[k] + dx * side;
          pos.push(x, 0, z);
          uv.push(x / tile, z / tile);
          col.push(c.r, c.g, c.b);
        }
      }
      index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    const m = new THREE.Mesh(g, flat(map));
    m.material.side = THREE.DoubleSide;
    m.frustumCulled = false;
    m.renderOrder = order;
    group.add(m);
  };

  const half = track.half;
  const sandGrain = grain(256, 150, 236, 2600, 7);
  const roadGrain = grain(256, 120, 225, 5200, 11);
  ribbon(-half - 7, half + 7, -8, sandGrain, 21, () => COLOR.sandDark);
  ribbon(-half, half, -7, roadGrain, 9, (i) => (i % 8 < 4 ? COLOR.road : COLOR.roadLight));
  ribbon(-half + 0.15, -half + 0.6, -6, null, 1, () => COLOR.line);
  ribbon(half - 0.6, half - 0.15, -6, null, 1, () => COLOR.line);

  // Start line in black and white squares, and a box for the car.
  const paint = new Blocks();
  const spot = (metres, side) => {
    let i = 0;
    const want = ((metres % track.length) + track.length) % track.length;
    while (i < track.count - 1 && track.at[i + 1] <= want) i++;
    const a = want - track.at[i];
    return [track.x[i] + track.dirX[i] * a - track.dirZ[i] * side, 0, track.z[i] + track.dirZ[i] * a + track.dirX[i] * side];
  };
  const patch = (m0, m1, s0, s1, color) => paint.quad(spot(m0, s0), spot(m0, s1), spot(m1, s1), spot(m1, s0), color);
  const squares = 20, size = (half * 2 - 1.2) / squares;
  for (let row = 0; row < 3; row++) for (let i = 0; i < squares; i++) {
    const s = -half + 0.6 + i * size;
    patch(row * size, (row + 1) * size, s, s + size, (row + i) % 2 ? 0x15161a : COLOR.line);
  }
  const front = -RACE.gridBehindLine + 3.4;
  patch(front, front + 0.2, -1.5, 1.5, COLOR.line);
  patch(front - 1.6, front, -1.5, -1.3, COLOR.line);
  patch(front - 1.6, front, 1.3, 1.5, COLOR.line);
  const lines = paint.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  lines.renderOrder = -5;
  lines.frustumCulled = false;
  group.add(lines);

  // Start frame over the road, so the line can be seen from far away.
  const gate = new Blocks();
  gate.box(-half - 2, 3.1, 0, 0.5, 6.2, 0.5, COLOR.blue);
  gate.box(half + 2, 3.1, 0, 0.5, 6.2, 0.5, COLOR.blue);
  gate.box(0, 6.2, 0, half * 2 + 4.5, 1.1, 0.5, COLOR.yellow);
  const gateMesh = gate.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }));
  gateMesh.position.set(track.x[0], 0, track.z[0]);
  gateMesh.rotation.y = Math.atan2(track.dirX[0], track.dirZ[0]);
  group.add(gateMesh);

  // Posts beside the straights and big boards on the outside of corners.
  // On flat empty sand they are the only way to see where the road goes.
  const places = [];
  for (let i = 4; i < track.count - 2; i++) {
    let bend = 0;
    for (let k = -2; k <= 2; k++) bend += track.bend[(i + k + track.count) % track.count] / 5;
    const heading = Math.atan2(track.dirX[i], track.dirZ[i]);
    const put = (side, kind, color) => places.push({
      i, kind, color, heading, down: false,
      x: track.x[i] - track.dirZ[i] * side, z: track.z[i] + track.dirX[i] * side,
    });
    if (Math.abs(bend) > 1 / 260) {
      if (i % 3 === 0) put(bend > 0 ? -half - 4 : half + 4, 'board', (i / 3) % 2 ? COLOR.yellow : COLOR.blue);
    } else if (i % 6 === 0) {
      put(-half - 2.4, 'post', COLOR.line);
      put(half + 2.4, 'post', COLOR.line);
    }
  }
  const sizes = { board: [3.6, 2.5, 0.16], post: [0.2, 0.95, 0.2] };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const posts = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), places.length);
  posts.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const setPost = (n) => {
    const p = places[n], [w, h, d] = sizes[p.kind];
    dummy.position.set(p.x, p.down ? 0.1 : h / 2 + (p.kind === 'board' ? 0.6 : 0), p.z);
    dummy.rotation.set(p.down ? -Math.PI / 2 : 0, p.heading, 0, 'YXZ');
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    posts.setMatrixAt(n, dummy.matrix);
    posts.instanceMatrix.needsUpdate = true;
  };
  places.forEach((p, n) => { setPost(n); posts.setColorAt(n, new THREE.Color(p.color)); });
  group.add(posts);

  return {
    group, sandGrain,
    standUp() { places.forEach((p, n) => { if (p.down) { p.down = false; setPost(n); } }); },
    // The car knocks posts over. It doesn't slow down: this is only for the eyes.
    touch(x, z, index) {
      places.forEach((p, n) => {
        if (p.down || Math.abs(p.i - index) > 6) return;
        const reach = p.kind === 'board' ? 2.4 : 1.2;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < reach * reach) { p.down = true; setPost(n); }
      });
    },
  };
}

function makeWorld(scene, track) {
  scene.fog = new THREE.Fog(COLOR.skyLow, 260, 1150);
  scene.background = new THREE.Color(COLOR.skyLow);

  const sky = new THREE.SphereGeometry(1200, 16, 40);
  const top = new THREE.Color(COLOR.skyTop), mid = new THREE.Color(COLOR.skyMid);
  const low = new THREE.Color(COLOR.skyLow), mix = new THREE.Color();
  const cols = [];
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const h = Math.max(0, sky.attributes.position.getY(i) / 1200);
    if (h < 0.22) mix.copy(low).lerp(mid, h / 0.22); else mix.copy(mid).lerp(top, Math.min(1, (h - 0.22) / 0.5));
    cols.push(mix.r, mix.g, mix.b);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const road = makeTrack(track);
  const tile = 21, wide = tile * 120;
  const floor = new THREE.PlaneGeometry(wide, wide);
  const map = road.sandGrain.clone();
  map.repeat.set(wide / tile, wide / tile);
  const sand = new THREE.Mesh(floor, new THREE.MeshBasicMaterial({ map, color: COLOR.sand, depthWrite: false, depthTest: false }));
  sand.rotation.x = -Math.PI / 2;
  sand.renderOrder = -9;
  sand.frustumCulled = false;
  scene.add(sand, road.group);

  scene.add(new THREE.HemisphereLight(0xdcecff, 0xd9b27a, 2.3));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.1);
  sun.position.set(-0.5, 1, -0.35);
  scene.add(sun);

  return {
    road,
    follow(camera) {
      dome.position.set(camera.position.x, 0, camera.position.z);
      sand.position.set(Math.round(camera.position.x / tile) * tile, 0, Math.round(camera.position.z / tile) * tile);
    },
  };
}

// ===== PAGE =====

const PAGE = `
  <canvas id="view"></canvas>
  <div id="hud" hidden>
    <div id="lap">Lap <b id="lapNow">1</b>/<span id="lapAll">3</span></div>
    <div id="speed"><b id="speedNow">0</b> km/h</div>
    <button id="pause" aria-label="Pause"><i></i><i></i></button>
    <div id="big"></div>
    <div id="note"></div>
  </div>
  <div id="controls" hidden>
    <div id="wheel"><i></i><b></b></div>
    <div id="brake" class="pedal">Brake</div>
    <div id="go" class="pedal">Go</div>
  </div>
  <div id="menu" hidden></div>
  <div id="tag">${VERSION}</div>
  <pre id="broken" hidden></pre>`;

const RUN_KEY = 'marwar-ring-last-run';
const keep = {                                 // saved data can be missing here, so never trust it
  read() { try { return localStorage.getItem(RUN_KEY); } catch { return null; } },
  write(text) { try { localStorage.setItem(RUN_KEY, text); } catch { /* fine without it */ } },
};

export async function start(root, { mode = 'play', photo = 1, runText = '' } = {}) {
  root.innerHTML = PAGE;
  const $ = (id) => root.querySelector('#' + id);
  const errors = [];
  const fail = (text) => {
    errors.push(String(text).slice(0, 300));
    $('broken').hidden = false;
    $('broken').textContent = `${VERSION} problem: ${errors[0]}`;
  };
  addEventListener('error', (e) => fail(e.message));
  addEventListener('unhandledrejection', (e) => fail(e.reason?.message || e.reason));

  // ----- 3D setup -----
  const track = buildTrack();
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.viewSlow, 2, 0.4, 1400);
  const world = makeWorld(scene, track);
  const model = makeCar();
  scene.add(model.group);

  // ----- screen size -----
  // If the phone does not turn the page, the game turns the picture itself.
  const stage = { w: 0, h: 0, turned: false };
  let sharp = Math.min(devicePixelRatio || 1, PICTURE.sharpest);
  function resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;
    stage.turned = h > w && matchMedia('(pointer: coarse)').matches;
    stage.w = stage.turned ? h : w;
    stage.h = stage.turned ? w : h;
    root.style.width = stage.w + 'px';
    root.style.height = stage.h + 'px';
    root.style.transform = stage.turned ? 'rotate(90deg) translateY(-100%)' : '';
    root.style.setProperty('--u', Math.min(stage.h, stage.w * 0.54) / 100 + 'px');
    root.classList.toggle('narrow', stage.w < stage.h * 1.6);
    renderer.setPixelRatio(sharp);
    renderer.setSize(stage.w, stage.h, false);
    camera.aspect = stage.w / stage.h;
    camera.updateProjectionMatrix();
    restWheel();
  }
  const toStage = (e) => (stage.turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);

  // ===== THUMBS =====
  const thumbs = new Map();                    // pointer id -> what this thumb does
  const input = { steer: 0, go: false, brake: false };
  const keys = {};

  function restWheel() {
    $('wheel').style.transform = `translate(${stage.w * 0.2}px, ${stage.h * 0.7}px)`;
    $('wheel').style.setProperty('--reach', TOUCH.steerReach + 'px');
  }
  function readThumbs() {
    let steer = 0, go = false, brake = false;
    for (const t of thumbs.values()) {
      if (t.steers) {
        const d = t.x - t.fromX;
        const past = Math.max(0, Math.abs(d) - TOUCH.steerDead);
        steer = Math.sign(d) * Math.min(1, past / (TOUCH.steerReach - TOUCH.steerDead));
      } else if (t.x > stage.w * (TOUCH.steerSide + (1 - TOUCH.steerSide) * TOUCH.brakePart)) go = true;
      else brake = true;
    }
    if (keys.ArrowLeft || keys.a) steer = -1;
    if (keys.ArrowRight || keys.d) steer = 1;
    if (keys.ArrowUp || keys.w) go = true;
    if (keys.ArrowDown || keys.s) brake = true;
    if (brake) go = false;
    input.steer = Math.round(steer * STEER_MAX);
    input.go = go;
    input.brake = brake;
    $('go').classList.toggle('on', go);
    $('brake').classList.toggle('on', brake);
    $('wheel').lastElementChild.style.transform = `translateX(${steer * TOUCH.steerReach}px)`;
  }
  const down = (e) => {
    if (!game.racing || game.paused || e.target.closest('button')) return;
    e.preventDefault();
    const [x, y] = toStage(e);
    const t = { x, y, fromX: x, steers: x < stage.w * TOUCH.steerSide };
    if (t.steers) for (const [id, o] of thumbs) if (o.steers) thumbs.delete(id);   // the newest thumb steers
    thumbs.set(e.pointerId, t);
    if (t.steers) {
      $('wheel').style.transform = `translate(${x}px, ${y}px)`;
      $('wheel').classList.add('on');
    }
    readThumbs();
  };
  const move = (e) => {
    const t = thumbs.get(e.pointerId);
    if (!t) return;
    [t.x, t.y] = toStage(e);
    if (t.steers) {                            // thumb went too far: the centre follows it
      const d = t.x - t.fromX, reach = TOUCH.steerReach * 1.15;
      if (Math.abs(d) > reach) {
        t.fromX = t.x - Math.sign(d) * reach;
        $('wheel').style.transform = `translate(${t.fromX}px, ${t.y}px)`;
      }
    }
    readThumbs();
  };
  const up = (e) => {
    const t = thumbs.get(e.pointerId);
    if (!t) return;
    thumbs.delete(e.pointerId);
    if (t.steers) { $('wheel').classList.remove('on'); restWheel(); }
    readThumbs();
  };
  const letGo = () => { thumbs.clear(); for (const k in keys) keys[k] = false; $('wheel').classList.remove('on'); restWheel(); readThumbs(); };
  root.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('textarea')) e.preventDefault(); });
  const key = (e, on) => {
    if (e.target.closest?.('textarea')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!/^(Arrow(Left|Right|Up|Down)|[wasd])$/.test(k)) return;
    if (game.racing) e.preventDefault();
    keys[k] = on;
    readThumbs();
  };
  addEventListener('keydown', (e) => key(e, true));
  addEventListener('keyup', (e) => key(e, false));

  // ===== GAME STATE =====
  const game = {
    mode, race: null, run: null, racing: false, paused: false, endWait: 0,
    was: null,                                 // the car one step earlier, for smooth pictures
    rolled: 0, frames: [], loadedIn: 0,
  };
  const remember = () => { const c = game.race.car; game.was = { x: c.x, z: c.z, heading: c.heading, steer: c.steer, rolled: game.rolled }; };

  function begin(kind, run = null) {
    game.mode = kind;
    game.run = run;
    game.race = newRace(track, kind === 'test' ? 1 : run ? run.laps : RACE.laps);
    game.rolled = 0;
    game.endWait = 0;
    game.frames = [];
    game.racing = true;
    game.paused = false;
    bank = 0;
    world.road.standUp();
    remember();
    chase.ready = false;
    letGo();
    $('menu').hidden = true;
    $('hud').hidden = false;
    $('controls').hidden = kind !== 'play';
    $('lapAll').textContent = game.race.laps;
  }

  function stepOnce() {
    const race = game.race;
    remember();
    let now = input;
    if (game.mode === 'test') now = drive(race);
    else if (game.mode === 'replay') now = savedInput(race, game.run);
    stepRace(race, now);
    game.rolled += race.car.speed * STEP;
    if (race.car.jumped) { remember(); chase.ready = false; say('Back on the road'); }
    if (Math.abs(race.car.off) > track.half) world.road.touch(race.car.x, race.car.z, race.car.index);
    if (race.phase === 'finished' && ++game.endWait === 150) finish();
  }

  function finish() {
    game.racing = false;
    $('controls').hidden = true;
    letGo();
    if (game.mode === 'play') {
      const text = runToText(game.race, phoneInfo());
      keep.write(text);
      showEnd(text);
    } else if (game.mode === 'test') {
      showMenu('Test lap done', [`Errors: ${errors.length}`, frameLine()], []);
    } else {
      const r = checkRun(track, game.run);
      showMenu('Replay done', [r.same ? 'Same race as the saved run.' : `Not the same race. It changed at step ${r.wrongAt}.`], []);
    }
  }

  // ----- frames per second -----
  function frameStats() {
    const f = game.frames.slice(5).sort((a, b) => a - b);
    if (!f.length) return { fps: 0, low: 0, slow: 0 };
    const mean = f.reduce((a, b) => a + b, 0) / f.length;
    return {
      fps: Math.round(1000 / mean), low: Math.round(1000 / f[Math.floor(f.length * 0.99)]), slow: f.filter((v) => v > 50).length,
    };
  }
  const frameLine = () => { const s = frameStats(); return `Frames per second: ${s.fps} (lowest ${s.low})`; };
  function phoneInfo() {
    const s = frameStats();
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      date: new Date().toISOString().slice(0, 16),
      fps: `${s.fps} low ${s.low} slowframes ${s.slow}`,
      screen: `${stage.w}x${stage.h} sharp ${sharp.toFixed(2)}${stage.turned ? ' turned' : ''}`,
      load: `${game.loadedIn.toFixed(1)}`,
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
      errors: errors.length ? errors.join(' | ').replace(/\s+/g, ' ') : 'none',
    };
  }

  // ===== MENUS =====
  const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
  function showMenu(title, lines, buttons, extra) {
    const box = el('div', '', { className: 'card' });
    box.append(el('h1', title), ...lines.map((t) => el('p', t)));
    const row = el('div', '', { className: 'row' });
    buttons.forEach(([text, act, id], i) => row.append(el('button', text, { onclick: (e) => act(e.target), id: id || '', className: i ? '' : 'main' })));
    box.append(row);
    if (extra) box.append(extra);
    $('menu').className = '';
    $('menu').replaceChildren(box);
    $('menu').hidden = false;
  }

  async function fullScreen() {
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* play in the page */ }
    try { await screen.orientation.lock('landscape'); } catch { /* the game turns the picture itself */ }
  }

  function showStart() {
    game.racing = false;
    game.race = newRace(track);
    game.rolled = 0;
    remember();
    $('hud').hidden = true;
    $('controls').hidden = true;
    const how = el('ul', '');
    how.append(el('li', 'Left thumb: slide left or right to steer'), el('li', 'Right thumb: hold Go, move to Brake'));
    const buttons = [['Start race', () => { fullScreen(); begin('play'); }, 'startRace']];
    const last = keep.read();
    if (last) buttons.push(['Copy my last run', (b) => copy(last, b), 'copyLast']);
    showMenu('Marwar Ring', [`${RACE.laps} laps in the Rajasthan desert`], buttons, how);
    $('menu').className = 'start';
    $('menu').firstChild.append(el('small', 'Unofficial game. Not connected with Formula 1.'));
    $('menu').append(document.createElement('claude-share'));
  }

  function showEnd(text) {
    showMenu('Race finished', [`${game.race.lap} laps done. ${frameLine()}`], [
      ['Copy my run', (b) => copy(text, b), 'copyRun'],
      ['Race again', () => { fullScreen(); begin('play'); }, 'again'],
    ]);
  }

  function showPause() {
    if (!game.racing || game.paused || game.mode !== 'play' || game.race.phase === 'finished') return;
    game.paused = true;
    letGo();
    $('controls').hidden = true;
    showMenu('Paused', [], [
      ['Continue', () => { fullScreen(); game.paused = false; $('menu').hidden = true; $('controls').hidden = false; }, 'continue'],
      ['Start again', () => { fullScreen(); begin('play'); }, 'restart'],
      ['Copy my run so far', (b) => copy(runToText(game.race, phoneInfo()), b), 'copyPart'],
    ]);
  }
  $('pause').onclick = showPause;
  document.addEventListener('visibilitychange', () => { if (document.hidden) showPause(); });

  async function copy(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied. Paste it in the chat';
    } catch {                                  // copying refused: show the text so it can be copied by hand
      const menu = $('menu'), before = [...menu.childNodes], look = menu.className;
      const area = el('textarea', '', { id: 'byHand', readOnly: true, value: text });
      showMenu('Copy by hand', ['Hold the text, choose Select all, then Copy.'], [
        ['Back', () => { menu.className = look; menu.replaceChildren(...before); }, 'back'],
      ], area);
      area.focus();
      area.select();
    }
  }

  // ===== HUD =====
  let noteUntil = 0;
  const say = (text) => { $('note').textContent = text; noteUntil = performance.now() + 1500; };
  const set = (id, text) => { const n = $(id); if (n.textContent !== text) n.textContent = text; };
  function drawHud() {
    const race = game.race, wait = race.startStep - race.step;
    set('lapNow', String(Math.min(race.lap + 1, race.laps)));
    set('speedNow', String(Math.round(Math.abs(race.car.speed) * 3.6)));
    set('big', race.phase === 'finished' ? 'Finish' : wait > 0 ? String(Math.ceil(wait * STEP)) : wait > -50 ? 'Go' : '');
    if (race.car.wrongWay && race.phase === 'racing') { noteUntil = performance.now() + 200; set('note', 'Wrong way'); }
    if (performance.now() > noteUntil) set('note', '');
  }

  // ===== CAMERA =====
  const chase = { ready: false, yaw: 0, view: CAMERA.viewSlow };
  const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  function drawCar(t, dt) {
    const c = game.race.car, w = game.was;
    const x = w.x + (c.x - w.x) * t, z = w.z + (c.z - w.z) * t;
    const heading = w.heading + turnTo(w.heading, c.heading) * t;
    poseCar(model, x, z, heading, w.steer + (c.steer - w.steer) * t, w.rolled + (game.rolled - w.rolled) * t);
    if (!chase.ready) { chase.yaw = heading; chase.ready = true; }
    chase.yaw += turnTo(chase.yaw, heading) * (1 - Math.exp(-CAMERA.follow * dt));
    const fast = Math.min(1, Math.abs(c.speed) / 86);
    chase.view += (CAMERA.viewSlow + (CAMERA.viewFast - CAMERA.viewSlow) * fast - chase.view) * (1 - Math.exp(-3 * dt));
    const fx = Math.sin(chase.yaw), fz = Math.cos(chase.yaw);
    camera.position.set(x - fx * CAMERA.back, CAMERA.up, z - fz * CAMERA.back);
    camera.lookAt(x + fx * CAMERA.lookAhead, CAMERA.lookUp, z + fz * CAMERA.lookAhead);
    if (Math.abs(camera.fov - chase.view) > 0.01) { camera.fov = chase.view; camera.updateProjectionMatrix(); }
  }
  function drawStart(now) {
    const c = game.race.car;
    poseCar(model, c.x, c.z, c.heading, 0.35, 0);
    const a = c.heading + 2.62 + Math.sin(now / 5200) * 0.22;
    camera.position.set(c.x - Math.sin(a) * 6.6, 1.75, c.z - Math.cos(a) * 6.6);
    const rx = Math.cos(a), rz = -Math.sin(a);          // look a little to one side, so the car sits right of the menu
    const push = Math.min(1.9, camera.aspect * 0.95);
    camera.lookAt(c.x + rx * push, 0.75, c.z + rz * push);
    if (camera.fov !== 46) { camera.fov = 46; camera.updateProjectionMatrix(); }
  }
  function drawPhoto(n) {
    const p = PHOTOS[n - 1];
    const at = (metres, side) => {
      const c = newCar(track, metres);
      return [c.x - Math.cos(c.heading) * side, c.z + Math.sin(c.heading) * side, c.heading];
    };
    const m = p.at * track.length;
    const [cx, cz] = at(m, p.side), [lx, lz] = at(m + p.look, 0), [x, z, heading] = at(m + p.car, 0);
    poseCar(model, x, z, heading, 0, 0);
    camera.position.set(cx, p.up, cz);
    camera.lookAt(lx, 0.6, lz);
    camera.fov = 40;
    camera.updateProjectionMatrix();
    draw();
  }
  function draw() {
    world.follow(camera);
    renderer.render(scene, camera);
  }

  // ===== LOOP =====
  let last = 0, bank = 0, slowness = 0, film = false;
  function frame(now) {
    if (film) return;
    requestAnimationFrame(frame);
    const gap = now - last;
    last = now;
    if (gap <= 0 || gap > 1000) return;
    const dt = Math.min(gap / 1000, 0.1);
    if (game.racing && !game.paused) {
      bank += dt;
      while (bank >= STEP && game.racing) { bank -= STEP; stepOnce(); }
      drawCar(Math.min(1, bank / STEP), dt);
      drawHud();
      if (game.race.phase === 'racing') game.frames.push(gap);
      // Phone too slow? Draw fewer pixels. It never goes back up during a race.
      slowness += (gap - slowness) * 0.03;
      if (slowness > PICTURE.slowFrame && sharp > PICTURE.softest && game.race.step > 120) {
        sharp = Math.max(PICTURE.softest, sharp * 0.85);
        slowness = 0;
        resize();
      }
    } else if (game.mode === 'photo') {
      drawPhoto(photo);
      return;
    } else if (!game.race || $('menu').className === 'start') {
      drawStart(now);
    }
    draw();
    if (!game.loadedIn) { game.loadedIn = performance.now() / 1000; root.dataset.ready = '1'; }
  }

  // ===== START =====
  addEventListener('resize', resize);
  resize();
  showStart();
  if (mode === 'photo') {
    $('menu').hidden = true;
    root.addEventListener('click', () => { photo = (photo % PHOTOS.length) + 1; });
  } else if (mode === 'test') begin('test');
  else if (mode === 'replay') begin('replay', runFromText(runText));
  requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });
  try { await document.fonts.ready; } catch { /* the page still works */ }

  // For tests and for filming a saved run frame by frame.
  window.marwar = {
    version: VERSION, game, track, errors, thumbs, input, begin, checkRun, runFromText, runToText, renderer,
    photo(n) { $('menu').hidden = true; $('hud').hidden = true; $('controls').hidden = true; film = true; drawPhoto(n); },
    filmStart(text, sharpness = 1) { film = true; sharp = sharpness; resize(); begin('replay', runFromText(text)); bank = 0; },
    filmFrame(fps = 60) {                      // moves the race by one film frame and draws it
      bank += 1 / fps;
      while (bank >= STEP - 1e-9 && game.racing) { bank -= STEP; stepOnce(); }
      drawCar(Math.max(0, bank / STEP), 1 / fps);
      drawHud();
      draw();
      return game.racing;
    },
  };
}
