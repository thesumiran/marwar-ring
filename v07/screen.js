// screen.js - the page: picture, cameras, thumbs, menus, photo mode and saved runs.
// The rules of the race are in sim.js, the car in car.js, the world in world.js, the numbers in tuning.js.

import * as THREE from '../lib/three.module.min.js';
import { VERSION, RACE, CAR, TOUCH, SIZE, RIVALS, CAMERA, BODY, GEARS, ENGINE, PICTURE, PHOTOS } from './tuning.js';
import {
  STEP, STEER_MAX, buildTrack, newRace, newCar, stepRace, drive, runToText, runFromText, savedInput, checkRun, lapClock, order, placeOf, results,
} from './sim.js';
import { gapTo } from './rivals.js';
import { makeCar } from './car.js';
import { makePack } from './pack.js';
import { makeSound } from './sound.js';
import { makeWorld, makeGarage } from './world.js';
import { SUN } from './tools.js';

// ===== PAGE =====

// Pedals: metal plates with rubber studs. Drawn here, so they stay sharp on every screen.
const pedal = (id, w, h, cols, rows, edge) => {
  const studs = Array.from({ length: cols * rows }, (_, i) => {
    const x = w / 2 + ((i % cols) - (cols - 1) / 2) * 17, y = h * 0.5 + (Math.floor(i / cols) - (rows - 1) / 2) * 17;
    return `<circle cx="${x}" cy="${y + 1.4}" r="5" fill="#eef3fb" opacity=".55"/><circle cx="${x}" cy="${y}" r="5" fill="#20242c"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#e9edf3"/><stop offset=".45" stop-color="#9aa3b1"/><stop offset=".55" stop-color="#c6ccd6"/><stop offset="1" stop-color="#6b7482"/></linearGradient></defs>
    <path d="M14 3H${w - 14}Q${w - 4} 3 ${w - 5} 13L${w - 11} ${h - 14}Q${w - 12} ${h - 3} ${w - 23} ${h - 3}H23Q12 ${h - 3} 11 ${h - 14}L5 13Q4 3 14 3Z" fill="url(#${id}m)" stroke="${edge}" stroke-width="4"/>${studs}</svg>`;
};
// A round steering wheel: leather ring, three metal spokes and a yellow mark at the top, so you see how far it is turned.
const WHEEL = `<svg viewBox="-100 -100 200 200" aria-hidden="true"><defs>
  <linearGradient id="leather" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b515d"/><stop offset=".5" stop-color="#22262e"/><stop offset="1" stop-color="#111419"/></linearGradient>
  <linearGradient id="spoke" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4dae4"/><stop offset="1" stop-color="#7c8696"/></linearGradient></defs>
  <path fill="url(#spoke)" stroke="#0c0f14" stroke-width="2" d="M-72 -13Q-46 -16 -26 -20H26Q46 -16 72 -13V9Q46 10 29 16L15 74H-15L-29 16Q-46 10 -72 9Z"/>
  <circle r="82" fill="none" stroke="#0c0f14" stroke-width="29"/><circle r="82" fill="none" stroke="url(#leather)" stroke-width="25"/>
  <circle r="91" fill="none" stroke="#8b96a9" stroke-width="1.6" opacity=".6"/>
  <path fill="none" stroke="#f7b500" stroke-width="25" d="M-9.3 -81.5A82 82 0 0 1 9.3 -81.5"/>
  <path fill="none" stroke="#2a66ff" stroke-width="5" stroke-linecap="round" d="M-79 -22A82 82 0 0 0 -79 22M79 -22A82 82 0 0 1 79 22"/>
  <circle r="23" cy="-3" fill="#0b2f9e" stroke="#f7b500" stroke-width="4"/><path fill="#f7b500" d="M-11 7V-13H-5.5L0 -4L5.500 -13H11V7H6V-4L1.600 3H-1.600L-6 -4V7Z"/></svg>`;

const PAGE = `
  <canvas id="view"></canvas>
  <div id="hud" hidden>
    <div id="lap"><div><span id="placing">Place <b id="place">6</b>/<span id="placeAll">6</span></span>Lap <b id="lapNow">1</b>/<span id="lapAll">3</span><b id="time">0:00.0</b></div><div id="best" hidden></div></div>
    <div id="dash"><div id="revs">${'<i></i>'.repeat(12)}</div><b id="gear">N</b><span><b id="speedNow">0</b> km/h</span></div>
    <button id="view2" aria-label="Change camera"><svg viewBox="0 0 48 48"><path fill="currentColor" d="M6 15h24a3 3 0 0 1 3 3v3l9-6v18l-9-6v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z"/></svg></button>
    <button id="pause" aria-label="Pause"><i></i><i></i></button>
    <div id="nearL" class="near"></div><div id="nearR" class="near"></div>
    <div id="big"></div>
    <div id="note"></div>
  </div>
  <div id="controls" hidden>
    <div id="wheel"><s></s><div>${WHEEL}</div></div>
    <div id="brake" class="pedal">${pedal('b', 104, 96, 4, 4, '#1a4fd6')}<em>Brake</em></div>
    <div id="go" class="pedal">${pedal('g', 82, 150, 3, 7, '#f7b500')}<em>Go</em></div>
  </div>
  <div id="menu" hidden></div>
  <div id="tag">${VERSION}</div>
  <pre id="broken" hidden></pre>`;

const VIEW_KEY = 'marwar-ring-view', SOUND_KEY = 'marwar-ring-sound';
const BEST_KEY = 'marwar-ring-best-v07';           // the car turns better than in v04 to v06, so best laps start again
const clockText = (seconds, digits = 3) => {
  const all = Math.floor(seconds * 10 ** digits + 1e-6), part = 10 ** digits, whole = Math.floor(all / part);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${String(all % part).padStart(digits, '0')}`;
};
const RUN_KEY = 'marwar-ring-last-run';
const keep = {                                 // saved data can be missing here, so never trust it
  read(key = RUN_KEY) { try { return localStorage.getItem(key); } catch { return null; } },
  write(text, key = RUN_KEY) { try { localStorage.setItem(key, text); } catch { /* fine without it */ } },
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
  const parts = {};                            // how long each part of loading takes, in seconds
  let mark = 0;
  const done = (name) => { const t = performance.now() / 1000; parts[name] = t - mark; mark = t; };
  done('files');
  try {                                        // the car's design uses this font, so wait for it (but not for long)
    await Promise.race([document.fonts.load('600 80px Teko', 'MARWAR'), new Promise((ok) => setTimeout(ok, 1500))]);
  } catch { /* another font is used instead */ }
  const track = buildTrack();
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  const camera = new THREE.PerspectiveCamera(CAMERA.viewSlow, 2, 0.3, 3400);
  const world = makeWorld(renderer, track);
  done('world');
  const model = makeCar();
  const pack = makePack();
  world.scene.add(pack.group);
  done('car');
  const garage = makeGarage(renderer, () => {  // the car again, upside down, as its reflection in the floor
    model.pose({ x: 0, z: 0, heading: 0, steer: -0.35 });
    const twin = model.group.clone(true);
    twin.traverse((m) => { if (m.geometry?.type === 'PlaneGeometry' && m.renderOrder === 1) m.visible = false; });
    twin.scale.y = -1;
    return twin;
  });
  done('garage');
  world.scene.add(model.shadow);
  let scene = garage.scene;
  const stand = (place) => {                   // puts the car in the race or in the garage
    scene = place.scene;
    scene.add(model.group);
  };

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
    root.style.setProperty('--unit', Math.min(stage.h, stage.w * 0.54) / 100 + 'px');
    root.style.setProperty('--race', SIZE.race);
    root.style.setProperty('--menus', SIZE.menu);
    root.classList.toggle('narrow', stage.w < stage.h * 1.6);
    renderer.setPixelRatio(sharp);
    renderer.setSize(stage.w, stage.h, false);
    camera.aspect = stage.w / stage.h;
    camera.updateProjectionMatrix();
    placeWheel();
  }
  const toStage = (e) => (stage.turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);

  // ===== THUMBS =====
  const thumbs = new Map();                    // pointer id -> what this thumb does
  const input = { steer: 0, go: false, brake: false };
  const keys = {};

  // The wheel stands still. Only its picture turns.
  const placeWheel = () => { $('wheel').style.transform = `translate(${stage.w * TOUCH.wheelAt[0]}px, ${stage.h * TOUCH.wheelAt[1]}px)`; };
  // Which pedal is under this thumb? Measured from the pedals as they are drawn, so picture and touch always agree.
  // A thumb that slides changes pedal only when it reaches the other one.
  function pedalUnder(x, now) {
    const brake = $('brake'), go = $('go');
    const brakeEnd = brake.offsetLeft + brake.offsetWidth, goStart = go.offsetLeft;
    if (now === 'go') return x <= brakeEnd ? 'brake' : 'go';
    if (now === 'brake') return x >= goStart ? 'go' : 'brake';
    return x > (brakeEnd + goStart) / 2 ? 'go' : 'brake';
  }
  function readThumbs() {
    let steer = 0, go = false, brake = false;
    for (const t of thumbs.values()) {
      if (t.steers) {
        const d = t.x - t.fromX;
        const past = Math.max(0, Math.abs(d) - TOUCH.steerDead);
        steer = Math.sign(d) * Math.min(1, past / (TOUCH.steerReach - TOUCH.steerDead));
      } else if ((t.pedal = pedalUnder(t.x, t.pedal)) === 'go') go = true;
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
    $('wheel').lastElementChild.style.transform = `rotate(${steer * TOUCH.wheelTurn}deg)`;
  }
  const down = (e) => {
    if (!game.racing || game.paused || e.target.closest('button')) return;
    e.preventDefault();
    const [x, y] = toStage(e);
    const t = { x, y, fromX: x, steers: x < stage.w * TOUCH.steerSide };
    if (t.steers) for (const [id, o] of thumbs) if (o.steers) thumbs.delete(id);   // the newest thumb steers
    thumbs.set(e.pointerId, t);
    if (t.steers) $('wheel').classList.add('on');
    readThumbs();
  };
  const move = (e) => {
    const t = thumbs.get(e.pointerId);
    if (!t) return;
    [t.x, t.y] = toStage(e);
    readThumbs();
  };
  const up = (e) => {
    const t = thumbs.get(e.pointerId);
    if (!t) return;
    thumbs.delete(e.pointerId);
    if (t.steers) $('wheel').classList.remove('on');
    readThumbs();
  };
  const letGo = () => { thumbs.clear(); for (const k in keys) keys[k] = false; $('wheel').classList.remove('on'); readThumbs(); };
  root.addEventListener('pointerdown', down);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('contextmenu', (e) => { if (!e.target.closest?.('textarea')) e.preventDefault(); });
  const key = (e, on) => {
    if (e.target.closest?.('textarea')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (on && k === 'c' && game.racing) return changeView();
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
    was: [],                                   // all cars one step earlier, for smooth pictures
    kick: 0, bump: 0,                          // a hit by another car: shakes the camera, makes a sound
    cockpit: keep.read(VIEW_KEY) === 'cockpit', gear: 1, rpm: ENGINE.idle, best: Infinity,
    sound: keep.read(SOUND_KEY) !== 'off',
    frames: [], loadedIn: 0,
  };
  const remember = () => game.race.cars.forEach((c, i) => {
    const w = (game.was[i] ??= {});
    w.x = c.x; w.z = c.z; w.heading = c.heading; w.steer = c.steer; w.rolled = c.rolled;
  });

  function begin(kind, run = null) {
    game.mode = kind;
    game.run = run;
    // The seed makes every race a little different. It is saved with the run.
    game.race = newRace(track, kind === 'test' ? 1 : run ? run.laps : RACE.laps, { seed: run ? run.seed : kind === 'play' ? 1 + Math.floor(Math.random() * 9999) : 1 });
    game.kick = game.bump = 0;
    game.place = 0;
    game.endWait = 0;
    game.frames = [];
    game.racing = true;
    game.paused = false;
    bank = 0;
    world.signs.standUp();
    world.dust.clear();
    stand(world);
    body.dive = body.lean = 0;
    game.gear = 1;
    game.rpm = ENGINE.idle;
    game.best = (kind === 'play' && Number(keep.read(BEST_KEY))) || Infinity;
    showBest();
    soundOn();
    remember();
    chase.ready = false;
    letGo();
    $('menu').hidden = true;
    $('hud').hidden = false;
    $('controls').hidden = kind !== 'play';
    $('lapAll').textContent = game.race.laps;
    $('placeAll').textContent = game.race.cars.length;
  }

  // Gear and engine speed follow the speed of the car.
  function turnEngine(now) {
    const car = game.race.car, kmh = Math.abs(car.speed) * 3.6;
    while (game.gear < GEARS.length && kmh > GEARS[game.gear - 1]) game.gear++;
    while (game.gear > 1 && kmh < GEARS[game.gear - 2] - 14) game.gear--;
    let rpm = Math.max(ENGINE.idle, (kmh / GEARS[game.gear - 1]) * ENGINE.shift);
    if (game.race.phase === 'countdown') rpm = ENGINE.idle + (now.go ? 4200 : 0);   // you can rev on the grid
    else if (kmh < 60 && now.go) rpm = Math.max(rpm, 7600);
    game.rpm += (rpm - game.rpm) * (rpm > game.rpm ? 0.16 : 0.3);
  }

  function stepOnce() {
    const race = game.race, laps = race.lap;
    remember();
    let now = input;
    if (game.mode === 'test') now = drive(race);
    else if (game.mode === 'replay') now = savedInput(race, game.run);
    stepRace(race, now);
    turnEngine(now);
    if (race.lap > laps) lapDone(race.times.at(-1), race.lap);
    // A saved run that stops before the finish ends here.
    if (game.mode === 'replay' && race.phase === 'racing' && race.step > race.startStep + game.run.steps + 60) return finish();
    if (race.car.bump > 0) { game.bump = Math.max(game.bump, race.car.bump); game.kick = Math.max(game.kick, Math.min(1, race.car.bump / 9)); }
    race.cars.forEach((c, i) => {
      if (!i) return;
      if (c.jumped) Object.assign(game.was[i], { x: c.x, z: c.z, heading: c.heading });
      if (Math.abs(c.off) > track.half) world.signs.touch(c.x, c.z, c.index);
    });
    if (race.car.jumped) { remember(); chase.ready = false; say('Back on the road'); }
    if (Math.abs(race.car.off) > track.half) world.signs.touch(race.car.x, race.car.z, race.car.index);
    if (race.phase === 'finished' && ++game.endWait === 150) finish();
  }

  function lapDone(time, lap) {
    const best = game.mode === 'play' ? Number(keep.read(BEST_KEY)) || Infinity : game.best;
    const record = time < best, last = clockText(time);
    if (record) {
      if (game.mode === 'play') keep.write(String(time), BEST_KEY);
      game.best = time;
    }
    say(record ? `Best lap ${last}` : `Lap ${lap}  ${last}`, 3500);
    showBest();
  }
  function showBest() {
    $('best').hidden = !(game.best < Infinity);
    set('best', game.best < Infinity ? `Best ${clockText(game.best)}` : '');
  }

  function finish() {
    game.racing = false;
    quiet();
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
      screen: `${stage.w}x${stage.h} sharp ${sharp.toFixed(2)}${stage.turned ? ' turned' : ''}${game.simple ? ' simple' : ''}`,
      view: game.cockpit ? 'cockpit' : 'behind',
      sound: !game.sound ? 'off' : air ? `${air.state} ${air.sampleRate}` : 'none',
      load: `${game.loadedIn.toFixed(1)} files ${parts.files.toFixed(1)} world ${parts.world.toFixed(1)} car ${parts.car.toFixed(1)} garage ${parts.garage.toFixed(1)}`,
      gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
      errors: errors.length ? errors.join(' | ').replace(/\s+/g, ' ') : 'none',
    };
  }

  // ===== SOUND =====
  // Browsers allow sound only after a tap, so it starts with the race.
  let air = null, sound = null;
  function soundOn() {
    if (film) return;
    try {
      if (!air) { air = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); sound = makeSound(air); }
      if (air.state !== 'running') air.resume().catch(() => {});
    } catch (e) { air = sound = null; errors.push('sound: ' + e.message); }
  }
  const soundState = () => {
    const c = game.race.car, over = game.race.phase === 'finished';
    const pedal = game.race.phase === 'countdown' ? (input.go ? 1 : 0) : over ? 0 : c.throttle;
    return { gear: game.gear, rpm: game.rpm, throttle: pedal, speed: c.speed, squeal: c.squeal, sand: c.sand, kerb: c.kerb, on: game.sound, bump: game.bump, others: listen() };
  };
  // What you hear of the others: how far, from which side, and whether they come closer.
  function listen() {
    const me = game.race.car, rx = -Math.cos(me.heading), rz = Math.sin(me.heading);
    return game.race.cars.slice(1).map((c) => {
      const dx = c.x - me.x, dz = c.z - me.z, far = Math.hypot(dx, dz) || 1;
      return { far, side: (dx * rx + dz * rz) / Math.max(far, 6), coming: -((c.vx - me.vx) * dx + (c.vz - me.vz) * dz) / far, speed: c.speed, go: c.throttle };
    });
  }
  function playSound() { if (sound && air.state === 'running') sound.update(soundState(), air.currentTime); game.bump = 0; }
  function quiet() { if (sound) sound.silence(air.currentTime); }
  function soundButton(b) {
    game.sound = !game.sound;
    keep.write(game.sound ? 'on' : 'off', SOUND_KEY);
    b.textContent = `Sound: ${game.sound ? 'on' : 'off'}`;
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
    remember();
    $('hud').hidden = true;
    $('controls').hidden = true;
    stand(garage);
    const how = el('ul', '');
    how.append(el('li', 'Left thumb: slide left or right to steer'), el('li', 'Right thumb: hold Go, slide to Brake'));
    const buttons = [['Start race', () => { fullScreen(); begin('play'); }, 'startRace']];
    const last = keep.read();
    if (last) buttons.push(['Copy my last run', (b) => copy(last, b), 'copyLast']);
    const best = Number(keep.read(BEST_KEY));
    showMenu('Marwar Ring', [`${RACE.laps} laps against five rivals in the Rajasthan desert${best ? `. Your best lap: ${clockText(best)}` : ''}`], buttons, how);
    $('menu').className = 'start';
    $('menu').firstChild.append(el('small', 'Unofficial game. Not connected with Formula 1.'));
    $('menu').append(document.createElement('claude-share'));
  }

  function showEnd(text) {
    const t = game.race.times, fast = Math.min(...t);
    const laps = el('div', '', { className: 'laps' });
    t.forEach((v, i) => laps.append(el('span', `Lap ${i + 1}`), el('b', clockText(v), { className: v === fast ? 'fast' : '' }), el('i', v === fast ? 'fastest' : '')));
    // Result list: who, and how many seconds after the winner.
    const list = results(game.race), mine = list.indexOf(list.find((c) => !c.id)), board = el('div', '', { className: 'board' });
    list.forEach((c, i) => {
      const dot = el('i', ''), me = c.id ? '' : 'me';
      dot.style.background = c.id ? `linear-gradient(90deg, ${c.style.main} 60%, ${c.style.second} 60%)` : 'linear-gradient(90deg, #f7b500 60%, #1a4fd6 60%)';
      board.append(el('span', String(i + 1), { className: me }), dot, el('span', c.id ? c.style.name : 'You', { className: me }), el('b', !c.done ? 'far behind' : i ? `+${(c.time - list[0].time).toFixed(1)}` : clockText(c.time, 1), { className: me }));
    });
    const both = el('div', '', { className: 'cols' });
    both.append(board, laps);
    showMenu(mine ? `You finished ${['', '2nd', '3rd', '4th', '5th', '6th'][mine]}` : 'You won the race', [`Your best lap: ${clockText(game.best)}`], [
      ['Copy my run', (b) => copy(text, b), 'copyRun'],
      ['Race again', () => { fullScreen(); begin('play'); }, 'again'],
    ]);
    $('menu').querySelector('.row').before(both);
    $('menu').firstChild.append(el('small', frameLine()));
  }

  function showPause() {
    if (!game.racing || game.paused || game.mode !== 'play' || game.race.phase === 'finished') return;
    game.paused = true;
    quiet();
    letGo();
    $('controls').hidden = true;
    showMenu('Paused', [], [
      ['Continue', () => { fullScreen(); game.paused = false; $('menu').hidden = true; $('controls').hidden = false; }, 'continue'],
      ['Start again', () => { fullScreen(); begin('play'); }, 'restart'],
      ['Copy my run so far', (b) => copy(runToText(game.race, phoneInfo()), b), 'copyPart'],
      [`Sound: ${game.sound ? 'on' : 'off'}`, soundButton, 'sound'],
    ]);
  }
  $('pause').onclick = showPause;
  function changeView() {
    game.cockpit = !game.cockpit;
    chase.ready = false;
    root.classList.toggle('cockpit', game.cockpit);
    keep.write(game.cockpit ? 'cockpit' : 'behind', VIEW_KEY);
  }
  $('view2').onclick = changeView;
  root.classList.toggle('cockpit', game.cockpit);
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
  const say = (text, ms = 1500) => { $('note').textContent = text; noteUntil = performance.now() + ms; };
  const set = (id, text) => { const n = $(id); if (n.textContent !== text) n.textContent = text; };
  function drawHud() {
    const race = game.race, wait = race.startStep - race.step;
    if (race.step % 6 === 0 || !game.place) {
      const place = placeOf(race);
      if (place !== game.place) {
        if (game.place && race.phase === 'racing') { $('placing').className = ''; void $('placing').offsetWidth; $('placing').className = place < game.place ? 'up' : 'down'; }
        game.place = place;
        set('place', String(place));
      }
      // A car beside you or close behind you: an arrow on that side, because the camera can't show it.
      let left = false, right = false;
      for (const c of race.cars) {
        if (c === race.car || race.phase !== 'racing') continue;
        const gap = gapTo(track, race.car, c), side = c.off - race.car.off;
        if (gap < (game.cockpit ? 0 : -3.5) && gap > -15 && Math.abs(side) > 1.4 && Math.abs(side) < 8) { if (side < 0) left = true; else right = true; }
      }
      $('nearL').classList.toggle('on', left);
      $('nearR').classList.toggle('on', right);
    }
    set('lapNow', String(Math.min(race.lap + 1, race.laps)));
    const kmh = Math.round(Math.abs(race.car.speed) * 3.6);
    const revs = Math.max(0, Math.min(1, (game.rpm - ENGINE.lights) / (ENGINE.shift - ENGINE.lights)));
    if (race.phase !== 'finished' && Math.abs(race.step - (game.timeAt ?? -9)) >= 4) { game.timeAt = race.step; set('time', clockText(lapClock(race), 1)); }
    const gear = race.car.speed < -0.5 ? 'R' : kmh < 1 ? 'N' : String(game.gear), lit = Math.round(revs * 12);
    set('speedNow', String(kmh));
    set('gear', gear);
    if (lit !== game.lit) { game.lit = lit; [...$('revs').children].forEach((n, i) => n.classList.toggle('on', i < lit)); }
    if (game.cockpit) model.screen(gear, kmh, revs);
    const lamps = race.phase === 'countdown' ? Math.min(5, 1 + Math.floor((race.step / race.startStep) * 5.2)) : 0;
    if (lamps !== game.lamps) { game.lamps = lamps; world.lights(lamps); }
    set('big', race.phase === 'finished' ? 'Finish' : wait > 0 ? String(Math.ceil(wait * STEP)) : wait > -50 ? 'Go' : '');
    if (race.car.wrongWay && race.phase === 'racing') { noteUntil = performance.now() + 200; set('note', 'Wrong way'); }
    if (performance.now() > noteUntil) set('note', '');
  }

  // ===== CAMERA =====
  const chase = { ready: false, yaw: 0, view: CAMERA.viewSlow };
  const body = { dive: 0, lean: 0 }, seen = [];     // seen: the rivals as they are drawn now
  const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  function setView(fov, near) {
    if (Math.abs(camera.fov - fov) < 0.01 && camera.near === near) return;
    camera.fov = fov; camera.near = near; camera.updateProjectionMatrix();
  }
  function drawCar(t, dt) {
    const c = game.race.car, w = game.was[0];
    const x = w.x + (c.x - w.x) * t, z = w.z + (c.z - w.z) * t;
    const heading = w.heading + turnTo(w.heading, c.heading) * t;
    const steer = w.steer + (c.steer - w.steer) * t, rolled = w.rolled + (c.rolled - w.rolled) * t;
    const pace = Math.min(1, Math.abs(c.speed) / CAR.topSpeed);

    // The body dives under braking, leans in corners and shakes with speed (more on sand).
    const k = 1 - Math.exp(-BODY.soft * dt);
    const pull = c.brake * (CAR.brakeBase + CAR.brakeAir * c.speed ** 2) * (c.speed > 1 ? 1 : 0) - c.throttle * CAR.enginePush * (1 - pace * pace);
    body.dive += (pull * BODY.dive - body.dive) * k;
    body.lean += (c.speed * c.yaw * BODY.lean - body.lean) * k;
    const shake = BODY.shake * pace * (c.sand ? 9 : c.kerb ? 11 : 1), lift = shake * (Math.sin(rolled * 1.7) + Math.sin(rolled * 0.63) * 0.8);
    model.pose({ x, z, heading, steer, rolled, lean: body.lean, dive: body.dive, lift });
    model.castShadow(SUN);
    world.dust.blow(dt, 0, c.sand ? Math.min(1, Math.abs(c.speed) / 22) : 0, x, z, heading, c.speed);
    game.race.cars.forEach((o, i) => {
      if (!i) return;
      const v = game.was[i], q = (seen[i - 1] ??= {});
      q.x = v.x + (o.x - v.x) * t; q.z = v.z + (o.z - v.z) * t;
      q.heading = v.heading + turnTo(v.heading, o.heading) * t;
      q.steer = v.steer + (o.steer - v.steer) * t; q.rolled = v.rolled + (o.rolled - v.rolled) * t;
      q.lean = (q.lean || 0) + (o.speed * o.yaw * BODY.lean - (q.lean || 0)) * k;
      q.dive = (q.dive || 0) + ((o.brake * 24 - o.throttle * 6) * BODY.dive - (q.dive || 0)) * k;
      if (o.sand) world.dust.blow(dt, i, Math.min(1, Math.abs(o.speed) / 22), q.x, q.z, q.heading, o.speed);
    });
    pack.pose(seen, camera);
    world.dust.move(dt, (stage.h * sharp) / Math.tan((camera.fov * Math.PI) / 360) / 2);
    model.head.visible = !game.cockpit;

    const soft = 1 - Math.exp(-3 * dt);
    if (!chase.ready) { chase.yaw = heading; chase.view = game.cockpit ? CAMERA.eyeSlow : CAMERA.viewSlow; chase.ready = true; }
    if (game.cockpit) {
      const e = CAMERA.eye;
      model.chassis.updateWorldMatrix(true, false);
      eye.set(e[0], e[1], e[2]).applyMatrix4(model.chassis.matrixWorld);
      const a = heading - steer * CAMERA.lookIn;
      aim.set(eye.x + Math.sin(a) * 4, CAMERA.eye[1] - CAMERA.eyeLook - body.dive * 2.4, eye.z + Math.cos(a) * 4);
      camera.up.set(Math.cos(a) * body.lean * 0.5, 1, -Math.sin(a) * body.lean * 0.5);
      camera.position.copy(eye);
      camera.lookAt(aim);
      camera.up.set(0, 1, 0);
      chase.view += (CAMERA.eyeSlow + (CAMERA.eyeFast - CAMERA.eyeSlow) * pace - chase.view) * soft;
      setView(chase.view, 0.07);
      return;
    }
    chase.yaw += turnTo(chase.yaw, heading) * (1 - Math.exp(-CAMERA.follow * dt));
    chase.view += (CAMERA.viewSlow + (CAMERA.viewFast - CAMERA.viewSlow) * pace - chase.view) * soft;
    const fx = Math.sin(chase.yaw), fz = Math.cos(chase.yaw);
    game.kick *= Math.exp(-7 * dt);
    const jolt = game.kick * CAMERA.jolt * Math.sin(game.race.step * 1.9);
    camera.position.set(x - fx * CAMERA.back - fz * jolt, CAMERA.up + lift * 0.6 + jolt * 0.5, z - fz * CAMERA.back + fx * jolt);
    camera.lookAt(x + fx * CAMERA.lookAhead, CAMERA.lookUp, z + fz * CAMERA.lookAhead);
    setView(chase.view, 0.3);
  }
  function drawStart(now) {
    model.pose({ x: 0, z: 0, heading: 0, steer: -0.35 });
    model.head.visible = true;
    const a = -0.7 + Math.sin(now / 6400) * 0.14, far = 7.1 * Math.max(1, Math.min(1.5, 2.05 / camera.aspect));
    camera.position.set(Math.sin(a) * far, 1.2, Math.cos(a) * far);
    const rx = Math.cos(a), rz = -Math.sin(a), push = Math.min(1.75, camera.aspect * 0.85);
    camera.lookAt(-rx * push, 0.72, -rz * push);   // look a little to one side, so the car sits right of the menu
    setView(38, 0.3);
  }
  function drawPhoto(n) {
    const p = PHOTOS[n - 1];
    const at = (metres, side) => {
      const c = newCar(track, metres);
      return [c.x - Math.cos(c.heading) * side, c.z + Math.sin(c.heading) * side, c.heading];
    };
    const m = p.at * track.length;
    const [cx, cz] = at(m, p.side), [lx, lz] = at(m + p.look, 0), [x, z, heading] = at(m + p.car, 0);
    stand(world);
    model.pose({ x, z, heading });
    model.castShadow(SUN);
    model.head.visible = true;
    // The rivals around it: two in front, three behind.
    pack.pose([[21, -3.2], [12, 2.6], [-9, -2.4], [-17, 2.8], [-26, -2.6]].map(([metres, right]) => {
      const c = newCar(track, m + p.car + metres, right);
      return { x: c.x, z: c.z, heading: c.heading, steer: 0, rolled: 0 };
    }));
    camera.position.set(cx, p.up, cz);
    camera.lookAt(lx, 0.6, lz);
    setView(40, 0.3);
    draw();
  }
  function draw() {
    world.follow(camera);
    renderer.render(scene, camera);
  }

  // ===== LOOP =====
  let last = 0, bank = 0, film = false;
  // Too slow for 3 seconds: draw fewer pixels, later use cheaper light on the car. Fast again for 15 seconds: draw more.
  // Single slow pictures don't count.
  const pace = { sum: 0, n: 0, slow: 0, fast: 0, most: sharp, ups: 0 };
  function watchSpeed(gap) {
    if (gap > 400 || game.race.step < 200) return;   // longer than that is a pause, not a slow phone
    pace.sum += gap; pace.n++;
    if (pace.sum < 1000) return;
    const mean = pace.sum / pace.n;
    pace.sum = pace.n = 0;
    pace.slow = mean > PICTURE.slowFrame ? pace.slow + (mean > 30 ? 3 : 1) : 0;   // very slow: help at once
    pace.fast = mean < PICTURE.fastFrame ? pace.fast + 1 : 0;
    if (pace.slow >= 3 && (sharp > PICTURE.softest || !game.simple)) {
      if (sharp <= 1.3 && !game.simple) { game.simple = true; model.simplify(); world.simplify(); pack.simplify(); } else { sharp = Math.max(PICTURE.softest, sharp * 0.85); resize(); }
      pace.slow = 0;
    } else if (pace.fast >= 15 && sharp < pace.most && pace.ups < 3) {
      sharp = Math.min(pace.most, sharp / 0.85);
      pace.ups++;
      pace.fast = 0;
      resize();
    }
  }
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
      if (game.racing) playSound();
      if (game.race.phase === 'racing') game.frames.push(gap);
      watchSpeed(gap);
    } else if (game.mode === 'photo') {
      drawPhoto(photo);
      return;
    } else if (!game.race || $('menu').className === 'start') {
      drawStart(now);
    }
    draw();
    if (!game.loadedIn) {
      game.loadedIn = performance.now() / 1000;
      root.dataset.ready = '1';
      setTimeout(prepareRace, 60);
    }
  }

  // ===== START =====
  addEventListener('resize', resize);
  resize();
  showStart();
  // The menu comes first. While it is open, the phone prepares the race, so it starts without a jerk.
  async function prepareRace() {
    try { await Promise.all([renderer.compileAsync(world.scene, camera), renderer.compileAsync(model.group, camera, world.scene)]); } catch { /* it is done at the start of the race instead */ }
    if (game.racing || game.mode === 'photo') return;
    stand(world);
    drawCar(1, 0.016);
    draw();
    chase.ready = false;
    stand(garage);
    drawStart(performance.now());
    draw();
  }
  if (mode === 'photo') {
    $('menu').hidden = true;
    root.addEventListener('click', () => { photo = (photo % PHOTOS.length) + 1; });
  } else if (mode === 'test') begin('test');
  else if (mode === 'replay') begin('replay', runFromText(runText));
  requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });

  // For tests and for filming a saved run frame by frame.
  window.marwar = {
    version: VERSION, game, parts, camera, look: draw, track, model, pack, scene: () => scene, errors, thumbs, input, begin, checkRun, runFromText, runToText, renderer,
    photo(n) { $('menu').hidden = true; $('hud').hidden = true; $('controls').hidden = true; film = true; drawPhoto(n); },
    filmStart(text, sharpness = 1, cockpit = false) { film = true; sharp = sharpness; game.cockpit = cockpit; resize(); begin('replay', runFromText(text)); bank = 0; },
    // Makes the sound of a saved run without playing it. Gives back one channel of numbers.
    async filmSound(text, rate = 48000) {
      const run = runFromText(text), was = [game.race, game.gear, game.rpm, game.mode];
      const seconds = (run.steps + 180 + 150) * STEP, off = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate), s = makeSound(off);
      game.race = newRace(track, run.laps, { seed: run.seed }); game.gear = 1; game.rpm = ENGINE.idle;
      for (let i = 0; i < run.steps + 330; i++) {
        const now = savedInput(game.race, run);
        stepRace(game.race, now); turnEngine(now);
        game.bump = game.race.car.bump;
        s.update({ ...soundState(), throttle: game.race.phase === 'racing' ? game.race.car.throttle : 0, on: true }, i * STEP);
      }
      [game.race, game.gear, game.rpm, game.mode] = was;
      return (await off.startRendering()).getChannelData(0);
    },
    sound: () => ({ state: air?.state, made: !!sound }),
    quick(steps) { for (let i = 0; i < steps && game.racing; i++) stepOnce(); },   // moves on without drawing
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
