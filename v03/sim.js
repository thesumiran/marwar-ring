// sim.js - the rules of the game: track, car, race, saved runs and the test driver.
// Nothing here draws. The same inputs always give exactly the same race, on every phone.
// That is why it uses its own sine: browsers may differ in the last digits of Math.sin.

import { VERSION, RACE, CAR, TRACK } from './tuning.js';

export const STEP = 1 / 60;          // the race moves in fixed steps of 1/60 second
export const STEER_MAX = 32;         // steering is stored as a whole number, -32 to 32
const CHECK_EVERY = 15;              // a position check every quarter second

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
  return { count, x, z, dirX, dirZ, len, at, bend, length: total, half: def.width / 2 };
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

function placeCar(track, car, metres, speed) {
  const want = ((metres % track.length) + track.length) % track.length;
  let i = 0;
  while (i < track.count - 1 && track.at[i + 1] <= want) i++;
  car.index = i;
  car.along = want - track.at[i];
  car.x = track.x[i] + track.dirX[i] * car.along;
  car.z = track.z[i] + track.dirZ[i] * car.along;
  car.heading = headingOf(track.dirX[i], track.dirZ[i]);
  car.vx = track.dirX[i] * speed;
  car.vz = track.dirZ[i] * speed;
  car.speed = speed;
  car.yaw = 0;
  car.steer = 0;
  car.off = 0;
  car.sand = false;
  car.lost = 0;
  car.jumped = true;                  // tells the camera not to slide across the map
}

export function newCar(track, metres = 0) {
  const car = { throttle: 0, brake: 0, travelled: metres };
  placeCar(track, car, metres, 0);
  return car;
}

export function gripAt(speed) {
  return CAR.gripBase + CAR.gripAir * speed * speed;
}

function stepCar(track, car, input) {
  // Pedals and steering move quickly, but not at once.
  car.throttle = toward(car.throttle, input.go ? 1 : 0, (input.go ? CAR.pedalOn : CAR.pedalOff) * STEP);
  car.brake = toward(car.brake, input.brake ? 1 : 0, (input.brake ? CAR.pedalOn : CAR.pedalOff) * STEP);
  const raw = input.steer / STEER_MAX;
  const aim = raw * (CAR.steerSoft + (1 - CAR.steerSoft) * raw * raw);
  const back = aim * car.steer <= 0 || Math.abs(aim) < Math.abs(car.steer);
  car.steer = toward(car.steer, aim, (back ? CAR.steerBack : CAR.steerSpeed) * STEP);

  let fx = sin(car.heading), fz = cos(car.heading);
  let speed = car.vx * fx + car.vz * fz;

  // Grip limits how fast the nose may turn at this speed.
  let grip = gripAt(speed) * (1 - CAR.brakeStealsGrip * car.brake);
  if (car.sand) grip *= CAR.sandGrip;
  const pace = Math.abs(speed);
  const turnMost = Math.min(pace / CAR.tightestTurn, (CAR.gripUse * grip) / Math.max(pace, 1));
  const yawAim = car.steer * turnMost * (speed < 0 ? -1 : 1);
  car.yaw += (yawAim - car.yaw) * CAR.turnQuick * STEP;
  car.heading = wrap(car.heading - car.yaw * STEP);   // minus: right is clockwise from above

  // The tyres pull the car's movement round to where the nose points.
  fx = sin(car.heading); fz = cos(car.heading);
  const rx = -fz, rz = fx;
  speed = car.vx * fx + car.vz * fz;
  let slide = car.vx * rx + car.vz * rz;
  slide += clamp(-slide * CAR.sideStiffness * 6, -grip, grip) * STEP;
  if (Math.abs(slide) < 0.002) slide = 0;

  // Push, brake and drag.
  let push = car.throttle * CAR.enginePush * (1 - (speed * speed) / (CAR.topSpeed * CAR.topSpeed));
  let drag = CAR.rollDrag * (1 - car.throttle) + CAR.airDrag * speed * speed * (1 - car.throttle);
  const bite = (car.yaw * speed) / Math.max(grip, 1);     // how much of the grip this corner uses
  drag += CAR.turnDrag * Math.min(1, bite * bite);
  if (car.sand) { push *= CAR.sandPush; drag += CAR.sandDrag * Math.abs(speed); }
  const braking = car.brake * (CAR.brakeBase + CAR.brakeAir * speed * speed) * (car.sand ? CAR.sandGrip : 1);
  speed += push * STEP;
  if (speed > 0.5 || !input.brake) {
    speed = toward(speed, 0, (drag + braking) * STEP);
  } else {
    speed = toward(speed, -CAR.reverseSpeed, 6 * STEP);   // brake held at standstill: go back
  }

  car.vx = fx * speed + rx * slide;
  car.vz = fz * speed + rz * slide;
  car.speed = speed;
  car.slide = slide;
  car.x += car.vx * STEP;
  car.z += car.vz * STEP;
  locate(track, car);
  car.sand = Math.abs(car.off) > track.half + TRACK.edge;

  // Never leave the player stuck: too far out, or facing the wrong way for 3 seconds.
  const facing = fx * track.dirX[car.index] + fz * track.dirZ[car.index];
  car.wrongWay = facing < -0.3;
  car.lost = car.wrongWay ? car.lost + 1 : 0;
  if (Math.abs(car.off) > TRACK.putBackAt || car.lost > 180) {
    placeCar(track, car, track.at[car.index] + car.along, 12);
    car.putBack = (car.putBack || 0) + 1;
  }
}

// ===== RACE =====

const NO_INPUT = { steer: 0, go: false, brake: false };

export function newRace(track, laps = RACE.laps) {
  return {
    track, laps,
    step: 0,
    phase: 'countdown',               // countdown, racing, finished
    car: newCar(track, -RACE.gridBehindLine),
    lap: 0,                           // laps completed
    lineSteps: [],                    // the step at which each lap ended
    startStep: RACE.countdown / STEP,
    saved: newRecorder(),
  };
}

export function stepRace(race, input) {
  const car = race.car;
  car.jumped = false;
  if (race.phase === 'countdown') {
    if (race.step >= Math.round(race.startStep)) race.phase = 'racing';
  }
  if (race.phase === 'racing') {
    record(race.saved, input, car);
    stepCar(race.track, car, input);
    if (car.travelled >= (race.lap + 1) * race.track.length) {
      race.lap++;
      race.lineSteps.push(race.step);
      if (race.lap >= race.laps) race.phase = 'finished';
    }
  } else if (race.phase === 'finished') {
    stepCar(race.track, car, { ...drive(race), go: false, brake: car.speed > 14 });
  } else {
    stepCar(race.track, car, NO_INPUT);
  }
  race.step++;
}

// ===== SAVED RUN =====
// A run is his inputs plus position checks, packed into text.

function newRecorder() {
  return { steps: 0, last: { steer: 0, go: false, brake: false }, wait: 0, bytes: [], checks: [] };
}

const nearby = (v) => ((Math.round(v * 8) % 256) + 256) % 256;   // 1/8 metre, repeats every 32 metres

function record(rec, input, car) {
  if (rec.steps % CHECK_EVERY === 0) rec.checks.push(nearby(car.x), nearby(car.z));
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
    `putback ${car.putBack || 0}`,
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
    lines: get('lines'), whole: Number(get('sum')) === sumOf(inputs + checks),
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
  const race = newRace(track, run.laps);
  let wrongAt = -1, compared = 0;
  const total = Math.round(race.startStep) + run.steps;
  while (race.step < total && race.phase !== 'finished') {
    const n = race.step - Math.round(race.startStep);
    if (n >= 0 && n % CHECK_EVERY === 0 && wrongAt < 0) {
      const c = (n / CHECK_EVERY) * 2;
      compared++;
      if (nearby(race.car.x) !== run.checks[c] || nearby(race.car.z) !== run.checks[c + 1]) wrongAt = n;
    }
    stepRace(race, savedInput(race, run));
  }
  return { race, same: wrongAt < 0 && run.whole, wrongAt, compared, lines: race.lineSteps.join(' ') || 'none' };
}

// ===== TEST DRIVER =====
// Drives alone, through the same inputs a thumb gives.

function plan(track) {
  if (track.plan) return track.plan;
  const n = track.count;
  const fast = [];
  for (let i = 0; i < n; i++) {
    const b = Math.abs(track.bend[i]);
    const room = b - CAR.gripAir * 0.8;
    fast.push(room > 0 ? Math.min(CAR.topSpeed, Math.sqrt((CAR.gripBase * 0.8) / room)) : CAR.topSpeed);
  }
  for (let k = 2 * n - 1; k >= 0; k--) {     // brake early enough for the next corner
    const i = k % n, j = (i + 1) % n;
    const slow = (CAR.brakeBase + CAR.brakeAir * fast[j] * fast[j]) * 0.7;
    fast[i] = Math.min(fast[i], Math.sqrt(fast[j] * fast[j] + 2 * slow * track.len[i]));
  }
  track.plan = fast;
  return fast;
}

// look: how many seconds ahead it steers for. early: how many seconds early it brakes.
export function drive(race, { look = 0.32, early = 0.12 } = {}) {
  const { track, car } = race;
  const fast = plan(track);
  const ahead = Math.round((7 + Math.abs(car.speed) * look) / TRACK.spacing);
  const i = (car.index + ahead) % track.count;
  const dx = track.x[i] - car.x, dz = track.z[i] - car.z;
  const fx = sin(car.heading), fz = cos(car.heading);
  const right = dx * -fz + dz * fx, front = dx * fx + dz * fz;
  const far2 = dx * dx + dz * dz;
  const wantYaw = (Math.max(Math.abs(car.speed), 3) * 2 * right) / far2;
  const most = Math.min(Math.abs(car.speed) / CAR.tightestTurn, (CAR.gripUse * gripAt(car.speed)) / Math.max(Math.abs(car.speed), 1));
  const lock = clamp(wantYaw / Math.max(most, 0.05), -1, 1) * (front < 0 ? 2 : 1);
  const softer = lock / (CAR.steerSoft + (1 - CAR.steerSoft) * lock * lock);  // undo the soft middle, roughly
  const limit = fast[(car.index + Math.round((Math.abs(car.speed) * early) / TRACK.spacing)) % track.count];
  return {
    steer: Math.round(clamp(softer, -1, 1) * STEER_MAX),
    go: car.speed < limit,
    brake: car.speed > limit + 2,
  };
}
