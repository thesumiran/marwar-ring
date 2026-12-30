// pack.js - how the five rivals look: a lighter copy of the car, painted in the colours of each driver.
// How they drive is in rivals.js. All wheels, all shadows and all dark patches are drawn in one go each, to save the phone work.

import * as THREE from '../lib/three.module.min.js';
import { RIVALS } from './tuning.js';
import { SUN } from './tools.js';
import { join, tint, body, wing, plate, rod, tube, ball, box, both, flat, spot, geometry, paintSheet, shadeMaterial, pressFlat, softPatch } from './car.js';

const lerp = (a, b, t) => a + (b - a) * t;
const FAR = 320;                                   // further away than this, wheels and shadows are too small to see

// The same shapes as your car, with fewer points: about 3,000 triangles instead of 26,000.
function lightBody() {
  const carbon = (g) => flat(g, 'solidCarbon');
  const tub = body([
    { z: 3.0, y: 0.205, w: 0.085, h: 0.04, n: 2.2 }, { z: 2.5, y: 0.285, w: 0.145, h: 0.092, n: 2.6 }, { z: 2.0, y: 0.37, w: 0.18, h: 0.135, n: 3, top: 0.86 },
    { z: 1.0, y: 0.45, w: 0.265, h: 0.2, n: 3.3, top: 0.86 }, { z: 0.5, y: 0.455, w: 0.325, h: 0.225, n: 3.6, top: 0.92 },
    { z: -0.5, y: 0.45, w: 0.355, h: 0.25, n: 4, top: 0.93 }, { z: -0.95, y: 0.44, w: 0.33, h: 0.25, n: 3.4, top: 0.8 },
  ], { around: 16, between: 2, spot: spot('tub'), caps: [false, true] });
  const cover = body([
    { z: -0.44, y: 0.93, w: 0.125, h: 0.105, n: 2.8, top: 0.75 }, { z: -0.7, y: 0.86, w: 0.17, h: 0.185, n: 2.6, top: 0.6 },
    { z: -1.1, y: 0.7, w: 0.25, h: 0.3, n: 2.4, top: 0.45 }, { z: -1.6, y: 0.53, w: 0.2, h: 0.29, n: 2.3, top: 0.4 }, { z: -2.36, y: 0.37, w: 0.075, h: 0.1, n: 2.4, top: 0.8 },
  ], { around: 14, between: 2, spot: spot('cover'), caps: [true, false] });
  const pods = [1, -1].map((s) => body([
    { z: 0.46, x: s * 0.585, y: 0.475, w: 0.215, h: 0.125, n: 4.5, low: 0.86 }, { z: 0.2, x: s * 0.59, y: 0.455, w: 0.245, h: 0.165, n: 3.8, low: 0.8 },
    { z: -0.25, x: s * 0.565, y: 0.425, w: 0.265, h: 0.195, n: 3.3, low: 0.74 }, { z: -0.75, x: s * 0.49, y: 0.38, w: 0.245, h: 0.195, n: 3, low: 0.72 },
    { z: -1.25, x: s * 0.36, y: 0.325, w: 0.185, h: 0.16, n: 2.8, low: 0.8 }, { z: -1.8, x: s * 0.22, y: 0.285, w: 0.1, h: 0.1, n: 2.6 },
  ], { around: 14, between: 2, spot: spot('pod'), caps: [true, false] }));

  const [fa, fb, fc, fd] = spot('fin');
  const fins = [1, -1].map((s) => {
    const pos = [], uv = [], nor = [], index = [];
    [[-0.72, 0.98, 1.02], [-1.6, 0.6, 0.95], [-2.3, 0.4, 0.8]].forEach(([z, low, high], i) => {
      for (const y of [low, high]) {
        pos.push(s * 0.006, y, z); nor.push(s, 0, 0);
        const along = (z + 2.3) / 1.58, k = s < 0 ? along : 1 - along;
        uv.push(lerp(fa, fc, k), 1 - lerp(fd, fb, (y - 0.4) / 0.64));
      }
      if (i) { const p = i * 2; index.push(...(s > 0 ? [p - 2, p, p - 1, p - 1, p, p + 1] : [p - 2, p - 1, p, p - 1, p + 1, p])); }
    });
    return geometry(pos, uv, index, nor);
  });

  const front = [{ back: 0, up: 0, chord: 0.27, angle: 0.07, name: 'wing' }, { back: 0.24, up: 0.045, chord: 0.24, angle: 0.4, name: 'flap' }].map((e) => wing((t) => ({
    x: t * 0.955, y: 0.12 + e.up, z: 3.0 - 0.3 * Math.abs(t) ** 1.5 - e.back, chord: e.chord, angle: e.angle,
  }), { across: 10, steps: 3, spot: spot(e.name) }));
  const rear = [{ y: 0.86, z: -2.12, chord: 0.36, angle: 0.13, name: 'wing' }, { y: 0.965, z: -2.42, chord: 0.2, angle: 0.62, name: 'flap' }]
    .map((e) => wing((t) => ({ x: t * 0.585, y: e.y, z: e.z, chord: e.chord, angle: e.angle }), { across: 6, steps: 3, spot: spot(e.name) }));
  const ends = [
    ...both(flat(plate([[2.76, 0.07], [2.8, 0.17], [2.62, 0.3], [2.3, 0.33], [2.2, 0.24], [2.22, 0.07]], 0.965, 0.014, { round: false }), 'solidBlue')),
    ...both(flat(plate([[-2.08, 0.86], [-2.14, 0.98], [-2.32, 1.07], [-2.58, 1.1], [-2.63, 0.98], [-2.5, 0.5], [-2.3, 0.44], [-2.2, 0.56]], 0.595, 0.014, { round: false }), 'solidBlue')),
  ];

  const small = [];
  small.push(carbon(box(0, 0.1, -0.35, 1.5, 0.05, 1.5)), carbon(box(0, 0.12, -1.6, 0.94, 0.06, 1.2)), carbon(box(0, 0.1, 0.75, 0.9, 0.05, 0.9)));
  const bow = [[0.3, 0.74, -0.62], [0.36, 0.93, -0.25], [0.29, 0.965, 0.17], [0, 0.95, 0.43], [-0.29, 0.965, 0.17], [-0.36, 0.93, -0.25], [-0.3, 0.74, -0.62]];
  small.push(carbon(tube(bow, 0.03, 16, false, 5)), carbon(rod([0, 0.94, 0.43], [0, 0.63, 0.8], 0.018, 2.2, 4)));
  small.push(flat(ball(0, 0.665, -0.08, 0.3, 0.88, 0.13, 1.7), 'solidGlass'));                      // dark cockpit
  small.push(flat(new THREE.SphereGeometry(0.135, 10, 8).translate(0, 0.855, -0.2), 'solidBlue'));   // helmet
  small.push(...both(flat(new THREE.CircleGeometry(1, 10).scale(0.185, 0.095, 1).translate(0.585, 0.475, 0.468), 'solidGlass')));
  small.push(...both(flat(new THREE.SphereGeometry(0.09, 8, 5).scale(1, 0.52, 0.55).translate(0.52, 0.745, 0.5), 'solidYellow')));
  const arm = (a, b, r = 0.016) => small.push(...both(carbon(rod(a, b, r, 2, 3))));
  arm([0.17, 0.52, 2.0], [0.72, 0.47, 1.85]); arm([0.2, 0.53, 1.42], [0.72, 0.47, 1.78]); arm([0.15, 0.28, 2.05], [0.72, 0.22, 1.86]); arm([0.2, 0.3, 1.38], [0.72, 0.22, 1.78]);
  arm([0.12, 0.5, -1.2], [0.64, 0.5, -1.58]); arm([0.1, 0.24, -2.0], [0.64, 0.2, -1.68]); arm([0.1, 0.36, -1.62], [0.64, 0.36, -1.62], 0.026);
  small.push(carbon(box(0, 0.62, -2.32, 0.14, 0.42, 0.05)), carbon(box(0, 0.33, -2.42, 0.14, 0.16, 0.12)));
  return join([tub, cover, ...pods, ...fins, ...front, ...rear, ...ends, ...small]);
}

function lightWheel() {                                      // half width 0.18, radius 0.355
  const R = 0.355, h = 0.18;
  const turn = (points, sides) => new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), sides).rotateZ(-Math.PI / 2);
  const parts = [tint(turn([[R * 0.66, -h * 0.9], [R * 0.82, -h], [R * 0.97, -h * 0.88], [R, -h * 0.5], [R, h * 0.5], [R * 0.97, h * 0.88], [R * 0.82, h], [R * 0.66, h * 0.9]], 18), '#1a1b1e')];
  for (const s of [1, -1]) {
    const face = (g, color, out) => parts.push(tint(g.rotateY((s * Math.PI) / 2).translate(s * out, 0, 0), color));
    face(new THREE.CircleGeometry(R * 0.66, 14), '#30343c', h * 0.8);
    face(new THREE.RingGeometry(R * 0.58, R * 0.67, 14), '#c9a53a', h * 0.9);
    for (const a of [0.25, 0.25 + Math.PI]) face(new THREE.RingGeometry(R * 0.78, R * 0.85, 10, 1, a, 2.35), '#e8dcc0', h * 1.02);
    for (let i = 0; i < 5; i++) face(new THREE.PlaneGeometry(R * 0.09, R * 0.5).translate(0, R * 0.34, 0).rotateZ((i / 5) * Math.PI * 2), '#8b919d', h * 0.83);
  }
  return join(parts);
}

const SPOTS = [[0.85, 1.82, true], [-0.85, 1.82, true], [0.8, -1.62, false], [-0.8, -1.62, false]];

export function makePack() {
  const group = new THREE.Group(), n = RIVALS.cars.length, shape = lightBody();
  const bodies = RIVALS.cars.map((look) => {
    const map = paintSheet({ ...look, line: look.ink, words: look.name.toUpperCase(), squeeze: 1.3 }, 512);
    const m = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0.05, side: THREE.DoubleSide }));
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  });
  const many = (g, m, count, order) => { const i = new THREE.InstancedMesh(g, m, count); i.frustumCulled = false; i.renderOrder = order; group.add(i); return i; };
  const wheels = many(lightWheel(), new THREE.MeshLambertMaterial({ vertexColors: true }), n * 4, 0);
  const patches = many(new THREE.PlaneGeometry(2.5, 6).rotateX(-Math.PI / 2).translate(0, 0.006, 0.2), new THREE.MeshBasicMaterial({ map: softPatch(), transparent: true, depthWrite: false, toneMapped: false }), n, 1);
  const shade = shadeMaterial(), press = pressFlat(SUN);
  const bodyShade = many(shape, shade, n, 2), wheelShade = many(new THREE.CylinderGeometry(0.355, 0.355, 0.36, 12).rotateZ(Math.PI / 2), shade, n * 4, 2);
  for (const m of [bodyShade, wheelShade]) { m.matrixAutoUpdate = false; m.matrix.copy(press); }
  wheelShade.instanceMatrix = wheels.instanceMatrix;

  const base = new THREE.Object3D(), inner = new THREE.Object3D(), hub = new THREE.Object3D(), out = new THREE.Matrix4();
  hub.rotation.order = 'YXZ';
  return {
    group, bodies,
    // list: where each rival is now: { x, z, heading, steer, rolled, lean, dive }
    pose(list, camera) {
      let k = 0;
      list.forEach((c, i) => {
        base.position.set(c.x, 0, c.z); base.rotation.set(0, c.heading, 0); base.updateMatrix();
        inner.rotation.set(c.dive || 0, 0, c.lean || 0); inner.updateMatrix();
        bodies[i].matrix.multiplyMatrices(base.matrix, inner.matrix);
        bodies[i].matrixWorldNeedsUpdate = true;
        if (camera && (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2 > FAR * FAR) return;
        SPOTS.forEach(([x, z, front], w) => {
          hub.position.set(x, 0.355, z); hub.rotation.set((c.rolled / 0.355) % (Math.PI * 2), front ? -c.steer * 0.3 : 0, 0); hub.updateMatrix();
          wheels.setMatrixAt(k * 4 + w, out.multiplyMatrices(base.matrix, hub.matrix));
        });
        bodyShade.setMatrixAt(k, bodies[i].matrix);
        patches.setMatrixAt(k, base.matrix);
        k++;
      });
      wheels.count = wheelShade.count = k * 4;
      bodyShade.count = patches.count = k;
      for (const m of [wheels, wheelShade, bodyShade, patches]) m.visible = k > 0;
      wheels.instanceMatrix.needsUpdate = bodyShade.instanceMatrix.needsUpdate = patches.instanceMatrix.needsUpdate = true;
    },
    // For slow phones: a cheaper way of catching light.
    simplify() { for (const b of bodies) b.material = new THREE.MeshLambertMaterial({ map: b.material.map, side: THREE.DoubleSide }); },
  };
}
