// sound.js - every sound is made here from numbers. There are no recordings.
// The engine is a six-cylinder racing engine: each cylinder firing is one short bang, and hundreds of bangs a second make the note.

import { ENGINE, SOUND, CAR, GEARS } from './tuning.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function random(seed) {
  let a = seed;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
}

// One second of engine at a fixed speed, made so that its end fits its beginning.
function engineLoop(ctx, rpm, seed) {
  const rate = ctx.sampleRate, rnd = random(seed);
  const rounds = Math.round(rpm / 120);                      // one round = two turns = every cylinder fires once
  const length = Math.round((rounds * rate) / (rpm / 120));
  const buffer = ctx.createBuffer(1, length, rate), out = buffer.getChannelData(0);
  // One bang: a few ringing tones that die away fast, like a short exhaust pipe.
  const size = Math.round(rate * 0.016), bang = new Float32Array(size), scale = rpm / 9000;
  for (const [hz, loud, dies] of [[330, 0.9, 260], [690, 1, 360], [1240, 0.75, 520], [2150, 0.5, 800], [3600, 0.3, 1200], [5600, 0.16, 1700]]) {
    const w = (Math.PI * 2 * hz * scale ** 0.35) / rate;
    for (let i = 0; i < size; i++) bang[i] += Math.sin(w * i) * loud * Math.exp((-dies * i) / rate);
  }
  for (let i = 0; i < size; i++) bang[i] += (rnd() - 0.5) * 0.7 * Math.exp((-900 * i) / rate);
  // The six cylinders don't fire evenly and are not equally loud. That gives the growl.
  const when = [0, 90, 240, 330, 480, 570].map((d) => d / 720), loud = [1, 0.8, 0.95, 0.76, 1.04, 0.83];
  for (let r = 0; r < rounds; r++) for (let c = 0; c < 6; c++) {
    const at = ((r + when[c]) / rounds) * length, start = Math.floor(at), part = at - start, power = loud[c] * (0.93 + rnd() * 0.14);
    for (let i = 1; i < size; i++) out[(start + i) % length] += (bang[i] * (1 - part) + bang[i - 1] * part) * power;
  }
  let sum = 0;
  for (let i = 0; i < length; i++) sum += out[i] * out[i];
  const even = 0.32 / Math.sqrt(sum / length);
  for (let i = 0; i < length; i++) out[i] = Math.tanh(out[i] * even * 1.7) * 0.75;
  return buffer;
}

function noiseLoop(ctx, seconds, seed) {
  const length = Math.round(ctx.sampleRate * seconds), buffer = ctx.createBuffer(1, length, ctx.sampleRate), out = buffer.getChannelData(0), rnd = random(seed);
  for (let i = 0; i < length; i++) out[i] = rnd() * 2 - 1;
  return buffer;
}

// The engine speed of a rival, from how fast it drives.
function rivalRpm(speed) {
  const kmh = Math.abs(speed) * 3.6;
  let g = 0;
  while (g < GEARS.length - 1 && kmh > GEARS[g] - 3) g++;
  return Math.max(5200, (kmh / GEARS[g]) * ENGINE.shift);
}

// ctx: the browser's sound system, or an offline one for filming a saved run.
export function makeSound(ctx) {
  const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filter = (type, hz, q, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  const loop = (buffer, to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };

  const guard = ctx.createDynamicsCompressor();              // keeps loud moments from crackling
  guard.threshold.value = -10; guard.ratio.value = 8; guard.attack.value = 0.004; guard.release.value = 0.16;
  const roof = ctx.createWaveShaper(), curve = new Float32Array(2049);   // and nothing ever goes over the top
  for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.65 ? a : 0.65 + 0.31 * Math.tanh((a - 0.65) / 0.31)); }
  const half = ctx.createGain(); half.gain.value = 0.5;                  // the curve reaches from -2 to 2
  roof.curve = curve; guard.connect(half); half.connect(roof); roof.connect(ctx.destination);
  const all = gain(0, guard);

  // Engine: three loops at different speeds, mixed so the note stays natural from idle to top.
  const engine = gain(0, all), cut = gain(1, engine), tone = filter('lowpass', 1500, 0.5, cut);
  const body = filter('peaking', 900, 0.8, tone); body.gain.value = 5;     // phone speakers need the middle notes
  const layers = [5200, 8000, 11300].map((rpm, i) => { const g = gain(0, body); return { rpm, g, src: loop(engineLoop(ctx, rpm, 11 + i * 7), g) }; });
  const whineGain = gain(0, all), whine = ctx.createOscillator(); whine.type = 'triangle'; whine.connect(whineGain); whine.start();

  const hiss = noiseLoop(ctx, 2.3, 5);
  const windGain = gain(0, all), wind = filter('bandpass', 500, 0.5, windGain); loop(hiss, wind);
  const sandGain = gain(0, all), sand = filter('lowpass', 520, 0.7, sandGain), crunch = gain(1, sand); loop(hiss, crunch, 0.55);
  const tyreGain = gain(0, all), tyreA = filter('bandpass', 980, 14, tyreGain), tyreB = filter('bandpass', 1530, 18, tyreGain); loop(hiss, tyreA, 0.9); loop(hiss, tyreB, 1.1);
  const kerbGain = gain(0, all), beat = gain(0, kerbGain), kerbTone = filter('bandpass', 240, 1.1, beat), kerbWave = ctx.createOscillator();   // a rattle that follows the speed
  loop(hiss, kerbTone, 0.7); kerbWave.type = 'square'; kerbWave.connect(beat.gain); kerbWave.start();
  // Rivals: one engine each. It gets louder when they are near, comes from their side, and changes its note when they pass.
  const others = Array.from({ length: SOUND.rivalCars }, (_, i) => {
    const side = ctx.createStereoPanner(); side.connect(all);
    const g = gain(0, side), dull = filter('lowpass', 3000, 0.5, g);
    return { side, g, dull, src: loop(layers[1].src.buffer, dull, 0.7 + i * 0.03) };
  });
  // Two cars touch: a short deep thud.
  const thudGain = gain(0, all), thud = filter('lowpass', 210, 1.2, thudGain); loop(hiss, thud, 0.6);
  const boom = ctx.createOscillator(), boomGain = gain(0, all); boom.frequency.value = 74; boom.connect(boomGain); boom.start();
  let quietUntil = 0;
  const popGain = gain(0, all), pop = filter('bandpass', 620, 0.9, popGain); loop(hiss, pop, 0.8);

  let rpm = ENGINE.idle, gear = 1, throttleWas = 0, nextPop = 0;
  const rnd = random(99);
  const go = (param, value, t, soft = 0.03) => param.setTargetAtTime(value, t, soft);

  return {
    // s: { gear, rpm, throttle, speed (m/s), squeal 0-1, sand, on, bump, others: [{ far, side, coming, speed, go }] }. t: when, in seconds of this sound system.
    update(s, t) {
      rpm += (s.rpm - rpm) * 0.45;
      const top = (rpm - ENGINE.idle) / (ENGINE.most - ENGINE.idle);
      go(all.gain, s.on === false ? 0 : SOUND.all, t, 0.05);
      layers.forEach((l, i) => {
        const prev = layers[i - 1]?.rpm ?? -1e9, next = layers[i + 1]?.rpm ?? 1e9;
        const mix = rpm < l.rpm ? clamp((rpm - prev) / (l.rpm - prev), 0, 1) : clamp((next - rpm) / (next - l.rpm), 0, 1);
        go(l.g.gain, Math.sin((mix * Math.PI) / 2), t, 0.02);
        go(l.src.playbackRate, rpm / l.rpm, t, 0.02);
      });
      go(engine.gain, SOUND.engine * (0.34 + 0.26 * clamp(top, 0, 1) + 0.4 * s.throttle), t);
      go(tone.frequency, 900 + 1700 * clamp(top, 0, 1) + s.throttle * 5200, t, 0.04);
      go(whineGain.gain, SOUND.whine * clamp(s.speed / 40, 0, 1) * (0.35 + 0.65 * s.throttle), t, 0.08);
      go(whine.frequency, 700 + rpm * 0.16 + s.speed * 9, t, 0.03);
      const pace = clamp(Math.abs(s.speed) / CAR.topSpeed, 0, 1.1);
      go(windGain.gain, SOUND.wind * pace * pace, t, 0.1);
      go(wind.frequency, 380 + 900 * pace, t, 0.1);
      go(sandGain.gain, s.sand ? SOUND.sand * clamp(Math.abs(s.speed) / 18, 0, 1) : 0, t, 0.05);
      go(kerbGain.gain, s.kerb && !s.sand ? SOUND.kerb * 3 * clamp(Math.abs(s.speed) / 25, 0, 1) : 0, t, 0.015);
      go(kerbWave.frequency, clamp(Math.abs(s.speed) * 0.62, 6, 60), t, 0.03);
      const cry = s.sand ? 0 : s.squeal ** 0.8;
      go(tyreGain.gain, SOUND.tyres * 5 * cry, t, 0.05);
      go(tyreA.frequency, 900 + 160 * cry + pace * 120, t, 0.06);
      go(tyreB.frequency, 1430 + 240 * cry + pace * 150, t, 0.06);

      others.forEach((o, i) => {
        const c = s.others?.[i], near = c ? 1 / (1 + (c.far / 9) ** 1.7) : 0;
        go(o.g.gain, near < 0.004 ? 0 : SOUND.rivals * near * (0.5 + 0.5 * c.go), t, 0.05);
        if (near < 0.004) return;
        go(o.src.playbackRate, (rivalRpm(c.speed) / layers[1].rpm) * (1 + clamp(c.coming / 340, -0.2, 0.2)) * (0.985 + i * 0.008), t, 0.04);
        go(o.dull.frequency, 500 + 5200 / (1 + c.far / 22), t, 0.06);
        go(o.side.pan, clamp(c.side, -0.85, 0.85), t, 0.05);
      });
      if (s.bump > 0.5 && t > quietUntil) {
        const hard = SOUND.bump * clamp(0.25 + s.bump / 9, 0, 1);
        quietUntil = t + 0.12;
        for (const [g, loud, long] of [[thudGain, 2.6, 0.05], [boomGain, 0.6, 0.07]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(hard * loud, t, 0.003); g.gain.setTargetAtTime(0, t + 0.03, long); }
      }
      if (s.gear !== gear) {                                 // gear change: a short gap, then a kick
        const higher = s.gear > gear;
        gear = s.gear;
        cut.gain.cancelScheduledValues(t);
        cut.gain.setTargetAtTime(higher ? 0.12 : 0.45, t, 0.006);
        cut.gain.setTargetAtTime(1, t + (higher ? 0.045 : 0.03), 0.012);
        popGain.gain.setTargetAtTime(SOUND.shift, t + 0.03, 0.004);
        popGain.gain.setTargetAtTime(0, t + 0.05, 0.022);
      }
      if (throttleWas > 0.5 && s.throttle <= 0.5 && rpm > 8000) nextPop = 5;   // small bangs when you let go
      throttleWas = s.throttle;
      if (nextPop > 0 && s.throttle < 0.2 && rnd() < 0.09) {
        nextPop--;
        popGain.gain.setTargetAtTime(SOUND.shift * (0.4 + rnd() * 0.5), t, 0.003);
        popGain.gain.setTargetAtTime(0, t + 0.014, 0.014);
      }
    },
    silence(t) { all.gain.cancelScheduledValues(t); go(all.gain, 0, t, 0.03); },
  };
}
