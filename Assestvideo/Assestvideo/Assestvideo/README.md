# Assestvideo — AnimationKit (Pico & Plum)

Reusable 2D/pseudo-3D vector character animation kit featuring two geometric bird rigs (**Pico** and **Plum**), eight shared actions (`idle`, `walk`, `turn`, `point`, `explain`, `listen`, `think`, `surprise`), and a deterministic motion engine supporting both Canvas 2D playback and layered SVG export.

## Quick Start

```bash
npm install
npm run dev       # Start the Vite playback & review app (http://localhost:5173)
npm run build     # Build single-file bundle + kit assets to dist/
```

## Project Structure

- `src/kit/` — Core animation engine (`core.js`, `characters.js`, `rig.js`, `actions.js`, `engine.js`, `render.js`, `sheets.js`)
- `src/App.tsx` — Interactive React + Vite playback and review interface
- `public/kit/` — Exported layered SVGs, rig JSONs (`pico.rig.json`, `plum.rig.json`), `actions.json`, and model sheets
- `review/` — Rendered model/contact sheets, composites, H.264 preview clips, VP9+alpha WebMs (`review/alpha/`), and verification reports
- `tools/` — CLI export/review/verification scripts (`kit-tools.mjs`, `app-smoke.mjs`)

For full API usage, rig controls, and verification details, see [KIT_USAGE.md](./KIT_USAGE.md).

## Scene kit

Two layered environments (`studio`, `courtyard`), four movable props (`workbench`, `display_board`, `storage_box`, `magnifier`) and four effects (`focus_ring`, `motion_trail`, `impact_puff`, `scene_wipe`) built on the same engine and loaded through the same entry (`src/kit/engine.js`).

- `src/kit/environments.js`, `props.js`, `effects.js`, `scene.js`, `draw.js` — editable sources, compositor and camera
- `src/SceneKit.tsx` — the **Scene kit** tab of the playback example
- `public/kit/environments/`, `public/kit/props/`, `public/kit/effects/`, `public/kit/scene.json` — layered SVG, RGBA PNG, VP9+alpha clips, metadata
- `tools/scene-tools.mjs` — export / review / checks / alpha / preview; renders in `review/scene/`

See [SCENE_KIT.md](./SCENE_KIT.md) for identifiers, anchors, timings, usage and verification.

## Cenários › Investimentos

Six layered, evergreen environments for a pt-BR investing channel, opened by ID through the same scene loader, locked by default with optional subtle parallax. Catalog, files, config format and commands: [INVEST_KIT.md](./INVEST_KIT.md).

```bash
node tools/invest-tools.mjs export                                        # layers, clean stills, thumbnails, catalog
node tools/invest-tools.mjs render examples/invest/cargo_port.reveal.json # moving establishing shot (H.264, 60 FPS)
node tools/invest-tools.mjs checks                                        # review/invest/invest-report.json
```

## Animações reutilizáveis

Six reusable motions, separate from the artwork they move, selected by ID and bound to a shot through the existing
timeline item format (`{ kind: 'motion', motion, start, inputs }`): `look_at_target`, `pick_up_and_show`,
`detail_to_scene`, `follow_path`, `shape_morph`, `ambient_breeze`. Catalog panel, registry, config format, commands and
verification: [MOTION_KIT.md](./MOTION_KIT.md).

```bash
node tools/motion-tools.mjs export                                 # examples/motions/*.json, public/kit/animacoes.json, posters
node tools/motion-tools.mjs render examples/motions/combined.json  # pick up → look → detail becomes the next shot (H.264, 60 FPS)
node tools/motion-tools.mjs checks                                 # review/motions/motion-report.json
```

