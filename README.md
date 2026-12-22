# TIDEPOOL GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Nebulanime/kart-racer-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Nebulanime/kart-racer-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

**TIDEPOOL GP: 8 karts, 3 tracks, 9 items, drift-boost and shortcuts.**

A pseudo-3D kart racer in plain canvas — no engine, no network, runs offline
from `game/index.html`. You plus 7 named rivals (Pippa, Bruno, Wren, Otto,
Sable, Moss, Coral), each with their own colours, skill and personality.

## Tracks

- **Tidepool Coast** — sea breeze, palms, beach umbrellas and a lighthouse.
- **Ember Canyon** — red rock, cactus slalom and a sunset sky.
- **Frostpine Pass** — snow pines, snowmen and a frozen-lake chill.

Every track is a segmented pseudo-3D road with curves, hills, fog, parallax
ridges, a checkered start gantry, cyan boost pads, item-box rows and a paved
**CUT shortcut** strip on the shoulder: no offroad slowdown and its own boost
pads, but narrow and risky. The main line keeps the item boxes.

## Items (9)

Grab a `?` box and the slot roulettes, then shows icon + name:
Pepper Boost, Triple Pepper, Bubble Shield, Homing Gull, Melon Rind,
Storm Bell, Magnet, Starfruit and Ink Jar. Leaders draw defence, tail-enders
draw fireworks. A hit spins you once, then brief invulnerability stops
chain-spins; shields pop, Starfruit shrugs everything off. AI racers use
items too — and can be spun by yours.

## Modes

- **Grand Prix** — all 3 tracks, cup points 10-8-6-5-4-3-2-1, live standings.
- **Single Race** — pick any track, 3 laps, 8 karts.
- **Time Trial** — solo against a ghost of your best lap this session.

## Controls

- ↑/W gas · ↓/S brake · ←→/AD steer
- SHIFT drift while steering — sparks go blue, then orange; release for boost
- SPACE / ENTER / click — use item
- P or ESC pause · R restart · M mute · Q quit to menu
- Mouse-clickable menus with track cards and minimaps; `?seed=N` for a
  deterministic race.

## Tech

`game/src/` is one module per job: `config`, `random` (seeded RNG), `tracks`,
`karts`, `items`, `physics` (DOM-free simulation, unit-tested in Node),
`input`, `sound` (WebAudio synth: engine, drift, jingles, fanfare), `render`
(pseudo-3D road + sprites + karts), `hud` (giant position/lap/item slot,
minimap, standings), `shots` (deterministic screenshot poses) and `main`.
Preview locally with `node serve.ts`, build the entry with `node main.ts`.
