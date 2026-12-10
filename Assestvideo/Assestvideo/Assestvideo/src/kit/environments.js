// AnimationKit scene kit — the two layered ENVIRONMENTS (editable sources).
// World space = scene px of the 1920×1080 reference composition (origin top-left, x → right, y ↓), the same
// space the rigs use. All three layers of an environment share that origin. Each layer has a parallax factor:
// screen = (world − camera·parallax − C)·zoom + C, C = (960, 540). Art extends past the frame (see `art`) so the
// documented camera travel never exposes an edge. Layers are pure functions of time (subtle secondary motion).
import { TAU, DEG, hash01, lerp } from './core.js';
import { INVEST_ENVIRONMENTS, INVEST_ENV_IDS } from './invest_environments.js';

const SUN = [1340, 560];
const flask = (p, x, y, r, col, t, i) => {
  const lv = 0.25 + 0.06 * Math.sin(t * 1.3 + i);
  p.rrect('flask.neck', x - r * 0.26, y - r * 2.5, r * 0.52, r * 1.1, 4, '#8CAAF7', 0.55);
  p.circle('flask.glass', x, y - r, r, '#8CAAF7', 0.42);
  p.clip('flask.clip', p.P().ellipse(x, y - r, r - 3, r - 3)).rect('flask.liquid', x - r, y - r * (0.9 + lv), r * 2, r * 2, col).end();
  p.ellipse('flask.glint', x - r * 0.42, y - r * 1.35, r * 0.16, r * 0.3, '#FFFFFF', 0.6, -0.5);
};
const jar = (p, x, y, w, h, col, lid) => {
  p.rrect('jar.glass', x - w / 2, y - h, w, h, 8, '#8CAAF7', 0.4).rrect('jar.fill', x - w / 2 + 4, y - h * 0.62, w - 8, h * 0.62 - 4, 5, col);
  p.rrect('jar.lid', x - w / 2 - 3, y - h - 8, w + 6, 12, 4, lid);
};
const books = (p, x, y, cols) => { let cx = x; cols.forEach((c, i) => { const w = 18 + (i % 3) * 5, h = 62 + ((i * 7) % 4) * 9; p.rrect('book', cx, y - h, w, h, 3, c).rect('book.band', cx, y - h + 10, w, 5, '#FFFFFF', 0.35); cx += w + 2; }); };
const plant = (p, x, y, t, pot, leaf, leaf2) => {
  for (let i = 0; i < 5; i++) { const a = (-90 + (i - 2) * 26 + 3 * Math.sin(t * 0.9 + i)) * DEG, L = 46 + (i % 2) * 14; p.ellipse('leaf', x + Math.cos(a) * L * 0.55, y - 26 + Math.sin(a) * L * 0.55, L * 0.55, 9, i % 2 ? leaf2 : leaf, 1, a); }
  p.round('pot', [[x - 24, y - 30], [x + 24, y - 30], [x + 17, y], [x - 17, y]], 0.3, pot);
};
function cloud(p, x, y, s, col, a) {
  p.capsule('cloud', x - 90 * s, y, x + 90 * s, y, 22 * s, col, a).circle('cloud', x - 30 * s, y - 20 * s, 34 * s, col, a).circle('cloud', x + 28 * s, y - 14 * s, 26 * s, col, a);
}
function tree(p, x, y, top, s, t, i) {
  const sw = 7 * Math.sin(t * 0.8 + i);
  p.round('tree.trunk', [[x - 20 * s, y], [x + 22 * s, y], [x + 12 * s + sw * 0.3, top + 150 * s], [x - 12 * s + sw * 0.3, top + 150 * s]], 0.1, '#5B1F4A');
  p.capsule('tree.branch', x, top + 230 * s, x + 80 * s + sw * 0.5, top + 130 * s, 8 * s, '#5B1F4A');
  const c = [[0, 0, 170], [-130, 60, 120], [130, 50, 126], [-60, -90, 110], [80, -80, 104]];
  c.forEach(([dx, dy, r]) => p.circle('tree.canopy', x + dx * s + sw, top + dy * s, r * s, '#178896'));
  c.forEach(([dx, dy, r], k) => p.circle('tree.light', x + dx * s + sw - 26 * s, top + dy * s - 26 * s, r * s * 0.72, '#27B5B0', k ? 0.75 : 0.9));
  [[-70, -30], [40, -70], [90, 30], [-20, 60], [-140, 70]].forEach(([dx, dy], k) => p.ellipse('tree.leaf', x + dx * s + sw * 1.2, top + dy * s, 20 * s, 9 * s, '#7FE3D2', 0.55, (-30 + k * 20) * DEG));
}

export const ENVIRONMENTS = {
  // ------------------------------------------------------------------ studio
  studio: {
    id: 'studio', name: 'Teaching studio', light: 'cool', dominant: '#141F73', source: 'src/kit/environments.js#studio',
    groundY: 880, floorBand: [820, 1000],
    art: { x: [-520, 2440], y: [-200, 1280] },
    camera: { x: [-240, 240], y: [-60, 60], zoom: [1, 1.3] },
    layers: [
      { id: 'background', parallax: 0.82, removable: false, desc: 'back wall, ceiling pipes, shelves, window, console (opaque base)' },
      { id: 'midground', parallax: 1, removable: false, desc: 'floor: the action plane the ground line, characters and props live on' },
      { id: 'foreground', parallax: 1.3, removable: true, desc: 'doorframe cut-out (jambs + lintel) that passes in front of characters' },
    ],
    zones: { presentation: { x0: 380, x1: 1180, y: 880 }, boardWall: { x: 1040, y: 170, w: 560, h: 450 } },
    slots: { workbench: { x: 760, y: 884 }, display_board: { x: 1320, y: 862 }, storage_box: { x: 385, y: 925 }, lead: { x: 620, y: 880 }, support: { x: 930, y: 880 } },
    build: {
      background(p, t) {
        p.rect('wall', -520, -200, 2960, 1500, { g: 'lin', x1: 0, y1: -100, x2: 0, y2: 900, stops: [[0, '#1E2E9A'], [0.55, '#141F73'], [1, '#0F175C']] });
        p.rect('wall.light', -520, -200, 2960, 1200, { g: 'rad', cx: 360, cy: 60, r: 1250, stops: [[0, '#5B78FF', 0.38], [1, '#5B78FF', 0]] });
        [-340, -20, 300, 620, 940, 1660, 1980, 2300].forEach((x) => p.rect('wall.seam', x, 150, 4, 490, '#0E1658', 0.7));
        p.rrect('wall.board-zone', 1040, 170, 560, 450, 26, '#2233A6', 0.5); // plain panel = blank wall behind the board
        p.rect('ceiling', -520, -200, 2960, 246, '#0B1150').rect('ceiling.trim', -520, 46, 2960, 6, '#22D7DA', 0.55);
        p.rect('pipe', -520, 84, 2960, 22, '#2B41C9').rect('pipe.hi', -520, 86, 2960, 5, '#6C86F5', 0.6).rect('pipe2', -520, 124, 2960, 10, '#1B2A9E');
        for (let x = -440; x < 2440; x += 340) p.rrect('pipe.joint', x, 78, 30, 34, 6, '#8CAAF7').rrect('pipe.clamp', x + 150, 118, 16, 22, 4, '#243CDB');
        p.rect('wainscot', -520, 640, 2960, 660, '#0D1454').rect('wainscot.trim', -520, 634, 2960, 8, '#22D7DA', 0.85).rect('wainscot.line', -520, 650, 2960, 3, '#3C52E8');
        for (let x = -300; x < 2440; x += 680) for (let k = 0; k < 3; k++) p.rrect('vent', x + k * 22, 690, 12, 56, 6, '#080D3C');
        // left shelves
        for (const y of [330, 500]) p.rrect('shelf', 96, y, 470, 16, 6, '#3550E6').rect('shelf.shade', 104, y + 16, 454, 7, '#0B1150', 0.5).rrect('shelf.bracket', 130, y + 14, 12, 30, 4, '#243CDB').rrect('shelf.bracket', 520, y + 14, 12, 30, 4, '#243CDB');
        flask(p, 160, 330, 32, '#22D7DA', t, 0); books(p, 222, 330, ['#ED4BA4', '#FFD244', '#8CAAF7', '#6535A8', '#22D7DA']);
        jar(p, 396, 330, 48, 74, '#ED4BA4', '#FFD244'); p.circle('globe', 492, 286, 34, '#33B9D7').ellipse('globe.ring', 492, 286, 50, 10, '#FFD244', 0.9, -0.35).circle('globe.hi', 480, 274, 12, '#C8F7F1', 0.6).rrect('globe.base', 478, 318, 28, 12, 4, '#243CDB');
        jar(p, 150, 500, 56, 60, '#FFD244', '#ED4BA4'); plant(p, 252, 500, t, '#FF851D', '#22D7DA', '#33B9D7');
        p.rrect('crate', 318, 440, 96, 60, 8, '#6535A8').rect('crate.band', 318, 462, 96, 8, '#8CAAF7', 0.5); flask(p, 484, 500, 36, '#6535A8', t, 2);
        for (let i = 0; i < 3; i++) { const b = (t * 0.55 + i * 0.37) % 1; p.circle('bubble', 476 + i * 9, 478 - b * 34, 3 + i, '#C8F7F1', 0.7 * (1 - b)); }
        // left overscan: cabinet
        p.rrect('cabinet', -400, 250, 300, 392, 18, '#1B2A9E').rrect('cabinet.door', -380, 272, 122, 348, 12, '#2438B8').rrect('cabinet.door', -244, 272, 122, 348, 12, '#2438B8').circle('cabinet.knob', -266, 446, 8, '#FFD244').circle('cabinet.knob', -236, 446, 8, '#FFD244');
        // right: arched night window + console in the overscan
        p.fill('window.frame', p.P().M(1684, 606).L(1684, 300).C(1684, 150, 1916, 150, 1916, 300).L(1916, 606).Z(), '#8CAAF7');
        p.clip('window.clip', p.P().M(1700, 590).L(1700, 300).C(1700, 172, 1900, 172, 1900, 300).L(1900, 590).Z());
        p.rect('window.sky', 1690, 150, 230, 460, { g: 'lin', x1: 0, y1: 170, x2: 0, y2: 590, stops: [[0, '#180A59'], [1, '#243CDB']] }).circle('window.moon', 1842, 262, 30, '#FFD244').circle('window.moon.cut', 1856, 252, 26, '#1B1568');
        for (let i = 0; i < 9; i++) p.circle('window.star', 1716 + hash01(i * 3.3) * 170, 210 + hash01(i * 9.1) * 300, 2.5 + hash01(i) * 2, '#FFFFFF', 0.45 + 0.4 * Math.sin(t * 1.7 + i * 2.1) ** 2);
        p.poly('window.hill', [[1690, 610], [1690, 540], [1760, 500], [1830, 530], [1920, 480], [1920, 610]], '#0F175C').end();
        p.rect('window.bar', 1796, 172, 8, 420, '#8CAAF7').rect('window.bar', 1700, 400, 200, 8, '#8CAAF7').rrect('window.sill', 1668, 600, 264, 18, 6, '#C9D8FF');
        p.rrect('console', 2010, 300, 330, 340, 22, '#1B2A9E').rrect('console.screen', 2040, 330, 270, 120, 12, '#09134B').circle('console.dial', 2090, 530, 42, '#243CDB').circle('console.dial.in', 2090, 530, 26, '#8CAAF7');
        p.capsule('console.needle', 2090, 530, 2090 + 22 * Math.cos(t * 0.7 - 1), 530 + 22 * Math.sin(t * 0.7 - 1), 3, '#ED4BA4');
        for (let i = 0; i < 12; i++) { const on = hash01(i * 5.7 + Math.floor(t * 1.5 + i * 0.3)) > 0.45; p.circle('console.led', 2064 + (i % 6) * 44, 366 + Math.floor(i / 6) * 46, 9, ['#22D7DA', '#ED4BA4', '#FFD244'][i % 3], on ? 1 : 0.25); }
        for (let i = 0; i < 16; i++) { // dust motes in the light shaft
          const x = -100 + hash01(i * 2.9) * 1500 + 30 * Math.sin(t * 0.3 + i), y = 180 + ((hash01(i * 7.3) * 430 + t * (6 + (i % 4) * 2)) % 430);
          p.circle('dust', x, y, 2 + (i % 3), '#C9D8FF', 0.22 + 0.12 * Math.sin(t * 0.9 + i));
        }
      },
      midground(p, t) {
        p.rect('floor', -520, 800, 2960, 480, { g: 'lin', x1: 0, y1: 800, x2: 0, y2: 1180, stops: [[0, '#1A2488'], [0.25, '#101663'], [1, '#080C3A']] });
        p.rect('floor.edge', -520, 800, 2960, 10, '#3247D6').rect('floor.edge.hi', -520, 800, 2960, 3, '#22D7DA', 0.6);
        for (let x = -520; x <= 2440; x += 185) { const x2 = 960 + (x - 960) * 1.9; p.poly('floor.joint', [[x - 1.5, 810], [x + 1.5, 810], [x2 + 4, 1280], [x2 - 4, 1280]], '#070A33', 0.5); }
        [846, 912, 1010, 1150].forEach((y, i) => p.rect('floor.joint.h', -520, y, 2960, 2 + i, '#070A33', 0.42));
        p.ellipse('floor.pool', 780, 896, 620, 56, { g: 'rad', cx: 780, cy: 896, r: 620, stops: [[0, '#5B78FF', 0.42], [1, '#5B78FF', 0]] });
        void t;
      },
      foreground(p, t) {
        const R = 60, D = '#050929';
        p.fill('door.frame', p.P().M(-560, -240).L(2480, -240).L(2480, 1320).L(1770, 1320).L(1770, 70 + R).Q(1770, 70, 1770 - R, 70).L(150 + R, 70).Q(150, 70, 150, 70 + R).L(150, 1320).L(-560, 1320).Z(), D);
        p.fill('door.trim', p.P().M(150, 1320).L(150, 70 + R).Q(150, 70, 150 + R, 70).L(1770 - R, 70).Q(1770, 70, 1770, 70 + R).L(1770, 1320).L(1786, 1320).L(1786, 70 + R).Q(1786, 54, 1770 - R, 54).L(150 + R, 54).Q(134, 54, 134, 70 + R).L(134, 1320).Z(), '#1B2A8C');
        p.rect('door.rimlight', 1770, 150, 5, 1170, '#22D7DA', 0.55);
        for (const y of [330, 760]) p.rrect('door.hinge', 84, y, 36, 86, 8, '#101A66').circle('door.hinge.pin', 102, y + 20, 5, '#3247D6').circle('door.hinge.pin', 102, y + 66, 5, '#3247D6');
        p.rrect('door.lamp', 912, 14, 96, 30, 12, '#2A0F4F').rrect('door.lamp.glow', 920, 20, 80, 18, 9, '#ED4BA4', 0.55 + 0.4 * Math.sin(t * 2.2) ** 2);
        p.rrect('door.plate', 1830, 470, 56, 120, 12, '#101A66').circle('door.plate.led', 1858, 500, 9, '#22D7DA', 0.9).rrect('door.plate.key', 1846, 530, 24, 40, 6, '#1B2A8C');
      },
    },
  },
  // ------------------------------------------------------------------ courtyard
  courtyard: {
    id: 'courtyard', name: 'Outdoor courtyard', light: 'warm', dominant: '#FF8A2E', source: 'src/kit/environments.js#courtyard',
    groundY: 880, floorBand: [836, 944],
    art: { x: [-520, 2480], y: [-200, 1290] },
    camera: { x: [-240, 240], y: [-60, 60], zoom: [1, 1.3] },
    layers: [
      { id: 'background', parallax: 0.3, removable: false, desc: 'sunset sky, sun, drifting clouds, two bands of distant skyline (opaque base)' },
      { id: 'midground', parallax: 1, removable: false, desc: 'teaching area: garden wall, tree, lamp, verge and the level path (action plane)' },
      { id: 'foreground', parallax: 1.3, removable: true, desc: 'hanging branch (top-left) and railing (bottom-right) that pass in front of characters' },
    ],
    zones: { presentation: { x0: 360, x1: 1400, y: 880 }, boardWall: { x: 1020, y: 250, w: 520, h: 380 } },
    slots: { workbench: { x: 780, y: 884 }, display_board: { x: 1290, y: 866 }, storage_box: { x: 330, y: 922 }, lead: { x: 640, y: 880 }, support: { x: 950, y: 880 } },
    build: {
      background(p, t) {
        p.rect('sky', -520, -200, 3000, 1500, { g: 'lin', x1: 0, y1: -120, x2: 0, y2: 800, stops: [[0, '#4A2396'], [0.3, '#B03A93'], [0.56, '#FF6F3A'], [0.8, '#FFA640'], [1, '#FFD875']] });
        p.circle('sun.glow', SUN[0], SUN[1], 560, { g: 'rad', cx: SUN[0], cy: SUN[1], r: 560, stops: [[0, '#FFF3C4', 0.75], [0.35, '#FFE08A', 0.35], [1, '#FFE08A', 0]] });
        p.circle('sun', SUN[0], SUN[1], 118 + 2 * Math.sin(t * 0.8), '#FFF0B0');
        [[-200, 150, 1.5, 9], [420, 250, 1.0, 14], [980, 120, 1.25, 7], [1620, 300, 0.9, 12], [2100, 180, 1.4, 10], [60, 390, 0.8, 16]].forEach(([x, y, s, v], i) => {
          const cx = ((x + v * t + 700) % 3200) - 700; cloud(p, cx, y, s, i % 2 ? '#FFD9A8' : '#FFB98A', i % 2 ? 0.7 : 0.55);
        });
        for (let i = 0; i < 24; i++) { // far skyline (hazy)
          const x = -520 + i * 126, w = 84 + hash01(i * 3.1) * 40, h = 70 + hash01(i * 7.7) * 170, y = 770 - h, c = '#F2733A';
          p.rect('skyline.far', x, y, w, 420, c, 0.82);
          if (i % 3 === 0) p.ellipse('skyline.far', x + w / 2, y, w / 2, w * 0.36, c, 0.82); else if (i % 3 === 1) p.rect('skyline.far', x + w / 2 - 3, y - 54, 6, 56, c, 0.82).circle('skyline.far', x + w / 2, y - 56, 7, '#FFD244', 0.6 + 0.4 * Math.sin(t * 2 + i) ** 2);
        }
        for (let i = 0; i < 14; i++) { // near skyline
          const x = -540 + i * 222 + hash01(i * 1.7) * 40, w = 120 + hash01(i * 4.3) * 70, h = 120 + hash01(i * 9.9) * 200, y = 800 - h, c = i % 2 ? '#B13B5E' : '#9A3167';
          p.rect('skyline.near', x, y, w, 520, c);
          if (i % 4 === 0) p.poly('skyline.near', [[x, y], [x + w / 2, y - 60], [x + w, y]], c); else if (i % 4 === 2) p.ellipse('skyline.near', x + w / 2, y, w * 0.42, 52, c);
          for (let k = 0; k < 6; k++) if (hash01(i * 13 + k * 3.7) > 0.4) p.rrect('skyline.window', x + 18 + (k % 3) * ((w - 50) / 2), y + 26 + Math.floor(k / 3) * 46, 14, 22, 3, '#FFD875', hash01(i + k + Math.floor(t * 0.5 + k * 0.4)) > 0.2 ? 0.85 : 0.3);
        }
        p.rect('haze', -520, 620, 3000, 700, { g: 'lin', x1: 0, y1: 620, x2: 0, y2: 860, stops: [[0, '#FFD875', 0], [1, '#FFD875', 0.5]] });
      },
      midground(p, t) {
        tree(p, -240, 800, 300, 0.9, t, 1);
        // bushes behind the wall
        [[100, 0], [1180, 1], [1500, 2], [2260, 3]].forEach(([x, i]) => { const s = 5 * Math.sin(t * 0.9 + i); p.circle('bush', x + s, 640, 70, '#14707F').circle('bush', x + 84 + s, 652, 54, '#178896').circle('bush.hi', x - 16 + s, 618, 34, '#27B5B0', 0.8); });
        p.rect('wall', -520, 660, 3000, 150, '#A03657').rect('wall.shade', -520, 760, 3000, 50, '#7E2A4A', 0.6);
        for (let x = -460; x < 2480; x += 420) {
          p.fill('wall.arch', p.P().M(x + 96, 800).L(x + 96, 730).C(x + 96, 680, x + 324, 680, x + 324, 730).L(x + 324, 800).Z(), '#822B4F');
          p.rect('wall.pillar', x, 620, 62, 190, '#C24A62').rect('wall.pillar.shade', x + 40, 620, 22, 190, '#A03657').rrect('wall.pillar.cap', x - 10, 604, 82, 24, 8, '#E86A6E').circle('wall.pillar.ball', x + 31, 592, 17, '#FFB060');
        }
        p.rect('wall.cap', -520, 648, 3000, 16, '#E86A6E').rect('wall.cap.hi', -520, 648, 3000, 5, '#FFB98A', 0.8);
        tree(p, 1740, 800, 290, 1, t, 0);
        // lamp post
        p.rect('lamp.pole', 293, 430, 14, 380, '#5B1F4A').rrect('lamp.base', 276, 780, 48, 34, 8, '#5B1F4A').rrect('lamp.arm', 280, 424, 40, 12, 5, '#5B1F4A');
        p.circle('lamp.glow', 300, 386, 120, { g: 'rad', cx: 300, cy: 386, r: 120, stops: [[0, '#FFE08A', 0.55 + 0.1 * Math.sin(t * 3)], [1, '#FFE08A', 0]] });
        p.rrect('lamp.glass', 274, 350, 52, 74, 14, '#FFE9A0').rrect('lamp.top', 266, 338, 68, 16, 6, '#5B1F4A').rect('lamp.bar', 297, 350, 6, 74, '#5B1F4A', 0.6);
        // ground: back verge, level path, front verge
        p.rect('verge.back', -520, 800, 3000, 40, '#C7552F').rect('verge.back.hi', -520, 800, 3000, 6, '#E8763E');
        p.rect('path', -520, 832, 3000, 122, '#F6C67C').rect('path.hi', -520, 832, 3000, 8, '#FFE3AE').rect('path.lo', -520, 944, 3000, 10, '#D8964C');
        for (let x = -500; x < 2480; x += 190) p.poly('path.joint', [[x, 840], [x + 4, 840], [x + 22, 944], [x + 16, 944]], '#D8964C', 0.45);
        for (let i = 0; i < 26; i++) p.ellipse('path.pebble', -480 + i * 117 + hash01(i * 3.9) * 60, 852 + hash01(i * 8.3) * 84, 7 + hash01(i) * 6, 3.5, '#E3A85E', 0.8);
        p.rect('verge.front', -520, 954, 3000, 340, { g: 'lin', x1: 0, y1: 954, x2: 0, y2: 1180, stops: [[0, '#A9412F'], [1, '#6B2347']] });
        for (let i = 0; i < 40; i++) { const x = -510 + i * 76 + hash01(i * 2.3) * 40, s = 3 * Math.sin(t * 1.1 + i); p.poly('grass', [[x - 9, 960], [x - 4 + s, 934], [x, 958], [x + 5 + s, 928], [x + 9, 960]], i % 3 ? '#178896' : '#27B5B0'); }
        p.rect('sunwash', -520, 600, 3000, 380, { g: 'rad', cx: SUN[0], cy: 640, r: 1000, stops: [[0, '#FFE08A', 0.24], [1, '#FFE08A', 0]] });
      },
      foreground(p, t) {
        const sw = Math.sin(t * 0.9) * 1.4 * DEG, D = '#3D1438', px = -560, py = 30;
        const rot = (x, y, k = 1) => { const a = sw * k, c = Math.cos(a), s = Math.sin(a), dx = x - px, dy = y - py; return [px + dx * c - dy * s, py + dx * s + dy * c]; };
        const spine = [[-560, 30], [-300, 70], [-60, 120], [150, 190], [300, 270], [400, 350]].map(([x, y], i) => rot(x, y, 1 + i * 0.25));
        p.ribbon('branch', spine, [44, 36, 28, 19, 11, 3], D);
        p.ribbon('branch.twig', [rot(-60, 120), rot(40, 250), rot(70, 360, 2)], [14, 8, 2], D).ribbon('branch.twig', [rot(-300, 70), rot(-250, 220), rot(-190, 330, 2)], [20, 11, 2], D);
        const leaves = [[-470, 150, 80], [-380, 190, 100], [-270, 300, 95], [-200, 380, 80], [-140, 250, 110], [-60, 200, 70], [30, 300, 100], [80, 400, 85], [130, 260, 60], [210, 300, 105], [290, 350, 80], [370, 400, 95], [420, 420, 70], [-330, 110, 60], [0, 150, 50], [230, 220, 40]];
        leaves.forEach(([x, y, a], i) => { const q = rot(x, y, 1.5), w = Math.sin(t * 1.3 + i * 1.7) * 5 * DEG; p.ellipse('leaf', q[0], q[1], 58, 23, i % 4 === 3 ? '#C2456B' : i % 2 ? '#14606E' : '#1B7E8A', 1, a * DEG + w).ellipse('leaf.rim', q[0] - 6, q[1] - 6, 40, 9, '#FF9E5E', 0.32, a * DEG + w); });
        // railing bottom-right
        p.rrect('rail.lower', 1500, 1012, 1040, 20, 8, D);
        for (let x = 1650; x < 2500; x += 150) p.rect('rail.post', x, 930, 30, 400, D).rect('rail.post.rim', x, 930, 6, 400, '#FF9E5E', 0.3);
        p.rrect('rail.top', 1486, 904, 1054, 30, 12, D).rrect('rail.top.rim', 1492, 904, 1042, 6, 3, '#FF9E5E', 0.7);
        p.rrect('rail.endpost', 1478, 872, 48, 460, 10, D).circle('rail.ball', 1502, 858, 30, D).circle('rail.ball.rim', 1494, 850, 15, '#FF9E5E', 0.45);
      },
    },
  },
};
export const ENV_IDS = Object.keys(ENVIRONMENTS); // base scene kit (studio, courtyard) — unchanged ids, art and behaviour
// Cenários › Investimentos: registered in the SAME table, so buildScene / clampCamera / the tools open them by ID.
// Their sources live in invest_environments.js; layers may carry `stage` (background | midground | foreground).
Object.assign(ENVIRONMENTS, INVEST_ENVIRONMENTS);
export { INVEST_ENV_IDS };
export const ALL_ENV_IDS = [...ENV_IDS, ...INVEST_ENV_IDS];
export const LAYER_IDS = ['background', 'midground', 'foreground'];
void TAU; void lerp;
