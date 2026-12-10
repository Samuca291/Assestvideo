// AnimationKit — Animações reutilizáveis: six reusable MOTIONS (editable source), separate from the artwork they move.
// A motion is a timeline item in the EXISTING item format:  { id, kind: 'motion', motion: '<id>', start (s), speed, inputs: {…} }
// placed in scene.items / cfg.items next to props, characters and effects. buildScene() resolves motions first, so the
// player (drawScene / drawShot) and the exporters (buildScene / buildShot → SVG → PNG / H.264) run the SAME code.
// Everything is a pure function of the shot + time: seek(t) == play-through(t) for target, attachment, pose and loop phase.
// Units: seconds on the shot clock (60 FPS), scene px (1920×1080, origin top-left, y ↓), degrees.
import { M, DEG, TAU, FPS, clamp, lerp, seg, smooth, smoother, easeInOut, easeOut, easeIn, easeOutBack, bump, wobble, mixColor } from './core.js';
import { PROPS } from './props.js';
import { ENVIRONMENTS } from './environments.js';
import { evaluate } from './engine.js';
import { buildCharacter } from './rig.js';
import { buildScene, investScene, layerMatrix, placeMatrix, sceneEvents } from './scene.js';
import { Pen, rr, transformList } from './draw.js';
import { drawList } from './render.js';

const F = (n) => n / FPS; // frames → seconds
const EASE = { linear: (t) => clamp(t), easeInOut, easeIn, easeOut, smooth, smoother };
export const EASINGS = Object.keys(EASE);
const ease = (name, t) => (EASE[name] || easeInOut)(t);
const isPt = (p) => p && typeof p === 'object' && isFinite(p.x) && isFinite(p.y);
const rot2 = (x, y, deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [x * c - y * s, x * s + y * c]; };
const lerpAng = (a, b, t) => a + ((((b - a + 180) % 360) + 360) % 360 - 180) * t;
const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };

// =====================================================================================================================
// Vector contours: SVG path data → flattened contours. ACCEPTED: M L H V C S Q T Z (absolute or relative), any number of
// subpaths. NOT accepted: A (elliptical arc) — convert arcs to cubic Béziers. Curves are flattened to 16 segments each.
// =====================================================================================================================
const PATH_CACHE = new Map();
export function parsePath(d, label = 'path') {
  const key = String(d); if (PATH_CACHE.has(key)) return PATH_CACHE.get(key);
  const errors = [], contours = [], tok = key.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cur = null, lc = null, lq = null;
  const num = () => { const v = parseFloat(tok[i++]); if (!isFinite(v)) errors.push(`${label}: number expected near token ${i} of the path data`); return v || 0; };
  const open = () => { if (!cur) { cur = { pts: [[x, y]], closed: false }; contours.push(cur); } };
  const cubic = (x1, y1, x2, y2, x3, y3) => { open(); const p0 = [x, y]; for (let k = 1; k <= 16; k++) { const t = k / 16, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3; cur.pts.push([a * p0[0] + b * x1 + c * x2 + e * x3, a * p0[1] + b * y1 + c * y2 + e * y3]); } x = x3; y = y3; };
  while (i < tok.length && !errors.length) {
    if (/^[a-zA-Z]$/.test(tok[i])) cmd = tok[i++]; else if (!cmd) { errors.push(`${label}: path data must start with M`); break; }
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; contours.push(cur); cmd = rel ? 'l' : 'L'; lc = lq = null; }
    else if (C === 'Z') { if (cur) cur.closed = true; x = sx; y = sy; cur = null; lc = lq = null; cmd = ''; if (i < tok.length && !/^[a-zA-Z]$/.test(tok[i])) { errors.push(`${label}: numbers after Z need a command letter`); } }
    else if (C === 'L') { open(); x = ox + num(); y = oy + num(); cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'H') { open(); x = ox + num(); cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'V') { open(); y = oy + num(); cur.pts.push([x, y]); lc = lq = null; }
    else if (C === 'C') { const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()]; lc = [a[2], a[3]]; lq = null; cubic(...a); }
    else if (C === 'S') { const c1 = lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y], a = [ox + num(), oy + num(), ox + num(), oy + num()]; lc = [a[0], a[1]]; lq = null; cubic(c1[0], c1[1], ...a); }
    else if (C === 'Q' || C === 'T') { const q = C === 'Q' ? [ox + num(), oy + num()] : lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y], e = [ox + num(), oy + num()]; lq = q; lc = null; cubic(x + (2 / 3) * (q[0] - x), y + (2 / 3) * (q[1] - y), e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1]), e[0], e[1]); }
    else errors.push(`${label}: unsupported path command "${cmd}"${C === 'A' ? ' (elliptical arc) — convert arcs to cubic Béziers (C)' : ''}. Accepted commands: M L H V C S Q T Z (absolute or relative).`);
  }
  for (const c of contours) { const n = c.pts.length; if (n > 1 && Math.hypot(c.pts[0][0] - c.pts[n - 1][0], c.pts[0][1] - c.pts[n - 1][1]) < 1e-9) c.pts.pop(); }
  const out = { contours, errors }; PATH_CACHE.set(key, out); return out;
}

/** Simple example geometry (editable). Pivot of every silhouette = (0, 0) of its own coordinates. `details` are drawn on top. */
const circ = (r) => { const k = +(r * 0.5523).toFixed(3); return `M${r} 0 C${r} ${k} ${k} ${r} 0 ${r} C${-k} ${r} ${-r} ${k} ${-r} 0 C${-r} ${-k} ${-k} ${-r} 0 ${-r} C${k} ${-r} ${r} ${-k} ${r} 0 Z`; };
export const SHAPES = {
  paper_sheet: { name: 'Folha de papel', pivot: 'centre', d: 'M-70 -92 L70 -92 L70 92 L-70 92 Z', fill: '#F4F8FF', details: [{ d: 'M-48 -62 L48 -62 L48 -52 L-48 -52 Z', fill: '#243CDB' }, { d: 'M-48 -34 L48 -34 L48 -27 L-48 -27 Z M-48 -12 L48 -12 L48 -5 L-48 -5 Z M-48 10 L20 10 L20 17 L-48 17 Z', fill: '#8CAAF7' }, { d: 'M-48 44 L-22 44 L-22 70 L-48 70 Z', fill: '#FF851D' }, { d: 'M-12 32 L14 32 L14 70 L-12 70 Z', fill: '#22D7DA' }, { d: 'M24 52 L48 52 L48 70 L24 70 Z', fill: '#ED4BA4' }] },
  envelope: { name: 'Envelope', pivot: 'centre', d: 'M-104 -64 L104 -64 L104 64 L-104 64 Z', fill: '#FFD244', details: [{ d: 'M-104 64 L-8 -6 L8 -6 L104 64 Z', fill: '#FFC21A' }, { d: 'M-104 -64 L104 -64 L10 14 Q0 22 -10 14 Z', fill: '#F2A21E' }, { d: circ(13), fill: '#ED4BA4' }] },
  paper_plane: { name: 'Avião de papel', pivot: 'centre; nose points to +x (use orient)', d: 'M70 0 L-58 -40 L-34 0 L-58 40 Z', fill: '#F4F8FF', details: [{ d: 'M70 0 L-34 0 L-58 40 Z', fill: '#C3D2FA' }, { d: 'M70 0 L-34 0 L-40 14 Z', fill: '#8CAAF7' }] },
  package: { name: 'Pacote', pivot: 'base centre', d: 'M-48 -76 L48 -76 L48 0 L-48 0 Z', fill: '#FF9A3C', details: [{ d: 'M-48 -76 L48 -76 L48 -60 L-48 -60 Z', fill: '#FFC878' }, { d: 'M-9 -76 L9 -76 L9 0 L-9 0 Z', fill: '#C55A0C', alpha: 0.75 }, { d: 'M18 -34 L38 -34 L38 -14 L18 -14 Z', fill: '#F4F8FF' }] },
  coin: { name: 'Moeda', pivot: 'centre', d: circ(70), fill: '#FFD244', details: [{ d: circ(52), fill: '#F2A21E' }, { d: 'M-8 -30 L8 -30 L8 30 L-8 30 Z', fill: '#FFD244' }] },
  house: { name: 'Casa', pivot: 'centre', d: 'M0 -84 L88 -10 L62 -10 L62 76 L-62 76 L-62 -10 L-88 -10 Z', fill: '#22D7DA', details: [{ d: 'M-16 76 L-16 22 L16 22 L16 76 Z', fill: '#180A59' }, { d: 'M-46 0 L-22 0 L-22 24 L-46 24 Z M22 0 L46 0 L46 24 L22 24 Z', fill: '#FFD244' }] },
  flag: { name: 'Bandeira (ancorada no mastro, x = 0)', pivot: 'pole top', d: 'M0 0 L150 0 L150 86 L0 86 Z', fill: '#ED4BA4', details: [{ d: 'M0 30 L150 30 L150 56 L0 56 Z', fill: '#FFD244' }] },
  pole: { name: 'Mastro', pivot: 'base', d: 'M-6 0 L6 0 L6 -330 L-6 -330 Z', fill: '#8CAAF7', details: [{ d: circ(11).replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, a, b) => `${a} ${+b - 334}`), fill: '#FFD244' }] },
};
export const SHAPE_IDS = Object.keys(SHAPES);
const shapeDef = (s) => (typeof s === 'string' ? SHAPES[s] || { d: s } : s) || { d: '' };
function fillContours(p, part, contours, fill, alpha) {
  const path = p.P(); let any = false;
  for (const c of contours) { if (c.pts.length < 2) continue; any = true; c.pts.forEach((q, i) => (i ? path.L(q[0], q[1]) : path.M(q[0], q[1]))); path.Z(); }
  if (any && alpha !== 0) p.fill(part, path, fill, alpha, contours.length > 1 ? 'evenodd' : undefined);
}
/** Draw a `kind: 'shape'` item (pen already carries the item matrix). */
export function drawShape(p, it) {
  const A = it.alpha ?? 1;
  if (it._morph) { const mo = it._morph; fillContours(p, 'silhouette', mo.contours, mo.fill, A); for (const dt of mo.details) fillContours(p, 'detail', parsePath(dt.d).contours, dt.fill || '#FFFFFF', (dt.alpha ?? 1) * dt.w * A); return; }
  const def = shapeDef(it.shape ?? it.d);
  fillContours(p, 'silhouette', parsePath(def.d).contours, it.fill || def.fill || '#F4F8FF', A);
  for (const dt of it.details || def.details || []) fillContours(p, 'detail', parsePath(dt.d).contours, dt.fill || '#FFFFFF', (dt.alpha ?? 1) * A);
}

// ---------- shape_morph: contour correspondence ----------
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function arcParams(pts) { const n = pts.length, cum = [0]; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); } return { cum, len: cum[n] || 1 }; }
function sampleClosed(pts, ap, t) {
  const n = pts.length, s = (((t % 1) + 1) % 1) * ap.len; let lo = 0, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ap.cum[m] <= s) lo = m; else hi = m; }
  const d = ap.cum[lo + 1] - ap.cum[lo], u = d > 0 ? (s - ap.cum[lo]) / d : 0, p = pts[lo], q = pts[(lo + 1) % n];
  return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
}
/** Validate two silhouettes for shape_morph → { ok, errors[], contours }. Messages are meant to be shown to the author. */
export function validateMorph(from, to) {
  const A = parsePath(shapeDef(from).d, 'shape_morph "from"'), B = parsePath(shapeDef(to).d, 'shape_morph "to"'), errors = [...A.errors, ...B.errors];
  for (const [nm, S] of [['from', A], ['to', B]]) {
    if (!S.contours.length) errors.push(`shape_morph: "${nm}" has no contour (empty or unknown shape). Use a SHAPES id or SVG path data.`);
    S.contours.forEach((c, i) => { if (!c.closed) errors.push(`shape_morph: contour ${i + 1} of "${nm}" is open — every contour must be closed with Z.`); else if (c.pts.length < 3 || Math.abs(area(c.pts)) < 1e-6) errors.push(`shape_morph: contour ${i + 1} of "${nm}" has no area (needs at least 3 distinct vertices).`); });
  }
  if (!errors.length && A.contours.length !== B.contours.length) errors.push(`shape_morph: contour count differs (from: ${A.contours.length}, to: ${B.contours.length}). Both silhouettes need the same number of closed contours, matched in drawing order — merge / split contours or morph each one as a separate item.`);
  return { ok: !errors.length, errors, contours: [A.contours.length, B.contours.length] };
}
const MORPH_CACHE = new Map();
function prepMorph(from, to, corr = 'auto') {
  const key = JSON.stringify([shapeDef(from).d, shapeDef(to).d, corr]); if (MORPH_CACHE.has(key)) return MORPH_CACHE.get(key);
  const v = validateMorph(from, to), out = { ...v, pairs: [] };
  if (v.ok) {
    const A = parsePath(shapeDef(from).d).contours, B = parsePath(shapeDef(to).d).contours;
    A.forEach((ca, ci) => {
      const pa = ca.pts, pb = Math.sign(area(pa)) === Math.sign(area(B[ci].pts)) ? B[ci].pts : [...B[ci].pts].reverse(); // same winding
      const ap = arcParams(pa), bp = arcParams(pb), ta = pa.map((_, i) => ap.cum[i] / ap.len), tb = pb.map((_, i) => bp.cum[i] / bp.len);
      let off = 0;
      if (corr !== 'start') { let best = Infinity; for (const o of tb) { let e = 0; for (let k = 0; k < 32; k++) { const a = sampleClosed(pa, ap, k / 32), b = sampleClosed(pb, bp, k / 32 + o); e += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; } if (e < best - 1e-9) { best = e; off = o; } } }
      // shared parameters = every vertex of BOTH outlines (+ uniform fill-in) → the end shapes are reproduced exactly
      const ts = [...ta, ...tb.map((t) => (((t - off) % 1) + 1) % 1), ...Array.from({ length: 48 }, (_, k) => k / 48)].sort((p, q) => p - q).filter((t, i, arr) => !i || t - arr[i - 1] > 1e-7);
      out.pairs.push({ a: ts.map((t) => sampleClosed(pa, ap, t)), b: ts.map((t) => sampleClosed(pb, bp, t + off)), srcA: pa, srcB: B[ci].pts });
    });
  }
  MORPH_CACHE.set(key, out); return out;
}
/** Interpolated silhouette at eased progress e (0…1): exact source contours at 0, exact destination contours at 1. */
export function morphAt(from, to, e, corr) {
  const A = shapeDef(from), B = shapeDef(to), pm = prepMorph(from, to, corr), fa = A.fill || '#F4F8FF', fb = B.fill || fa;
  const det = (S, w) => (w > 0.001 ? (S.details || []).map((d) => ({ ...d, w })) : []);
  if (!pm.ok) { const S = e < 0.5 ? A : B; return { valid: false, contours: parsePath(S.d).contours, fill: S.fill || fa, details: det(S, 1) }; } // incompatible → hard swap (see validateMorph)
  const contours = e <= 0 ? pm.pairs.map((p) => ({ pts: p.srcA })) : e >= 1 ? pm.pairs.map((p) => ({ pts: p.srcB })) : pm.pairs.map((p) => ({ pts: p.a.map((q, i) => [lerp(q[0], p.b[i][0], e), lerp(q[1], p.b[i][1], e)]) }));
  return { valid: true, contours, fill: e <= 0 ? fa : e >= 1 ? fb : /^#[0-9a-f]{6}$/i.test(fa) && /^#[0-9a-f]{6}$/i.test(fb) ? mixColor(fa, fb, e) : e < 0.5 ? fa : fb, details: [...det(A, 1 - seg(e, 0, 0.35)), ...det(B, seg(e, 0.65, 1))] };
}

// ---------- follow_path: arc-length sampler over ordered points, SVG path data or a named project curve ----------
const LUT_CACHE = new Map();
/** spec: [{x,y}…] (smooth through points) | { points, smooth: false } | { d: 'M…' } | 'name' → scene.paths[name] */
export function pathSampler(spec, paths = {}) {
  let unknown = null;
  if (typeof spec === 'string') { if (paths[spec]) spec = paths[spec]; else if (/^\s*[Mm]/.test(spec)) spec = { d: spec }; else { unknown = spec; spec = null; } }
  const key = JSON.stringify([spec, unknown]); if (LUT_CACHE.has(key)) return LUT_CACHE.get(key);
  let pts = [], errors = unknown ? [`follow_path: no curve named "${unknown}" in the shot's "paths" (known: ${Object.keys(paths).join(', ') || 'none'})`] : [];
  const P = Array.isArray(spec) ? spec : spec && spec.points;
  if (P && P.length > 1 && P.every(isPt)) {
    if (spec.smooth === false || P.length === 2) pts = P.map((q) => [q.x, q.y]);
    else for (let i = 0; i < P.length - 1; i++) { // Catmull-Rom through the points (the renderer's existing path convention)
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = i ? 1 : 0; k <= 24; k++) { const u = k / 24, c = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - d) * u * u + (-a + 3 * b - 3 * c2 + d) * u * u * u); pts.push([c(p0.x, p1.x, p2.x, p3.x), c(p0.y, p1.y, p2.y, p3.y)]); }
    }
  } else if (spec && typeof spec.d === 'string') { const pp = parsePath(spec.d, 'follow_path path'); errors = pp.errors; const c = pp.contours[0]; if (c) pts = c.closed ? [...c.pts, c.pts[0]] : c.pts; }
  if (pts.length < 2 && !unknown) errors.push('follow_path: path needs at least two points — give ordered points [{x,y},…], { d: "M…" } SVG path data, or the name of a curve in the shot\'s "paths".');
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const out = { pts, cum, len: cum[cum.length - 1] || 0, errors }; LUT_CACHE.set(key, out); return out;
}
function lutPoint(L, s) {
  const n = L.pts.length; if (n < 2) return n ? L.pts[0] : [0, 0];
  if (s <= 0) return L.pts[0]; if (s >= L.len) return L.pts[n - 1];
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.cum[m] <= s) lo = m; else hi = m; }
  const d = L.cum[hi] - L.cum[lo], u = d > 0 ? (s - L.cum[lo]) / d : 0;
  return [lerp(L.pts[lo][0], L.pts[hi][0], u), lerp(L.pts[lo][1], L.pts[hi][1], u)];
}
/** Point at arc-length fraction u (0…1): constant speed through bends, exact endpoints; angle = direction of travel (deg). */
export function pathAt(L, u) {
  const s = clamp(u) * L.len, p = lutPoint(L, s), h = Math.min(14, L.len * 0.04) || 1, a = lutPoint(L, Math.max(0, s - h)), b = lutPoint(L, Math.min(L.len, s + h));
  return { x: p[0], y: p[1], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG, u: clamp(u) };
}

// =====================================================================================================================
// Shot helpers: placement, references, actors
// =====================================================================================================================
/** default grip per prop (prop-local units): override per shot with inputs.grip / align / layer */
export const GRIPS = {
  magnifier: { x: 0, y: 0, align: 'wing', layer: 'grasp', doc: 'anchor "grip" on the handle; follows the wing direction; wing tip wraps over the handle' },
  storage_box: { x: 0, y: -4, align: 'upright', layer: 'carry', doc: 'base centre; stays upright; rests ON the wing tip (use scale ≤ 0.45)' },
};
const localAnchor = (it, a) => {
  if (isPt(a)) return [a.x, a.y];
  if (it.kind === 'prop' && typeof a === 'string') { const an = PROPS[it.prop].anchors[a]; if (an) return an.w != null ? [an.x + an.w / 2, an.y + an.h / 2] : [an.x0 != null ? (an.x0 + an.x1) / 2 : an.x || 0, an.y || 0]; }
  return [0, 0];
};
/** move an item so that its local anchor sits at world (x, y) with rotation rot (the anchor never drifts) */
function placeAt(it, x, y, rot, anchor) {
  const a = localAnchor(it, anchor), s = (it.scale ?? 1) * (it.scaleMul ?? 1), r = it.kind === 'character' ? 0 : rot ?? it.rot ?? 0, o = rot2(a[0] * s * (it.flip ? -1 : 1) * (it.sx ?? 1), a[1] * s * (it.sy ?? 1), r);
  it.x = x - o[0]; it.y = y - o[1]; if (it.kind !== 'character') it.rot = r;
}
const worldOf = (it, local) => M.ap(placeMatrix({ ...it, scale: (it.scale ?? 1) * (it.scaleMul ?? 1) }), local[0], local[1]);
function actorEval(scene, it, T, mods) {
  const env = ENVIRONMENTS[scene.env];
  const ev = evaluate({ rig: it.rig, action: it.action || 'idle', time: Math.max(0, T - (it.start || 0)), speed: it.speed ?? 1, facing: it.facing ?? 0, x: it.x ?? 960, y: it.y ?? (env ? env.groundY : 880), scale: it.scale ?? 1, inputs: it.inputs, loop: it.loop });
  let P = ev.pose; for (const f of mods || []) P = f(P, ev) || P;
  return { ev, pose: P, out: buildCharacter(ev.ch, P, ev.place, { time: T }) };
}
/** world position (scene px) of a reference at time T: {x,y} | 'itemId' | { item, anchor } — characters resolve to the head */
export function refPoint(scene, ref, T) {
  if (isPt(ref)) return { x: ref.x, y: ref.y };
  const base = scene._base || scene, sc = resolveMotions(base, T, 2), id = typeof ref === 'string' ? ref : ref && ref.item, it = (sc.items || []).find((q) => q && q.id === id);
  if (!it) return null;
  if (it.kind === 'character') { const e = actorEval(sc, it, T, it._poseMods); return { x: e.out.pivots.head[0], y: e.out.pivots.head[1] }; }
  if (it.kind === 'prop') { const b = PROPS[it.prop].bounds, a = ref.anchor ? localAnchor(it, ref.anchor) : PROPS[it.prop].anchors.lens ? localAnchor(it, 'lens') : [(b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2], p = worldOf(it, a); return { x: p[0], y: p[1] }; }
  return { x: it.x || 0, y: it.y || 0 };
}
const snap = (t) => { const f = t * FPS, r = Math.round(f); return Math.abs(f - r) < 1e-6 ? r / FPS : t; }; // a time on a frame boundary becomes exactly n/60, so beats (26/60) and sums (1.6 + 1.2) compare exactly
const localT = (m, T) => snap((T - (m.start || 0)) * (m.speed ?? 1));
const inputsOf = (m) => ({ ...motionDefaults(m.motion), ...(m.inputs || {}) });

// =====================================================================================================================
// The six motions
// =====================================================================================================================
const PU = { ANT: F(7), CONTACT: F(26), CLOSE: F(6), LIFT: F(30), PLACE: F(30), BACK: F(24) }; // frame-aligned beats of pick_up_and_show
function pickTimes(inp) {
  const held = inp.enter === 'held', tC = held ? -1 : PU.CONTACT, tS = held ? 0 : tC + PU.CLOSE + PU.LIFT, tH = tS + Math.max(0, +inp.hold || 0), place = inp.then === 'place';
  return { held, tC, tS, tH, place, tR: place ? tH + PU.PLACE : Infinity, tE: place ? tH + PU.PLACE + PU.BACK : tH };
}
/** wing IK: elevation / azimuth that put the (unbent) wing tip on a world point. Returns { e, a, short } (short = px out of reach). */
function wingIK(ch, pose, place, shoulder, side, G) {
  const sq = pose.squash || 1, d = rot2((G.x - shoulder[0]) / place.s, (G.y - shoulder[1]) / place.s, -pose.lean), len = ch.wing.len;
  let vx = (d[0] * Math.sqrt(sq)) / len, vy = d[1] / sq / len; const r = Math.hypot(vx, vy) || 1e-6, rr2 = clamp(r, 0.5, 1);
  vx *= rr2 / r; vy *= rr2 / r;
  const e = Math.acos(clamp(vy, -1, 1)), yaw = pose.yaw * DEG, a0 = Math.atan2(Math.sin(yaw), side * Math.cos(yaw)), a = a0 + side * Math.acos(clamp(vx / Math.max(1e-6, Math.sin(e)), -1, 1));
  return { e: e / DEG, a: ((a / DEG + 540) % 360) - 180, short: Math.abs(r - rr2) * len * place.s };
}

export const MOTIONS = {
  look_at_target: {
    id: 'look_at_target', label: 'Olhar que acompanha um alvo', filter: 'Personagens', stage: 3, mode: 'hold', source: 'src/kit/motions.js#look_at_target',
    reference: 'https://en.esotericsoftware.com/spine-examples-owl', targets: ['character: pico | plum (composes with any of the 8 actions; blink clock untouched)'],
    inputs: [
      { key: 'actor', type: 'item', kind: 'character', default: null, label: 'actor (character item id)' },
      { key: 'target', type: 'ref', default: null, label: 'target: character id | moving item id | { item, anchor } | { x, y } scene px' },
      { key: 'duration', type: 'number', min: 0.2, max: 30, step: 0.05, default: 2, unit: 's', label: 'track / hold (s)' },
      { key: 'release', type: 'select', options: ['neutral', 'away', 'hold'], default: 'neutral', label: 'after the hold: return to neutral, turn away, or keep looking' },
      { key: 'away', type: 'ref', default: null, label: 'where "away" looks (default: opposite side, head height)' },
      { key: 'awayHold', type: 'number', min: 0, max: 5, step: 0.05, default: 0.6, unit: 's', label: 'time spent looking away (s)' },
      { key: 'headLag', type: 'number', min: 0, max: 0.5, step: 0.01, default: 0.14, unit: 's', label: 'head delay behind the eyes (s)' },
      { key: 'head', type: 'number', min: 0, max: 1, step: 0.05, default: 1, label: 'head share (0 = eyes only)' },
      { key: 'neck', type: 'number', min: 0, max: 45, step: 1, default: 30, unit: 'deg', label: 'max head yaw away from the body (rig range ±45°)' },
    ],
    times(inp) { const D = +inp.duration, hold = inp.release === 'away' ? D + 0.5 + inp.awayHold : D, /* away = 0.5 s swing + awayHold */ out = inp.release === 'hold' ? 0 : 0.45; return { D, hold, end: hold + inp.headLag + out }; },
    duration(inp) { return this.times(inp).end; },
    events(inp) { const t = this.times(inp); return [{ t: 0, name: 'eyes_lead' }, { t: inp.headLag, name: 'head_follows' }, ...(inp.release === 'away' ? [{ t: t.D, name: 'turn_away' }] : []), { t: t.hold, name: inp.release === 'hold' ? 'hold' : 'release' }, ...(inp.release === 'hold' ? [] : [{ t: t.end, name: 'neutral' }])]; },
    apply(sc, m, T, byId) {
      const inp = inputsOf(m), it = byId(inp.actor), t = localT(m, T), sp = m.speed ?? 1; if (!it || it.kind !== 'character' || t < 0) return;
      const tm = this.times(inp), rel = inp.release !== 'hold' ? 1 : 0, lag = inp.headLag;
      const wE = easeOut(seg(t, 0, 0.14)) * (1 - rel * easeInOut(seg(t, tm.hold, tm.hold + 0.27)));                       // eyes lead in AND out
      const wH = easeInOut(seg(t, lag, lag + 0.42)) * (1 - rel * easeInOut(seg(t, tm.hold + lag, tm.end))) * inp.head;    // head follows, slightly late
      if (wE <= 0 && wH <= 0) return;
      const trk = (tl) => refPoint(sc, inp.target, (m.start || 0) + Math.max(0, tl) / sp); // tracked reference as seen at local time tl (pure)
      const q0 = trk(t), hs = [0.6, 1, 1.4].map((k) => trk(t - lag * k)); if (!q0 || hs.some((q) => !q)) return;
      const ph = { x: (hs[0].x + hs[1].x + hs[2].x) / 3, y: (hs[0].y + hs[1].y + hs[2].y) / 3 };                           // delayed + smoothed
      let pe = q0, aw = null, kH = 0;
      if (inp.release === 'away' && t > tm.D) { // the eyes dart away first (0.2 s); the head swings after them in angle space, slower (0.5 s)
        const self = refPoint(sc, inp.actor, T), qd = trk(tm.D) || q0, kE = easeInOut(seg(t, tm.D, tm.D + 0.2));
        aw = (inp.away && refPoint(sc, inp.away, T)) || { x: self.x - Math.sign(qd.x - self.x || 1) * 420 * (it.scale ?? 1), y: self.y - 40 };
        kH = easeInOut(seg(t - lag, tm.D, tm.D + 0.5)); pe = { x: lerp(q0.x, aw.x, kE), y: lerp(q0.y, aw.y, kE) };
      }
      (it._poseMods = it._poseMods || []).push((P, ev) => {
        const s = ev.place.s, hx = ev.place.x + (P.tx + P.hx) * s, hy = ev.place.y + (ev.ch.head.cy + P.ty + P.hy) * s;
        const head = (p) => { const hdx = p.x - hx, hdy = p.y - hy; return [clamp(clamp(hdx / (420 * s), -1, 1) * 62 - P.yaw, -inp.neck, inp.neck), clamp(hdy / (7 * s), -10, 9), clamp(hdx / (300 * s), -1, 1) * 3]; };
        const a = head(ph), b = aw ? head(aw) : a, dyaw = lerp(a[0], b[0], kH) * wH;
        P.headYaw = clamp(P.headYaw + dyaw, -45, 45); P.nod += lerp(a[1], b[1], kH) * wH; P.tilt += lerp(a[2], b[2], kH) * wH;
        const dx = pe.x - hx, dy = pe.y - hy, L = Math.hypot(dx, dy) || 1, k = clamp(L / (110 * s)), settle = 1 - 0.35 * Math.min(1, Math.abs(dyaw) / 30); // eyes re-centre as the head arrives
        P.gx = lerp(P.gx, (dx / L) * k * settle, wE); P.gy = lerp(P.gy, (dy / L) * k * 0.85, wE);
        return P;
      });
    },
  },

  pick_up_and_show: {
    id: 'pick_up_and_show', label: 'Pegar e mostrar um objeto', filter: 'Personagens', stage: 2, mode: 'hold', source: 'src/kit/motions.js#pick_up_and_show',
    reference: 'https://pt.esotericsoftware.com/blog/Holding-Items-Spine-Tips-10', targets: ['character: pico | plum', 'prop with a grip: magnifier, storage_box (scale ≤ 0.45) or any prop / shape with inputs.grip'],
    inputs: [
      { key: 'actor', type: 'item', kind: 'character', default: null, label: 'actor (character item id)' },
      { key: 'prop', type: 'item', kind: 'prop', default: null, label: 'prop (item id), bound at its grip on the contact frame' },
      { key: 'grip', type: 'ref', default: null, label: 'grip: prop anchor name | { x, y } prop-local (default: GRIPS[prop])' },
      { key: 'align', type: 'select', options: ['auto', 'wing', 'upright'], default: 'auto', label: 'grip alignment: follow the wing or stay upright (or a number: fixed deg)' },
      { key: 'alignOffset', type: 'number', min: -180, max: 180, step: 1, default: 0, unit: 'deg', label: 'extra rotation of the held prop' },
      { key: 'layer', type: 'select', options: ['auto', 'grasp', 'carry'], default: 'auto', label: 'layering: grasp = wing tip over the prop, carry = prop over the wing' },
      { key: 'wing', type: 'select', options: ['auto', 'L', 'R'], default: 'auto', label: 'wing' },
      { key: 'enter', type: 'select', options: ['reach', 'held'], default: 'reach', label: 'reach for it, or start already holding (prop kept from the previous shot)' },
      { key: 'hold', type: 'number', min: 0, max: 20, step: 0.05, default: 1.2, unit: 's', label: 'show beat (s)' },
      { key: 'then', type: 'select', options: ['keep', 'place'], default: 'keep', label: 'afterwards: keep holding, or place and release' },
      { key: 'placeAt', type: 'ref', default: null, label: 'release position { x, y, rot } of the grip (default: where it was picked up)' },
      { key: 'show', type: 'ref', default: { e: 132, a: 38 }, label: 'show pose of the wing { e: elevation from hanging, a: azimuth toward the viewer } (deg) — raise e for short wings' },
    ],
    duration(inp) { const t = pickTimes(inp); return t.tE; },
    events(inp) { const t = pickTimes(inp); return [...(t.held ? [{ t: 0, name: 'held' }] : [{ t: 0, name: 'reach_start' }, { t: t.tC, name: 'contact' }, { t: t.tC + PU.CLOSE, name: 'lift' }, { t: t.tS, name: 'show' }]), { t: t.tH, name: 'hold_end' }, ...(t.place ? [{ t: t.tR, name: 'release' }, { t: t.tE, name: 'rest' }] : [])]; },
    /** full solution (pure): wing, IK targets, contact / release residuals — also used by the acceptance checks */
    solve(sc, m, byId) {
      const inp = inputsOf(m), it = byId(inp.actor), pr = byId(inp.prop); if (!it || !pr || it.kind !== 'character') return null;
      const key = 'pu:' + m.id; sc._memo = sc._memo || {}; if (sc._memo[key]) return sc._memo[key];
      const tm = pickTimes(inp), sp = m.speed ?? 1, abs = (t) => (m.start || 0) + t / sp, ch = evaluate({ rig: it.rig, action: 'idle', time: 0 }).ch;
      const G = GRIPS[pr.prop] || { x: 0, y: 0, align: 'wing', layer: 'grasp' }, g = inp.grip != null ? localAnchor(pr, inp.grip) : [G.x, G.y];
      const align = inp.align === 'auto' ? G.align : inp.align, layer = inp.layer === 'auto' ? G.layer : inp.layer;
      const rest = { p: worldOf(pr, g), rot: pr.rot || 0 }, gp = { x: rest.p[0], y: rest.p[1] };
      const pl = isPt(inp.placeAt) ? { p: [inp.placeAt.x, inp.placeAt.y], rot: inp.placeAt.rot ?? rest.rot } : rest, pp = { x: pl.p[0], y: pl.p[1] };
      const r0 = actorEval(sc, it, abs(Math.max(0, tm.tC)), null), s = r0.ev.place.s;
      let S = inp.wing; if (S !== 'L' && S !== 'R') { const dL = Math.hypot(gp.x - r0.out.pivots.shoulderL[0], gp.y - r0.out.pivots.shoulderL[1]), dR = Math.hypot(gp.x - r0.out.pivots.shoulderR[0], gp.y - r0.out.pivots.shoulderR[1]); S = dL <= dR ? 'L' : 'R'; }
      const side = S === 'L' ? 1 : -1;
      const assist = (Gw, e0) => { const dx = (Gw.x - e0.out.pivots['shoulder' + S][0]) / s, dy = (Gw.y - e0.out.pivots['shoulder' + S][1]) / s; return { lean: clamp(dx * 0.07, -13, 13), tx: clamp(dx * 0.14, -16, 16), ty: clamp((dy - 30) * 0.22, 0, 16) }; };
      const ik = (Gw, tAbs) => { // body assist first (lean / shift / crouch toward the prop), then the exact wing angles for THAT body pose
        const as = assist(Gw, actorEval(sc, it, tAbs, null)), body = (P) => { P.lean += as.lean; P.tx += as.tx; P.ty += as.ty; return P; };
        const e1 = actorEval(sc, it, tAbs, [body]), sol = wingIK(e1.ev.ch, e1.pose, e1.ev.place, e1.out.pivots['shoulder' + S], side, Gw);
        const e2 = actorEval(sc, it, tAbs, [body, (P) => { P['w' + S + 'e'] = sol.e; P['w' + S + 'a'] = sol.a; P['w' + S + 'b'] = 0; return P; }]), tip = e2.out.pivots['wingTip' + S];
        return { ...sol, as, tip, residual: [Gw.x - tip[0], Gw.y - tip[1]], errorPx: Math.hypot(Gw.x - tip[0], Gw.y - tip[1]) };
      };
      const C = tm.held ? null : ik(gp, abs(tm.tC)), R = tm.place ? ik(pp, abs(tm.tR)) : null;
      const problems = [];
      for (const [nm, q] of [['pickup', C], ['release', R]]) if (q && q.short > 2) problems.push(`pick_up_and_show "${m.id}": the ${nm} grip point is ${q.short.toFixed(0)} px outside the reach of ${it.id}'s wing — move the actor closer (reach ≈ ${(0.5 * ch.wing.len * s).toFixed(0)}–${(ch.wing.len * s).toFixed(0)} px from the shoulder) or change the grip / placeAt.`);
      return (sc._memo[key] = { inp, tm, S, side, g, align, layer, rest, pl, C, R, problems, abs });
    },
    apply(sc, m, T, byId) {
      const so = this.solve(sc, m, byId); if (!so) return;
      const { inp, tm, S, C, R } = so, it = byId(inp.actor), pr = byId(inp.prop), t = localT(m, T); if (t < 0) return;
      const kR = tm.held ? 1 : easeInOut(seg(t, PU.ANT * 0.6, tm.tC)), kS = tm.held ? 1 : easeOutBack(seg(t, tm.tC + PU.CLOSE, tm.tS), 0.9), kP = tm.place ? easeInOut(seg(t, tm.tH, tm.tR)) : 0, kB = tm.place ? easeInOut(seg(t, tm.tR + F(3), tm.tE)) : 0;
      const ant = tm.held ? 0 : bump(t, 0, PU.ANT * 2.2), sh = inp.show || {}, es = sh.e ?? 132, as = sh.a ?? 38;
      const aC = tm.held ? 0 : smooth(seg(t, 0, tm.tC)) * (1 - smooth(seg(t, tm.tC + PU.CLOSE, tm.tS))), aR = tm.place ? smooth(seg(t, tm.tH, tm.tR)) * (1 - smooth(seg(t, tm.tR, tm.tE))) : 0; // body assist: exactly 1 on the contact / release frames
      const grip = (tm.held ? 1 : smooth(seg(t, tm.tC, tm.tC + PU.CLOSE))) * (tm.place ? 1 - smooth(seg(t, tm.tR - F(9), tm.tR)) : 1); // wing closes after contact, opens just before release
      const mod = (P) => {
        const e0 = P['w' + S + 'e'], a0 = P['w' + S + 'a'], b0 = P['w' + S + 'b'];
        let e = e0, a = a0;
        if (C) { e = lerp(e, C.e, kR); a = lerpAng(a, C.a, kR); }
        e = lerp(e, es, kS); a = lerpAng(a, as, kS);
        if (R) { e = lerp(e, R.e, kP); a = lerpAng(a, R.a, kP); e = lerp(e, e0, kB); a = lerpAng(a, a0, kB); }
        P['w' + S + 'e'] = e - 6 * ant; P['w' + S + 'a'] = a - 14 * ant;
        P['w' + S + 'b'] = lerp(b0, 0, Math.max(kR, kS) * (1 - kB)) + 24 * grip + 8 * wobble(t - tm.tS, 3, 0.35) * (tm.held ? 0 : 1) - 5 * wobble(t - tm.tE + PU.BACK * 0.3, 3, 0.4) * (tm.place ? 1 : 0);
        for (const [q, w] of [[C, aC], [R, aR]]) if (q && w > 0) { P.lean += q.as.lean * w; P.tx += q.as.tx * w; P.ty += q.as.ty * w; }
        const lift = tm.held ? 0 : bump(t, tm.tC + PU.CLOSE, tm.tS + F(8)); P.squash *= 1 + 0.02 * lift - 0.012 * ant; P.browL += 2.5 * kS * (1 - kP); P.browR += 2.5 * kS * (1 - kP);
        return P;
      };
      (it._poseMods = it._poseMods || []).unshift(mod);
      if (!tm.held && t < tm.tC) return;                                                    // not yet in contact: the prop stays where the shot put it
      if (t >= tm.tR) { placeAt(pr, so.pl.p[0], so.pl.p[1], so.pl.rot, { x: so.g[0], y: so.g[1] }); return; } // released: stays exactly where it was let go
      const now = actorEval(sc, it, T, [mod]), tip = now.out.pivots['wingTip' + S], shd = now.out.pivots['shoulder' + S];
      const wingRot = Math.atan2(tip[0] - shd[0], -(tip[1] - shd[1])) / DEG, held = (typeof so.align === 'number' ? so.align : so.align === 'upright' ? 0 : wingRot) + (inp.alignOffset || 0);
      const bIn = tm.held ? 1 : smooth(seg(t, tm.tC, tm.tC + F(16))), bOut = tm.place ? smooth(seg(t, tm.tR - F(16), tm.tR)) : 0; // blend rest → held → place transform
      let rot = lerpAng(so.rest.rot, held, bIn), px = tip[0] + (C ? C.residual[0] * (1 - bIn) : 0), py = tip[1] + (C ? C.residual[1] * (1 - bIn) : 0);
      if (R) { rot = lerpAng(rot, so.pl.rot, bOut); px += R.residual[0] * bOut; py += R.residual[1] * bOut; }
      placeAt(pr, px, py, rot, { x: so.g[0], y: so.g[1] });
      pr._heldBy = { actor: it.id, wing: S, layer: so.layer };
    },
  },

  detail_to_scene: {
    id: 'detail_to_scene', label: 'Um detalhe vira a próxima cena', filter: 'Transições', stage: 9, mode: 'one-shot', source: 'src/kit/motions.js#detail_to_scene',
    reference: 'https://simple-vt-demos.jakearchibald.com/6-expanding-image/', targets: ['source detail in this shot → matching content of the shot in "next" (with or without characters)'],
    inputs: [
      { key: 'source', type: 'ref', default: null, label: 'source detail: { surface } | { item, anchor | rect } | { rect: { x, y, w, h } } (scene px)' },
      { key: 'destination', type: 'ref', default: 'frame', label: 'matching content in the NEXT shot: same forms, or "frame"' },
      { key: 'duration', type: 'number', min: 0.2, max: 4, step: 0.05, default: 1.1, unit: 's', label: 'expansion (s)' },
      { key: 'easing', type: 'select', options: EASINGS, default: 'easeInOut', label: 'easing' },
      { key: 'radius', type: 'number', min: 0, max: 80, step: 1, default: 10, unit: 'px', label: 'corner radius of the detail' },
      { key: 'thumbnail', type: 'select', options: [true, false], default: true, label: 'show the destination content on the source detail before the handoff (guarantees the match)' },
      { key: 'backdrop', type: 'select', options: ['auto', 'hold', 'fade'], default: 'auto', label: 'source shot behind the detail: hold, or fade (transparent destinations)' },
    ],
    duration(inp) { return +inp.duration; },
    events(inp) { return [{ t: 0, name: 'handoff' }, { t: +inp.duration, name: 'settled' }]; },
    apply() {}, // composed by buildShot (needs the next shot)
  },

  follow_path: {
    id: 'follow_path', label: 'Percorrer um caminho desenhado', filter: 'Movimento', stage: 1, mode: 'one-shot', source: 'src/kit/motions.js#follow_path',
    reference: 'https://animejs.com/documentation/svg/createmotionpath/', targets: ['prop', 'shape', 'character (root position; orient ignored)'],
    inputs: [
      { key: 'target', type: 'item', default: null, label: 'layer to move (item id)' },
      { key: 'path', type: 'path', default: null, label: 'path: name in the shot\'s "paths" | [{x,y},…] | { points, smooth: false } | { d: "M…" }' },
      { key: 'duration', type: 'number', min: 0.1, max: 30, step: 0.05, default: 2, unit: 's', label: 'duration (s)' },
      { key: 'easing', type: 'select', options: EASINGS, default: 'easeInOut', label: 'easing' },
      { key: 'orient', type: 'select', options: [false, true], default: false, label: 'turn to face the direction of travel' },
      { key: 'orientOffset', type: 'number', min: -180, max: 180, step: 1, default: 0, unit: 'deg', label: 'rotation added to the travel direction' },
      { key: 'anchor', type: 'ref', default: null, label: 'point of the layer that rides the path: prop anchor name | { x, y } local (default: its origin)' },
    ],
    duration(inp) { return +inp.duration; },
    events(inp) { return [{ t: 0, name: 'depart' }, { t: +inp.duration, name: 'arrive' }]; },
    apply(sc, m, T, byId) {
      const inp = inputsOf(m), it = byId(inp.target), L = pathSampler(inp.path, sc.paths); if (!it || L.pts.length < 2) return;
      const q = pathAt(L, ease(inp.easing, seg(localT(m, T), 0, +inp.duration)));
      placeAt(it, q.x, q.y, inp.orient ? q.angle + (inp.orientOffset || 0) : undefined, inp.anchor);
    },
  },

  shape_morph: {
    id: 'shape_morph', label: 'Uma forma se transforma em outra', filter: 'Transformações', stage: 1, mode: 'one-shot', source: 'src/kit/motions.js#shape_morph',
    reference: 'https://examples.motion.dev/js/svg-path-morphing', targets: ['shape item (kind: "shape")'],
    accepts: 'Closed vector contours: a SHAPES id or SVG path data using M L H V C S Q T Z (absolute / relative). Both silhouettes need the same number of closed contours (matched in drawing order). Arcs (A) and open contours are rejected with a message (validateMorph / validateShot).',
    inputs: [
      { key: 'target', type: 'item', kind: 'shape', default: null, label: 'shape item that morphs (its pivot stays put)' },
      { key: 'from', type: 'shape', default: 'paper_sheet', label: 'source silhouette: SHAPES id | { d, fill, details }' },
      { key: 'to', type: 'shape', default: 'envelope', label: 'destination silhouette' },
      { key: 'duration', type: 'number', min: 0.1, max: 10, step: 0.05, default: 1.2, unit: 's', label: 'duration (s)' },
      { key: 'easing', type: 'select', options: EASINGS, default: 'easeInOut', label: 'easing' },
      { key: 'correspondence', type: 'select', options: ['auto', 'start'], default: 'auto', label: 'contour correspondence: best alignment, or each path\'s own start point' },
      { key: 'bounce', type: 'number', min: 0, max: 0.15, step: 0.005, default: 0.05, label: 'anticipation / overshoot of the scale (0 = none)' },
    ],
    duration(inp) { return +inp.duration; },
    events(inp) { return [{ t: 0, name: 'morph_start' }, { t: +inp.duration * 0.5, name: 'halfway' }, { t: +inp.duration, name: 'destination_reached' }]; },
    apply(sc, m, T, byId) {
      const inp = inputsOf(m), it = byId(inp.target); if (!it) return;
      const u = seg(localT(m, T), 0, +inp.duration), k = 1 - inp.bounce * bump(u, 0, 0.2) + inp.bounce * 1.2 * bump(u, 0.7, 1); // exactly 1 at both ends
      it.kind = 'shape'; it._morph = morphAt(inp.from, inp.to, ease(inp.easing, u), inp.correspondence); it.scaleMul = (it.scaleMul ?? 1) * k;
    },
  },

  ambient_breeze: {
    id: 'ambient_breeze', label: 'Brisa contínua no cenário', filter: 'Ambiente', stage: 4, mode: 'loop', source: 'src/kit/motions.js#ambient_breeze',
    reference: 'https://esotericsoftware.com/spine-examples-windmill', targets: ['environment parts by name (leaves, curtain, awning…)', 'shape / prop items (flag, banner…)'],
    inputs: [
      { key: 'layers', type: 'layers', default: [], label: 'flexible layers: [{ part (name, or prefix*) | item, layer?, anchor: top|bottom|left|right (stem / rail / pole side), rigid? (0…1 share next to the anchor that stays still), strength? (×), phase? (0…1), cycles? (whole sways per cycle), lag? (rad, wave travelling to the free end), each? (bend every fill on its own) }]' },
      { key: 'strength', type: 'number', min: 0, max: 60, step: 0.5, default: 12, unit: 'px', label: 'sway of the free end (px)' },
      { key: 'cycle', type: 'number', min: 1, max: 20, step: 0.1, default: 4, unit: 's', label: 'cycle duration (s) — the loop length' },
      { key: 'phase', type: 'number', min: 0, max: 1, step: 0.01, default: 0, label: 'phase offset (0…1 of a cycle)' },
    ],
    duration(inp) { return +inp.cycle; },
    events(inp) { return [{ t: 0, name: 'cycle_start' }, { t: +inp.cycle, name: 'loop' }]; },
    apply(sc, m, T) {
      const inp = inputsOf(m), t = localT(m, T), cyc = Math.max(0.1, +inp.cycle);
      for (const L of inp.layers || []) (sc.deform = sc.deform || []).push({ ...L, amp: inp.strength * (L.strength ?? 1), theta: TAU * ((t / cyc) * Math.max(1, Math.round(L.cycles || 1)) + inp.phase + (L.phase || 0)), lag: L.lag ?? 1.1 });
    },
  },
};
export const MOTION_IDS = Object.keys(MOTIONS);
export const MOTION_CATEGORY = 'Animações reutilizáveis';
export const MOTION_FILTERS = ['Personagens', 'Transições', 'Movimento', 'Transformações', 'Ambiente'];
export function motionDefaults(id) { return Object.fromEntries(MOTIONS[id].inputs.map((d) => [d.key, d.default])); }
export function motionInfo(id, inputs = {}) {
  const m = MOTIONS[id], inp = { ...motionDefaults(id), ...inputs }, duration = m.duration(inp);
  return { id, label: m.label, filter: m.filter, mode: m.mode, duration, frames: Math.round(duration * FPS), inputs: m.inputs, events: m.events(inp), targets: m.targets, source: m.source, reference: m.reference, accepts: m.accepts };
}

/** seamless sway: periodic in theta (position AND speed join at every cycle); u = 0 at the anchor … 1 at the free end */
export const breezeWave = (theta) => (Math.sin(theta) + 0.3 * Math.sin(2 * theta + 0.9)) / 1.21;
const partMatch = (part, sel) => (sel.endsWith('*') ? String(part).startsWith(sel.slice(0, -1)) : part === sel);
/** Bend the selected fills of list[n0…n1) (screen space, matrix m = world → screen). Rigid art, text and labels are never touched. */
export function applyDeform(list, n0, n1, m, defs, where) {
  const im = inv(m);
  for (const D of defs) {
    if (where.layer ? !D.part || (D.layer && D.layer !== where.layer) : D.item !== where.item) continue;
    const idx = []; for (let i = n0; i < n1; i++) { const it = list[i]; if (it.op === 'fill' && (!D.part || partMatch(it.part, D.part))) idx.push(i); }
    const groups = D.each ? idx.map((i) => [i]) : idx.length ? [idx] : [];
    for (const g of groups) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const i of g) for (const c of list[i].d) for (let k = 1; k < c.length; k += 2) { const p = M.ap(im, c[k], c[k + 1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const A = D.anchor ?? 'top', vert = A === 'top' || A === 'bottom' || (isPt(A) && !D.free), a = isPt(A) ? A : null; // vert: hangs / grows along y, sways along x
      const from = a ? (vert ? a.y : a.x) : A === 'top' ? y0 : A === 'bottom' ? y1 : A === 'left' ? x0 : x1, to = a ? (vert ? (Math.abs(y1 - a.y) > Math.abs(y0 - a.y) ? y1 : y0) : Math.abs(x1 - a.x) > Math.abs(x0 - a.x) ? x1 : x0) : A === 'top' ? y1 : A === 'bottom' ? y0 : A === 'left' ? x1 : x0;
      const span = to - from || 1, rg = clamp(D.rigid || 0, 0, 0.95), bend = (x, y) => { const u = clamp((clamp(((vert ? y : x) - from) / span) - rg) / (1 - rg)), d = D.amp * Math.pow(u, 1.6) * breezeWave(D.theta - D.lag * u); return vert ? [x + d, y] : [x, y + d]; };
      const mv = (X, Y) => { const p = M.ap(im, X, Y), q = bend(p[0], p[1]); return M.ap(m, q[0], q[1]); };
      for (const i of g) {
        const out = []; let cx = 0, cy = 0;
        for (const c of list[i].d) {
          if (c[0] === 'L') { const n = Math.min(12, Math.max(1, Math.ceil(Math.hypot(c[1] - cx, c[2] - cy) / 36))); for (let k = 1; k <= n; k++) out.push(['L', ...mv(lerp(cx, c[1], k / n), lerp(cy, c[2], k / n))]); } // long edges curve instead of shearing
          else if (c.length > 1) { const q = [c[0]]; for (let k = 1; k < c.length; k += 2) q.push(...mv(c[k], c[k + 1])); out.push(q); }
          else out.push(c);
          if (c.length > 1) { cx = c[c.length - 2]; cy = c[c.length - 1]; }
        }
        list[i] = { ...list[i], d: out };
      }
    }
  }
}

// =====================================================================================================================
// Resolver (called by buildScene) + shots (config → frames), events, validation, registry
// =====================================================================================================================
/** Resolve every motion item of a scene at time T → plain scene for the compositor (pure). upto: last stage to run. */
export function resolveMotions(scene, T, upto = 9) {
  const mots = (scene.items || []).filter((it) => it && it.kind === 'motion' && MOTIONS[it.motion]);
  if (!mots.length) return scene;
  const items = scene.items.map((it) => (it && it.kind !== 'motion' ? { ...it } : it)), byId = (id) => items.find((it) => it && it.id === id && it.kind !== 'motion');
  const sc = { ...scene, items, _resolved: true, _base: scene._base || scene, deform: [...(scene.deform || [])] };
  for (let st = 1; st <= Math.min(upto, 4); st++) for (const m of mots) if (MOTIONS[m.motion].stage === st) MOTIONS[m.motion].apply(sc, { id: `${m.motion}@${m.start || 0}`, ...m }, T, byId);
  return sc;
}
/** Shot config (the documented JSON) → scene for buildScene. Same fields as the investment configs + paths, envTime, next. */
export function shotScene(cfg, T = 0) {
  const id = cfg.scene || cfg.env, extra = { paths: cfg.paths || {}, ...(cfg.envTime != null ? { envTime: cfg.envTime } : {}) };
  if (id) return { ...investScene(cfg, T), ...extra };
  const actors = (Array.isArray(cfg.actor) ? cfg.actor : cfg.actor ? [cfg.actor] : []).map((a, i) => ({ id: a.id || a.rig || `actor${i}`, kind: 'character', rig: a.rig || 'pico', action: a.action || 'idle', x: a.x ?? 960, y: a.y ?? 880, facing: a.facing ?? 0, scale: a.scale ?? 1, start: a.start || 0, inputs: a.inputs, z: a.z ?? 10 }));
  return { env: null, camera: { x: 0, y: 0, zoom: 1 }, items: [...actors, ...(cfg.items || [])], overlay: Array.isArray(cfg.overlay) ? cfg.overlay : undefined, markers: [], end: cfg.end ?? 3, ...extra }; // no set: native transparency
}
const transitionOf = (cfg) => (cfg.next ? (cfg.items || []).find((it) => it && it.kind === 'motion' && it.motion === 'detail_to_scene') : null);
/** screen-space frame { c, w, h, rot } of a detail reference inside a built scene */
function detailFrame(ref, sc, built) {
  const fr = (m, x, y, w, h) => { const c = M.ap(m, x + w / 2, y + h / 2), k = Math.hypot(m[0], m[1]); return { c, w: w * k, h: h * Math.hypot(m[2], m[3]), rot: Math.atan2(m[1], m[0]) / DEG }; };
  if (!ref || ref === 'frame') return { c: [960, 540], w: 1920, h: 1080, rot: 0 };
  const env = ENVIRONMENTS[sc.env];
  if (ref.surface && env && env.surfaces && env.surfaces[ref.surface]) { const s = env.surfaces[ref.surface], L = env.layers.find((l) => l.id === s.layer); return fr(layerMatrix(built.camera, L ? L.parallax : 1), s.x, s.y, s.w, s.h); }
  if (ref.item && built.matrices[ref.item]) {
    const it = (sc.items || []).find((q) => q && q.id === ref.item), m = built.matrices[ref.item]; let r = ref.rect;
    if (!r && it && it.kind === 'prop') { const an = PROPS[it.prop].anchors[ref.anchor || 'content'], b = PROPS[it.prop].bounds; r = an && an.w != null ? an : an && an.r ? { x: an.x - an.r, y: an.y - an.r, w: 2 * an.r, h: 2 * an.r } : { x: b.x[0], y: b.y[0], w: b.x[1] - b.x[0], h: b.y[1] - b.y[0] }; }
    if (!r) r = { x: -70, y: -92, w: 140, h: 184 };
    return fr(m, r.x, r.y, r.w, r.h);
  }
  if (ref.rect) return fr(layerMatrix(built.camera, 1), ref.rect.x, ref.rect.y, ref.rect.w, ref.rect.h);
  return { c: [960, 540], w: 1920, h: 1080, rot: 0 };
}
/**
 * PUBLIC SHOT ENTRY (pure): config + time → { list, … }. One shot, or a shot that hands a visible detail over to
 * cfg.next (detail_to_scene). Before the handoff the destination content is shown ON the source detail (same content,
 * position, crop and scale by construction); it then expands until the next shot sits in its own, steady framing.
 */
export function buildShot(cfg, T = 0) {
  const tr = transitionOf(cfg);
  if (!tr) { const sc = shotScene(cfg, T); return { ...buildScene(sc, T), shot: 0, time: T, scene: sc }; }
  const inp = inputsOf(tr), t0 = tr.start || 0, D = +inp.duration, t = snap(T - t0);
  if (t >= D) { const nx = buildShot(cfg.next, snap(t - D)); return { ...nx, shot: nx.shot + 1 }; }                             // settled: the next shot plays on its own clock
  const scA = shotScene(cfg, T), A = buildScene(scA, T), scB = shotScene(cfg.next, 0), B = buildScene(scB, 0);
  if (t < 0 && inp.thumbnail === false) return { ...A, shot: 0, time: T, scene: scA };
  const S = detailFrame(inp.source, resolveMotions(scA, T), A), Dd = detailFrame(inp.destination, resolveMotions(scB, 0), B);
  const u = ease(inp.easing, seg(t, 0, D)), k0 = Math.max(S.w / Dd.w, S.h / Dd.h), k = k0 * Math.pow(1 / k0, u);         // cover-fit crop, exponential zoom
  const c = [lerp(S.c[0], Dd.c[0], u), lerp(S.c[1], Dd.c[1], u)], rot = lerpAng(S.rot - Dd.rot, 0, u);
  let Mu = M.t(M.s(M.r(M.t(M.id(), c[0], c[1]), rot * DEG), k), -Dd.c[0], -Dd.c[1]);                                        // next-shot screen px → this frame
  const w0 = { x: Dd.c[0] - S.w / k0 / 2, y: Dd.c[1] - S.h / k0 / 2, w: S.w / k0, h: S.h / k0 }, wu = smoother(seg(t, 0, D)), big = { x: -60, y: -60, w: 2040, h: 1200 };
  const win = { x: lerp(w0.x, big.x, wu), y: lerp(w0.y, big.y, wu), w: lerp(w0.w, big.w, wu), h: lerp(w0.h, big.h, wu) };
  const pen = new Pen(Mu, 'detail.window'), clip = rr(pen.P(), win.x, win.y, win.w, win.h, (inp.radius / k0) * (1 - wu)).c;
  const fade = inp.backdrop === 'fade' || (inp.backdrop === 'auto' && !scB.env) ? 1 - smooth(seg(t, D * 0.3, D * 0.95)) : 1;
  const list = fade < 0.999 ? [{ op: 'group', layer: 'shot.source', part: 'shot.source.fade', alpha: Math.max(0, fade) }, ...A.list, { op: 'endgroup', layer: 'shot.source' }] : [...A.list];
  list.push({ op: 'clip', layer: 'detail.window', part: 'detail.window.clip', d: clip }, ...transformList(B.list, Mu), { op: 'end', layer: 'detail.window' });
  return { ...A, list, shot: 0, time: T, scene: scA, transition: { u, source: S, destination: Dd, matrix: Mu, handoff: t0, settled: t0 + D } };
}
export function drawShot(ctx, cfg, T = 0) { const out = buildShot(cfg, T); drawList(ctx, out.list); return out; }
/** END of a shot (s): the config's `end`, or — with a detail_to_scene handoff — handoff + expansion + the next shot. */
export function shotEnd(cfg) { const tr = transitionOf(cfg); return tr ? (tr.start || 0) + +inputsOf(tr).duration + shotEnd(cfg.next) : cfg.end ?? shotScene(cfg, 0).end ?? 3; }
/** motion markers of a scene (contact, release, handoff… on the scene clock) — merged into sceneEvents() */
export function motionEvents(scene) {
  const out = [];
  for (const it of scene.items || []) if (it && it.kind === 'motion' && MOTIONS[it.motion]) { const st = it.start || 0, sp = it.speed ?? 1; for (const e of motionInfo(it.motion, it.inputs).events) out.push({ t: st + e.t / sp, local: e.t, name: `${it.motion}:${e.name}`, item: it.id || it.motion, kind: 'motion' }); }
  return out;
}
/** EV of a whole shot config (camera, actions, effects, motions; the next shot's events are shifted past the handoff). */
export function shotEvents(cfg) {
  const tr = transitionOf(cfg), ev = sceneEvents(shotScene(cfg, 0)).map((e) => ({ ...e, shot: 0 }));
  if (!tr) return ev;
  const off = (tr.start || 0) + +inputsOf(tr).duration;
  return [...ev.filter((e) => e.t <= off), ...shotEvents(cfg.next).map((e) => ({ ...e, t: e.t + off, shot: (e.shot || 0) + 1 }))].sort((a, b) => a.t - b.t);
}
/** Validation messages for a shot config (unknown ids, missing references, incompatible silhouettes, out-of-reach grips). */
export function validateShot(cfg) {
  const out = [], sc = shotScene(cfg, 0), ids = new Set((sc.items || []).filter((q) => q && q.kind !== 'motion').map((q) => q.id)), byId = (id) => sc.items.find((q) => q && q.id === id && q.kind !== 'motion');
  for (const it of sc.items || []) {
    if (!it || it.kind !== 'motion') continue;
    const def = MOTIONS[it.motion]; if (!def) { out.push(`unknown motion id "${it.motion}" — known: ${MOTION_IDS.join(', ')}`); continue; }
    const inp = inputsOf(it), need = (k) => { if (!ids.has(inp[k])) out.push(`${it.motion}: "${k}" must be the id of an item in this shot (got ${JSON.stringify(inp[k])}; items: ${[...ids].join(', ') || 'none'})`); };
    if (it.motion === 'look_at_target') { need('actor'); if (!isPt(inp.target) && !ids.has(typeof inp.target === 'string' ? inp.target : inp.target && inp.target.item)) out.push('look_at_target: "target" must be a character id, an item id, { item, anchor } or a point { x, y }'); }
    if (it.motion === 'pick_up_and_show') { need('actor'); need('prop'); if (ids.has(inp.actor) && ids.has(inp.prop)) { const so = def.solve({ ...sc, _memo: {} }, { id: it.id || it.motion, ...it }, byId); if (so) out.push(...so.problems); } }
    if (it.motion === 'follow_path') { need('target'); out.push(...pathSampler(inp.path, sc.paths).errors); }
    if (it.motion === 'shape_morph') { need('target'); out.push(...validateMorph(inp.from, inp.to).errors); }
    if (it.motion === 'ambient_breeze' && !(inp.layers || []).length) out.push('ambient_breeze: "layers" is empty — list the flexible layers, e.g. [{ "part": "curtain", "anchor": "top" }]');
    if (it.motion === 'ambient_breeze') { // every selector must match something, otherwise nothing would move
      const L = buildScene({ ...sc, items: sc.items.filter((q) => q && q.kind !== 'motion') }, 0).list;
      for (const l of inp.layers || []) if (!(l.part ? L.some((q) => q.op === 'fill' && partMatch(q.part, l.part)) : ids.has(l.item))) out.push(`ambient_breeze: ${l.part ? `no artwork part named "${l.part}" in scene "${sc.env}"` : `no item "${l.item}" in this shot`} — nothing would move (part names = data-part values in public/kit/environments/<id>.<layer>.layered.svg)`);
    }
    if (it.motion === 'detail_to_scene' && !cfg.next) out.push('detail_to_scene: the shot needs "next" (the destination shot config) so the detail has something to become');
    if (it.motion === 'detail_to_scene' && cfg.next) {
      const found = (ref, s2, idset) => !ref || ref === 'frame' || (ref.surface ? !!(ENVIRONMENTS[s2.env] && (ENVIRONMENTS[s2.env].surfaces || {})[ref.surface]) : ref.item ? idset.has(ref.item) : !!ref.rect);
      const nsc = shotScene(cfg.next, 0), nids = new Set((nsc.items || []).filter((q) => q && q.kind !== 'motion').map((q) => q.id));
      if (!found(inp.source, sc, ids)) out.push(`detail_to_scene: "source" ${JSON.stringify(inp.source)} was not found in this shot — use { surface } (a data surface of the set), { item, anchor | rect } or { rect: { x, y, w, h } }`);
      if (!found(inp.destination, nsc, nids)) out.push(`detail_to_scene: "destination" ${JSON.stringify(inp.destination)} was not found in the next shot — use { surface }, { item, anchor | rect }, { rect } or "frame"`);
    }
  }
  if (cfg.next) out.push(...validateShot(cfg.next).map((s) => `next → ${s}`));
  return out;
}
/** machine-readable registry record of one motion (paths relative to the project root) */
export function motionRecord(id) {
  const i = motionInfo(id);
  return { id, label: i.label, category: MOTION_CATEGORY, filter: i.filter, mode: i.mode, timing: { units: 'seconds on the shot clock; 60 FPS; item fields: start (s), speed (×), inputs', defaultDuration: i.duration, defaultFrames: i.frames, events: i.events },
    targets: i.targets, parameters: i.inputs.map((d) => ({ key: d.key, type: d.type, default: d.default, ...(d.unit ? { unit: d.unit } : {}), ...(d.options ? { options: d.options } : {}), ...(d.min != null ? { min: d.min, max: d.max } : {}), doc: d.label })),
    ...(i.accepts ? { accepts: i.accepts } : {}), item: { kind: 'motion', motion: id, start: 0, inputs: '…' }, source: i.source, reference: i.reference,
    preview: `review/motions/${id}.preview.mp4`, thumbnail: `public/kit/motions/${id}.thumb.png`, examples: [`examples/motions/${id}.json`, `examples/motions/${id}.rebind.json`] };
}
export const motionCatalog = () => MOTION_IDS.map(motionRecord);

/** pose + pivots of an actor with every motion applied (checks / tooling) */
export function actorState(scene, id, T) {
  const sc = resolveMotions(scene, T), it = (sc.items || []).find((q) => q && q.id === id && q.kind === 'character'); if (!it) return null;
  const e = actorEval(sc, it, T, it._poseMods); return { pose: e.pose, pivots: e.out.pivots, item: it };
}
/** IK / binding solution of a pick_up_and_show item: wing, grip, contact + release error (px), reach problems */
export function pickupSolution(scene, motionId) {
  const m = (scene.items || []).find((q) => q && q.kind === 'motion' && q.id === motionId), sc = { ...scene, items: scene.items.map((q) => (q && q.kind !== 'motion' ? { ...q } : q)), _memo: {} };
  return m ? MOTIONS.pick_up_and_show.solve(sc, m, (id) => sc.items.find((q) => q && q.id === id && q.kind !== 'motion')) : null;
}
