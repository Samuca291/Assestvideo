# Assestvideo — AnimationKit (Pico & Plum + Scene Kit)

Reusable 2D/pseudo-3D vector character animation kit featuring two geometric bird rigs (**Pico** and **Plum**), eight shared actions (`idle`, `walk`, `turn`, `point`, `explain`, `listen`, `think`, `surprise`), and an expanded **Scene kit** (layered environments, movable props, and playable effects) powered by a deterministic Canvas 2D / layered SVG engine.

## Repository Layout

- `Assestvideo/` — Full expanded AnimationKit & Scene Kit project:
  - `Assestvideo/src/kit/` — Core animation engine (`core.js`, `characters.js`, `rig.js`, `actions.js`, `engine.js`, `render.js`, `sheets.js`) and scene kit (`environments.js`, `props.js`, `effects.js`, `scene.js`, `draw.js`)
  - `Assestvideo/src/App.tsx` & `Assestvideo/src/SceneKit.tsx` — Interactive React + Vite playback and review interface
  - `Assestvideo/public/kit/` — Exported layered SVGs, RGBA PNGs, VP9+alpha effects, rig JSONs (`pico.rig.json`, `plum.rig.json`), `actions.json`, `scene.json`, and model sheets
  - `Assestvideo/review/` — Rendered model/contact sheets, composites, H.264 preview clips, VP9+alpha WebMs (`review/alpha/`), scene renders (`review/scene/`), and verification reports
  - `Assestvideo/tools/` — CLI export/review/verification scripts (`kit-tools.mjs`, `scene-tools.mjs`, `app-smoke.mjs`)
  - Documentation: [Assestvideo/README.md](./Assestvideo/README.md), [Assestvideo/KIT_USAGE.md](./Assestvideo/KIT_USAGE.md), [Assestvideo/SCENE_KIT.md](./Assestvideo/SCENE_KIT.md)
  - **Cenários › Investimentos** — six layered environments for a pt-BR investing channel (`investor_home`, `market_room`, `neighborhood_grocery`, `property_block`, `factory_floor`, `cargo_port`): source `Assestvideo/src/kit/invest_environments.js`, layers / clean stills / thumbnails in `Assestvideo/public/kit/environments/`, catalog `Assestvideo/public/kit/investimentos.json`, tool `Assestvideo/tools/invest-tools.mjs`, examples `Assestvideo/examples/invest/`, renders `Assestvideo/review/invest/`. See [Assestvideo/INVEST_KIT.md](./Assestvideo/INVEST_KIT.md).
- Root (`index.html`, `package.json`, `src/App.tsx`) — Root Vite entry wrapper re-exporting `Assestvideo/src/App`.

## Quick Start

From the repository root (or inside `Assestvideo/`):

```bash
npm install
npm run dev       # Start the Vite playback & review app (http://localhost:5173)
npm run build     # Build single-file bundle to dist/
```

For full CLI export/review tools and Scene Kit details, run commands inside `Assestvideo/` and see [Assestvideo/KIT_USAGE.md](./Assestvideo/KIT_USAGE.md) and [Assestvideo/SCENE_KIT.md](./Assestvideo/SCENE_KIT.md).
