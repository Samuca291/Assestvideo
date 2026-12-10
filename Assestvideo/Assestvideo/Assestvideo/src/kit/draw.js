// AnimationKit scene-kit drawing helpers: a small "pen" that records flat vector shapes into the SAME draw-list
// format the rigs use ({ op:'fill', d, fill, alpha, rule, part, layer } …), so environments, props and effects
// render through the existing Canvas / SVG renderers. Everything is pure (no clocks, no state).
import { M, Path } from './core.js';

/** rounded rectangle path */
export function rr(p, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const k = r * 0.5523;
  return p.M(x + r, y).L(x + w - r, y).C(x + w - r + k, y, x + w, y + r - k, x + w, y + r)
    .L(x + w, y + h - r).C(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h)
    .L(x + r, y + h).C(x + r - k, y + h, x, y + h - r + k, x, y + h - r)
    .L(x, y + r).C(x, y + r - k, x + r - k, y, x + r, y).Z();
}
/** points along a circular arc (degrees, y down) */
export function arcPts(cx, cy, r, a0, a1, n = 14) {
  const o = [];
  for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return o;
}

export class Pen {
  /** m: local → output matrix, layer: named layer for layered SVG export, list: shared draw list */
  constructor(m = M.id(), layer = 'art', list = []) {
    this.m = m; this.layer = layer; this.list = list;
    this.k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); // uniform scale of m
  }
  /** child pen (same list) with an extra local transform and/or another layer name */
  sub(m2, layer) { return new Pen(m2 ? M.mul(this.m, m2) : this.m, layer || this.layer, this.list); }
  at(layer) { this.layer = layer; return this; }
  P() { return new Path(this.m); }
  /** bake a paint: '#hex' or gradient { g:'lin', x1,y1,x2,y2, stops:[[offset,'#hex',alpha?]] } / { g:'rad', cx,cy,r, stops } in local units */
  paint(p) {
    if (typeof p === 'string') return p;
    const m = this.m;
    if (p.g === 'rad') { const c = M.ap(m, p.cx, p.cy); return { g: 'rad', cx: c[0], cy: c[1], r: p.r * this.k, stops: p.stops }; }
    const a = M.ap(m, p.x1, p.y1), b = M.ap(m, p.x2, p.y2);
    return { g: 'lin', x1: a[0], y1: a[1], x2: b[0], y2: b[1], stops: p.stops };
  }
  fill(part, path, fill, alpha, rule) {
    const it = { op: 'fill', layer: this.layer, part, d: path.c, fill: this.paint(fill) };
    if (alpha != null && alpha < 1) it.alpha = Math.max(0, alpha);
    if (rule) it.rule = rule;
    this.list.push(it);
    return this;
  }
  rect(part, x, y, w, h, fill, alpha) { return this.fill(part, this.P().M(x, y).L(x + w, y).L(x + w, y + h).L(x, y + h).Z(), fill, alpha); }
  rrect(part, x, y, w, h, r, fill, alpha) { return this.fill(part, rr(this.P(), x, y, w, h, r), fill, alpha); }
  poly(part, pts, fill, alpha) { const p = this.P(); pts.forEach((q, i) => (i ? p.L(q[0], q[1]) : p.M(q[0], q[1]))); return this.fill(part, p.Z(), fill, alpha); }
  round(part, pts, r, fill, alpha) { return this.fill(part, this.P().roundPoly(pts, r), fill, alpha); }
  blob(part, pts, fill, alpha) { return this.fill(part, this.P().smoothClosed(pts), fill, alpha); }
  circle(part, cx, cy, r, fill, alpha) { return this.fill(part, this.P().ellipse(cx, cy, r, r), fill, alpha); }
  ellipse(part, cx, cy, rx, ry, fill, alpha, rot = 0) { return this.fill(part, this.P().ellipse(cx, cy, rx, ry, rot), fill, alpha); }
  /** annulus (even-odd): the centre stays truly transparent */
  ring(part, cx, cy, r1, r0, fill, alpha) { const p = this.P().ellipse(cx, cy, r1, r1); if (r0 > 0) p.ellipse(cx, cy, r0, r0); return this.fill(part, p, fill, alpha, 'evenodd'); }
  capsule(part, x1, y1, x2, y2, r, fill, alpha) { return this.fill(part, this.P().capsule(x1, y1, x2, y2, r), fill, alpha); }
  ribbon(part, pts, ws, fill, alpha) { return this.fill(part, this.P().ribbon(pts, ws), fill, alpha); }
  clip(part, path) { this.list.push({ op: 'clip', layer: this.layer, part, d: path.c }); return this; }
  end() { this.list.push({ op: 'end', layer: this.layer }); return this; }
  /** live text (typography stays in code, never baked into artwork) */
  text(part, text, x, y, o = {}) {
    this.list.push({ op: 'text', layer: this.layer, part, text: String(text), m: M.t(this.m, x, y), size: o.size || 20, weight: o.weight || 700, fill: o.fill || '#FFFFFF', align: o.align || 'left', alpha: o.alpha });
    return this;
  }
}

const isId = (m) => m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && m[4] === 0 && m[5] === 0;
/** Apply an affine matrix to an already-built draw list (used to put rig output through the scene camera). */
export function transformList(list, m) {
  if (isId(m)) return list;
  const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const tp = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  return list.map((it) => {
    const o = { ...it };
    if (it.d) o.d = it.d.map((c) => { if (c.length === 1) return c; const q = [c[0]]; for (let i = 1; i < c.length; i += 2) { const p = tp(c[i], c[i + 1]); q.push(p[0], p[1]); } return q; });
    if (it.fill && typeof it.fill === 'object') {
      const p = it.fill;
      if (p.g === 'rad') { const c = tp(p.cx, p.cy); o.fill = { ...p, cx: c[0], cy: c[1], r: p.r * k }; }
      else { const a = tp(p.x1, p.y1), b = tp(p.x2, p.y2); o.fill = { ...p, x1: a[0], y1: a[1], x2: b[0], y2: b[1] }; }
    }
    if (it.m) o.m = M.mul(m, it.m);
    return o;
  });
}
/** rename the layers of a list (keeps rig layer names unique inside a scene) */
export const prefixLayers = (list, pre) => list.map((it) => ({ ...it, layer: `${pre}.${it.layer}` }));

/** axis-aligned bounds of every fill in a list (optionally filtered by part / layer prefix) */
export function listBounds(list, test) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of list) {
    if (it.op !== 'fill' || (test && !test(it))) continue;
    for (const c of it.d) for (let i = 1; i < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
