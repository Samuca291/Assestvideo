# AnimationKit — Cenários › Investimentos (6 layered environments)

Six evergreen illustrated sets for a pt-BR channel about money and investing. They are drawn by the same deterministic
engine as the rigs and the scene kit (Canvas 2D in the player, SVG → PNG / H.264 in the tools), registered in the same
`ENVIRONMENTS` table and opened by ID through the same loader (`buildScene`). The base kit (`studio`, `courtyard`, the
four props, the four effects, both rigs and their eight actions) is untouched and keeps its ids, artwork and playback.

No text, price, ticker, yield or brand mark is baked into the art. Changing information goes on a **surface** (follows
its shelf / screen / sign under camera and parallax) or on the **screen overlay** (fixed to the frame).

## Catalog

| Label (pt-BR) | Scene ID | Tags | Layers back → front (parallax) | Surfaces (blank in the art) | Camera |
|---|---|---|---|---|---|
| Casa do investidor | `investor_home` | aportes, orçamento, reserva de emergência | `background` 0.3 · `room` 0.8 · `midground` 1 · `foreground` 1.3 | `laptop_screen`, `wall_calendar` | locked for the desk and documents |
| Sala de mercado e tesouraria | `market_room` | renda fixa, juros, títulos, ações | `background` 0.25 · `room` 0.7 · `midground` 1 · `foreground` 1.3 | `main_display` | locked for screens and rate comparisons |
| Supermercado de bairro | `neighborhood_grocery` | inflação, preços, poder de compra, retorno real | `background` 0.5 · `midground` 1 · `foreground` 1.35 | `price_label_a`, `price_label_b` | short aisle reveal, then lock on the shelf |
| Quarteirão imobiliário | `property_block` | aluguéis, vacância, fundos imobiliários | `background` 0.15 · `skyline` 0.5 · `midground` 1 · `foreground` 1.35 | `shop_sign`, `vacant_sign`, `shutter_notice` | gentle lateral reveal along the façades |
| Fábrica em operação | `factory_floor` | ações, custos, lucros, dividendos, reinvestimento | `background` 0.6 · `midground` 1 · `foreground` 1.3 | `station_panel_1`, `station_panel_2`, `production_board` | brief lateral reveal along production, then hold |
| Porto de cargas | `cargo_port` | câmbio, exportadoras, comércio exterior | `background` 0.12 · `horizon` 0.4 · `midground` 1 · `foreground` 1.35 | `container_panel`, `quay_sign` | gentle reveal from the quay toward the ship |

All six are new IDs; no existing location was equivalent, so nothing was remapped (`studio` and `courtyard` remain as they were).
In the app (`npm run dev`, tab **Scene kit**) the panel **Cenários › Investimentos** lists them with a thumbnail rendered
from the finished art, the pt-BR label, the ID and searchable tags (accent-insensitive).

## Files

| What | Path |
|---|---|
| Editable source (all six sets) | `src/kit/invest_environments.js` (registered by `src/kit/environments.js`) |
| Loader, camera, surfaces, overlay, config → scene | `src/kit/scene.js` (`buildScene`, `investScene`, `revealCamera`, `revealEnd`, `investCatalog`) |
| Ordered layer files (shared origin) | `public/kit/environments/<id>.<layer>.layered.svg` + `.png` (RGBA, 2760×1360, offset −420, −140) |
| Clean still 1920×1080 / thumbnail 480×270 | `public/kit/environments/<id>.still.png` · `<id>.thumb.png` |
| Aligned layered SVG of the reference pose | `public/kit/environments/<id>.layered.svg` (1920×1080, one group per depth plane) |
| Machine-readable registry | `public/kit/investimentos.json` (catalog) and `public/kit/scene.json` (`environments.<id>`, `catalog`) |
| Tool | `tools/invest-tools.mjs` |
| Example configs + illustrative figures | `examples/invest/*.json` |
| Review renders, contact sheets, reports | `review/invest/` |

Each registry record lists: `still`, `thumbnail`, `layers[]` (order, stage, parallax = relative depth, svg, png, offset),
`origin`, `groundY`, `presenter`, `surfaces`, `overlaySafe`, `camera.limits` (tested), `camera.parallax.keys` and
`camera.locked` (the default).

### Using the layers outside the player

Every layer PNG / SVG covers the same world rectangle `x −420…2340, y −140…1220`. Place each one at offset
`(−420, −140)` in a 1920×1080 composition, in the listed order → that is exactly the clean still. For a camera move,
translate layer `i` by `−camera.x × parallax_i` (and `−camera.y × parallax_i`); stay inside `camera.limits`
(x ±110…150, y ±20, zoom 1–1.08) and no edge is exposed. Middle and foreground files keep real transparency; the back
plates are complete behind everything that occludes them.

## Stack, planes, camera

```
stage background layers · slot back · stage midground · slot action · stage foreground · slot front · slot overlay · screen overlay
screen = (world − camera·parallax − (960,540))·zoom + (960,540)
```

* The floor, an actor's feet and its contact shadow are all on the action plane (parallax 1): they never slide apart.
* A surface is drawn right after its layer with that layer's matrix, so a label tracks its monitor / shelf / sign.
* `overlay` is screen space: it does not move with the camera. Subtitles and charts belong there.
* **Locked** is the default for every scene: camera `(0, 0, zoom 1)`, zero movement — required whenever prices,
  rates, dates or graph labels are on screen.
* **Subtle parallax** is optional per shot: `revealCamera(id, t, strength)` evaluates the set's single eased path
  (`reveal` keys, cubic ease-in-out), scaled by `strength` 0…1, and **always ends at the locked pose**. `strength: 0`
  is identical to locked. `investScene` never lets the screen overlay start before `revealEnd(id)`.

## From code

```js
import { buildScene, drawScene, investScene, sceneEvents, revealCamera, revealEnd, investCatalog } from './src/kit/engine.js';

const cfg = {
  scene: 'neighborhood_grocery',                       // catalog ID
  camera: { mode: 'locked' },                          // or { mode: 'parallax', strength: 0.6 }
  actor: { rig: 'pico', action: 'explain' },           // optional existing rig; defaults to the set's presenter spot
  surfaces: { price_label_a: [{ k: 'text', text: 'R$ 20,00', x: 166, y: 49, size: 27, align: 'right', fill: '#180A59' }] },
  overlay: { start: 0.8, items: [/* rect / text / line / circle … in frame px */] },
};
drawScene(ctx, investScene(cfg, t), t);                // Canvas; buildScene(...).list → SVG via listToSVG
sceneEvents(investScene(cfg, 0));                      // camera:locked | camera:reveal_start, camera:settled, reading_hold:start, overlay:in
```

In the browser the player keeps the usual hooks: `seek(t)`, `READY`, `END`, `EV` (now including the camera markers) and
`openScene('<id>', 'locked' | 'parallax', strength)`.

## From the command line (run inside `Assestvideo/`, after `npm install`)

```bash
node tools/invest-tools.mjs export                                              # layers, stills, thumbs, catalog, scene.json
node tools/invest-tools.mjs render examples/invest/investor_home.locked.json    # → review/invest/investor_home.locked.png
node tools/invest-tools.mjs render examples/invest/cargo_port.reveal.json       # → review/invest/cargo_port.reveal.mp4 (+ .events.json)
node tools/invest-tools.mjs render examples/invest/cargo_port.reveal.json --type still --t 1.5 --out review/invest/port-t1.5.png
node tools/invest-tools.mjs render examples/invest/neighborhood_grocery.locked-prices.json
node tools/invest-tools.mjs review --depth                                      # contact sheet + per-scene depth sheets
node tools/invest-tools.mjs checks                                              # → review/invest/invest-report.json
node tools/invest-tools.mjs clips                                               # both example clips + scrub-vs-playback report
```

Smallest working config (`examples/invest/<id>.locked.json` exists for all six):

```json
{ "scene": "cargo_port", "camera": { "mode": "locked" }, "output": { "type": "still", "t": 0, "file": "review/invest/cargo_port.locked.png" } }
```

`output.type` is `still` (PNG, optional `width` e.g. 3840) or `clip` (1920×1080, 60 FPS, H.264 libx264, CRF 17,
yuv420p). `end` is the clip duration in seconds. Figures in `examples/invest/*.json` are **illustrative** and live only
in those files.

## Which shots use parallax

| Scene | Reveal (camera x → 0) | Benefit | Lock for |
|---|---|---|---|
| `cargo_port` | −140, 3.4 s | strongest: bollard and rope pass, quay / ship / horizon / sky separate; ship and quay share one plane so the moored ship never "sails" | exchange-rate figures |
| `property_block` | −150, 3.2 s | trunk passes and uncovers the two shopfronts; roof terraces and far blocks separate | rents, vacancy numbers, sign text |
| `factory_floor` | −150, 3.0 s | rail passes, route reads from receiving to dispatch against the back wall | cost / margin breakdowns |
| `neighborhood_grocery` | +150, 2.4 s | crate uncovers the shelf, far checkout drifts behind | any price comparison |
| `investor_home`, `market_room` | ±90…100, 2.6 s | minor (window view / city through the glass) | default: keep locked |

## Acceptance checks (`checks` → `review/invest/invest-report.json`)

Per scene: opaque coverage at every camera limit (full set, foreground removed, background stage only, base plate only);
real transparency on middle and foreground; clean still vs engine at zero strength and vs the exported layer PNGs at
their offsets; shift order near > middle > far; actor and contact shadow shift = floor plane shift; surface label error
under camera / zoom; screen overlay fixed; nothing drawn on surfaces by default; an existing rig behind the foreground
element is covered; reveal starts and stops with near-zero step, ends exactly at rest, overlay never before the settle;
seek = playback = backward scrub; files listed in the registry exist. `clips` additionally compares frames decoded from
the encoded clip with direct `seek(t)` renders and looks for single-frame pops.
