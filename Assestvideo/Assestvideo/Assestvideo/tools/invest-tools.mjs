// Cenários › Investimentos — local tools (free/local only). Same stack as tools/scene-tools.mjs (engine → SVG → resvg → ffmpeg-static).
//   node tools/invest-tools.mjs export                      → public/kit/environments/<id>.<layer>.layered.svg + .png (RGBA, shared origin),
//                                                             <id>.still.png (1920×1080 clean still), <id>.thumb.png, <id>.layered.svg,
//                                                             public/kit/investimentos.json (catalog), public/kit/scene.json, examples/invest/<id>.locked.json
//   node tools/invest-tools.mjs render <config.json> [--t s] [--out file] [--width px]   → still PNG or 60 FPS H.264 clip described by the config
//   node tools/invest-tools.mjs review                      → review/invest/contact-sheet.png (+ per-scene depth sheet)
//   node tools/invest-tools.mjs checks                      → review/invest/invest-report.json (holes, occlusion, still == layers, labels, seek…)
//   node tools/invest-tools.mjs clips                       → the two documented example clips + scrub-vs-playback comparison
//   node tools/invest-tools.mjs sweep [id]                  → review/invest/<id>.limits.mp4: both camera limits in motion, eased stop, locked reading hold
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import * as K from '../src/kit/engine.js';
import { sceneToSVG, listToSVG } from '../src/kit/render.js';
import { Pen, listBounds } from '../src/kit/draw.js';
import { M } from '../src/kit/core.js';

const OUT = 'review/invest', PUB = 'public/kit', ENVD = `${PUB}/environments`, EX = 'examples/invest', FPS = 60, W = 1920, H = 1080;
const FONT = { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' };
for (const d of [OUT, ENVD, EX]) fs.mkdirSync(d, { recursive: true });
const raster = (svg, width) => new Resvg(svg, { font: FONT, ...(width ? { fitTo: { mode: 'width', value: width } } : {}) }).render();
const log = (...a) => console.log(...a);
const svgOf = (list, { bg = null, guides = [], layered = false } = {}) => sceneToSVG({ w: W, h: H, bg, items: [{ k: 'list', list, layered }, ...guides] });
const cfgSVG = (cfg, T, o = {}) => svgOf(K.buildScene(K.investScene(cfg, T), T).list, o);
const pixels = (svg, width = 480) => { const img = raster(svg, width); return { w: img.width, h: img.height, p: img.pixels }; };
const alphaStats = (im) => { let min = 255, opaque = 0; for (let i = 3; i < im.p.length; i += 4) { const a = im.p[i]; if (a < min) min = a; if (a === 255) opaque++; } return { min, opaque }; };
const diffPx = (a, b, mask) => { let n = 0, max = 0; for (let i = 0; i < a.p.length; i += 4) { if (mask && mask.p[i + 3] !== 255) continue; const d = Math.max(Math.abs(a.p[i] - b.p[i]), Math.abs(a.p[i + 1] - b.p[i + 1]), Math.abs(a.p[i + 2] - b.p[i + 2]), Math.abs(a.p[i + 3] - b.p[i + 3])); if (d > max) max = d; if (d > 8) n++; } return { n, max }; };
const label = (text, sub) => [{ k: 'rect', x: 0, y: 0, w: W, h: 96, fill: '#050929', alpha: 0.72 }, { k: 'text', text, x: 36, y: 62, size: 46, fill: '#FFFFFF', weight: 800 }, ...(sub ? [{ k: 'text', text: sub, x: W - 36, y: 62, size: 34, fill: '#FFD244', weight: 700, align: 'right' }] : [])];
const dataURI = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

// ---------------- export ----------------
function wrapSVG(list, box, attrs = '') {
  const s = listToSVG(list, { layered: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}"${attrs}><defs>${s.defs}</defs>${s.body}</svg>`;
}
const byPart = (list, pre) => list.map((it) => ({ ...it, layer: `${pre}.${String(it.part || 'art').split('.')[0]}` }));
function doExport() {
  for (const id of K.INVEST_ENV_IDS) {
    const e = K.ENVIRONMENTS[id], box = { x: e.art.x[0], y: e.art.y[0], w: e.art.x[1] - e.art.x[0], h: e.art.y[1] - e.art.y[0] };
    for (const [i, L] of e.layers.entries()) {
      const pen = new Pen(M.id(), `${id}.${L.id}`); e.build[L.id](pen, 0);
      const svg = wrapSVG(byPart(pen.list, L.id), box, ` data-environment="${id}" data-layer="${L.id}" data-stage="${L.stage}" data-order="${i}" data-parallax="${L.parallax}" data-ground-y="${e.groundY}" data-offset="${box.x} ${box.y}" data-origin="0 0 = top-left of the 1920x1080 frame"`);
      fs.writeFileSync(`${ENVD}/${id}.${L.id}.layered.svg`, svg);
      fs.writeFileSync(`${ENVD}/${id}.${L.id}.png`, raster(svg).asPng());
    }
    const list = K.buildScene(K.investScene({ scene: id }), 0).list, still = svgOf(list);
    fs.writeFileSync(`${ENVD}/${id}.still.png`, raster(still).asPng());
    fs.writeFileSync(`${ENVD}/${id}.thumb.png`, raster(still, 480).asPng());
    fs.writeFileSync(`${ENVD}/${id}.layered.svg`, svgOf(list, { layered: true })); // 1920×1080, one group per depth plane, aligned
    fs.writeFileSync(`${EX}/${id}.locked.json`, JSON.stringify({ scene: id, camera: { mode: 'locked' }, output: { type: 'still', t: 0, file: `review/invest/${id}.locked.png` } }, null, 2) + '\n');
    log('export:', id, e.layers.map((l) => `${l.id}×${l.parallax}`).join(' · '));
  }
  fs.writeFileSync(`${PUB}/investimentos.json`, JSON.stringify({ category: 'Cenários › Investimentos', fps: FPS, space: 'scene px, 1920×1080, origin top-left, x → right, y ↓ (same as the rigs)', layerTransform: 'screen = (world − camera·parallax − (960,540))·zoom + (960,540)', stack: 'stage background layers · slot back · stage midground · slot action (actors, feet + contact shadow on the floor plane) · stage foreground · slot front · slot overlay · screen overlay', cameraModes: K.sceneKitManifest().cameraModes, render: 'node tools/invest-tools.mjs render examples/invest/<config>.json', scenes: K.investCatalog() }, null, 2) + '\n');
  fs.writeFileSync(`${PUB}/scene.json`, JSON.stringify(K.sceneKitManifest(), null, 2));
  log('export: catalog →', `${PUB}/investimentos.json`, '+ scene.json');
}

// ---------------- render from a config (the documented AI workflow) ----------------
async function encode(file, frames, renderFrame) {
  const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'ignore', 'ignore'] });
  for (let f = 0; f < frames; f++) { const img = raster(renderFrame(f / FPS)); if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  const probe = spawnSync(ffmpegPath, ['-i', file], { encoding: 'utf8' }).stderr;
  return { file, frames, duration: (probe.match(/Duration: ([0-9:.]+)/) || [])[1], video: (probe.match(/Video: [^\n]+/) || [])[0] };
}
async function doRender(file, opts = {}) {
  const cfg = readJSON(file), o = { ...(cfg.output || {}), ...opts }, base = path.basename(file).replace(/\.json$/, '');
  const sc0 = K.investScene(cfg, 0), END = o.duration ?? sc0.end, EV = K.sceneEvents(sc0);
  if ((o.type || 'still') === 'still') {
    const t = +(o.t ?? 0), out = o.file || `${OUT}/${base}.png`;
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, raster(cfgSVG(cfg, t), o.width ? +o.width : undefined).asPng());
    log('render still:', out, `scene=${cfg.scene} camera=${(cfg.camera || {}).mode || 'locked'} t=${t}`); return { file: out, t };
  }
  const out = o.file || `${OUT}/${base}.mp4`; fs.mkdirSync(path.dirname(out), { recursive: true });
  const res = await encode(out, Math.round(END * FPS), (T) => cfgSVG(cfg, T));
  fs.writeFileSync(out.replace(/\.mp4$/, '.events.json'), JSON.stringify({ config: file, scene: cfg.scene, END, EV }, null, 2));
  log('render clip:', JSON.stringify(res)); return res;
}

// ---------------- review sheets ----------------
const PROBE = { investor_home: [150, 900], market_room: [1880, 890], neighborhood_grocery: [1640, 892], property_block: [60, 884], factory_floor: [400, 1010], cargo_port: [300, 890] };
const sampleSurfaces = (id) => Object.fromEntries(Object.entries(K.ENVIRONMENTS[id].surfaces).map(([sid, s]) => [sid, [{ k: 'rect', x: 0, y: 0, w: s.w, h: s.h, fill: '#FFD244' }, { k: 'rect', x: 4, y: 4, w: s.w - 8, h: s.h - 8, fill: '#FFFFFF' }, { k: 'text', text: 'exemplo', x: s.w / 2, y: s.h / 2 + Math.min(s.h * 0.2, 9), size: Math.min(26, s.h * 0.42, s.w / 5.2), fill: '#180A59', align: 'center', weight: 800 }]]));
function sheet(file, tiles, cols, tw = 480, th = 270) {
  let body = '';
  tiles.forEach(([svg, crop], i) => { body += svg.replace('<svg ', `<svg x="${(i % cols) * tw}" y="${Math.floor(i / cols) * th}" `).replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`).replace(`viewBox="0 0 ${W} ${H}"`, `viewBox="${crop || `0 0 ${W} ${H}`}"`); });
  fs.writeFileSync(file, raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${cols * tw}" height="${Math.ceil(tiles.length / cols) * th}"><rect width="100%" height="100%" fill="#050929"/>${body}</svg>`).asPng());
  log('review:', file, tiles.length, 'tiles');
}
function doReview(only) {
  const ids = K.INVEST_ENV_IDS.filter((id) => !only || id === only), rows = [[], [], [], [], []];
  for (const id of ids) {
    const e = K.ENVIRONMENTS[id], [x0, x1] = e.camera.x, s = Object.values(e.surfaces)[0], cx = Math.min(1440, Math.max(0, s.x + s.w / 2 - 240)), cy = Math.min(810, Math.max(0, s.y + s.h / 2 - 135));
    const actor = { rig: 'pico', action: 'explain' }, probe = { id: 'plum', rig: 'plum', action: 'listen', x: PROBE[id][0], y: PROBE[id][1], facing: 0 };
    rows[0].push([cfgSVG({ scene: id }, 0, { guides: label(e.label, id) })]);
    rows[1].push([svgOf(K.buildScene({ env: id, camera: { x: x0, y: e.camera.y[0], zoom: 1 } }, 0).list, { guides: label(`limite x ${x0} y ${e.camera.y[0]}`, id) })]);
    rows[2].push([svgOf(K.buildScene({ env: id, camera: { x: x1, y: e.camera.y[1], zoom: 1 } }, 0).list, { guides: label(`limite x +${x1} y +${e.camera.y[1]}`, id) })]);
    rows[3].push([cfgSVG({ scene: id, actor: [actor, probe], surfaces: sampleSurfaces(id) }, 1.0, { guides: label('ator + ator atrás do 1º plano + superfícies', id) })]);
    rows[4].push([cfgSVG({ scene: id }, 0), `${cx} ${cy} 480 270`]);
    if (only || process.argv.includes('--depth')) sheet(`${OUT}/${id}-depth-sheet.png`, [
      [cfgSVG({ scene: id }, 0, { guides: label('travada (referência)', id) })], [cfgSVG({ scene: id, hide: ['foreground'] }, 0, { guides: label('1º plano removido', id) })],
      ...e.layers.map((l) => [svgOf(K.buildScene({ env: id, hide: e.layers.filter((q) => q.id !== l.id).map((q) => q.id) }, 0).list, { bg: '#00B140', guides: label(`camada ${l.id} ×${l.parallax}`, 'sobre verde') })]),
      ...[0, 0.33, 0.66, 1].map((u) => [cfgSVG({ scene: id, camera: { mode: 'parallax' }, actor }, u * K.revealEnd(id), { guides: label(`revelação t=${(u * K.revealEnd(id)).toFixed(2)} s`, id) })]),
    ], 4);
  }
  if (!only) sheet(`${OUT}/contact-sheet.png`, rows.flat(), ids.length, 480, 270);
  if (!only) sheet(`${OUT}/presenter-sheet.png`, ids.map((id) => [cfgSVG({ scene: id, actor: [{ rig: 'pico', action: 'explain' }, { id: 'plum', rig: 'plum', action: 'listen', x: K.ENVIRONMENTS[id].slots.support.x, facing: -K.ENVIRONMENTS[id].presenter.facing || -20 }] }, 1.0)]), 3, 960, 540); // both existing rigs at the presenter / support spots, 50 % scale
}

// ---------------- acceptance checks ----------------
function doChecks() {
  const R = {};
  for (const id of K.INVEST_ENV_IDS) {
    const e = K.ENVIRONMENTS[id], Lm = e.camera, cams = [], r = { id, label: e.label };
    for (const x of Lm.x) for (const y of Lm.y) for (const zoom of Lm.zoom) cams.push({ x, y, zoom });
    cams.push({ x: 0, y: 0, zoom: 1 });
    const stage = (l) => l.stage || l.id, nonBg = e.layers.filter((l) => stage(l) !== 'background').map((l) => l.id), notBase = e.layers.slice(1).map((l) => l.id), only = (lid) => e.layers.filter((l) => l.id !== lid).map((l) => l.id);
    const minA = (camera, hide, t = 0) => alphaStats(pixels(svgOf(K.buildScene({ env: id, camera, hide }, t).list))).min;
    let full = 255, noFg = 255, bgStage = 255, basePlate = 255;
    for (const camera of cams) { full = Math.min(full, minA(camera, []), minA(camera, [], 7.3)); noFg = Math.min(noFg, minA(camera, ['foreground'])); bgStage = Math.min(bgStage, minA(camera, nonBg)); basePlate = Math.min(basePlate, minA(camera, notBase)); }
    r.coverage = { cameraPosesTested: cams.length, fullSetMinAlpha: full, foregroundRemovedMinAlpha: noFg, backgroundStageOnlyMinAlpha: bgStage, basePlateOnlyMinAlpha: basePlate, pass: full === 255 && noFg === 255 && bgStage === 255 && basePlate === 255 };
    const fgOnly = pixels(svgOf(K.buildScene({ env: id, hide: only('foreground') }, 0).list), 960), fgA = alphaStats(fgOnly), midA = alphaStats(pixels(svgOf(K.buildScene({ env: id, hide: only('midground') }, 0).list)));
    r.transparency = { foreground: { transparentPx: fgA.min === 0, opaquePx: fgA.opaque }, midground: { transparentPx: midA.min === 0, opaquePx: midA.opaque }, pass: fgA.min === 0 && fgA.opaque > 1000 && midA.min === 0 && midA.opaque > 1000 };
    // clean still == layers at the reference pose (zero strength): engine render and the exported RGBA layer PNGs at their offsets
    const stillFile = `${ENVD}/${id}.still.png`, files = [stillFile, `${ENVD}/${id}.thumb.png`, `${ENVD}/${id}.layered.svg`, ...e.layers.flatMap((l) => [`${ENVD}/${id}.${l.id}.layered.svg`, `${ENVD}/${id}.${l.id}.png`])], missing = files.filter((f) => !fs.existsSync(f));
    r.files = { documented: files.length, missing, pass: missing.length === 0 };
    if (!missing.length) {
      const img = (f, x, y, w, h) => `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${dataURI(f)}"/>`, box = { x: e.art.x[0], y: e.art.y[0], w: e.art.x[1] - e.art.x[0], h: e.art.y[1] - e.art.y[0] };
      const wrap = (b) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${b}</svg>`;
      const still = pixels(wrap(img(stillFile, 0, 0, W, H)), W), comp = pixels(wrap(e.layers.map((l) => img(`${ENVD}/${id}.${l.id}.png`, box.x, box.y, box.w, box.h)).join('')), W);
      const zero = pixels(cfgSVG({ scene: id, camera: { mode: 'parallax', strength: 0 } }, 0), W), d1 = diffPx(still, comp), d2 = diffPx(still, zero);
      const d3 = diffPx(still, pixels(fs.readFileSync(`${ENVD}/${id}.layered.svg`, 'utf8'), W)); // the importable aligned SVG groups, loaded from the documented file
      r.stillVsLayers = { stillSize: [still.w, still.h], layerPngComposite: { pxOver8: d1.n, maxChannelDiff: d1.max }, engineZeroStrength: { pxOver8: d2.n, maxChannelDiff: d2.max }, layeredSvgFile: { pxOver8: d3.n, maxChannelDiff: d3.max }, pass: still.w === W && still.h === H && d2.n === 0 && d3.n === 0 && d1.n < W * H * 0.0005 };
    }
    // lateral move: near plane shifts most, distant least; floor, actor feet and contact shadow share the action plane
    const cx = Lm.x[1], shifts = e.layers.map((l) => ({ id: l.id, stage: stage(l), shiftPx: +(cx * l.parallax).toFixed(2) }));
    const A = (cam) => K.buildScene({ env: id, camera: cam, hide: e.layers.map((l) => l.id), items: [{ id: 'a', kind: 'character', rig: 'pico', x: e.presenter.x, y: e.presenter.y }] }, 0).list, a0 = listBounds(A({ x: 0 })), a1 = listBounds(A({ x: cx }));
    const sh0 = listBounds(A({ x: 0 }), (it) => /shadow/.test(it.part || '')), sh1 = listBounds(A({ x: cx }), (it) => /shadow/.test(it.part || '')), midShift = cx * e.layers.find((l) => l.id === 'midground').parallax;
    r.parallax = { cameraX: cx, layerShifts: shifts, actorShiftPx: +(a0.x0 - a1.x0).toFixed(3), contactShadowShiftPx: Number.isFinite(sh0.x0) ? +(sh0.x0 - sh1.x0).toFixed(3) : null, floorPlaneShiftPx: midShift,
      pass: shifts.every((s, i) => !i || s.shiftPx > shifts[i - 1].shiftPx) && Math.abs(a0.x0 - a1.x0 - midShift) < 1e-6 && (!Number.isFinite(sh0.x0) || Math.abs(sh0.x0 - sh1.x0 - midShift) < 1e-6) };
    // surface label follows its physical layer; screen overlay stays fixed
    const ov = [{ k: 'rect', x: 100, y: 100, w: 300, h: 80, fill: '#FFFFFF' }], track = [];
    for (const camera of [{ x: Lm.x[0] }, { x: Lm.x[1], y: Lm.y[1] }, { x: Lm.x[1] / 2, zoom: Lm.zoom[1] }]) for (const [sid, s] of Object.entries(e.surfaces)) {
      const out = K.buildScene({ env: id, camera, surfaces: { [sid]: [{ k: 'rect', x: 0, y: 0, w: s.w, h: s.h, fill: '#FFFFFF' }] }, overlay: ov }, 0), cam = out.camera, m = K.layerMatrix(cam, e.layers.find((l) => l.id === s.layer).parallax);
      const b = listBounds(out.list, (it) => it.layer === `${id}.surface.${sid}` && it.part === 'content'), q0 = M.ap(m, s.x, s.y), q1 = M.ap(m, s.x + s.w, s.y + s.h), o = listBounds(out.list, (it) => it.layer === 'screen.overlay');
      track.push({ surface: sid, camera: cam, errorPx: +Math.max(Math.abs(b.x0 - q0[0]), Math.abs(b.y0 - q0[1]), Math.abs(b.x1 - q1[0]), Math.abs(b.y1 - q1[1])).toFixed(4), overlayBox: [o.x0, o.y0, o.x1, o.y1] });
    }
    r.labels = { tests: track.length, maxSurfaceErrorPx: Math.max(...track.map((q) => q.errorPx)), overlayFixed: track.every((q) => q.overlayBox.join() === '100,100,400,180'), emptyByDefault: !K.buildScene({ env: id }, 0).list.some((it) => /surface|screen\.overlay/.test(it.layer) || it.op === 'text'), pass: track.every((q) => q.errorPx < 0.01 && q.overlayBox.join() === '100,100,400,180') };
    r.labels.pass = r.labels.pass && r.labels.emptyByDefault;
    // occlusion: an existing actor placed behind the foreground element is covered where the cut-out is opaque
    const [px, py] = PROBE[id], actor = [{ id: 'p', kind: 'character', rig: 'pico', x: px, y: py }], f = (items, hide = []) => pixels(svgOf(K.buildScene({ env: id, items, hide }, 0).list), 960);
    const inFg = diffPx(f([]), f(actor), fgOnly).n, shown = diffPx(f([]), f(actor)).n, noFgD = diffPx(f([], ['foreground']), f(actor, ['foreground'])).n;
    r.occlusion = { actorAt: [px, py], changedPxInsideOpaqueForeground: inFg, changedPxWithForeground: shown, changedPxForegroundRemoved: noFgD, pass: inFg === 0 && noFgD > 2000 && shown < noFgD };
    // seek == playback (forward, direct, backward) on the reveal; camera path: eased, settles exactly at rest, holds
    const cfg = { scene: id, camera: { mode: 'parallax' }, actor: { rig: 'pico', action: 'explain' }, surfaces: sampleSurfaces(id), overlay: { items: ov } }, end = K.revealEnd(id), key = (T) => JSON.stringify(K.buildScene(K.investScene(cfg, T), T).list);
    let last; for (let fr = 0; fr <= 45; fr++) last = key(fr / FPS); let back; for (let fr = 70; fr >= 45; fr--) back = key(fr / FPS);
    const xs = []; for (let fr = 0; fr <= Math.round((end + 1) * FPS); fr++) xs.push(K.investScene(cfg, fr / FPS).camera.x);
    const steps = xs.slice(1).map((v, i) => Math.abs(v - xs[i])), ne = Math.round(end * FPS), ovStart = K.investScene(cfg, 0).markers.find((mk) => mk.name === 'overlay:in').t;
    r.camera = { lockedDefault: JSON.stringify(K.investScene({ scene: id }, 2.2).camera) === '{"x":0,"y":0,"zoom":1}', revealSettlesAt: end, startX: xs[0], maxStepPxPerFrame: +Math.max(...steps).toFixed(3), firstStep: +steps[0].toFixed(4), lastStepBeforeSettle: +steps[ne - 1].toFixed(4), residualAfterSettle: Math.max(...xs.slice(ne).map(Math.abs)), overlayStartsAt: ovStart, seekEqualsPlaybackAndBackwardScrub: last === key(45 / FPS) && back === key(45 / FPS) };
    r.camera.pass = r.camera.lockedDefault && r.camera.residualAfterSettle === 0 && r.camera.firstStep < 0.2 && r.camera.lastStepBeforeSettle < 0.2 && ovStart >= end && r.camera.seekEqualsPlaybackAndBackwardScrub && Math.abs(xs[0]) <= Math.max(...Lm.x.map(Math.abs));
    r.catalog = { opensById: K.buildScene(K.investScene({ scene: id }), 0).env === id, inRegistry: K.investCatalog().some((c) => c.id === id) && !!K.sceneKitManifest().environments[id], layers: e.layers.length, pass: e.layers.length >= 3 };
    r.pass = Object.values(r).every((v) => typeof v !== 'object' || v === null || Array.isArray(v) || v.pass !== false);
    R[id] = r; log(id, Object.entries(r).filter(([, v]) => v && typeof v === 'object' && 'pass' in v).map(([k, v]) => `${k}:${v.pass ? 'PASS' : 'FAIL'}`).join('  '));
  }
  // the base kit still opens and draws exactly as before through the generalised layer loop
  R.baseKit = Object.fromEntries(K.ENV_IDS.map((id) => [id, { layers: K.ENVIRONMENTS[id].layers.map((l) => l.id), fills: K.buildScene(K.demoScene({ env: id }), 0).list.length }]));
  fs.writeFileSync(`${OUT}/invest-report.json`, JSON.stringify(R, null, 2));
  log('checks →', `${OUT}/invest-report.json`, K.INVEST_ENV_IDS.every((id) => R[id].pass) ? 'ALL PASS' : 'SOME FAIL');
}

// ---------------- example clips + scrub vs playback on the ENCODED clip ----------------
async function doClips(only) {
  const rep = {};
  for (const name of ['cargo_port.reveal', 'neighborhood_grocery.locked-prices']) {
    if (only && !name.startsWith(only)) continue;
    const file = `${EX}/${name}.json`, cfg = readJSON(file), res = await doRender(file), w = 480, h = 270, cmp = [];
    const raw = spawnSync(ffmpegPath, ['-v', 'error', '-i', res.file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 }).stdout, n = Math.floor(raw.length / (w * h));
    for (const fr of [20, Math.round(n * 0.45), n - 30]) { // direct seek(t) render vs the frame decoded from normal playback
      const im = pixels(cfgSVG(cfg, fr / FPS), w); let s = 0; for (let i = 0; i < w * h; i++) { const g = 0.299 * im.p[i * 4] + 0.587 * im.p[i * 4 + 1] + 0.114 * im.p[i * 4 + 2]; s += Math.abs(g - raw[fr * w * h + i]); }
      cmp.push({ frame: fr, t: +(fr / FPS).toFixed(3), meanAbsLumaDiff: +(s / (w * h)).toFixed(3) });
    }
    const d = []; for (let fr = 1; fr < n; fr++) { let s = 0; const a = (fr - 1) * w * h, b = fr * w * h; for (let i = 0; i < w * h; i++) s += Math.abs(raw[b + i] - raw[a + i]); d.push(s / (w * h)); }
    const pops = []; for (let i = 1; i < d.length - 1; i++) { const nb = Math.max(d[i - 1], d[i + 1], 0.15); if (d[i] > 3 * nb && d[i] > 1) pops.push({ frame: i + 1, step: +d[i].toFixed(2) }); }
    const hold = K.investScene(cfg, 0).markers.find((mk) => /settled|locked/.test(mk.name)).t, hf = Math.round(hold * FPS);
    rep[name] = { ...res, framesDecoded: n, scrubVsPlayback: cmp, meanStepWhileMoving: +(d.slice(0, Math.max(1, hf)).reduce((p, q) => p + q, 0) / Math.max(1, hf)).toFixed(3), singleFramePops: pops, pass: n === res.frames && cmp.every((c) => c.meanAbsLumaDiff < 4) && pops.length === 0 };
  }
  fs.writeFileSync(`${OUT}/clips-report${only ? '-' + only : ''}.json`, JSON.stringify(rep, null, 2)); log('clips:', JSON.stringify(rep));
}

// ---------------- camera-limit sweep clips: both travel limits in motion, then the eased stop into a locked reading shot ----------------
async function doSweep(only) {
  const rep = {};
  for (const id of K.INVEST_ENV_IDS) {
    if (only && only !== id) continue;
    const e = K.ENVIRONMENTS[id], [a, b] = e.camera.x, z = e.overlaySafe, big = z.w >= 420;
    const keys = [{ t: 0, x: a, y: e.camera.y[0] }, { t: 1.7, x: b, y: e.camera.y[1] }, { t: 2.9, x: 0, y: 0 }];
    const cfg = { scene: id, camera: { mode: 'parallax', keys }, actor: { rig: 'pico', action: 'explain' }, surfaces: sampleSurfaces(id), end: 4, overlay: { start: 3.0, items: [
      { k: 'rect', x: z.x, y: z.y, w: z.w, h: Math.min(z.h, 124), r: 22, fill: '#180A59', alpha: 0.86 }, { k: 'text', text: big ? 'Leitura: câmera parada' : 'Câmera parada', x: z.x + 22, y: z.y + 52, size: big ? 26 : 22, weight: 800, fill: '#FFFFFF' }, { k: 'text', text: big ? 'dados ilustrativos · teste de limites' : 'dados ilustrativos', x: z.x + 22, y: z.y + 90, size: 17, weight: 600, fill: '#FFD244' }] } };
    const res = await encode(`${OUT}/${id}.limits.mp4`, 240, (T) => cfgSVG(cfg, T)), w = 160, h = 90;
    const raw = spawnSync(ffmpegPath, ['-v', 'error', '-i', res.file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 28 }).stdout, n = Math.floor(raw.length / (w * h)), d = [], pops = [];
    for (let fr = 1; fr < n; fr++) { let s = 0; const p0 = (fr - 1) * w * h, p1 = fr * w * h; for (let i = 0; i < w * h; i++) s += Math.abs(raw[p1 + i] - raw[p0 + i]); d.push(s / (w * h)); }
    for (let i = 1; i < d.length - 1; i++) { const nb = Math.max(d[i - 1], d[i + 1], 0.15); if (d[i] > 3 * nb && d[i] > 1) pops.push({ frame: i + 1, step: +d[i].toFixed(2) }); }
    const mean = (q) => +(q.reduce((x, y) => x + y, 0) / Math.max(1, q.length)).toFixed(3);
    rep[id] = { ...res, cameraKeys: keys, framesDecoded: n, meanStepMoving: mean(d.slice(0, 174)), meanStepReadingHold: mean(d.slice(206)), maxStepReadingHold: +Math.max(...d.slice(206)).toFixed(3), singleFramePops: pops, pass: n === 240 && pops.length === 0 };
    log('sweep:', id, JSON.stringify({ moving: rep[id].meanStepMoving, hold: rep[id].meanStepReadingHold, pops: pops.length }));
  }
  fs.writeFileSync(`${OUT}/limits-report${only ? '-' + only : ''}.json`, JSON.stringify(rep, null, 2));
}

const [cmd = 'export', arg] = process.argv.slice(2), flag = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; }, t0 = Date.now();
if (cmd === 'export' || cmd === 'all') doExport();
if (cmd === 'render') { if (!arg) throw new Error('usage: node tools/invest-tools.mjs render <config.json> [--t s] [--out file] [--width px]'); const o = {}; if (flag('t') != null) o.t = flag('t'); if (flag('out')) o.file = flag('out'); if (flag('width')) o.width = flag('width'); if (flag('type')) o.type = flag('type'); await doRender(arg, o); }
if (cmd === 'review' || cmd === 'all') doReview(arg && !arg.startsWith('--') ? arg : undefined);
if (cmd === 'checks' || cmd === 'all') doChecks();
if (cmd === 'clips' || cmd === 'all') await doClips(arg);
if (cmd === 'sweep' || cmd === 'all') await doSweep(arg);
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
