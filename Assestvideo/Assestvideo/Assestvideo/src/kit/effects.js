// AnimationKit scene kit — the four reusable EFFECTS (animation modules).
// Each effect is a pure function of its local time (seconds from effect start, after `speed`) and its inputs,
// drawn on its own transparent layer. Positions are scene px. Cue times/events are relative to effect start.
import { TAU, DEG, FPS, clamp, lerp, seg, smooth, smoother, easeInOut, easeOut, easeIn, hash01, mixColor } from './core.js';

const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const pt = (v, d) => (v && isFinite(v.x) && isFinite(v.y) ? v : d);

// ---------- Bézier/Catmull-Rom path with arc-length lookup (used by motion_trail and by callers that ride it) ----------
function crPoint(P, s) {
  const n = P.length - 1, f = clamp(s, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
  const c = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - d) * u * u + (-a + 3 * b - 3 * c2 + d) * u * u * u);
  return [c(p0.x, p1.x, p2.x, p3.x), c(p0.y, p1.y, p2.y, p3.y)];
}
/** point at arc-length fraction u (0..1) of the smooth path through `points` [{x,y}…] */
export function pathPoint(points, u) {
  const N = 48, L = [0]; let prev = crPoint(points, 0);
  for (let i = 1; i <= N; i++) { const q = crPoint(points, i / N); L.push(L[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1])); prev = q; }
  const target = clamp(u, 0, 1) * L[N]; let i = 1;
  while (i < N && L[i] < target) i++;
  const span = L[i] - L[i - 1] || 1, s = (i - 1 + (target - L[i - 1]) / span) / N;
  return crPoint(points, s);
}

const DEF_PATH = [{ x: 520, y: 640 }, { x: 900, y: 380 }, { x: 1340, y: 600 }];
const trailTiming = (inp) => { const frames = Math.round(num(inp.frames, 32)), D = frames / FPS; return { frames, D, arrive: Math.round(frames * num(inp.travel, 0.72)) / FPS }; };
/** Position of the moving point of motion_trail at local time t → { x, y, angle (deg), u }. Move ANY object with it. */
export function trailPoint(inputs = {}, t = 0) {
  const P = inputs.path && inputs.path.length > 1 ? inputs.path : DEF_PATH, { arrive } = trailTiming(inputs);
  const u = easeInOut(seg(t, 0, arrive)), a = pathPoint(P, u), b = pathPoint(P, Math.min(1, u + 0.01)), c = pathPoint(P, Math.max(0, u - 0.01));
  return { x: a[0], y: a[1], u, angle: Math.atan2(b[1] - c[1], b[0] - c[0]) / DEG };
}
const wipeTiming = (inp) => {
  const frames = Math.round(num(inp.frames, 42)), hold = Math.max(1, Math.round(num(inp.hold, 4))), fin = Math.ceil((frames - hold) / 2);
  return { frames, D: frames / FPS, tIn: fin / FPS, tOut: (fin + hold) / FPS };
};
/** Local time window [t0, t1] during which scene_wipe covers every pixel: swap the scene anywhere inside it. */
export function wipeCovered(inputs = {}) { const w = wipeTiming(inputs); return { t0: w.tIn, t1: w.tOut }; }

export const EFFECTS = {
  focus_ring: {
    id: 'focus_ring', name: 'Attention highlight', mode: 'loop', source: 'src/kit/effects.js#focus_ring', space: 'world',
    inputs: [
      { key: 'target', type: 'point', label: 'target (scene px)', default: { x: 960, y: 520 } },
      { key: 'radius', type: 'number', label: 'radius (px)', min: 30, max: 320, step: 1, default: 96 },
      { key: 'color', type: 'color', label: 'color', default: '#FFD244' },
      { key: 'period', type: 'number', label: 'frames per pulse', min: 60, max: 90, step: 1, default: 72 },
      { key: 'opacity', type: 'number', label: 'opacity (fade the ring in / out)', min: 0, max: 1, step: 0.01, default: 1 },
    ],
    frames: (inp = {}) => Math.round(num(inp.period, 72)),
    events(inp = {}) { const T = this.frames(inp) / FPS; return [{ t: 0, name: 'pulse_start' }, { t: T / 4, name: 'pulse_peak' }, { t: T, name: 'loop' }]; },
    /** clear centre: nothing is drawn inside 0.66 × radius */
    build(p, t, inp = {}) {
      if (t < 0) return;
      const T = this.frames(inp) / FPS, ph = (((t / T) % 1) + 1) % 1, c = pt(inp.target, { x: 960, y: 520 }), R = num(inp.radius, 96), col = inp.color || '#FFD244';
      const w = Math.max(5, R * 0.085), r = R * (1 + 0.05 * Math.sin(TAU * ph)), op = clamp(num(inp.opacity, 1)), a = (0.84 + 0.14 * Math.cos(TAU * ph)) * op, ro = r + 4 * w, ri = r - 3 * w;
      p.ring('ring.glow', c.x, c.y, ro, ri, { g: 'rad', cx: c.x, cy: c.y, r: ro, stops: [[ri / ro, col, 0], [r / ro, col, 0.5], [1, col, 0]] }, a);
      p.ring('ring', c.x, c.y, r + w / 2, r - w / 2, col, a);
      p.ring('ring.core', c.x, c.y, r + w * 0.16, r - w * 0.16, mixColor(col, '#FFFFFF', 0.6), a * 0.9);
      const e = easeOut(ph), er = R * (1.02 + 0.5 * e), ea = 0.6 * op * Math.pow(Math.sin(Math.PI * ph), 1.3) * (1 - 0.5 * ph), ew = w * 0.34 * (1 - 0.5 * e);
      p.ring('ring.echo', c.x, c.y, er + ew, er - ew, col, ea);
      for (let k = 0; k < 4; k++) { // four ticks, 90° per pulse → seamless with 4-fold symmetry
        const an = TAU * (k / 4 + ph / 4) + 45 * DEG, r0 = r + 2.1 * w, r1 = r + 3.5 * w;
        p.capsule('ring.tick', c.x + Math.cos(an) * r0, c.y + Math.sin(an) * r0, c.x + Math.cos(an) * r1, c.y + Math.sin(an) * r1, w * 0.3, col, a * 0.9);
      }
    },
  },

  motion_trail: {
    id: 'motion_trail', name: 'Directional trail', mode: 'one-shot', source: 'src/kit/effects.js#motion_trail', space: 'world',
    inputs: [
      { key: 'path', type: 'path', label: 'path (scene px points)', default: DEF_PATH },
      { key: 'color', type: 'color', label: 'color', default: '#22D7DA' },
      { key: 'width', type: 'number', label: 'head width (px)', min: 6, max: 60, step: 1, default: 22 },
      { key: 'length', type: 'number', label: 'trail length (share of path)', min: 0.1, max: 0.9, step: 0.01, default: 0.42 },
      { key: 'frames', type: 'number', label: 'frames', min: 24, max: 40, step: 1, default: 32 },
    ],
    frames: (inp = {}) => trailTiming(inp).frames,
    events(inp = {}) { const tt = trailTiming(inp); return [{ t: 0, name: 'depart' }, { t: tt.arrive, name: 'arrive' }, { t: tt.D, name: 'clear' }]; },
    build(p, t, inp = {}) {
      const { D, arrive } = trailTiming(inp);
      if (t <= 0 || t >= D) return;
      const P = inp.path && inp.path.length > 1 ? inp.path : DEF_PATH, col = inp.color || '#22D7DA', W = num(inp.width, 22) / 2;
      const uh = easeInOut(seg(t, 0, arrive));
      const len = num(inp.length, 0.42) * smooth(seg(t, 0, 0.18 * D)) * (1 - smoother(seg(t, arrive * 0.8, D)));
      const ut = Math.max(0, uh - len), A = 1 - easeIn(seg(t, arrive, D));
      if (uh - ut > 1e-4 && A > 0.003) {
        const N = 16, pts = [], ws = [];
        for (let i = 0; i <= N; i++) { const f = i / N; pts.push(pathPoint(P, lerp(ut, uh, f))); ws.push(Math.max(0.2, W * Math.pow(f, 1.25))); }
        p.ribbon('trail.tail', pts, ws, col, 0.3 * A);                                                        // long faint tail
        const k1 = Math.floor(N * 0.42); p.ribbon('trail.mid', pts.slice(k1), ws.slice(k1).map((v) => v * 0.8), col, 0.45 * A);
        const k2 = Math.floor(N * 0.72); p.ribbon('trail.head', pts.slice(k2), ws.slice(k2).map((v) => v * 0.55), mixColor(col, '#FFFFFF', 0.55), 0.85 * A);
        const h = pts[N]; p.circle('trail.glow', h[0], h[1], W * 2.4, { g: 'rad', cx: h[0], cy: h[1], r: W * 2.4, stops: [[0, col, 0.55], [1, col, 0]] }, A);
      }
      for (let k = 0; k < 6; k++) { // sparks shed where the point passed
        const uk = (k + 0.6) / 6.6, tk = arrive * (uk < 0.5 ? Math.cbrt(uk / 4) : 1 - Math.cbrt(2 * (1 - uk)) / 2); // time the head reaches uk (inverse of easeInOut)
        const age = (t - tk) * FPS; if (age < 0 || age > 12) continue;
        const q = pathPoint(P, uk), s = hash01(k * 5.3) - 0.5, f = age / 12;
        p.circle('trail.spark', q[0] + s * 44 * f, q[1] + (hash01(k * 9.1) - 0.5) * 40 * f - 10 * f, W * 0.38 * (1 - f), k % 2 ? '#FFFFFF' : col, 0.9 * (1 - f));
      }
    },
  },

  impact_puff: {
    id: 'impact_puff', name: 'Contact puff', mode: 'one-shot', source: 'src/kit/effects.js#impact_puff', space: 'world',
    inputs: [
      { key: 'point', type: 'point', label: 'contact point (scene px)', default: { x: 960, y: 880 } },
      { key: 'intensity', type: 'number', label: 'intensity (0 light tap … 1 heavy landing)', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'color', type: 'color', label: 'dust color', default: '#DCE6FF' },
      { key: 'seed', type: 'number', label: 'seed', min: 0, max: 20, step: 1, default: 1 },
    ],
    frames: (inp = {}) => Math.round(18 + 12 * clamp(num(inp.intensity, 0.5))),
    events(inp = {}) { const D = this.frames(inp) / FPS; return [{ t: 0, name: 'contact' }, { t: 0.3 * D, name: 'peak' }, { t: D, name: 'clear' }]; },
    build(p, t, inp = {}) {
      const I = clamp(num(inp.intensity, 0.5)), D = this.frames(inp) / FPS;
      if (t < 0 || t >= D) return;
      const c = pt(inp.point, { x: 960, y: 880 }), col = inp.color || '#DCE6FF', seed = num(inp.seed, 1), n = 5 + Math.round(6 * I), ph = t / D;
      const sa = 0.55 * (1 - smooth(seg(ph, 0.1, 0.7)));
      if (sa > 0.004) p.ellipse('puff.streak', c.x, c.y, (26 + 86 * I) * easeOut(seg(ph, 0, 0.45)) + 4, 2.5 + 4 * I, col, sa);
      for (let i = 0; i < n; i++) {
        const h1 = hash01(seed * 17.3 + i * 3.1), h2 = hash01(seed * 5.9 + i * 7.7), h3 = hash01(seed * 2.1 + i * 11.3);
        const q = seg(t, (i % 3) / FPS, D), side = i % 2 ? 1 : -1, ang = (side > 0 ? -(6 + 46 * h1) : -(174 - 46 * h1)) * DEG;
        const dist = (34 + 96 * I) * (0.4 + 0.8 * h2) * easeOut(q), rise = (8 + 30 * I) * h3 * q * q;
        const r = (8 + 17 * I) * (0.55 + 0.6 * h3) * easeOut(seg(q, 0, 0.3)) * (1 - 0.5 * easeIn(seg(q, 0.45, 1))), a = 0.9 * (1 - smooth(seg(q, 0.3, 1)));
        if (a <= 0.004 || r < 0.3) continue;
        const x = c.x + Math.cos(ang) * dist, y = c.y + Math.sin(ang) * dist - rise - r * 0.6;
        p.circle('puff.blob', x, y, r, col, a).circle('puff.blob', x + side * r * 0.7, y + r * 0.25, r * 0.66, col, a).circle('puff.light', x - r * 0.25, y - r * 0.3, r * 0.5, '#FFFFFF', a * 0.55);
      }
    },
  },

  scene_wipe: {
    id: 'scene_wipe', name: 'Geometric scene transition', mode: 'one-shot', source: 'src/kit/effects.js#scene_wipe', space: 'screen',
    inputs: [
      { key: 'direction', type: 'select', label: 'travel direction', options: ['ltr', 'rtl'], default: 'ltr' },
      { key: 'shape', type: 'select', label: 'edge shape', options: ['chevron', 'slant', 'round', 'flat'], default: 'chevron' },
      { key: 'depth', type: 'number', label: 'edge depth (px)', min: 0, max: 480, step: 1, default: 260 },
      { key: 'color', type: 'color', label: 'color', default: '#243CDB' },
      { key: 'frames', type: 'number', label: 'frames', min: 36, max: 48, step: 1, default: 42 },
    ],
    frames: (inp = {}) => wipeTiming(inp).frames,
    events(inp = {}) { const w = wipeTiming(inp); return [{ t: 0, name: 'start' }, { t: w.tIn, name: 'covered' }, { t: w.tOut, name: 'uncover' }, { t: w.D, name: 'end' }]; },
    /** edge profile −1..0 for y 0..1 — edit or extend to change the travelling shape */
    edge(shape, v) { return shape === 'slant' ? -v : shape === 'round' ? -(1 - Math.sin(Math.PI * v)) : shape === 'flat' ? 0 : -Math.abs(2 * v - 1); },
    build(p, t, inp = {}) {
      const w = wipeTiming(inp);
      if (t <= 0 || t >= w.D) return;
      const W = 1920, H = 1080, depth = num(inp.depth, 260), shape = inp.shape || 'chevron', rtl = inp.direction === 'rtl' || inp.direction === -1;
      const col = inp.color || '#243CDB', acc = inp.accent || ['#22D7DA', '#ED4BA4'], AW = 150, x0 = -AW - 20, x1 = W + depth + AW + 20, ys = 12;
      const fx = (x) => (rtl ? W - x : x);
      const band = (part, XL, XR, fill) => { // region between a left edge at XL and a right edge at XR, both shaped
        const pts = [];
        for (let i = 0; i <= ys; i++) { const v = i / ys; pts.push([fx(XR == null ? W + 60 : XR + depth * this.edge(shape, v)), -30 + v * (H + 60)]); }
        for (let i = ys; i >= 0; i--) { const v = i / ys; pts.push([fx(XL == null ? -60 : XL + depth * this.edge(shape, v)), -30 + v * (H + 60)]); }
        p.poly(part, pts, fill);
      };
      if (t <= w.tOut) { // cover: the leading edge travels across; accents lead the main shape
        const X = t >= w.tIn ? x1 : lerp(x0, x1, easeInOut(t / w.tIn));
        band('wipe.accent', null, X + AW, acc[1]); band('wipe.accent', null, X + AW * 0.55, acc[0]); band('wipe.main', null, X, col);
      } else { // uncover: the trailing edge travels the same way; accents trail behind it
        const X = lerp(x0, x1, easeInOut((t - w.tOut) / (w.D - w.tOut)));
        band('wipe.accent', X - AW, null, acc[1]); band('wipe.accent', X - AW * 0.45, null, acc[0]); band('wipe.main', X, null, col);
      }
    },
  },
};
export const EFFECT_IDS = Object.keys(EFFECTS);

export function effectDefaults(id) { return Object.fromEntries(EFFECTS[id].inputs.map((d) => [d.key, d.default])); }
export function effectInfo(id, inputs = {}) {
  const e = EFFECTS[id], frames = e.frames(inputs);
  return { id, name: e.name, mode: e.mode, frames, duration: frames / FPS, inputs: e.inputs, events: e.events(inputs), space: e.space, source: e.source };
}
