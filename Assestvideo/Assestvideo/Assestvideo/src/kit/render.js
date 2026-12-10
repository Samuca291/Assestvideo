// Renderers for rig draw lists and simple review "scenes".
// The same draw list feeds Canvas 2D (player) and SVG (layered exports, sheets, review frames).

const f2 = (v) => String(Math.round(v * 100) / 100);
export function cmdsToD(c) {
  let s = '';
  for (const k of c) s += k[0] + (k.length > 1 ? k.slice(1).map(f2).join(' ') : '');
  return s;
}
export function toPath2D(cmds) {
  const p = new Path2D();
  for (const c of cmds) {
    switch (c[0]) {
      case 'M': p.moveTo(c[1], c[2]); break;
      case 'L': p.lineTo(c[1], c[2]); break;
      case 'Q': p.quadraticCurveTo(c[1], c[2], c[3], c[4]); break;
      case 'C': p.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]); break;
      case 'Z': p.closePath(); break;
    }
  }
  return p;
}

// ---- gradient paints (scene kit): { g:'lin', x1,y1,x2,y2, stops:[[offset,'#hex',alpha?]] } | { g:'rad', cx,cy,r, stops } ----
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
function canvasPaint(ctx, p) {
  const g = p.g === 'rad' ? ctx.createRadialGradient(p.cx, p.cy, 0, p.cx, p.cy, p.r) : ctx.createLinearGradient(p.x1, p.y1, p.x2, p.y2);
  if (!g || !g.addColorStop) return p.stops[0][1];
  for (const s of p.stops) g.addColorStop(s[0], s[2] == null || s[2] >= 1 ? s[1] : rgba(s[1], s[2]));
  return g;
}
function svgPaint(p, id) {
  const stops = p.stops.map((s) => `<stop offset="${f2(s[0])}" stop-color="${s[1]}"${s[2] != null && s[2] < 1 ? ` stop-opacity="${f2(s[2])}"` : ''}/>`).join('');
  return p.g === 'rad'
    ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f2(p.cx)}" cy="${f2(p.cy)}" r="${f2(p.r)}">${stops}</radialGradient>`
    : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f2(p.x1)}" y1="${f2(p.y1)}" x2="${f2(p.x2)}" y2="${f2(p.y2)}">${stops}</linearGradient>`;
}
const escT = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Draw a rig draw list on a Canvas 2D context (transparent where nothing is drawn). */
const POOL = [];
function offscreen(w, h, depth) {
  if (typeof document === 'undefined') return null;
  let c = POOL[depth];
  if (!c) { c = document.createElement('canvas'); POOL[depth] = c; }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
}
export function drawList(ctx, list) {
  const stack = [];
  let alphaMul = 1; // fallback when no offscreen canvas exists (e.g. node-canvas): fade fills individually
  for (const it of list) {
    if (it.op === 'group') {
      const off = ctx.canvas ? offscreen(ctx.canvas.width, ctx.canvas.height, stack.length) : null;
      const octx = off && off.getContext('2d');
      if (!octx) { stack.push({ ctx, alpha: alphaMul, off: null }); alphaMul *= it.alpha; continue; }
      octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, off.width, off.height);
      octx.setTransform(ctx.getTransform ? ctx.getTransform() : new DOMMatrix());
      stack.push({ ctx, alpha: it.alpha, off });
      ctx = octx;
      continue;
    }
    if (it.op === 'endgroup') {
      const g = stack.pop();
      if (!g) continue;
      if (g.off) { const parent = g.ctx; parent.save(); parent.setTransform(1, 0, 0, 1, 0, 0); parent.globalAlpha = g.alpha; parent.drawImage(g.off, 0, 0); parent.restore(); }
      else alphaMul = g.alpha;
      ctx = g.ctx;
      continue;
    }
    if (it.op === 'fill') {
      ctx.globalAlpha = (it.alpha ?? 1) * alphaMul;
      ctx.fillStyle = typeof it.fill === 'string' ? it.fill : canvasPaint(ctx, it.fill);
      ctx.fill(toPath2D(it.d), it.rule || 'nonzero');
    } else if (it.op === 'text') {
      // scene-kit live text: local origin = it.m (board content, labels); never part of rig lists
      ctx.save();
      ctx.transform(it.m[0], it.m[1], it.m[2], it.m[3], it.m[4], it.m[5]);
      ctx.globalAlpha = (it.alpha ?? 1) * alphaMul;
      ctx.fillStyle = it.fill; ctx.font = `${it.weight || 700} ${it.size || 20}px ${FONT}`;
      ctx.textAlign = it.align === 'center' ? 'center' : it.align === 'right' ? 'right' : 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(it.text, 0, 0);
      ctx.restore();
    } else if (it.op === 'clip') { ctx.save(); ctx.clip(toPath2D(it.d)); }
    else if (it.op === 'end') ctx.restore();
  }
  ctx.globalAlpha = 1;
}

let SEQ = 0;
/** Convert a draw list into SVG markup. layered=true wraps top-level layers in named groups (Inkscape layers). */
export function listToSVG(list, { prefix = 'k', layered = false } = {}) {
  const pre = prefix + (SEQ++).toString(36) + '_';
  let defs = '', body = '', n = 0, depth = 0, curLayer = null;
  for (const it of list) {
    if (layered && depth === 0 && it.op !== 'end' && it.layer !== curLayer) {
      if (curLayer !== null) body += '</g>';
      curLayer = it.layer;
      body += `<g id="${pre}${it.layer}" inkscape:groupmode="layer" inkscape:label="${it.layer}">`;
    }
    if (it.op === 'fill') {
      const a = it.alpha != null && it.alpha < 0.999 ? ` fill-opacity="${it.alpha.toFixed(3)}"` : '';
      const r = it.rule ? ` fill-rule="${it.rule}"` : '';
      let paint = it.fill;
      if (typeof paint !== 'string') { const id = `${pre}g${n++}`; defs += svgPaint(paint, id); paint = `url(#${id})`; }
      body += `<path data-part="${it.part}" d="${cmdsToD(it.d)}" fill="${paint}"${a}${r}/>`;
    } else if (it.op === 'text') {
      const a = it.alpha != null && it.alpha < 0.999 ? ` fill-opacity="${it.alpha.toFixed(3)}"` : '';
      body += `<text data-part="${it.part}" transform="matrix(${it.m.map((v) => +v.toFixed(4)).join(' ')})" font-family="${FONT.replace(/"/g, "'")}" font-size="${it.size || 20}" font-weight="${it.weight || 700}" fill="${it.fill}" text-anchor="${it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start'}"${a}>${escT(it.text)}</text>`;
    } else if (it.op === 'clip') {
      const id = `${pre}c${n++}`;
      defs += `<clipPath id="${id}"><path d="${cmdsToD(it.d)}"/></clipPath>`;
      body += `<g data-part="${it.part}" clip-path="url(#${id})">`;
      depth++;
    } else if (it.op === 'end') { body += '</g>'; depth--; }
    else if (it.op === 'group') { body += `<g data-part="${it.part}" opacity="${it.alpha.toFixed(3)}">`; depth++; }
    else if (it.op === 'endgroup') { body += '</g>'; depth--; }
  }
  if (layered && curLayer !== null) body += '</g>';
  return { defs, body };
}

export const FONT = "Montserrat, Poppins, 'DejaVu Sans', Arial, sans-serif";

// ---- scenes: { w, h, bg, items: [rect|text|line|circle|list] } ----
export function renderSceneCanvas(ctx, scene) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, scene.w, scene.h);
  if (scene.bg) { ctx.fillStyle = scene.bg; ctx.fillRect(0, 0, scene.w, scene.h); }
  for (const it of scene.items) {
    ctx.globalAlpha = it.alpha ?? 1;
    if (it.k === 'rect') {
      ctx.fillStyle = it.fill;
      if (it.r) { ctx.beginPath(); ctx.roundRect(it.x, it.y, it.w, it.h, it.r); ctx.fill(); } else ctx.fillRect(it.x, it.y, it.w, it.h);
      if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width || 1; ctx.strokeRect(it.x, it.y, it.w, it.h); }
    } else if (it.k === 'text') {
      ctx.fillStyle = it.fill || '#fff';
      ctx.font = `${it.weight || 600} ${it.size || 20}px ${FONT}`;
      ctx.textAlign = it.align || 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(it.text, it.x, it.y);
    } else if (it.k === 'line') {
      ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width || 1;
      ctx.setLineDash(it.dash || []);
      ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke();
      ctx.setLineDash([]);
    } else if (it.k === 'circle') {
      ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
      if (it.fill) { ctx.fillStyle = it.fill; ctx.fill(); }
      if (it.stroke) { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width || 1; ctx.stroke(); }
    } else if (it.k === 'list') {
      ctx.globalAlpha = 1;
      drawList(ctx, it.list);
    }
  }
  ctx.restore();
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function sceneToSVG(scene) {
  let defs = '', body = '';
  if (scene.bg) body += `<rect width="${scene.w}" height="${scene.h}" fill="${scene.bg}"/>`;
  for (const it of scene.items) {
    const a = it.alpha != null && it.alpha < 1 ? ` opacity="${it.alpha}"` : '';
    if (it.k === 'rect') body += `<rect x="${f2(it.x)}" y="${f2(it.y)}" width="${f2(it.w)}" height="${f2(it.h)}"${it.r ? ` rx="${it.r}"` : ''} fill="${it.fill}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.width || 1}"` : ''}${a}/>`;
    else if (it.k === 'text') body += `<text x="${f2(it.x)}" y="${f2(it.y)}" font-family="${FONT.replace(/"/g, "'")}" font-size="${it.size || 20}" font-weight="${it.weight || 600}" fill="${it.fill || '#fff'}" text-anchor="${it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start'}"${a}>${esc(it.text)}</text>`;
    else if (it.k === 'line') body += `<line x1="${f2(it.x1)}" y1="${f2(it.y1)}" x2="${f2(it.x2)}" y2="${f2(it.y2)}" stroke="${it.stroke}" stroke-width="${it.width || 1}"${it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : ''}${a}/>`;
    else if (it.k === 'circle') body += `<circle cx="${f2(it.x)}" cy="${f2(it.y)}" r="${f2(it.r)}" fill="${it.fill || 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.width || 1}"` : ''}${a}/>`;
    else if (it.k === 'list') { const s = listToSVG(it.list, { layered: !!it.layered }); defs += s.defs; body += s.body; }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${scene.w}" height="${scene.h}" viewBox="0 0 ${scene.w} ${scene.h}"><defs>${defs}</defs>${body}</svg>`;
}
