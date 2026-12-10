// AnimationKit core: deterministic math, easing, springs, 2D affine matrices and a
// vector path builder shared by the Canvas renderer, the SVG exporter and the review tools.
// Every function here is pure: output depends only on its arguments (no clocks, no state).

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const FPS = 60;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** progress of t inside [a, b] -> 0..1 */
export const seg = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a)));
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t) => Math.pow(clamp(t), 3);
export const easeOutBack = (t, s = 1.4) => { t = clamp(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
/** 0 -> 1 -> 0 sine bump across [a, b] */
export const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(Math.PI * seg(t, a, b)));

/** Damped spring step response (0 -> 1 with overshoot), t in seconds. */
export function spring(t, freq = 2.5, damp = 0.5) {
  if (t <= 0) return 0;
  const w = TAU * freq;
  if (damp >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * t) * (Math.cos(wd * t) + ((damp * w) / wd) * Math.sin(wd * t));
}
/** Decaying oscillation that starts at 0 (follow-through wobble), t in seconds. */
export function wobble(t, freq = 3, damp = 0.35) {
  if (t <= 0) return 0;
  const w = TAU * freq;
  return Math.exp(-damp * w * t) * Math.sin(w * Math.sqrt(1 - damp * damp) * t);
}
export function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ---------- colour ----------
const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export function mixColor(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}

// ---------- 2D affine matrices [a b c d e f] (canvas convention, y down) ----------
export const M = {
  id: () => [1, 0, 0, 1, 0, 0],
  mul: (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ],
  t: (m, x, y) => M.mul(m, [1, 0, 0, 1, x, y]),
  r: (m, a) => { const c = Math.cos(a), s = Math.sin(a); return M.mul(m, [c, s, -s, c, 0, 0]); },
  s: (m, sx, sy = sx) => M.mul(m, [sx, 0, 0, sy, 0, 0]),
  ap: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
};

// ---------- vector path builder ----------
const K = 0.5522847498;
/** Records path commands with points already transformed by the matrix `m`. */
export class Path {
  constructor(m) { this.m = m || M.id(); this.c = []; }
  p(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  M(x, y) { this.c.push(['M', ...this.p(x, y)]); return this; }
  L(x, y) { this.c.push(['L', ...this.p(x, y)]); return this; }
  Q(cx, cy, x, y) { this.c.push(['Q', ...this.p(cx, cy), ...this.p(x, y)]); return this; }
  C(ax, ay, bx, by, x, y) { this.c.push(['C', ...this.p(ax, ay), ...this.p(bx, by), ...this.p(x, y)]); return this; }
  Z() { this.c.push(['Z']); return this; }
  /** ellipse, optional rotation (radians) around its centre */
  ellipse(cx, cy, rx, ry, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
    const pts = [
      [rx, 0], [rx, K * ry], [K * rx, ry], [0, ry], [-K * rx, ry], [-rx, K * ry], [-rx, 0],
      [-rx, -K * ry], [-K * rx, -ry], [0, -ry], [K * rx, -ry], [rx, -K * ry], [rx, 0],
    ].map(([x, y]) => P(x, y));
    this.M(...pts[0]);
    for (let i = 1; i < 13; i += 3) this.C(...pts[i], ...pts[i + 1], ...pts[i + 2]);
    return this.Z();
  }
  /** closed Catmull-Rom spline through points */
  smoothClosed(pts) {
    const n = pts.length;
    this.M(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      this.C(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    return this.Z();
  }
  /** polygon with rounded corners; r = share of each edge used by the rounding (0..1) */
  roundPoly(pts, r = 0.6) {
    const n = pts.length;
    if (n < 3) return this;
    const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const f = mid(pts[0], pts[1], 0.5);
    this.M(f[0], f[1]);
    for (let i = 1; i <= n; i++) {
      const p = pts[i % n], prev = pts[i - 1], next = pts[(i + 1) % n];
      const a = mid(p, prev, r * 0.5), b = mid(p, next, r * 0.5);
      this.L(a[0], a[1]);
      this.Q(p[0], p[1], b[0], b[1]);
    }
    return this.Z();
  }
  _cap(p, t, n, w) {
    // semicircle from p + n*w, bulging along t, ending at p - n*w
    const a = [p[0] + n[0] * w, p[1] + n[1] * w], tip = [p[0] + t[0] * w, p[1] + t[1] * w], b = [p[0] - n[0] * w, p[1] - n[1] * w];
    this.C(a[0] + t[0] * w * K, a[1] + t[1] * w * K, tip[0] + n[0] * w * K, tip[1] + n[1] * w * K, tip[0], tip[1]);
    this.C(tip[0] - n[0] * w * K, tip[1] - n[1] * w * K, b[0] + t[0] * w * K, b[1] + t[1] * w * K, b[0], b[1]);
  }
  /** variable-width stroke outline with round caps along a polyline */
  ribbon(pts, ws) {
    const n = pts.length;
    if (n < 2) return this;
    const Ls = [], Rs = [], Ts = [], Ns = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx, w = ws[i];
      Ts.push([tx, ty]); Ns.push([nx, ny]);
      Ls.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
      Rs.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    }
    this.M(Ls[0][0], Ls[0][1]);
    for (let i = 1; i < n; i++) this.L(Ls[i][0], Ls[i][1]);
    this._cap(pts[n - 1], Ts[n - 1], Ns[n - 1], ws[n - 1]);
    for (let i = n - 2; i >= 0; i--) this.L(Rs[i][0], Rs[i][1]);
    this._cap(pts[0], [-Ts[0][0], -Ts[0][1]], [-Ns[0][0], -Ns[0][1]], ws[0]);
    return this.Z();
  }
  capsule(x1, y1, x2, y2, r) { return this.ribbon([[x1, y1], [x2, y2]], [r, r]); }
}

/** convex hull (Andrew monotone chain) of 2D points, counter-clockwise */
export function hull(points) {
  const p = points.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-9) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 1e-9) up.pop(); up.push(q); }
  up.pop(); lo.pop();
  return lo.concat(up);
}
