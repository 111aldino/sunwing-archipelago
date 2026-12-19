# Sunwing Archipelago

Entry for the Make Fun bounty **"Make the best flight game"**
(slug `best-flight-game-20261219-1200`, reward **$100**,
deadline **20 December 2026, 19:00 WIB**).

Submission ID: _pending — the coordinator fills this in after submitting._

## The game

You fly the Sunwing, a scarlet-and-cream prop plane, over a hand-built
archipelago valley: a curving coast and bay with sailboats and a lighthouse,
patchwork farm fields, a winding river, the town of Port Saffron, pine
forests, wind turbines and snow-capped peaks. Thread **six golden rings** in
order — Valley Gate, Saffron Turn, River Bend, North Meadow, Coast Swing,
Final Approach — then line up and **land on runway 18**. Touchdown is judged
on sink rate, speed, alignment and gear; score, time and a three-star rating
close the flight.

Complete flight model (lift, drag, banked turns, stall with nose-drop, wind
gusts, flaps, retractable gear), three cameras (chase / cockpit / tower),
lit instrument panel with artificial horizon, giant ALT/SPD/HDG readouts,
compass tape, minimap, target arrow, stall and terrain warnings, and fully
synthesized WebAudio engine/wind/chime/alarm sound — no assets, no network.

### Controls

| Input | Action |
| --- | --- |
| W / S, Shift / Ctrl, mouse wheel | throttle |
| Arrow keys | pitch (stick convention) and bank |
| A / D | rudder |
| Mouse drag | steer |
| C | chase / cockpit / tower camera |
| F / G | flaps / landing gear |
| P / R / M | pause / restart / mute |

## Run it

Static files, no build step. Serve the `game/` folder with any static server
and open it in desktop Chrome:

```sh
cd game && python3 -m http.server 8000
# open http://localhost:8000/
```

Opening `game/index.html` directly from disk also works (classic scripts,
system fonts, everything local).

## Layout

- `game/index.html` — page shell
- `game/src/world.js` — terrain height, biomes, scenery, rings
- `game/src/flight.js` — flight model
- `game/src/render.js` — software 3D renderer (Canvas 2D, painter-sorted)
- `game/src/hud.js` — HUD, gauges, minimap, menu/end screens
- `game/src/missions.js` — ring/landing rules and scoring
- `game/src/audio.js` — synthesized sound
- `game/src/main.js` — input, loop, cameras, screenshot poses
- `main.ts` — entry program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (cover first)

License: MIT (see `LICENSE`).
