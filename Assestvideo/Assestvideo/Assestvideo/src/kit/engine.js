// AnimationKit public playback entry + deterministic sequencer.
// Every result is a pure function of its inputs and time, so seek(t) == play-through(t).
import { CHARACTERS, RIG_IDS, lerpPose, CONTROLS, PALETTE } from './characters.js';
import { ACTIONS, ACTION_IDS, resolveInputs, SILENT_FIXTURE, STANCE, VISEMES } from './actions.js';
import { buildCharacter, blinkAt, blinkEvents } from './rig.js';
import { drawList } from './render.js';
import { DEG, FPS, clamp, easeInOut } from './core.js';

export { CHARACTERS, RIG_IDS, ACTIONS, ACTION_IDS, SILENT_FIXTURE, STANCE, VISEMES, CONTROLS, PALETTE, buildCharacter, blinkAt, blinkEvents };

export const SCENE_SPACE = {
  w: 1920, h: 1080, fps: FPS,
  doc: 'Scene px: origin top-left, x → right, y ↓, 1920×1080 reference composition. Root (x, y) is the ground point between the feet; scale multiplies character units.',
};

export function actionInfo(rig, actionId, inputs) {
  const ch = CHARACTERS[rig], a = ACTIONS[actionId], inp = resolveInputs(actionId, inputs);
  const frames = a.frames(ch, inp);
  return {
    id: a.id, label: a.label, mode: a.mode, frames, duration: frames / FPS, entry: a.entry, exit: a.exit,
    inputs: a.inputs, events: a.events ? a.events(ch, inp) : [],
    stride: a.stride ? a.stride(ch) : undefined, speed: a.speed ? a.speed(ch) : undefined,
  };
}

/**
 * PUBLIC PLAYBACK ENTRY (pure).
 * opts = { rig:'pico'|'plum', action, time (s, playback clock), speed=1, facing=0 (deg),
 *          x=960, y=900 (scene px root), scale=1, inputs:{...action-specific}, loop=true }
 */
export function evaluate(opts) {
  const rig = opts.rig || 'pico', ch = CHARACTERS[rig], a = ACTIONS[opts.action || 'idle'];
  const inputs = resolveInputs(a.id, opts.inputs);
  const speed = opts.speed ?? 1;
  const place = { x: opts.x ?? 960, y: opts.y ?? 900, s: opts.scale ?? 1 };
  const frames = a.frames(ch, inputs), dur = frames / FPS;
  const raw = (opts.time ?? 0) * speed;
  const looping = a.mode === 'loop' && opts.loop !== false;
  const local = looping ? ((raw % dur) + dur) % dur : clamp(raw, 0, dur);
  const c = { ch, rig, facing: opts.facing ?? 0, place, inputs };
  const pose = a.pose(local, c);
  let x = place.x;
  if (a.rootDz) x += a.rootDz(looping ? Math.max(0, raw) : local, ch, inputs) * Math.sin(pose.yaw * DEG) * place.s;
  return { rig, ch, action: a.id, pose, place: { ...place, x }, local, raw, duration: dur, frames, inputs, events: a.events ? a.events(ch, inputs) : [] };
}

/** Evaluate + draw one character on a Canvas 2D context (transparent background untouched). */
export function drawCharacter(ctx, opts) {
  const ev = evaluate(opts);
  const out = buildCharacter(ev.ch, ev.pose, ev.place, { time: opts.abs ?? ev.raw, shadow: opts.shadow });
  drawList(ctx, out.list);
  return { ...ev, ...out };
}

// ---------- sequencer: switch actions from the current pose (no root teleport, no flips) ----------
/** seq = { rig, x, y, scale, facing, clips:[{ action, start (s), inputs, blend=0.3 }], end } */
export function evaluateSequence(seq, T) {
  const ch = CHARACTERS[seq.rig], s = seq.scale ?? 1, y = seq.y ?? 900;
  let facing = seq.facing ?? 0, rootX = seq.x ?? 960, prev = null;
  for (let i = 0; i < seq.clips.length; i++) {
    const cl = seq.clips[i], a = ACTIONS[cl.action], inputs = resolveInputs(cl.action, cl.inputs);
    const next = seq.clips[i + 1], dur = a.frames(ch, inputs) / FPS;
    const c = { ch, rig: seq.rig, facing, place: { x: rootX, y, s }, inputs };
    const at = (lt) => {
      const local = a.mode === 'loop' ? ((lt % dur) + dur) % dur : clamp(lt, 0, dur);
      const pose = a.pose(local, c);
      const x = a.rootDz ? rootX + a.rootDz(Math.max(0, lt), ch, inputs) * Math.sin(pose.yaw * DEG) * s : rootX;
      return { pose, x, local };
    };
    if (!next || T < next.start) {
      const lt = Math.max(0, T - cl.start), cur = at(lt), blend = cl.blend ?? 0.3;
      let pose = cur.pose;
      if (prev && lt < blend) pose = lerpPose(prev.pose, cur.pose, easeInOut(lt / blend));
      return { rig: seq.rig, ch, pose, place: { x: cur.x, y, s }, clipIndex: i, action: cl.action, local: cur.local, duration: dur };
    }
    const end = at(next.start - cl.start); // exit state at the switch, frozen as blend source
    prev = { pose: end.pose };
    facing = end.pose.yaw;
    rootX = end.x;
  }
  return null;
}
export function sequenceEvents(seq) {
  const ch = CHARACTERS[seq.rig], out = [];
  seq.clips.forEach((cl, i) => {
    const a = ACTIONS[cl.action], inputs = resolveInputs(cl.action, cl.inputs);
    const next = seq.clips[i + 1], until = next ? next.start : seq.end ?? cl.start + a.frames(ch, inputs) / FPS;
    const dur = a.frames(ch, inputs) / FPS, evs = a.events ? a.events(ch, inputs) : [];
    out.push({ t: cl.start, name: `clip:${cl.action}`, rig: seq.rig, kind: 'clip' });
    const reps = a.mode === 'loop' ? Math.ceil((until - cl.start) / dur) : 1;
    for (let r = 0; r < reps; r++) for (const e of evs) {
      const t = cl.start + r * dur + e.t;
      if (t <= until + 1e-6) out.push({ t, name: e.name, rig: seq.rig, action: cl.action, kind: 'event' });
    }
  });
  return out.sort((p, q) => p.t - q.t);
}
export function renderSequence(seq, T, opts = {}) {
  const ev = evaluateSequence(seq, T);
  return { ...ev, ...buildCharacter(ev.ch, ev.pose, ev.place, { time: T, shadow: opts.shadow }) };
}

// ---------- review fixtures ----------
function chain(rig, items, base) {
  const ch = CHARACTERS[rig];
  let t = 0;
  const clips = items.map((it) => {
    const inp = resolveInputs(it.action, it.inputs);
    const len = it.len ?? ACTIONS[it.action].frames(ch, inp) / FPS;
    const c = { action: it.action, start: +t.toFixed(4), inputs: it.inputs || {}, blend: it.blend };
    t += len;
    return c;
  });
  return { ...base, rig, clips, end: +t.toFixed(4) };
}
export function testSequences(rig) {
  const ch = CHARACTERS[rig], Tw = ch.style.walkFrames / FPS, G = 880;
  const A = { x: 1460, y: 380 }, B = { x: 520, y: 520 };
  return {
    'idle-point-idle': chain(rig, [{ action: 'idle', len: 1.5 }, { action: 'point', inputs: { target: A, hold: 1.0 } }, { action: 'idle', len: 1.6 }], { title: 'idle → point → idle', x: 900, y: G, facing: 20 }),
    'listen-explain': chain(rig, [{ action: 'listen', inputs: { speaker: { x: 1500, y: 560 }, acks: [0.9, 2.1], hold: 3.0 } }, { action: 'explain', inputs: { visemes: 'fixture', emphasis: [0.9], gaze: { x: 1500, y: 560 }, duration: 3.0 } }, { action: 'idle', len: 1 }], { title: 'listen → explain', x: 900, y: G, facing: 30 }),
    'walk-3-joins': chain(rig, [{ action: 'walk', inputs: { travel: 'translate' }, len: 4 * Tw, blend: 0.2 }, { action: 'idle', len: 1.2 }], { title: 'walk ×4 cycles (3 joins), root advanced by stride', x: 380, y: G, facing: 80, floor: true }),
    'turn-both-ways': chain(rig, [{ action: 'idle', len: 0.6 }, { action: 'turn', inputs: { to: -75 } }, { action: 'idle', len: 0.9 }, { action: 'turn', inputs: { to: 75, via: 'back' } }, { action: 'idle', len: 0.9 }], { title: 'turn R→L via front, L→R via back', x: 960, y: G, facing: 75 }),
    'point-two-targets': chain(rig, [{ action: 'idle', len: 0.6 }, { action: 'point', inputs: { target: A, hold: 0.5 } }, { action: 'idle', len: 0.5 }, { action: 'point', inputs: { target: B, hold: 1.5 } }, { action: 'idle', len: 0.8 }], { title: 'point: two targets, short & long hold', x: 960, y: G, facing: 0, targets: [A, B] }),
    'think-short-long': chain(rig, [{ action: 'idle', len: 0.5 }, { action: 'think', inputs: { hold: 0.4 } }, { action: 'idle', len: 0.7 }, { action: 'think', inputs: { hold: 2.0 } }, { action: 'idle', len: 0.8 }], { title: 'think: short & long hold', x: 960, y: G, facing: 25 }),
    'surprise-mild-strong': chain(rig, [{ action: 'idle', len: 0.6 }, { action: 'surprise', inputs: { intensity: 0.3, source: { x: 1500, y: 600 } } }, { action: 'idle', len: 0.8 }, { action: 'surprise', inputs: { intensity: 1, source: { x: 1500, y: 600 } } }, { action: 'idle', len: 1 }], { title: 'surprise: mild 0.3 vs strong 1.0', x: 960, y: G, facing: 30 }),
    'explain-silent-vs-cued': chain(rig, [{ action: 'explain', inputs: { visemes: 'none', emphasis: [], duration: 2.0 } }, { action: 'explain', inputs: { visemes: 'fixture', emphasis: [0.9], duration: 3.0 } }], { title: 'explain: no cues (beak rests) → silent fixture cues', x: 960, y: G, facing: 15 }),
  };
}
/** both actors together: Pico explains while Plum listens, then they trade turns */
export function duoSequences() {
  const fx = SILENT_FIXTURE.visemes;
  const pico = chain('pico', [{ action: 'explain', inputs: { visemes: fx, emphasis: [0.9], gaze: { x: 1240, y: 650 }, duration: 3.0 } }, { action: 'listen', inputs: { speaker: { x: 1240, y: 650 }, acks: [1.2], hold: 3.2 } }], { x: 700, y: 880, facing: 40 });
  const plum = chain('plum', [{ action: 'listen', inputs: { speaker: { x: 700, y: 620 }, acks: [1.0, 2.2], hold: 3.0 } }, { action: 'explain', inputs: { visemes: fx, emphasis: [1.18], gaze: { x: 700, y: 620 }, duration: 3.2 } }], { x: 1240, y: 880, facing: -40 });
  return { pico, plum, end: 6.2 };
}

// ---------- scene kit (environments, props, effects, compositor) — same public entry as the rigs ----------
export * from './scene.js';

// ---------- Animações reutilizáveis (six reusable motions + shot configs) — same public entry ----------
export * from './motions.js';
export * from './motion_examples.js';
