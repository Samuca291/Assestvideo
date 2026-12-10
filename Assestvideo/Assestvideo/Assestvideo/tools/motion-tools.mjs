// Animações reutilizáveis — local tools (free/local only). Same stack as tools/invest-tools.mjs (engine → SVG → resvg → ffmpeg-static).
//   node tools/motion-tools.mjs export                     → examples/motions/*.json, public/kit/animacoes.json (registry), public/kit/scene.json, public/kit/motions/<id>.thumb.png
//   node tools/motion-tools.mjs render <config.json> [--t s] [--type still|clip] [--out file] [--width px]   → still PNG or 60 FPS H.264 clip from a shot config (no interface needed)
//   node tools/motion-tools.mjs previews [prefix]           → review/motions/<id>.preview.mp4, <id>.rebind.mp4, combined.preview.mp4, combined.rebind.mp4 (+ .events.json)
//   node tools/motion-tools.mjs checks                      → review/motions/motion-report.json (numeric acceptance checks)
//   node tools/motion-tools.mjs clipcheck                   → frames decoded from the encoded previews vs direct seek(t) renders, single-frame pop detector
//   node tools/motion-tools.mjs sheet                       → review/motions/contact-sheet.png, tiled from frames decoded from the encoded review clips
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import * as K from '../src/kit/engine.js';
import { sceneToSVG } from '../src/kit/render.js';

const OUT = 'review/motions', PUB = 'public/kit', EX = 'examples/motions', FPS = 60, W = 1920, H = 1080, PAGE = '#09134B';
const FONT = { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' };
for (const d of [OUT, `${PUB}/motions`, EX]) fs.mkdirSync(d, { recursive: true });
const raster = (svg, width) => new Resvg(svg, { font: FONT, ...(width ? { fitTo: { mode: 'width', value: width } } : {}) }).render();
const log = (...a) => console.log(...a);
const svgOf = (list, bg = null, guides = []) => sceneToSVG({ w: W, h: H, bg, items: [{ k: 'list', list }, ...guides] });
const shotSVG = (cfg, T, bg) => svgOf(K.buildShot(cfg, T).list, bg);
const readJSON = (f) => { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (c.next && c.next.$ref) c.next = readJSON(path.resolve(path.dirname(f), c.next.$ref)); return c; };
const clipName = (name) => (name.includes('.') ? name : `${name}.preview`);
const EXS = K.motionExamples(), NAMES = Object.keys(EXS);
const r3 = (v) => +(+v).toFixed(3);

// ---------------- export: examples, registry, thumbnails ----------------
function doExport() {
  for (const n of NAMES) fs.writeFileSync(`${EX}/${n}.json`, JSON.stringify({ ...EXS[n], output: { type: 'clip', file: `${OUT}/${clipName(n)}.mp4` } }, null, 2) + '\n');
  const reg = { category: K.MOTION_CATEGORY, filters: K.MOTION_FILTERS, fps: FPS, space: 'scene px, 1920×1080, origin top-left, x → right, y ↓ (same as the rigs)',
    timeline: 'a motion is an item of the shot: { id, kind: "motion", motion: "<id>", start (s), speed, inputs } in "items" — same format as props / characters / effects',
    shot: 'config = { scene, camera: { mode }, actor, items, paths, surfaces, overlay, end, next } → K.buildShot(cfg, t) / K.drawShot(ctx, cfg, t); END = K.shotEnd(cfg); EV = K.shotEvents(cfg); problems = K.validateShot(cfg)',
    render: 'node tools/motion-tools.mjs render examples/motions/<config>.json', combined: ['examples/motions/combined.json', 'examples/motions/combined.rebind.json'],
    shapes: Object.fromEntries(K.SHAPE_IDS.map((id) => [id, { name: K.SHAPES[id].name, pivot: K.SHAPES[id].pivot, d: K.SHAPES[id].d, fill: K.SHAPES[id].fill }])), grips: K.GRIPS, easings: K.EASINGS, motions: K.motionCatalog() };
  fs.writeFileSync(`${PUB}/animacoes.json`, JSON.stringify(reg, null, 2) + '\n');
  fs.writeFileSync(`${PUB}/scene.json`, JSON.stringify(K.sceneKitManifest(), null, 2));
  const at = { look_at_target: 3.6, pick_up_and_show: 2.0, detail_to_scene: 2.15, follow_path: 2.0, shape_morph: 1.2, ambient_breeze: 1.0 };
  for (const id of K.MOTION_IDS) fs.writeFileSync(`${PUB}/motions/${id}.thumb.png`, raster(shotSVG(EXS[id], at[id], PAGE), 480).asPng());
  log('export:', NAMES.length, 'example configs →', EX, '· registry →', `${PUB}/animacoes.json`, '+ scene.json · thumbs →', `${PUB}/motions/`);
}

// ---------------- render from a config (the documented AI workflow) ----------------
async function encode(file, frames, renderFrame) {
  const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'ignore', 'ignore'] });
  for (let f = 0; f < frames; f++) { const img = raster(renderFrame(f / FPS)); if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  const probe = spawnSync(ffmpegPath, ['-i', file], { encoding: 'utf8' }).stderr;
  return { file, frames, duration: (probe.match(/Duration: ([0-9:.]+)/) || [])[1], video: (probe.match(/Video: [^\n]+/) || [])[0] };
}
async function renderCfg(cfg, o, base) {
  const problems = K.validateShot(cfg);
  if (problems.length) { log('validation:'); problems.forEach((p) => log('  ✗', p)); if (!process.argv.includes('--force')) { process.exitCode = 2; return { problems }; } }
  const END = +(o.duration ?? K.shotEnd(cfg)), EV = K.shotEvents(cfg);
  if ((o.type || 'clip') === 'still') {
    const t = +(o.t ?? 0), out = o.file || `${OUT}/${base}.png`;
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, raster(shotSVG(cfg, t, process.argv.includes('--alpha') ? null : PAGE), o.width ? +o.width : undefined).asPng()); // --alpha keeps native transparency (no page colour)
    log('render still:', out, `t=${t}`); return { file: out, t };
  }
  const out = o.file || `${OUT}/${base}.mp4`; fs.mkdirSync(path.dirname(out), { recursive: true });
  const t0 = Date.now(), res = await encode(out, Math.round(END * FPS), (T) => shotSVG(cfg, T, PAGE));
  fs.writeFileSync(out.replace(/\.mp4$/, '.events.json'), JSON.stringify({ END, EV }, null, 2));
  log('render clip:', JSON.stringify({ ...res, seconds: r3((Date.now() - t0) / 1000) })); return res;
}
async function doPreviews(prefix) {
  const rep = {};
  for (const n of NAMES) { if (prefix && !n.startsWith(prefix)) continue; rep[n] = await renderCfg(readJSON(`${EX}/${n}.json`), { type: 'clip', file: `${OUT}/${clipName(n)}.mp4` }, n); }
  fs.writeFileSync(`${OUT}/previews-report${prefix ? '-' + prefix.replace(/\W/g, '_') : ''}.json`, JSON.stringify(rep, null, 2));
}

// ---------------- acceptance checks (numeric) ----------------
const fillsOf = (list) => list.filter((it) => it.op === 'fill');
function listDiff(a, b) { // max coordinate difference between two draw lists of identical structure (Infinity if the structure differs)
  if (a.length !== b.length) return Infinity; let mx = 0;
  for (let i = 0; i < a.length; i++) { const p = a[i].d, q = b[i].d; if (!p !== !q) return Infinity; if (!p) continue; if (p.length !== q.length) return Infinity; for (let k = 0; k < p.length; k++) for (let j = 1; j < p[k].length; j++) mx = Math.max(mx, Math.abs(p[k][j] - q[k][j])); }
  return mx;
}
const key = (cfg, T) => JSON.stringify(K.buildShot(cfg, T).list);
const itemAt = (cfg, id, T) => K.resolveMotions(K.shotScene(cfg, T), T).items.find((q) => q && q.id === id && q.kind !== 'motion');
const mot = (cfg, id) => cfg.items.find((q) => q.id === id);
const strip = (cfg, ids) => ({ ...cfg, items: cfg.items.filter((q) => !ids.includes(q.id)) });
const ok = (o) => { o.pass = Object.entries(o).every(([k, v]) => !/^ok/.test(k) || v === true); return o; };
function doChecks() {
  const R = {};
  // registry / catalog / configs
  const man = K.sceneKitManifest(), reg = fs.existsSync(`${PUB}/animacoes.json`) ? JSON.parse(fs.readFileSync(`${PUB}/animacoes.json`, 'utf8')) : null;
  R.catalog = ok({ ids: K.MOTION_IDS, labels: K.MOTION_IDS.map((id) => K.MOTIONS[id].label), filters: K.MOTION_IDS.map((id) => K.MOTIONS[id].filter),
    okSixEntries: K.MOTION_IDS.length === 6 && man.catalog[K.MOTION_CATEGORY].length === 6 && Object.keys(man.motions).length === 6, okRegistryFile: !!reg && reg.motions.length === 6 && reg.motions.every((m) => m.source && m.parameters.length && m.preview),
    okSourcesExist: K.motionCatalog().every((m) => fs.existsSync(m.source.split('#')[0])), okExamplesOnDisk: NAMES.every((n) => fs.existsSync(`${EX}/${n}.json`)),
    okValidExamples: NAMES.every((n) => K.validateShot(EXS[n]).length === 0), validation: Object.fromEntries(NAMES.map((n) => [n, K.validateShot(EXS[n])]).filter(([, v]) => v.length)),
    okReopenFromDisk: NAMES.every((n) => fs.existsSync(`${EX}/${n}.json`) && key(readJSON(`${EX}/${n}.json`), 1.7) === key(EXS[n], 1.7)),
    okExistingLoader: ['follow_path', 'ambient_breeze', 'shape_morph', 'look_at_target'].every((n) => JSON.stringify(K.buildScene({ ...K.investScene(EXS[n], 1.3), paths: EXS[n].paths, envTime: EXS[n].envTime }, 1.3).list) === key(EXS[n], 1.3)) });
  // seek == play-through == backward scrub (target, attachment, pose, loop phase) for every example
  R.seek = ok(Object.fromEntries(NAMES.map((n) => { const cfg = EXS[n], f = Math.min(150, Math.round(K.shotEnd(cfg) * FPS) - 20); let fw; for (let i = 0; i <= f; i += 3) fw = key(cfg, i / FPS); fw = key(cfg, f / FPS); let bw; for (let i = f + 18; i >= f; i -= 3) bw = key(cfg, i / FPS); return ['ok_' + n, fw === key(cfg, f / FPS) && bw === fw]; })));
  // 1 look_at_target — both rigs
  R.look_at_target = {};
  for (const [n, actor, mid] of [['look_at_target', 'pico', 'gaze_box'], ['look_at_target.rebind', 'plum', 'olhar']]) {
    const cfg = EXS[n], m = mot(cfg, mid), inf = K.motionInfo('look_at_target', m.inputs), bare = strip(cfg, [mid]); // baseline = the same shot without THIS gaze (the actor's body action and any earlier gaze stay)
    const st = (c, T) => K.actorState(K.shotScene(c, T), actor, T), S = [];
    for (let f = 0; f <= Math.round((inf.duration + 0.3) * FPS); f++) { const T = m.start + f / FPS, a = st(cfg, T), b = st(bare, T), tg = K.refPoint(K.shotScene(cfg, T), m.inputs.target, T); S.push({ f, gx: a.pose.gx - b.pose.gx, yaw: a.pose.headYaw - b.pose.headYaw, absYaw: a.pose.headYaw, dir: Math.sign(tg.x - a.pivots.head[0]), body: Math.max(...['wLe', 'wRe', 'wLa', 'squash', 'ty', 'tx', 'lean', 'yaw', 'open', 'blink', 'lidL', 'lidR'].map((k) => Math.abs(a.pose[k] - b.pose[k]))) }); }
    const first = (k, thr) => (S.find((q) => Math.abs(q[k]) >= thr) || { f: -1 }).f, mid2 = S[Math.round(S.length * 0.4)], bl = K.blinkEvents(actor, m.start, m.start + inf.duration)[0];
    const lids = (c) => (bl == null ? -1 : K.buildShot(c, bl + 0.06).list.filter((it) => /lidClosed/.test(it.part || '') && it.layer.startsWith(actor)).length);
    R.look_at_target[n] = ok({ rig: actor, target: m.inputs.target, release: m.inputs.release, eyesStartFrame: first('gx', 0.05), headStartFrame: first('yaw', 0.5), okEyesLeadHeadFollows: first('gx', 0.05) >= 0 && first('yaw', 0.5) > first('gx', 0.05),
      maxHeadYawDeg: r3(Math.max(...S.map((q) => Math.abs(q.absYaw)))), okWithinNeckRange: S.every((q) => Math.abs(q.absYaw) <= 45.001), okLooksTowardTarget: Math.sign(mid2.gx) === mid2.dir && Math.sign(mid2.yaw) === mid2.dir,
      bodyActionMaxDiff: Math.max(...S.map((q) => q.body)), okComposesWithBodyAction: S.every((q) => q.body === 0), blinkAt: bl ?? null, closedLidsWith: lids(cfg), closedLidsWithout: lids(bare), okBlinkPreserved: bl == null || (lids(cfg) === lids(bare) && lids(cfg) > 0),
      residualAfterRelease: r3(Math.abs(S[S.length - 1].gx) + Math.abs(S[S.length - 1].yaw)), okReturnsToNeutral: Math.abs(S[S.length - 1].gx) + Math.abs(S[S.length - 1].yaw) < 1e-9,
      maxHeadStepDegPerFrame: r3(Math.max(...S.slice(1).map((q, i) => Math.abs(q.yaw - S[i].yaw)))), okNaturalHeadSpeed: Math.max(...S.slice(1).map((q, i) => Math.abs(q.yaw - S[i].yaw))) <= 8 }); // the existing turn action peaks at 9.5–12.3°/frame
  }
  // 2 pick_up_and_show — both rigs, contact + release, layering
  R.pick_up_and_show = {};
  for (const [n, actor, prop] of [['pick_up_and_show', 'pico', 'lupa'], ['pick_up_and_show.rebind', 'plum', 'caixa'], ['combined', 'ator', 'objeto'], ['combined.rebind', 'ator', 'objeto']]) {
    const cfg = EXS[n], m = mot(cfg, 'pegar'), ev = Object.fromEntries(K.motionInfo('pick_up_and_show', m.inputs).events.map((e) => [e.name, m.start + e.t])), so = K.pickupSolution(K.shotScene(cfg, 0), 'pegar');
    const gripW = (T) => { const it = itemAt(cfg, prop, T), s = (it.scale ?? 1), c = Math.cos((it.rot || 0) * Math.PI / 180), sn = Math.sin((it.rot || 0) * Math.PI / 180); return [it.x + (so.g[0] * c - so.g[1] * sn) * s, it.y + (so.g[0] * sn + so.g[1] * c) * s, it.rot || 0, !!it._heldBy]; };
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), f1 = 1 / FPS, tC = ev.contact, tip = (T) => K.actorState(K.shotScene(cfg, T), actor, T).pivots['wingTip' + so.S];
    const hold = (ev.show + ev.hold_end) / 2, L = K.buildScene(K.shotScene(cfg, hold), hold).list, iProp = L.findIndex((it) => it.layer.startsWith(prop + '.')), wing = `${actor}.wing.${so.S}`, iWingLast = L.map((it) => it.layer).lastIndexOf(wing), iBody = L.findIndex((it) => it.layer === `${actor}.body`);
    let iWingFront = iWingLast; while (iWingFront > 0 && L[iWingFront - 1].layer === wing) iWingFront--;
    const r = { rig: K.shotScene(cfg, 0).items.find((q) => q.id === actor).rig, prop: K.shotScene(cfg, 0).items.find((q) => q.id === prop).prop, wing: so.S, gripLocal: so.g, align: so.align, layer: so.layer, contactAt: r3(tC), contactIkErrorPx: r3(so.C.errorPx), okGripContact: so.C.errorPx < 0.75 && so.C.short < 0.01,
      propStepIntoContactPx: r3(d(gripW(tC - f1), gripW(tC))), propRotStepAtContactDeg: r3(Math.abs(gripW(tC - f1)[2] - gripW(tC)[2])), okWorldPositionKeptAtPickup: d(gripW(tC - f1), gripW(tC)) < 1e-6 && d(gripW(0), gripW(tC)) < 1e-6 && gripW(tC)[3] === true && gripW(tC - f1)[3] === false,
      gripToTipDuringHoldPx: r3(d(gripW(hold), tip(hold))), okFollowsWingDuringHold: d(gripW(hold), tip(hold)) < 1e-6, liftedByPx: r3(gripW(0)[1] - gripW(hold)[1]), okLiftedIntoShowPose: gripW(0)[1] - gripW(hold)[1] > 8,
      order: { body: iBody, prop: iProp, frontWingStart: iWingFront, wingEnd: iWingLast }, okLayeredAgainstWing: so.layer === 'grasp' ? iProp > iBody && iProp < iWingFront : iProp > iWingLast };
    if (ev.release != null) { const tR = ev.release, tgt = so.pl.p; Object.assign(r, { releaseAt: r3(tR), releaseIkErrorPx: r3(so.R.errorPx), propStepAtReleasePx: r3(d(gripW(tR - f1), gripW(tR))), okReleaseContinuous: d(gripW(tR - f1), gripW(tR)) < 12, releaseTargetErrorPx: r3(d(gripW(tR), tgt)), okWorldPositionKeptAtRelease: d(gripW(tR), tgt) < 1e-6 && d(gripW(tR + f1), tgt) < 1e-6 && d(gripW(K.shotEnd(cfg)), tgt) < 1e-6 && gripW(tR + f1)[3] === false && so.R.errorPx < 0.75 }); }
    else r.keptHeldAtEnd = gripW(m.start + K.motionInfo('pick_up_and_show', m.inputs).duration + 0.2)[3];
    R.pick_up_and_show[n] = ok(r);
  }
  { // next shot keeps the prop held (enter: 'held'), then places it
    const base = EXS.pick_up_and_show, cfg = { ...base, items: base.items.map((q) => (q.id === 'pegar' ? { ...q, start: 0, inputs: { ...q.inputs, enter: 'held', hold: 0.6, then: 'place' } } : q)) }, a = itemAt(cfg, 'lupa', 0), b = itemAt(cfg, 'lupa', 2.5);
    R.pick_up_and_show.keptAcrossShots = ok({ heldAtFrame0: !!a._heldBy, okStartsHeld: !!a._heldBy, releasedAt: [r3(b.x), r3(b.y), r3(b.rot)], okPlacedBack: Math.hypot(b.x - 906, b.y - 750.43) < 1e-6 && !b._heldBy });
  }
  // 3 detail_to_scene — handoff continuity + steady end frame
  R.detail_to_scene = {};
  for (const n of ['detail_to_scene', 'detail_to_scene.rebind', 'combined', 'combined.rebind']) {
    const cfg = EXS[n], m = mot(cfg, 'virar'), t0 = m.start, D = m.inputs.duration, f1 = 1 / FPS, a = K.buildShot(cfg, t0), tr = a.transition, px = (T) => raster(shotSVG(cfg, T, PAGE), 480).pixels;
    const p0 = px(t0 - f1), p1 = px(t0), p2 = px(t0 + f1); let s01 = 0, s12 = 0; for (let i = 0; i < p0.length; i += 4) { s01 += Math.abs(p0[i] - p1[i]) + Math.abs(p0[i + 1] - p1[i + 1]) + Math.abs(p0[i + 2] - p1[i + 2]); s12 += Math.abs(p2[i] - p1[i]) + Math.abs(p2[i + 1] - p1[i + 1]) + Math.abs(p2[i + 2] - p1[i + 2]); }
    const c = [tr.matrix[0] * tr.destination.c[0] + tr.matrix[2] * tr.destination.c[1] + tr.matrix[4], tr.matrix[1] * tr.destination.c[0] + tr.matrix[3] * tr.destination.c[1] + tr.matrix[5]], k = Math.hypot(tr.matrix[0], tr.matrix[1]), fit = Math.max(tr.source.w / tr.destination.w, tr.source.h / tr.destination.h);
    R.detail_to_scene[n] = ok({ handoffAt: t0, settledAt: r3(t0 + D), source: { centre: tr.source.c.map(r3), size: [r3(tr.source.w), r3(tr.source.h)], rotDeg: r3(tr.source.rot) }, destination: { centre: tr.destination.c.map(r3), size: [r3(tr.destination.w), r3(tr.destination.h)] },
      positionErrorAtHandoffPx: r3(Math.hypot(c[0] - tr.source.c[0], c[1] - tr.source.c[1])), scaleAtHandoff: r3(k), coverFitScale: r3(fit), okContentPositionCropScaleMatch: Math.hypot(c[0] - tr.source.c[0], c[1] - tr.source.c[1]) < 1e-6 && Math.abs(k - fit) < 1e-9,
      meanAbsDiffAcrossHandoff: r3(s01 / (p0.length * 0.75)), meanAbsDiffNextFrame: r3(s12 / (p0.length * 0.75)), okNoJumpAtHandoff: s01 / (p0.length * 0.75) < Math.max(0.6, 3 * s12 / (p0.length * 0.75)),
      okEndsOnNextShotExactly: key(cfg, t0 + D) === JSON.stringify(K.buildShot(cfg.next, 0).list), okSteadyAfter: key(cfg, t0 + D + 0.5) === JSON.stringify(K.buildShot(cfg.next, 0.5).list), END: r3(K.shotEnd(cfg)) });
  }
  // 4 follow_path — both ends, anchor, smooth speed through bends
  R.follow_path = {};
  for (const [n, mid, tid] of [['follow_path', 'pacote_vai', 'pacote'], ['follow_path', 'caixa_vai', 'caixa'], ['follow_path.rebind', 'aviao_vai', 'aviao'], ['look_at_target.rebind', 'lupa_voa', 'lupa']]) {
    const cfg = EXS[n], m = mot(cfg, mid), Lp = K.pathSampler(m.inputs.path, cfg.paths), A = Lp.pts[0], B = Lp.pts[Lp.pts.length - 1], D = m.inputs.duration, anc = m.inputs.anchor === 'lens' ? [0, -100] : [0, 0];
    const pos = (c, T) => { const it = itemAt(c, tid, T), s = it.scale ?? 1, cs = Math.cos((it.rot || 0) * Math.PI / 180), sn = Math.sin((it.rot || 0) * Math.PI / 180); return [it.x + (anc[0] * cs - anc[1] * sn) * s, it.y + (anc[0] * sn + anc[1] * cs) * s, it.rot || 0]; };
    const lin = { ...cfg, items: cfg.items.map((q) => (q.id === mid ? { ...q, inputs: { ...q.inputs, easing: 'linear' } } : q)) }, steps = [], eas = [];
    for (let f = 1; f <= Math.round(D * FPS); f++) { const a = pos(lin, m.start + (f - 1) / FPS), b = pos(lin, m.start + f / FPS), c = pos(cfg, m.start + (f - 1) / FPS), e = pos(cfg, m.start + f / FPS); steps.push(Math.hypot(b[0] - a[0], b[1] - a[1])); eas.push(Math.hypot(e[0] - c[0], e[1] - c[1])); }
    const mean = steps.reduce((p, q) => p + q, 0) / steps.length, s0 = pos(cfg, m.start), s1 = pos(cfg, m.start + D), rots = []; for (let f = 0; f <= Math.round(D * FPS); f++) rots.push(pos(cfg, m.start + f / FPS)[2]);
    R.follow_path[`${n}:${tid}`] = ok({ path: typeof m.inputs.path === 'string' ? `${m.inputs.path} (${cfg.paths[m.inputs.path].d ? 'SVG path' : 'ordered points'})` : 'inline', lengthPx: r3(Lp.len), easing: m.inputs.easing || 'easeInOut', orient: !!m.inputs.orient, anchor: m.inputs.anchor || 'origin',
      startErrorPx: r3(Math.hypot(s0[0] - A[0], s0[1] - A[1])), endErrorPx: r3(Math.hypot(s1[0] - B[0], s1[1] - B[1])), okHitsBothEndpoints: Math.hypot(s0[0] - A[0], s0[1] - A[1]) < 1e-6 && Math.hypot(s1[0] - B[0], s1[1] - B[1]) < 1e-6,
      linearSpeedSpreadPct: r3((100 * (Math.max(...steps) - Math.min(...steps))) / mean), okConstantSpeedThroughBends: (Math.max(...steps) - Math.min(...steps)) / mean < 0.02,
      easedMaxStepPx: r3(Math.max(...eas)), easedMaxAccelPxPerFrame2: r3(Math.max(...eas.slice(1).map((v, i) => Math.abs(v - eas[i])))), okEasedNoSpeedJump: Math.max(...eas.slice(1).map((v, i) => Math.abs(v - eas[i]))) < Math.max(...eas) * 0.2,
      maxRotStepDegPerFrame: r3(Math.max(...rots.slice(1).map((v, i) => Math.abs(((v - rots[i] + 540) % 360) - 180)))) });
  }
  // 5 shape_morph — exact ends, stable pivot, validation messages
  R.shape_morph = {};
  for (const n of ['shape_morph', 'shape_morph.rebind']) {
    const cfg = EXS[n], m = mot(cfg, 'morfar'), t1 = m.start + m.inputs.duration, src = K.parsePath(K.SHAPES[m.inputs.from].d).contours, dst = K.parsePath(K.SHAPES[m.inputs.to].d).contours, eq = (a, b) => JSON.stringify(a.map((c) => c.pts)) === JSON.stringify(b.map((c) => c.pts));
    const stat = (shape, T) => JSON.stringify(K.buildShot({ ...cfg, items: [{ ...cfg.items[0], shape }] }, T).list), mids = [0.25, 0.5, 0.75].map((u) => K.morphAt(m.inputs.from, m.inputs.to, u)), p0 = itemAt(cfg, 'forma', m.start), pm = itemAt(cfg, 'forma', m.start + 0.5), p1 = itemAt(cfg, 'forma', t1);
    const steps = []; let prev = null; for (let f = 0; f <= Math.round(m.inputs.duration * FPS); f++) { const mo = itemAt(cfg, 'forma', m.start + f / FPS)._morph; if (prev && prev.length === mo.contours[0].pts.length) steps.push(Math.max(...mo.contours[0].pts.map((q, i) => Math.hypot(q[0] - prev[i][0], q[1] - prev[i][1])))); prev = mo.contours[0].pts; }
    R.shape_morph[n] = ok({ from: m.inputs.from, to: m.inputs.to, sourceVertices: src[0].pts.length, destinationVertices: dst[0].pts.length, interpolatedVertices: mids[1].contours[0].pts.length,
      okStartsOnExactSource: eq(K.morphAt(m.inputs.from, m.inputs.to, 0).contours, src) && key(cfg, m.start) === stat(m.inputs.from, m.start), okArrivesOnExactDestination: eq(K.morphAt(m.inputs.from, m.inputs.to, 1).contours, dst) && key(cfg, t1) === stat(m.inputs.to, t1) && key(cfg, t1 + 0.4) === stat(m.inputs.to, t1 + 0.4),
      okPivotStable: p0.x === pm.x && p0.y === pm.y && p1.x === p0.x && p1.y === p0.y && (p1.scaleMul ?? 1) === 1, okIntermediateShapes: mids.every((q) => q.valid && q.contours[0].pts.length === mids[0].contours[0].pts.length), maxVertexStepPerFrameUnits: r3(Math.max(...steps)) });
  }
  const bad = { arc: K.validateMorph('paper_sheet', { d: 'M0 0 A50 50 0 0 1 100 0 Z' }), open: K.validateMorph('paper_sheet', { d: 'M0 0 L100 0 L100 100' }), contourCount: K.validateMorph('paper_sheet', { d: 'M0 0 L100 0 L100 100 Z M200 0 L300 0 L300 100 Z' }), unknown: K.validateMorph('paper_sheet', 'no_such_shape') };
  R.shape_morph.validation = ok({ messages: Object.fromEntries(Object.entries(bad).map(([k2, v]) => [k2, v.errors])), okClearMessages: Object.values(bad).every((v) => !v.ok && v.errors.length > 0 && v.errors.every((e) => e.length > 30)), okShotValidation: K.validateShot({ ...EXS.shape_morph, items: EXS.shape_morph.items.map((q) => (q.id === 'morfar' ? { ...q, inputs: { ...q.inputs, to: { d: 'M0 0 L100 0 L100 100' } } } : q)) }).length === 1 });
  // 6 ambient_breeze — seamless join (position + speed), rigid art and labels stable, locked + parallax
  R.ambient_breeze = {};
  for (const [n, tA] of [['ambient_breeze', 0], ['ambient_breeze.rebind', 3.2]]) {
    const cfg = EXS[n], m = mot(cfg, 'brisa'), cyc = m.inputs.cycle, f1 = 1 / FPS, Lst = (T, c = cfg) => K.buildShot(c, T).list, a0 = Lst(tA), a1 = Lst(tA + f1), b0 = Lst(tA + cyc), b1 = Lst(tA + cyc + f1);
    const vel = (p, q) => { let mx = 0; for (let i = 0; i < p.length; i++) if (p[i].d) for (let k2 = 0; k2 < p[i].d.length; k2++) for (let j = 1; j < p[i].d[k2].length; j++) mx = Math.max(mx, Math.abs(p[i].d[k2][j] - q[i].d[k2][j])); return mx; };
    const velJoin = (() => { let mx = 0; for (let i = 0; i < a0.length; i++) if (a0[i].d) for (let k2 = 0; k2 < a0[i].d.length; k2++) for (let j = 1; j < a0[i].d[k2].length; j++) mx = Math.max(mx, Math.abs((a1[i].d[k2][j] - a0[i].d[k2][j]) - (b1[i].d[k2][j] - b0[i].d[k2][j]))); return mx; })();
    const sel = m.inputs.layers, isSel = (it) => sel.some((s) => (s.part && (s.part.endsWith('*') ? String(it.part).startsWith(s.part.slice(0, -1)) : it.part === s.part)) || (s.item && it.layer.startsWith(s.item + '.'))), bare = strip(cfg, ['brisa']);
    let moved = 0, rigidMoved = 0, maxSway = 0, steps = 0; const T2 = tA + cyc * 0.31, w = fillsOf(Lst(T2)), wo = fillsOf(Lst(T2, bare));
    const cmp = w.length === wo.length; if (cmp) w.forEach((it, i) => { const same = JSON.stringify(it.d) === JSON.stringify(wo[i].d); if (!same) { if (isSel(it)) moved++; else rigidMoved++; } });
    for (let f = 0; f < Math.round(cyc * FPS); f += 2) { const p = Lst(tA + cyc + f / FPS), q = Lst(tA + cyc + (f + 1) / FPS); steps = Math.max(steps, vel(p, q)); }
    const txt = (L) => JSON.stringify(L.filter((it) => it.op === 'text'));
    R.ambient_breeze[n] = ok({ camera: cfg.camera.mode, cycleSeconds: cyc, layers: sel.map((s) => s.part || `item:${s.item}`), joinTimes: [tA, tA + cyc], positionJoinErrorPx: listDiff(a0, b0), speedJoinErrorPxPerFrame: velJoin, okSeamlessPosition: listDiff(a0, b0) < 1e-6, okSeamlessSpeed: velJoin < 1e-6,
      flexibleFillsMoving: moved, rigidFillsMoved: cmp ? rigidMoved : 'n/a (subdivided edges)', okFlexibleLayersMove: moved > 0, okRigidSceneryStable: rigidMoved === 0, okLabelsStable: txt(Lst(T2)) === txt(Lst(T2, bare)), maxStepPxPerFrame: r3(steps), okSubtle: steps > 0 && steps < 2.5 });
    void maxSway;
  }
  { // labels on a surface + overlay stay put while the breeze runs
    const s = { laptop_screen: [{ k: 'text', text: 'R$ 1.000', x: 20, y: 60, size: 30, fill: '#180A59' }] }, c1 = { ...EXS.ambient_breeze, surfaces: s }, c0 = { ...strip(EXS.ambient_breeze, ['brisa']), surfaces: s }, t = (c) => JSON.stringify(K.buildShot(c, 1.37).list.filter((it) => it.op === 'text' || /surface/.test(it.layer)));
    R.ambient_breeze.readableLabels = ok({ okSurfaceLabelUnchanged: t(c1) === t(c0) && t(c1).length > 20 });
  }
  { // native transparency + layer order of a shot without a set (alpha PNG): corners stay transparent, the moving shape is opaque
    const cfg = { end: 2, items: [{ id: 'atras', kind: 'shape', shape: 'coin', x: 900, y: 540, scale: 1.5, slot: 'back' }, { id: 'forma', kind: 'shape', shape: 'paper_sheet', x: 960, y: 540, scale: 2, slot: 'front' }, { id: 'm', kind: 'motion', motion: 'shape_morph', start: 0, inputs: { target: 'forma', duration: 1 } }] };
    const im = raster(shotSVG(cfg, 0.5, null), 480), px = (x, y) => [...im.pixels.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 4)], L = K.buildShot(cfg, 0.5).list.map((it) => it.layer.split('.')[0]);
    R.transparency = ok({ cornerRGBA: px(2, 2), centreRGBA: px(240, 135), layerOrder: [...new Set(L)], okCornersTransparent: px(2, 2)[3] === 0 && px(477, 267)[3] === 0, okArtOpaque: px(240, 135)[3] === 255, okLayerOrderKept: L.indexOf('atras') < L.indexOf('forma') });
  }
  // base kit untouched when no motion is present
  R.baseKit = ok({ okNoMotionScenesUnchanged: !K.buildScene(K.demoScene({ env: 'studio' }), 0.5).list.some((it) => /shape|detail/.test(it.layer)) && JSON.stringify(K.resolveMotions(K.demoScene({ env: 'studio' }), 0.5)) === JSON.stringify(K.demoScene({ env: 'studio' })), actionIds: K.ACTION_IDS, effectIds: K.EFFECT_IDS, propIds: K.PROP_IDS, envIds: K.ALL_ENV_IDS });
  const flat = []; const walk = (o, p) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !Array.isArray(v)) { if ('pass' in v) flat.push([`${p}${k}`, v.pass]); walk(v, `${p}${k}.`); } }; walk(R, '');
  R.summary = { pass: flat.every(([, v]) => v), failed: flat.filter(([, v]) => !v).map(([k]) => k), groups: flat.length };
  fs.writeFileSync(`${OUT}/motion-report.json`, JSON.stringify(R, null, 2));
  for (const [k, v] of flat) log(v ? 'PASS' : 'FAIL', k);
  log('checks →', `${OUT}/motion-report.json`, R.summary.pass ? 'ALL PASS' : `FAILED: ${R.summary.failed.join(', ')}`);
}

// ---------------- encoded clips: decoded frame == seek(t) render, single-frame pops ----------------
function doClipCheck(prefix) {
  const rep = {}, w = 480, h = 270;
  for (const n of NAMES) {
    const file = `${OUT}/${clipName(n)}.mp4`; if ((prefix && !n.startsWith(prefix)) || !fs.existsSync(file)) continue;
    const cfg = readJSON(`${EX}/${n}.json`), raw = spawnSync(ffmpegPath, ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 }).stdout, nf = Math.floor(raw.length / (w * h)), cmp = [], d = [], pops = [];
    for (const fr of [12, Math.round(nf * 0.37), Math.round(nf * 0.62), nf - 8]) { const im = raster(shotSVG(cfg, fr / FPS, PAGE), w).pixels; let s = 0; for (let i = 0; i < w * h; i++) s += Math.abs(0.299 * im[i * 4] + 0.587 * im[i * 4 + 1] + 0.114 * im[i * 4 + 2] - raw[fr * w * h + i]); cmp.push({ frame: fr, t: r3(fr / FPS), meanAbsLumaDiff: r3(s / (w * h)) }); }
    for (let fr = 1; fr < nf; fr++) { let s = 0; const a = (fr - 1) * w * h, b = fr * w * h; for (let i = 0; i < w * h; i++) s += Math.abs(raw[b + i] - raw[a + i]); d.push(s / (w * h)); }
    for (let i = 1; i < d.length - 1; i++) { const nb = Math.max(d[i - 1], d[i + 1], 0.15); if (d[i] > 3 * nb && d[i] > 1) pops.push({ frame: i + 1, t: r3((i + 1) / FPS), step: r3(d[i]) }); }
    const expect = Math.round(K.shotEnd(cfg) * FPS);
    rep[n] = { file, framesExpected: expect, framesDecoded: nf, seekVsPlayback: cmp, maxFrameStep: r3(Math.max(...d)), singleFramePops: pops, pass: nf === expect && cmp.every((c) => c.meanAbsLumaDiff < 4) && pops.length === 0 };
    log('clipcheck:', n, JSON.stringify({ frames: nf, seek: cmp.map((c) => c.meanAbsLumaDiff), pops: pops.length, pass: rep[n].pass }));
  }
  fs.writeFileSync(`${OUT}/clips-report.json`, JSON.stringify(rep, null, 2));
}

// ---------------- contact sheet from the ACTUAL review frames (decoded from the encoded clips) ----------------
function doSheet() {
  const tw = 480, th = 270, cols = 6, tiles = [];
  const grab = (file, t) => spawnSync(ffmpegPath, ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${tw}:${th}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], { maxBuffer: 1 << 26 }).stdout;
  for (const n of NAMES) {
    const file = `${OUT}/${clipName(n)}.mp4`; if (!fs.existsSync(file)) { log('sheet: missing', file); continue; }
    const cfg = EXS[n], END = K.shotEnd(cfg), ev = K.shotEvents(cfg).filter((e) => e.kind === 'motion').map((e) => e.t), ts = [];
    for (let i = 0; i < cols; i++) ts.push(Math.min(END - 0.05, Math.max(0, (END * (i + 0.5)) / cols)));
    for (const t of ev) { const i = ts.reduce((b, v, k) => (Math.abs(v - t) < Math.abs(ts[b] - t) ? k : b), 0); if (Math.abs(ts[i] - t) < END / (cols * 3) && t < END - 0.05) ts[i] = t; } // nudge a tile onto a nearby marker (contact, handoff, halfway…): every tile keeps a distinct time
    ts.forEach((t) => { const png = grab(file, t.toFixed(3)); if (png && png.length) tiles.push({ png, label: n, t }); });
  }
  let body = '';
  tiles.forEach((tl, i) => { const x = (i % cols) * tw, y = Math.floor(i / cols) * th; body += `<image x="${x}" y="${y}" width="${tw}" height="${th}" href="data:image/png;base64,${tl.png.toString('base64')}"/><rect x="${x}" y="${y}" width="${tw}" height="26" fill="#050929" fill-opacity="0.78"/><text x="${x + 8}" y="${y + 18}" font-family="DejaVu Sans" font-size="14" font-weight="700" fill="#FFFFFF">${tl.label}</text><text x="${x + tw - 8}" y="${y + 18}" font-family="DejaVu Sans" font-size="14" font-weight="700" fill="#FFD244" text-anchor="end">t=${tl.t.toFixed(2)} s</text>`; });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${cols * tw}" height="${Math.ceil(tiles.length / cols) * th}"><rect width="100%" height="100%" fill="#050929"/>${body}</svg>`;
  fs.writeFileSync(`${OUT}/contact-sheet.png`, raster(svg).asPng());
  log('sheet:', `${OUT}/contact-sheet.png`, tiles.length, 'frames decoded from the encoded clips');
}

const [cmd = 'export', arg] = process.argv.slice(2), flag = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; }, t0 = Date.now();
if (cmd === 'export' || cmd === 'all') doExport();
if (cmd === 'render') { if (!arg) throw new Error('usage: node tools/motion-tools.mjs render <config.json> [--t s] [--type still|clip] [--out file] [--width px] [--force]'); const cfg = readJSON(arg), o = { ...(cfg.output || {}) }; for (const k of ['t', 'width', 'type', 'duration']) if (flag(k) != null) o[k] = flag(k); if (flag('out')) o.file = flag('out'); else if (flag('t') != null && !flag('type')) o.type = 'still'; if (o.type === 'still' && !flag('out')) o.file = `${OUT}/${path.basename(arg).replace(/\.json$/, '')}.t${o.t ?? 0}.png`; await renderCfg(cfg, o, path.basename(arg).replace(/\.json$/, '')); }
if (cmd === 'previews' || cmd === 'all') await doPreviews(arg);
if (cmd === 'checks' || cmd === 'all') doChecks();
if (cmd === 'clipcheck' || cmd === 'all') doClipCheck(arg);
if (cmd === 'sheet' || cmd === 'all') doSheet();
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
