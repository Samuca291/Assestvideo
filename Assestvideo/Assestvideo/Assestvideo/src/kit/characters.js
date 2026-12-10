// AnimationKit — character sources (editable artwork parameters).
// Units: character-local units (≈ px at scale 1 on a 1920×1080 composition).
// Local space: x → screen right in the bind (front) pose, y ↓, root (0,0) on the ground between the feet.
// Azimuths are measured from the beak (0°) toward the character's LEFT side (+). The character's left
// side is on screen-right in the front view. Asymmetric markings are bound to anatomical sides.

export const PALETTE = {
  deepNavy: '#09134B', deepViolet: '#180A59', royal: '#243CDB', purple: '#6535A8',
  teal: '#22D7DA', cyan: '#33B9D7', orange: '#FF851D', pink: '#ED4BA4', yellow: '#FFD244', lightBlue: '#8CAAF7',
};

export const CHARACTERS = {
  pico: {
    id: 'pico', name: 'Pico', role: 'lead',
    blurb: 'Lead explainer. Tall egg body, three-tuft crest, long straight beak, long tapered pointer wings. Asymmetric mark: pink band on the LEFT wing.',
    colors: {
      body: '#22C8D6', shade: '#1592B4', belly: '#C8F7F1', lid: '#1BB3C7', highlight: '#FFFFFF',
      beakTop: '#FFD244', beakBot: '#FFAA2C', mouth: '#2B0E44',
      crest: '#ED4BA4', crestBack: '#C23488',
      wing: '#1CB2C9', wingShade: '#127E9F', wingTip: '#0F6E93', mark: '#ED4BA4', tail: '#1597B6',
      leg: '#FF8F2A', eyeWhite: '#FBFDFF', pupil: '#0B1240', blush: '#FF6FB5', brow: '#0C5F80',
    },
    body: { cy: -118, w: 58, d: 68, h: 82, egg: 0.12, chest: 9, shadeOffset: [-9, -8] },
    belly: { y: 16, rx: 34, ry: 50 },
    hip: { y: -46, w: 17 },
    neck: { y: -190, rx: 30, ry: 17 },
    head: { r: 61, cy: -230 },
    eyes: { az: 30, y: -5, rx: 15.5, ry: 19.5, pupil: 9, lid: 0.06, browGap: 8, browLen: 10, browW: 3.1 },
    blush: { az: 54, y: 17, rx: 8.5, ry: 5 },
    beak: { y: 11, w: 13, hTop: 9.5, hBot: 6, len: 36, drop: 2.5, ridge: 0.55, lowLen: 0.84, maxOpen: 24 },
    wing: { y: -152, az: 100, len: 82, w: 14.5, profile: [0.74, 1.15, -1.5], rest: { e: 9, a: -8 } },
    leg: { w: 4.2, toe: 15, toeW: 3.5, ankle: 4 },
    tail: { y: -66, len: 42, w0: 12, w1: 21, lift: 26 },
    crest: { type: 'tufts', tufts: [[13, 30, 10.5, 6], [-2, 38, 12, 26], [-17, 29, 10, 48]] },
    marks: [{ kind: 'wingBand', side: 'L', from: 0.55, to: 0.69 }],
    style: {
      idleFrames: 210, walkFrames: 56, stepLen: 58, turnFrames: 30,
      bob: 4, waddle: 1.5, sway: 2, headBob: 2.6, wingSwing: 14, gesture: 1.0, reach: 1.0, lean: 3,
    },
  },
  plum: {
    id: 'plum', name: 'Plum', role: 'supporting',
    blurb: 'Supporting listener. Wide dumpling body, low merged head, short hooked beak, one curly antenna feather, short paddle wings. Asymmetric mark: yellow patch around the RIGHT eye; the curl leans to the right.',
    colors: {
      body: '#5B3CC6', shade: '#3A2692', belly: '#FF8A2A', lid: '#4E32B4', highlight: '#FFFFFF',
      beakTop: '#FFD244', beakBot: '#F2A21E', mouth: '#2B0E44',
      crest: '#FF8A2A', crestBack: '#E06A12',
      wing: '#4E30B6', wingShade: '#34208A', wingTip: '#FF8A2A', mark: '#FFD244', tail: '#432AA4',
      leg: '#FF9A3C', eyeWhite: '#FBFDFF', pupil: '#120B33', blush: '#FF7AA8', brow: '#24166A',
    },
    body: { cy: -96, w: 76, d: 70, h: 64, egg: 0.08, chest: 6, shadeOffset: [-10, -8] },
    belly: { y: 8, rx: 50, ry: 46 },
    hip: { y: -40, w: 24 },
    neck: { y: -150, rx: 34, ry: 18 },
    head: { r: 57, cy: -176 },
    eyes: { az: 33, y: -3, rx: 17.5, ry: 20.5, pupil: 10.5, lid: 0.22, browGap: 8, browLen: 11, browW: 3.4 },
    blush: { az: 58, y: 18, rx: 9, ry: 5.5 },
    beak: { y: 13, w: 15, hTop: 13, hBot: 9, len: 21, drop: 8, ridge: 0.85, lowLen: 0.7, maxOpen: 30 },
    wing: { y: -112, az: 100, len: 58, w: 20, profile: [0.8, 0.9, -1.2], rest: { e: 15, a: -6 } },
    leg: { w: 5.2, toe: 17, toeW: 4.3, ankle: 4.5 },
    tail: { y: -58, len: 26, w0: 17, w1: 25, lift: 40 },
    crest: { type: 'curl', az: -45, len: 58, w: 4.6 },
    marks: [{ kind: 'eyePatch', side: 'R', pad: 7 }],
    style: {
      idleFrames: 240, walkFrames: 48, stepLen: 40, turnFrames: 34,
      bob: 3, waddle: 5, sway: 4.5, headBob: 1.6, wingSwing: 9, gesture: 0.8, reach: 0.85, lean: 2,
    },
  },
};

export const RIG_IDS = Object.keys(CHARACTERS);

/** Shared control names (identical for both rigs). */
export const CONTROLS = {
  root: 'placement x/y/scale (scene px) — on the ground between the feet',
  yaw: 'body facing in degrees (0 front, +90 faces screen-right, -90 faces screen-left, 180 back)',
  headYaw: 'head yaw offset from the body (deg)', footYaw: 'feet yaw offset from the body (deg)',
  torso: 'tx, ty (units), lean (deg, + clockwise), squash (vertical scale, volume preserved)',
  head: 'hx, hy (units), tilt (roll deg), nod (pitch deg, + looks down)',
  gaze: 'gx, gy in -1..1 (screen-space pupil direction)',
  eyelids: 'lidL/lidR upper closure 0..1, lowL/lowR lower lid 0..1, lidTilt deg (+ worried), blink weight 0..1',
  brows: 'browL/browR raise (units), browTilt deg', eyes: 'eye (scale), pupil (scale)',
  beak: 'open 0..1, wide -1..1 (viseme corner spread)',
  wings: 'wLe/wLa/wLb and wRe/wRa/wRb: elevation from hanging (deg), azimuth (0 out, +90 forward), bend (deg)',
  feet: 'fLz/fRz forward offset, fLy/fRy lift, fLp/fRp toe pitch (deg)',
  extras: 'tail (lift deg), crest (raise 0..1)',
};

/** Bind/rest pose for a rig at a facing. All actions start from this object. */
export function restPose(ch, facing = 0) {
  return {
    yaw: facing, headYaw: 0, footYaw: 0,
    tx: 0, ty: 0, lean: 0, squash: 1,
    hx: 0, hy: 0, tilt: 0, nod: 0,
    gx: 0, gy: 0,
    lidL: 0, lidR: 0, lowL: 0, lowR: 0, lidTilt: 0, blink: 1,
    browL: 0, browR: 0, browTilt: 0,
    eye: 1, pupil: 1,
    open: 0, wide: 0,
    wLe: ch.wing.rest.e, wLa: ch.wing.rest.a, wLb: 0,
    wRe: ch.wing.rest.e, wRa: ch.wing.rest.a, wRb: 0,
    fLz: 0, fLy: 0, fLp: 0, fRz: 0, fRy: 0, fRp: 0,
    tail: 0, crest: 0,
  };
}

export function lerpPose(a, b, t) {
  const o = {};
  for (const k in a) o[k] = typeof a[k] === 'number' && typeof b[k] === 'number' ? a[k] + (b[k] - a[k]) * t : (t < 0.5 ? a[k] : b[k]);
  return o;
}
