// tuning.js - every number that changes how the game feels or looks to drive.
// Change numbers here first. The other files only use them.
// Units: metres, seconds, metres per second. 1 m/s = 3.6 km/h.

export const VERSION = 'v01';

export const RACE = {
  laps: 3,
  countdown: 3,          // seconds before the car may move
  gridBehindLine: 14,    // metres the car starts behind the line
};

export const CAR = {
  // speed
  topSpeed: 86,          // 310 km/h
  enginePush: 12.5,      // push from standstill, fades to 0 at top speed
  rollDrag: 0.9,         // slows the car when you let go
  airDrag: 0.0011,       // the same, but grows with speed
  brakeBase: 20,         // braking at low speed
  brakeAir: 0.0027,      // extra braking at high speed
  reverseSpeed: 7,

  // grip: how hard the car can turn
  gripBase: 17,
  gripAir: 0.0032,       // extra grip at high speed (the wings push down)
  gripUse: 0.97,         // full steering uses this much of the grip
  brakeStealsGrip: 0.35, // you turn less while braking
  sideStiffness: 9,      // how fast a sideways slide stops
  tightestTurn: 7,       // smallest turning circle at walking speed

  // how fast the car answers your thumbs
  steerSpeed: 5.5,       // 1 = one second from straight to full lock
  steerBack: 8,          // the same, when you go back to straight
  steerSoft: 0.55,       // 1 = even; lower = softer near the middle
  turnQuick: 11,         // how fast the nose follows the front wheels
  pedalOn: 7,
  pedalOff: 10,

  // sand beside the road
  sandGrip: 0.5,
  sandDrag: 0.3,
  sandPush: 0.7,
};

export const TRACK = {
  width: 15,
  edge: 0.8,             // the car may be this far over the line before it is on sand
  spacing: 4,            // metres between two track points
  smooth: 14,            // softens the start and end of each corner
  putBackAt: 42,         // this far from the middle, the car is put back on the road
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
  steerReach: 62,        // how far (in screen points) the thumb slides for full steering
  steerDead: 3,          // tiny slides do nothing
  steerSide: 0.46,       // the left part of the screen that steers
  brakePart: 0.46,       // the left part of the right side that brakes
};

export const CAMERA = {
  back: 7.4,
  up: 2.75,
  lookAhead: 9,
  lookUp: 1.0,
  follow: 6.5,           // how fast the camera swings behind the car
  viewSlow: 58,          // width of view when slow, in degrees
  viewFast: 74,          // and at top speed: makes speed look faster
};

export const PICTURE = {
  sharpest: 2,           // most pixels per screen point
  softest: 0.8,          // least, when the phone is too slow
  slowFrame: 19.5,       // milliseconds; slower than this and the picture gets softer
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
