// sim.js - the rules of the game: track, car, race, saved runs and the test driver.
// Nothing here draws. The same inputs always give exactly the same race, on every phone.
// That is why it uses its own sine: browsers may differ in the last digits of Math.sin.

import { VERSION, RACE, CAR, TRACK, RIVALS } from './tuning.js';
import { newMind, rivalInput, lookAround, touchCars } from './rivals.js';

export const STEP = 1 / 60;          // the race moves in fixed steps of 1/60 second
export const STEER_MAX = 32;         // steering is stored as a whole number, -32 to 32
const CHECK_EVERY = 30;              // a position check every half second (every quarter second until v05)

// ===== SMALL MATHS =====

const PI = 3.141592653589793;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const toward = (v, aim, by) => (v < aim ? Math.min(v + by, aim) : Math.max(v - by, aim));

function wrap(angle) {
  while (angle > PI) angle -= 2 * PI;
  while (angle < -PI) angle += 2 * PI;
  return angle;
}

export function sin(angle) {
  let a = wrap(angle);
  if (a > PI / 2) a = PI - a;
  if (a < -PI / 2) a = -PI - a;
  const q = a * a;
  return a * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800))))));
}
export const cos = (angle) => sin(angle + PI / 2);

// ===== TRACK =====

// Turns the corner list into evenly spaced points along the middle of the road.
export function buildTrack(def = TRACK) {
  const list = def.corners;
  const n = list.length;
  const fine = [];
  for (let i = 0; i < n; i++) {
    const [px, pz] = list[(i + n - 1) % n];
    const [cx, cz, radius] = list[i];
    const [qx, qz] = list[(i + 1) % n];
    const inLen = Math.sqrt((cx - px) ** 2 + (cz - pz) ** 2);
    const outLen = Math.sqrt((qx - cx) ** 2 + (qz - cz) ** 2);
    const ax = (cx - px) / inLen, az = (cz - pz) / inLen;
    const bx = (qx - cx) / outLen, bz = (qz - cz) / outLen;
    const turn = Math.acos(clamp(ax * bx + az * bz, -1, 1));
    const cut = radius * Math.tan(turn / 2);          // where the arc leaves the straight
    const side = ax * bz - az * bx > 0 ? 1 : -1;
    const sx = cx - ax * cut, sz = cz - az * cut;     // arc start
    const ox = sx - az * side * radius, oz = sz + ax * side * radius; // arc centre
    const steps = Math.max(2, Math.ceil((turn * radius) / 1));
    for (let k = 0; k <= steps; k++) {
      const t = (turn * k) / steps * side;
      const rx = sx - ox, rz = sz - oz;
      fine.push([ox + rx * Math.cos(t) - rz * Math.sin(t), oz + rx * Math.sin(t) + rz * Math.cos(t)]);
    }
  }

  let points = evenly(fine, 1);
  points = soften(points, def.smooth);
  points = soften(points, def.smooth);
  points = evenly(points, def.spacing);

  // Start the list at the start line.
  let first = 0, best = Infinity;
  points.forEach(([x, z], i) => {
    const d = (x - def.startAt[0]) ** 2 + (z - def.startAt[1]) ** 2;
    if (d < best) { best = d; first = i; }
  });
  points = points.slice(first).concat(points.slice(0, first));

  // Rounded to 1/1024 metre, so every phone gets the very same road.
  const count = points.length;
  const x = points.map((p) => Math.round(p[0] * 1024) / 1024);
  const z = points.map((p) => Math.round(p[1] * 1024) / 1024);
  const dirX = [], dirZ = [], len = [], at = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const dx = x[j] - x[i], dz = z[j] - z[i];
    const l = Math.sqrt(dx * dx + dz * dz);
    at.push(total);
    len.push(l);
    dirX.push(dx / l);
    dirZ.push(dz / l);
    total += l;
  }
  // bend: how sharp the road turns at each point. Plus is right, minus is left.
  const bend = [];
  for (let i = 0; i < count; i++) {
    const p = (i + count - 1) % count;
    const cross = dirX[p] * dirZ[i] - dirZ[p] * dirX[i];
    bend.push(cross / ((len[p] + len[i]) / 2));
  }
  // Kerbs: on the inside of every corner, and on the outside just before and after it.
  const kerbL = new Array(count).fill(false), kerbR = new Array(count).fill(false);
  const turning = bend.map((_, i) => {                          // smooth, so one odd point doesn't break a kerb
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += bend[(i + k + count) % count] / 5;
    return Math.abs(sum) > 1 / 230 ? Math.sign(sum) : 0;
  });
  for (let i = 0; i < count; i++) {
    if (!turning[i]) continue;
    (turning[i] > 0 ? kerbR : kerbL)[i] = true;
    const outer = turning[i] > 0 ? kerbL : kerbR;
    if (!turning[(i + 1) % count]) for (let k = -3; k < 9; k++) outer[(i + k + count) % count] = true;
    if (!turning[(i + count - 1) % count]) for (let k = -6; k < 2; k++) outer[(i + k + count) % count] = true;
  }
  const track = { count, x, z, dirX, dirZ, len, at, bend, kerbL, kerbR, length: total, half: def.width / 2 };
  track.line = racingLine(track);
  return track;
}

// The way most cars drive: wide before a corner, close to the inside, wide again. In metres right of the middle.
// It is found by pulling a string tight between the two edges of the road.
function racingLine(track) {
  const n = track.count, room = track.half - 1.7, off = new Array(n).fill(0);
  for (let round = 0; round < 500; round++) for (let i = round % 2; i < n; i += 2) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const mx = (track.x[a] - track.dirZ[a] * off[a] + track.x[b] - track.dirZ[b] * off[b]) / 2 - track.x[i];
    const mz = (track.z[a] + track.dirX[a] * off[a] + track.z[b] + track.dirX[b] * off[b]) / 2 - track.z[i];
    off[i] = clamp(off[i] + (mx * -track.dirZ[i] + mz * track.dirX[i] - off[i]) * 0.9, -room, room);
  }
  return off.map((v) => Math.round(v * 256) / 256);
}

function evenly(points, gap) {
  const n = points.length;
  let total = 0;
  const lens = points.map((p, i) => {
    const q = points[(i + 1) % n];
    const l = Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2);
    total += l;
    return l;
  });
  const count = Math.round(total / gap);
  const real = total / count;
  const out = [];
  let i = 0, walked = 0;
  for (let k = 0; k < count; k++) {
    const want = k * real;
    while (walked + lens[i] < want) { walked += lens[i]; i++; }
    const t = lens[i] ? (want - walked) / lens[i] : 0;
    const p = points[i], q = points[(i + 1) % n];
    out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  return out;
}

function soften(points, reach) {
  const n = points.length;
  return points.map((_, i) => {
    let sx = 0, sz = 0, weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = reach + 1 - Math.abs(k);
      const p = points[(i + k + n) % n];
      sx += p[0] * w; sz += p[1] * w; weight += w;
    }
    return [sx / weight, sz / weight];
  });
}

// Finds where a car is on the road. It only searches near the last place,
// so you can't skip a part of the lap by driving across the sand.
function locate(track, car) {
  const n = track.count;
  let best = Infinity, bestI = car.index, bestT = 0, bestSide = 0;
  for (let k = -8; k <= 8; k++) {
    const i = (car.index + k + n) % n;
    const dx = car.x - track.x[i], dz = car.z - track.z[i];
    const along = clamp(dx * track.dirX[i] + dz * track.dirZ[i], 0, track.len[i]);
    const ex = dx - track.dirX[i] * along, ez = dz - track.dirZ[i] * along;
    const d = ex * ex + ez * ez;
    if (d < best) {
      best = d; bestI = i; bestT = along;
      bestSide = dx * -track.dirZ[i] + dz * track.dirX[i];
    }
  }
  const before = track.at[car.index] + car.along;
  const now = track.at[bestI] + bestT;
  let moved = now - before;
  if (moved > track.length / 2) moved -= track.length;
  if (moved < -track.length / 2) moved += track.length;
  car.index = bestI;
  car.along = bestT;
  car.travelled += moved;
  car.off = (bestSide < 0 ? -1 : 1) * Math.sqrt(best);   // metres from the middle, plus is right
}

// The heading (0 = +z) of the road at a point, without using Math.atan2 in the race.
function headingOf(dx, dz) {
  let angle = 0;                      // three rounds of halving the error are exact enough
  if (dz < 0) angle = dx < 0 ? -2.4 : 2.4; else angle = dx < 0 ? -0.8 : 0.8;
  for (let i = 0; i < 6; i++) angle += dx * cos(angle) - dz * sin(angle);
  return wrap(angle);
}

// ===== CAR =====

function placeCar(track, car, metres, speed, right = 0) {
  const want = ((metres % track.length) + track.length) % track.length;
  let i = 0;
  while (i < track.count - 1 && track.at[i + 1] <= want) i++;
  car.index = i;
  car.along = want - track.at[i];
  car.x = track.x[i] + track.dirX[i] * car.along - track.dirZ[i] * right;
  car.z = track.z[i] + track.dirZ[i] * car.along + track.dirX[i] * right;
  car.heading = headingOf(track.dirX[i], track.dirZ[i]);
  car.vx = track.dirX[i] * speed;
  car.vz = track.dirZ[i] * speed;
  car.speed = speed;
  car.yaw = 0;
  car.steer = 0;
  car.off = right;
  car.sand = false;
  car.kerb = false;
  car.lost = 0;
  car.stuck = 0;
  car.squeal = 0;
  car.mayReverse = false;
  car.jumped = true;                  // tells the camera not to slide across the map
}

export function newCar(track, metres = 0, right = 0) {
  const car = { id: 0, throttle: 0, brake: 0, travelled: metres, power: 1, ghost: 0, bump: 0, touching: 0, rolled: 0, done: false, time: 0, mind: newMind(1) };
  placeCar(track, car, metres, 0, right);
  return car;
}

export function gripAt(speed) {
  return CAR.gripBase + CAR.gripAir * speed * speed;
}

// How hard a tyre pushes sideways. slip: how far it is turned away from where it rolls, 1 = the best angle.
// Up to 1 it pushes more and more. After 1 it slides and pushes a little less.
function tyre(slip, fall) {
  const s = Math.abs(slip);
  const force = s < 1 ? s * (1.5 - 0.5 * s * s) : 1 - (fall * (s - 1)) / s;
  return slip < 0 ? -force : force;
}

// The most the front wheels can turn at this speed: the corner the grip allows, plus the slip the tyres need for it.
function steerLimit(pace, grip) {
  return Math.min(CAR.steerMost, (CAR.wheelbase * grip) / Math.max(pace * pace, 1) + CAR.slipFront * CAR.steerBeyond);
}
const middle = (pace) => CAR.steerSoft + (CAR.steerSoftFast - CAR.steerSoft) * Math.min(1, pace / CAR.topSpeed);

// Help for your thumb: when you let the wheel go back to the middle and the car still slides towards the sand,
// it straightens itself along the road. It never turns into a corner for you, and a turned wheel switches it off.
function straighten(track, car, raw) {
  const free = 1 - Math.abs(raw) / CAR.helpThumb;                  // 1 = thumb in the middle, 0 = you steer
  if (!(free > 0) || car.speed < 12 || car.sand) return 0;
  const i = car.index, across = car.vz * track.dirX[i] - car.vx * track.dirZ[i];      // metres per second to the right of the road
  const soon = car.off + across * CAR.helpAhead, danger = clamp((Math.abs(soon) - track.half * CAR.helpFrom) / 3, 0, 1);
  if (danger <= 0 || soon * across <= 0) return 0;
  let bend = 0;
  for (let k = 0; k <= 5; k++) bend += track.bend[(i + k) % track.count] / 6;
  const wide = bend * across < 0 ? clamp(1 - Math.abs(bend) / 0.004, 0, 1) : 1;       // running wide in a corner: that is yours to fix
  return clamp((-across / car.speed) * CAR.helpPush, -CAR.helpMost, CAR.helpMost) * Math.min(1, free * 1.5) * danger * wide;
}

function stepCar(track, car, input) {
  // Pedals and steering move quickly, but not at once.
  car.throttle = toward(car.throttle, input.go ? 1 : 0, (input.go ? CAR.pedalOn : CAR.pedalOff) * STEP);
  car.brake = toward(car.brake, input.brake ? 1 : 0, (input.brake ? CAR.brakeOn : CAR.brakeOff) * STEP);
  const raw = input.steer / STEER_MAX, soft = middle(Math.abs(car.speed));
  const aim = clamp(raw * (soft + (1 - soft) * raw * raw) + (car.id === 0 ? straighten(track, car, raw) : 0), -1, 1);
  const back = aim * car.steer <= 0 || Math.abs(aim) < Math.abs(car.steer);
  car.steer = toward(car.steer, aim, (back ? CAR.steerBack : CAR.steerSpeed) * STEP);

  // Reverse only after the brake was let go and pressed again, so braking never rolls the car backwards.
  if (Math.abs(car.speed) < 0.6) { if (!input.brake) car.mayReverse = true; } else if (car.speed > 0.6) car.mayReverse = false;

  const PARTS = 2, H = STEP / PARTS;                       // two half steps keep the tyres calm
  const rearArm = CAR.wheelbase * CAR.frontWeight, frontArm = CAR.wheelbase - rearArm;
  let slipF = 0, slipR = 0;
  for (let part = 0; part < PARTS; part++) {
    const fx = sin(car.heading), fz = cos(car.heading), rx = -fz, rz = fx;
    let u = car.vx * fx + car.vz * fz;                     // speed forward
    let v = car.vx * rx + car.vz * rz;                     // speed to the right
    const pace = Math.abs(u), grip = gripAt(u) * (car.sand ? CAR.sandGrip : car.kerb ? CAR.kerbGrip : 1);

    const push = car.throttle * car.power * CAR.enginePush * (1 - (u * u) / (CAR.topSpeed * CAR.topSpeed)) * (car.sand ? CAR.sandPush : 1);
    const braking = car.brake * (CAR.brakeBase + CAR.brakeAir * u * u) * (car.sand ? CAR.sandGrip : 1);

    // Weight moves forward under braking and back under power. The end with more weight grips better.
    const share = CAR.frontWeight + CAR.weightMoves * (car.brake - car.throttle * 0.5);
    // A tyre that brakes or drives has less grip left for turning.
    const usedF = Math.min(0.9, (braking / grip) * CAR.brakeStealsGrip);
    const usedR = Math.min(0.9, ((braking * 0.7 + push * CAR.powerSlides) / grip) * CAR.brakeStealsGrip);
    const mostF = grip * share * Math.sqrt(1 - usedF * usedF);
    const mostR = grip * (1 - share) * CAR.rearGrip * Math.sqrt(1 - usedR * usedR);

    // The car helps a little when the back steps out: it turns the front wheels into the slide.
    const roll = Math.max(pace, 5), drift = v / roll;
    const beyond = drift > CAR.driftFree ? drift - CAR.driftFree : drift < -CAR.driftFree ? drift + CAR.driftFree : 0;
    const wheel = car.steer * steerLimit(pace, grip) + (u > 5 ? beyond * CAR.catchSlide : 0);

    slipF = ((v + frontArm * car.yaw) / roll - wheel) / CAR.slipFront;
    slipR = ((v - rearArm * car.yaw) / roll) / CAR.slipRear;
    const sideF = -mostF * tyre(slipF, CAR.slideLossFront), sideR = -mostR * tyre(slipR, CAR.slideLossRear);

    // Slow or backwards, the wheels simply roll where they point.
    const real = clamp((u - 4) / 6, 0, 1), calm = (1 - real) * Math.min(1, 24 * H);
    // Spin guard: the back may slide out, but past driftMost the car is pushed back in line.
    const past = drift > CAR.driftMost ? drift - CAR.driftMost : drift < -CAR.driftMost ? drift + CAR.driftMost : 0;
    const guard = u > 5 ? past * CAR.spinGuard : 0;
    car.yaw += (((frontArm * sideF - rearArm * sideR) / CAR.turnInertia + guard) * real - car.yaw * CAR.yawCalm) * H;
    car.yaw += ((u * wheel) / CAR.wheelbase - car.yaw) * calm;
    v += (sideF + sideR) * real * H;
    v -= v * calm;

    let drag = (CAR.rollDrag + CAR.airDrag * u * u) * (1 - car.throttle) + Math.abs(sideF * wheel) * CAR.turnDrag;
    if (car.sand) drag += CAR.sandDrag * pace;
    u += push * H;
    if (u < 0.6 && input.brake) u = toward(u, car.mayReverse ? -CAR.reverseSpeed : 0, 6 * H);
    else u = toward(u, 0, (drag + braking) * H);

    car.vx = fx * u + rx * v;
    car.vz = fz * u + rz * v;
    car.heading = wrap(car.heading - car.yaw * H);         // minus: right is clockwise from above
    car.speed = u;
    car.slide = v;
    car.x += car.vx * H;
    car.z += car.vz * H;
  }
  car.rolled += car.speed * STEP;
  // How far the tyres are over their limit, for the sound: 0 = rolling well, 1 = sliding a lot.
  const over = Math.max(Math.abs(slipF), Math.abs(slipR) * 1.05) - 0.92;
  car.squeal = car.speed > 6 ? clamp(over * 1.6, 0, 1) : 0;
  locate(track, car);
  const out = Math.abs(car.off) - track.half, kerbHere = (car.off > 0 ? track.kerbR : track.kerbL)[car.index];
  car.kerb = kerbHere && out > -0.95 && out < TRACK.kerbWide + 0.5;      // the wheels are almost a metre beside the middle of the car
  car.sand = out > (kerbHere ? TRACK.kerbWide + 0.4 : TRACK.edge);

  // Never leave the player stuck: too far out, facing the wrong way for 3 seconds, or standing in the sand.
  const facing = sin(car.heading) * track.dirX[car.index] + cos(car.heading) * track.dirZ[car.index];
  car.wrongWay = facing < -0.3;
  car.lost = car.wrongWay ? car.lost + 1 : 0;
  car.stuck = car.sand && Math.abs(car.speed) < 7 ? car.stuck + 1 : 0;
  if (Math.abs(car.off) > TRACK.putBackAt || car.lost > 180 || car.stuck > TRACK.stuckFor / STEP) {
    placeCar(track, car, track.at[car.index] + car.along, 12);
    car.putBack = (car.putBack || 0) + 1;
    car.ghost = Math.round(RIVALS.ghostFor / STEP);
  }
}

// ===== RACE =====

const NO_INPUT = { steer: 0, go: false, brake: false };

// Where car number n waits for the start. 0 is the first place.
export const gridPlace = (n) => [-RACE.gridFirst - n * RACE.gridStep, n % 2 ? RACE.gridSide : -RACE.gridSide];

// seed: makes every race a little different, and the same seed gives the same race again. alone: no rivals.
export function newRace(track, laps = RACE.laps, { seed = 1, alone = false } = {}) {
  const cars = [];
  const list = alone ? [] : RIVALS.cars;
  const me = alone ? newCar(track, -RACE.gridFirst) : newCar(track, ...gridPlace(list.length));
  cars.push(me);
  list.forEach((style, i) => cars.push(Object.assign(newCar(track, ...gridPlace(i)), { id: i + 1, style, power: style.power, mind: newMind(seed * 31 + i * 1009) })));
  return {
    track, laps, seed, cars,
    car: me,                          // your car, always the first in the list
    step: 0,
    phase: 'countdown',               // countdown, racing, finished
    lap: 0,                           // laps completed
    lineSteps: [],                    // the step at which each lap ended
    times: [],                        // lap times in seconds
    lineAt: 0,                        // race time when this lap began
    touches: 0,                       // how often you touched another car
    startStep: RACE.countdown / STEP,
    saved: newRecorder(),
  };
}

// The cars in the order of the race: who is done first, then who is furthest.
export const order = (race) => [...race.cars].sort((a, b) => (a.done || b.done ? (a.done ? a.time : 1e9) - (b.done ? b.time : 1e9) : 0) || b.travelled - a.travelled);
export const placeOf = (race) => order(race).indexOf(race.car) + 1;

// Moves the rivals, then lets cars touch.
function stepOthers(race) {
  const { cars, track } = race;
  for (let i = 1; i < cars.length; i++) {
    const car = cars[i];
    car.jumped = false;
    stepCar(track, car, rivalInput(race, car));
    const over = car.travelled - race.laps * track.length;
    if (!car.done && over >= 0) { car.done = true; car.time = (race.step + 1 - race.startStep) * STEP - clamp(over / Math.max(car.speed, 1), 0, STEP); }
  }
  for (const car of cars) { car.bump = 0; if (car.ghost > 0) car.ghost--; if (car.touching > 0) car.touching--; }
  if (cars.length > 1) {
    const before = race.car.touching;
    touchCars(cars, cars.map((c) => [sin(c.heading), cos(c.heading)]));
    if (!before && race.car.touching) race.touches++;
  }
}

// The result list. Cars that are still on the road when you finish drive on, quickly and without pictures.
export function results(race) {
  const cars = race.cars.map((c) => ({ ...c, mind: { ...c.mind } }));
  const copy = { ...race, cars, car: cars[0] };
  for (let i = 0; i < 90 / STEP && cars.some((c) => !c.done); i++) {
    stepCar(copy.track, copy.car, { ...drive(copy), go: copy.car.speed < 14, brake: copy.car.speed > 16 });
    copy.car.ghost = 9;                                          // your car is out of the race now
    stepOthers(copy);
    copy.step++;
  }
  return order(copy);
}

// Time since this lap began.
export const lapClock = (race) => Math.max(0, (race.step - race.startStep) * STEP - race.lineAt);

export function stepRace(race, input) {
  const car = race.car;
  car.jumped = false;
  if (race.phase === 'countdown') {
    if (race.step >= Math.round(race.startStep)) race.phase = 'racing';
  }
  if (race.phase === 'racing') {
    record(race.saved, input, race);
    stepCar(race.track, car, input);
    const over = car.travelled - (race.lap + 1) * race.track.length;
    if (over >= 0) {
      race.lap++;
      race.lineSteps.push(race.step);
      // The line lies between two steps. This finds the exact moment, so lap times are fair to a thousandth.
      const now = (race.step + 1 - race.startStep) * STEP - clamp(over / Math.max(car.speed, 1), 0, STEP);
      race.times.push(Math.round((now - race.lineAt) * 1000) / 1000);
      race.lineAt = now;
      if (race.lap >= race.laps) { race.phase = 'finished'; car.done = true; car.time = now; }
    }
  } else if (race.phase === 'finished') {
    stepCar(race.track, car, { ...drive(race), go: false, brake: car.speed > 14 });
  } else {
    stepCar(race.track, car, NO_INPUT);
  }
  stepOthers(race);
  race.step++;
}

// ===== SAVED RUN =====
// A run is his inputs plus position checks, packed into text.

function newRecorder() {
  return { steps: 0, last: { steer: 0, go: false, brake: false }, wait: 0, bytes: [], checks: [] };
}

const nearby = (v) => ((Math.round(v * 8) % 256) + 256) % 256;   // 1/8 metre, repeats every 32 metres

// Three numbers for each check: where you are, and one for all rivals together.
const checkOf = (race) => [nearby(race.car.x), nearby(race.car.z), nearby(race.cars.reduce((sum, c, i) => (i ? sum + c.x + c.z : 0), 0))];

function record(rec, input, race) {
  if (rec.steps % CHECK_EVERY === 0) rec.checks.push(...checkOf(race));
  const { last, bytes } = rec;
  const pedals = input.go !== last.go || input.brake !== last.brake;
  const diff = input.steer - last.steer;
  if (pedals || diff) {
    if (!pedals && diff >= -8 && diff <= 7 && rec.wait < 8) {
      bytes.push((rec.wait << 4) | (diff + 8));                 // short form: one byte
    } else {
      while (rec.wait > 4095) {                                 // very long wait: say it in parts
        bytes.push(0x80 | (last.go << 6) | (last.brake << 5) | 0x10, 0xff, last.steer + 64, 0);
        rec.wait -= 4095;
      }
      bytes.push(0x80 | (input.go << 6) | (input.brake << 5) | (rec.wait >> 8), rec.wait & 255, input.steer + 64);
    }
    rec.last = { ...input };
    rec.wait = 0;
  }
  rec.wait++;
  rec.steps++;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toText(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += LETTERS[n >> 18] + LETTERS[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += LETTERS[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += LETTERS[n & 63];
  }
  return out;
}
function fromText(text) {
  const bytes = [];
  let bits = 0, have = 0;
  for (const c of text) {
    const v = LETTERS.indexOf(c);
    if (v < 0) continue;
    bits = ((bits << 6) | v) & 0xffffff;
    have += 6;
    if (have >= 8) { have -= 8; bytes.push((bits >> have) & 255); }
  }
  return bytes;
}
function sumOf(text) {
  let a = 7;
  for (let i = 0; i < text.length; i++) a = (a * 31 + text.charCodeAt(i)) % 1000003;
  return a;
}

// info: extra lines about the phone, such as frames per second.
export function runToText(race, info = {}) {
  const rec = race.saved, car = race.car;
  const inputs = toText(rec.bytes), checks = toText(rec.checks);
  const lines = [
    'MARWAR RING RUN',
    `version ${VERSION}`,
    `laps ${race.lap} of ${race.laps}`,
    `steps ${rec.steps}`,
    `lines ${race.lineSteps.join(' ') || 'none'}`,
    `times ${race.times.map((t) => t.toFixed(3)).join(' ') || 'none'}`,
    `putback ${car.putBack || 0}`,
    `place ${placeOf(race)} of ${race.cars.length}`,
    `touches ${race.touches}`,
    `seed ${race.seed}`,
    ...Object.entries(info).map(([k, v]) => `${k} ${v}`),
    `inputs ${inputs}`,
    `checks ${checks}`,
    `sum ${sumOf(inputs + checks)}`,
    'END OF RUN',
  ];
  return lines.join('\n');
}

export function runFromText(text) {
  const get = (name) => (text.match(new RegExp(`(?:^|\\s)${name} ([^\\n]*)`)) || [])[1]?.trim();
  const block = (name, next) => (text.match(new RegExp(`(?:^|\\s)${name} ([A-Za-z0-9+/\\s]*?)\\s+${next} `)) || [])[1]?.replace(/\s/g, '');
  const inputs = block('inputs', 'checks') ?? '';
  const checks = block('checks', 'sum') ?? '';
  const run = {
    version: get('version'), steps: Number(get('steps')), laps: Number((get('laps') || '').split(' of ')[1]),
    seed: Number(get('seed')) || 1, place: get('place'), lines: get('lines'), whole: Number(get('sum')) === sumOf(inputs + checks),
    checks: fromText(checks), inputs: [],
  };
  const bytes = fromText(inputs);
  let now = { steer: 0, go: false, brake: false };
  const hold = (n) => { for (let i = 0; i < n; i++) run.inputs.push(now); };
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    if (b < 128) {
      hold(b >> 4);
      now = { ...now, steer: now.steer + (b & 15) - 8 };
      i += 1;
    } else if (b & 0x10) {
      hold(4095);
      i += 4;
    } else {
      hold(((b & 15) << 8) | bytes[i + 1]);
      now = { go: !!(b & 64), brake: !!(b & 32), steer: bytes[i + 2] - 64 };
      i += 3;
    }
  }
  while (run.inputs.length < run.steps) run.inputs.push(now);
  return run;
}

// Gives the saved input for the step the race is at.
export function savedInput(race, run) {
  if (race.phase === 'finished') return NO_INPUT;
  const first = Math.round(race.startStep);
  return run.inputs[race.step - first] || NO_INPUT;
}

// Drives a saved run again without pictures and says if it matches.
export function checkRun(track, run) {
  const race = newRace(track, run.laps, { seed: run.seed });
  let wrongAt = -1, compared = 0;
  const total = Math.round(race.startStep) + run.steps;
  while (race.step < total && race.phase !== 'finished') {
    const n = race.step - Math.round(race.startStep);
    if (n >= 0 && n % CHECK_EVERY === 0 && wrongAt < 0) {
      const c = (n / CHECK_EVERY) * 3;
      compared++;
      if (checkOf(race).some((v, k) => v !== run.checks[c + k])) wrongAt = n;
    }
    stepRace(race, savedInput(race, run));
  }
  return { race, same: wrongAt < 0 && run.whole, wrongAt, compared, lines: race.lineSteps.join(' ') || 'none' };
}

// ===== TEST DRIVER =====
// Drives alone, through the same inputs a thumb gives.

// The fastest speed for every point of the road. skill: 1 = as fast as the test driver.
function plan(track, skill = 1) {
  track.plans ??= {};
  if (track.plans[skill]) return track.plans[skill];
  const n = track.count;
  const fast = [];
  for (let i = 0; i < n; i++) {
    const b = Math.abs(track.bend[i]);
    const room = b - CAR.gripAir * 0.8;
    fast.push(room > 0 ? Math.min(CAR.topSpeed, Math.sqrt((CAR.gripBase * 0.8) / room) * skill) : CAR.topSpeed);
  }
  for (let k = 2 * n - 1; k >= 0; k--) {     // brake early enough for the next corner
    const i = k % n, j = (i + 1) % n;
    const slow = (CAR.brakeBase + CAR.brakeAir * fast[j] * fast[j]) * 0.7 * skill;
    fast[i] = Math.min(fast[i], Math.sqrt(fast[j] * fast[j] + 2 * slow * track.len[i]));
  }
  return (track.plans[skill] = fast);
}

// Corners where you must brake hard. Gives the places (metres) where they begin, for the 150, 100 and 50 boards.
export function brakePlaces(track, drop = 14) {
  const fast = plan(track), n = track.count, speed = new Array(n).fill(0);
  for (let k = 0; k < 2 * n; k++) {                          // the speed a good lap has at each point
    const i = k % n, p = (i + n - 1) % n, v = speed[p];
    speed[i] = Math.min(fast[i], Math.sqrt(v * v + 2 * CAR.enginePush * (1 - (v * v) / (CAR.topSpeed * CAR.topSpeed)) * track.len[p]) || 0);
  }
  const places = [];
  for (let i = 0; i < n; i++) {
    if (speed[i] < speed[(i + n - 1) % n] || speed[(i + 1) % n] >= speed[i]) continue;      // braking starts here
    let j = i;
    while (speed[(j + 1) % n] < speed[j % n]) j++;
    if (speed[i] - speed[j % n] < drop) continue;
    let turn = i;
    while (Math.abs(track.bend[turn % n]) < 1 / 260 && turn < j) turn++;
    places.push({ at: track.at[turn % n], from: speed[i], to: speed[j % n] });
  }
  return places;
}

// look: how many seconds ahead it steers for. early: how many seconds early it brakes.
// off: where on the road it wants to be, in metres right of the middle. most: never faster than this.
export function pilot(track, car, { look = 0.32, early = 0.12, off = 0, skill = 1, pace: scale = 1, most = Infinity } = {}) {
  const fast = plan(track, skill);
  const ahead = Math.round((7 + Math.abs(car.speed) * look) / TRACK.spacing);
  const i = (car.index + ahead) % track.count;
  const dx = track.x[i] - track.dirZ[i] * off - car.x, dz = track.z[i] + track.dirX[i] * off - car.z;
  const fx = sin(car.heading), fz = cos(car.heading);
  const right = dx * -fz + dz * fx, front = dx * fx + dz * fz;
  const far2 = dx * dx + dz * dz;
  // Which wheel angle gives this bend? The bend itself, plus the slip both ends need.
  const pace = Math.max(Math.abs(car.speed), 3), grip = gripAt(pace) * (car.sand ? CAR.sandGrip : 1);
  const bend = ((2 * right) / far2) * (front < 0 ? 2 : 1), load = clamp((pace * pace * bend) / grip, -0.97, 0.97);
  let slip = load / 1.5;
  for (let k = 0; k < 4; k++) slip -= (slip * (1.5 - 0.5 * slip * slip) - load) / Math.max(0.2, 1.5 - 1.5 * slip * slip);
  const angle = CAR.wheelbase * bend + (CAR.slipFront - CAR.slipRear) * clamp(slip, -1, 1) + (car.yaw * pace > 0 === bend > 0 ? 0 : 0.01 * Math.sign(bend));
  const lock = clamp(angle / steerLimit(pace, grip), -1, 1), soft = middle(pace);
  let softer = lock / soft;                                 // undo the soft middle
  for (let k = 0; k < 5; k++) softer -= (softer * (soft + (1 - soft) * softer * softer) - lock) / (soft + 3 * (1 - soft) * softer * softer);
  const limit = Math.min(most, fast[(car.index + Math.round((Math.abs(car.speed) * early) / TRACK.spacing)) % track.count] * scale);
  return {
    steer: Math.round(clamp(softer, -1, 1) * STEER_MAX),
    go: car.speed < limit,
    brake: car.speed > limit + 2,
  };
}

// The test driver for your own car. It drives in the middle of the road and goes around the others.
export function drive(race, options = {}) {
  const { car } = race;
  if (race.cars.length < 2) return pilot(race.track, car, options);
  const [place, most] = lookAround(race, car, 0);
  car.mind.shift = toward(car.mind.shift, place, 5 * STEP);
  return pilot(race.track, car, { ...options, off: car.mind.shift, most });
}
