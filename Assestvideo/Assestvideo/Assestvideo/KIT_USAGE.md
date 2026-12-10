# AnimationKit — Pico & Plum (reusable character assets)

Two original geometric bird rigs (lead **Pico**, supporting **Plum**) and eight shared actions,
rendered by one deterministic motion engine (Canvas 2D in the browser, SVG for export and review).

> **Scene kit** (environments, props, effects): see [SCENE_KIT.md](./SCENE_KIT.md). The playback example now opens on the
> *Scene kit* tab; the character tools below are unchanged behind *Action player*, *Review sequences* and *Model & contact sheets*.

## Launch

```bash
npm install          # once; installs the free dev tools (@resvg/resvg-js, ffmpeg-static, jsdom)
npm run dev          # playback example → http://localhost:5173   (launch command; not run here: no browser)
npm run build        # → dist/index.html (single file) + dist/kit/*; serve with: npx vite preview
```

Commands actually run in this environment:

```bash
npm install -D @resvg/resvg-js@2.6.2 ffmpeg-static@5.2.0 jsdom@25.0.1
node tools/kit-tools.mjs export   # layered SVG parts, model sheets, rig/action JSON → public/kit/
node tools/kit-tools.mjs review   # contact sheets, light/dark composites, alpha PNGs, review-events.json → review/
node tools/kit-tools.mjs checks   # numeric acceptance checks → review/report.json
node tools/kit-tools.mjs preview  # 1920×1080 60 FPS H.264 review clips → review/*.mp4
node tools/kit-tools.mjs alpha    # VP9+alpha WebM for 8 actions × 2 rigs → review/alpha/
node tools/app-smoke.mjs          # headless (jsdom) click-through of the playback example → review/app-smoke.json
npx tsc --noEmit -p tsconfig.json
npm run build
```

## File locations

| What | Where |
|---|---|
| Character sources (editable proportions, colours, pivots, markings, per-rig style) | `src/kit/characters.js` |
| Rig (pseudo-3D cut-out: parts, pivots, depth order, blink clock) | `src/kit/rig.js` |
| The eight actions (one definition each, per-rig tuning via `ch.style`) | `src/kit/actions.js` |
| Public playback entry + sequencer + review fixtures | `src/kit/engine.js` |
| Canvas / SVG renderers | `src/kit/render.js`, maths & paths `src/kit/core.js` |
| Model sheet / contact sheet scenes | `src/kit/sheets.js` |
| Playback example (also the review tool) | `src/App.tsx` |
| Layered, editable SVG per view (Inkscape layers: wing.L, leg.R, body, head, beak…; one layer per part, exported with `crisp`) | `public/kit/characters/{pico,plum}.{front,3q,side,back}.layered.svg` |
| Rig description (controls, bind pose, bind pivots, full definition) | `public/kit/characters/{pico,plum}.rig.json` |
| Action metadata (ids, frames, modes, entry/exit, inputs, events, visemes, fixture) | `public/kit/actions.json` |
| Model sheets (standalone, independent of the app) | `public/kit/sheets/{pico,plum}-model-sheet.{svg,png}` |
| Review renders + reports | `review/` (contact sheets, composites, alpha PNGs, `*.mp4`, frame strips, `report.json`, `review-events.json`, `app-smoke.json`, `MANIFEST.txt`); transparent motion `review/alpha/*.webm` |

## Spaces and conventions

* **Scene space** (targets, root placement): px of a 1920×1080 composition, origin top-left, x → right, y ↓.
* **Character space**: units ≈ px at scale 1; root `(0,0)` is on the ground between the feet.
* **Facing / yaw** (deg): `0` front, `+75` right, `-75` left, `±40` three-quarter, `180` back. Turning is a
  continuous yaw: no drawing is ever mirrored, so the pink band stays on Pico's LEFT wing and the yellow
  patch on Plum's RIGHT eye.
* **Cue times** are seconds relative to the clip start. 60 FPS everywhere.

## Public playback entry

```js
import { evaluate, drawCharacter, buildCharacter, evaluateSequence } from './src/kit/engine.js';

// draw Pico pointing at a scene coordinate, 0.8 s into the clip, at 1.2× speed
drawCharacter(ctx, { rig: 'pico', action: 'point', time: 0.8, speed: 1.2, facing: 20,
  x: 800, y: 880, scale: 1.25, inputs: { target: { x: 1460, y: 380 }, hold: 1.5 } });

// Changing the ACTOR without changing the action: only `rig` differs.
const shot = { action: 'point', time: 0.8, facing: 20, x: 800, y: 880, scale: 1.25,
               inputs: { target: { x: 1460, y: 380 }, hold: 1.5 } };
drawCharacter(ctx, { ...shot, rig: 'pico' });
drawCharacter(ctx, { ...shot, rig: 'plum' });   // same gesture, Plum's proportions & pivots
```

`evaluate()` returns `{ pose, place, local, duration, frames, events }` without drawing; `buildCharacter()`
turns a pose into a layered draw list (Canvas via `drawList`, SVG via `listToSVG`). Characters draw nothing
else: the background, the floor guide, labels and markers are separate overlays, so output is truly transparent.

**Switching actions from the current pose**: `evaluateSequence({ rig, x, y, scale, facing, clips:[{action,
start, inputs, blend}] }, t)`. Each clip starts from the yaw and root at which the previous one was cut, and it blends
from that frozen pose over `blend` s (0.3 default). The root never teleports and nothing flips; mouth and wings blend.
Example page hooks: `window.seek(t)`, `window.READY`, `window.END` (s), `window.EV` (events).

## Using the playback example (`npm run dev`)

* **Action player**: pick the actor (Pico / Plum) and one of the 8 actions. Then set facing (slider or presets), root x/y,
  scale and speed. The scrubber covers the clip's local time, and ◆ markers jump to its events. Only the inputs the
  action uses are shown. *pick on canvas* sets a target/speaker/source in scene px; A/B are the two review targets.
* **⇄ Swap actor**: changes the rig while keeping the action, inputs and time. This is the "change actor, keep action" example.
* **Live switch**: tick it, then click actions while playing. Each click inserts a clip at the playhead that starts
  from the current pose (sequencer). The scrubber then covers the whole live sequence, so it can be replayed and scrubbed deterministically.
* **Review sequences**: idle→point→idle, listen→explain, walk ×4 cycles on a stride-ticked floor, turn both ways,
  two targets, short/long think, mild/strong surprise, silent vs cued explain, and the duo.
* **Model & contact sheets**: the same scenes as `public/kit/sheets`, plus SVG download.
* View: dark / light / transparent (checkerboard). Overlays (floor, targets, pivots, labels) are optional and never part
  of the character. Export: transparent PNG of the current frame, or a layered SVG of the current pose.
* Keys: space = play/pause, ←/→ = one frame, Home = start.

## The eight actions (defaults at 60 FPS)

| id | mode | frames Pico / Plum | extra inputs (only these) | events |
|---|---|---|---|---|
| `idle` | loop | 210 / 240 (one breath) | — | breath_start, breath_peak, breath_trough |
| `walk` | loop | 56 / 48 (two steps) | `travel`: in-place \| translate | contact_L, down_L, lift_R, passing_L, contact_R, down_R, lift_L, passing_R |
| `turn` | one-shot | 30 / 34 | `to` (deg, empty = mirror), `target` (scene px), `via`: front \| back | eyes_lead, head_follows, body_follows, facing_reached |
| `point` | hold | 21 + hold + 17 (98 @ 1 s) | `target` (scene px), `hold` (s), `wing`: auto \| L \| R | eyes_to_target, gather, full_extension, tip_settled, hold_end, released |
| `explain` | cue | `duration` (192 @ 3.2 s) | `visemes` [{t,v}] \| 'fixture' \| 'none', `emphasis` [t \| {t,s}], `gaze` (scene px), `gesture`, `duration` | speech_start, emphasis, speech_end |
| `listen` | hold | `hold` (240 @ 4 s) | `speaker` (scene px), `acks` [t], `hold` | listening, ack_n, ack_n_lowest, ack_n_recovered |
| `think` | hold | 18 + hold + 16 (124 @ 1.5 s) | `hold` (s), `look`: up-away \| up-toward \| down | break_eye_contact, think_hold, eyes_return, released |
| `surprise` | one-shot | 4 still + 10→6 to peak + settle 18→30 (50 @ 0.75) | `intensity` 0..1, `source` (scene px) | still_beat, reaction_peak, recovery_start, settled |

Common inputs for every action: `rig`, `action`, `time`, `speed`, `facing`, `x`, `y`, `scale`.
Entry/exit poses: rest for all actions except walk (contact pose L → contact) and turn (start facing → `to` facing).
**Walk stride** (root advance per cycle, character units): Pico 103.57 (110.97 u/s), Plum 71.43 (89.29 u/s);
contact markers at 0 and ½ cycle. Translate the root by `speed × time` (×scale) along the facing; `travel:'translate'` does this for you.

**Visemes** (beak shapes): rest, MBP, AI, E, O, U, FV, L, WQ, etc. Pauses longer than 0.35 s close the beak
automatically; with no cues the beak rests. Silent test fixture: `SILENT_FIXTURE` (“Look — this part turns around!”).
Blinks run on each rig's own repeatable clock (intervals 2.5–4 s, occasional double blink) and are combined with
the eyelid, gaze and mouth controls, so blinking coexists with speaking or listening.

## Shared rig controls (same names on both rigs)

root (x, y, scale) · `yaw` · `headYaw` · `footYaw` · torso `tx ty lean squash` · head `hx hy tilt nod` · gaze `gx gy` ·
eyelids `lidL lidR lowL lowR lidTilt blink` · brows `browL browR browTilt` · eyes `eye pupil` · beak `open wide` ·
wings `wLe wLa wLb / wRe wRa wRb` (elevation, azimuth, bend) · feet `fLz fLy fLp / fRz fRy fRp` · `tail` · `crest`.

## Design system (reference video and sheets were NOT supplied)

No reference video or character sheet was present locally, so both characters were designed from the written
specification. The style notes below come from the brief's written analysis, not from watching footage.
Palette: deep navy #09134B / violet #180A59 backgrounds, royal #243CDB, purple #6535A8, teal #22D7DA, cyan #33B9D7,
orange #FF851D, pink #ED4BA4, yellow #FFD244, light blue #8CAAF7. Pico = teal body #22C8D6, pink crest/mark, yellow beak.
Plum = violet #5B3CC6, orange belly/wing tips, yellow eye patch. Flat shapes, no outlines, a single soft
shade crescent (light from the upper left), rounded silhouettes.

## Verification performed (this run)

Commands run: `node tools/kit-tools.mjs export|review|checks|preview|alpha`, `node tools/app-smoke.mjs`, `npx tsc --noEmit`,
`npm run build`. Full numbers: `review/report.json`, `review/alpha-report.json`, `review/app-smoke.json`,
`review/preview-report-all.json`, `review/alpha/alpha-webm-report.json`, events: `review/review-events.json`.

| Check | Pico | Plum |
|---|---|---|
| seek(t) == play-through(t) (all 8 actions) | PASS (diff 0) | PASS (diff 0) |
| full draw list: seek == play-through == backward scrub (5 switching sequences) | IDENTICAL | IDENTICAL |
| idle loop, 3 joins | PASS 210 f, join error 0 | PASS 240 f, join error 0 |
| walk loop, 3 joins + root advanced by stride | PASS 56 f, 103.57 u/cycle, planted-foot slide 0 px | PASS 48 f, 71.43 u/cycle, slide 0 px |
| turn scrubbed forward == backward, no flip | PASS body ≤ 9.5°/f, head ≤ 10°/f (≤ 13.8 via back), neck ≤ 50°, wing overlap R→L at f17 | PASS ≤ 8.4°/f, head ≤ 12.3°/f, wing exchange at f19 |
| idle → point → idle / listen → explain (no teleport, flip or snap) | PASS root step 0 px, beak step ≤ 0.36 | PASS |
| short / long holds (point 0.3 s / 2.5 s, think 0.4 s / 3 s, listen 1.5 s / 12 s) | 56/188, 58/214, 90/720 f | same |
| two pointing targets (aim error at hold) | A 0.4° (L wing), B 0.7° (R wing) | A 0.9°, B 1.1° |
| silent vs cued mouth | no cues → open 0; fixture max 0.90; pause and after speech 0 | same |
| mild 0.3 vs strong 1.0 surprise | peak f13 / f10, eyes 1.09 / 1.30, wings 25° / 89° | peak f13 / f10, wings 31° / 95° |
| blink clock independent of breath | intervals 2.5–4 s (+ double blinks), phases vary | PASS |
| neck / hip coverage over every frame | neck overlap ≥ 22 u, hips 8 u inside the body | ≥ 32 u, 6 u |
| explain: speech, gesture and gaze independent | gesture without speech (beak 0, wing 72°); speech without gesture (beak 0.9, wing at rest); gaze L/R flips pupils, mouth identical | same (wing 70°) |
| listen: long hold without continuous nodding | 13° nod at each cue, 0° between cues (12 s hold) | same |
| think: beak stays quiet | max open 0 | 0 |
| point: wing tip settles after the shoulder stops | tip bend 7.0° just after, 0.16° at 0.9 s | 6.2° → 0.11° |
| alpha PNG over transparent (corners 0, no chroma pixels) | PASS | PASS |

Visually inspected (rendered frames): both model sheets, both contact sheets (20 poses each), light and dark
composites, frame strips of the turn via the back, the walk on the floor guide, speech/listen articulation, and a blink
at 3.2× zoom. Previews: `review/{pico,plum}-review.mp4` (~40 s each) and `review/duo-{dark,light}.mp4`, all 1920×1080,
60 FPS, H.264 High (libx264, CRF 17, yuv420p), checked with ffmpeg. Transparent motion: `review/alpha/*.webm`
(VP9 + alpha, 8 actions × 2 rigs); one file was decoded back to confirm real alpha.
The example app was **not opened in a real browser**: Chromium could not run here because its system libraries are
missing and no root access was available. Instead it was bundled and exercised headlessly in jsdom with an instrumented
canvas. All 16 rig × action combinations, the 9 review sequences, both sheets, inputs, picking and the actor swap ran
with 0 errors. Real-browser pixel output of the app itself is therefore unverified; the same kit modules were verified
through the SVG/resvg renders above. In the surprise action the torso settles within 18–30 frames, and the wing tips
are allowed up to 7 more frames (follow-through).

## Known limitations

* Artwork is procedural vector art generated by the rig (editable via `characters.js` or the layered SVGs);
  there is no hand-painted raster art, so no chroma-key cut-out pipeline was needed (Pillow/OpenCV were not installed).
* The layered SVGs are exports of the bind pose. Edits made in an SVG editor are not read back into the rig.
* Depth is pseudo-3D (yaw only; no pitch for the whole body). During animation, wings and tail cross from behind to in front of the body
  with a short group-opacity crossfade (a few degrees of yaw). Static exports (`crisp: true`) use a single layer per part instead.
* Lip-sync is driven by hand-timed viseme cues (silent fixture). No audio or forced alignment was part of this kit.
