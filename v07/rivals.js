// rivals.js - the five other cars: how they think, and what happens when two cars touch.
// They drive the same car as you, with the same tyres and the same road, through the same inputs a thumb gives.
// Nothing here draws. The same race always plays the same way, so a saved run can be shown again.

import { RIVALS, CAR, TRACK } from './tuning.js';
import { STEP, pilot } from './sim.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const toward = (v, aim, by) => (v < aim ? Math.min(v + by, aim) : Math.max(v - by, aim));

// Small random numbers. The seed is saved with the run.
function chance(mind) {
  mind.seed = (mind.seed * 16807) % 2147483647;
  return mind.seed / 2147483647;
}

// What a driver remembers from one moment to the next.
export function newMind(seed) {
  const mind = { seed: (seed * 7919 + 101) % 2147483646 + 1, shift: 0, passing: -1, side: 0, mood: 0, moodFor: 0, wait: 0 };
  for (let i = 0; i < 5; i++) chance(mind);
  mind.wait = RIVALS.startSlowest * chance(mind);              // nobody reacts to the lights at once
  mind.form = (chance(mind) * 2 - 1) * RIVALS.form;            // a good or a bad day
  return mind;
}

// ===== THINKING =====

// Metres from one car to the other along the road. Plus: the other car is ahead.
export function gapTo(track, car, other) {
  let gap = track.at[other.index] + other.along - track.at[car.index] - car.along;
  if (gap > track.length / 2) gap -= track.length;
  if (gap < -track.length / 2) gap += track.length;
  return gap;
}

// Where on the road should this car be, and how fast may it go, with all the others around it?
// line: the place it would like, in metres right of the middle. Gives [place, most speed].
export function lookAround(race, car, line) {
  const { track, cars } = race, mind = car.mind, edge = track.half - 1.1;
  let low = -edge, high = edge, most = Infinity, block = null, blockGap = Infinity;
  for (const other of cars) {
    if (other === car || other.ghost > 0) continue;
    const gap = gapTo(track, car, other);
    if (gap < -7.5 || gap > 110) continue;
    const beside = other.off - car.off;
    if (Math.abs(gap) < 6.4) {                                 // side by side: stay on your side
      if (beside > 0) high = Math.min(high, other.off - RIVALS.room); else low = Math.max(low, other.off + RIVALS.room);
      continue;
    }
    if (gap < 0) continue;
    const closing = car.speed - other.speed, reach = 10 + Math.max(0, closing) * 1.6 + car.speed * 0.12;
    if (gap < reach && Math.abs(other.off - line) < RIVALS.room + 0.2 && gap < blockGap) { block = other; blockGap = gap; }
    // Behind another car: never faster than you can still brake.
    if (Math.abs(beside) < 2.15) most = Math.min(most, Math.sqrt(Math.max(0, other.speed) ** 2 + 2 * CAR.brakeBase * 0.8 * Math.max(0, gap - 6.6)));
  }
  let want = line;
  if (block) {                                                 // someone is in the way: pick a side and go past
    const left = block.off - RIVALS.room - 0.3, right = block.off + RIVALS.room + 0.3;
    if (mind.passing !== block.id) {
      mind.passing = block.id;
      mind.side = left < low ? 1 : right > high ? -1 : Math.abs(left - car.off) < Math.abs(right - car.off) ? -1 : 1;
    }
    if (mind.side < 0 && left < low && right <= high) mind.side = 1;
    if (mind.side > 0 && right > high && left >= low) mind.side = -1;
    want = mind.side < 0 ? left : right;
  } else mind.passing = -1;
  if (low > high) return [(low + high) / 2, Math.min(most, Math.max(8, car.speed - 3))];   // no room on either side: back off
  return [clamp(want, low, high), most];
}

// One moment of one rival. Gives the inputs a thumb would give.
export function rivalInput(race, car) {
  const { track } = race, mind = car.mind, me = race.car;
  if (race.phase === 'countdown') return { steer: 0, go: false, brake: false };
  if (mind.wait > 0) { mind.wait -= STEP; return { steer: 0, go: false, brake: false }; }
  if (--mind.moodFor <= 0) {                                   // people are not equally fast in every corner
    mind.moodFor = 180 + Math.floor(chance(mind) * 300);
    mind.mood = (chance(mind) * 2 - 1) * RIVALS.mood;
  }
  // Keeps the race close: far ahead of you they take it a little easier, far behind you they push a little.
  const lead = car.travelled - me.travelled;
  const help = lead > RIVALS.easeFrom ? -Math.min(RIVALS.easeMost, (lead - RIVALS.easeFrom) / 2500) : lead < -RIVALS.pushFrom ? Math.min(RIVALS.pushMost, (-lead - RIVALS.pushFrom) / 2500) : 0;
  const pace = (1 + mind.form + mind.mood + help) * (car.done ? 0.7 : 1);
  car.power = car.style.power * pace;
  const ahead = Math.round((7 + Math.abs(car.speed) * 0.42) / TRACK.spacing), i = (car.index + ahead) % track.count;
  const line = car.done ? track.half - 3 : track.line[i];
  const [place, most] = lookAround(race, car, line);
  mind.shift = toward(mind.shift, place - line, RIVALS.moveAside * STEP);
  return pilot(track, car, { look: 0.42, early: 0.12, off: line + mind.shift, skill: car.style.skill, pace, most });
}

// ===== TOUCHING =====
// A car is a rounded bar on the ground: a line from front to back with one metre of room around it.

const FRONT = 2.0, BACK = -1.6, ROUND = 1.0;

function nearest(ax, az, bx, bz, px, pz) {                      // the point of line a-b that is nearest to p, 0 to 1
  const dx = bx - ax, dz = bz - az;
  return clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
}

// sines: [sine, cosine] of the heading of every car.
export function touchCars(cars, sines) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], cx = b.x - a.x, cz = b.z - a.z;
    if (cx * cx + cz * cz > 36) continue;
    const [as, ac] = sines[i], [bs, bc] = sines[j];
    const A = [a.x + as * BACK, a.z + ac * BACK, a.x + as * FRONT, a.z + ac * FRONT];
    const B = [b.x + bs * BACK, b.z + bc * BACK, b.x + bs * FRONT, b.z + bc * FRONT];
    // The nearest places of two lines are always at one of the four ends.
    let best = Infinity, px = 0, pz = 0, qx = 0, qz = 0;
    const look = (x, z, L, turned) => {
      const t = nearest(L[0], L[1], L[2], L[3], x, z), nx = L[0] + (L[2] - L[0]) * t, nz = L[1] + (L[3] - L[1]) * t, d = (nx - x) ** 2 + (nz - z) ** 2;
      if (d < best) { best = d; if (turned) { px = nx; pz = nz; qx = x; qz = z; } else { px = x; pz = z; qx = nx; qz = nz; } }
    };
    look(A[0], A[1], B, false); look(A[2], A[3], B, false); look(B[0], B[1], A, true); look(B[2], B[3], A, true);
    const far = Math.sqrt(best);
    if (far >= ROUND * 2) continue;
    if (a.ghost > 0 || b.ghost > 0) { a.ghost = Math.max(a.ghost, 6); b.ghost = Math.max(b.ghost, 6); continue; }   // just put back: no contact until they are apart
    let nx = qx - px, nz = qz - pz;                            // from a to b
    if (far < 0.05) { const l = Math.sqrt(cx * cx + cz * cz) || 1; nx = cx / l; nz = cz / l; } else { nx /= far; nz /= far; }
    const apart = Math.min(0.14, (ROUND * 2 - far) / 2);
    a.x -= nx * apart; a.z -= nz * apart; b.x += nx * apart; b.z += nz * apart;
    const hit = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;       // how fast they come together
    if (hit <= 0) continue;
    const push = (hit * (1 + RIVALS.bounce)) / 2;
    const knock = (car, s, c, x, z, way) => {
      car.vx -= nx * push * way; car.vz -= nz * push * way;
      // A hit away from the middle of the car also turns it, but only a little: thumbs can't catch a real spin.
      const rx = x - car.x, rz = z - car.z, turn = (rx * nz - rz * nx) * push * way * RIVALS.twist;
      car.yaw += clamp(turn, -0.7, 0.7);
      car.bump = Math.max(car.bump, hit);
    };
    knock(a, as, ac, px, pz, 1); knock(b, bs, bc, qx, qz, -1);
    a.touching = b.touching = 12;
  }
}
