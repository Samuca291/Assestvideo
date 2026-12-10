// Model sheets and review contact sheets as renderer-agnostic scenes (Canvas or SVG).
import { CHARACTERS, restPose } from './characters.js';
import { ACTIONS, resolveInputs } from './actions.js';
import { buildCharacter } from './rig.js';
import { FPS } from './core.js';

const INK = '#EAF0FF', DIM = '#8CAAF7';

export function expressionPose(ch, name, facing = 20) {
  const P = restPose(ch, facing);
  const set = (o) => Object.assign(P, o);
  if (name === 'happy') set({ lowL: 0.62, lowR: 0.62, open: 0.32, wide: 0.45, browL: 3, browR: 3, tilt: 6, wLe: ch.wing.rest.e + 26, wRe: ch.wing.rest.e + 26, wLa: 10, wRa: 10, squash: 1.02 });
  if (name === 'confused') set({ tilt: -10, browL: 6, browR: -2, gx: 0.5, gy: -0.45, wide: -0.45, open: 0.06, headYaw: 10, wRe: 128, wRa: 118, wRb: 28, lowL: 0.15, lowR: 0.15 });
  if (name === 'surprised') set({ eye: 1.3, pupil: 0.65, browL: 7, browR: 7, open: 0.62, wLe: 72, wRe: 78, wLa: 12, wRa: 12, crest: 1, squash: 1.08, hy: -6, nod: -6, blink: 0 });
  if (name === 'worried') set({ lidTilt: 15, browTilt: 15, browL: 2, browR: 2, gx: -0.3, gy: 0.45, open: 0.1, wide: -0.45, wLe: 6, wRe: 6, wLa: 40, wRa: 40, squash: 0.97, hy: 4, nod: 6, lidL: 0.12, lidR: 0.12 });
  return P;
}
function actionPose(ch, id, t, facing, place, inputs = {}) {
  const inp = resolveInputs(id, inputs);
  return ACTIONS[id].pose(t, { ch, rig: ch.id, facing, place, inputs: inp });
}
const char = (ch, pose, x, y, s, time = 999, crisp = true) => ({ k: 'list', list: buildCharacter(ch, pose, { x, y, s }, { time, crisp }).list });
const label = (text, x, y, size = 20, fill = INK, align = 'center', weight = 600) => ({ k: 'text', text, x, y, size, fill, align, weight });

/** Model sheet: 4 views, 4 expressions, walking + pointing poses, palette, rig pivots, size comparison. */
export function modelSheetScene(rigId) {
  const ch = CHARACTERS[rigId], other = CHARACTERS[rigId === 'pico' ? 'plum' : 'pico'];
  const items = [];
  items.push({ k: 'rect', x: 0, y: 0, w: 1920, h: 1080, fill: '#0E1758' });
  items.push({ k: 'rect', x: 40, y: 96, w: 1180, h: 452, r: 28, fill: '#15206E' });
  items.push({ k: 'rect', x: 40, y: 572, w: 1840, h: 476, r: 28, fill: '#15206E' });
  items.push({ k: 'rect', x: 1244, y: 96, w: 636, h: 452, r: 28, fill: '#15206E' });
  items.push(label(`${ch.name.toUpperCase()} — ${ch.role} · model sheet`, 48, 66, 40, '#FFFFFF', 'left', 800));
  items.push(label('AnimationKit · original character · rig-generated artwork (same parts as the playable rig)', 1872, 64, 18, DIM, 'right', 500));
  const G1 = 500, views = [['FRONT 0°', 0], ['THREE-QUARTER 40°', 40], ['SIDE 90°', 90], ['BACK 180°', 180]];
  views.forEach(([name, yaw], i) => {
    const x = 175 + i * 290;
    items.push({ k: 'line', x1: x - 120, y1: G1, x2: x + 120, y2: G1, stroke: '#3A4AB0', width: 2 });
    items.push(char(ch, restPose(ch, yaw), x, G1, 1));
    items.push(label(name, x, G1 + 34, 18));
  });
  // rig / pivots + size comparison
  const px = 1410, pyG = 500, s = 1;
  items.push(label('RIG PIVOTS · SIZE vs. ' + other.name.toUpperCase(), 1562, 136, 18));
  items.push({ k: 'line', x1: 1270, y1: pyG, x2: 1860, y2: pyG, stroke: '#3A4AB0', width: 2 });
  const rp = buildCharacter(ch, restPose(ch, 0), { x: px, y: pyG, s }, { time: 999, crisp: true });
  items.push({ k: 'list', list: rp.list });
  items.push(char(other, restPose(other, -30), 1700, pyG, 1));
  for (const [k, p] of Object.entries(rp.pivots)) {
    items.push({ k: 'circle', x: p[0], y: p[1], r: 6, fill: '#FFD244', stroke: '#09134B', width: 2 });
    const dy = k === 'root' ? 30 : k.startsWith('foot') ? 18 : 5, dx = k === 'root' ? 0 : k.endsWith('R') ? -12 : 12;
    items.push(label(k, p[0] + dx, p[1] + dy, 13, '#FFD244', k === 'root' ? 'center' : k.endsWith('R') ? 'right' : 'left', 600));
  }
  // expressions + walking + pointing
  const G2 = 980, ex = [['HAPPY', 'happy'], ['CONFUSED', 'confused'], ['SURPRISED', 'surprised'], ['WORRIED', 'worried']];
  ex.forEach(([name, key], i) => {
    const x = 170 + i * 260;
    items.push(char(ch, expressionPose(ch, key, 20), x, G2, 0.95));
    items.push(label(name, x, G2 + 36, 18));
  });
  const place = { x: 1260, y: G2, s: 0.95 };
  const Tw = ch.style.walkFrames / FPS;
  items.push(char(ch, actionPose(ch, 'walk', 0.09 * Tw, 75, place), 1200, G2, 0.95));
  items.push(char(ch, actionPose(ch, 'walk', 0.28 * Tw, 75, place), 1380, G2, 0.95));
  items.push(label('WALK · DOWN / PASSING', 1290, G2 + 36, 18));
  const tgt = { x: 1840, y: 660 };
  const pp = { x: 1610, y: G2, s: 0.95 };
  items.push(char(ch, actionPose(ch, 'point', 0.6, 20, pp, { target: tgt, hold: 1 }), pp.x, pp.y, 0.95));
  items.push({ k: 'circle', x: tgt.x, y: tgt.y, r: 12, stroke: '#FFD244', width: 3 });
  items.push(label('POINTING', 1640, G2 + 36, 18));
  // palette
  const sw = Object.entries(ch.colors).filter(([k]) => ['body', 'shade', 'belly', 'beakTop', 'crest', 'wing', 'wingTip', 'mark', 'leg', 'pupil'].includes(k));
  sw.forEach(([k, v], i) => {
    items.push({ k: 'rect', x: 1268 + i * 60, y: 520, w: 50, h: 18, r: 6, fill: v });
  });
  items.push(label(ch.blurb, 48, 1068 - 2, 15, DIM, 'left', 500));
  return { w: 1920, h: 1080, bg: '#0E1758', items };
}

/** Contact sheet of ≥16 rendered poses covering all eight actions (actual rig output). */
export function contactSheetScene(rigId, bg = '#121C63') {
  const ch = CHARACTERS[rigId], Tw = ch.style.walkFrames / FPS, Ti = ch.style.idleFrames / FPS, Tt = ch.style.turnFrames / FPS;
  const sur = (I) => ACTIONS.surprise.timing({ intensity: I });
  const S1 = sur(0.3), S2 = sur(1);
  const cells = [
    ['idle · breath in', 'idle', Ti * 0.25, 25], ['idle · breath out', 'idle', Ti * 0.75, 25],
    ['walk · contact L', 'walk', 0, 80], ['walk · down (weight)', 'walk', 0.09 * Tw, 80], ['walk · passing', 'walk', 0.28 * Tw, 80],
    ['walk · contact R', 'walk', 0.5 * Tw, 80], ['turn · 35%', 'turn', Tt * 0.35, 75, { to: -75 }], ['turn · 65%', 'turn', Tt * 0.65, 75, { to: -75 }],
    ['point · gather', 'point', 0.12, 15, { hold: 1 }], ['point · full extension', 'point', 0.3, 15, { hold: 1 }], ['point · release', 'point', 1.47, 15, { hold: 1 }],
    ['explain · emphasis peak', 'explain', 0.9, 20], ['explain · "AI" viseme', 'explain', 1.22, 20], ['listen · ack lowest', 'listen', 1.34, 30],
    ['think · hold', 'think', 1.0, 25], ['think · eyes return', 'think', 1.78, 25],
    ['surprise 0.3 · peak', 'surprise', S1.peak, 25, { intensity: 0.3 }], ['surprise 1.0 · peak', 'surprise', S2.peak, 25, { intensity: 1 }],
    ['surprise 1.0 · recovery', 'surprise', S2.peak + S2.hold + 0.12, 25, { intensity: 1 }], ['surprise 1.0 · settled', 'surprise', S2.total, 25, { intensity: 1 }],
  ];
  const items = [label(`${ch.name} — contact sheet (rendered rig frames, 60 FPS times)`, 24, 40, 26, '#FFFFFF', 'left', 800)];
  const cw = 384, chh = 252;
  cells.forEach(([name, id, t, facing, inputs], i) => {
    const cx = (i % 5) * cw, cy = 56 + Math.floor(i / 5) * chh;
    items.push({ k: 'rect', x: cx + 6, y: cy + 4, w: cw - 12, h: chh - 8, r: 14, fill: i % 2 ? '#18247A' : '#1B2A86' });
    const place = { x: cx + cw / 2, y: cy + chh - 42, s: 0.6 };
    items.push({ k: 'line', x1: cx + 30, y1: place.y, x2: cx + cw - 30, y2: place.y, stroke: '#3A4AB0', width: 2 });
    const pose = actionPose(ch, id, t, facing, place, inputs || {});
    items.push(char(ch, pose, place.x, place.y, place.s, t, false)); // actual animation frame (with depth crossfades)
    items.push(label(`${name}  (f${Math.round(t * FPS)})`, cx + cw / 2, cy + chh - 14, 15, INK));
  });
  return { w: 1920, h: 1080, bg, items };
}
