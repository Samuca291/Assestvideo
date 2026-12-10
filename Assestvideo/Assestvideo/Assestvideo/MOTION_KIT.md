# AnimationKit — Animações reutilizáveis (6 reusable motions)

Six motions that are **separate from the artwork they move**. An AI assembling a video picks a motion by ID, binds it
to the art of a shot and times it to the narration. They run in the same deterministic engine as the rigs, the scene
kit and the investment sets (Canvas 2D in the player, SVG → PNG / H.264 in the tools). The base kit is untouched: both
rigs, the eight actions, `studio` / `courtyard`, the four props, the four effects and the six investment sets keep their
ids, artwork and playback (their own acceptance reports were re-run and came out byte-identical, see *Verification*).

## Catalog — `Animações reutilizáveis`

| Label (pt-BR) | Motion ID | Filter | Works on | Editable source |
|---|---|---|---|---|
| Olhar que acompanha um alvo | `look_at_target` | Personagens | either rig, on top of any of the 8 actions | `src/kit/motions.js#look_at_target` |
| Pegar e mostrar um objeto | `pick_up_and_show` | Personagens | either rig + a prop with a grip | `src/kit/motions.js#pick_up_and_show` |
| Um detalhe vira a próxima cena | `detail_to_scene` | Transições | a visible detail of this shot → content of the `next` shot | `src/kit/motions.js#detail_to_scene` |
| Percorrer um caminho desenhado | `follow_path` | Movimento | prop, shape, character root | `src/kit/motions.js#follow_path` |
| Uma forma se transforma em outra | `shape_morph` | Transformações | shape item (closed vector contours) | `src/kit/motions.js#shape_morph` |
| Brisa contínua no cenário | `ambient_breeze` | Ambiente | named parts of a set, shape / prop items | `src/kit/motions.js#ambient_breeze` |

All six are **new IDs**: the repository had no equivalent motion registered (the nearest existing pieces are reused,
not replaced: `point` / `listen` gaze maths, the `at: { item, anchor: 'wingTipL' }` held-prop rule, `motion_trail`'s
path convention, `scene_wipe`). In the app (`npm run dev`, tab **Scene kit**) the panel **Animações reutilizáveis**
shows one entry per motion — live preview, pt-BR label, ID, filter — with the filter buttons *Personagens · Transições ·
Movimento · Transformações · Ambiente*. Rig, prop, left/right wing, variant (*outro alvo*) and example scene are
selections inside an entry. The project had no category/tag system for motions, so these five filters are new values
following the investment panel's card + tag convention.

Machine-readable registry: `public/kit/animacoes.json` (id, label, filter, targets, parameters + defaults, timing units,
events, source, preview, thumbnail, examples, shapes, grips, easings) and `public/kit/scene.json` (`motions`,
`catalog["Animações reutilizáveis"]`).

## Files

| What | Path |
|---|---|
| The six motions, shots, validation, registry | `src/kit/motions.js` (re-exported by `src/kit/engine.js`) |
| Example shot configs (source of the JSON files) | `src/kit/motion_examples.js` → `examples/motions/*.json` |
| Compositor hooks (pose mods, held-prop layering, shapes, deform, markers) | `src/kit/scene.js` (`buildScene`, `sceneEvents`, `sceneKitManifest`) |
| Catalog panel in the player | `src/SceneKit.tsx` (panel *Animações reutilizáveis*, `window.openMotion(id, 'rebind')`) |
| Tools | `tools/motion-tools.mjs`, `tools/motion-probe.mjs`, `tools/motion-smoke.mjs` |
| Poster per motion | `public/kit/motions/<id>.thumb.png` |
| Previews, contact sheet, reports | `review/motions/` |

## Timeline format (the existing item format)

A motion is one more item of the shot, next to props, characters and effects:

```json
{ "id": "pegar", "kind": "motion", "motion": "pick_up_and_show", "start": 0.5, "speed": 1,
  "inputs": { "actor": "pico", "prop": "lupa", "hold": 1.2, "then": "place" } }
```

`start` is in seconds on the shot clock (60 FPS), durations are inputs in seconds, positions are scene px
(1920×1080, origin top-left, y ↓), angles are degrees. References (`actor`, `prop`, `target`, `path`, silhouettes,
flexible layers, `source` / `destination`) are stored **on the shot** as item ids / names — never copied into the motion.
A shot config is the investment config plus four optional fields:

```json
{ "scene": "studio", "camera": { "mode": "locked" }, "end": 4.4,
  "actor": [{ "id": "pico", "rig": "pico", "action": "idle", "x": 800, "y": 914, "facing": 12, "z": 12 }],
  "paths": { "name": [{ "x": 0, "y": 0 }, { "x": 100, "y": 50 }] },
  "items": [ /* props · { "kind": "shape", "shape": "paper_sheet" } · effects · motions */ ],
  "envTime": 0,
  "next": { /* the following shot (same format) — required by detail_to_scene */ } }
```

`scene` may be omitted: the shot then has no set and keeps native transparency. Camera stays `locked` unless the shot
asks for `{ "mode": "parallax" }` (existing eased reveal that ends on the locked pose; overlays only after it settles).

```js
import * as K from './src/kit/engine.js';
K.buildShot(cfg, t).list;          // draw list (→ SVG via sceneToSVG); K.drawShot(ctx, cfg, t) for Canvas
K.shotEnd(cfg);  K.shotEvents(cfg);  K.validateShot(cfg);   // END (s), EV (markers), validation messages
K.buildScene(scene, t);            // existing entry: resolves `kind: 'motion'` items too (same code in player + export)
```

Player hooks are unchanged: `seek(t)`, `READY`, `END`, `EV` (now with `pick_up_and_show:contact`, `:release`,
`detail_to_scene:handoff`, `:settled`, `follow_path:arrive`, `ambient_breeze:loop`, …) plus `openMotion(id, variant)`.

## The six motions

**1 · `look_at_target`** — `actor`, `target` (character id → its head · item id / `{ item, anchor }` → follows it while
it moves · `{ x, y }`), `duration`, `release` `neutral | away | hold`, `away`, `awayHold`, `headLag` 0.14 s, `head`
0…1, `neck` 30° (rig limit ±45°). The eyes start on frame 1, the head on frame 13 (delayed + smoothed target samples);
on release the eyes return first. It only blends `gx gy headYaw nod tilt`, so the body action, the mouth and the rig's
blink clock continue. Events: `eyes_lead`, `head_follows`, `turn_away`, `release` / `hold`, `neutral`.

**2 · `pick_up_and_show`** — `actor`, `prop`, `grip` (anchor name or `{x,y}` prop-local; default `GRIPS[prop]`),
`align` `wing | upright | deg`, `layer` `grasp` (wing tip over the prop) `| carry` (prop over the wing), `wing`,
`enter` `reach | held`, `hold`, `then` `keep | place`, `placeAt { x, y, rot }`, `show { e, a }`.
Beats (frames @60): anticipation 7 · **contact 26** · close 6 · lift 30 · hold · place 30 · **release** · back 24.
The wing is solved by IK so its tip is on the grip on the contact and release frames; the prop keeps its world
transform up to contact and from release on. `enter: "held"` starts the next shot with the prop already in the wing.
`magnifier` (grasp, follows the wing) and `storage_box` at scale ≤ 0.45 (carry, upright) are registered grips; any
other prop / grip point is a binding change. Out-of-reach grips are reported by `validateShot` with the reach in px.

**3 · `detail_to_scene`** — `source` and `destination`: `{ surface }` (a set's data surface, follows its depth layer) ·
`{ item, anchor | rect }` (follows the item, even rotated in a wing) · `{ rect }` · `"frame"`; `duration`, `easing`,
`radius`, `thumbnail`, `backdrop` `auto | hold | fade`. Until the handoff the destination content is drawn **on** the
source detail (cover-fit crop), so content, position, crop and scale match by construction; it then expands until the
next shot is in its own framing, where the next shot's clock starts. Events: `handoff`, `settled`.

**4 · `follow_path`** — `target`, `path` (name in the shot's `paths` · ordered points, smoothed like the existing trail
· `{ points, smooth: false }` · `{ d: "M…" }` SVG path), `duration`, `easing` (`linear easeInOut easeIn easeOut smooth
smoother`), `orient`, `orientOffset`, `anchor` (which point of the layer rides the path). Arc-length sampling: both
endpoints exact, constant speed through bends before easing. Events: `depart`, `arrive`.

**5 · `shape_morph`** — `target` (shape item), `from`, `to` (a `SHAPES` id or `{ d, fill, details }`), `duration`,
`easing`, `correspondence` `auto | start`, `bounce`. **Accepted contours:** closed subpaths written with
`M L H V C S Q T Z` (absolute or relative); both silhouettes need the same number of contours, matched in drawing
order. **Rejected with a message:** arcs (`A`), open contours, zero-area contours, different contour counts, unknown
shapes. Both outlines are resampled on the union of their vertices, so frame 0 is the exact source and the last frame
the exact destination; the pivot `(0,0)` of the shape never moves. Events: `morph_start`, `halfway`, `destination_reached`.

**6 · `ambient_breeze`** — `layers: [{ part | item, layer?, anchor, rigid?, strength?, phase?, cycles?, lag?, each? }]`,
`strength` (px at the free end), `cycle` (s), `phase`. Each layer is bent from its anchor side (rail / stem / pole);
the free end moves most. The sway is periodic in `cycle`, so position and speed join exactly. Only the named fills
move: rigid art, text, surfaces and overlays are not touched. It is applied in world space, so it behaves the same
locked or under parallax. The sets' own small secondary motion is not periodic — pass `"envTime": 0` for a closed loop.

## From the command line (inside `Assestvideo/Assestvideo/Assestvideo/`, after `npm install`)

```bash
node tools/motion-tools.mjs export                                     # example JSON, registry, scene.json, posters
node tools/motion-tools.mjs render examples/motions/combined.json      # → review/motions/combined.preview.mp4 (+ .events.json)
node tools/motion-tools.mjs render examples/motions/combined.rebind.json
node tools/motion-tools.mjs render examples/motions/shape_morph.json --t 1.2 --alpha   # still PNG with transparency
node tools/motion-tools.mjs previews                                   # all 14 clips (1920×1080, 60 FPS, libx264 CRF 17, yuv420p)
node tools/motion-tools.mjs checks                                     # → review/motions/motion-report.json
node tools/motion-tools.mjs clipcheck                                  # decoded frames vs seek(t) + single-frame pop detector
node tools/motion-tools.mjs sheet                                      # contact sheet from frames decoded from the clips
node tools/motion-probe.mjs out.png pick_up_and_show@0.9333@640,620,480,270   # direct seek(t) close-ups
node tools/motion-smoke.mjs                                            # headless click-through of the catalog panel
```

`render` prints validation messages and exits with code 2 instead of rendering a broken shot (`--force` overrides).
Combined example: `examples/motions/combined.json` (Pico picks up the magnifier, looks toward it, the lens becomes the
board of the next shot). `combined.rebind.json` is the same sequence with Plum, the storage box and the other set —
only values differ (`rig`, `prop`, placement, `lookAt`, `detail`, `scene`, `next`).

## Verification (this run)

Commands run: `npm install`, `node tools/motion-tools.mjs export | previews | checks | clipcheck | sheet`,
`node tools/motion-tools.mjs render …` (clips, a still, an `--alpha` still, an invalid shot → messages + exit code 2),
`node tools/motion-probe.mjs …`, `node tools/motion-smoke.mjs`, and as regression `node tools/invest-tools.mjs checks`,
`node tools/scene-tools.mjs checks`, `node tools/kit-tools.mjs checks`, `node tools/invest-smoke.mjs`,
`node tools/app-smoke.mjs`, `npx tsc --noEmit -p tsconfig.json`, `npm run build`.

| Check (`review/motions/motion-report.json`) | Result |
|---|---|
| Catalog: 6 entries, registry file, sources exist, 14 example configs valid, reopened from disk, existing loader `buildScene(investScene(cfg))` | PASS |
| seek == play-through == backward scrub, full draw list, all 14 configs | PASS |
| `look_at_target` — Pico (speaker, then a moving box) / Plum (magnifier lens on an SVG path, release `away`) | eyes start on frame 1, head on frame 13; head yaw ≤ 30°; body-action channels differ by 0; closed lids at the blink: 2 with and 2 without the motion; residual after release 0; head speed ≤ 4.7 / 5.8 °/frame |
| `pick_up_and_show` — Pico + magnifier (grasp) / Plum + storage box (carry), also inside both combined shots | contact IK error 0.000 px; prop step into contact 0 px; grip-to-tip during the hold 0 px; lifted 46.9 / 12.9 px; release error vs target 0 px, prop identical on the frames after; draw order body < prop < front wing (grasp), prop after the wing (carry); `enter: "held"` starts attached and places back |
| `detail_to_scene` — factory panel → board, page → document, both combined shots | position error at the handoff 0 px, scale = cover-fit; mean frame difference across the handoff 0.002–0.046 / 255 (no larger than the next ordinary frame step); frame at `settled` == next shot at t = 0, and stays equal after |
| `follow_path` — ordered points with two objects, SVG path + orient, SVG path + `lens` anchor | start / end error 0 px; speed spread with linear easing 0.05–0.32 %; no speed jump with easing |
| `shape_morph` — sheet → envelope, coin → house | exact source on the first frame, exact destination on the last and after; pivot unchanged; 52 / 110 interpolated vertices; four incompatible inputs each return a message |
| `ambient_breeze` — locked (`investor_home`) / with parallax (`property_block` + a flag item) | position join error ≤ 1.2e-13 px, speed join error ≤ 1.2e-13 px/frame; 15 / 40 flexible fills move, 0 rigid fills move; text and surface labels identical; max step 0.43 / 1.36 px per frame |
| Native transparency (shot without a set) | corner alpha 0, art alpha 255, layer order kept |

* Encoded clips (`clipcheck` → `review/motions/clips-report.json`): 14 clips, decoded frame count == expected, four
  decoded frames per clip compared with direct `seek(t)` renders, single-frame pop detector over every frame.
* Catalog panel (`motion-smoke` → `review/motions/app-smoke.json`, jsdom): six cards with a live preview, the five
  filters return the documented ids, `openMotion`, the combined sequence markers, reopening `factory_floor` and then a motion.
* Regression: the invest, scene-kit and rig acceptance reports were regenerated and are byte-identical to the
  committed ones; `invest-smoke` and `app-smoke` pass with 0 errors.
* Looked at: `review/motions/probe-1.png`, `probe-2.png`, `probe-closeups.png` (direct seek renders) and
  `review/motions/contact-sheet.png` (frames decoded from the encoded clips).

## Known limits

* Not opened in a real browser (no Chromium here): the panel was exercised headlessly in jsdom with an instrumented
  canvas; pixel output of the Canvas path is therefore unverified. All renders come from the SVG path of the same engine.
* No reference video was present in the checkout; timing follows the written brief and the linked movement references.
* SVG arcs (`A`) are not parsed for paths or silhouettes. Curves are flattened to 16 segments per Bézier.
* The breeze bends path points (long straight edges are subdivided); it does not simulate cloth.
* `pick_up_and_show` reaches with one wing from a standing pose: reach is 0.5–1 wing length from the shoulder
  (Pico ≈ 41–82 px, Plum ≈ 29–58 px at scale 1). Walk the actor into range first.
* The preview clips have no audio; narration, lip-sync and sound design belong to future films.
