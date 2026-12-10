// Scene-kit local tools (free/local only): node tools/scene-tools.mjs <export|review|checks|preview|alpha|all> [env]
//  export  → public/kit/{environments,props}/ layered SVG + RGBA PNG, public/kit/scene.json
//  review  → review/scene/: contact sheet per environment (20 rendered frames), light/dark transparency composites
//  checks  → review/scene/scene-report.json: coverage at camera limits, occlusion, lid, board, loops, scrub, wipe…
//  preview → review/scene/<env>-review.mp4: 1920×1080 60 FPS H.264 (libx264, CRF 17, yuv420p)
//  alpha   → public/kit/effects/<id>.webm: VP9 + alpha clip per effect (1920×1080, 60 FPS)
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import * as K from '../src/kit/engine.js';
import { sceneToSVG, listToSVG } from '../src/kit/render.js';
import { Pen, listBounds } from '../src/kit/draw.js';
import { M, lerp, easeInOut, smooth, seg } from '../src/kit/core.js';

const OUT = 'review/scene', PUB = 'public/kit', FPS = 60, W = 1920, H = 1080;
const FONT = { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' };
for (const d of [OUT, `${PUB}/environments`, `${PUB}/props`, `${PUB}/effects`]) fs.mkdirSync(d, { recursive: true });
const raster = (svg, width) => new Resvg(svg, { font: FONT, ...(width ? { fitTo: { mode: 'width', value: width } } : {}) }).render();
const log = (...a) => console.log(...a);
const svgOf = (list, { bg = null, guides = [], layered = false } = {}) => sceneToSVG({ w: W, h: H, bg, items: [{ k: 'list', list, layered }, ...guides] });
const frameSVG = (scene, T, o = {}) => { const sc = K.resolveScene(scene, T); return svgOf(K.buildScene(sc, T).list, { ...o, guides: o.guides === true ? K.sceneGuides(sc, T) : o.guides || [] }); };
const pixels = (svg, width = 480) => { const img = raster(svg, width); return { w: img.width, h: img.height, p: img.pixels }; };
const alphaStats = (im) => { let min = 255, max = 0, opaque = 0; for (let i = 3; i < im.p.length; i += 4) { const a = im.p[i]; if (a < min) min = a; if (a > max) max = a; if (a === 255) opaque++; } return { min, max, opaque }; };
const diffStats = (a, b) => { let n = 0, y0 = Infinity, y1 = -1; for (let i = 0; i < a.p.length; i += 4) if (Math.abs(a.p[i] - b.p[i]) + Math.abs(a.p[i + 1] - b.p[i + 1]) + Math.abs(a.p[i + 2] - b.p[i + 2]) + Math.abs(a.p[i + 3] - b.p[i + 3]) > 6) { n++; const y = Math.floor(i / 4 / a.w); if (y < y0) y0 = y; if (y > y1) y1 = y; } return { n, y0, y1 }; };
const label = (text, sub) => [{ k: 'rect', x: 0, y: 0, w: W, h: 96, fill: '#050929', alpha: 0.72 }, { k: 'text', text, x: 36, y: 62, size: 46, fill: '#FFFFFF', weight: 800 }, ...(sub ? [{ k: 'text', text: sub, x: W - 36, y: 62, size: 34, fill: '#FFD244', weight: 700, align: 'right' }] : [])];

// ---------------- export ----------------
function wrapSVG(list, box, attrs = '') {
  const s = listToSVG(list, { layered: true });
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}"${attrs}><defs>${s.defs}</defs>${s.body}</svg>`;
}
const byPart = (list, pre) => list.map((it) => ({ ...it, layer: `${pre}.${String(it.part || 'art').split('.')[0]}` }));
function doExport() {
  for (const id of K.ENV_IDS) {
    const e = K.ENVIRONMENTS[id], box = { x: e.art.x[0], y: e.art.y[0], w: e.art.x[1] - e.art.x[0], h: e.art.y[1] - e.art.y[0] };
    for (const [i, L] of e.layers.entries()) {
      const pen = new Pen(M.id(), `${id}.${L.id}`); e.build[L.id](pen, 0);
      const svg = wrapSVG(byPart(pen.list, L.id), box, ` data-environment="${id}" data-layer="${L.id}" data-order="${i}" data-parallax="${L.parallax}" data-ground-y="${e.groundY}" data-origin="0 0 = top-left of the 1920x1080 frame"`);
      fs.writeFileSync(`${PUB}/environments/${id}.${L.id}.layered.svg`, svg);
      fs.writeFileSync(`${PUB}/environments/${id}.${L.id}.png`, raster(svg).asPng());
    }
  }
  for (const id of K.PROP_IDS) {
    const p = K.PROPS[id], pad = 14, box = { x: p.bounds.x[0] - pad, y: p.bounds.y[0] - pad, w: p.bounds.x[1] - p.bounds.x[0] + 2 * pad, h: p.bounds.y[1] - p.bounds.y[0] + 2 * pad };
    const variants = id === 'storage_box' ? [['', { open: 0 }], ['.open', { open: 1 }]] : [['', {}]];
    for (const [suffix, state] of variants) {
      const vb = suffix ? { x: box.x - 150, y: box.y - 230, w: box.w + 150, h: box.h + 230 } : box;
      const list = K.buildScene({ env: null, items: [{ id, kind: 'prop', prop: id, x: 0, y: 0, state }] }, 0).list;
      const svg = wrapSVG(list, vb, ` data-prop="${id}" data-origin="0 0 = ${id === 'magnifier' ? 'grip anchor' : 'floor anchor'}" data-anchors='${JSON.stringify(p.anchors).replace(/'/g, '')}'`);
      fs.writeFileSync(`${PUB}/props/${id}${suffix}.layered.svg`, svg);
      fs.writeFileSync(`${PUB}/props/${id}${suffix}.png`, raster(svg, Math.round(vb.w * 2)).asPng());
    }
  }
  fs.writeFileSync(`${PUB}/scene.json`, JSON.stringify(K.sceneKitManifest(), null, 2));
  log('export: environment layers, props, scene.json →', PUB);
}

// ---------------- review stills ----------------
const other = (env) => (env === 'studio' ? 'courtyard' : 'studio');
function tiles(env) {
  const D = (o) => K.demoScene({ env, ...o }), E = K.ENVIRONMENTS[env], fgx = env === 'studio' ? 120 : 1640;
  const none = { props: { workbench: false, display_board: false, storage_box: false }, pico: 'none', plum: 'none', magnifier: 'none' };
  const wipe = (f) => { const sw = f / FPS >= K.wipeCovered({}).t0; return K.demoScene({ env: sw ? other(env) : env, effect: 'scene_wipe', effectInputs: { direction: 'ltr' } }); };
  return [
    ['empty set · 3 layers', D(none), 0], ['foreground removed', D({ ...none, hide: ['foreground'] }), 0],
    ['camera limit x−240 y−60', D({ ...none, camera: { x: -240, y: -60, zoom: 1 } }), 0], ['camera limit x+240 y+60', D({ ...none, camera: { x: 240, y: 60, zoom: 1 } }), 0],
    ['camera zoom 1.3', D({ camera: { x: 0, y: 30, zoom: 1.3 } }), 0], ['props · box closed · guides', D({ boxOpen: 0, pico: 'none', plum: 'none', magnifier: 'none', content: 'none' }), 0, true],
    ['box open · magnifier inside', D({ boxOpen: 1, pico: 'none', plum: 'none', magnifier: 'box', camera: { x: E.slots.storage_box.x - 960, y: 60, zoom: 1.3 } }), 0], ['lid 50% · magnifier inside', D({ boxOpen: 0.5, pico: 'none', plum: 'none', magnifier: 'box', camera: { x: E.slots.storage_box.x - 960, y: 60, zoom: 1.3 } }), 0],
    ['magnifier on bench', D({ pico: 'none', plum: 'none', magnifier: 'bench', camera: { x: -200, y: 60, zoom: 1.3 } }), 0], ['board content A · scale 1', D({ content: 'lens', pico: 'none', plum: 'none' }), 0],
    ['board content B · scale 1.3 moved', D({ content: 'orbit', pico: 'none', plum: 'none', place: { display_board: { x: E.slots.display_board.x - 90, y: E.slots.display_board.y + 30, scale: 1.3 } } }), 0],
    ['Pico behind bench · Plum in front', D({ pico: 'behind', plum: 'front', actions: { pico: 'explain', plum: 'listen' } }), 1.1], ['Plum behind bench · Pico in front', { ...D({ pico: 'front', plum: 'behind', actions: { pico: 'think', plum: 'point' } }), items: D({ pico: 'front', plum: 'behind', actions: { pico: 'think', plum: 'point' } }).items.map((it) => (it.id === 'pico' ? { ...it, x: E.slots.support.x + 150, facing: -25 } : it.id === 'plum' ? { ...it, x: E.slots.lead.x, facing: 25 } : it)) }, 0.8],
    ['foreground passes in front', { ...D({ pico: 'none', plum: 'none' }), items: [...D({ pico: 'none', plum: 'none' }).items, { id: 'pico', kind: 'character', rig: 'pico', action: 'walk', x: fgx, y: 900, facing: env === 'studio' ? 75 : -75 }] }, 0.3],
    ['focus_ring f18', D({ effect: 'focus_ring' }), 0.3], ['motion_trail f17', D({ effect: 'motion_trail', magnifier: 'ride', boxOpen: 1 }), 17 / FPS],
    ['impact_puff light 0.2 f7', D({ effect: 'impact_puff', effectInputs: { intensity: 0.2 }, camera: { x: -80, y: 60, zoom: 1.3 } }), 7 / FPS], ['impact_puff heavy 1.0 f9', D({ effect: 'impact_puff', effectInputs: { intensity: 1 }, camera: { x: -80, y: 60, zoom: 1.3 } }), 9 / FPS],
    ['scene_wipe f12 (cover)', wipe(12), 12 / FPS], ['scene_wipe f31 (uncover → other set)', wipe(31), 31 / FPS],
  ];
}
function doReview(only) {
  for (const env of K.ENV_IDS) {
    if (only && only !== env) continue;
    const T = tiles(env), cols = 4, tw = 480, th = 270, rows = Math.ceil(T.length / cols);
    let body = '';
    T.forEach(([name, scene, t, guides], i) => {
      const svg = frameSVG(scene, t, { guides: [...(guides ? K.sceneGuides(scene, t) : []), ...label(`${i + 1} · ${name}`, env)] });
      body += svg.replace('<svg ', `<svg x="${(i % cols) * tw}" y="${Math.floor(i / cols) * th}" `).replace(`width="${W}" height="${H}"`, `width="${tw}" height="${th}"`);
    });
    const sheet = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${cols * tw}" height="${rows * th}"><rect width="100%" height="100%" fill="#050929"/>${body}</svg>`;
    fs.writeFileSync(`${OUT}/${env}-contact-sheet.png`, raster(sheet).asPng());
    log('review: contact sheet', env, T.length, 'frames');
  }
  if (only) return;
  // transparent elements over light and dark backgrounds (props, foreground cut-outs, effects)
  const items = [
    { id: 'bench', kind: 'prop', prop: 'workbench', x: 380, y: 420 }, { id: 'm1', kind: 'prop', prop: 'magnifier', at: { item: 'bench', anchor: 'surface', u: 0.4, preset: 'rest' } },
    { id: 'board', kind: 'prop', prop: 'display_board', x: 960, y: 560, content: K.BOARD_CONTENT.lens }, { id: 'box', kind: 'prop', prop: 'storage_box', x: 1500, y: 420, state: { open: 1 } },
    { id: 'm2', kind: 'prop', prop: 'magnifier', at: { item: 'box', anchor: 'interior', preset: 'stow' } }, { id: 'm3', kind: 'prop', prop: 'magnifier', x: 1740, y: 330, scale: 1.4, rot: 20 },
    { id: 'f1', kind: 'effect', effect: 'focus_ring', start: -0.3, inputs: { target: { x: 300, y: 800 }, radius: 110 } }, { id: 'f2', kind: 'effect', effect: 'motion_trail', start: -18 / FPS, inputs: { path: [{ x: 520, y: 900 }, { x: 760, y: 640 }, { x: 1040, y: 860 }] } },
    { id: 'f3', kind: 'effect', effect: 'impact_puff', start: -8 / FPS, inputs: { point: { x: 1330, y: 900 }, intensity: 1 } }, { id: 'f4', kind: 'effect', effect: 'impact_puff', start: -6 / FPS, inputs: { point: { x: 1660, y: 900 }, intensity: 0.2, color: '#FFD9A8' } },
  ];
  const fg = (env, x) => { const p = new Pen(M.s(M.t(M.id(), x, 600), 0.25), 'fg'); K.ENVIRONMENTS[env].build.foreground(p, 0); return p.list; };
  for (const [name, bg] of [['light', '#F4F1EA'], ['dark', '#09134B']]) {
    const list = [...K.buildScene({ env: null, items }, 0).list];
    fs.writeFileSync(`${OUT}/transparent-over-${name}.png`, raster(svgOf(list, { bg }), 1280).asPng());
    fs.writeFileSync(`${OUT}/foreground-over-${name}.png`, raster(svgOf([...fg('studio', 240), ...fg('courtyard', 1200)], { bg }), 1280).asPng());
  }
  // magnifier gripped on an existing wing control (rig pivot wingTipL), lens passing over the scene
  const held = (action, t, extra = {}) => frameSVG(K.demoScene({ env: 'studio', magnifier: 'hand', pico: 'front', plum: 'none', actions: { pico: action }, inputs: { pico: extra }, camera: { x: 60, y: 40, zoom: 1.3 } }), t);
  const hb = [held('idle', 0.4), held('point', 0.75, { target: { x: 1320, y: 547 }, hold: 1.5 }), held('explain', 1.0), held('surprise', 0.2, { intensity: 1 })]
    .map((svg, i) => svg.replace('<svg ', `<svg x="${(i % 2) * 960}" y="${Math.floor(i / 2) * 540}" `).replace(`width="${W}" height="${H}"`, 'width="960" height="540"')).join('');
  fs.writeFileSync(`${OUT}/held-magnifier.png`, raster(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="1920" height="1080">${hb}</svg>`).asPng());
  log('review: transparency composites →', OUT);
}

// ---------------- numeric / pixel checks ----------------
function doChecks() {
  const R = { environments: {}, props: {}, effects: {}, rigs: {}, engine: {} };
  const none = { props: { workbench: false, display_board: false, storage_box: false }, pico: 'none', plum: 'none', magnifier: 'none' };
  for (const env of K.ENV_IDS) {
    const L = K.ENVIRONMENTS[env].camera, cams = [];
    for (const x of L.x) for (const y of L.y) for (const zoom of L.zoom) cams.push({ x, y, zoom });
    cams.push({ x: 0, y: 0, zoom: 1 });
    let minBg = 255, minFull = 255;
    for (const camera of cams) for (const t of [0, 7.3]) {
      minBg = Math.min(minBg, alphaStats(pixels(frameSVG(K.demoScene({ env, ...none, camera, hide: ['midground', 'foreground'] }), t))).min);
      minFull = Math.min(minFull, alphaStats(pixels(frameSVG(K.demoScene({ env, ...none, camera }), t))).min);
    }
    const fgA = alphaStats(pixels(frameSVG(K.demoScene({ env, ...none, hide: ['background', 'midground'] }), 0)));
    // foreground cut-outs must run off the frame at every limit pose (no exposed outer edge / loose end)
    const fgOff = cams.every((camera) => { const l = K.buildScene(K.demoScene({ env, ...none, camera, hide: ['background', 'midground'] }), 0).list, b = (re) => listBounds(l, (it) => re.test(it.part || ''));
      if (env === 'studio') { const d = b(/^door\.frame$/); return d.x0 <= 0 && d.x1 >= W && d.y0 <= 0 && d.y1 >= H; }
      const br = b(/^branch$/), rt = b(/^rail\.top$/), rp = b(/^rail\.(post|endpost)$/); return br.x0 <= -20 && rt.x1 >= W && rp.y1 >= H; });
    const det = (() => { let ok = true; for (const fx of K.EFFECT_IDS) { const sc = K.demoScene({ env, effect: fx, magnifier: fx === 'motion_trail' ? 'ride' : 'bench', actions: { pico: 'explain', plum: 'walk' } }); let last; for (let f = 0; f <= 23; f++) last = JSON.stringify(K.buildScene(K.resolveScene(sc, f / FPS), f / FPS).list); const direct = JSON.stringify(K.buildScene(K.resolveScene(sc, 23 / FPS), 23 / FPS).list); let back; for (let f = 40; f >= 23; f--) back = JSON.stringify(K.buildScene(K.resolveScene(sc, f / FPS), f / FPS).list); ok = ok && last === direct && back === direct; } return ok; })();
    // every prop + effect usable in this environment (draws, stays inside frame at slots)
    const usable = {};
    for (const fx of K.EFFECT_IDS) usable[fx] = K.buildScene(K.demoScene({ env, effect: fx }), 12 / FPS).list.filter((it) => it.layer.startsWith('fx.')).length;
    for (const [pid, iid] of [['workbench', 'bench'], ['display_board', 'board'], ['storage_box', 'box'], ['magnifier', 'magnifier']]) usable[pid] = K.buildScene(K.demoScene({ env }), 0).list.filter((it) => it.layer.startsWith(iid + '.')).length;
    // occlusion: character behind vs in front of the bench (pixel test inside the front panel)
    const sc0 = K.demoScene({ env, pico: 'none', plum: 'none', magnifier: 'none', props: { display_board: false, storage_box: false }, hide: ['foreground'] });
    const occ = {};
    for (const rig of K.RIG_IDS) for (const where of ['behind', 'front']) {
      const sc = K.demoScene({ env, pico: 'none', plum: 'none', magnifier: 'none', props: { display_board: false, storage_box: false }, hide: ['foreground'] });
      sc.items.push({ id: rig, kind: 'character', rig, action: 'idle', x: K.ENVIRONMENTS[env].slots.workbench.x, y: 880 + (where === 'behind' ? -10 : 34), z: where === 'behind' ? 5 : 15, facing: 20 });
      const a = pixels(frameSVG(sc0, 0), 960), b = pixels(frameSVG(sc, 0), 960), d = diffStats(a, b), topY = (K.ENVIRONMENTS[env].slots.workbench.y - 124) / 2, panelY = (K.ENVIRONMENTS[env].slots.workbench.y - 40) / 2;
      const bx = K.ENVIRONMENTS[env].slots.workbench.x / 2, by = K.ENVIRONMENTS[env].slots.workbench.y / 2; let inPanel = 0; void topY; void panelY;
      for (let y = Math.round(by - 46); y < Math.round(by - 10); y++) for (let x = Math.round(bx - 120); x < Math.round(bx + 120); x++) { const i = (y * a.w + x) * 4; if (Math.abs(a.p[i] - b.p[i]) + Math.abs(a.p[i + 1] - b.p[i + 1]) + Math.abs(a.p[i + 2] - b.p[i + 2]) > 6) inPanel++; }
      occ[`${rig}_${where}`] = { changedPx: d.n, changedPxInsideFrontPanel: inPanel, pass: where === 'behind' ? d.n > 2000 && inPanel === 0 : inPanel > 300 };
    }
    R.environments[env] = { groundY: K.ENVIRONMENTS[env].groundY, cameraPosesTested: cams.length * 2, backgroundMinAlphaAtLimits: minBg, fullSetMinAlphaAtLimits: minFull, foregroundCutout: { transparentPx: fgA.min === 0, opaquePx: fgA.opaque }, foregroundRunsOffFrameAtAllPoses: fgOff, seekEqualsPlayAndBackwardScrub: det, drawsInThisSet: usable, occlusion: occ,
      pass: fgOff && minBg === 255 && minFull === 255 && fgA.min === 0 && fgA.opaque > 1000 && det && Object.values(usable).every((n) => n > 0) && Object.values(occ).every((o) => o.pass) };
  }
  // props: transparency, magnifier on bench / in box, lid scrub, board content alignment
  const solo = (items, T = 0, width = 960) => pixels(svgOf(K.buildScene({ env: null, items }, T).list), width);
  for (const id of K.PROP_IDS) { const a = alphaStats(solo([{ id, kind: 'prop', prop: id, x: 960, y: 700, scale: 1.5 }])); R.props[id] = { alphaMin: a.min, opaquePx: a.opaque, transparentBackground: a.min === 0 && a.opaque > 500 }; }
  const box = (open, withMag) => [{ id: 'box', kind: 'prop', prop: 'storage_box', x: 960, y: 800, scale: 3, state: { open } }, ...(withMag ? [{ id: 'mag', kind: 'prop', prop: 'magnifier', at: { item: 'box', anchor: 'interior', preset: 'stow' } }] : [])];
  const lid = [0, 0.25, 0.5, 0.75, 1].map((o) => { const d = diffStats(solo(box(o, false)), solo(box(o, true))); return { open: o, magnifierPxVisible: d.n, lowestVisibleY: d.n ? d.y1 * 2 : null }; });
  const rimY = 800 - 86 * 3;
  R.props.storage_box.lidScrub = lid; R.props.storage_box.rimTopY = rimY;
  R.props.storage_box.pass = lid[0].magnifierPxVisible === 0 && lid[4].magnifierPxVisible > 500 && lid.every((l, i) => !i || l.magnifierPxVisible >= lid[i - 1].magnifierPxVisible) && lid.every((l) => l.lowestVisibleY === null || l.lowestVisibleY <= rimY + 3);
  const bench = [{ id: 'bench', kind: 'prop', prop: 'workbench', x: 700, y: 800, scale: 1.3 }, { id: 'mag', kind: 'prop', prop: 'magnifier', at: { item: 'bench', anchor: 'surface', u: 0.4, preset: 'rest' } }];
  const bl = K.buildScene({ env: null, items: bench }, 0), mb = listBounds(bl.list, (it) => it.layer.startsWith('mag.')), surfY = 800 - 114 * 1.3;
  const lensA = solo(bench, 0, 1920), lensB = solo([bench[0]], 0, 1920), lc = M.ap(bl.matrices.mag, 0, -100), li = (Math.round(lc[1]) * 1920 + Math.round(lc[0])) * 4;
  const md = diffStats(lensB, lensA); void mb;
  R.props.magnifier.onBench = { lowestMagnifierPixelRow: md.y1, surfaceY: +surfY.toFixed(2), gapPx: +(surfY - md.y1).toFixed(2) };
  R.props.magnifier.lens = { alphaAtLensCentreAlone: alphaStats(solo([{ id: 'm', kind: 'prop', prop: 'magnifier', x: 960, y: 700, scale: 3 }])).min, benchPixelThroughLens: [...lensA.p.slice(li, li + 4)], benchPixelNoLens: [...lensB.p.slice(li, li + 4)] };
  R.props.magnifier.lens.lensAlpha = +(lensA.p[li + 3] / 255).toFixed(3);
  R.props.magnifier.pass = Math.abs(surfY - md.y1) <= 1.6 && R.props.magnifier.transparentBackground && lensA.p[li + 3] / 255 < 0.35;
  R.props.workbench.pass = R.props.workbench.transparentBackground;
  const align = [];
  for (const [x, y, scale] of [[600, 700, 0.7], [960, 760, 1], [1200, 820, 1.4]]) for (const key of ['corners', 'lens']) {
    const o = K.buildScene({ env: null, items: [{ id: 'board', kind: 'prop', prop: 'display_board', x, y, scale, content: K.BOARD_CONTENT[key] }] }, 0), c = K.PROPS.display_board.anchors.content;
    const cb = listBounds(o.list, (it) => it.layer === 'board.content' && it.part === 'content'), sb = listBounds(o.list, (it) => it.part === 'surface');
    const exp = { x0: x + c.x * scale, y0: y + c.y * scale, x1: x + (c.x + c.w) * scale, y1: y + (c.y + c.h) * scale };
    const err = key === 'corners' ? Math.max(Math.abs(cb.x0 - exp.x0), Math.abs(cb.y0 - exp.y0), Math.abs(cb.x1 - exp.x1), Math.abs(cb.y1 - exp.y1)) : 0;
    align.push({ scale, content: key, cornerErrorPx: +err.toFixed(4), insideSurface: cb.x0 >= sb.x0 && cb.x1 <= sb.x1 && cb.y0 >= sb.y0 && cb.y1 <= sb.y1, insetPerScale: +((cb.x0 - sb.x0) / scale).toFixed(2), emptyWithoutContent: K.buildScene({ env: null, items: [{ id: 'board', kind: 'prop', prop: 'display_board', x, y, scale }] }, 0).list.every((it) => it.layer !== 'board.content') });
  }
  R.props.display_board.contentAlignment = align;
  R.props.display_board.pass = align.every((a) => a.cornerErrorPx < 0.01 && a.insideSurface && a.emptyWithoutContent) && R.props.display_board.transparentBackground;
  // effects
  const fxList = (id, t, inputs) => K.buildScene({ env: null, items: [{ id: 'fx', kind: 'effect', effect: id, inputs }] }, t).list;
  const numDiff = (a, b) => { if (a.length !== b.length) return Infinity; let d = 0; a.forEach((it, i) => { d = Math.max(d, Math.abs((it.alpha ?? 1) - (b[i].alpha ?? 1))); it.d.forEach((c, j) => c.forEach((v, k) => { if (k) d = Math.max(d, Math.abs(v - b[i].d[j][k])); })); }); return d; };
  { const inf = K.effectInfo('focus_ring'), T = inf.duration, base = fxList('focus_ring', 0); let join = 0, joinStep = 0, inside = 0;
    const pm = (t) => pixels(svgOf(fxList('focus_ring', t)), 480), md2 = (a, b) => { let s = 0; for (let i = 0; i < a.p.length; i++) s += Math.abs(a.p[i] - b.p[i]); return s / a.p.length; }; // mean pixel step
    for (let j = 1; j <= 3; j++) { join = Math.max(join, numDiff(base, fxList('focus_ring', j * T))); joinStep = Math.max(joinStep, md2(pm(j * T - 1 / FPS), pm(j * T))); }
    for (let f = 1; f < inf.frames; f++) inside = Math.max(inside, md2(pm((f - 1) / FPS), pm(f / FPS)));
    const im = pixels(svgOf(fxList('focus_ring', 0.3, { target: { x: 960, y: 540 }, radius: 200 })), 960); let centre = 0; for (let y = 210; y < 330; y++) for (let x = 420; x < 540; x++) if (Math.hypot(x - 480, y - 270) < 62) centre = Math.max(centre, im.p[(y * 960 + x) * 4 + 3]);
    const big = listBounds(fxList('focus_ring', 0, { radius: 200, color: '#ED4BA4' })), small = listBounds(fxList('focus_ring', 0, { radius: 60 }));
    R.effects.focus_ring = { frames: inf.frames, mode: inf.mode, joinError3Joins: join, meanPixelStepAcrossJoin: +joinStep.toFixed(4), maxMeanPixelStepInside: +inside.toFixed(4), centreMaxAlphaWithin0_62R: centre, radiusInput: { r60Width: +small.w.toFixed(1), r200Width: +big.w.toFixed(1) }, colorInput: fxList('focus_ring', 0, { color: '#ED4BA4' })[1].fill, pass: join < 1e-6 && joinStep <= inside * 1.05 + 1e-9 && centre === 0 && big.w > small.w * 2 }; }
  { const inf = K.effectInfo('motion_trail'), fwd = [], bwd = []; for (let f = 0; f <= inf.frames; f++) fwd.push(JSON.stringify(fxList('motion_trail', f / FPS))); for (let f = inf.frames; f >= 0; f--) bwd[f] = JSON.stringify(fxList('motion_trail', f / FPS));
    const tailA = []; for (let f = 0; f <= inf.frames; f++) { const l = fxList('motion_trail', f / FPS).find((it) => it.part === 'trail.tail'); tailA.push(l ? +(l.alpha ?? 1).toFixed(3) : 0); }
    const arr = inf.events.find((e) => e.name === 'arrive').t, end = K.trailPoint({}, arr), a = alphaStats(pixels(svgOf(fxList('motion_trail', 14 / FPS))));
    R.effects.motion_trail = { frames: inf.frames, mode: inf.mode, scrubForwardEqualsBackward: fwd.every((s, i) => s === bwd[i]), emptyAtStart: fwd[0] === '[]', emptyAfterArrival: fwd[inf.frames] === '[]', tailAlphaPerFrame: tailA, pointAtArrive: [+end.x.toFixed(1), +end.y.toFixed(1)], ownTransparentLayer: a.min === 0 && a.max > 0, pass: fwd.every((s, i) => s === bwd[i]) && fwd[0] === '[]' && fwd[inf.frames] === '[]' && tailA[inf.frames - 1] < tailA[10] && a.min === 0 }; }
  { const m = (I) => { const inf = K.effectInfo('impact_puff', { intensity: I }); let maxW = 0, blobs = 0; for (let f = 0; f < inf.frames; f++) { const l = fxList('impact_puff', f / FPS, { intensity: I }); const b = listBounds(l); if (l.length) maxW = Math.max(maxW, b.w); blobs = Math.max(blobs, l.filter((it) => it.part === 'puff.light').length); }
      const last = fxList('impact_puff', (inf.frames - 1) / FPS, { intensity: I }); return { frames: inf.frames, maxBlobs: blobs, maxSpreadPx: +maxW.toFixed(1), lastFrameMaxAlpha: +Math.max(0, ...last.map((it) => it.alpha ?? 1)).toFixed(3), emptyAtEnd: fxList('impact_puff', inf.duration, { intensity: I }).length === 0 }; };
    const lo = m(0.15), hi = m(1); R.effects.impact_puff = { light_0_15: lo, heavy_1_0: hi, pass: hi.maxSpreadPx > lo.maxSpreadPx * 1.5 && hi.maxBlobs > lo.maxBlobs && hi.frames > lo.frames && lo.emptyAtEnd && hi.emptyAtEnd && lo.lastFrameMaxAlpha < 0.06 && hi.lastFrameMaxAlpha < 0.06 }; }
  { const inf = K.effectInfo('scene_wipe'), cov = K.wipeCovered({}), out = {};
    for (const direction of ['ltr', 'rtl']) for (const shape of ['chevron', 'slant']) {
      const st = (f) => alphaStats(pixels(svgOf(fxList('scene_wipe', f / FPS, { direction, shape })), 960)), covered = [];
      for (let f = 0; f <= inf.frames; f++) if (st(f).min === 255) covered.push(f);
      const a = pixels(frameSVG(K.demoScene({ env: 'studio', effect: 'scene_wipe', effectInputs: { direction, shape } }), cov.t0)), b = pixels(frameSVG(K.demoScene({ env: 'courtyard', effect: 'scene_wipe', effectInputs: { direction, shape } }), cov.t0));
      out[`${direction}_${shape}`] = { startMaxAlpha: st(0).max, endMaxAlpha: st(inf.frames).max, fullyOpaqueFrames: covered, f1LeadingSide: (() => { const im = pixels(svgOf(fxList('scene_wipe', 8 / FPS, { direction, shape })), 96); return im.p[(27 * 96 + 4) * 4 + 3] > im.p[(27 * 96 + 91) * 4 + 3] ? 'left-first' : 'right-first'; })(), swapAtCoveredFrameDiffPx: diffStats(a, b).n };
    }
    R.effects.scene_wipe = { frames: inf.frames, mode: inf.mode, coveredMarker: inf.events.find((e) => e.name === 'covered'), coveredWindowFrames: [Math.round(cov.t0 * FPS), Math.round(cov.t1 * FPS)], variants: out,
      pass: Object.entries(out).every(([k, v]) => v.startMaxAlpha === 0 && v.endMaxAlpha === 0 && v.fullyOpaqueFrames.length >= 1 && v.fullyOpaqueFrames.includes(Math.round(cov.t0 * FPS)) && v.swapAtCoveredFrameDiffPx === 0 && v.f1LeadingSide === (k.startsWith('ltr') ? 'left-first' : 'right-first')) }; }
  for (const id of K.EFFECT_IDS) { const a = alphaStats(pixels(svgOf(fxList(id, 10 / FPS)))); R.effects[id].transparentLayer = a.min === 0; R.effects[id].events = K.effectInfo(id).events.map((e) => `${e.name}@${e.t.toFixed(3)}`); }
  // rigs through the usual player entry
  for (const [rig, action] of [['pico', 'explain'], ['plum', 'walk']]) { const info = K.actionInfo(rig, action, {}); let fills = 0, moved = 0, prev = null; for (let f = 0; f <= info.frames; f += 6) { const ev = K.evaluate({ rig, action, time: f / FPS, facing: 30 }); const l = K.buildCharacter(ev.ch, ev.pose, ev.place, { time: f / FPS }).list; fills = l.filter((it) => it.op === 'fill').length; const s = JSON.stringify(ev.pose); if (prev && s !== prev) moved++; prev = s; } R.rigs[rig] = { action, frames: info.frames, fillsPerFrame: fills, poseChangedSamples: moved, pass: fills > 20 && moved > 2 }; }
  R.engine = { publicEntry: ['buildScene', 'drawScene', 'sceneEvents', 'sceneEnd', 'demoScene'].every((k) => typeof K[k] === 'function'), ids: { environments: K.ENV_IDS, props: K.PROP_IDS, effects: K.EFFECT_IDS } };
  fs.writeFileSync(`${OUT}/scene-report.json`, JSON.stringify(R, null, 2));
  for (const g of ['environments', 'props', 'effects', 'rigs']) log(g, Object.entries(R[g]).map(([k, v]) => `${k}:${v.pass ? 'PASS' : 'FAIL'}`).join('  '));
  return R;
}

// ---------------- review timeline (shared by preview) ----------------
const TL = { ring: 2.2, lid: 2.4, fly: 3.2, shut: 4.7, wipe: 6.0, end: 7.4 };
function reviewScene(envA, T) {
  const cov = K.wipeCovered({}), env = T < TL.wipe + cov.t0 ? envA : other(envA), E = K.ENVIRONMENTS[env], s = 1;
  const tr = { frames: 34 }, arrive = K.effectInfo('motion_trail', tr).events[1].t, lt = T - TL.fly, flying = lt > 0 && lt < arrive;
  const open = T < TL.shut ? K.lidMotion(T - TL.lid) : K.lidMotion(T - TL.shut, { from: 1, to: 0, dur: 0.32 });
  const sc = K.demoScene({ env, scale: s, boxOpen: open, magnifier: 'none', pico: 'behind', plum: 'front', actions: { pico: 'point', plum: 'surprise' }, content: env === envA ? 'lens' : 'orbit',
    camera: K.cameraAt([{ t: 0, x: -240, y: -50 }, { t: 1.5, x: 240, y: 50 }, { t: 2.4, x: 0, y: 0 }, { t: 5.2, x: 0, y: 0 }, { t: 5.9, x: 40, y: 10, zoom: 1.1 }, { t: 6.6, x: 0, y: 0, zoom: 1 }], T) });
  const B = E.slots.storage_box, Q = E.slots.workbench, D = E.slots.display_board;
  const pA = { x: B.x - 56.5 * s, y: B.y - 60.6 * s }, pB = { x: Q.x + 60 * s, y: Q.y - 133.57 * s }, pathIn = { ...tr, path: [pA, { x: (pA.x + pB.x) / 2, y: Math.min(pA.y, pB.y) - 300 }, pB], width: 26 };
  const boardC = { x: D.x, y: D.y - 315 * s };
  for (const it of sc.items) { if (it.id === 'pico') Object.assign(it, { start: TL.ring, inputs: { target: boardC, hold: 2.2 } }); if (it.id === 'plum') Object.assign(it, { start: TL.fly + arrive, inputs: { intensity: 0.7, source: { x: pB.x + 96, y: pB.y } } }); }
  const mag = { id: 'magnifier', kind: 'prop', prop: 'magnifier', z: 40 };
  if (lt <= 0) sc.items.push({ ...mag, at: { item: 'box', anchor: 'interior', preset: 'stow' } });
  else if (flying) { const q = K.trailPoint(pathIn, lt), u = q.u, rot = lerp(80, 74.68, u) - 360 * easeInOut(u); sc.items.push(u < 0.2 ? { ...mag, rot: rot - 0, at: { item: 'box', anchor: 'interior', dx: (q.x - B.x) / s, dy: (q.y - B.y) / s + 24 } } : { ...mag, x: q.x, y: q.y, rot, scale: s, slot: 'front' }); }
  else sc.items.push({ ...mag, at: { item: 'bench', anchor: 'surface', u: 0.62, preset: 'rest' } });
  sc.items.push({ id: 'ring', kind: 'effect', effect: 'focus_ring', start: TL.ring, inputs: { target: boardC, radius: 150, opacity: smooth(seg(T, TL.ring, TL.ring + 0.25)) * (1 - smooth(seg(T, TL.ring + 3.3, TL.ring + 3.6))) }, hidden: T <= TL.ring || T >= TL.ring + 3.6 }); // faded in / out, never cut
  sc.items.push({ id: 'trail', kind: 'effect', effect: 'motion_trail', start: TL.fly, inputs: pathIn });
  sc.items.push({ id: 'puff1', kind: 'effect', effect: 'impact_puff', start: TL.fly + arrive, inputs: { point: { x: pB.x + 96.45 * s, y: Q.y - 114 * s }, intensity: 0.3 } });
  sc.items.push({ id: 'puff2', kind: 'effect', effect: 'impact_puff', start: TL.shut + 0.2, inputs: { point: { x: B.x, y: B.y - 82 * s }, intensity: 1, color: env === 'courtyard' ? '#FFE3AE' : '#DCE6FF' } });
  sc.items.push({ id: 'wipe', kind: 'effect', effect: 'scene_wipe', start: TL.wipe, inputs: { direction: envA === 'studio' ? 'ltr' : 'rtl', shape: envA === 'studio' ? 'chevron' : 'slant', color: envA === 'studio' ? '#FF851D' : '#243CDB' } });
  return sc;
}
async function encode(file, frames, renderFrame) {
  const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'ignore', 'ignore'] });
  for (let f = 0; f < frames; f++) { const img = raster(renderFrame(f / FPS)); if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  const probe = spawnSync(ffmpegPath, ['-i', file], { encoding: 'utf8' }).stderr;
  return { file, frames, duration: (probe.match(/Duration: ([0-9:.]+)/) || [])[1], video: (probe.match(/Video: [^\n]+/) || [])[0] };
}
async function doPreview(only) {
  const res = [];
  for (const env of K.ENV_IDS) {
    if (only && only !== env) continue;
    const evs = K.sceneEvents(reviewScene(env, 0)).filter((e) => e.kind === 'effect');
    res.push(await encode(`${OUT}/${env}-review.mp4`, Math.round(TL.end * FPS), (T) => {
      const sc = reviewScene(env, T), recent = evs.filter((e) => e.t <= T + 1e-6 && T - e.t < 0.6).slice(-4).map((e, i) => ({ k: 'text', text: `◆ ${e.name}`, x: W - 40, y: 56 + i * 28, size: 20, fill: '#FFD244', align: 'right', weight: 700 }));
      return frameSVG(sc, T, { guides: [{ k: 'text', text: `${K.ENVIRONMENTS[sc.env].name} · scene kit review`, x: 40, y: 56, size: 28, fill: '#FFFFFF', weight: 800 }, { k: 'text', text: `t ${T.toFixed(3)} s · frame ${Math.round(T * FPS)} · REVIEW PREVIEW (labels are overlays, not art)`, x: 40, y: 92, size: 18, fill: '#FFFFFF', weight: 500 }, ...recent] });
    }));
    fs.writeFileSync(`${OUT}/${env}-review-events.json`, JSON.stringify({ end: TL.end, timeline: TL, events: K.sceneEvents(reviewScene(env, 0)) }, null, 2));
  }
  fs.writeFileSync(`${OUT}/preview-report${only ? '-' + only : ''}.json`, JSON.stringify(res, null, 2));
  log('preview:', JSON.stringify(res));
}
async function doAlpha() {
  const rep = [];
  for (const id of K.EFFECT_IDS) {
    const info = K.effectInfo(id), frames = info.mode === 'loop' ? info.frames : info.frames + 1, file = `${PUB}/effects/${id}.webm`;
    const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '60', '-i', '-', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0', file], { stdio: ['pipe', 'ignore', 'ignore'] });
    for (let f = 0; f < frames; f++) { const img = raster(svgOf(K.buildScene({ env: null, items: [{ id: 'fx', kind: 'effect', effect: id }] }, f / FPS).list)); if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
    const raw = spawnSync(ffmpegPath, ['-v', 'error', '-c:v', 'libvpx-vp9', '-i', file, '-vf', 'select=eq(n\\,10)', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 64 << 20 }).stdout;
    let zero = 0, some = 0; for (let i = 3; i < raw.length; i += 4) { if (raw[i] === 0) zero++; else some++; }
    rep.push({ file, frames, bytes: fs.statSync(file).size, decodedFrame10: { transparentPx: zero, visiblePx: some, realAlpha: raw.length === W * H * 4 && zero > 1000 && some > 100 } });
  }
  fs.writeFileSync(`${OUT}/effects-alpha-report.json`, JSON.stringify(rep, null, 2));
  log('alpha:', JSON.stringify(rep));
}

// ---------------- motion profile of the ENCODED clips: frame-to-frame change, single-frame pop detector ----------------
function doMotion() {
  const rep = {};
  for (const env of K.ENV_IDS) {
    const file = `${OUT}/${env}-review.mp4`; if (!fs.existsSync(file)) continue;
    const w = 160, h = 90, raw = spawnSync(ffmpegPath, ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 256 << 20 }).stdout;
    const n = Math.floor(raw.length / (w * h)), d = [];
    for (let f = 1; f < n; f++) { let s = 0; const a = (f - 1) * w * h, b = f * w * h; for (let i = 0; i < w * h; i++) s += Math.abs(raw[b + i] - raw[a + i]); d.push(s / (w * h)); }
    const wipe = [Math.round(TL.wipe * FPS) - 1, Math.round((TL.wipe + 0.7) * FPS) + 1], pops = [];
    for (let i = 1; i < d.length - 1; i++) { const f = i + 1; if (f >= wipe[0] && f <= wipe[1]) continue; const nb = Math.max(d[i - 1], d[i + 1], 0.15); if (d[i] > 3 * nb && d[i] > 1) pops.push({ frame: f, step: +d[i].toFixed(2), neighbours: [+d[i - 1].toFixed(2), +d[i + 1].toFixed(2)] }); }
    const top = d.map((v, i) => [i + 1, +v.toFixed(2)]).filter(([f]) => f < wipe[0] || f > wipe[1]).sort((p, q) => q[1] - p[1]).slice(0, 5);
    rep[env] = { framesDecoded: n, meanStep: +(d.reduce((p, q) => p + q, 0) / d.length).toFixed(3), largestStepsOutsideWipe: top, singleFramePopsOutsideWipe: pops, pass: n === Math.round(TL.end * FPS) && pops.length === 0 };
  }
  fs.writeFileSync(`${OUT}/motion-report.json`, JSON.stringify(rep, null, 2)); log('motion:', JSON.stringify(rep));
}

const cmd = process.argv[2] || 'all', arg = process.argv[3], t0 = Date.now();
if (cmd === 'export' || cmd === 'all') doExport();
if (cmd === 'review' || cmd === 'all') doReview(arg);
if (cmd === 'checks' || cmd === 'all') doChecks();
if (cmd === 'alpha' || cmd === 'all') await doAlpha();
if (cmd === 'preview' || cmd === 'all') await doPreview(arg);
if (cmd === 'motion' || cmd === 'all') doMotion();
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
