# AnimationKit — Scene kit (2 environments · 4 props · 4 effects)

Layered sets, movable props and playable effects for the existing rigs **Pico** (lead) and **Plum** (supporting).
Everything is procedural flat-vector art drawn by the same deterministic engine as the characters
(Canvas 2D in the browser, SVG → PNG/video in the tools). The rigs, their artwork and their eight actions are untouched.

## Launch

```bash
npm install                        # once (free dev tools: @resvg/resvg-js, ffmpeg-static, jsdom)
npm run dev                        # playback example → http://localhost:5173  (opens on the "Scene kit" tab)
npm run build                      # dist/index.html (single file) + dist/kit/*
node tools/scene-tools.mjs export  # layered SVG + RGBA PNG + scene.json → public/kit/
node tools/scene-tools.mjs review  # contact sheets + light/dark composites → review/scene/
node tools/scene-tools.mjs checks  # numeric / pixel acceptance checks → review/scene/scene-report.json
node tools/scene-tools.mjs alpha   # VP9+alpha clip per effect → public/kit/effects/*.webm
node tools/scene-tools.mjs preview # 1920×1080 60 FPS H.264 review clips → review/scene/*-review.mp4
node tools/scene-tools.mjs motion  # frame-to-frame profile of the encoded clips (single-frame pop detector)
```

## File locations

| What | Editable source | Exports (importable artwork / clips) |
|---|---|---|
| Environments `studio`, `courtyard` | `src/kit/environments.js` | `public/kit/environments/<env>.<background\|midground\|foreground>.layered.svg` + `.png` (RGBA; foreground is a cut-out) |
| Props `workbench`, `display_board`, `storage_box`, `magnifier` | `src/kit/props.js` | `public/kit/props/<prop>.layered.svg` + `.png` (RGBA), `storage_box.open.*` |
| Effects `focus_ring`, `motion_trail`, `impact_puff`, `scene_wipe` | `src/kit/effects.js` (animation modules) | `public/kit/effects/<effect>.webm` (VP9 + alpha, 1920×1080, 60 FPS) |
| Compositor, camera, motion helpers, shared example scene | `src/kit/scene.js` (re-exported by `src/kit/engine.js`) | `public/kit/scene.json` (all ids, anchors, states, timings) |
| Vector pen / gradients / live text | `src/kit/draw.js`, `src/kit/render.js` | — |
| Playback example (also the review tool) | `src/SceneKit.tsx` (tab inside `src/App.tsx`) | — |
| Tools and review renders | `tools/scene-tools.mjs` | `review/scene/` |

The layered SVGs open in Inkscape with one layer per element (`shelf`, `window`, `door`, `top`, `lid`, …) and keep the
common origin through their `viewBox`. As for the rigs, edits made in an SVG editor are not read back: change the
parameters in the `.js` sources and re-run `export`.

## Coordinate space

* **Scene px**: 1920×1080 composition, origin top-left, x → right, y ↓ — the same space the rigs use. All three
  layers of an environment share this origin. Positions, targets, paths and contact points are scene px.
* **Prop-local**: character units (1 unit = 1 px at scale 1, same scale as the rigs), origin = floor anchor
  (grip anchor for the magnifier). Anchors are stored prop-local and follow the prop when it moves, rotates or scales.
* **Camera / parallax**: `screen = (world − camera·parallax − (960,540))·zoom + (960,540)`.
* **Time**: 60 FPS; effect cue times are seconds from the effect start (`start`, then `speed`).
* **Stack** (back → front): `background` · slot `back` · `midground` · slot `action` · `foreground` · slot `front` ·
  slot `overlay`. Inside a slot items sort by `z` (lower = further back).

## Environments

| id | layers (order, parallax) | ground line | floor band | camera travel | art extent |
|---|---|---|---|---|---|
| `studio` (cool) | 0 `background` ×0.82 wall, pipes, shelves, window · 1 `midground` ×1 floor · 2 `foreground` ×1.3 doorframe (removable) | y = 880 | 820–1000 | x ±240, y ±60, zoom 1–1.3 | x −520…2440, y −200…1280 |
| `courtyard` (warm) | 0 `background` ×0.3 sky, sun, clouds, skyline · 1 `midground` ×1 wall, tree, lamp, level path · 2 `foreground` ×1.3 branch + railing (removable) | y = 880 | 836–944 | x ±240, y ±60, zoom 1–1.3 | x −520…2480, y −200…1290 |

Each environment also lists `zones.presentation` (clear area for two characters), `zones.boardWall` (blank wall /
sky behind the board) and `slots` (default positions for bench, board, box, lead, support). The bench and the board
are props, not part of the set: hide or move them and nothing is missing underneath.

## Props

| id | parts (back → front) | anchors (prop-local) | states |
|---|---|---|---|
| `workbench` | `legs` · `panel` · `top` · [slot `surface`] | `floor` (0,0) · `surface` x −250…250 at y −114 · `occlusionTop` y −124 | — |
| `display_board` | `stand` · `frame` · `surface` · [slot `content`] | `floor` (0,0) · `content` rect x −192, y −432, 384 × 234 · `center` (0,−315) | delivered blank; `content: [...]` |
| `storage_box` | `back` (interior) · [slot `interior`] · `front` (rim) · `lid` | `floor` (0,0) · `lidPivot` (−126,−80) · `interior` (0,−24) · `rimTop` y −86 | `open` 0 (closed) … 1 (open), lid angle = −105° × open |
| `magnifier` | `handle` · `frame` · `lens` (15 % tint) | `grip` (0,0) · `lens` (0,−100) r 37.5 · `butt` (0,49) | presets `rest` (lying on a surface), `stow` (inside the box) |

## Effects (defaults at 60 FPS)

| id | mode | frames | inputs | event markers (s from effect start) |
|---|---|---|---|---|
| `focus_ring` | loop | 72 per pulse (60–90) | `target`, `radius`, `color`, `period`, `opacity` | `pulse_start` 0 · `pulse_peak` 0.3 · `loop` 1.2 |
| `motion_trail` | one-shot | 32 (24–40) | `path` (scene px points), `color`, `width`, `length`, `frames` | `depart` 0 · `arrive` 0.383 · `clear` 0.533 |
| `impact_puff` | one-shot | 18 + 12 × intensity (24 at 0.5) | `point`, `intensity` 0…1, `color`, `seed` | `contact` 0 · `peak` 0.12 · `clear` 0.4 |
| `scene_wipe` | one-shot | 42 (36–48) | `direction` ltr \| rtl, `shape` chevron \| slant \| round \| flat, `depth`, `color`, `frames` | `start` 0 · `covered` 0.317 · `uncover` 0.383 · `end` 0.7 |

`trailPoint(inputs, t)` returns the moving point of the trail so any object can ride the same path;
`wipeCovered(inputs)` returns the fully opaque window `[t0, t1]` in which the scene can be swapped invisibly.
`focus_ring` draws nothing inside 0.66 × radius, so the subject stays readable.

## Public playback entry

```js
import { buildScene, drawScene, sceneEvents, anchorPoint, wipeCovered, trailPoint, BOARD_CONTENT } from './src/kit/engine.js';

const scene = {
  env: 'studio', camera: { x: 0, y: 0, zoom: 1 }, hide: [],            // hide: ['foreground'] removes the doorframe
  items: [
    { id: 'board', kind: 'prop', prop: 'display_board', x: 1320, y: 862, scale: 1, z: 2, content: BOARD_CONTENT.lens },
    { id: 'pico',  kind: 'character', rig: 'pico', action: 'explain', x: 620, y: 870, z: 9 },      // behind the bench
    { id: 'bench', kind: 'prop', prop: 'workbench', x: 760, y: 884, z: 10 },
    { id: 'plum',  kind: 'character', rig: 'plum', action: 'listen', x: 1080, y: 914, facing: -25, z: 11 }, // in front
    { id: 'box',   kind: 'prop', prop: 'storage_box', x: 385, y: 925, z: 14, state: { open: 0.6 } },
    { id: 'mag',   kind: 'prop', prop: 'magnifier', at: { item: 'bench', anchor: 'surface', u: 0.62, preset: 'rest' } },
    { id: 'ring',  kind: 'effect', effect: 'focus_ring', start: 0.5, speed: 1, inputs: { target: { x: 1320, y: 547 }, radius: 150 } },
  ],
};
drawScene(ctx, scene, t);            // Canvas 2D; buildScene(scene, t).list is the same frame as a draw list (SVG via listToSVG)
sceneEvents(scene);                  // markers on the scene clock: start + local / speed
```

* **Behind / in front**: change `z` (or the slot). A character with a lower `z` than the bench is covered by its panel.
* **Inside the box**: `at: { item: 'box', anchor: 'interior', preset: 'stow' }` draws between `back` and `front`.
* **On a wing**: `at: { item: 'pico', anchor: 'wingTipL' }` puts the grip on the rig's existing wing-tip pivot.
* **Board content**: items in content coordinates (`text`, `rect`, `circle`, `ellipse`, `ring`, `line`, `poly`); they
  inherit the board matrix, so they stay aligned when the board moves or scales. Text is live, never baked.
* Helpers: `layerMatrix`, `cameraAt`, `placeMatrix`, `lidMotion`, `lidAngle`, `squashStretch`, `landSquash`, `entrance`.

### Moving the same prop and effect between the two sets

```js
const bench = { id: 'bench', kind: 'prop', prop: 'workbench', scale: 1, z: 10 };
const ring  = { id: 'ring', kind: 'effect', effect: 'focus_ring', inputs: { radius: 120, color: '#FFD244' } };
const inSet = (env) => { const s = ENVIRONMENTS[env].slots.workbench;
  return { env, items: [{ ...bench, x: s.x, y: s.y }, { ...ring, inputs: { ...ring.inputs, target: { x: s.x, y: s.y - 114 } } }] }; };
drawScene(ctx, inSet('studio'), t);      // same artwork, same keyframes …
drawScene(ctx, inSet('courtyard'), t);   // … only `env` and the position change
```

## Playback example (`npm run dev`, tab **Scene kit**)

Environment and layer toggles, camera sliders with *limit* buttons, prop placement (x, y, scale, z, click-to-move),
lid slider, magnifier location (bench / box / Pico's wing / floor / ride the trail), board content (blank, two
diagrams, corner fixture, live text), each character behind / in front of the bench with any of the 8 actions,
effect selection with inputs, **speed**, *Trigger*, a **scrub** bar with ◆ markers, and light / dark / checkerboard
views for the transparent elements. Hooks: `window.seek(t)`, `READY`, `END`, `EV`. Guides and labels are overlays
drawn after the art and are never part of a layer, prop or effect.

## Verification (this run)

Commands run: `node tools/scene-tools.mjs export | review | checks | alpha | preview`, `node tools/kit-tools.mjs checks`,
`node tools/kit-tools.mjs export`, `node tools/app-smoke.mjs`, `npm run build`. Numbers: `review/scene/scene-report.json`.

| Check | Result |
|---|---|
| Both sets at all camera limits (8 poses + rest, 2 times each): background alone and full set | every pixel opaque, no exposed edge |
| Foreground cut-outs, props and effects rendered alone | real transparency (alpha 0 around the art) |
| seek(t) = play-through(t) = backward scrub, 4 effects × 2 sets (full draw list) | identical |
| Pico and Plum behind / in front of the bench, both sets | behind: 0 changed pixels inside the front panel; in front: body over the panel |
| Magnifier on the bench | lowest pixel on the surface line (≤ 1.6 px) |
| Magnifier in the box, lid at 0 / 0.25 / 0.5 / 0.75 / 1 | 0 pixels visible when closed; never visible below the rim |
| Board content at scale 0.7 / 1 / 1.4, two contents | corner error < 0.01 px; empty when no content is passed |
| `focus_ring` over 3 joins | identical frames at the join; join step ≤ largest in-loop step; centre alpha 0 |
| `motion_trail` scrubbed both ways | identical; empty at start and after arrival |
| `impact_puff` 0.15 vs 1.0 | 20 vs 30 frames, more and wider blobs; fully faded |
| `scene_wipe` ltr / rtl × chevron / slant | transparent at start and end; every pixel opaque on frames 13–29 (single colour on 19–23, `covered` at 19); swapping sets at `covered` changes 0 pixels |
| Original rigs | `kit-tools.mjs checks` all PASS; re-export is byte-identical to the committed character files |
| Foreground cut-outs at every limit pose | doorframe, branch and railing all run off the frame (no loose end) |
| Magnifier on Pico's `wingTipL` control (idle, point, explain, surprise) | rendered (`review/scene/held-magnifier.png`): grip follows the wing, scene visible through the lens |
| Same bench + ring moved from `studio` to `courtyard` (the snippet above) | draw lists identical relative to the slot |
| Playback example, headless (jsdom) | 8 set × effect combinations and the controls draw, re-seek identical, 16 rig × action + 9 sequences + sheets still pass, 0 errors |
| Clips | 2 × 444 frames, 7.40 s, H.264 High, yuv420p, 1920×1080, 60 fps; effect WebMs decode to 72 / 33 / 25 / 43 frames with real alpha |
| Motion profile of the encoded clips (`motion`) | 444 frames decoded per clip; no single-frame jump outside the wipe (a first pass found the ring being cut out at frame 349; it now fades in and out) |

Looked at: both 20-frame contact sheets, the light / dark composites and frame strips cut from the encoded clips
(camera pan, lid + flight + puffs, wipe). The H.264 clips are opaque review previews; the transparent deliverables
are the modules, the RGBA PNG / SVG files and the VP9+alpha clips.

## Limitations

* No reference video was available: the style follows the written analysis and the existing rigs, not footage I watched.
* The example app was exercised headlessly (jsdom, instrumented canvas), not in a real browser: Chromium, Playwright,
  Python/Pillow/OpenCV and a system FFmpeg are not installed here. Pixels were verified through the SVG → resvg path
  that shares the same draw lists. No chroma-key cut-out pipeline was needed because all art is vector with native alpha.
* Artwork is generated at vector resolution (any size); exports are 1× (environments) and 2× (props), not 3840×2160 plates.
* The box lid rotates in the screen plane around a side hinge (2D cut-out); the lens tints but does not magnify.
* Clips were inspected as frame strips, not watched in real time; no audio is part of this kit.

## Cenários › Investimentos

The six investment environments reuse this compositor. Additions that also apply to the base kit: a layer may declare `stage` (`background` | `midground` | `foreground`; default = its id, so `studio` and `courtyard` draw exactly as before), a scene may carry `surfaces` (content that follows a layer) and `overlay` (screen space), and `ALL_ENV_IDS` lists every set while `ENV_IDS` stays `['studio', 'courtyard']`. Details: [INVEST_KIT.md](./INVEST_KIT.md).
