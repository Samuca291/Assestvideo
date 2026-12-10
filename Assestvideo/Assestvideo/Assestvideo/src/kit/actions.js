// AnimationKit — the eight shared actions. Each action is ONE motion definition used by both rigs;
// per-rig adjustments come from ch.style. pose(t, c) is a pure function of local time t (seconds).
// c = { ch, rig, facing, place:{x,y,s}, inputs }. Targets are SCENE PX (composition space, origin
// top-left, y down, 1920×1080 reference). Cue times are SECONDS RELATIVE TO CLIP START.
import { DEG, TAU, clamp, lerp, seg, smooth, easeInOut, easeOut, easeOutBack, bump, spring, wobble } from './core.js';
import { restPose } from './characters.js';

export const STANCE = 0.56; // share of the walk cycle each foot is planted

// ---------- visemes (beak-compatible mouth shapes) ----------
export const VISEMES = {
  rest: { open: 0, wide: 0 }, MBP: { open: 0, wide: -0.15 }, AI: { open: 0.9, wide: 0.15 }, E: { open: 0.45, wide: 0.55 },
  O: { open: 0.62, wide: -0.4 }, U: { open: 0.3, wide: -0.55 }, FV: { open: 0.16, wide: 0.1 }, L: { open: 0.42, wide: 0.1 },
  WQ: { open: 0.24, wide: -0.5 }, etc: { open: 0.32, wide: 0 },
};
/** sort cues and insert natural closures at pauses / after the last cue */
export function normalizeCues(cues) {
  if (!Array.isArray(cues) || !cues.length) return [];
  const s = cues.filter((c) => c && isFinite(c.t)).map((c) => ({ t: +c.t, v: VISEMES[c.v] ? c.v : 'etc' })).sort((a, b) => a.t - b.t);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    out.push(s[i]);
    const next = s[i + 1];
    if (s[i].v !== 'rest' && (!next || next.t - s[i].t > 0.35)) out.push({ t: s[i].t + 0.22, v: 'rest' });
  }
  return out;
}
export function mouthAt(cues, t) {
  if (!cues.length) return { open: 0, wide: 0 };
  let i = -1;
  for (let k = 0; k < cues.length; k++) { if (cues[k].t <= t) i = k; else break; }
  if (i < 0) return { open: 0, wide: 0 };
  const cur = VISEMES[cues[i].v], prev = i > 0 ? VISEMES[cues[i - 1].v] : VISEMES.rest;
  const k = smooth((t - cues[i].t) / (cues[i].v === 'rest' ? 0.09 : 0.06));
  return { open: lerp(prev.open, cur.open, k), wide: lerp(prev.wide, cur.wide, k) };
}

/** Silent articulation fixture: hand-timed visemes for "Look — this part turns around!" (no audio). */
export const SILENT_FIXTURE = {
  text: 'Look — this part turns around!  (silent fixture, no recorded dialogue)',
  visemes: [
    { t: 0.2, v: 'L' }, { t: 0.28, v: 'U' }, { t: 0.4, v: 'etc' }, { t: 0.5, v: 'rest' },
    { t: 0.8, v: 'etc' }, { t: 0.88, v: 'E' }, { t: 0.99, v: 'etc' },
    { t: 1.1, v: 'MBP' }, { t: 1.18, v: 'AI' }, { t: 1.32, v: 'etc' },
    { t: 1.44, v: 'etc' }, { t: 1.52, v: 'E' }, { t: 1.62, v: 'etc' },
    { t: 1.74, v: 'AI' }, { t: 1.86, v: 'WQ' }, { t: 1.98, v: 'O' }, { t: 2.12, v: 'etc' }, { t: 2.24, v: 'rest' },
  ],
  emphasis: [{ t: 0.9, s: 1 }],
};

// ---------- helpers ----------
const faceSign = (c) => (Math.abs(Math.sin(c.facing * DEG)) < 0.2 ? 1 : Math.sign(Math.sin(c.facing * DEG)));
function headScene(c, P) {
  return [c.place.x + (P.tx + P.hx) * c.place.s, c.place.y + (c.ch.head.cy + P.ty + P.hy) * c.place.s];
}
function gazeToward(c, P, target, amt = 1) {
  const [hx, hy] = headScene(c, P);
  const dx = target.x - hx, dy = target.y - hy, L = Math.hypot(dx, dy) || 1;
  const k = amt * clamp(L / (110 * c.place.s));
  return [(dx / L) * k, (dy / L) * k * 0.85];
}
function defaultTarget(c, dx, dy) { return { x: c.place.x + dx * faceSign(c) * c.place.s, y: c.place.y + dy * c.place.s }; }
function breathe(P, c, t, amt = 1) {
  const w = TAU / (c.ch.style.idleFrames / 60);
  P.squash *= 1 + 0.012 * amt * Math.sin(w * t);
  P.ty += -0.8 * amt * Math.sin(w * t);
  P.hy += -1.0 * amt * Math.sin(w * t - 0.5);
  P.wLe += 2 * amt * Math.sin(w * t - 1.0); P.wRe += 2 * amt * Math.sin(w * t - 1.1);
  P.wLb += 2.5 * amt * Math.sin(w * t - 1.4); P.wRb += 2.5 * amt * Math.sin(w * t - 1.5);
}
/** emphasis gesture curve: anticipation before the cue, peak exactly ON the cue, hold, relax */
function emphasisCurve(t, cues) {
  let g = 0;
  for (const e of cues) {
    const u = t - e.t, s = e.s ?? 1;
    let v = 0;
    if (u >= -0.25 && u < -0.08) v = -0.3 * Math.sin((Math.PI * (u + 0.25)) / 0.34);
    else if (u >= -0.08 && u < 0) v = lerp(-0.3, 1, easeOut((u + 0.08) / 0.08));
    else if (u >= 0 && u < 0.12) v = 1;
    else if (u >= 0.12 && u < 0.8) v = 1 - smooth((u - 0.12) / 0.68);
    if (Math.abs(v * s) > Math.abs(g)) g = v * s;
  }
  return g;
}
/** nod response for one acknowledgment (u = seconds since the cue) */
function nodCurve(u) {
  if (u < 0) return 0;
  if (u < 0.14) return Math.sin((Math.PI / 2) * (u / 0.14));
  const r = (u - 0.14) / 0.32;
  if (r < 1) return Math.cos((Math.PI / 2) * r) - 0.12 * Math.sin(Math.PI * r);
  return 0;
}
/** world direction (screen dx,dy + depth toward camera) → wing elevation/azimuth for a side */
function wingAnglesFor(dirX, dirY, dirZ, yawDeg, side) {
  const L = Math.hypot(dirX, dirY, dirZ) || 1, X = dirX / L, Y = dirY / L, Z = dirZ / L;
  const y = yawDeg * DEG, cy = Math.cos(y), sy = Math.sin(y);
  const x = X * cy - Z * sy, z = X * sy + Z * cy;
  return { e: Math.acos(clamp(Y, -1, 1)) / DEG, a: Math.atan2(z, side * x) / DEG };
}
const pt = (p) => (p && isFinite(p.x) && isFinite(p.y) ? p : null);

// ---------- the eight actions ----------
export const ACTIONS = {
  idle: {
    id: 'idle', label: 'idle — attentive rest', mode: 'loop', entry: 'rest', exit: 'rest',
    frames: (ch) => ch.style.idleFrames,
    inputs: [],
    events: (ch) => [{ t: 0, name: 'breath_start' }, { t: ch.style.idleFrames / 240, name: 'breath_peak' }, { t: (ch.style.idleFrames * 3) / 240, name: 'breath_trough' }],
    pose(t, c) {
      const P = restPose(c.ch, c.facing), T = c.ch.style.idleFrames / 60, w = TAU / T;
      P.ty += 1.5; P.squash = 0.996;
      breathe(P, c, t, 1);
      P.tilt += 1.2 * Math.sin(w * t - 0.8);
      const g1 = smooth(seg(t, 0.28 * T, 0.3 * T)) - smooth(seg(t, 0.58 * T, 0.6 * T));
      const g2 = smooth(seg(t, 0.7 * T, 0.715 * T)) - smooth(seg(t, 0.86 * T, 0.875 * T));
      P.gx += 0.25 * g1 - 0.18 * g2; P.gy += 0.08 * g1 + 0.05 * g2;
      return P;
    },
  },

  walk: {
    id: 'walk', label: 'walk — two-step cycle', mode: 'loop', entry: 'contact_L', exit: 'contact_L or contact_R',
    frames: (ch) => ch.style.walkFrames,
    inputs: [{ key: 'travel', type: 'select', options: ['in-place', 'translate'], default: 'in-place', label: 'Root travel' }],
    stride: (ch) => ch.style.stepLen / STANCE, // root advance per cycle, local units
    speed: (ch) => ch.style.stepLen / STANCE / (ch.style.walkFrames / 60), // units per second
    rootDz: (t, ch, inputs) => (inputs.travel === 'translate' ? (ch.style.stepLen / STANCE / (ch.style.walkFrames / 60)) * t : 0),
    events: (ch) => {
      const T = ch.style.walkFrames / 60;
      return [['contact_L', 0], ['down_L', 0.09], ['lift_R', 0.26], ['passing_L', 0.28], ['contact_R', 0.5], ['down_R', 0.59], ['lift_L', 0.76], ['passing_R', 0.78]]
        .map(([name, f]) => ({ t: f * T, name }));
    },
    pose(t, c) {
      const ch = c.ch, st = ch.style, T = st.walkFrames / 60, S = st.stepLen, lift = S * 0.24;
      const P = restPose(ch, c.facing), ph = (((t / T) % 1) + 1) % 1;
      const foot = (p) => {
        p = ((p % 1) + 1) % 1;
        if (p < STANCE) return { z: S / 2 - S * (p / STANCE), y: 0, pitch: 0 };
        const q = (p - STANCE) / (1 - STANCE);
        return { z: -S / 2 + S * smooth(q), y: lift * Math.sin(Math.PI * Math.pow(q, 0.85)), pitch: -24 * bump(q, 0, 0.6) + 14 * bump(q, 0.5, 1) };
      };
      const fl = foot(ph), fr = foot(ph + 0.5);
      P.fLz = fl.z; P.fLy = fl.y; P.fLp = fl.pitch; P.fRz = fr.z; P.fRy = fr.y; P.fRp = fr.pitch;
      const cy = Math.cos(c.facing * DEG), sy = Math.sin(c.facing * DEG);
      const dip = Math.cos(TAU * 2 * (ph - 0.09)); // +1 = lowest (weight-bearing), -1 = highest (passing)
      const rock = Math.sin(TAU * (ph - 0.03)); // + while the LEFT foot supports
      P.ty += st.bob * dip; P.squash = 1 - 0.022 * dip;
      P.tx += st.sway * rock * cy;
      P.lean += st.waddle * rock * cy + st.lean * sy + 1.2 * dip * sy;
      P.hy += st.headBob * Math.cos(TAU * 2 * (ph - 0.15));
      P.hx += st.headBob * 0.8 * sy * Math.cos(TAU * 2 * (ph - 0.05));
      P.nod += 2 * Math.cos(TAU * 2 * (ph - 0.12));
      const sw = Math.cos(TAU * (ph - 0.06));
      P.wLa += -st.wingSwing * sw; P.wRa += st.wingSwing * sw;
      P.wLe += 3 + 2.5 * dip + (st.waddle / 5) * 4 * Math.max(0, -rock); P.wRe += 3 + 2.5 * dip + (st.waddle / 5) * 4 * Math.max(0, rock);
      P.wLb += -7 * Math.sin(TAU * (ph - 0.18)); P.wRb += 7 * Math.sin(TAU * (ph - 0.18));
      P.tail += 5 * Math.cos(TAU * 2 * (ph - 0.2));
      P.gx += 0.3 * sy;
      return P;
    },
  },

  turn: {
    id: 'turn', label: 'turn — notice and turn', mode: 'oneshot', entry: 'facing (start)', exit: 'facing (to)',
    frames: (ch) => ch.style.turnFrames,
    inputs: [
      { key: 'to', type: 'number', min: -180, max: 180, step: 5, default: null, label: 'Facing to (deg; empty = mirror)' },
      { key: 'target', type: 'point', default: null, label: 'or face a target (scene px)' },
      { key: 'via', type: 'select', options: ['front', 'back'], default: 'front', label: 'Rotate via' },
    ],
    resolve(c) {
      const from = c.facing;
      let to;
      const tg = pt(c.inputs.target);
      if (tg) { const dx = tg.x - c.place.x; to = Math.abs(dx) < 40 * c.place.s ? 0 : dx > 0 ? 75 : -75; }
      else if (c.inputs.to !== null && c.inputs.to !== undefined && c.inputs.to !== '' && isFinite(+c.inputs.to)) to = +c.inputs.to;
      else to = Math.abs(from) < 5 ? 75 : -from;
      const norm = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
      let D = norm(to) - norm(from);
      if (c.inputs.via === 'back' && D !== 0) D -= 360 * Math.sign(D);
      return { from, D, to: from + D };
    },
    exitFacing(c) { return this.resolve(c).to; },
    events: (ch) => { const T = ch.style.turnFrames / 60; return [{ t: 0, name: 'eyes_lead' }, { t: 0.08 * T, name: 'head_follows' }, { t: 0.2 * T, name: 'body_follows' }, { t: 0.92 * T, name: 'facing_reached' }]; },
    pose(t, c) {
      const ch = c.ch, T = ch.style.turnFrames / 60, u = clamp(t / T);
      const { from, D, to } = ACTIONS.turn.resolve(c);
      const P = restPose(ch, from);
      const hb = smooth(seg(u, 0.05, 0.8)), bb = smooth(seg(u, 0.16, 0.95)); // head leads, body follows
      const fb = 0.5 * smooth(seg(u, 0.3, 0.55)) + 0.5 * smooth(seg(u, 0.6, 0.85));
      const yawB = from + D * bb;
      P.yaw = yawB; P.footYaw = from + D * fb - yawB;
      P.headYaw = clamp(D * (hb - bb), -50, 50) + Math.sign(D) * 6 * bump(u, 0.8, 1); // neck limit + settle overshoot
      const dir = Math.sign(Math.sin(to * DEG) - Math.sin(from * DEG)) || Math.sign(D) || 1;
      P.gx += 0.85 * dir * (easeOut(seg(u, 0, 0.14)) - smooth(seg(u, 0.55, 0.95)));
      P.gy += -0.1 * bump(u, 0, 0.5);
      P.squash = 1 - 0.03 * bump(u, 0, 0.25) + 0.025 * bump(u, 0.25, 0.7) - 0.012 * bump(u, 0.75, 1);
      P.ty += 3 * bump(u, 0, 0.25) - 3 * bump(u, 0.25, 0.7);
      P.lean += 3 * dir * bump(u, 0.2, 0.95);
      P.tilt += 4 * dir * bump(u, 0.08, 0.6);
      P.fLy += 6 * bump(u, 0.3, 0.55); P.fRy += 6 * bump(u, 0.6, 0.85);
      const lag = -10 * Math.sign(D) * bump(u, 0.15, 0.75);
      P.wLb += lag; P.wRb += lag; P.wLe += 8 * bump(u, 0.25, 0.85); P.wRe += 8 * bump(u, 0.25, 0.85);
      P.tail += 7 * bump(u, 0.3, 0.9);
      P.lidL += 0.9 * bump(u, 0.12, 0.3); P.lidR += 0.9 * bump(u, 0.12, 0.3); // turn blink
      return P;
    },
  },

  point: {
    id: 'point', label: 'point — present a target', mode: 'hold', entry: 'rest', exit: 'rest',
    EXT: 0.35, REL: 0.283,
    frames: (ch, inp) => Math.round((0.35 + inp.hold + 0.283) * 60),
    inputs: [
      { key: 'target', type: 'point', default: null, label: 'Target (scene px; empty = upper front)' },
      { key: 'hold', type: 'number', min: 0, max: 8, step: 0.05, default: 1.0, label: 'Hold (s)' },
      { key: 'wing', type: 'select', options: ['auto', 'L', 'R'], default: 'auto', label: 'Wing' },
    ],
    events: (ch, inp) => {
      const E = 0.35, H = inp.hold;
      return [{ t: 0, name: 'eyes_to_target' }, { t: 0.11, name: 'gather' }, { t: 0.3, name: 'full_extension' }, { t: 0.42, name: 'tip_settled' }, { t: E + H, name: 'hold_end' }, { t: E + H + 0.283, name: 'released' }];
    },
    pose(t, c) {
      const ch = c.ch, st = ch.style, P = restPose(ch, c.facing), EXT = 0.35, REL = 0.283, H = c.inputs.hold;
      const tg = pt(c.inputs.target) || defaultTarget(c, 340, -300);
      const sgn = Math.sign(tg.x - c.place.x) || 1;
      const relS = EXT + H, env = easeInOut(seg(t, 0.03, 0.3)) * (1 - easeInOut(seg(t, relS + 0.04, relS + REL)));
      const delta = clamp(sgn * 35 - c.facing, -30, 30) * 0.6;
      P.yaw = c.facing + delta * env;
      const yawG = c.facing + delta;
      let S = c.inputs.wing;
      if (S !== 'L' && S !== 'R') {
        const sy = Math.sin(yawG * DEG), cy = Math.cos(yawG * DEG);
        if (Math.abs(sy) > 0.7 && Math.sign(sy) === sgn) S = sy > 0 ? 'R' : 'L';
        else S = (sgn > 0) === (cy >= 0) ? 'L' : 'R';
      }
      const side = S === 'L' ? 1 : -1, O = S === 'L' ? 'R' : 'L';
      // aim from the (bind) shoulder toward the target
      const y = yawG * DEG, W = ch.wing;
      const shX = c.place.x + side * ch.body.w * 0.9 * Math.cos(y) * c.place.s, shY = c.place.y + W.y * c.place.s;
      const aim = wingAnglesFor(tg.x - shX, tg.y - shY, 0.3 * Math.hypot(tg.x - shX, tg.y - shY), yawG, side);
      const e0 = W.rest.e, a0 = W.rest.a;
      const traj = (tt) => {
        const gather = bump(tt, 0.02, 0.2);
        const ext = easeOutBack(seg(tt, 0.07, 0.33), 0.9), rel = easeInOut(seg(tt, relS + 0.03, relS + REL));
        const k = ext * (1 - rel);
        const e = lerp(e0, aim.e, k) + 16 * bump(tt, 0.1, 0.32) + 9 * bump(tt, relS + 0.03, relS + REL) - 6 * gather;
        const a = lerp(a0, aim.a, k) - 18 * gather;
        return [e, a];
      };
      const [e, a] = traj(t), [ep] = traj(t - 0.05);
      const bend = clamp(-(e - ep) * 0.55, -28, 28) + 9 * wobble(t - 0.3, 3, 0.35) * st.reach - 6 * wobble(t - relS - REL, 3, 0.35);
      P['w' + S + 'e'] = e; P['w' + S + 'a'] = a; P['w' + S + 'b'] = bend;
      P['w' + O + 'e'] -= 4 * env; P['w' + O + 'a'] -= 5 * env;
      const eyeEnv = easeOut(seg(t, 0, 0.08)) * (1 - easeInOut(seg(t, relS - 0.05, relS + 0.07)));
      const [gx, gy] = gazeToward(c, P, tg);
      P.gx += gx * eyeEnv; P.gy += gy * eyeEnv;
      P.headYaw += sgn * 12 * env; P.tilt += sgn * 4 * env;
      P.nod += clamp((tg.y - (c.place.y + ch.head.cy * c.place.s)) / (6 * c.place.s), -10, 8) * env;
      P.lean += sgn * 2.5 * env; P.squash *= 1 + 0.015 * env;
      P.browL += 2 * env; P.browR += 2 * env;
      breathe(P, c, t, 0.6);
      return P;
    },
  },

  explain: {
    id: 'explain', label: 'explain — speak with emphasis', mode: 'cue', entry: 'rest', exit: 'rest (beak closed)',
    frames: (ch, inp) => Math.round(inp.duration * 60),
    inputs: [
      { key: 'visemes', type: 'cues', default: 'fixture', label: 'Viseme cues (s from clip start)' },
      { key: 'emphasis', type: 'times', default: [0.9], label: 'Emphasis cues (s)' },
      { key: 'gaze', type: 'point', default: null, label: 'Gaze target (empty = viewer)' },
      { key: 'gesture', type: 'number', min: 0, max: 1.5, step: 0.05, default: 1, label: 'Gesture amount' },
      { key: 'duration', type: 'number', min: 0.5, max: 12, step: 0.1, default: 3.2, label: 'Duration (s)' },
    ],
    cues(inp) { return normalizeCues(inp.visemes === 'fixture' ? SILENT_FIXTURE.visemes : inp.visemes === 'none' ? [] : inp.visemes); },
    emph(inp) { return (inp.emphasis || []).map((e) => (typeof e === 'number' ? { t: e, s: 1 } : e)).filter((e) => isFinite(e.t)); },
    events(ch, inp) {
      const cues = this.cues(inp), ev = [];
      const sp = cues.find((q) => q.v !== 'rest');
      if (sp) ev.push({ t: sp.t, name: 'speech_start' });
      for (const e of this.emph(inp)) ev.push({ t: e.t, name: 'emphasis' });
      if (cues.length) ev.push({ t: cues[cues.length - 1].t, name: 'speech_end' });
      return ev;
    },
    pose(t, c) {
      const ch = c.ch, st = ch.style, P = restPose(ch, c.facing), inp = c.inputs;
      const cues = ACTIONS.explain.cues(inp), em = ACTIONS.explain.emph(inp);
      const settle = easeInOut(seg(t, 0, 0.3));
      const m = mouthAt(cues, t);
      P.open = m.open; P.wide = m.wide;
      const g = emphasisCurve(t, em) * (inp.gesture ?? 1) * st.gesture;
      const fsn = faceSign(c), sy = Math.sin(c.facing * DEG);
      const S = Math.abs(sy) > 0.5 ? (sy > 0 ? 'R' : 'L') : 'L', O = S === 'L' ? 'R' : 'L';
      P['w' + S + 'e'] += (22 * settle + 40 * Math.max(0, g) - 10 * Math.max(0, -g)) * (inp.gesture ?? 1);
      P['w' + S + 'a'] += 28 * settle + 14 * g;
      P['w' + S + 'b'] += -10 * g + 6 * wobble(t - (em[0]?.t ?? -9) - 0.12, 2.6, 0.35);
      P['w' + O + 'e'] += 5 * settle + 8 * Math.max(0, g);
      P.lean += 1.5 * fsn * settle; P.squash *= 1 + 0.012 * Math.max(0, g);
      P.nod += 2.2 * m.open - 4 * Math.min(0, g) + 5 * Math.max(0, g) * bump(t, (em[0]?.t ?? -9) - 0.02, (em[0]?.t ?? -9) + 0.3);
      P.hy -= 1.2 * m.open; P.tilt += 2 * fsn * settle + 1.5 * Math.sin(t * 2.1);
      P.browL += 4 * Math.max(0, g) + 1.5 * m.open; P.browR += 4 * Math.max(0, g) + 1.5 * m.open;
      const gz = pt(inp.gaze);
      if (gz) { const [gx, gy] = gazeToward(c, P, gz); P.gx += gx * settle; P.gy += gy * settle; }
      else { P.gx += 0.12 * Math.sin(t * 0.9) * fsn; }
      breathe(P, c, t, 0.7);
      return P;
    },
  },

  listen: {
    id: 'listen', label: 'listen — acknowledge on cue', mode: 'hold', entry: 'rest', exit: 'listening pose',
    frames: (ch, inp) => Math.round(inp.hold * 60),
    inputs: [
      { key: 'speaker', type: 'point', default: null, label: 'Speaker (scene px; empty = in front)' },
      { key: 'acks', type: 'times', default: [1.2, 2.8], label: 'Acknowledgment cues (s)' },
      { key: 'hold', type: 'number', min: 0.5, max: 30, step: 0.1, default: 4.0, label: 'Hold (s)' },
    ],
    events: (ch, inp) => [{ t: 0.35, name: 'listening' }, ...(inp.acks || []).flatMap((a, i) => [{ t: a, name: `ack_${i + 1}` }, { t: a + 0.14, name: `ack_${i + 1}_lowest` }, { t: a + 0.46, name: `ack_${i + 1}_recovered` }])],
    pose(t, c) {
      const ch = c.ch, P = restPose(ch, c.facing), inp = c.inputs;
      const sp = pt(inp.speaker) || defaultTarget(c, 420, ch.head.cy);
      const sgn = Math.sign(sp.x - c.place.x) || 1;
      const env = easeInOut(seg(t, 0, 0.35)), eyeEnv = easeOut(seg(t, 0, 0.15));
      let v = 0, vc = 0;
      for (const a of inp.acks || []) { v += nodCurve(t - a); vc += nodCurve(t - a - 0.05); }
      P.headYaw += sgn * 12 * env; P.tilt += sgn * 3 * env;
      P.tx += sgn * 4 * env; P.lean += sgn * 2 * env;
      P.nod += 13 * v; P.hy += 5 * v;
      P.squash *= 1 - 0.018 * vc; P.lean += sgn * 1.2 * vc; P.ty += 2 * vc;
      const [gx, gy] = gazeToward(c, P, sp);
      P.gx += gx * eyeEnv; P.gy += gy * eyeEnv - 0.25 * v;
      P.lidL += 0.05 * env + 0.3 * v; P.lidR += 0.05 * env + 0.3 * v;
      P.browL += 1.5 * env; P.browR += 1.5 * env;
      breathe(P, c, t, 1);
      return P;
    },
  },

  think: {
    id: 'think', label: 'think — hesitate', mode: 'hold', entry: 'rest', exit: 'rest',
    ENT: 0.3, REL: 0.27,
    frames: (ch, inp) => Math.round((0.3 + inp.hold + 0.27) * 60),
    inputs: [
      { key: 'hold', type: 'number', min: 0, max: 8, step: 0.05, default: 1.5, label: 'Hold (s)' },
      { key: 'look', type: 'select', options: ['up-away', 'up-toward', 'down'], default: 'up-away', label: 'Look' },
    ],
    events: (ch, inp) => [{ t: 0, name: 'break_eye_contact' }, { t: 0.3, name: 'think_hold' }, { t: 0.3 + inp.hold - 0.06, name: 'eyes_return' }, { t: 0.3 + inp.hold + 0.27, name: 'released' }],
    pose(t, c) {
      const ch = c.ch, P = restPose(ch, c.facing), H = c.inputs.hold, ENT = 0.3, REL = 0.27;
      const env = easeInOut(seg(t, 0, ENT)) * (1 - easeInOut(seg(t, ENT + H + 0.04, ENT + H + REL)));
      const eyeEnv = easeOut(seg(t, 0, 0.12)) * (1 - easeInOut(seg(t, ENT + H - 0.06, ENT + H + 0.08)));
      const fsn = faceSign(c), look = c.inputs.look;
      const lx = look === 'up-toward' ? fsn : -fsn, ly = look === 'down' ? 0.6 : -0.65;
      const drift = 0.12 * Math.sin(1.7 * Math.max(0, t - ENT)) * smooth(seg(t, ENT, ENT + 0.4));
      P.gx += (0.75 * lx + drift) * eyeEnv; P.gy += ly * eyeEnv;
      P.tilt += 8 * lx * env; P.headYaw += 12 * lx * env; P.nod += (look === 'down' ? 6 : -4) * env;
      const sy = Math.sin(c.facing * DEG);
      const S = Math.abs(sy) > 0.5 ? (sy > 0 ? 'R' : 'L') : 'R', O = S === 'L' ? 'R' : 'L';
      P['w' + S + 'e'] = lerp(P['w' + S + 'e'], 132, env) + 12 * bump(env, 0.05, 0.95);
      P['w' + S + 'a'] = lerp(P['w' + S + 'a'], 122, env);
      P['w' + S + 'b'] += 32 * env;
      P['w' + O + 'e'] -= 3 * env;
      P.lean -= 1.5 * lx * env; P.tx -= 2 * lx * env; P.squash *= 1 - 0.01 * env;
      P.lowL += 0.25 * env; P.lowR += 0.25 * env; P.lidL += 0.08 * env; P.lidR += 0.08 * env;
      P.browL += 5 * env; P.browR -= 1 * env;
      P.open = 0; P.wide = -0.25 * env;
      breathe(P, c, t, 0.8);
      return P;
    },
  },

  surprise: {
    id: 'surprise', label: 'surprise — react to a discovery', mode: 'oneshot', entry: 'rest', exit: 'alert rest',
    inputs: [
      { key: 'intensity', type: 'number', min: 0, max: 1, step: 0.05, default: 0.75, label: 'Intensity' },
      { key: 'source', type: 'point', default: null, label: 'Point of attention (scene px)' },
    ],
    timing(inp) {
      const I = clamp(inp.intensity ?? 0.75), still = 4 / 60, toPeak = lerp(10, 6, I) / 60, hold = lerp(3, 6, I) / 60, settle = lerp(18, 30, I) / 60 + 0.12;
      return { I, still, peak: still + toPeak, hold, settle, total: still + toPeak + hold + settle };
    },
    frames(ch, inp) { return Math.round(this.timing(inp).total * 60); },
    events(ch, inp) { const T = this.timing(inp); return [{ t: 0, name: 'still_beat' }, { t: T.peak, name: 'reaction_peak' }, { t: T.peak + T.hold, name: 'recovery_start' }, { t: T.total, name: 'settled' }]; },
    pose(t, c) {
      const ch = c.ch, P = restPose(ch, c.facing), T = ACTIONS.surprise.timing(c.inputs), I = T.I;
      const src = pt(c.inputs.source) || defaultTarget(c, 380, ch.head.cy);
      const sd = Math.sign(src.x - c.place.x) || 1, rs = T.peak + T.hold;
      const rise = (tt) => 1 - Math.pow(1 - seg(tt, T.still, T.peak), 2);
      const fT = 1.6 / (T.settle * 0.75);
      const A = t < rs ? rise(t) : 1 - spring(t - rs, fT, 0.55);
      const wing = (off) => (t < rs + off ? rise(t - off) : 1 - spring(t - rs - off - 0.05, fT * 0.7, 0.33));
      const WL = wing(2 / 60), WR = wing(0);
      const still = bump(t, 0, T.still * 1.4);
      P.squash *= 1 - 0.015 * still + 0.1 * I * A; P.lidL += 0.12 * I * still; P.lidR += 0.12 * I * still;
      P.blink = t < T.total - 0.1 ? 0 : 1;
      P.eye = 1 + 0.3 * I * A; P.pupil = 1 - 0.35 * I * A;
      P.lidL -= 0.06 * A; P.lidR -= 0.06 * A; P.browL += 7 * I * A; P.browR += 7 * I * A;
      P.lean += -sd * 9 * I * A; P.tx += -sd * 8 * I * A; P.ty += -6 * I * A;
      P.hx += -sd * 6 * I * A; P.hy += -7 * I * A; P.nod += -7 * I * A; P.tilt += -sd * 4 * I * A;
      const flare = (40 + 50 * I) * I;
      P.wLe += flare * WL; P.wLa += 15 * I * WL; P.wRe += flare * WR; P.wRa += 15 * I * WR;
      P.wLb += -12 * I * (WL - A); P.wRb += -12 * I * (WR - A);
      P.open = 0.55 * I * rise(t) * (1 - smooth(seg(t, rs, rs + T.settle * 0.55)));
      P.crest += I * A; P.tail += 12 * I * A;
      const [gx, gy] = gazeToward(c, P, src);
      const ge = smooth(seg(t, T.still, T.peak));
      P.gx += gx * ge; P.gy += gy * ge;
      return P;
    },
  },
};

export const ACTION_IDS = ['idle', 'walk', 'turn', 'point', 'explain', 'listen', 'think', 'surprise'];

export function resolveInputs(actionId, inputs = {}) {
  const a = ACTIONS[actionId], o = {};
  for (const d of a.inputs) o[d.key] = inputs[d.key] !== undefined ? inputs[d.key] : d.default;
  return o;
}
export function actionFrames(ch, actionId, inputs) {
  const a = ACTIONS[actionId];
  return a.frames(ch, resolveInputs(actionId, inputs));
}
