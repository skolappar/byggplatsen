# Kottens byggplats

A building game with real physics for Skolappar, ages about 5–10 (FK–2 and 3–6). Children build
bridges, towers, vehicles and houses from planks, blocks, triangles, an arch, wheels, a rope, a spring,
bolts and decorations – and press **Testa!**: a truck drives across the bridge, the wind blows and the
ground shakes around the tower, the vehicle rolls down the hill, the rain falls on the house.

Plain HTML, CSS and JavaScript, no build step. Open `index.html` through any static web server.

## Missions
Four missions with four levels each; every level teaches one idea, and the first of each mission is
nearly built (a dashed outline shows where the last part goes).

| Mission | Levels and the idea |
| --- | --- |
| Bron (a truck crosses) | a plank resting on both edges · a pillar in the middle · triangles under the bridge (fackverk) · the arch carries |
| Tornet (reach the bird's nest) | one more block · a wide base stands in the wind · bolts hold it together when the ground shakes · a tall truss of planks |
| Fordonet (roll to the finish) | a wheel turns round its bolt · build a car · a rim keeps the hedgehog on · three wheels cross the pit |
| Huset (keep the animals dry) | a roof · walls and roof · a wall against slanting rain · bolts in an earthquake |

**Fritt bygge**: every part, a meadow and a river, test switches (truck, wind, shake, rain).
**Mina byggen**: saved builds with a picture, on this device only (`localStorage`).

When a test fails the part that gave way glows, Kotten says what happened and gives a hint; after two
tries see-through parts show a build that works. Failing costs nothing – **Bygg om** keeps the build.
Stars (3 for using no more parts than needed) are a bonus and never required.

## Lgr22 (`curriculum.json`)
- TK.1-3.2.3 – Material för konstruktionsarbete … och hur materialen benämns och kan sammanfogas.
- TK.1-3.3.2 – Egna konstruktioner där man använder enkla mekanismer.
- TK.4-6.2.5 – Hur hållfasta och stabila konstruktioner är uppbyggda, till exempel skal, armering och fackverk.
- TK.4-6.3.2 – Egna konstruktioner där man använder mekanismer … samt hållfasta och stabila strukturer.

## Files
- `index.html`, `style.css`, `app.js` – screens, Kotten's voice, progress, saved builds, play events
- `build.js` – the building screen: canvas, box of parts, drag, rotate (handle, two-finger twist, R and
  arrow keys), bolts, bin, undo, the test loop and its effects
- `sim.js` – the physics test (matter-js, fixed 1/60 s step, no randomness: a build that passed passes again)
- `parts.js` – the parts' shapes, shared by editor, physics and drawing · `draw.js` – drawing
- `levels.js` – missions, levels, their solutions (the ghost) and bad builds (the checks)
- `sound.js` – sounds made with Web Audio (hammer, click, creak, splash, honk, crash, cheer, rain)
- `ljud/` – Kotten's recorded lines (`lines.json`, voice OmniVoice, CC BY-NC)
- `bilder/` – Kotten (official, from skolappar.org/kotten/) and Shipholm illustrations
- `vendor/matter.min.js` – matter-js 0.20.0, MIT licence in `vendor/matter-js-LICENSE.txt`

## Play events
`round_start` when a level opens (and when a free build is tested), `level` with the level number
(1–16), `round_done` with a percent when a level is passed (100 at the first test, 20 less for each
failed test, at least 40), `hint` for each failed test, `sound_off`.
