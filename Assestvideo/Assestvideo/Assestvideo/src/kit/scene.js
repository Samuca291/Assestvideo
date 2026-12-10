// AnimationKit scene kit — compositor + public scene playback entry (re-exported by engine.js).
// buildScene(scene, T) is a pure function: environment layers, props, the existing rigs and effects are placed in
// one layer stack and returned as ONE draw list (Canvas via drawList, SVG via listToSVG) — seek(t) == play-through(t).
//
// Coordinate space: scene px of the 1920×1080 composition (origin top-left, y ↓) = the rigs' scene space.
// Stack (back → front): background · [slot 'back'] · midground · [slot 'action'] · foreground · [slot 'front'] · [slot 'overlay']
// Inside a slot, items sort by `z` (then by list order): lower z = further back (e.g. a character behind the bench).
import { M, DEG, FPS, clamp, lerp, seg, smooth, easeInOut, easeOutBack, bump, spring } from './core.js';
import { Pen, rr, transformList, prefixLayers } from './draw.js';
import { ENVIRONMENTS, ENV_IDS, LAYER_IDS, INVEST_ENV_IDS, ALL_ENV_IDS } from './environments.js';
import { PROPS, PROP_IDS, lidAngle, BOARD_CONTENT, drawContent } from './props.js';
import { EFFECTS, EFFECT_IDS, effectInfo, effectDefaults, trailPoint, wipeCovered, pathPoint } from './effects.js';
import { evaluate } from './engine.js';
import { buildCharacter } from './rig.js';
import { drawList } from './render.js';
import { resolveMotions, drawShape, applyDeform, motionEvents, motionCatalog, MOTION_CATEGORY, MOTION_IDS } from './motions.js';

export { ENVIRONMENTS, ENV_IDS, LAYER_IDS, INVEST_ENV_IDS, ALL_ENV_IDS, PROPS, PROP_IDS, lidAngle, BOARD_CONTENT, EFFECTS, EFFECT_IDS, effectInfo, effectDefaults, trailPoint, wipeCovered, pathPoint };
export const VIEW = { w: 1920, h: 1080, cx: 960, cy: 540 };
export const STACK = ['back', 'action', 'front', 'overlay'];

// ---------- reusable motion functions ----------
/** camera clamped to the environment's documented travel */
export function clampCamera(envId, cam = {}) {
  const L = ENVIRONMENTS[envId].camera;
  return { x: clamp(cam.x ?? 0, L.x[0], L.x[1]), y: clamp(cam.y ?? 0, L.y[0], L.y[1]), zoom: clamp(cam.zoom ?? 1, L.zoom[0], L.zoom[1]) };
}
/** layer placement + parallax + camera: world → screen matrix for a layer with the given parallax factor */
export function layerMatrix(cam = {}, parallax = 1) {
  return M.t(M.s(M.t(M.id(), VIEW.cx, VIEW.cy), cam.zoom ?? 1), -VIEW.cx - (cam.x || 0) * parallax, -VIEW.cy - (cam.y || 0) * parallax);
}
/** camera movement: eased interpolation between keys [{ t, x, y, zoom }] (never linear) */
export function cameraAt(keys, t) {
  if (!keys || !keys.length) return { x: 0, y: 0, zoom: 1 };
  const norm = (k) => ({ x: k.x || 0, y: k.y || 0, zoom: k.zoom ?? 1 });
  if (t <= keys[0].t) return norm(keys[0]);
  for (let i = 1; i < keys.length; i++) if (t <= keys[i].t) {
    const a = norm(keys[i - 1]), b = norm(keys[i]), u = easeInOut(seg(t, keys[i - 1].t, keys[i].t));
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), zoom: lerp(a.zoom, b.zoom, u) };
  }
  return norm(keys[keys.length - 1]);
}
/** prop anchor placement: translate → rotate → scale around the anchor origin (the anchor never drifts) */
export function placeMatrix(pl = {}) {
  let m = M.t(M.id(), pl.x || 0, pl.y || 0);
  if (pl.rot) m = M.r(m, pl.rot * DEG);
  const s = pl.scale ?? 1;
  return M.s(m, (pl.flip ? -1 : 1) * s * (pl.sx ?? 1), s * (pl.sy ?? 1));
}
/** squash & stretch with preserved volume: k = vertical stretch (k < 1 squashes) */
export function squashStretch(k) { const v = clamp(k, 0.4, 2.5); return { sx: 1 / Math.sqrt(v), sy: v }; }
/** object entrance: spring pop with overshoot + matching squash; spread into a prop item ({ ...item, ...entrance(t) }) */
export function entrance(t, dur = 0.5) {
  if (t <= 0) return { hidden: true };
  const k = spring(t, 1.5 / dur, 0.42);
  return { ...squashStretch(1 + (k - 1) * 0.7), scaleMul: Math.max(0.001, k) };
}
/** landing squash for an object that touches down at t = 0 (pairs with impact_puff): returns { sx, sy } */
export function landSquash(t, intensity = 0.5) { return t < 0 ? { sx: 1, sy: 1 } : squashStretch(1 - (0.1 + 0.2 * intensity) * Math.exp(-t * 9) * Math.cos(t * 26)); }
/** lid opening amount over time: small anticipation, overshoot, settle. Feed into state.open. */
export function lidMotion(t, { from = 0, to = 1, dur = 0.55 } = {}) {
  const p = clamp(t / dur), main = easeOutBack(seg(p, 0.18, 1), 1.25), antic = -0.06 * bump(p, 0, 0.3) * (1 - main);
  return from + (to - from) * (main + antic);
}

// ---------- compositor ----------
function resolveCamera(scene, T) {
  const raw = typeof scene.camera === 'function' ? scene.camera(T) : Array.isArray(scene.camera) ? cameraAt(scene.camera, T) : scene.camera || {};
  return ENVIRONMENTS[scene.env] ? clampCamera(scene.env, raw) : { x: raw.x || 0, y: raw.y || 0, zoom: raw.zoom ?? 1 };
}
/**
 * PUBLIC SCENE ENTRY (pure). scene = {
 *   env: 'studio' | 'courtyard' | null, hide: ['foreground', …], envTime, camera: { x, y, zoom } | keys[] | fn(T),
 *   items: [
 *     { id, kind: 'prop', prop, x, y, scale, rot, flip, slot, z, state: { open }, content: [...], at: { item, anchor, u, dx, dy, preset } },
 *     { id, kind: 'character', rig, action, start, speed, facing, x, y, scale, inputs, slot, z },
 *     { id, kind: 'effect', effect, start, speed, inputs, slot, z, space } ] }
 * Returns { list, camera, pivots (per character), matrices (per prop, local → screen), env }.
 */
export function buildScene(scene, T = 0) {
  // Animações reutilizáveis: `kind: 'motion'` timeline items are resolved first (pure) — scenes without them are untouched.
  if (!scene._resolved && (scene.items || []).some((it) => it && it.kind === 'motion')) scene = resolveMotions(scene, T);
  const deform = scene.deform && scene.deform.length ? scene.deform : null;
  const env = ENVIRONMENTS[scene.env], cam = resolveCamera(scene, T), world = layerMatrix(cam, 1);
  const list = [], hide = scene.hide || [], pivots = {}, matrices = {}, envT = scene.envTime ?? T;
  const items = (scene.items || []).filter((it) => it && !it.hidden).map((it, i) => ({ slot: it.kind === 'effect' ? 'overlay' : 'action', z: 0, ...it, _i: i, id: it.id || `${it.kind}${i}` }));
  const order = (a, b) => a.z - b.z || a._i - b._i;
  const kids = (id) => items.filter((it) => it.at && it.at.item === id).sort(order);

  function drawItem(it, base) {
    if (it.kind === 'prop') {
      const def = PROPS[it.prop], st = { ...def.defaults, ...(it.state || {}) };
      const m = M.mul(base, placeMatrix({ ...it, scale: (it.scale ?? 1) * (it.scaleMul ?? 1) }));
      matrices[it.id] = m;
      for (const part of def.parts) {
        if (part.slot) {
          if (part.slot === 'content' && it.content && it.content.length) {
            const c = def.anchors.content, pen = new Pen(M.t(m, c.x, c.y), `${it.id}.content`, list);
            pen.clip('content.clip', rr(pen.P(), -8, -8, c.w + 16, c.h + 16, 4)); drawContent(pen, it.content); pen.end();
          }
          for (const ch of kids(it.id)) if ((ch.at.anchor || 'surface') === part.slot) drawChild(ch, def, m);
          continue;
        }
        part.build(new Pen(part.matrix ? M.mul(m, part.matrix(st, def)) : m, `${it.id}.${part.id}`, list), st, T);
      }
    } else if (it.kind === 'character') {
      const ev = evaluate({ rig: it.rig, action: it.action || 'idle', time: Math.max(0, T - (it.start || 0)), speed: it.speed ?? 1, facing: it.facing ?? 0, x: it.x ?? 960, y: it.y ?? (env ? env.groundY : 880), scale: it.scale ?? 1, inputs: it.inputs, loop: it.loop });
      let pose = ev.pose; for (const f of it._poseMods || []) pose = f(pose, ev) || pose; // motions compose with the body action (blink clock untouched)
      const out = buildCharacter(ev.ch, pose, ev.place, { time: T, shadow: it.shadow }), c0 = list.length;
      pivots[it.id] = out.pivots;
      for (const o of prefixLayers(transformList(out.list, base), it.id)) list.push(o);
      for (const h of items.filter((q) => q._heldBy && q._heldBy.actor === it.id).sort(order)) { // pick_up_and_show: prop layered against the holding wing
        const n0 = list.length; drawItem({ ...h, _heldBy: null }, base);
        const sub = list.splice(n0), L = `${it.id}.wing.${h._heldBy.wing}`; let j = n0;
        if (h._heldBy.layer === 'grasp') { let k = n0 - 1; while (k >= c0 && list[k].layer !== L) k--; if (k >= c0) { let s0 = k; while (s0 > c0 && list[s0 - 1].layer === L) s0--; j = list.slice(c0, s0).some((q) => q.layer === `${it.id}.head`) ? s0 : k + 1; } } // under the front wing copy, else just above the back copy
        list.splice(j, 0, ...sub);
      }
      for (const ch of kids(it.id)) { // held props: grip on a rig pivot, aligned with the wing (shoulder → tip)
        const pv = out.pivots[ch.at.anchor]; if (!pv) continue;
        const sh = out.pivots[ch.at.anchor.replace('wingTip', 'shoulder')] || [pv[0], pv[1] + 1];
        const rot = Math.atan2(pv[0] - sh[0], -(pv[1] - sh[1])) / DEG + (ch.rot || 0);
        drawItem({ ...ch, at: null, x: pv[0] + (ch.at.dx || 0), y: pv[1] + (ch.at.dy || 0), rot, scale: (ch.scale ?? 1) * (it.scale ?? 1) }, base);
      }
    } else if (it.kind === 'effect') {
      const def = EFFECTS[it.effect], space = it.space || def.space;
      def.build(new Pen(space === 'screen' ? M.id() : base, `${it.id}.${it.effect}`, list), (T - (it.start || 0)) * (it.speed ?? 1), it.inputs || {});
    } else if (it.kind === 'shape') { // simple editable vector geometry (SHAPES id or SVG path data) — used by follow_path / shape_morph / detail_to_scene
      const m = M.mul(base, placeMatrix({ ...it, scale: (it.scale ?? 1) * (it.scaleMul ?? 1) }));
      matrices[it.id] = m; drawShape(new Pen(m, `${it.id}.shape`, list), it);
    }
  }
  function drawChild(ch, def, m) {
    const a = def.anchors[ch.at.anchor || 'surface'] || { x: 0, y: 0 }, pre = (ch.at.preset && PROPS[ch.prop] && PROPS[ch.prop].presets[ch.at.preset]) || {};
    const ax = a.x0 != null ? lerp(a.x0, a.x1, ch.at.u ?? 0.5) : a.x;
    drawItem({ ...ch, at: null, x: ax + (ch.at.dx || 0) + (pre.dx || 0), y: a.y + (ch.at.dy || 0) + (pre.dy || 0), rot: (ch.rot || 0) + (pre.rot || 0) }, m);
  }
  // Layers are drawn per stage, in their declared order; a layer without `stage` uses its id (base kit: unchanged).
  // Replaceable data surfaces are drawn right after their layer with THAT layer's matrix → a label follows its
  // physical shelf / screen under camera + parallax. scene.overlay is screen space: fixed to the frame.
  const drawSurfaces = (Ld, m) => {
    const S = env.surfaces, C = scene.surfaces; if (!S || !C) return;
    for (const [sid, s] of Object.entries(S)) {
      if (s.layer !== Ld.id || !C[sid] || !C[sid].length) continue;
      const pen = new Pen(M.t(m, s.x, s.y), `${env.id}.surface.${sid}`, list);
      pen.clip('surface.clip', rr(pen.P(), 0, 0, s.w, s.h, 3)); drawContent(pen, C[sid]); pen.end();
    }
  };
  const drawStage = (stage) => {
    if (!env) return;
    for (const Ld of env.layers) {
      if ((Ld.stage || Ld.id) !== stage || hide.includes(Ld.id)) continue;
      const m = layerMatrix(cam, Ld.parallax), n0 = list.length;
      env.build[Ld.id](new Pen(m, `${env.id}.${Ld.id}`, list), envT); if (deform) applyDeform(list, n0, list.length, m, deform, { layer: Ld.id }); drawSurfaces(Ld, m);
    }
  };
  const drawSlot = (slot) => items.filter((it) => !it.at && !it._heldBy && it.slot === slot).sort(order).forEach((it) => { const n0 = list.length; drawItem(it, world); if (deform) applyDeform(list, n0, list.length, world, deform, { item: it.id }); });
  drawStage('background'); drawSlot('back'); drawStage('midground'); drawSlot('action'); drawStage('foreground'); drawSlot('front'); drawSlot('overlay');
  if (scene.overlay && scene.overlay.length) drawContent(new Pen(M.id(), 'screen.overlay', list), scene.overlay);
  return { list, camera: cam, pivots, matrices, env: env ? env.id : null };
}
/** Build + draw a scene on a Canvas 2D context (nothing else is drawn: transparent where the scene is empty). */
export function drawScene(ctx, scene, T = 0) { const out = buildScene(scene, T); drawList(ctx, out.list); return out; }

/** World (scene px) position of a prop anchor, e.g. anchorPoint(scene, 'board', 'center') → focus_ring target. */
export function anchorPoint(scene, itemId, anchor, T = 0, u = 0.5) {
  const out = buildScene({ ...scene, env: null, camera: null }, T), it = (scene.items || []).find((q) => q.id === itemId), m = out.matrices[itemId];
  if (!it || !m) return null;
  const a = PROPS[it.prop].anchors[anchor] || { x: 0, y: 0 }, p = M.ap(m, a.x0 != null ? lerp(a.x0, a.x1, u) : a.x || 0, a.y || 0);
  return { x: p[0], y: p[1] };
}
/** Event markers (seconds on the scene clock) for every effect and character in the scene, plus scene.markers. */
export function sceneEvents(scene) {
  const out = [];
  for (const it of scene.items || []) {
    if (!it || it.hidden) continue;
    const st = it.start || 0, sp = it.speed ?? 1;
    if (it.kind === 'effect') for (const e of effectInfo(it.effect, it.inputs || {}).events) out.push({ t: st + e.t / sp, local: e.t, name: `${it.effect}:${e.name}`, item: it.id, kind: 'effect' });
    else if (it.kind === 'character') { const ev = evaluate({ rig: it.rig, action: it.action || 'idle', time: 0, inputs: it.inputs }); for (const e of ev.events) out.push({ t: st + e.t / sp, local: e.t, name: `${it.rig}.${ev.action}:${e.name}`, item: it.id, kind: 'character' }); }
  }
  out.push(...motionEvents(scene)); // contact, release, handoff, loop… of the reusable motions
  for (const mk of scene.markers || []) out.push({ kind: 'marker', ...mk });
  return out.sort((a, b) => a.t - b.t);
}
export function sceneEnd(scene) {
  if (scene.end != null) return scene.end;
  let end = 0;
  for (const it of scene.items || []) if (it && it.kind === 'effect') end = Math.max(end, (it.start || 0) + effectInfo(it.effect, it.inputs || {}).duration / (it.speed ?? 1));
  return Math.max(end, 1);
}

/** Guides (ground line, anchors, content rect, camera info) as overlay items for sceneToSVG / renderSceneCanvas. Never part of the art list. */
export function sceneGuides(scene, T = 0) {
  const out = buildScene(scene, T), env = ENVIRONMENTS[scene.env], W = layerMatrix(out.camera, 1), g = [], C = '#FFD244';
  const line = (m, x1, y1, x2, y2, stroke = C, dash) => { const a = M.ap(m, x1, y1), b = M.ap(m, x2, y2); g.push({ k: 'line', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke, width: 2, dash }); };
  const dot = (m, x, y, label, col = C) => { const a = M.ap(m, x, y); g.push({ k: 'circle', x: a[0], y: a[1], r: 6, fill: col, stroke: '#09134B', width: 2 }); if (label) g.push({ k: 'text', text: label, x: a[0] + 10, y: a[1] - 8, size: 15, fill: col, weight: 700 }); };
  if (env) {
    line(W, -600, env.groundY, 2520, env.groundY, '#22D7DA');
    line(W, -600, env.floorBand[0], 2520, env.floorBand[0], '#22D7DA', [8, 10]); line(W, -600, env.floorBand[1], 2520, env.floorBand[1], '#22D7DA', [8, 10]);
    const gl = M.ap(W, 30 + out.camera.x, env.groundY);
    g.push({ k: 'text', text: `ground line y=${env.groundY} · floor band ${env.floorBand.join('–')} · camera x ${env.camera.x.join('…')} y ${env.camera.y.join('…')} zoom ${env.camera.zoom.join('–')} · now (${out.camera.x.toFixed(0)}, ${out.camera.y.toFixed(0)}, ×${out.camera.zoom.toFixed(2)})`, x: 30, y: gl[1] + 24, size: 16, fill: '#22D7DA', weight: 700 });
    const z = env.zones.boardWall; [[z.x, z.y, z.x + z.w, z.y], [z.x + z.w, z.y, z.x + z.w, z.y + z.h], [z.x + z.w, z.y + z.h, z.x, z.y + z.h], [z.x, z.y + z.h, z.x, z.y]].forEach((q) => line(layerMatrix(out.camera, env.layers[0].parallax), ...q, '#8CAAF7', [6, 8]));
  }
  for (const it of scene.items || []) {
    const m = it && out.matrices[it.id]; if (!m || it.kind !== 'prop') continue;
    const A = PROPS[it.prop].anchors;
    for (const [name, a] of Object.entries(A)) {
      if (a.w != null) { [[a.x, a.y, a.x + a.w, a.y], [a.x + a.w, a.y, a.x + a.w, a.y + a.h], [a.x + a.w, a.y + a.h, a.x, a.y + a.h], [a.x, a.y + a.h, a.x, a.y]].forEach((q) => line(m, ...q, '#ED4BA4')); dot(m, a.x, a.y, `${it.id}.${name}`, '#ED4BA4'); }
      else if (a.x0 != null) { line(m, a.x0, a.y, a.x1, a.y, C); dot(m, a.x0, a.y, `${it.id}.${name}`); dot(m, a.x1, a.y); }
      else if (a.x != null) dot(m, a.x, a.y, `${it.id}.${name}`);
      else line(m, -140, a.y, 140, a.y, '#8CAAF7', [4, 6]);
    }
  }
  return g;
}

// ---------- the shared example / review scene (same scene in the app and in tools/scene-tools.mjs) ----------
/**
 * demoScene({ env, scale, props: { workbench, display_board, storage_box }, magnifier: 'bench'|'box'|'hand'|'none',
 *   boxOpen 0..1, content: key of BOARD_CONTENT | items[], pico/plum: 'behind'|'front'|'none', actions: { pico, plum },
 *   effect, effectStart, effectSpeed, effectInputs, camera, hide, place: { [propId]: { x, y, scale, z, slot } } })
 */
export function demoScene(o = {}) {
  const env = ENVIRONMENTS[o.env || 'studio'], S = env.slots, s = o.scale ?? 1, show = { workbench: true, display_board: true, storage_box: true, ...(o.props || {}) };
  const place = (id) => ({ x: S[id].x, y: S[id].y, scale: s, z: 10, ...((o.place || {})[id] || {}) });
  const items = [], bench = place('workbench'), board = place('display_board'), box = place('storage_box'), mag = o.magnifier ?? 'bench';
  if (show.display_board) items.push({ id: 'board', kind: 'prop', prop: 'display_board', ...board, z: board.z - 8, content: Array.isArray(o.content) ? o.content : BOARD_CONTENT[o.content ?? 'lens'] });
  const actor = (rig, where, x, facing) => where && where !== 'none' && items.push({ id: rig, kind: 'character', rig, action: (o.actions || {})[rig] || 'idle', x, y: env.groundY + (where === 'behind' ? -10 : 34), scale: s, facing, z: bench.z + (where === 'behind' ? -1 : 1), inputs: (o.inputs || {})[rig] });
  actor('pico', o.pico ?? 'behind', S.lead.x, 25); actor('plum', o.plum ?? 'front', S.support.x + (((o.plum ?? 'front') === 'front') ? 150 : 0), -25);
  if (show.workbench) items.push({ id: 'bench', kind: 'prop', prop: 'workbench', ...bench });
  if (show.storage_box) items.push({ id: 'box', kind: 'prop', prop: 'storage_box', ...box, z: box.z + 4, state: { open: o.boxOpen ?? 1 } });
  const fxId = o.effect, fxIn = { ...(fxId ? effectDefaults(fxId) : {}) }, start = o.effectStart ?? 0, speed = o.effectSpeed ?? 1;
  const boardC = { x: board.x, y: board.y - 315 * board.scale }, benchTop = { x: bench.x + 120 * bench.scale, y: bench.y - 114 * bench.scale }, boxTop = { x: box.x, y: box.y - 100 * box.scale };
  if (fxId === 'focus_ring') Object.assign(fxIn, { target: show.display_board ? boardC : { x: S.lead.x, y: env.groundY - 230 * s }, radius: 150 * s });
  if (fxId === 'motion_trail') fxIn.path = [boxTop, { x: (boxTop.x + benchTop.x) / 2, y: Math.min(boxTop.y, benchTop.y) - 260 * s }, { x: benchTop.x, y: benchTop.y - 60 * s }];
  if (fxId === 'impact_puff') fxIn.point = { x: benchTop.x, y: benchTop.y };
  Object.assign(fxIn, o.effectInputs || {});
  const magItem = { id: 'magnifier', kind: 'prop', prop: 'magnifier', scale: 1, z: 30 };
  if (mag === 'ride' && fxId === 'motion_trail') { // the same path moves any object: here the magnifier rides the trail point
    const q = (T) => trailPoint(fxIn, (T - start) * speed);
    items.push({ ...magItem, scale: s, slot: 'front', _ride: q });
  } else if (mag === 'bench' && show.workbench) items.push({ ...magItem, at: { item: 'bench', anchor: 'surface', u: 0.62, preset: 'rest' } });
  else if (mag === 'box' && show.storage_box) items.push({ ...magItem, at: { item: 'box', anchor: 'interior', preset: 'stow' } });
  else if (mag === 'hand' && items.some((i) => i.id === 'pico')) items.push({ ...magItem, at: { item: 'pico', anchor: 'wingTipL' } });
  else if (mag === 'floor') items.push({ ...magItem, x: S.lead.x + 260, y: env.groundY - 20 * s, rot: 74.68, scale: s });
  if (fxId) items.push({ id: 'fx', kind: 'effect', effect: fxId, start, speed, inputs: fxIn });
  return { env: env.id, camera: o.camera || { x: 0, y: 0, zoom: 1 }, hide: o.hide || [], items };
}
/** resolve time-driven placements of the demo (objects riding a trail) → plain scene for buildScene */
export function resolveScene(scene, T) {
  if (!scene.items.some((it) => it._ride)) return scene;
  return { ...scene, items: scene.items.map((it) => { if (!it._ride) return it; const q = it._ride(T); return { ...it, x: q.x, y: q.y + 40 * (it.scale ?? 1), rot: q.angle * 0.25 }; }) };
}

/** JSON-able description of the whole scene kit (written to public/kit/scene.json by the tools). */
export function sceneKitManifest() {
  return {
    fps: FPS, space: 'scene px, 1920×1080, origin top-left, x → right, y ↓ (same as the rigs). Prop-local: character units, origin = floor anchor (grip for the magnifier). Cue times: seconds from effect start.',
    stack: 'background · slot back · midground · slot action · foreground · slot front · slot overlay; inside a slot sort by z',
    layerTransform: 'screen = (world − camera·parallax − (960,540))·zoom + (960,540)',
    environments: { ...Object.fromEntries(ENV_IDS.map((id) => { const e = ENVIRONMENTS[id]; return [id, { id, name: e.name, light: e.light, source: e.source, groundY: e.groundY, floorBand: e.floorBand, art: e.art, camera: e.camera, layers: e.layers.map((l, i) => ({ order: i, ...l, file: `public/kit/environments/${id}.${l.id}.layered.svg` })), zones: e.zones, slots: e.slots }]; })),
      ...Object.fromEntries(INVEST_ENV_IDS.map((id) => [id, investRecord(id)])) },
    catalog: { 'Cenários › Investimentos': INVEST_ENV_IDS, [MOTION_CATEGORY]: MOTION_IDS },
    motions: Object.fromEntries(motionCatalog().map((r) => [r.id, r])),
    cameraModes: { locked: 'default for every scene: camera at the reference pose (0, 0, zoom 1), zero movement', parallax: 'optional per shot: revealCamera(id, t, strength) — one eased path that ends at the reference pose; strength 0 = locked' },
    props: Object.fromEntries(PROP_IDS.map((id) => { const p = PROPS[id]; return [id, { id, name: p.name, source: p.source, files: [`public/kit/props/${id}.layered.svg`, `public/kit/props/${id}.png`], bounds: p.bounds, parts: p.parts.map((q) => (q.slot ? `[slot:${q.slot}]` : q.id)), anchors: p.anchors, states: p.states, presets: p.presets || {} }]; })),
    effects: Object.fromEntries(EFFECT_IDS.map((id) => { const i = effectInfo(id, {}); return [id, { ...i, clip: `public/kit/effects/${id}.webm` }]; })),
  };
}

// ---------- Cenários › Investimentos: catalog, optional parallax camera, config → scene ----------
const REST = { x: 0, y: 0, zoom: 1 };
/** Optional subtle parallax: the set's single eased reveal path scaled by strength (0…1). Always ENDS at the locked
 *  reference pose, so the reading shot that follows is the clean still — no jump. strength 0 ≡ locked. */
export function revealCamera(envId, T, strength = 1, keys) {
  const e = ENVIRONMENTS[envId], k = keys || (e && e.reveal), s = clamp(strength, 0, 1);
  if (!k || !k.length || !s) return { ...REST };
  const c = cameraAt(k, T);
  return { x: c.x * s, y: c.y * s, zoom: 1 + (c.zoom - 1) * s };
}
/** time (s) at which the reveal has settled = earliest moment figures may appear */
export function revealEnd(envId, keys) { const k = keys || (ENVIRONMENTS[envId] && ENVIRONMENTS[envId].reveal) || []; return k.length ? k[k.length - 1].t : 0; }
/** machine-readable catalog record of one investment environment (paths are relative to the project root) */
export function investRecord(id) {
  const e = ENVIRONMENTS[id], dir = 'public/kit/environments';
  return {
    id, label: e.label, category: 'Cenários › Investimentos', tags: e.tags, light: e.light, dominant: e.dominant, cameraUse: e.cameraUse, source: e.source,
    still: `${dir}/${id}.still.png`, thumbnail: `${dir}/${id}.thumb.png`, layeredSvg: `${dir}/${id}.layered.svg`,
    origin: { note: 'all layers share the scene origin: (0,0) = top-left of the 1920×1080 frame', frame: [1920, 1080], layerOffset: [e.art.x[0], e.art.y[0]], layerSize: [e.art.x[1] - e.art.x[0], e.art.y[1] - e.art.y[0]] },
    layers: e.layers.map((l, i) => ({ order: i, ...l, stage: l.stage || l.id, depth: l.parallax, file: `${dir}/${id}.${l.id}.layered.svg`, png: `${dir}/${id}.${l.id}.png`, offset: [e.art.x[0], e.art.y[0]] })),
    groundY: e.groundY, floorBand: e.floorBand, art: e.art, presenter: e.presenter, overlaySafe: e.overlaySafe, surfaces: e.surfaces,
    camera: { default: 'locked', locked: { ...REST }, limits: e.camera, parallax: { keys: e.reveal, settlesAt: revealEnd(id), easing: 'easeInOut (cubic) between keys', note: 'screen shift per layer = camera.x × parallax × zoom' } },
    zones: e.zones, slots: e.slots,
  };
}
export const investCatalog = () => INVEST_ENV_IDS.map(investRecord);
/**
 * Config → scene for buildScene / drawScene (pure function of T). cfg = {
 *   scene: '<catalog id>', camera: { mode: 'locked' | 'parallax', strength: 0…1, keys?: [{ t, x, y, zoom }] }, hide: ['foreground'],
 *   actor: { rig, action, x, y, facing, scale, start } | [...],   // optional existing rig; defaults to the set's presenter spot
 *   surfaces: { '<surface id>': items[] },                          // follow their physical layer (shelf label, screen)
 *   overlay: { start, fade, items: [] } | items[],                  // screen space, fixed to the frame; never before the camera settles
 *   items: [...extra props / effects], end }
 */
export function investScene(cfg, T = 0) {
  const id = cfg.scene || cfg.env, e = ENVIRONMENTS[id];
  if (!e) throw new Error(`unknown scene id "${id}" — known: ${ALL_ENV_IDS.join(', ')}`);
  const cm = cfg.camera || {}, mode = cm.mode || e.defaultCamera || 'locked', moving = mode === 'parallax' && (cm.strength ?? 1) > 0;
  const camera = mode === 'parallax' ? revealCamera(id, T, cm.strength ?? 1, cm.keys) : { x: cm.x || 0, y: cm.y || 0, zoom: cm.zoom ?? 1 };
  const hold = moving ? revealEnd(id, cm.keys) : 0, P = e.presenter || { x: 960, y: e.groundY };
  const actors = (Array.isArray(cfg.actor) ? cfg.actor : cfg.actor ? [cfg.actor] : []).map((a, i) => ({ id: a.id || a.rig || `actor${i}`, kind: 'character', rig: a.rig || 'pico', action: a.action || 'idle', x: a.x ?? P.x, y: a.y ?? P.y, facing: a.facing ?? P.facing ?? 0, scale: a.scale ?? 1, start: a.start || 0, inputs: a.inputs, z: a.z ?? 10, ...(a.slot ? { slot: a.slot } : {}) }));
  const ov = Array.isArray(cfg.overlay) ? { items: cfg.overlay } : cfg.overlay, markers = [{ t: 0, name: moving ? 'camera:reveal_start' : 'camera:locked' }];
  if (moving) markers.push({ t: hold, name: 'camera:settled' }, { t: hold, name: 'reading_hold:start' });
  let overlay;
  if (ov && ov.items && ov.items.length) {
    const st = Math.max(ov.start || 0, hold), u = smooth(seg(T, st, st + (ov.fade ?? 0.4))), dy = (1 - u) * 16; // eased in, only once the camera is still
    markers.push({ t: st, name: 'overlay:in' });
    const sh = (it) => ({ ...it, alpha: (it.alpha ?? 1) * u, ...(it.y != null ? { y: it.y + dy } : {}), ...(it.y1 != null ? { y1: it.y1 + dy, y2: it.y2 + dy } : {}) });
    overlay = u <= 0 ? [] : ov.items.map(sh);
  }
  const sst = cfg.surfacesStart ?? 0;
  return { env: id, camera, hide: cfg.hide || [], items: [...actors, ...(cfg.items || [])], surfaces: T >= sst ? cfg.surfaces : undefined, overlay, markers, end: cfg.end ?? Math.max(hold + 2, 3) };
}
