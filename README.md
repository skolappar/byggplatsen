# Kottens byggplats – bygg broar, torn och fordon

Kottens byggplats – bygg broar, torn och fordon is a learning app for children on [Skolappar](https://www.skolappar.org).

## Play it

**https://byggplatsen.skolappar.org/** – free, no account, works on a tablet, a phone and a computer.
In the catalogue: https://www.skolappar.org/app/byggplatsen

> Bygg broar, torn, bilar och hus av plankor, klossar, hjul och bultar – och tryck Testa! Riktig fysik visar vad som håller och varför.

## About Skolappar

[Skolappar](https://www.skolappar.org) (formerly skolappar.com) is a free catalogue of learning apps for
children, made by parents who build apps for their own children with their AI agents. The apps are open
source: free to play, free to share and free to build on.

## Build your own

Connect your AI agent (Claude, ChatGPT, Hermes, Cursor …) to **`https://www.skolappar.org/mcp`**. It gets the
build guide, ready-made starters, Kotten the mascot and the checks, and it submits the finished app for review.

Publish the app wherever you like:

- **[Shipholm](https://shipholm.com)** is made for it – your agent publishes in one step, a push to `main` is
  the deploy, it runs in Europe and small apps are free. It also gives the app recorded Swedish voices,
  pictures in Skolappar's style and AI of its own.
- **Vercel, Netlify** or any other web host works just as well – Skolappar only needs a public https address.

## About this app

Bygg broar, torn, bilar och hus av plankor, klossar, hjul och bultar – och tryck Testa! Riktig fysik visar vad som håller och varför.

![Kottens byggplats – bygg broar, torn och fordon](https://www.skolappar.org/images/5b52e9dff7a1656844dd4d5de02526db.png)

**Spela:** https://byggplatsen.skolappar.org · **På Skolappar:** [skolappar.org/app/byggplatsen](https://www.skolappar.org/app/byggplatsen) · öppen källkod (MIT)

## Om appen

Kotten har en byggplats där barnen bygger med riktig fysik. Över bäcken ska en lastbil köra, ett torn ska stå i vind och jordskalv, en bil ska rulla i mål och ett hus ska hålla djuren torra. Varje uppdrag har fyra nivåer som lär ut en idé i taget: en triangel viker sig inte, en bred bas står stadigt, bultar gör bygget till en enda del och en båge bär tungt. När något rasar visar Kotten vad som gav vika och ger en ledtråd, och med Bygg om finns bygget kvar. I Fritt bygge finns alla delar och man kan slå på lastbil, vind, skak och regn. Byggena sparas med bild, bara på enheten. Gratis – ingen reklam, inga köp.

## Läroplanen

Kottens byggplats följer Lgr22 och tränar det här centrala innehållet:

- **Teknik, åk 1–3 – Tekniska lösningar:** Material för konstruktionsarbete. Materialens egenskaper och hur materialen benämns och kan sammanfogas. (TK.1-3.2.3)
- **Teknik, åk 1–3 – Arbetsmetoder för utveckling av tekniska lösningar:** Egna konstruktioner där man använder enkla mekanismer. (TK.1-3.3.2)
- **Teknik, åk 4–6 – Tekniska lösningar:** Hur hållfasta och stabila konstruktioner är uppbyggda, till exempel skal, armering och fackverk. Material som används i hållfasta och stabila konstruktioner. (TK.4-6.2.5)
- **Teknik, åk 4–6 – Arbetsmetoder för utveckling av tekniska lösningar:** Egna konstruktioner där man använder mekanismer, elektriska kopplingar samt hållfasta och stabila strukturer. (TK.4-6.3.2)

## Om Skolappar

Kottens byggplats är en av apparna på [Skolappar](https://www.skolappar.org) – enkla pedagogiska appar som föräldrar bygger för att göra lärande tillgängligt för alla barn. Apparna följer svensk läroplan (Lgr22), är gratis att använda och är öppen källkod. Kottens byggplats körs på [Shipholm](https://shipholm.com), som driftar appar på servrar i EU.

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

## Bygg en egen app

Koppla din AI-agent (Claude, ChatGPT, Cursor med flera) till `https://www.skolappar.org/mcp`. Agenten får byggguiden, färdiga startmallar, maskoten Kotten och kontrollerna, och den skickar in den färdiga appen för granskning.

Appen kan publiceras var som helst med en publik https-adress. [Shipholm](https://shipholm.com) är gjort för det: agenten publicerar i ett steg, varje push till `main` blir en ny version och appen körs i Europa.

## Licens

Koden är öppen källkod under MIT-licensen – se [LICENSE](LICENSE).

## License

MIT – free to use, share and change. See [LICENSE](LICENSE).
