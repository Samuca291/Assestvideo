# Animações reutilizáveis — run record

* Repository: https://github.com/Samuca291/Assestvideo.git — branch `main`, base commit `9234c89477f7bfcc8e7e00ee36cd4f75b32a8dee` (no submodules, no Git LFS files). Work is uncommitted in the checkout.
* Clock (UTC, sandbox = real time): clone started 2026-12-10T03:23:05Z; this record written 2026-12-10T04:05:30Z.
* Rendering environment: Node v20.20.2, @resvg/resvg-js 2.6.2 (SVG → RGBA), ffmpeg-static (ffmpeg version 6.0-static https://johnvansickle.com/ffmpeg/ ), jsdom 25.0.1 (headless panel test).
  Installed by `npm install` inside the project (already listed in its package.json; nothing added).
  Not available here and not used: Chromium / Playwright, Python Pillow / OpenCV / NumPy / SciPy, a system ffmpeg, audio tools.
* No reference video in the checkout: movement follows the written brief and the linked references; nothing in the
  notes is a first-hand observation of footage.
* Order of work: inspect → `src/kit/motions.js` + compositor hooks → example configs → previews → numeric checks →
  fixes found by the checks (time snapping on frame boundaries, exact colours at morph ends, head speed when turning
  away 18 → 5.8 °/frame, show pose lift 11.7 → 46.9 px / −15.8 → 12.9 px, clearer validation messages, a wrong part
  name in one example) → all 14 clips re-rendered from the final source → clip comparison, contact sheet, regression.
* Final gate: see `motion-report.json` (25 groups), `clips-report.json` (14 clips), `app-smoke.json`, `MANIFEST.txt`.
