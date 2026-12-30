# Marwar Ring

A small 3D racing game for mobile browsers, set in the Rajasthan desert. Three laps, one track, five rivals.

**[Play it here](https://thesumiran.github.io/marwar-ring/)**, free, nothing to install.

Claude Opus 5.6 wrote all of the code. I tested every version and said what felt wrong. The first version and all three rounds (v01 to v06) were built in one day, 29 December 2026.

## How to play

1. Open [the game](https://thesumiran.github.io/marwar-ring/) in Chrome on a phone and hold the phone sideways.
2. Left thumb: slide to steer.
3. Right thumb: hold Go, or press Brake.
4. You start last. My best lap is 1:19.130, driven in v08. In v06 it was 1:19.443.

## See how it grew

Every version is still here, and you can play each one:

| Version | What you get |
|---|---|
| [v01](https://thesumiran.github.io/marwar-ring/#v01) | First version: a car made of blocks on flat sand |
| [v02](https://thesumiran.github.io/marwar-ring/#v02) | Real light, shadows and a cockpit camera |
| [v03](https://thesumiran.github.io/marwar-ring/#v03) | The brake pedal works. In v01 and v02 most of it made the car go faster |
| [v04](https://thesumiran.github.io/marwar-ring/#v04) | Tyres that slide, braking signs, engine sound, lap times |
| [v05](https://thesumiran.github.io/marwar-ring/#v05) | Dunes, a fort, kerbs and a blue village |
| [v06](https://thesumiran.github.io/marwar-ring/#v06) | Five rivals |
| [v07](https://thesumiran.github.io/marwar-ring/#v07) | A round steering wheel, and the car turns faster |
| [v08](https://thesumiran.github.io/marwar-ring/#v08) | Calmer steering, and the car helps you to straighten after a corner |
| [Replay](https://thesumiran.github.io/marwar-ring/#run-v06-1) | My first race against the rivals, driven again by the game |

## Where things are

| File | What it does |
|---|---|
| `tuning.js` | All the numbers that change how the game feels |
| `sim.js` | Track, car, race and saved runs |
| `rivals.js`, `pack.js` | How the rivals think and how they look |
| `screen.js`, `style.css` | Picture, thumbs and menus |
| `car.js`, `world.js`, `place.js` | The car, the road and the desert |
| `sound.js` | Every sound, made by code |

The game needs no build step. Put the folder on any web server and open `index.html`.

## Credits and rights

- [three.js](https://threejs.org) 0.185.1, MIT licence, in `lib/`
- Teko font, SIL Open Font Licence, in `lib/`
- Unofficial game. Not connected with Formula 1.

You are welcome to read the code and learn from it. It has no open-source licence, so please don't republish the game.
