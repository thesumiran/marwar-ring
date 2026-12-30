// tuning.js - every number that changes how the game feels or looks to drive.
// Change numbers here first. The other files only use them.
// Units: metres, seconds, metres per second. 1 m/s = 3.6 km/h.

export const VERSION = 'v08';

export const RACE = {
  laps: 3,
  countdown: 3,          // seconds before the car may move
  gridFirst: 14,         // metres the first car starts behind the line
  gridStep: 8,           // each next car starts this much further back
  gridSide: 3.2,         // left and right of the middle in turns
};

export const CAR = {
  // speed
  topSpeed: 86,          // 310 km/h
  enginePush: 12.5,      // push from standstill, fades to 0 at top speed
  rollDrag: 0.9,         // slows the car when you let go
  airDrag: 0.0011,       // the same, but grows with speed
  brakeBase: 14,         // braking at low speed. v03: 20
  brakeAir: 0.0046,      // extra braking at high speed: strong at first, gentle at the end. v03: 0.0027
  reverseSpeed: 7,

  // grip: how hard the tyres can push
  gripBase: 27,          // v06: 25, v03: 24
  gripAir: 0.005,        // extra grip at high speed (the wings push down)
  wheelbase: 3.44,       // metres between front and rear wheels
  frontWeight: 0.47,     // part of the weight on the front wheels
  weightMoves: 0.045,    // how much of it moves forward when you brake, and back when you accelerate
  rearGrip: 1.07,        // above 1 the back holds better than the front, so the car is safe
  slipFront: 0.085,      // the angle at which the front tyres grip best
  slipRear: 0.075,       // and the rear tyres
  slideLossFront: 0.12,  // how much grip is lost when they slide
  slideLossRear: 0.14,
  brakeStealsGrip: 0.6,  // a tyre that brakes or drives has less left for turning
  powerSlides: 3.0,      // how easily full throttle makes the back step out
  turnInertia: 1.4,      // higher = the nose starts to turn later. v06: 1.75
  yawCalm: 0.6,          // calms the turning

  // help for thumbs
  driftFree: 0.05,       // the back may step out this far before the car helps
  catchSlide: 0.7,       // how strongly it steers into the slide for you. 0 = no help
  driftMost: 0.13,       // from here on the car stops the slide, so it doesn't spin
  spinGuard: 200,        // how strongly. 0 = it can spin

  // how fast the car answers your thumbs
  steerSpeed: 10.5,      // 1 = one second from straight to full lock. v07: 13, v06: 8
  steerBack: 14,         // the same, when you go back to straight. v07: 16, v06: 11
  steerSoft: 0.9,        // 1 = even; lower = softer near the middle. v07: 1.0, v06: 0.8
  steerSoftFast: 0.6,    // the same at top speed, so small corrections stay small. v07: 0.7, v06: 0.55
  steerMost: 0.42,       // the most the front wheels turn, when slow
  steerBeyond: 1.12,     // full steering goes a little past the best grip, so you feel the limit
  // help when you straighten too late (new in v08, only for your own car)
  helpThumb: 0.6,        // works only while the wheel is turned less than this. 0 = no help
  helpAhead: 0.8,        // looks this many seconds ahead
  helpFrom: 0.6,         // starts when the car will be this far from the middle. 1 = at the white line
  helpPush: 5,           // how strongly it straightens
  helpMost: 0.7,         // never more than this part of the full steering
  turnDrag: 0.5,         // turned front wheels slow the car
  pedalOn: 7,
  pedalOff: 10,
  brakeOn: 6,            // the brake builds up a little slower than the throttle
  brakeOff: 12,          // and lets go fast

  kerbGrip: 0.95,        // kerbs hold almost as well as the road

  // sand beside the road
  sandGrip: 0.5,
  sandDrag: 0.3,
  sandPush: 0.7,
};

export const TRACK = {
  width: 15,
  kerbWide: 1.6,         // red and white kerbs beside the road. You may drive on them
  edge: 0.8,             // the car may be this far over the line before it is on sand
  spacing: 4,            // metres between two track points
  smooth: 14,            // softens the start and end of each corner
  putBackAt: 34,         // this far from the middle, the car is put back on the road. v03: 42
  stuckFor: 2.5,         // or after this many seconds, nearly standing in the sand
  // The road is a chain of straights. Each point is one corner: x, z, and its radius.
  corners: [
    [640, 0, 62],
    [575, 335, 95],
    [820, 560, 75],
    [650, 880, 52],
    [385, 700, 85],
    [140, 910, 66],
    [-165, 630, 150],
    [70, 372, 42],
    [-430, 300, 120],
    [-590, 0, 58],
  ],
  startAt: [-120, 0],    // the start line is nearest to this place
};

export const TOUCH = {
  steerReach: 50,        // how far (in screen points) the thumb slides for full steering. v07: 46, v06: 52, v02: 62
  wheelTurn: 105,        // how far the wheel on the screen turns then, in degrees. v06: 75
  steerDead: 3,          // tiny slides do nothing
  steerSide: 0.46,       // the left part of the screen that steers
  wheelAt: [0.17, 0.72], // where the steering wheel stands. It never moves (part of the width, part of the height)
};

// The five other cars. They drive the same car as you.
// skill: how fast they take a corner, 1 = as fast as the test driver. power: how much of the engine they use.
// The fastest starts first. You start last.
export const RIVALS = {
  cars: [                // names of animals and birds of Rajasthan
    { name: 'Baaz', number: '7', skill: 0.695, power: 0.9, main: '#2d2b33', second: '#b01832', dark: '#1b0a10', ink: '#f6e7d2' },   // falcon
    { name: 'Mor', number: '11', skill: 0.67, power: 0.89, main: '#f1ddb4', second: '#0d8f88', dark: '#063b3c', ink: '#063b3c' },     // peacock
    { name: 'Chinkara', number: '34', skill: 0.648, power: 0.88, main: '#f4efe2', second: '#d96a1f', dark: '#4b2012', ink: '#4b2012' }, // gazelle
    { name: 'Nilgai', number: '58', skill: 0.625, power: 0.87, main: '#5f49b0', second: '#f0a3c6', dark: '#251b4e', ink: '#fff0f7' },   // blue bull
    { name: 'Oont', number: '81', skill: 0.6, power: 0.86, main: '#efe6c8', second: '#3f8f3a', dark: '#17331a', ink: '#17331a' },     // camel
  ],
  form: 0.012,           // a good or a bad day: this much faster or slower for the whole race
  mood: 0.02,            // and this much from corner to corner
  startSlowest: 0.55,    // seconds the slowest needs to react to the start
  room: 2.5,             // metres they leave between the middles of two cars
  moveAside: 4.5,        // how fast they change their place on the road, metres per second
  // Keeps the race close. 0 = off
  easeFrom: 90, easeMost: 0.05,    // more than this many metres ahead of you they slow down a little, at most 5%
  pushFrom: 60, pushMost: 0.04,    // more than this many metres behind you they push, at most 4%
  bounce: 0.25,          // how hard cars bounce off each other
  twist: 0.02,           // how much a hit turns the car
  ghostFor: 1.5,         // seconds without contact after a car was put back on the road
};

// Size of everything on the screen. 1 = the size in v02.
export const SIZE = {
  race: 0.62,            // numbers, buttons, wheel and pedals during a race
  menu: 0.8,             // menus
};

export const CAMERA = {
  // behind the car
  back: 6.9,
  up: 2.35,
  lookAhead: 9,
  lookUp: 0.95,
  follow: 6.5,           // how fast the camera swings behind the car
  jolt: 0.22,            // how much a hit by another car shakes the camera
  viewSlow: 52,          // width of view when slow, in degrees
  viewFast: 68,          // and at top speed: makes speed look faster
  // in the cockpit
  eye: [0, 1.14, -0.56],
  eyeLook: 0.72,         // how far the driver looks down (metres lower, 4 metres ahead)
  eyeSlow: 56,
  eyeFast: 66,
  lookIn: 0.16,          // the driver looks into the corner by this much
};

// Small body movements. Only for the eyes: they don't change how the car drives.
export const BODY = {
  dive: 0.0011,          // nose down while braking, per m/s2
  lean: 0.0013,          // leaning in corners, per m/s2
  shake: 0.0016,         // road shake at top speed, in metres
  soft: 9,               // how fast the body follows
};

// Gears don't change how the car drives. They are for the screen and the engine sound.
export const GEARS = [78, 112, 146, 180, 214, 248, 281, 318];   // top speed of each gear in km/h
export const ENGINE = { idle: 4200, shift: 11800, most: 12200, lights: 8200 };   // turns per minute

// How loud each sound is. 0 = off.
export const SOUND = {
  all: 0.85,
  engine: 0.62,
  whine: 0.05,           // the high electric note
  wind: 0.2,
  tyres: 0.34,           // squeal at the limit of the grip
  sand: 0.5,
  kerb: 0.5,             // rattle on the red and white kerbs
  shift: 0.22,
  rivals: 1.1,           // engine of a rival right beside you
  rivalCars: 5,
  bump: 0.7,             // two cars touch
};

export const PICTURE = {
  sharpest: 2,           // most pixels per screen point
  softest: 0.8,          // least, when the phone is too slow
  slowFrame: 19.5,       // milliseconds; slower than this for 3 seconds and the picture gets softer
  fastFrame: 14.5,       // faster than this for 15 seconds and it gets sharper again
};

// Six fixed camera places. Never change these, so every version gives the same six pictures.
// at: place on the lap (0 to 1), side: metres right of the middle, up: camera height,
// look: how many metres ahead the camera looks, car: metres ahead where the car stands.
export const PHOTOS = [
  { at: 0.989, side: 5.0, up: 1.9, look: 24, car: 11 },
  { at: 0.150, side: -10, up: 4.2, look: 40, car: 19 },
  { at: 0.302, side: 10, up: 1.2, look: 12, car: 9 },
  { at: 0.470, side: 0, up: 16, look: 80, car: 42 },
  { at: 0.655, side: -9, up: 2.2, look: 26, car: 15 },
  { at: 0.860, side: 9, up: 6.0, look: 60, car: 22 },
];
