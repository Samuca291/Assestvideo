// AnimationKit scene kit — the four movable PROPS (editable sources).
// Prop-local space: units = character units (1 unit ≈ 1 px at scale 1), origin (0,0) = floor anchor (or the grip for
// the magnifier), x → right, y ↓. Each prop is an ordered list of named parts; `{ slot }` entries mark where a
// caller's content / contained items are composited (board content, items inside the box, items on the bench).
import { M, DEG, clamp } from './core.js';
import { rr, arcPts } from './draw.js';

const shadeClip = (p, part, clipPath, pts, col, a) => p.clip(part + '.clip', clipPath).poly(part, pts, col, a).end();

export const PROPS = {
  workbench: {
    id: 'workbench', name: 'Demonstration table', source: 'src/kit/props.js#workbench',
    bounds: { x: [-292, 292], y: [-126, 12] },
    anchors: {
      floor: { x: 0, y: 0, doc: 'placement origin: centre of the feet on the ground line' },
      surface: { x0: -250, x1: 250, y: -114, doc: 'usable tabletop span; an item anchored here rests ON the top face' },
      occlusionTop: { y: -124, doc: 'a character standing behind is visible above this line; the panel covers the lower body' },
    },
    states: {}, defaults: {},
    parts: [
      { id: 'legs', build(p) {
        p.ellipse('shadow', 0, 3, 300, 10, '#050830', 0.35);
        p.rrect('stretcher', -232, -42, 464, 12, 6, '#16227F');
        for (const s of [-1, 1]) p.rrect('leg', s * 234 - 13, -98, 26, 98, 6, '#1B2A9E').rect('leg.shade', s * 234 + 3, -98, 10, 92, '#131D7A', 0.7).rrect('foot', s * 234 - 28, -10, 56, 12, 6, '#0E1658');
      } },
      { id: 'panel', build(p) {
        const body = () => rr(p.P(), -252, -96, 504, 80, 10);
        p.fill('panel', body(), '#2A3FD0');
        shadeClip(p, 'panel.shade', body(), [[96, -96], [252, -96], [252, -16], [56, -16]], '#1C2CA8', 0.6);
        p.rrect('panel.inset', -236, -84, 320, 40, 8, '#233ACB').rrect('stripe', -236, -34, 472, 6, 3, '#22D7DA', 0.9);
        p.circle('dial', -200, -64, 14, '#8CAAF7').circle('dial.in', -200, -64, 7, '#243CDB').circle('led', -166, -64, 6, '#FFD244').circle('led', -146, -64, 6, '#ED4BA4');
        for (let i = 0; i < 4; i++) p.rrect('vent', 130 + i * 24, -82, 12, 36, 6, '#131D7A');
      } },
      { id: 'top', build(p) {
        p.round('top.face', [[-264, -126], [264, -126], [284, -106], [-284, -106]], 0.18, '#A9C0FB');
        p.poly('top.face.shade', [[140, -126], [262, -126], [280, -108], [164, -108]], '#8CAAF7', 0.7);
        p.rrect('top.edge', -284, -110, 568, 22, 9, '#5C78F0').rrect('top.edge.hi', -278, -110, 556, 4, 2, '#D6E1FF', 0.85);
        shadeClip(p, 'top.edge.shade', rr(p.P(), -284, -110, 568, 22, 9), [[150, -110], [284, -110], [284, -88], [130, -88]], '#3F58D6', 0.65);
      } },
      { slot: 'surface' },
    ],
  },

  display_board: {
    id: 'display_board', name: 'Presentation board', source: 'src/kit/props.js#display_board',
    bounds: { x: [-236, 236], y: [-474, 10] },
    anchors: {
      floor: { x: 0, y: 0, doc: 'placement origin between the stand feet' },
      content: { x: -192, y: -432, w: 384, h: 234, doc: 'content rectangle (prop-local). Content items use content coords 0..384 × 0..234 and inherit the board matrix' },
      center: { x: 0, y: -315, doc: 'centre of the writing surface (handy focus_ring target)' },
    },
    states: {}, defaults: {},
    parts: [
      { id: 'stand', build(p) {
        p.ellipse('shadow', 0, 3, 226, 9, '#050830', 0.32);
        p.capsule('leg.back', 0, -200, 0, -16, 7, '#1E1250').capsule('leg', -150, -180, -198, -8, 8, '#2B1B6B').capsule('leg', 150, -180, 198, -8, 8, '#2B1B6B').capsule('crossbar', -178, -80, 178, -80, 6, '#3A2692');
        p.rrect('foot', -220, -13, 44, 15, 6, '#FF851D').rrect('foot', 176, -13, 44, 15, 6, '#FF851D');
      } },
      { id: 'frame', build(p) {
        const f = () => rr(p.P(), -232, -472, 464, 314, 20);
        p.fill('frame', f(), '#6535A8');
        shadeClip(p, 'frame.shade', f(), [[232, -472], [232, -158], [-232, -158], [-160, -190], [200, -190], [200, -440]], '#4B2485', 0.75);
        for (const [x, y] of [[-218, -458], [218, -458], [-218, -172], [218, -172]]) p.circle('bolt', x, y, 6, '#FFD244');
        p.rrect('tray', -184, -164, 368, 17, 6, '#3A1C6E').capsule('marker', -70, -168, -22, -168, 5, '#ED4BA4').rrect('eraser', 36, -177, 48, 13, 4, '#22D7DA');
      } },
      { id: 'surface', build(p) {
        const s = () => rr(p.P(), -210, -450, 420, 270, 8);
        p.fill('surface', s(), '#EEF3FF');
        p.clip('surface.clip', s()).poly('surface.shade', [[210, -340], [210, -180], [-40, -180]], '#D3DDFA', 0.7).poly('surface.glare', [[-210, -330], [-90, -450], [-50, -450], [-210, -290]], '#FFFFFF', 0.7).end();
      } },
      { slot: 'content' },
    ],
  },

  storage_box: {
    id: 'storage_box', name: 'Openable storage box', source: 'src/kit/props.js#storage_box',
    bounds: { x: [-136, 136], y: [-132, 10] },
    anchors: {
      floor: { x: 0, y: 0, doc: 'placement origin: centre of the base' },
      lidPivot: { x: -126, y: -80, doc: 'hinge the lid rotates around (screen plane); angle = -105° × open' },
      interior: { x: 0, y: -24, doc: 'interior placement point; contained items draw between back and front rim' },
      rimTop: { y: -86, doc: 'top of the front rim: contained art below this line is hidden' },
    },
    states: { open: { min: 0, max: 1, default: 0, doc: '0 = closed, 1 = open (values up to 1.08 are accepted for overshoot)' } },
    defaults: { open: 0 }, lidMaxDeg: 105,
    parts: [
      { id: 'back', build(p) {
        p.ellipse('shadow', 0, 3, 146, 8, '#050830', 0.32);
        p.rrect('back.wall', -119, -118, 238, 112, 10, { g: 'lin', x1: 0, y1: -118, x2: 0, y2: -30, stops: [[0, '#3B1E86'], [1, '#170A40']] }).rrect('back.rim', -119, -118, 238, 10, 5, '#5B3CC6');
      } },
      { slot: 'interior' },
      { id: 'front', build(p) {
        const f = () => rr(p.P(), -126, -86, 252, 86, 12);
        p.fill('front', f(), '#FF851D');
        shadeClip(p, 'front.shade', f(), [[60, -86], [126, -86], [126, 0], [-126, 0], [-126, -20], [30, -20]], '#D9650F', 0.7);
        p.rrect('rim', -126, -86, 252, 18, 9, '#FFAA4D').rect('plank', -120, -45, 240, 3, '#C55A0C', 0.6);
        p.rrect('bracket', -126, -30, 26, 30, 7, '#B44E0A').rrect('bracket', 100, -30, 26, 30, 7, '#B44E0A').rrect('latch.plate', -17, -64, 34, 28, 7, '#FFD244').circle('latch.key', 0, -50, 5, '#B44E0A');
      } },
      { id: 'lid', matrix: (st, def) => { const a = def.anchors.lidPivot; return M.t(M.r(M.t(M.id(), a.x, a.y), lidAngle(st.open, def.lidMaxDeg) * DEG), -a.x, -a.y); },
        build(p) {
          p.round('lid.top', [[-110, -130], [110, -130], [132, -106], [-132, -106]], 0.2, '#FFC878');
          const l = () => rr(p.P(), -132, -110, 264, 34, 10);
          p.fill('lid.lip', l(), '#FF9A3C');
          shadeClip(p, 'lid.lip.shade', l(), [[70, -110], [132, -110], [132, -76], [50, -76]], '#E0740F', 0.65);
          p.rrect('lid.hi', -126, -110, 252, 5, 2, '#FFE3B0', 0.85).rrect('latch.tongue', -12, -84, 24, 22, 6, '#FFD244').circle('hinge', -126, -80, 9, '#B44E0A');
        } },
    ],
  },

  magnifier: {
    id: 'magnifier', name: 'Handheld magnifying glass', source: 'src/kit/props.js#magnifier',
    bounds: { x: [-48, 48], y: [-148, 50] },
    anchors: {
      grip: { x: 0, y: 0, doc: 'placement origin on the handle: attach to a wing control (wingTipL/R) or position on the bench' },
      lens: { x: 0, y: -100, r: 37.5, doc: 'centre and radius of the translucent lens' },
      butt: { x: 0, y: 49 },
    },
    // ready-made placements (relative to the parent anchor, in the parent prop's units)
    presets: {
      rest: { dx: 0, dy: -19.57, rot: 74.68, doc: 'lying on a surface: lens rim and handle end both touch the surface line' },
      stow: { dx: -56.5, dy: -36.6, rot: 80, doc: 'inside storage_box (relative to its interior anchor): only the lens arc shows above the rim; fully covered by the closed lid' },
    },
    states: {}, defaults: {},
    parts: [
      { id: 'handle', build(p) {
        p.capsule('handle', 0, -50, 0, 40, 9, '#ED4BA4').capsule('handle.shade', 4.2, -46, 4.2, 38, 3.2, '#C23488', 0.85).capsule('butt', 0, 35, 0, 40, 9, '#FFD244');
        const f = () => rr(p.P(), -12, -61, 24, 17, 5);
        p.fill('ferrule', f(), '#FFD244'); shadeClip(p, 'ferrule.shade', f(), [[2, -61], [12, -61], [12, -44], [2, -44]], '#F2A21E', 0.8);
      } },
      { id: 'frame', build(p) {
        p.ring('frame', 0, -100, 46, 37, '#FFD244');
        p.ribbon('frame.shade', arcPts(0, -100, 41.5, -25, 115, 16), new Array(17).fill(0).map((_, i) => 4.4 * Math.sin((Math.PI * (i + 0.5)) / 17.5)), '#F2A21E', 0.9);
      } },
      { id: 'lens', build(p) {
        p.circle('lens', 0, -100, 37.5, '#BDF3F5', 0.15);
        p.ribbon('lens.highlight', arcPts(0, -100, 27, 185, 262, 10), [1, 2.4, 3.2, 3.6, 3.8, 3.8, 3.6, 3.2, 2.6, 1.8, 1], '#FFFFFF', 0.62).ellipse('lens.glint', 17, -82, 5, 3, '#FFFFFF', 0.5, -0.7);
      } },
    ],
  },
};
export const PROP_IDS = Object.keys(PROPS);

/** Lid rotation in degrees for an opening amount (0 closed → 1 open). Negative = counter-clockwise on screen. */
export function lidAngle(open, maxDeg = 105) { return -maxDeg * clamp(open ?? 0, 0, 1.08); }

/** Board content samples (content coords 0..384 × 0..234). Callers pass their own list of the same item kinds. */
export const BOARD_CONTENT = {
  none: [],
  lens: [
    { k: 'text', text: 'How a lens bends light', x: 192, y: 34, size: 23, weight: 800, fill: '#180A59', align: 'center' },
    { k: 'ellipse', x: 192, y: 128, rx: 16, ry: 62, fill: '#33B9D7' },
    { k: 'line', x1: 24, y1: 88, x2: 192, y2: 88, w: 5, fill: '#FF851D' }, { k: 'line', x1: 192, y1: 88, x2: 356, y2: 150, w: 5, fill: '#FF851D' },
    { k: 'line', x1: 24, y1: 168, x2: 192, y2: 168, w: 5, fill: '#ED4BA4' }, { k: 'line', x1: 192, y1: 168, x2: 356, y2: 106, w: 5, fill: '#ED4BA4' },
    { k: 'circle', x: 290, y: 128, r: 9, fill: '#FFD244' },
    { k: 'text', text: 'focus', x: 290, y: 214, size: 18, weight: 700, fill: '#243CDB', align: 'center' },
  ],
  orbit: [
    { k: 'text', text: 'One year = one orbit', x: 192, y: 34, size: 23, weight: 800, fill: '#180A59', align: 'center' },
    { k: 'ring', x: 192, y: 134, r: 80, w: 4, fill: '#8CAAF7' },
    { k: 'circle', x: 192, y: 134, r: 26, fill: '#FF851D' }, { k: 'circle', x: 192, y: 134, r: 15, fill: '#FFD244' },
    { k: 'circle', x: 272, y: 134, r: 13, fill: '#22D7DA' }, { k: 'circle', x: 135, y: 77, r: 6, fill: '#ED4BA4' },
    { k: 'rect', x: 24, y: 196, w: 110, h: 12, r: 6, fill: '#6535A8' }, { k: 'rect', x: 250, y: 196, w: 110, h: 12, r: 6, fill: '#243CDB' },
  ],
  corners: [ // alignment fixture: marks exactly on the four corners of the content rectangle
    { k: 'rect', x: 0, y: 0, w: 26, h: 26, r: 0, fill: '#ED4BA4' }, { k: 'rect', x: 358, y: 0, w: 26, h: 26, r: 0, fill: '#22D7DA' },
    { k: 'rect', x: 0, y: 208, w: 26, h: 26, r: 0, fill: '#FFD244' }, { k: 'rect', x: 358, y: 208, w: 26, h: 26, r: 0, fill: '#243CDB' },
    { k: 'text', text: '384 × 234', x: 192, y: 126, size: 30, weight: 800, fill: '#180A59', align: 'center' },
  ],
};
/** Draw caller content into a pen whose matrix already maps content coords → output. */
export function drawContent(p, items) {
  for (const it of items || []) {
    if (it.k === 'text') p.text('content.text', it.text, it.x, it.y, it);
    else if (it.k === 'rect') p.rrect('content', it.x, it.y, it.w, it.h, it.r || 0, it.fill, it.alpha);
    else if (it.k === 'circle') p.circle('content', it.x, it.y, it.r, it.fill, it.alpha);
    else if (it.k === 'ellipse') p.ellipse('content', it.x, it.y, it.rx, it.ry, it.fill, it.alpha);
    else if (it.k === 'ring') p.ring('content', it.x, it.y, it.r + it.w / 2, it.r - it.w / 2, it.fill, it.alpha);
    else if (it.k === 'line') p.capsule('content', it.x1, it.y1, it.x2, it.y2, (it.w || 4) / 2, it.fill, it.alpha);
    else if (it.k === 'poly') p.poly('content', it.pts, it.fill, it.alpha);
  }
}
