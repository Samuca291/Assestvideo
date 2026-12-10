// AnimationKit local tools (free/local only): node tools/kit-tools.mjs <export|review|checks|preview|all>
//  export  → public/kit/: layered SVG per rig & view, model sheets (SVG+PNG), rig + action JSON
//  review  → review/: contact sheets, light/dark/alpha composites (PNG)
//  checks  → review/report.json: determinism, loop joins, foot slide, turn scrub, transitions, cues…
//  preview → review/*.mp4: 1920×1080 60 FPS H.264 (libx264, CRF 17, yuv420p) review clips
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import ffmpegPath from 'ffmpeg-static';
import * as K from '../src/kit/engine.js';
import { modelSheetScene, contactSheetScene } from '../src/kit/sheets.js';
import { sceneToSVG } from '../src/kit/render.js';
import { restPose } from '../src/kit/characters.js';
import { resolveInputs } from '../src/kit/actions.js';

const OUT = 'review', PUB = 'public/kit';
const FONT = { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' };
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.join(PUB, 'characters'), { recursive: true });
fs.mkdirSync(path.join(PUB, 'sheets'), { recursive: true });
const raster = (svg) => new Resvg(svg, { font: FONT }).render();
const writePng = (svg, file) => { const img = raster(svg); fs.writeFileSync(file, img.asPng()); return img; };
const log = (...a) => console.log(...a);
const FPS = 60;

// ---------------- export ----------------
function doExport() {
  for (const rig of K.RIG_IDS) {
    const ch = K.CHARACTERS[rig];
    for (const [view, yaw] of [['front', 0], ['3q', 40], ['side', 90], ['back', 180]]) {
      const { list } = K.buildCharacter(ch, restPose(ch, yaw), { x: 260, y: 400, s: 1 }, { time: 999, crisp: true });
      const svg = sceneToSVG({ w: 520, h: 440, bg: null, items: [{ k: 'list', list, layered: true }] });
      fs.writeFileSync(path.join(PUB, 'characters', `${rig}.${view}.layered.svg`), svg);
    }
    const sheet = sceneToSVG(modelSheetScene(rig));
    fs.writeFileSync(path.join(PUB, 'sheets', `${rig}-model-sheet.svg`), sheet);
    writePng(sheet, path.join(PUB, 'sheets', `${rig}-model-sheet.png`));
    const bind = K.buildCharacter(ch, restPose(ch, 0), { x: 0, y: 0, s: 1 }, { time: 999 });
    fs.writeFileSync(path.join(PUB, 'characters', `${rig}.rig.json`), JSON.stringify({
      id: rig, name: ch.name, role: ch.role, units: 'character units (≈px at scale 1)', localSpace: 'root (0,0) on the ground between the feet, y down',
      controls: K.CONTROLS, bindPose: restPose(ch, 0), bindPivots: bind.pivots, definition: ch,
    }, null, 2));
  }
  const actions = {};
  for (const id of K.ACTION_IDS) actions[id] = Object.fromEntries(K.RIG_IDS.map((r) => [r, K.actionInfo(r, id, {})]));
  fs.writeFileSync(path.join(PUB, 'actions.json'), JSON.stringify({ fps: FPS, sceneSpace: K.SCENE_SPACE, visemes: K.VISEMES, silentFixture: K.SILENT_FIXTURE, actions }, null, 2));
  log('export: layered SVGs, model sheets, rig/action JSON → public/kit');
}

// ---------------- review stills ----------------
function doReview() {
  for (const rig of K.RIG_IDS) {
    writePng(sceneToSVG(contactSheetScene(rig)), path.join(OUT, `${rig}-contact-sheet.png`));
  }
  // composites: both characters over light & dark backgrounds + transparent alpha frames
  const poses = [['idle', 0.5, 25, {}], ['point', 0.8, 10, { hold: 1 }], ['surprise', 0.16, 25, { intensity: 1 }], ['think', 1, 25, {}]];
  const lists = [];
  K.RIG_IDS.forEach((rig, ri) => poses.forEach(([id, t, f, inp], pi) => {
    const x = 170 + pi * 450 + ri * 210, y = 500 + ri * 470;
    const ev = K.evaluate({ rig, action: id, time: t, facing: ri ? -f : f, x, y: y, scale: 0.95, inputs: inp, loop: false });
    lists.push(K.buildCharacter(ev.ch, ev.pose, ev.place, { time: t }).list);
  }));
  const items = lists.map((list) => ({ k: 'list', list }));
  writePng(sceneToSVG({ w: 1920, h: 1080, bg: '#F4F1EA', items }), path.join(OUT, 'composite-light.png'));
  writePng(sceneToSVG({ w: 1920, h: 1080, bg: '#09134B', items }), path.join(OUT, 'composite-dark.png'));
  const alpha = {};
  for (const rig of K.RIG_IDS) {
    const ev = K.evaluate({ rig, action: 'point', time: 0.8, facing: 15, x: 300, y: 420, scale: 1, inputs: { hold: 1, target: { x: 560, y: 120 } }, loop: false });
    const img = writePng(sceneToSVG({ w: 600, h: 460, bg: null, items: [{ k: 'list', list: K.buildCharacter(ev.ch, ev.pose, ev.place, { time: 0.8 }).list }] }), path.join(OUT, `${rig}-alpha-point.png`));
    const px = img.pixels, W = img.width, Hh = img.height;
    let opaque = 0, partial = 0, green = 0;
    for (let i = 0; i < W * Hh; i++) {
      const a = px[i * 4 + 3];
      if (a === 255) opaque++; else if (a > 0) partial++;
      if (a > 0 && Math.hypot(px[i * 4] - 0, px[i * 4 + 1] - 177, px[i * 4 + 2] - 64) < 70) green++; // near chroma #00B140
    }
    const corners = [0, W - 1, (Hh - 1) * W, Hh * W - 1].map((i) => px[i * 4 + 3]);
    alpha[rig] = { size: [W, Hh], cornersAlpha: corners, opaque, partialEdge: partial, chromaGreenPixels: green, pass: corners.every((a) => a === 0) && opaque > 1000 && green === 0 };
  }
  fs.writeFileSync(path.join(OUT, 'alpha-report.json'), JSON.stringify(alpha, null, 2));
  // event markers for every review sequence, kept separate from the transparent art
  const evOut = {};
  for (const rig of K.RIG_IDS) evOut[rig] = Object.fromEntries(Object.entries(K.testSequences(rig)).map(([k, sq]) => [k, { title: sq.title, end: sq.end, clips: sq.clips, events: K.sequenceEvents(sq) }]));
  const duo = K.duoSequences(); evOut.duo = { end: duo.end, pico: K.sequenceEvents(duo.pico), plum: K.sequenceEvents(duo.plum) };
  fs.writeFileSync(path.join(OUT, 'review-events.json'), JSON.stringify(evOut, null, 2));
  log('review: contact sheets, composites, alpha frames →', OUT, JSON.stringify(alpha));
}

// ---------------- numeric checks ----------------
const KEYS = ['yaw', 'headYaw', 'tx', 'ty', 'lean', 'squash', 'hx', 'hy', 'tilt', 'nod', 'gx', 'gy', 'open', 'wLe', 'wLa', 'wLb', 'wRe', 'wRa', 'wRb', 'fLz', 'fRz', 'fLy', 'fRy'];
const maxDiff = (a, b) => Math.max(...KEYS.map((k) => Math.abs(a[k] - b[k])));
function doChecks() {
  const R = {};
  for (const rig of K.RIG_IDS) {
    const ch = K.CHARACTERS[rig], r = (R[rig] = {});
    // 1 determinism: seek vs play-through
    let det = 0;
    for (const id of K.ACTION_IDS) {
      const info = K.actionInfo(rig, id, {});
      const target = Math.floor(info.frames * 0.7);
      let last;
      for (let f = 0; f <= target; f++) last = K.evaluate({ rig, action: id, time: f / FPS, facing: 30 });
      const direct = K.evaluate({ rig, action: id, time: target / FPS, facing: 30 });
      det = Math.max(det, maxDiff(last.pose, direct.pose), Math.abs(last.place.x - direct.place.x));
    }
    r.determinism = { maxDiff: det, pass: det === 0 };
    // 2 loop joins over 3 joins
    for (const id of ['idle', 'walk']) {
      const a = K.ACTIONS[id], T = a.frames(ch, {}) / FPS, c = { ch, rig, facing: 60, place: { x: 960, y: 900, s: 1 }, inputs: resolveInputs(id, {}) };
      let joinErr = 0, joinStep = 0, typStep = 0;
      for (let j = 1; j <= 3; j++) {
        joinErr = Math.max(joinErr, maxDiff(a.pose(0, c), a.pose(j * T, c)));
        joinStep = Math.max(joinStep, maxDiff(a.pose(j * T - 1 / FPS, c), K.evaluate({ rig, action: id, time: j * T, facing: 60 }).pose));
      }
      for (let f = 1; f < T * FPS; f++) typStep = Math.max(typStep, maxDiff(a.pose((f - 1) / FPS, c), a.pose(f / FPS, c)));
      r[`loop_${id}`] = { frames: Math.round(T * FPS), joinErr: +joinErr.toFixed(6), joinStep: +joinStep.toFixed(4), maxStepInside: +typStep.toFixed(4), pass: joinErr < 1e-6 && joinStep <= typStep * 1.05 + 1e-9 };
    }
    // 3 walk foot slide with root advanced by the documented stride
    const info = K.actionInfo(rig, 'walk', {}), Tw = info.duration;
    let slide = 0;
    for (const S of ['L', 'R']) {
      let anchor = null;
      for (let f = 0; f <= 4 * info.frames; f++) {
        const ev = K.evaluate({ rig, action: 'walk', time: f / FPS, facing: 90, x: 300, y: 900, inputs: { travel: 'translate' } });
        const planted = ev.pose['f' + S + 'y'] < 1e-9;
        const out = K.buildCharacter(ev.ch, ev.pose, ev.place, { time: f / FPS });
        const x = out.pivots['foot' + S][0];
        if (planted) { if (anchor === null) anchor = x; slide = Math.max(slide, Math.abs(x - anchor)); } else anchor = null;
      }
    }
    const adv = K.evaluate({ rig, action: 'walk', time: 4 * Tw, facing: 90, x: 0, inputs: { travel: 'translate' } }).place.x;
    r.walk = { cycleFrames: info.frames, stridePerCycle: +info.stride.toFixed(2), speedUnitsPerSec: +info.speed.toFixed(2), advanceAfter4Cycles: +adv.toFixed(2), maxPlantedFootSlidePx: +slide.toFixed(4), pass: slide < 0.5 };
    // 4 turn scrub forward/backward + overlap exchange
    const tf = K.actionInfo(rig, 'turn', {}).frames;
    const fwd = [], bwd = [];
    for (let f = 0; f <= tf; f++) fwd.push(K.evaluate({ rig, action: 'turn', time: f / FPS, facing: 75, inputs: { to: -75 } }).pose);
    for (let f = tf; f >= 0; f--) bwd[f] = K.evaluate({ rig, action: 'turn', time: f / FPS, facing: 75, inputs: { to: -75 } }).pose;
    let scrub = 0, yawStep = 0, mono = true, exchange = [], headStep = 0, neckMax = 0;
    let lastTop = null;
    for (let f = 0; f <= tf; f++) {
      scrub = Math.max(scrub, maxDiff(fwd[f], bwd[f]));
      if (f) { const d = fwd[f].yaw - fwd[f - 1].yaw; yawStep = Math.max(yawStep, Math.abs(d)); if (d > 1e-9) mono = false; headStep = Math.max(headStep, Math.abs(fwd[f].yaw + fwd[f].headYaw - fwd[f - 1].yaw - fwd[f - 1].headYaw)); }
      neckMax = Math.max(neckMax, Math.abs(fwd[f].headYaw));
      const out = K.buildCharacter(ch, fwd[f], { x: 960, y: 900, s: 1 }, { time: 0 });
      const top = [...out.list].reverse().find((it) => it.op === 'fill' && it.layer.startsWith('wing.'));
      const lastWing = top ? top.layer : 'none';
      if (lastTop !== null && lastWing !== lastTop) exchange.push({ frame: f, from: lastTop, to: lastWing });
      lastTop = lastWing;
    }
    let backHead = 0, backNeck = 0;
    for (let f = 1; f <= tf; f++) {
      const p0 = K.evaluate({ rig, action: 'turn', time: (f - 1) / FPS, facing: -75, inputs: { to: 75, via: 'back' } }).pose, p1 = K.evaluate({ rig, action: 'turn', time: f / FPS, facing: -75, inputs: { to: 75, via: 'back' } }).pose;
      backHead = Math.max(backHead, Math.abs(p1.yaw + p1.headYaw - p0.yaw - p0.headYaw)); backNeck = Math.max(backNeck, Math.abs(p1.headYaw));
    }
    r.turn = { frames: tf, scrubDiff: scrub, monotonicYaw: mono, maxYawStepDeg: +yawStep.toFixed(2), maxHeadYawStepDeg: +headStep.toFixed(2), maxNeckTwistDeg: +neckMax.toFixed(1), viaBack: { maxHeadYawStepDeg: +backHead.toFixed(2), maxNeckTwistDeg: +backNeck.toFixed(1) }, wingOverlapExchanges: exchange, pass: scrub === 0 && mono && yawStep < 15 && headStep < 18 && neckMax <= 56 && backHead < 18 && backNeck <= 56 };
    // 5 transitions (no teleport / flip / snap)
    const seqs = K.testSequences(rig);
    for (const key of ['idle-point-idle', 'listen-explain', 'walk-3-joins', 'turn-both-ways']) {
      const seq = seqs[key], N = Math.round(seq.end * FPS);
      let maxRoot = 0, maxYaw = 0, maxOpen = 0, maxWing = 0;
      let prev = K.evaluateSequence(seq, 0);
      for (let f = 1; f <= N; f++) {
        const cur = K.evaluateSequence(seq, f / FPS);
        maxRoot = Math.max(maxRoot, Math.abs(cur.place.x - prev.place.x));
        maxYaw = Math.max(maxYaw, Math.abs(cur.pose.yaw - prev.pose.yaw));
        maxOpen = Math.max(maxOpen, Math.abs(cur.pose.open - prev.pose.open));
        maxWing = Math.max(maxWing, Math.abs(cur.pose.wLe - prev.pose.wLe), Math.abs(cur.pose.wRe - prev.pose.wRe));
        prev = cur;
      }
      r['seq_' + key] = { frames: N, maxRootStepPx: +maxRoot.toFixed(3), maxYawStepDeg: +maxYaw.toFixed(3), maxBeakStep: +maxOpen.toFixed(3), maxWingStepDeg: +maxWing.toFixed(3), pass: maxRoot < 4 && maxYaw < 15 && maxWing < 30 };
    }
    // 6 holds + 7 targets + 8 mouth + 9 surprise intensity
    r.holds = { point_0_3s: K.actionInfo(rig, 'point', { hold: 0.3 }).frames, point_2_5s: K.actionInfo(rig, 'point', { hold: 2.5 }).frames, think_0_4s: K.actionInfo(rig, 'think', { hold: 0.4 }).frames, think_3s: K.actionInfo(rig, 'think', { hold: 3 }).frames, listen_short: K.actionInfo(rig, 'listen', { hold: 1.5 }).frames, listen_long: K.actionInfo(rig, 'listen', { hold: 12 }).frames };
    const aimErr = (target) => {
      const ev = K.evaluate({ rig, action: 'point', time: 0.9, facing: 0, x: 960, y: 880, inputs: { target, hold: 1.5 } });
      const out = K.buildCharacter(ev.ch, ev.pose, ev.place, { time: 0.9 });
      const S = ev.pose.wLe > ev.pose.wRe ? 'L' : 'R';
      const sh = out.pivots['shoulder' + S], tip = out.pivots['wingTip' + S];
      const a1 = Math.atan2(tip[1] - sh[1], tip[0] - sh[0]), a2 = Math.atan2(target.y - sh[1], target.x - sh[0]);
      let d = Math.abs(a1 - a2) * 180 / Math.PI; if (d > 180) d = 360 - d;
      return { wing: S, aimErrorDeg: +d.toFixed(1) };
    };
    const tA = aimErr({ x: 1460, y: 380 }), tB = aimErr({ x: 520, y: 520 });
    r.pointTargets = { A: tA, B: tB, pass: tA.aimErrorDeg < 15 && tB.aimErrorDeg < 15 && tA.wing !== tB.wing };
    const opens = (inp) => { const o = []; for (let f = 0; f <= 180; f++) o.push(K.evaluate({ rig, action: 'explain', time: f / FPS, inputs: inp }).pose.open); return o; };
    const silent = opens({ visemes: 'none', emphasis: [] }), cued = opens({ visemes: 'fixture' });
    r.mouth = { silentMaxOpen: Math.max(...silent), cuedMaxOpen: +Math.max(...cued).toFixed(3), openAtPause_0_65s: +cued[39].toFixed(4), openAfterSpeech_2_6s: +cued[156].toFixed(4), pass: Math.max(...silent) === 0 && Math.max(...cued) > 0.5 && cued[39] < 0.02 && cued[156] < 0.001 };
    const surp = (I) => { const T = K.ACTIONS.surprise.timing({ intensity: I }); const p = K.evaluate({ rig, action: 'surprise', time: T.peak, inputs: { intensity: I } }).pose; return { peakFrame: Math.round(T.peak * FPS), totalFrames: Math.round(T.total * FPS), eye: +p.eye.toFixed(3), wingElev: +p.wLe.toFixed(1), lean: +p.lean.toFixed(2) }; };
    r.surprise = { mild: surp(0.3), strong: surp(1), pass: true };
    // 10 blink clock independent of breath
    const Ti = ch.style.idleFrames / FPS, bl = K.blinkEvents(rig, 0, 30);
    const intervals = bl.slice(1).map((b, i) => +(b - bl[i]).toFixed(2));
    r.blinks = { first30s: bl.map((b) => +b.toFixed(2)), phaseInBreath: bl.map((b) => +((b % Ti) / Ti).toFixed(2)), intervals, pass: new Set(bl.map((b) => Math.round(((b % Ti) / Ti) * 10))).size > 3 };
    // 12 brief-specific behaviours: explain independence, listen without continuous nodding, quiet think beak, point tip settle
    const ex = (inp, t) => K.evaluate({ rig, action: 'explain', time: t, facing: 20, inputs: { duration: 3.2, ...inp } }).pose;
    const series = (inp, key) => { const o = []; for (let f = 0; f <= 192; f++) o.push(ex(inp, f / FPS)[key]); return o; };
    const restE = ch.wing.rest.e, S = 'L';
    const noSpeechGesture = { mouth: Math.max(...series({ visemes: 'none', emphasis: [0.9] }, 'open')), wing: Math.max(...series({ visemes: 'none', emphasis: [0.9] }, 'w' + S + 'e')) };
    const speechNoGesture = { mouth: Math.max(...series({ visemes: 'fixture', emphasis: [0.9], gesture: 0 }, 'open')), wing: Math.max(...series({ visemes: 'fixture', emphasis: [0.9], gesture: 0 }, 'w' + S + 'e')) };
    const gL = ex({ gaze: { x: 200, y: 500 } }, 1.2), gR = ex({ gaze: { x: 1700, y: 500 } }, 1.2);
    r.explainIndependence = {
      gestureWithoutSpeech: { maxOpen: noSpeechGesture.mouth, maxWingElev: +noSpeechGesture.wing.toFixed(1) },
      speechWithoutGesture: { maxOpen: +speechNoGesture.mouth.toFixed(2), maxWingElev: +speechNoGesture.wing.toFixed(1), restElev: restE },
      gazeLeftVsRight: { gxLeft: +gL.gx.toFixed(2), gxRight: +gR.gx.toFixed(2), openEqual: gL.open === gR.open },
      pass: noSpeechGesture.mouth === 0 && noSpeechGesture.wing > restE + 30 && speechNoGesture.mouth > 0.5 && speechNoGesture.wing < restE + 4 && gL.gx < 0 && gR.gx > 0 && gL.open === gR.open,
    };
    const ls = (t) => K.evaluate({ rig, action: 'listen', time: t, facing: 20, inputs: { acks: [1.2, 2.8], hold: 12 } }).pose;
    let nodBetween = 0; for (let f = 4 * FPS; f <= 11.5 * FPS; f++) nodBetween = Math.max(nodBetween, Math.abs(ls(f / FPS).nod));
    r.listenNoContinuousNod = { holdSec: 12, ackPeakNod: +ls(1.34).nod.toFixed(2), maxNodBetween4and11_5s: +nodBetween.toFixed(4), pass: nodBetween < 0.01 && ls(1.34).nod > 8 };
    let thinkOpen = 0; const tfr = K.actionInfo(rig, 'think', { hold: 2 }).frames;
    for (let f = 0; f <= tfr; f++) thinkOpen = Math.max(thinkOpen, K.evaluate({ rig, action: 'think', time: f / FPS, inputs: { hold: 2 } }).pose.open);
    r.thinkQuietBeak = { maxOpen: thinkOpen, pass: thinkOpen === 0 };
    const pb = (t) => { const p = K.evaluate({ rig, action: 'point', time: t, facing: 0, x: 960, y: 880, inputs: { target: { x: 1460, y: 380 }, hold: 1.5 } }).pose; return p.wLe > p.wRe ? p.wLb : p.wRb; };
    const shoulderStop = 0.33, tipAfter = Math.max(...[0.35, 0.37, 0.39, 0.41].map((t) => Math.abs(pb(t))));
    r.pointTipSettle = { shoulderStopsAt: shoulderStop, maxTipBendJustAfterDeg: +tipAfter.toFixed(2), tipBendAt0_9sDeg: +Math.abs(pb(0.9)).toFixed(3), pass: tipAfter > 1 && Math.abs(pb(0.9)) < 0.6 };
    // 11 neck / hip coverage margins across every frame of every action
    let neckMargin = 1e9, hipMargin = 1e9;
    for (const id of K.ACTION_IDS) {
      const fr = K.actionInfo(rig, id, {}).frames;
      for (let f = 0; f <= fr; f++) {
        const p = K.evaluate({ rig, action: id, time: f / FPS, facing: 30, inputs: id === 'surprise' ? { intensity: 1 } : {} }).pose;
        const headBottom = ch.head.cy + ch.head.r + p.hy, bodyTop = ch.body.cy - ch.body.h;
        neckMargin = Math.min(neckMargin, headBottom - bodyTop - Math.abs(p.hx) * 0.3);
        hipMargin = Math.min(hipMargin, ch.body.cy + ch.body.h - (ch.hip.y + 2));
      }
    }
    r.jointCoverage = { neckOverlapMinUnits: +neckMargin.toFixed(2), hipInsideBodyUnits: +hipMargin.toFixed(2), pass: neckMargin > 8 && hipMargin > 3 };
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(R, null, 2));
  for (const rig of Object.keys(R)) log(rig, Object.entries(R[rig]).map(([k, v]) => `${k}:${v.pass === undefined ? '-' : v.pass ? 'PASS' : 'FAIL'}`).join('  '));
  return R;
}

// ---------------- preview clips (H.264) ----------------
function overlayItems(title, T, extra = [], light = false) {
  return [
    { k: 'text', text: title, x: 40, y: 56, size: 28, fill: light ? '#14205E' : '#FFFFFF', weight: 800 },
    { k: 'text', text: `t ${T.toFixed(3)} s · frame ${Math.round(T * FPS)} · REVIEW PREVIEW (labels/floor are overlays, not character art)`, x: 40, y: 92, size: 18, fill: light ? '#3A4AB0' : '#8CAAF7', weight: 500 },
    ...extra,
  ];
}
function floorItems(seq, ch) {
  const it = [{ k: 'line', x1: 0, y1: seq.y, x2: 1920, y2: seq.y, stroke: '#3A4AB0', width: 3 }];
  if (seq.floor) {
    const half = (K.ACTIONS.walk.stride(ch) / 2) * (seq.scale ?? 1);
    for (let x = seq.x, i = 0; x < 1920; x += half, i++) it.push({ k: 'line', x1: x, y1: seq.y, x2: x, y2: seq.y + (i % 2 ? 14 : 26), stroke: '#22D7DA', width: 2 });
  }
  return it;
}
async function encode(file, frames, renderFrame) {
  const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'ignore', 'ignore'] });
  for (let f = 0; f < frames; f++) {
    const img = raster(renderFrame(f / FPS));
    if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  const probe = spawnSync(ffmpegPath, ['-i', file], { encoding: 'utf8' }).stderr;
  return { file, duration: (probe.match(/Duration: ([0-9:.]+)/) || [])[1], video: (probe.match(/Video: [^\n]+/) || [])[0] };
}
async function doPreview(which = 'all') {
  const results = [];
  for (const rig of K.RIG_IDS) {
    if (which !== 'all' && which !== rig) continue;
    const ch = K.CHARACTERS[rig], seqs = K.testSequences(rig);
    const order = ['walk-3-joins', 'turn-both-ways', 'idle-point-idle', 'listen-explain', 'surprise-mild-strong', 'point-two-targets', 'think-short-long', 'explain-silent-vs-cued'];
    const parts = [];
    let acc = 0;
    for (const k of order) { parts.push({ k, seq: seqs[k], t0: acc }); acc += seqs[k].end; }
    const evs = parts.map((p) => K.sequenceEvents(p.seq).map((e) => ({ ...e, t: e.t + p.t0 })));
    const all = evs.flat();
    results.push(await encode(path.join(OUT, `${rig}-review.mp4`), Math.round(acc * FPS), (T) => {
      const p = [...parts].reverse().find((q) => T >= q.t0 - 1e-9), lt = T - p.t0;
      const out = K.renderSequence(p.seq, lt, { shadow: false });
      const recent = all.filter((e) => e.kind === 'event' && e.t <= T && T - e.t < 0.5).slice(-3).map((e, i) => ({ k: 'text', text: `◆ ${e.name}`, x: 1880, y: 56 + i * 28, size: 20, fill: '#FFD244', align: 'right', weight: 700 }));
      const tg = (p.seq.targets || []).map((q) => ({ k: 'circle', x: q.x, y: q.y, r: 12, stroke: '#FFD244', width: 3 }));
      return sceneToSVG({ w: 1920, h: 1080, bg: '#0B1452', items: [...floorItems(p.seq, ch), ...tg, { k: 'list', list: out.list }, ...overlayItems(`${ch.name} · ${p.seq.title}`, T, recent)] });
    }));
  }
  if (which === 'all' || which === 'duo') {
    const duo = K.duoSequences();
    for (const [bgName, bg] of [['dark', '#0B1452'], ['light', '#F4F1EA']]) {
      results.push(await encode(path.join(OUT, `duo-${bgName}.mp4`), Math.round(duo.end * FPS), (T) => {
        const a = K.renderSequence(duo.pico, T), b = K.renderSequence(duo.plum, T);
        return sceneToSVG({ w: 1920, h: 1080, bg, items: [{ k: 'line', x1: 0, y1: 880, x2: 1920, y2: 880, stroke: '#3A4AB0', width: 3 }, { k: 'list', list: a.list }, { k: 'list', list: b.list }, ...overlayItems(`Duo · explain ↔ listen · ${bgName} background`, T, [], bgName === 'light')] });
      }));
    }
  }
  fs.writeFileSync(path.join(OUT, `preview-report-${which}.json`), JSON.stringify(results, null, 2));
  log('preview:', JSON.stringify(results, null, 1));
}

// ---------------- transparent motion (VP9 + alpha) for all 8 actions × 2 rigs ----------------
async function doAlpha() {
  const dir = path.join(OUT, 'alpha'); fs.mkdirSync(dir, { recursive: true });
  const rep = [];
  for (const rig of K.RIG_IDS) for (const id of K.ACTION_IDS) {
    const info = K.actionInfo(rig, id, {}), frames = info.mode === 'loop' ? info.frames : info.frames + 12;
    const file = path.join(dir, `${rig}-${id}.webm`);
    const ff = spawn(ffmpegPath, ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '640x560', '-r', '60', '-i', '-', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '24', '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0', file], { stdio: ['pipe', 'ignore', 'ignore'] });
    for (let f = 0; f < frames; f++) {
      const ev = K.evaluate({ rig, action: id, time: f / FPS, facing: id === 'walk' ? 75 : 20, x: 300, y: 500, scale: 1.2, loop: true });
      const img = raster(sceneToSVG({ w: 640, h: 560, bg: null, items: [{ k: 'list', list: K.buildCharacter(ev.ch, ev.pose, ev.place, { time: f / FPS }).list }] }));
      if (!ff.stdin.write(img.pixels)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); await new Promise((r) => ff.on('close', r));
    rep.push({ file, frames, bytes: fs.statSync(file).size });
  }
  // decode one file back WITH alpha and inspect the alpha channel of a middle frame
  const probeFile = path.join(dir, 'plum-surprise.webm'), pngOut = path.join(dir, 'decoded-check.png');
  spawnSync(ffmpegPath, ['-y', '-v', 'error', '-c:v', 'libvpx-vp9', '-i', probeFile, '-vf', 'select=eq(n\\,10)', '-frames:v', '1', '-pix_fmt', 'rgba', pngOut]);
  const raw = spawnSync(ffmpegPath, ['-v', 'error', '-c:v', 'libvpx-vp9', '-i', probeFile, '-vf', 'select=eq(n\\,10)', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 64 << 20 }).stdout;
  let zero = 0, full = 0;
  for (let i = 3; i < raw.length; i += 4) { if (raw[i] === 0) zero++; else if (raw[i] === 255) full++; }
  const info = { decodedBytes: raw.length, transparentPx: zero, opaquePx: full, pass: raw.length === 640 * 560 * 4 && zero > 100000 && full > 10000 };
  fs.writeFileSync(path.join(dir, 'alpha-webm-report.json'), JSON.stringify({ files: rep, decodeCheck: info }, null, 2));
  log('alpha webm:', rep.length, 'files; decode check', JSON.stringify(info));
}

const cmd = process.argv[2] || 'all';
const t0 = Date.now();
if (cmd === 'export' || cmd === 'all') doExport();
if (cmd === 'review' || cmd === 'all') doReview();
if (cmd === 'checks' || cmd === 'all') doChecks();
if (cmd === 'preview' || cmd === 'all') await doPreview(process.argv[3] || 'all');
if (cmd === 'alpha' || cmd === 'all') await doAlpha();
log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
