// AnimationKit rig: turns a pose (shared control names) into an ordered, layered draw list.
// Pseudo-3D cut-out rig: every part has an anatomical azimuth/height, so yaw changes slide,
// foreshorten and re-order parts continuously. No drawing is ever mirrored, so asymmetric
// markings stay on their anatomical side. Draw list items:
//   { op:'fill', layer, part, d, fill, alpha, rule } | { op:'clip', layer, part, d } | { op:'end', layer }
import { DEG, TAU, M, Path, clamp, lerp, smooth, mixColor, hull, hash01 } from './core.js';

// ---------- blink clock (independent of any action; repeatable per rig) ----------
const BLINK_CACHE = {};
function blinkTimes(seed) {
  if (BLINK_CACHE[seed]) return BLINK_CACHE[seed];
  const arr = [];
  let t = 0.8 + hash01(seed) * 1.0, k = 0;
  while (t < 1200) {
    arr.push(t);
    if (hash01(seed * 3.1 + k * 1.7) < 0.14) { t += 0.32; arr.push(t); } // occasional double blink
    t += 2.5 + 1.5 * hash01(seed * 7.7 + k * 13.37); // 2.5–4.0 s
    k++;
  }
  return (BLINK_CACHE[seed] = arr);
}
const BLINK_SEED = { pico: 11, plum: 23 };
export const BLINK_SHAPE = { close: 0.05, shut: 0.035, open: 0.1 };
/** eyelid closure contributed by the rig blink clock at absolute time t (0..1) */
export function blinkAt(rigId, t) {
  const arr = blinkTimes(BLINK_SEED[rigId] || 5);
  let lo = 0, hi = arr.length - 1, idx = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) { idx = m; lo = m + 1; } else hi = m - 1; }
  if (idx < 0) return 0;
  const u = t - arr[idx], S = BLINK_SHAPE;
  if (u < S.close) return smooth(u / S.close);
  if (u < S.close + S.shut) return 1;
  if (u < S.close + S.shut + S.open) return 1 - smooth((u - S.close - S.shut) / S.open);
  return 0;
}
export function blinkEvents(rigId, t0, t1) {
  return blinkTimes(BLINK_SEED[rigId] || 5).filter((b) => b >= t0 && b <= t1);
}

/**
 * Build the layered draw list for a character.
 * @param ch   character definition (characters.js)
 * @param pose pose object (restPose keys)
 * @param place {x, y, s} root placement in scene px
 * @param opts {time: absolute seconds for the blink clock, shadow: bool}
 */
export function buildCharacter(ch, pose, place = { x: 0, y: 0, s: 1 }, opts = {}) {
  const C = ch.colors, B = ch.body, list = [];
  const fill = (layer, part, d, color, alpha = 1, rule) => list.push({ op: 'fill', layer, part, d, fill: color, alpha, rule });
  const clip = (layer, part, d) => list.push({ op: 'clip', layer, part, d });
  const end = (layer) => list.push({ op: 'end', layer });

  const R = M.s(M.t(M.id(), place.x, place.y), place.s);
  const yaw = pose.yaw * DEG, cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const rotY = (x, z) => [x * cyw + z * syw, -x * syw + z * cyw];
  const sq = pose.squash || 1;
  let TL = M.t(M.id(), pose.tx, pose.ty);
  TL = M.t(TL, 0, ch.hip.y); TL = M.r(TL, pose.lean * DEG); TL = M.s(TL, 1 / Math.sqrt(sq), sq); TL = M.t(TL, 0, -ch.hip.y);
  const T = M.mul(R, TL);

  // ---- body silhouette (elliptical cross-section → width changes with yaw) ----
  const bw = Math.hypot(B.w * cyw, B.d * syw);
  const chestX = B.chest * syw;
  const bodyPts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, s = Math.sin(a);
    bodyPts.push([chestX + bw * Math.cos(a) * (1 + B.egg * s), B.cy + B.h * s]);
  }
  const bodyCmds = (dx = 0, dy = 0) => new Path(T).smoothClosed(bodyPts.map(([x, y]) => [x + dx, y + dy])).c;
  const surf = (y) => { const s = clamp((y - B.cy) / B.h, -0.999, 0.999); return Math.sqrt(1 - s * s) * (1 + B.egg * s); };

  // ---- wings ----
  const wingData = ['L', 'R'].map((S) => {
    const side = S === 'L' ? 1 : -1, W = ch.wing;
    const e = pose['w' + S + 'e'] * DEG, a = pose['w' + S + 'a'] * DEG, bend = pose['w' + S + 'b'];
    const rf = surf(W.y) * 0.9, az = W.az * DEG;
    const [sx, sz] = rotY(side * Math.sin(az) * B.w * rf, Math.cos(az) * B.d * rf);
    const shoulder = [sx + chestX * 0.4, W.y];
    const dirOf = (ee, aa) => {
      const dx = side * Math.sin(ee) * Math.cos(aa), dy = Math.cos(ee), dz = Math.sin(ee) * Math.sin(aa);
      const [X, Z] = rotY(dx, dz);
      return [X, dy, Z];
    };
    const [DX, DY, DZ] = dirOf(e, a);
    const th = Math.atan2(DX, DY);
    const [DX2, DY2] = dirOf(e + 0.03, a);
    let dth = Math.atan2(DX2, DY2) - th;
    while (dth > Math.PI) dth -= TAU;
    while (dth < -Math.PI) dth += TAU;
    const bs = dth >= 0 ? 1 : -1; // + bend curls the tip toward higher elevation
    const pl = Math.max(0.5, Math.hypot(DX, DY));
    const N = 10, Lw = W.len * pl, [p0, p1, p2] = W.profile;
    const pts = [], ws = [];
    let px = shoulder[0], py = shoulder[1];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      pts.push([px, py]);
      ws.push(W.w * Math.max(0.22, p0 + p1 * s + p2 * s * s));
      const ang = th + bs * bend * DEG * Math.pow(s + 0.5 / N, 1.6);
      px += (Math.sin(ang) * Lw) / N;
      py += (Math.cos(ang) * Lw) / N;
    }
    const z = sz + 0.5 * W.len * DZ;
    const fw = smooth((z / B.w + 0.12) / 0.24);
    return { S, side, pts, ws, fw, z, shoulder };
  });
  const group = (layer, alpha, f) => { // crossfade a whole part as ONE layer (no internal see-through)
    if (alpha >= 0.999) return f(1);
    list.push({ op: 'group', layer, part: layer + '.fade', alpha });
    f(1);
    list.push({ op: 'endgroup', layer });
  };
  const drawWingRaw = (wd, alpha) => {
    const layer = 'wing.' + wd.S;
    const far = (1 - wd.fw);
    const cmds = new Path(T).ribbon(wd.pts, wd.ws).c;
    fill(layer, layer, cmds, mixColor(C.wing, C.wingShade, far * 0.5), alpha);
    clip(layer, layer + '.clip', cmds);
    fill(layer, layer + '.tip', new Path(T).ribbon(wd.pts.slice(7), wd.ws.slice(7).map((w) => w * 1.45)).c, mixColor(C.wingTip, C.wingShade, far * 0.3), alpha);
    for (const mk of ch.marks) {
      if (mk.kind !== 'wingBand' || mk.side !== wd.S) continue;
      const i0 = Math.round(mk.from * 10), i1 = Math.round(mk.to * 10);
      fill(layer, layer + '.mark', new Path(T).ribbon(wd.pts.slice(i0, i1 + 1), wd.ws.slice(i0, i1 + 1).map((w) => w * 1.45)).c, mixColor(C.mark, C.wingShade, far * 0.3), alpha);
    }
    end(layer);
  };
  const drawWing = (wd, alpha) => group('wing.' + wd.S, alpha, (a) => drawWingRaw(wd, a));

  // ---- tail ----
  const tl = ch.tail, la = (tl.lift + pose.tail) * DEG;
  const tbz = -B.d * 0.78, tby = tl.y;
  const ttz = tbz - tl.len * Math.cos(la), tty = tby - tl.len * Math.sin(la);
  const th0 = tl.w0 * 0.8, th1 = tl.w1 * 0.5, nx = Math.sin(la), nz = -Math.cos(la); // thickness normal (up/back)
  const tail3 = [[-tl.w0, tby - th0, tbz], [tl.w0, tby - th0, tbz], [-tl.w0, tby + th0 * 0.6, tbz], [tl.w0, tby + th0 * 0.6, tbz],
    [tl.w1, tty - th1 * nx, ttz + th1 * nz], [-tl.w1, tty - th1 * nx, ttz + th1 * nz], [tl.w1, tty + th1 * nx, ttz - th1 * nz], [-tl.w1, tty + th1 * nx, ttz - th1 * nz],
    [0, tty - 6 * Math.sin(la), ttz - 10 * Math.cos(la)]];
  const tailPoly = hull(tail3.map(([x, y, z]) => [rotY(x, z)[0], y]));
  const tailZ = rotY(0, (tbz + ttz) / 2)[1];
  const tailFw = smooth((tailZ / B.d + 0.15) / 0.3);
  const drawTail = (alpha) => group('tail', alpha, (a) => fill('tail', 'tail', new Path(T).roundPoly(tailPoly, 0.55).c, mixColor(C.tail, C.wingShade, (1 - tailFw) * 0.3), a));

  // ---- legs & feet (root space; hips follow the torso) ----
  const fyaw = (pose.yaw + pose.footYaw) * DEG, fc = Math.cos(fyaw), fs = Math.sin(fyaw);
  const Lg = ch.leg;
  const legData = ['L', 'R'].map((S) => {
    const side = S === 'L' ? 1 : -1;
    const fz = pose['f' + S + 'z'], fy = pose['f' + S + 'y'], fp = pose['f' + S + 'p'];
    const lx = side * ch.hip.w;
    const X = lx * fc + fz * fs, Z = -lx * fs + fz * fc;
    const ankle = [X, -fy - Lg.toeW];
    const hipP = M.ap(TL, rotY(lx * 0.9, 0)[0], ch.hip.y + 2);
    const toes = [];
    for (const [sp, k] of [[-38, 0.88], [0, 1], [38, 0.88], [180, 0.42]]) {
      const spr = sp * DEG, pr = (sp === 180 ? -0.4 * fp : fp) * DEG;
      const dx = Math.sin(spr) * Math.cos(pr), dy = -Math.sin(pr), dz = Math.cos(spr) * Math.cos(pr);
      const TX = dx * fc + dz * fs, TZ = -dx * fs + dz * fc;
      toes.push({ p: [ankle[0] + TX * Lg.toe * k, ankle[1] + dy * Lg.toe * k], z: TZ });
    }
    return { S, ankle, hipP, toes, z: Z };
  }).sort((a, b) => a.z - b.z);
  const drawLeg = (ld, i) => {
    const layer = 'leg.' + ld.S, col = mixColor(C.leg, '#7A2E08', i === 0 ? 0.18 : 0);
    fill(layer, layer, new Path(R).ribbon([ld.hipP, ld.ankle], [Lg.w * 1.15, Lg.w]).c, col);
    for (const toe of [...ld.toes].sort((a, b) => a.z - b.z)) fill(layer, layer + '.toe', new Path(R).capsule(ld.ankle[0], ld.ankle[1], toe.p[0], toe.p[1], Lg.toeW).c, col);
  };

  // ---- head space ----
  let HL = M.t(TL, pose.hx, ch.neck.y + pose.hy);
  HL = M.r(HL, pose.tilt * DEG);
  HL = M.t(HL, 0, ch.head.cy - ch.neck.y);
  const H = M.mul(R, HL);
  const hr = ch.head.r;
  const hyaw = (pose.yaw + pose.headYaw) * DEG, hc = Math.cos(hyaw), hs = Math.sin(hyaw);
  const nod = pose.nod * DEG, nc = Math.cos(nod), ns = Math.sin(nod);
  const ph = (x, y, z) => { const y2 = y * nc + z * ns, z2 = -y * ns + z * nc; return [x * hc + z2 * hs, y2, -x * hs + z2 * hc]; };
  const facing = (P) => clamp(P[2] / (Math.hypot(P[0], P[2]) + 1e-6));

  const drawCrest = () => {
    const cr = ch.crest;
    if (cr.type === 'tufts') {
      const tufts = cr.tufts.map(([z0, len, w, ang], i) => {
        const a = ang * (1 - 0.4 * pose.crest) * DEG, L = len * (1 + 0.14 * pose.crest);
        const by = -hr * 0.84;
        const base = ph(0, by, z0), tip = ph(0, by - L * Math.cos(a), z0 - L * Math.sin(a));
        const mid = ph(0, by - L * 0.6 * Math.cos(a * 0.6), z0 - L * 0.6 * Math.sin(a * 0.6));
        return { i, base, tip, mid, w, z: (base[2] + tip[2]) / 2 };
      }).sort((p, q) => p.z - q.z);
      tufts.forEach((tf, j) => {
        const pts = [], ws = [];
        for (let k = 0; k <= 7; k++) {
          const s = k / 7, a1 = (1 - s) * (1 - s), b1 = 2 * (1 - s) * s, c1 = s * s;
          pts.push([a1 * tf.base[0] + b1 * tf.mid[0] + c1 * tf.tip[0], a1 * tf.base[1] + b1 * tf.mid[1] + c1 * tf.tip[1]]);
          ws.push(tf.w * Math.max(0.25, 0.55 + 1.05 * s - 1.25 * s * s));
        }
        fill('crest', 'crest.tuft' + tf.i, new Path(H).ribbon(pts, ws).c, j === tufts.length - 1 ? C.crest : mixColor(C.crestBack, C.crest, j * 0.35));
      });
    } else if (cr.type === 'curl') {
      const az = cr.az * DEG, ux = Math.sin(az), uz = Math.cos(az);
      const raise = 1 + 0.3 * pose.crest, N = 16, stepL = cr.len / N;
      const pts = [], ws = [];
      let u = 0, v = 0;
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const P = ph(u * ux, -hr * 0.9 - v, 3 + u * uz);
        pts.push([P[0], P[1]]); ws.push(cr.w * (1 - 0.3 * s));
        const head = (s * 250 * DEG) / raise, st = stepL * (1 - 0.5 * s) * raise;
        u += Math.sin(head) * st; v += Math.cos(head) * st;
      }
      fill('crest', 'crest.curl', new Path(H).ribbon(pts, ws).c, C.crest);
      const e = pts[pts.length - 1];
      fill('crest', 'crest.curlTip', new Path(H).ellipse(e[0], e[1], cr.w * 1.2, cr.w * 1.2).c, C.crest);
    }
  };

  // beak geometry (projected 3D hulls; lower mandible hinges on the jaw axis)
  const Bk = ch.beak;
  const zs = Math.sqrt(hr * hr - Bk.y * Bk.y) * 0.93;
  const oa = clamp(pose.open, 0, 1.2) * Bk.maxOpen * DEG;
  const bwid = Bk.w * (1 + 0.22 * pose.wide);
  const bp = (x, y, z) => ph(x, Bk.y + y, zs + z);
  const jaw = (x, y, z) => bp(x, y * Math.cos(oa) + z * Math.sin(oa), -y * Math.sin(oa) + z * Math.cos(oa));
  const ll = Bk.len * Bk.lowLen;
  const up = [bp(-bwid, 0, 0), bp(bwid, 0, 0), bp(0, -Bk.hTop, 0), bp(0, -Bk.hTop * Bk.ridge, Bk.len * 0.55), bp(0, Bk.drop, Bk.len),
    bp(-bwid * 0.55, -Bk.hTop * 0.5, Bk.len * 0.3), bp(bwid * 0.55, -Bk.hTop * 0.5, Bk.len * 0.3)];
  const lo = [jaw(-bwid * 0.92, 0, 0), jaw(bwid * 0.92, 0, 0), jaw(0, Bk.hBot, 0), jaw(0, Bk.hBot * 0.55, ll * 0.6), jaw(0, Bk.drop * 0.6 + 1.5, ll), jaw(0, Bk.drop * 0.6 - 3, ll * 0.95)];
  const hinge = bp(0, 0, 0);
  const P2 = (a) => a.map((p) => [p[0], p[1]]);
  const mouthA = smooth(clamp(pose.open) / 0.12);
  const drawBeak = () => {
    if (mouthA > 0.002) fill('beak', 'beak.mouth', new Path(H).roundPoly(hull(P2([up[0], up[1], up[4], lo[4], lo[0], lo[1]])), 0.4).c, C.mouth, mouthA);
    fill('beak', 'beak.lower', new Path(H).roundPoly(hull(P2(lo)), 0.7).c, C.beakBot);
    const fr = clamp(hinge[2] / zs);
    if (mouthA > 0.002 && fr > 0.02) {
      const it = [lerp(hinge[0], lo[4][0], 0.8), lerp(hinge[1], lo[4][1], 0.8)];
      const tri = hull([[lerp(lo[0][0], it[0], 0.12), lerp(lo[0][1], it[1], 0.12)], [lerp(lo[1][0], it[0], 0.12), lerp(lo[1][1], it[1], 0.12)], it]);
      fill('beak', 'beak.mouthFront', new Path(H).roundPoly(tri, 0.5).c, C.mouth, mouthA * fr);
    }
    fill('beak', 'beak.upper', new Path(H).roundPoly(hull(P2(up)), 0.7).c, C.beakTop);
  };
  const beakFront = hinge[2] > 0;

  const blink = clamp(blinkAt(ch.id, opts.time || 0) * (pose.blink ?? 1));
  const E = ch.eyes;
  const drawHead = () => {
    const headC = new Path(H).ellipse(0, 0, hr, hr).c;
    fill('head', 'head', headC, C.body);
    clip('head', 'head.clip', headC);
    fill('head', 'head.shade', [...headC, ...new Path(H).ellipse(-hr * 0.13, -hr * 0.12, hr, hr).c], C.shade, 0.85, 'evenodd');
    fill('head', 'head.highlight', new Path(H).ellipse(-hr * 0.36, -hr * 0.46, hr * 0.3, hr * 0.17, -0.5).c, C.highlight, 0.14);
    for (const side of [1, -1]) {
      const phi = side * ch.blush.az * DEG, rb = Math.sqrt(hr * hr - ch.blush.y ** 2) * 0.96;
      const P = ph(rb * Math.sin(phi), ch.blush.y, rb * Math.cos(phi)), f = facing(P);
      if (P[2] > 0 && f > 0.01) fill('head', 'blush', new Path(H).ellipse(P[0], P[1], ch.blush.rx * Math.pow(f, 0.7), ch.blush.ry).c, C.blush, 0.42);
    }
    for (const S of ['L', 'R']) {
      const side = S === 'L' ? 1 : -1, phi = side * E.az * DEG;
      const re = Math.sqrt(hr * hr - E.y * E.y) * 0.97;
      const P = ph(re * Math.sin(phi), E.y, re * Math.cos(phi));
      if (P[2] <= 0) continue;
      const f = facing(P);
      if (f <= 0.002) continue;
      const k = Math.pow(f, 0.7), part = 'eye.' + S;
      const rx = E.rx * k * pose.eye, ry = E.ry * pose.eye;
      const [X, Y] = P;
      for (const mk of ch.marks) if (mk.kind === 'eyePatch' && mk.side === S) fill('head', part + '.patch', new Path(H).ellipse(X, Y - 1, rx + mk.pad * k, ry + mk.pad).c, C.mark);
      const scl = new Path(H).ellipse(X, Y, rx, ry).c;
      fill('head', part + '.white', scl, C.eyeWhite);
      clip('head', part + '.clip', scl);
      const pr = E.pupil * pose.pupil, prx = pr * (0.55 + 0.45 * f), pry = pr;
      let ox = hs * 0.45 * Math.max(0, E.rx * k - prx) + pose.gx * (rx - prx * 0.95);
      let oy = pose.gy * (ry - pry * 0.95);
      const ax = Math.max(1, rx - prx * 0.9), ay = Math.max(1, ry - pry * 0.9), q = Math.hypot(ox / ax, oy / ay);
      if (q > 1) { ox /= q; oy /= q; }
      fill('head', part + '.pupil', new Path(H).ellipse(X + ox, Y + oy, prx, pry).c, C.pupil);
      fill('head', part + '.glint', new Path(H).ellipse(X + ox - prx * 0.36, Y + oy - pry * 0.42, pr * 0.34 * (0.6 + 0.4 * f), pr * 0.34).c, C.highlight);
      const lid = clamp(E.lid + pose['lid' + S] + blink, 0, 1.06);
      if (lid > 0.001) {
        const yl = Y - ry + 2 * ry * lid, ang = side * pose.lidTilt * DEG, ca = Math.cos(ang), sa = Math.sin(ang);
        const rot = (x, y) => [X + (x - X) * ca - (y - yl) * sa, yl + (x - X) * sa + (y - yl) * ca];
        const sag = ry * 0.32 * (1 - clamp(lid));
        const p = new Path(H);
        p.M(...rot(X - rx * 1.7, yl - ry * 2.6)).L(...rot(X + rx * 1.7, yl - ry * 2.6)).L(...rot(X + rx * 1.7, yl))
          .Q(...rot(X, yl + sag * 2), ...rot(X - rx * 1.7, yl)).Z();
        fill('head', part + '.lid', p.c, C.lid);
      }
      const low = clamp(pose['low' + S]);
      if (low > 0.001) {
        const top = Y + ry * (1 - 1.25 * low);
        fill('head', part + '.lowlid', new Path(H).ellipse(X, top + ry * 1.4, rx * 1.7, ry * 1.4).c, C.lid);
      }
      end('head');
      if (lid >= 0.985) fill('head', part + '.lidClosed', new Path(H).ellipse(X, Y, rx + 0.7, ry + 0.7).c, C.lid); // no AA fringe when shut
      const by = Y - ry - E.browGap - pose['brow' + S], bang = side * pose.browTilt * DEG, bl = E.browLen * k;
      fill('head', part + '.brow', new Path(H).capsule(X - Math.cos(bang) * bl, by - Math.sin(bang) * bl, X + Math.cos(bang) * bl, by + Math.sin(bang) * bl, E.browW).c, C.brow, smooth(f * 5));
    }
    end('head');
  };

  // ---------- assemble in depth order ----------
  if (opts.shadow) fill('shadow', 'shadow', new Path(R).ellipse(0, 0, B.w * 1.15, 9).c, '#000000', 0.2);
  const back = [], front = [];
  for (const wd of wingData) {
    if (opts.crisp) (wd.fw >= 0.5 ? front : back).push({ z: wd.z, f: () => drawWing(wd, 1) }); // one layer per part (static exports)
    else {
      if (wd.fw < 1) back.push({ z: wd.z, f: () => drawWing(wd, 1) });
      if (wd.fw > 0) front.push({ z: wd.z, f: () => drawWing(wd, wd.fw) });
    }
  }
  if (opts.crisp) (tailFw >= 0.5 ? front : back).push({ z: tailZ, f: () => drawTail(1) });
  else {
    if (tailFw < 1) back.push({ z: tailZ, f: () => drawTail(1) });
    if (tailFw > 0) front.push({ z: tailZ, f: () => drawTail(tailFw) });
  }
  back.sort((a, b) => a.z - b.z).forEach((it) => it.f());
  legData.forEach(drawLeg);
  // body
  const bc = bodyCmds();
  fill('body', 'body', bc, C.body);
  clip('body', 'body.clip', bc);
  const ba = smooth((cyw + 0.25) / 0.35);
  if (ba > 0.001) {
    const brx = ch.belly.rx * (0.35 + 0.65 * Math.max(0, cyw));
    fill('body', 'belly', new Path(T).ellipse(chestX + (bw - brx * 0.8) * syw * 0.9, B.cy + ch.belly.y, brx, ch.belly.ry).c, C.belly, ba);
  }
  fill('body', 'body.shade', [...bc, ...bodyCmds(B.shadeOffset[0], B.shadeOffset[1])], C.shade, 0.82, 'evenodd');
  fill('body', 'body.headShadow', new Path(T).ellipse(pose.hx, ch.neck.y + pose.hy + 20, hr * 0.78, 13).c, C.shade, 0.3);
  end('body');
  fill('neck', 'neck', new Path(T).ellipse(pose.hx * 0.6, ch.neck.y + pose.hy * 0.6 + 4, ch.neck.rx, ch.neck.ry).c, C.body);
  drawCrest();
  if (!beakFront) drawBeak();
  drawHead();
  if (beakFront) drawBeak();
  front.sort((a, b) => a.z - b.z).forEach((it) => it.f());

  const pivots = {
    root: [place.x, place.y],
    hip: M.ap(T, 0, ch.hip.y),
    neck: M.ap(T, pose.hx, ch.neck.y + pose.hy),
    head: M.ap(H, 0, 0),
    shoulderL: M.ap(T, ...wingData[0].shoulder), shoulderR: M.ap(T, ...wingData[1].shoulder),
    wingTipL: M.ap(T, ...wingData[0].pts[10]), wingTipR: M.ap(T, ...wingData[1].pts[10]),
    footL: M.ap(R, ...legData.find((l) => l.S === 'L').ankle), footR: M.ap(R, ...legData.find((l) => l.S === 'R').ankle),
  };
  return { list, pivots };
}
