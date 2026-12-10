// AnimationKit — Cenários › Investimentos: six layered ENVIRONMENTS (editable sources) for a pt-BR investing channel.
// Same conventions as environments.js: world space = scene px of the 1920×1080 composition (origin top-left, y ↓),
// every layer of a set shares that origin, screen = (world − camera·parallax − C)·zoom + C. Layers are pure functions
// of time (subtle secondary motion only). NO text, prices, tickers or brand marks are baked: changing information goes
// on the `surfaces` (they follow their physical layer) or on the screen-space overlay (fixed to the frame).
// Extra fields on top of the base kit: label/tags (catalog), stage per layer (background | midground | foreground),
// surfaces, presenter, overlaySafe, reveal (optional eased camera path that ENDS at the locked reference pose).
import { DEG, hash01 } from './core.js';

const X0 = -420, X1 = 2340, Y0 = -140, Y1 = 1220, XW = X1 - X0, YH = Y1 - Y0;
const ART = { x: [X0, X1], y: [Y0, Y1] };
const lin = (y1, y2, stops) => ({ g: 'lin', x1: 0, y1, x2: 0, y2, stops });
const rad = (cx, cy, r, c, a = 0.5) => ({ g: 'rad', cx, cy, r, stops: [[0, c, a], [1, c, 0]] });
const glow = (p, part, cx, cy, r, c, a) => p.circle(part, cx, cy, r, rad(cx, cy, r, c, a));
const wrap = (v, a, b) => a + ((((v - a) % (b - a)) + (b - a)) % (b - a));
const cloud = (p, x, y, s, col, a) => p.capsule('cloud', x - 90 * s, y, x + 90 * s, y, 22 * s, col, a).circle('cloud', x - 30 * s, y - 20 * s, 34 * s, col, a).circle('cloud', x + 28 * s, y - 14 * s, 26 * s, col, a);
const leaves = (p, part, x, y, t, n, L, c1, c2) => { for (let i = 0; i < n; i++) { const a = (-90 + (i - (n - 1) / 2) * (120 / n) + 3 * Math.sin(t * 0.9 + i)) * DEG; p.ellipse(part, x + Math.cos(a) * L * 0.55, y + Math.sin(a) * L * 0.55, L * 0.55, L * 0.17, i % 2 ? c2 : c1, 1, a); } };
const pot = (p, part, x, y, w, c) => p.round(part, [[x - w / 2, y - w * 0.62], [x + w / 2, y - w * 0.62], [x + w * 0.36, y], [x - w * 0.36, y]], 0.3, c);

// ---- grocery goods (unbranded staples, shapes only) ----
const bag = (p, x, y, w, h, c, c2) => p.rrect('goods.bag', x, y - h, w, h, w * 0.2, c).rrect('goods.bag.band', x + w * 0.14, y - h * 0.66, w * 0.72, h * 0.36, 6, c2).rect('goods.bag.seal', x + w * 0.12, y - h + 4, w * 0.76, 5, '#FFFFFF', 0.55);
const bottle = (p, x, y, h, c) => p.rrect('goods.bottle', x, y - h * 0.78, 30, h * 0.78, 8, c).rrect('goods.bottle.neck', x + 9, y - h, 12, h * 0.28, 4, c).rrect('goods.bottle.cap', x + 7, y - h - 6, 16, 10, 3, '#ED4BA4').rrect('goods.bottle.label', x + 3, y - h * 0.5, 24, h * 0.24, 3, '#FFFFFF', 0.8).rect('goods.bottle.hi', x + 4, y - h * 0.74, 4, h * 0.18, '#FFFFFF', 0.55);
const can = (p, x, y, c) => p.rrect('goods.can', x, y - 58, 44, 58, 6, c).rect('goods.can.rim', x, y - 58, 44, 7, '#DCE6FF').rect('goods.can.rim', x, y - 7, 44, 7, '#DCE6FF', 0.8).circle('goods.can.mark', x + 22, y - 30, 11, '#FFFFFF', 0.85);
const carton = (p, x, y, c) => p.rect('goods.carton', x, y - 84, 46, 84, c).poly('goods.carton.top', [[x, y - 84], [x + 23, y - 104], [x + 46, y - 84]], '#F4F8FF').rect('goods.carton.band', x, y - 52, 46, 22, '#FFFFFF', 0.85).circle('goods.carton.cap', x + 34, y - 91, 5, '#ED4BA4');
const brick = (p, x, y, c, c2) => p.rrect('goods.pack', x, y - 78, 52, 78, 5, c).rect('goods.pack.band', x, y - 56, 52, 26, c2).circle('goods.pack.mark', x + 26, y - 43, 8, '#FFFFFF', 0.85);
// ---- shipping container (one repeated module conveys scale) ----
const CONT = ['#FF851D', '#ED4BA4', '#22B8C4', '#FFD244', '#6535A8', '#F4F8FF', '#243CDB', '#E8504A'];
const container = (p, x, y, w, h, c) => { p.rect('container', x, y - h, w - 2, h - 2, c).rect('container.shade', x, y - h * 0.28, w - 2, h * 0.28 - 2, '#2A0F45', 0.22).rect('container.door', x + w - w * 0.1, y - h, w * 0.1 - 2, h - 2, '#2A0F45', 0.18); for (let k = 1; k < 8; k++) p.rect('container.rib', x + (k * (w - w * 0.12)) / 8, y - h + 3, 2, h - 8, '#2A0F45', 0.2); };
// ---- market room one-point helpers (lines of constant k converge to the right) ----
const ms = (x) => (5200 - x) / 5620, my = (x, k) => 430 + k * ms(x);
const quad = (xa, xb, ka, kb) => [[xa, my(xa, ka)], [xb, my(xb, ka)], [xb, my(xb, kb)], [xa, my(xa, kb)]];

const base = (o) => ({ category: 'investimentos', art: ART, floorBand: [o.groundY - 40, o.groundY + 70], defaultCamera: 'locked', ...o,
  name: o.label, source: `src/kit/invest_environments.js#${o.id}`,
  zones: { presentation: { x0: o.presenter.x - 200, x1: o.presenter.x + 200, y: o.groundY }, boardWall: o.overlaySafe },
  slots: { lead: { x: o.presenter.x, y: o.groundY }, support: { x: o.presenter.x + (o.presenter.x > 960 ? -250 : 250), y: o.groundY }, workbench: { x: o.presenter.x + (o.presenter.x > 960 ? -260 : 260), y: o.groundY + 4 }, display_board: { x: o.overlaySafe.x + o.overlaySafe.w / 2, y: o.groundY - 14 }, storage_box: { x: o.presenter.x + (o.presenter.x > 960 ? 240 : -240), y: o.groundY + 40 }, ...(o.slots || {}) } });
const L = (id, stage, parallax, desc, removable = false) => ({ id, stage, parallax, removable, desc });

export const INVEST_ENVIRONMENTS = {
  // ================================================================== 1 · Casa do investidor
  investor_home: base({
    id: 'investor_home', label: 'Casa do investidor', tags: ['aportes', 'orçamento', 'reserva de emergência'], light: 'warm morning', dominant: '#FBA75C',
    cameraUse: 'Travada para a mesa e os documentos', groundY: 880, camera: { x: [-110, 110], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.3, 'morning sky, sun and distant rooftops seen through the window (opaque base)'), L('room', 'background', 0.8, 'back wall with the window cut-out, curtain, tiled kitchenette, calendar, shelf'), L('midground', 'midground', 1, 'floor, rug and the table with notebook + bookmark, bill envelope, laptop (action plane)'), L('foreground', 'foreground', 1.3, 'chair back and the lip of the near wooden table with a mug (passes in front of characters)', true)],
    presenter: { x: 1480, y: 880, facing: -22 }, overlaySafe: { x: 1390, y: 96, w: 470, h: 370 },
    surfaces: { laptop_screen: { layer: 'midground', x: 586, y: 534, w: 268, h: 176, desc: 'tela do notebook (limpa)' }, wall_calendar: { layer: 'room', x: 1242, y: 270, w: 100, h: 96, desc: 'folha do calendário de parede (em branco)' } },
    reveal: [{ t: 0, x: 90 }, { t: 2.6, x: 0 }],
    build: {
      background(p, t) {
        p.rect('sky', X0, Y0, XW, YH, lin(120, 600, [[0, '#6FBDF2'], [0.55, '#FFE7B0'], [1, '#FFBE78']]));
        glow(p, 'sun.glow', 1090, 300, 460, '#FFF8D6', 0.95); p.circle('sun', 1090, 300, 50, '#FFF6C8');
        [[700, 250, 0.7, 5], [1250, 215, 0.5, 3], [300, 330, 0.8, 4], [1700, 280, 0.6, 6]].forEach(([x, y, s, v], i) => cloud(p, wrap(x + v * t, X0, X1), y, s, '#FFFFFF', i % 2 ? 0.6 : 0.8));
        for (let i = 0; i < 24; i++) { const x = X0 + i * 118, w = 80 + hash01(i * 3.1) * 36, h = 60 + hash01(i * 7.7) * 130; p.rect('skyline.far', x, 500 - h, w, 800, '#F6A77C', 0.75); if (i % 4 === 1) p.rect('skyline.far', x + w / 2 - 2, 460 - h, 4, 42, '#F6A77C', 0.75); }
        for (let i = 0; i < 17; i++) {
          const x = X0 + i * 168 + hash01(i * 1.7) * 30, w = 150, h = 70 + hash01(i * 9.9) * 110, y = 600 - h, c = ['#E8636B', '#F08C4E', '#C94C7C', '#F2A65A'][i % 4];
          p.rect('roofs.house', x, y, w, 800, c).rect('roofs.shade', x + w - 34, y, 34, 800, '#7A2E6B', 0.25);
          if (i % 3 === 0) p.poly('roofs.tile', [[x - 10, y], [x + w / 2, y - 44], [x + w + 10, y]], '#B5443E'); else p.rect('roofs.parapet', x - 6, y - 10, w + 12, 12, '#FFD9A8');
          if (i % 3 === 1) p.rect('roofs.tank', x + 30, y - 34, 6, 26, '#7A2E6B').rect('roofs.tank', x + 70, y - 34, 6, 26, '#7A2E6B').rrect('roofs.tank', x + 18, y - 76, 70, 46, 12, '#33B9D7').rrect('roofs.tank', x + 14, y - 82, 78, 12, 6, '#8CE4F0');
          if (i % 3 === 2) p.rect('roofs.antenna', x + 100, y - 70, 4, 62, '#7A2E6B').rect('roofs.antenna', x + 84, y - 62, 36, 4, '#7A2E6B').rect('roofs.antenna', x + 90, y - 48, 24, 4, '#7A2E6B');
          for (let k = 0; k < 4; k++) p.rrect('roofs.window', x + 20 + (k % 2) * 62, y + 22 + Math.floor(k / 2) * 52, 30, 30, 4, k === i % 4 ? '#FFF1B8' : '#7A2E6B', k === i % 4 ? 0.9 : 0.45);
        }
        p.rect('haze', X0, 380, XW, 400, lin(380, 620, [[0, '#FFE7B0', 0], [1, '#FFE7B0', 0.4]]));
      },
      room(p, t) {
        const wx = 770, wy = 180, ww = 400, wh = 380, F = '#FFF6E0', sw = 4 * Math.sin(t * 0.7);
        p.fill('wall', p.P().M(X0, Y0).L(X1, Y0).L(X1, 960).L(X0, 960).Z().M(wx, wy).L(wx, wy + wh).L(wx + ww, wy + wh).L(wx + ww, wy).Z(), lin(0, 820, [[0, '#FFC673'], [0.6, '#FBA75C'], [1, '#EE8750']]), 1, 'evenodd');
        p.rect('wall.skirting', X0, 772, XW, 190, '#B84B4A').rect('wall.skirting', X0, 772, XW, 7, '#FFD9A8', 0.8);
        // kitchenette (left): tiles, cabinets, counter with cloth-filter coffee, fruit bowl, stove
        p.rect('kitchen.tiles', X0, 290, 1020, 310, '#1FB5C4');
        for (let r = 0; r < 5; r++) for (let c = 0; c < 17; c++) if ((r + c) % 2 === 0) p.rrect('kitchen.tiles', X0 + c * 60 + 3, 296 + r * 60 + 3, 54, 54, 6, '#7FE3E8', 0.55);
        p.rect('kitchen.cabinet', X0, 40, 780, 220, '#6535A8').rect('kitchen.cabinet', X0, 252, 780, 10, '#3A1F78', 0.6);
        for (let x = X0 + 14; x < 340; x += 190) p.rrect('kitchen.cabinet', x, 58, 176, 184, 10, '#7A48C4').circle('kitchen.cabinet', x + 156, 216, 7, '#FFD244');
        p.rrect('kitchen.shelf', 384, 222, 216, 14, 5, F).rect('kitchen.shelf', 392, 236, 200, 6, '#B5598A', 0.4);
        [[410, '#ED4BA4'], [470, '#FFD244'], [530, '#8CE4F0']].forEach(([x, c]) => p.rrect('kitchen.jar', x, 162, 40, 60, 8, '#FFFFFF', 0.55).rrect('kitchen.jar', x + 4, 186, 32, 34, 5, c).rrect('kitchen.jar', x - 2, 154, 44, 11, 4, '#7A2E6B'));
        p.rect('kitchen.counter', X0, 590, 1040, 28, F).rect('kitchen.counter', X0, 618, 1030, 8, '#B5598A', 0.45).rect('kitchen.base', X0, 626, 1020, 150, '#6535A8');
        for (let x = X0 + 16; x < 580; x += 200) p.rrect('kitchen.base', x, 640, 184, 124, 10, '#7A48C4').rrect('kitchen.base', x + 62, 652, 60, 9, 4, '#FFD244');
        p.rect('kitchen.coffee', 96, 500, 8, 90, '#7A2E6B').rect('kitchen.coffee', 70, 496, 86, 8, '#7A2E6B').poly('kitchen.coffee', [[86, 504], [150, 504], [124, 552], [112, 552]], '#FFF6E0').rrect('kitchen.coffee', 92, 556, 52, 34, 8, '#ED4BA4').rrect('kitchen.coffee', 140, 564, 14, 18, 6, '#ED4BA4', 0.8);
        for (let i = 0; i < 3; i++) { const b = (t * 0.35 + i * 0.33) % 1; p.ellipse('kitchen.steam', 118 + 8 * Math.sin(t + i * 2), 492 - b * 70, 7 + b * 9, 12 + b * 10, '#FFFFFF', 0.4 * (1 - b)); }
        p.fill('kitchen.bowl', p.P().M(250, 556).L(390, 556).C(388, 596, 252, 596, 250, 556).Z(), '#22B8C4').circle('kitchen.fruit', 290, 546, 22, '#FF851D').circle('kitchen.fruit', 334, 542, 24, '#FFA640').circle('kitchen.fruit', 362, 550, 18, '#FF851D').ribbon('kitchen.fruit', [[268, 548], [300, 524], [344, 522]], [7, 10, 5], '#FFD244');
        p.rrect('kitchen.stove', 446, 574, 156, 18, 5, '#2A1150').rrect('kitchen.pan', 470, 536, 96, 40, 8, '#33B9D7').rect('kitchen.pan', 566, 548, 52, 9, '#2A1150').rrect('kitchen.pan', 464, 530, 108, 10, 5, '#8CE4F0');
        // window with curtains, sill plant
        p.rect('window.glass', wx, wy, ww, wh, lin(wy, wy + wh, [[0, '#FFFFFF', 0.2], [1, '#FFFFFF', 0.02]])).poly('window.glass', [[wx + 80, wy], [wx + 170, wy], [wx + 90, wy + wh], [wx, wy + wh]], '#FFFFFF', 0.12);
        p.rect('window.frame', wx - 18, wy - 18, ww + 36, 18, F).rect('window.frame', wx - 18, wy + wh, ww + 36, 18, F).rect('window.frame', wx - 18, wy, 18, wh, F).rect('window.frame', wx + ww, wy, 18, wh, F).rect('window.frame', wx + ww / 2 - 6, wy, 12, wh, F).rect('window.frame', wx, wy + 130, ww, 10, F);
        p.rrect('window.sill', wx - 38, wy + wh + 16, ww + 76, 20, 6, '#FFFFFF').rect('window.sill', wx - 30, wy + wh + 36, ww + 60, 8, '#B5598A', 0.35);
        leaves(p, 'window.plant', wx + 318, wy + wh - 10, t, 5, 70, '#1E9E8A', '#27C2A0'); pot(p, 'window.plant', wx + 318, wy + wh + 16, 56, '#ED4BA4');
        p.rrect('curtain.rod', wx - 96, wy - 54, ww + 192, 12, 6, '#7A2E6B');
        p.fill('curtain', p.P().M(wx - 78, wy - 44).L(wx + 30, wy - 44).Q(wx + 2 + sw, wy + 200, wx - 14 + sw, wy + wh + 70).L(wx - 86, wy + wh + 70).Z(), '#ED4BA4').fill('curtain', p.P().M(wx + ww - 30, wy - 44).L(wx + ww + 78, wy - 44).L(wx + ww + 86, wy + wh + 70).L(wx + ww + 14 - sw, wy + wh + 70).Q(wx + ww - 2 - sw, wy + 200, wx + ww - 30, wy - 44).Z(), '#ED4BA4');
        for (const x of [wx - 60, wx - 34, wx + ww + 34, wx + ww + 60]) p.rect('curtain', x, wy - 40, 6, wh + 106, '#B5308A', 0.35);
        glow(p, 'wall.light', 970, 330, 900, '#FFF1C4', 0.36);
        // blank wall calendar (replaceable surface), coin-jar shelf, quiet wall for overlays
        p.rrect('calendar', 1232, 226, 120, 150, 8, F).rect('calendar', 1232, 234, 120, 28, '#ED4BA4').circle('calendar', 1262, 230, 6, '#7A2E6B').circle('calendar', 1322, 230, 6, '#7A2E6B').rect('calendar', 1236, 376, 112, 6, '#B5598A', 0.35);
        p.rrect('shelf', 1620, 540, 270, 16, 6, F).rect('shelf', 1630, 556, 250, 7, '#B5598A', 0.4).rrect('shelf', 1650, 554, 12, 30, 4, '#E8845A').rrect('shelf', 1850, 554, 12, 30, 4, '#E8845A');
        p.rrect('shelf.jar', 1650, 456, 72, 84, 12, '#FFFFFF', 0.5).rrect('shelf.jar', 1644, 446, 84, 14, 6, '#7A2E6B');
        for (let i = 0; i < 5; i++) p.ellipse('shelf.coins', 1686 + (i % 2 ? 8 : -8), 530 - i * 9, 22, 6, i % 2 ? '#FFB02E' : '#FFD244');
        [['#243CDB', 24, 78], ['#22B8C4', 20, 64], ['#ED4BA4', 26, 72]].reduce((x, [c, w, h]) => { p.rrect('shelf.books', x, 540 - h, w, h, 3, c).rect('shelf.books', x, 552 - h, w, 5, '#FFFFFF', 0.4); return x + w + 2; }, 1744);
        leaves(p, 'shelf.plant', 1856, 508, t, 4, 44, '#1E9E8A', '#27C2A0'); pot(p, 'shelf.plant', 1856, 540, 40, '#FFD244');
      },
      midground(p, t) {
        p.rect('floor', X0, 800, XW, 440, lin(800, 1100, [[0, '#9A4466'], [0.3, '#7A2E5E'], [1, '#4A1A4C']])).rect('floor', X0, 800, XW, 6, '#D97A8C', 0.8);
        [852, 916, 998, 1100].forEach((y, i) => p.rect('floor.plank', X0, y, XW, 2 + i, '#3A1140', 0.4));
        for (let i = 0; i < 16; i++) { const x = X0 + i * 190 + (i % 2) * 70; p.rect('floor.plank', x, i % 2 ? 852 : 806, 3, i % 2 ? 64 : 46, '#3A1140', 0.35); }
        p.poly('floor.sun', [[840, 806], [1230, 806], [1470, 1010], [900, 1010]], '#FFD9A0', 0.2);
        p.ellipse('rug', 670, 938, 600, 62, '#22B8C4').ellipse('rug', 670, 938, 540, 48, '#8CE4F0', 0.35).ellipse('rug', 670, 938, 470, 36, '#1A9AA8');
        // table (back legs, top in perspective, apron, front legs)
        p.rect('table.leg', 268, 800, 26, 104, '#7A2E2A').rect('table.leg', 1046, 800, 26, 104, '#7A2E2A');
        p.ellipse('table.shadow', 670, 962, 520, 26, '#2A0F45', 0.3);
        p.poly('table.top', [[250, 700], [1090, 700], [1150, 812], [190, 812]], '#E08A46').poly('table.top', [[250, 700], [1090, 700], [1098, 714], [242, 714]], '#F7B068', 0.8).poly('table.top', [[560, 700], [860, 700], [960, 812], [520, 812]], '#FFD9A0', 0.16);
        p.rect('table.apron', 190, 812, 960, 34, '#B4532A').rect('table.apron', 190, 840, 960, 8, '#7A2E2A', 0.7).rect('table.apron', 190, 812, 960, 5, '#FFC98A', 0.7);
        p.rect('table.leg', 208, 846, 40, 124, '#B4532A').rect('table.leg', 236, 846, 12, 124, '#7A2E2A', 0.6).rect('table.leg', 1092, 846, 40, 124, '#B4532A').rect('table.leg', 1120, 846, 12, 124, '#7A2E2A', 0.6);
        // coins (aportes), notebook with bookmark, pen
        for (let i = 0; i < 4; i++) p.ellipse('coins', 356, 728 - i * 8, 26, 8, i % 2 ? '#FFB02E' : '#FFD244'); for (let i = 0; i < 2; i++) p.ellipse('coins', 414, 734 - i * 8, 24, 7.5, i % 2 ? '#FFD244' : '#FFB02E');
        p.poly('notebook', [[296, 748], [510, 748], [530, 800], [280, 800]], '#243CDB').poly('notebook', [[308, 744], [512, 744], [528, 792], [294, 792]], '#FFF6E0').poly('notebook', [[404, 744], [412, 744], [416, 792], [406, 792]], '#C9D8FF');
        for (let i = 0; i < 4; i++) p.poly('notebook.rule', [[318 - i * 2, 754 + i * 9], [396, 754 + i * 9], [397, 757 + i * 9], [317 - i * 2, 757 + i * 9]], '#8CAAF7', 0.6);
        p.poly('notebook.bookmark', [[470, 744], [490, 744], [498, 800], [498, 862], [486, 848], [474, 862], [474, 800]], '#ED4BA4').poly('notebook.bookmark', [[474, 800], [498, 800], [498, 812], [474, 812]], '#B5308A', 0.5);
        p.capsule('pen', 222, 782, 276, 764, 5, '#22B8C4').capsule('pen', 222, 782, 232, 779, 5, '#2A1150');
        // laptop angled toward the viewer (clean screen = replaceable surface)
        p.poly('laptop.base', [[560, 742], [880, 742], [908, 802], [532, 802]], '#8CAAF7').poly('laptop.base', [[532, 802], [908, 802], [906, 810], [534, 810]], '#5B78C9').poly('laptop.keys', [[580, 750], [860, 750], [872, 778], [568, 778]], '#3550E6').poly('laptop.keys', [[668, 784], [772, 784], [776, 798], [664, 798]], '#C9D8FF');
        p.rrect('laptop.lid', 572, 520, 296, 228, 14, '#1B2A9E').rrect('laptop.screen', 586, 534, 268, 176, 6, lin(534, 710, [[0, '#101C74'], [1, '#0B1150']])).poly('laptop.screen', [[586, 534], [690, 534], [620, 710], [586, 710]], '#8CAAF7', 0.07).circle('laptop.lid', 720, 728, 5, '#8CAAF7', 0.7);
        // bill envelope with slip peeking out
        p.poly('envelope.slip', [[930, 738], [1050, 738], [1058, 760], [924, 760]], '#FFD244').poly('envelope', [[906, 752], [1066, 752], [1086, 800], [896, 800]], '#F4F8FF').poly('envelope', [[906, 752], [1066, 752], [988, 782]], '#C9D8FF').rrect('envelope.window', 918, 782, 60, 12, 3, '#8CAAF7', 0.7).poly('envelope', [[896, 800], [1086, 800], [1085, 805], [897, 805]], '#B5598A', 0.4);
        void t;
      },
      foreground(p, t) {
        const D = '#3A1140', R = '#FF9E5E';
        p.rrect('lip', X0, 1012, 1700, 300, 28, '#4A1648').rect('lip', X0, 1012, 1680, 7, R, 0.55).rect('lip', X0, 1056, 1690, 4, D, 0.6);
        p.rrect('mug', 1004, 928, 104, 92, 14, D).ring('mug', 1118, 972, 30, 17, D).rect('mug', 1012, 932, 8, 80, R, 0.4).ellipse('mug', 1056, 932, 46, 9, '#6B2A5E');
        for (let i = 0; i < 3; i++) { const b = (t * 0.3 + i * 0.33) % 1; p.ellipse('mug.steam', 1056 + 10 * Math.sin(t * 0.9 + i * 2), 916 - b * 90, 8 + b * 10, 14 + b * 12, '#FFFFFF', 0.28 * (1 - b)); }
        p.rrect('chair', -300, 560, 560, 84, 36, D).rect('chair', -290, 566, 540, 6, R, 0.5);
        for (const x of [-250, -110, 30, 170]) p.rect('chair', x, 630, 46, 700, D).rect('chair', x, 640, 6, 690, R, 0.3);
        p.rrect('chair', -300, 880, 560, 44, 16, D).rect('chair', -290, 884, 540, 5, R, 0.35);
      },
    },
  }),

  // ================================================================== 2 · Sala de mercado e tesouraria
  market_room: base({
    id: 'market_room', label: 'Sala de mercado e tesouraria', tags: ['renda fixa', 'juros', 'títulos', 'ações'], light: 'cool blue + warm desk lamp', dominant: '#141F73',
    cameraUse: 'Travada para telas e comparações de taxas', groundY: 890, camera: { x: [-120, 120], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.25, 'dusk sky and distant city seen through the glass (opaque base)'), L('room', 'background', 0.7, 'glass partition with mullions, ceiling baffles, sill, far workstations'), L('midground', 'midground', 1, 'floor, diagonal analyst desk with warm lamp, the unobstructed display on its stand (action plane)'), L('foreground', 'foreground', 1.3, 'near desk edge with cropped keyboard and a monitor edge (passes in front of characters)', true)],
    presenter: { x: 1035, y: 890, facing: 24 }, overlaySafe: { x: 90, y: 150, w: 700, h: 300 }, slots: { support: { x: 1290, y: 890 } },
    surfaces: { main_display: { layer: 'midground', x: 1174, y: 262, w: 492, h: 292, desc: 'tela principal (limpa): comparação de títulos / preço da ação' } },
    reveal: [{ t: 0, x: -100 }, { t: 2.6, x: 0 }],
    build: {
      background(p, t) {
        p.rect('sky', X0, Y0, XW, YH, lin(0, 660, [[0, '#0B1150'], [0.45, '#3A1F8C'], [0.8, '#B03A93'], [1, '#FF7A5C']]));
        for (let i = 0; i < 26; i++) p.circle('stars', X0 + hash01(i * 3.3) * XW, hash01(i * 9.1) * 300, 1.6 + hash01(i) * 1.6, '#FFFFFF', 0.35 + 0.4 * Math.sin(t * 1.3 + i * 2.1) ** 2);
        for (let i = 0; i < 40; i++) { const x = X0 + i * 70, h = 40 + hash01(i * 2.9) * 90; p.rect('city.far', x, 640 - h, 72, 700, i % 2 ? '#3B2A92' : '#33238A'); } // continuous hazy far band (no sky gaps at street level)
        p.rect('city.far', X0, 640, XW, 700, '#2A1C80');
        for (let i = 0; i < 27; i++) {
          const x = X0 + i * 104, w = 72 + hash01(i * 3.7) * 44, quiet = x > -100 && x < 900 ? 0.5 : 1, h = (110 + hash01(i * 5.3) * 300) * quiet, y = 680 - h, c = i % 2 ? '#141F73' : '#1B2A9E';
          p.rect('city', x, y, w, 900, c);
          if (i % 5 === 2) p.rect('city', x + w / 2 - 2, y - 50, 4, 52, c).circle('city.beacon', x + w / 2, y - 52, 5, '#ED4BA4', 0.5 + 0.5 * Math.sin(t * 2 + i) ** 2);
          for (let r = 0; r < Math.floor(h / 26); r++) for (let k = 0; k < 4; k++) if (hash01(i * 13 + r * 7 + k * 3.7) > 0.52) p.rect('city.window', x + 9 + k * ((w - 18) / 4), y + 12 + r * 26, 9, 12, hash01(i + r + k) > 0.3 ? '#FFD244' : '#22D7DA', 0.8);
        }
        p.rect('haze', X0, 460, XW, 500, lin(460, 700, [[0, '#FF7A5C', 0], [1, '#FF7A5C', 0.35]]));
      },
      room(p, t) {
        const xs = [-420, -70, 270, 590, 890, 1170, 1430, 1670, 1890, 2090, 2270, 2352], path = p.P().M(X0, Y0).L(X1, Y0).L(X1, Y1).L(X0, Y1).Z(), panes = [];
        for (let i = 0; i < xs.length - 1; i++) { const q = quad(xs[i] + 12, xs[i + 1] - 12, -330, 190); panes.push(q); path.M(q[0][0], q[0][1]).L(q[3][0], q[3][1]).L(q[2][0], q[2][1]).L(q[1][0], q[1][1]).Z(); }
        p.fill('wall', path, lin(0, 820, [[0, '#0A1048'], [1, '#141F73']]), 1, 'evenodd');
        panes.forEach((q, i) => { p.poly('glass', q, '#22D7DA', 0.06); if (i % 2 === 0) p.poly('glass', [[q[0][0] + 60, q[0][1] + 6], [q[0][0] + 130, q[0][1] + 5], [q[0][0] + 50, q[3][1] - 2], [q[0][0], q[3][1]]], '#FFFFFF', 0.05); });
        [[-560, -528], [-494, -470], [-440, -422], [-398, -384], [-366, -356]].forEach(([a, b]) => p.poly('baffle', quad(X0, X1, a, b), '#1B2A9E').poly('baffle', quad(X0, X1, b, b + 4), '#22D7DA', 0.7));
        for (const x of [-300, 60, 400, 720, 1010, 1280, 1520, 1740, 1940, 2120, 2280]) p.poly('baffle.fin', quad(x, x + 14, -570, -350), '#0E1658').poly('baffle.fin', quad(x + 14, x + 18, -570, -350), '#3C52E8', 0.6);
        for (const x of [130, 760, 1300, 1790]) { const y = my(x, -350), s = ms(x); p.rect('pendant', x - 1.5, y, 3, 70 * s, '#8CAAF7', 0.7).rrect('pendant', x - 40 * s, y + 70 * s, 80 * s, 16 * s, 8 * s, '#8CAAF7'); glow(p, 'pendant.glow', x, y + 86 * s, 150 * s, '#8CAAF7', 0.3 + 0.05 * Math.sin(t * 1.4 + x)); }
        p.poly('sill', quad(X0, X1, 190, 214), '#22D7DA', 0.85).poly('sill', quad(X0, X1, 214, 224), '#3C52E8').poly('credenza', quad(X0, X1, 224, 400), '#0D1454');
        for (const x of [-200, 110, 430, 730, 1010, 1270, 1500, 1720, 1920, 2110]) { const s = ms(x), y = my(x, 190); p.rrect('far-desk', x, y - 52 * s, 70 * s, 42 * s, 5, '#33B9D7', 0.75).rect('far-desk', x + 30 * s, y - 10 * s, 10 * s, 10 * s, '#0B1150').rrect('far-desk', x + 84 * s, y - 46 * s, 54 * s, 36 * s, 5, '#243CDB'); for (let k = 0; k < 3; k++) p.rrect('credenza.vent', x + k * 18 * s, my(x, 262), 10 * s, 60 * s, 4, '#080D3C'); }
      },
      midground(p, t) {
        p.fill('floor', p.P().M(X0, my(X0, 372)).L(X1, my(X1, 372)).L(X1, Y1).L(X0, Y1).Z(), lin(620, 1120, [[0, '#1E2E9A'], [0.3, '#141F73'], [1, '#080C3A']])).poly('floor', quad(X0, X1, 372, 378), '#22D7DA', 0.55);
        [440, 540, 690, 900].forEach((k, i) => p.poly('floor.joint', quad(X0, X1, k, k + 3 + i), '#070A33', 0.45));
        p.ellipse('floor.pool', 1420, 850, 560, 70, rad(1420, 850, 560, '#5B78FF', 0.4));
        // the unobstructed display on a floor stand (clean screen = replaceable surface)
        p.ellipse('display.shadow', 1420, 792, 250, 20, '#050929', 0.5).rrect('display.stand', 1260, 772, 320, 22, 10, '#0B1150').rect('display.stand', 1396, 566, 48, 212, '#101A66').rect('display.stand', 1396, 566, 10, 212, '#3C52E8', 0.6);
        p.rrect('display.frame', 1156, 244, 528, 328, 18, '#050929').rrect('display.screen', 1174, 262, 492, 292, 8, lin(262, 554, [[0, '#142283'], [1, '#0C1560']])).poly('display.screen', [[1174, 262], [1380, 262], [1250, 554], [1174, 554]], '#8CAAF7', 0.05).circle('display.frame', 1420, 563, 4, '#22D7DA', 0.6 + 0.4 * Math.sin(t * 2) ** 2).rect('display.frame', 1160, 246, 520, 3, '#3C52E8', 0.7);
        glow(p, 'display.glow', 1420, 410, 520, '#5B78FF', 0.16);
        // tall plant by the far wall
        leaves(p, 'plant', 1838, 640, t, 7, 150, '#178896', '#27B5B0'); pot(p, 'plant', 1838, 740, 90, '#243CDB');
        // diagonal analyst desk
        p.ellipse('desk.shadow', 420, 1010, 620, 60, '#050929', 0.4).rect('desk.leg', 846, 838, 30, 96, '#0B1150').rect('desk.leg', 846, 838, 8, 96, '#3C52E8', 0.5);
        p.poly('desk.top', [[X0, 896], [580, 762], [900, 806], [230, Y1], [X0, Y1]], '#2B41C9').poly('desk.top', [[X0, 896], [580, 762], [600, 765], [X0, 904]], '#6C86F5', 0.7).poly('desk.edge', [[900, 806], [900, 834], [268, Y1], [230, Y1]], '#141F73').poly('desk.edge', [[580, 762], [900, 806], [900, 812], [580, 768]], '#8CAAF7', 0.5);
        // second monitor seen at an angle, papers, calculator, mug
        p.poly('monitor', [[150, 560], [420, 600], [420, 800], [150, 792]], '#050929').poly('monitor', [[166, 578], [406, 614], [406, 784], [166, 774]], lin(578, 784, [[0, '#142283'], [1, '#0C1560']])).poly('monitor', [[166, 578], [260, 592], [200, 776], [166, 774]], '#8CAAF7', 0.06).poly('monitor', [[270, 796], [320, 798], [330, 838], [262, 834]], '#101A66').ellipse('monitor', 296, 838, 70, 12, '#101A66');
        p.poly('papers', [[470, 846], [600, 828], [640, 870], [504, 892]], '#F4F8FF').poly('papers', [[450, 868], [580, 850], [616, 896], [484, 918]], '#DCE6FF');
        for (let i = 0; i < 4; i++) p.poly('papers.rule', [[490 + i * 7, 880 + i * 9], [570 + i * 7, 868 + i * 9], [572 + i * 7, 871 + i * 9], [492 + i * 7, 883 + i * 9]], '#8CAAF7', 0.8);
        p.poly('calculator', [[130, 900], [220, 886], [250, 940], [156, 958]], '#141F73').poly('calculator', [[142, 904], [212, 893], [220, 908], [150, 920]], '#22D7DA', 0.8);
        for (let i = 0; i < 6; i++) p.circle('calculator', 166 + (i % 3) * 24 + Math.floor(i / 3) * 6, 928 - (i % 3) * 4 + Math.floor(i / 3) * 12, 5, '#8CAAF7');
        p.rrect('mug', 32, 850, 60, 62, 10, '#ED4BA4').ring('mug', 98, 880, 20, 11, '#ED4BA4').ellipse('mug', 62, 852, 28, 6, '#7A1F5E');
        // warm desk lamp meeting the cool room light
        glow(p, 'lamp.glow', 690, 800, 380, '#FFB060', 0.5 + 0.03 * Math.sin(t * 2.6));
        p.ellipse('lamp', 716, 820, 44, 10, '#0B1150').capsule('lamp', 716, 816, 760, 690, 6, '#FFD244').capsule('lamp', 760, 690, 690, 640, 6, '#FFD244').circle('lamp', 760, 690, 9, '#0B1150');
        p.poly('lamp.shade', [[650, 610], [716, 632], [690, 690], [606, 660]], '#FF851D').poly('lamp.shade', [[606, 660], [690, 690], [686, 698], [604, 668]], '#FFF0B0');
        p.poly('lamp.light', [[604, 668], [686, 698], [760, 840], [470, 800]], '#FFD98A', 0.13);
      },
      foreground(p, t) {
        const D = '#050929', R = '#22D7DA';
        p.rect('near-desk', X0, 1034, XW, 240, '#070B33').rect('near-desk', X0, 1034, XW, 5, R, 0.4);
        p.poly('keyboard', [[470, 992], [1210, 962], [1330, Y1], [400, Y1]], D).poly('keyboard', [[470, 992], [1210, 962], [1212, 968], [470, 998]], R, 0.45);
        for (let r = 0; r < 3; r++) for (let k = 0; k < 13; k++) { const x = 494 + k * 54 + r * 5 - r * 4, y = 1002 + r * 34 - k * 2.2; p.poly('keyboard.key', [[x, y], [x + 42, y - 1.7], [x + 45, y + 22], [x + 2, y + 24]], '#1B2A8C', k % 5 === 2 && r === 1 ? 0.9 : 0.55); }
        p.rrect('monitor-edge', 1836, 392, 620, 560, 26, D).rect('monitor-edge', 1836, 418, 6, 508, R, 0.5).rect('monitor-edge', 2010, 940, 120, 120, D).circle('monitor-edge', 1872, 900, 6, '#ED4BA4', 0.5 + 0.4 * Math.sin(t * 2.2) ** 2);
      },
    },
  }),

  // ================================================================== 3 · Supermercado de bairro
  neighborhood_grocery: base({
    id: 'neighborhood_grocery', label: 'Supermercado de bairro', tags: ['inflação', 'preços', 'poder de compra', 'retorno real'], light: 'fresh daylight', dominant: '#1FA892',
    cameraUse: 'Revelação curta do corredor, depois travar na prateleira', groundY: 892, camera: { x: [-150, 150], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.5, 'back of the store beyond the aisle: storefront window, far checkout, pendant lamps (opaque base)'), L('midground', 'midground', 1, 'tiled floor in perspective and the shelf with unbranded staples, rails, brackets and 2 price-label holders (action plane)'), L('foreground', 'foreground', 1.35, 'near produce crate with a visible rim (passes in front of characters)', true)],
    presenter: { x: 500, y: 892, facing: 24 }, overlaySafe: { x: 70, y: 70, w: 560, h: 250 },
    surfaces: { price_label_a: { layer: 'midground', x: 824, y: 478, w: 176, h: 58, desc: 'porta-etiqueta de preço A (arroz) — em branco' }, price_label_b: { layer: 'midground', x: 1204, y: 478, w: 176, h: 58, desc: 'porta-etiqueta de preço B (feijão) — em branco' } },
    reveal: [{ t: 0, x: 150 }, { t: 2.4, x: 0 }],
    build: {
      background(p, t) {
        p.rect('wall', X0, Y0, XW, YH, lin(0, 700, [[0, '#1C9C8C'], [1, '#2FC0A4']])).rect('ceiling', X0, Y0, XW, 190, '#136E72').rect('ceiling', X0, 50, XW, 6, '#7FE3D2', 0.5);
        for (let x = X0 + 80; x < X1; x += 250) { p.rect('pendant', x - 1.5, 50, 3, 80, '#0E5560').poly('pendant', [[x - 44, 160], [x - 22, 128], [x + 22, 128], [x + 44, 160]], '#FFD244'); glow(p, 'pendant.glow', x, 170, 190, '#FFF3C4', 0.42 + 0.03 * Math.sin(t * 1.7 + x)); }
        // storefront window + door to the street
        p.rrect('storefront', 60, 300, 600, 400, 10, '#F4F8FF').rect('storefront.glass', 76, 316, 568, 384, lin(316, 700, [[0, '#BFEFFF'], [0.6, '#FFF3C4'], [1, '#FFD98A']]));
        for (let i = 0; i < 7; i++) p.poly('storefront.awning', [[76 + i * 82, 316], [158 + i * 82, 316], [150 + i * 82, 372], [84 + i * 82, 372]], i % 2 ? '#FFFFFF' : '#FF851D', 0.9);
        p.rect('storefront.tree', 520, 470, 12, 230, '#7A4A3A', 0.7).circle('storefront.tree', 526, 450, 56, '#27B5A0', 0.75).rect('storefront.frame', 352, 316, 12, 384, '#F4F8FF').rect('storefront.frame', 76, 520, 276, 10, '#F4F8FF').rrect('storefront.door', 376, 400, 130, 300, 8, '#F4F8FF', 0.5).rect('storefront.door', 486, 540, 8, 46, '#136E72');
        // far shelving to both sides (overscan)
        for (const [x, w] of [[X0, 440], [700, 1700]]) { p.rect('far-shelf', x, 330, w, 380, '#17777C'); for (let r = 0; r < 4; r++) { p.rect('far-shelf', x, 400 + r * 84, w, 9, '#FFD244', 0.85); for (let k = 0; k < w / 36; k++) p.rrect('far-shelf.goods', x + 6 + k * 36, 400 + r * 84 - 46 - hash01(k * 3 + r) * 12, 28, 46 + hash01(k * 3 + r) * 12, 4, ['#FF851D', '#ED4BA4', '#F4F8FF', '#FFD244', '#6535A8', '#8CE4F0'][Math.floor(hash01(k * 7.1 + r * 3.3) * 6)], 0.78); } }
        // far checkout: counter, belt, till screen (blank), lane light, paper bags
        p.rect('floor.far', X0, 700, XW, 540, '#F1DDB0').rect('floor.far', X0, 700, XW, 5, '#C9A56E', 0.6);
        p.ellipse('checkout', 300, 738, 190, 16, '#7A5A3A', 0.25).rrect('checkout', 150, 620, 300, 114, 12, '#FF851D').rect('checkout', 150, 620, 300, 16, '#2A1150').rect('checkout', 160, 624, 200, 6, '#5B4A8C').rect('checkout', 150, 700, 300, 10, '#C2551A');
        p.rect('checkout.till', 388, 560, 10, 62, '#2A1150').rrect('checkout.till', 352, 520, 82, 54, 6, '#2A1150').rrect('checkout.till', 358, 526, 70, 42, 4, '#8CE4F0').rect('checkout.light', 180, 470, 8, 152, '#F4F8FF').circle('checkout.light', 184, 456, 22, '#FFD244', 0.75 + 0.25 * Math.sin(t * 1.5) ** 2);
        p.poly('checkout.bag', [[228, 620], [222, 566], [272, 566], [268, 620]], '#E3B278').poly('checkout.bag', [[290, 620], [286, 580], [326, 580], [322, 620]], '#D39A5C').ribbon('checkout.bag', [[236, 566], [247, 548], [258, 566]], [2, 2, 2], '#B5803E');
      },
      midground(p, t) {
        const VP = [380, 660];
        p.rect('floor', X0, 760, XW, 480, lin(760, 1100, [[0, '#F6E3B8'], [1, '#E3BE86']])).rect('floor', X0, 760, XW, 5, '#FFF6E0', 0.9);
        for (let i = -9; i <= 16; i++) { const xb = 380 + i * 330; p.poly('floor.joint', [[VP[0] + (xb - VP[0]) * 0.179 - 1, 760], [VP[0] + (xb - VP[0]) * 0.179 + 1, 760], [xb + 5, Y1], [xb - 5, Y1]], '#C99A5E', 0.45); }
        [800, 856, 940, 1064].forEach((y, i) => p.rect('floor.joint', X0, y, XW, 2 + i, '#C99A5E', 0.4));
        p.ellipse('floor.shine', 430, 900, 300, 40, '#FFFFFF', 0.22);
        // left gondola seen along the aisle (steep perspective)
        p.poly('side-shelf', [[X0, 120], [70, 300], [70, 800], [X0, 1100]], '#17777C').poly('side-shelf', [[70, 300], [96, 300], [96, 804], [70, 800]], '#F4F8FF');
        for (let r = 0; r < 4; r++) { const ya = 250 + r * 190, yb = 420 + r * 100; p.poly('side-shelf', [[X0, ya], [70, yb], [70, yb + 12], [X0, ya + 26]], '#FFD244'); for (let k = 0; k < 9; k++) { const u = k / 9, x = X0 + u * 490, h = 120 - u * 60, y = ya + (yb - ya) * u; p.poly('side-shelf.goods', [[x + 4, y - h], [x + 44 - u * 14, y - h + 10 * (1 - u)], [x + 44 - u * 14, y + (yb - ya) / 9 * 0.85], [x + 4, y]], ['#ED4BA4', '#FFD244', '#F4F8FF', '#FF851D', '#6535A8'][(k + r) % 5]); } }
        // main shelf: end panel, back, uprights, 4 shelf boards with yellow rails + brackets, plinth
        const sy = [320, 470, 620, 770], ux = [720, 1100, 1480, 1860, 2240];
        p.poly('shelf.end', [[664, 216], [720, 180], [720, 858], [664, 826]], '#0F5A63').rect('shelf.back', 720, 180, 1640, 680, lin(180, 860, [[0, '#17777C'], [1, '#0F5A63']])).rect('shelf.top', 706, 168, 1660, 22, '#F4F8FF');
        p.ellipse('shelf.shadow', 1500, 866, 900, 22, '#7A5A3A', 0.28).rect('shelf.plinth', 720, 792, 1640, 68, '#0B4650').rect('shelf.plinth', 720, 852, 1640, 8, '#073038');
        sy.forEach((y) => p.rect('shelf.shade', 720, y + 22, 1640, 14, '#073038', 0.35));
        // goods (back to front per row)
        for (let b = 0; b < 4; b++) { const x = ux[b] + 16;
          // row 1: pasta bags, cracker boxes
          for (let k = 0; k < 4; k++) p.rrect('goods.pasta', x + k * 44, 320 - 112, 38, 112, 6, '#FFD244').rrect('goods.pasta', x + 6 + k * 44, 320 - 86, 26, 44, 5, '#FFF6E0', 0.8).rect('goods.pasta', x + k * 44, 320 - 30, 38, 14, b % 2 ? '#22B8C4' : '#E8504A');
          for (let k = 0; k < 3; k++) p.rrect('goods.box', x + 186 + k * 56, 320 - 92, 50, 92, 4, b % 2 ? '#FF851D' : '#6535A8').circle('goods.box', x + 211 + k * 56, 320 - 54, 15, '#FFE3AE').rect('goods.box', x + 186 + k * 56, 320 - 22, 50, 8, '#FFFFFF', 0.6);
          // row 2: rice (bay 0), beans (bay 1), sugar / flour beyond
          const r2 = [['#F4F8FF', '#22B8C4'], ['#B5443E', '#FFE3AE'], ['#FFF1B8', '#ED4BA4'], ['#DCE6FF', '#243CDB']][b];
          for (let k = 0; k < 3; k++) bag(p, x + 4 + k * 114, 470, 104, 118 - (b === 1 ? 10 : 0), r2[0], r2[1]);
          // row 3: oil bottles, coffee bricks
          for (let k = 0; k < 5; k++) bottle(p, x + k * 36, 620, 92, b % 2 ? '#FFC53A' : '#FFD95A');
          for (let k = 0; k < 3; k++) brick(p, x + 190 + k * 56, 620, b % 2 ? '#6535A8' : '#7A2E2A', b % 2 ? '#FFD244' : '#FF851D');
          // row 4: milk cartons, cans
          for (let k = 0; k < 4; k++) carton(p, x + k * 50, 770, b % 2 ? '#22B8C4' : '#243CDB');
          for (let k = 0; k < 3; k++) can(p, x + 208 + k * 48, 770, ['#E8504A', '#FFD244', '#27B5A0'][(k + b) % 3]);
        }
        sy.forEach((y) => { p.rect('shelf.rail', 720, y, 1640, 22, '#FFD244').rect('shelf.rail', 720, y, 1640, 4, '#FFF1B8', 0.9).rect('shelf.rail', 720, y + 18, 1640, 4, '#D99A1E', 0.8); ux.forEach((x) => p.poly('shelf.bracket', [[x + 14, y + 22], [x + 44, y + 22], [x + 14, y + 52]], '#DCE6FF')); });
        ux.forEach((x) => { p.rect('shelf.upright', x, 180, 16, 680, '#F4F8FF').rect('shelf.upright', x + 12, 180, 4, 680, '#8CAAF7', 0.6); for (let y = 200; y < 790; y += 30) p.rrect('shelf.upright', x + 5, y, 5, 12, 2, '#8CAAF7', 0.7); });
        // two replaceable price-label holders (blank plates clipped on the row-2 rail, lined up with rice and beans)
        for (const x of [824, 1204]) p.rrect('price-holder', x - 8, 468, 192, 76, 8, '#0B4650').rrect('price-holder', x, 478, 176, 58, 5, '#FFFFFF').rect('price-holder', x - 8, 468, 192, 6, '#FFF1B8', 0.8).rrect('price-holder', x + 60, 462, 56, 10, 4, '#D99A1E');
        // small blank tags on the other rails (not surfaces, just holders)
        for (const y of [320, 620, 770]) for (let b = 0; b < 4; b++) for (const dx of [70, 250]) p.rrect('shelf.tag', ux[b] + dx, y + 3, 54, 16, 3, '#FFFFFF', 0.92);
        void t;
      },
      foreground(p, t) {
        const D = '#0B3B40', R = '#7FE3D2', cx = 1500, y0 = 640;
        for (let i = 0; i < 9; i++) { const x = cx + 50 + (i % 5) * 96 + (i > 4 ? 46 : 0), y = y0 + 10 - (i > 4 ? 52 : 0); p.circle('crate.fruit', x, y, 52, '#C4571C').circle('crate.fruit', x - 14, y - 16, 24, '#F08A32', 0.7).circle('crate.fruit', x + 6, y - 46, 5, '#0B3B40'); }
        leaves(p, 'crate.leaf', cx + 420, y0 - 40, t, 3, 60, '#14606E', '#1B7E8A');
        p.rrect('crate', cx, y0, 560, 640, 22, D).rrect('crate.rim', cx - 22, y0 - 14, 604, 70, 22, '#0F4A50').rect('crate.rim', cx - 10, y0 - 14, 580, 7, R, 0.6).rect('crate.rim', cx - 22, y0 + 40, 604, 16, '#072A2E', 0.7);
        for (let k = 0; k < 4; k++) p.rrect('crate.slot', cx + 44 + k * 126, y0 + 104, 92, 44, 16, '#072A2E').rrect('crate.slot', cx + 44 + k * 126, y0 + 196, 92, 44, 16, '#072A2E').rrect('crate.slot', cx + 44 + k * 126, y0 + 288, 92, 44, 16, '#072A2E');
        p.rect('crate', cx, y0 + 60, 8, 560, R, 0.3);
      },
    },
  }),

  // ================================================================== 4 · Quarteirão imobiliário
  property_block: base({
    id: 'property_block', label: 'Quarteirão imobiliário', tags: ['aluguéis', 'vacância', 'fundos imobiliários'], light: 'clear day', dominant: '#7FB8F7',
    cameraUse: 'Revelação lateral suave ao longo das fachadas', groundY: 884, camera: { x: [-150, 150], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.15, 'clear sky, sun, clouds, hazy distant blocks (opaque base)'), L('skyline', 'background', 0.5, 'roof terraces, water tanks and a more distant apartment block'), L('midground', 'midground', 1, 'façades: open shop with awning, shuttered unit with blank sign, two apartment entrances, flats; sidewalk and street (action plane)'), L('foreground', 'foreground', 1.35, 'tree trunk with leaves and the edge of a bus shelter on the near sidewalk (passes in front of characters)', true)],
    presenter: { x: 735, y: 884, facing: 0 }, overlaySafe: { x: 240, y: 50, w: 1000, h: 250 },
    surfaces: { shop_sign: { layer: 'midground', x: 226, y: 512, w: 400, h: 48, desc: 'letreiro da loja aberta (em branco)' }, vacant_sign: { layer: 'midground', x: 850, y: 508, w: 420, h: 52, desc: 'área de letreiro editável da unidade fechada (em branco)' }, shutter_notice: { layer: 'midground', x: 990, y: 640, w: 140, h: 90, desc: 'placa na porta de enrolar (em branco)' } },
    reveal: [{ t: 0, x: -150 }, { t: 3.2, x: 0 }],
    build: {
      background(p, t) {
        p.rect('sky', X0, Y0, XW, YH, lin(-60, 760, [[0, '#4F9AF2'], [0.55, '#9FD2FB'], [0.85, '#DDF0FF'], [1, '#FFEFD0']]));
        glow(p, 'sun.glow', 1560, 150, 520, '#FFFBE0', 0.8); p.circle('sun', 1560, 150, 56, '#FFF8D0');
        [[100, 150, 1.2, 6], [760, 110, 0.9, 4], [1250, 230, 0.7, 7], [1900, 120, 1.1, 5], [-300, 260, 0.8, 5]].forEach(([x, y, s, v]) => cloud(p, wrap(x + v * t, X0 - 200, X1 + 200), y, s, '#FFFFFF', 0.85));
        for (let i = 0; i < 25; i++) { const x = X0 + i * 114, w = 84 + hash01(i * 3.1) * 30, h = 110 + hash01(i * 7.7) * 190; p.rect('far-block', x, 640 - h, w, 900, '#8CB4F2', 0.8); for (let r = 0; r < 5; r++) p.rect('far-block', x + 10, 660 - h + r * 34, w - 20, 5, '#FFFFFF', 0.25); }
      },
      skyline(p, t) {
        // a more distant apartment block + neighbouring roofs with terraces, tanks, dishes, laundry
        const blk = (x, y, w, c, c2) => { p.rect('block', x, y, w, 900, c).rect('block', x + w - 40, y, 40, 900, '#3A2A8C', 0.22).rect('block', x - 8, y - 12, w + 16, 14, c2); for (let r = 0; r < 9; r++) for (let k = 0; k < Math.floor(w / 62); k++) p.rrect('block.window', x + 16 + k * 62, y + 22 + r * 58, 34, 34, 4, hash01(x + r * 3 + k) > 0.7 ? '#FFF1B8' : '#4B3FA8', 0.85).rect('block.balcony', x + 10 + k * 62, y + 58 + r * 58, 46, 6, c2, 0.9); };
        blk(-340, 250, 250, '#8E82E8', '#C3BCFA'); blk(330, 200, 250, '#7A6EDB', '#B3ABF5'); blk(880, 130, 300, '#8E82E8', '#C3BCFA'); blk(1260, 240, 220, '#7A6EDB', '#B3ABF5'); blk(1980, 180, 300, '#8E82E8', '#C3BCFA');
        [[20, 330], [640, 300], [1560, 60]].forEach(([x, y], i) => { p.rect('roof', x, y, 230, 900, '#A99EF0').rect('roof', x - 6, y - 10, 242, 12, '#D5CFFC'); p.rect('roof.tank', x + 30, y - 40, 6, 32, '#4B3FA8').rect('roof.tank', x + 76, y - 40, 6, 32, '#4B3FA8').rrect('roof.tank', x + 18, y - 84, 76, 48, 12, '#33B9D7').rrect('roof.tank', x + 14, y - 90, 84, 12, 6, '#8CE4F0'); p.rect('roof.dish', x + 170, y - 36, 4, 28, '#4B3FA8').ellipse('roof.dish', x + 172, y - 44, 22, 14, '#F4F8FF', 1, -0.5); void i; });
        // terrace: parasol, plants, laundry line swaying
        p.rect('terrace', 1270, 180, 4, 60, '#4B3FA8').poly('terrace', [[1210, 186], [1272, 150], [1334, 186]], '#FF851D').poly('terrace', [[1252, 186], [1272, 150], [1292, 186]], '#FFD244');
        leaves(p, 'terrace.plant', 1420, 222, t, 5, 50, '#1E9E8A', '#27C2A0'); pot(p, 'terrace.plant', 1420, 240, 40, '#ED4BA4');
        p.rect('laundry', 350, 150, 4, 52, '#4B3FA8').rect('laundry', 560, 150, 4, 52, '#4B3FA8').rect('laundry', 350, 156, 214, 2, '#F4F8FF');
        [['#ED4BA4', 372], ['#FFD244', 420], ['#F4F8FF', 468], ['#22B8C4', 512]].forEach(([c, x], i) => p.poly('laundry', [[x, 158], [x + 34, 158], [x + 34 + 4 * Math.sin(t * 1.2 + i), 196], [x + 4 * Math.sin(t * 1.2 + i), 196]], c));
      },
      midground(p, t) {
        const win = (x, y, w, h, lit, shut) => { p.rrect('window', x - 6, y - 6, w + 12, h + 12, 6, '#FFF6E0').rect('window', x, y, w, h, lit ? '#FFE9A8' : '#3A2A8C'); if (shut) for (let k = 0; k < h / 12; k++) p.rect('window', x, y + k * 12, w, 6, '#8CAAF7', 0.5); else p.rect('window', x + w / 2 - 2, y, 4, h, '#FFF6E0').poly('window', [[x, y], [x + w * 0.5, y], [x, y + h * 0.7]], '#FFFFFF', 0.12); p.rect('window', x - 10, y + h + 4, w + 20, 8, '#FFF6E0'); };
        const door = (x, c, ix = 108) => { p.rrect('entrance', x - 10, 618, 110, 212, 10, '#FFF6E0').rrect('entrance', x, 630, 90, 200, 6, c).rrect('entrance', x + 12, 646, 66, 70, 6, '#BFEFFF', 0.7).rect('entrance', x + 70, 736, 8, 30, '#FFD244').rect('entrance', x - 18, 822, 126, 10, '#D5C2A8').rrect('entrance.intercom', x + ix, 690, 26, 44, 5, '#2A1150').circle('entrance.intercom', x + ix + 13, 702, 6, '#8CE4F0').rect('entrance.intercom', x + ix + 6, 714, 14, 3, '#8CAAF7').rect('entrance.intercom', x + ix + 6, 722, 14, 3, '#8CAAF7').poly('entrance', [[x - 20, 610], [x + 110, 610], [x + 100, 596], [x - 10, 596]], '#2A1150', 0.5); };
        // overscan building left
        p.rect('bldg-a', X0, 340, 570, 500, '#F7C4A0').rect('bldg-a', X0, 330, 574, 14, '#FFF6E0'); for (let k = 0; k < 3; k++) { win(X0 + 60 + k * 180, 400, 90, 110, k === 1); win(X0 + 60 + k * 180, 590, 90, 130, false, true); }
        // B · open shop (awning, lit interior, produce stand) + apartment entrance 1
        p.rect('shop', 150, 372, 640, 468, '#FFB45E').rect('shop', 750, 372, 40, 468, '#C2551A', 0.22).rect('shop', 144, 360, 652, 16, '#FFF6E0').rect('shop', 150, 580, 640, 8, '#E8843A', 0.5);
        win(210, 404, 96, 96, true); win(390, 404, 96, 96, false); win(570, 404, 96, 96, true); p.rect('shop.balcony', 372, 496, 132, 8, '#2A1150'); for (let k = 0; k < 7; k++) p.rect('shop.balcony', 376 + k * 20, 458, 4, 40, '#2A1150'); p.rect('shop.balcony', 372, 456, 132, 5, '#2A1150'); leaves(p, 'shop.balcony', 398, 458, t, 4, 34, '#1E9E8A', '#27C2A0');
        p.rrect('shop.sign', 214, 504, 424, 64, 10, '#2A1150').rrect('shop.sign', 226, 512, 400, 48, 6, '#FFF6E0').circle('shop.sign', 204, 536, 8, '#FFD244').circle('shop.sign', 648, 536, 8, '#FFD244');
        p.rect('shop.inside', 214, 610, 424, 220, lin(610, 830, [[0, '#FFE9A8'], [1, '#FFC06A']])).rect('shop.inside', 214, 760, 250, 70, '#C2551A').rect('shop.inside', 214, 752, 250, 10, '#FFF6E0');
        for (let r = 0; r < 2; r++) { p.rect('shop.inside', 226, 660 + r * 46, 226, 6, '#C2551A'); for (let k = 0; k < 7; k++) p.rrect('shop.inside', 232 + k * 31, 634 + r * 46, 24, 26, 5, ['#E8504A', '#27B5A0', '#FFD244', '#6535A8'][(k + r) % 4]); }
        p.rect('shop.inside', 476, 610, 10, 220, '#FFF6E0').rect('shop.door', 486, 610, 152, 220, '#FFD98A', 0.55).rect('shop.door', 618, 610, 20, 220, '#FFF6E0', 0.8);
        for (let k = 0; k < 9; k++) p.poly('shop.awning', [[196 + k * 51.6, 572], [247.6 + k * 51.6, 572], [239.6 + k * 51.6 + (k - 4) * 2, 640], [188 + k * 51.6 + (k - 4) * 2, 640]], k % 2 ? '#FFF6E0' : '#E8504A'); for (let k = 0; k < 9; k++) p.circle('shop.awning', 214 + k * 51.6 + (k - 4) * 2, 640 + 1.5 * Math.sin(t * 1.4 + k), 26, k % 2 ? '#FFF6E0' : '#E8504A'); p.rect('shop.awning', 190, 566, 476, 10, '#B5383A');
        p.rect('shop.stand', 508, 786, 118, 44, '#7A4A2A').poly('shop.stand', [[500, 786], [634, 786], [626, 764], [508, 764]], '#B5803E'); for (let k = 0; k < 5; k++) p.circle('shop.stand', 522 + k * 23, 762, 13, k % 2 ? '#FF851D' : '#E8504A');
        p.poly('shop.board', [[170, 830], [188, 730], [206, 830]], '#2A1150').rrect('shop.board', 164, 738, 48, 72, 4, '#2A1150').rrect('shop.board', 170, 744, 36, 52, 3, '#1E6E6A');
        door(684, '#22B8C4', -38);
        // D · shuttered unit (blank sign, roller door down, closed blinds upstairs)
        p.rect('vacant', 790, 300, 560, 540, '#C9A2C8').rect('vacant', 1312, 300, 38, 540, '#6B3A8C', 0.2).rect('vacant', 784, 288, 572, 16, '#E8D5EC').rect('vacant', 790, 580, 560, 8, '#A07AA8', 0.5);
        for (let k = 0; k < 3; k++) { win(850 + k * 170, 334, 96, 86, false, true); win(850 + k * 170, 448, 96, 40, false, true); }
        p.rrect('vacant.sign', 838, 500, 444, 68, 10, '#6B4A7A').rrect('vacant.sign', 850, 508, 420, 52, 6, '#EDE3F0').rect('vacant.sign', 870, 560, 4, 26, '#6B4A7A').rect('vacant.sign', 1246, 560, 4, 26, '#6B4A7A');
        p.rect('vacant.frame', 846, 590, 428, 240, '#5A3A6E').rect('vacant.shutter', 858, 600, 404, 230, '#9AA8D0'); for (let y = 606; y < 826; y += 16) p.rect('vacant.shutter', 858, y, 404, 7, '#7684B8', 0.8); p.rect('vacant.shutter', 858, 816, 404, 14, '#5B678F').rrect('vacant.shutter', 1040, 812, 40, 12, 4, '#2A1150');
        p.rrect('vacant.notice', 982, 632, 156, 106, 8, '#2A1150').rrect('vacant.notice', 990, 640, 140, 90, 4, '#FFFFFF');
        p.poly('vacant.weeds', [[866, 830], [872, 806], [878, 830]], '#27B5A0').poly('vacant.weeds', [[1240, 830], [1248, 800], [1254, 830]], '#1E9E8A');
        door(1356, '#ED4BA4');
        // F · flats (balconies, plants, towels), second entrance belongs here
        p.rect('flats', 1350, 150, 600, 690, '#3FB9D9').rect('flats', 1350, 150, 170, 690, '#2A9FC4').rect('flats', 1344, 138, 612, 16, '#E0F7FF').rect('flats', 1350, 590, 600, 8, '#1E86A8', 0.6);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) { const x = 1560 + k * 190, y = 190 + r * 104; win(x, y, 110, 66, (r + k) % 3 === 0); p.rect('flats.balcony', x - 22, y + 76, 154, 8, '#0E5F80'); for (let j = 0; j < 8; j++) p.rect('flats.balcony', x - 18 + j * 21, y + 44, 4, 34, '#0E5F80'); p.rect('flats.balcony', x - 22, y + 42, 154, 5, '#0E5F80'); if ((r + k) % 2) leaves(p, 'flats.plant', x + 110, y + 44, t, 4, 30, '#1E9E8A', '#27C2A0'); else p.poly('flats.towel', [[x - 10, y + 44], [x + 26, y + 44], [x + 26 + 2 * Math.sin(t + r), y + 72], [x - 10 + 2 * Math.sin(t + r), y + 72]], r % 2 ? '#FFD244' : '#ED4BA4'); }
        for (let r = 0; r < 4; r++) win(1392, 196 + r * 104, 60, 56, r === 2);
        p.rrect('flats.garage', 1540, 628, 360, 202, 8, '#0E5F80'); for (let y = 640; y < 826; y += 22) p.rect('flats.garage', 1552, y, 336, 10, '#1E86A8');
        // overscan building right
        p.rect('bldg-g', 1950, 330, 420, 510, '#FF9E8A').rect('bldg-g', 1944, 318, 432, 16, '#FFF6E0'); for (let k = 0; k < 2; k++) { win(2010 + k * 170, 390, 90, 110, k === 0); win(2010 + k * 170, 600, 90, 130, false, true); }
        // sidewalk, kerb, street
        p.rect('sidewalk', X0, 830, XW, 84, '#F4E3C8').rect('sidewalk', X0, 830, XW, 5, '#FFFFFF', 0.6); for (let x = X0; x < X1; x += 92) p.poly('sidewalk.tile', [[x, 834], [x + 3, 834], [x - 20, 906], [x - 24, 906]], '#C9B090', 0.5); p.rect('sidewalk.tile', X0, 866, XW, 2, '#C9B090', 0.5);
        p.rect('kerb', X0, 906, XW, 18, '#C9B090').rect('kerb', X0, 906, XW, 4, '#FFFFFF', 0.5);
        p.rect('street', X0, 924, XW, 320, lin(924, 1150, [[0, '#5A4A9A'], [1, '#3A2C74']])); for (let x = X0 + 30; x < X1; x += 260) p.poly('street.lane', [[x, 1010], [x + 140, 1010], [x + 150, 1026], [x + 6, 1026]], '#FFE9B8', 0.85);
        p.ellipse('street.manhole', 1180, 968, 44, 10, '#2A1F5E').rect('street.drain', 420, 918, 70, 8, '#2A1F5E');
        // street lamp + hydrant on the far sidewalk
        p.rect('lamp', 1338, 430, 10, 410, '#2A1150').rrect('lamp', 1326, 818, 34, 22, 6, '#2A1150').rrect('lamp', 1290, 424, 60, 10, 5, '#2A1150').rrect('lamp', 1282, 432, 36, 14, 6, '#FFF1B8');
        p.rrect('hydrant', 110, 800, 26, 40, 8, '#E8504A').rrect('hydrant', 104, 812, 38, 10, 4, '#B5383A').circle('hydrant', 123, 798, 11, '#E8504A');
      },
      foreground(p, t) {
        const D = '#241048', R = '#FFD98A', sw = Math.sin(t * 0.8) * 5;
        p.ribbon('trunk', [[10, 1260], [20, 820], [34, 420], [10, 60], [0, -160]], [110, 82, 70, 64, 60], D).ribbon('trunk', [[34, 430], [130, 250], [230, 150]], [30, 20, 6], D).ribbon('trunk', [[70, 1240], [78, 820], [86, 440]], [8, 7, 5], R, 0.3);
        [[-230, 60, 150], [-40, -20, 190], [170, 40, 150], [300, 120, 110], [-330, 180, 120], [90, 150, 120], [420, 40, 90]].forEach(([x, y, r], i) => p.circle('canopy', x + sw * (1 + i * 0.1), y, r, i % 2 ? '#12525E' : '#0E4450'));
        [[-150, 150, 30], [40, 220, 60], [240, 190, -20], [360, 150, 40], [150, 60, 10], [-60, 80, -40]].forEach(([x, y, a], i) => p.ellipse('canopy.leaf', x + sw * 1.4, y, 46, 17, '#27B5A0', 0.5, a * DEG + 0.06 * Math.sin(t * 1.3 + i)));
        p.rect('trunk.grate', -190, 1060, 420, 200, '#1A0A38');
        // bus shelter edge (right): roof slab, post, glass panel, bench end
        p.rrect('shelter.roof', 1830, 300, 640, 34, 10, D).rect('shelter.roof', 1836, 300, 620, 5, R, 0.5).rect('shelter.post', 1866, 334, 26, 900, D).rect('shelter.post', 1866, 334, 5, 900, R, 0.35);
        p.rect('shelter.glass', 1892, 380, 520, 560, '#BFEFFF', 0.16).poly('shelter.glass', [[1900, 380], [2010, 380], [1920, 940], [1892, 940]], '#FFFFFF', 0.08).rect('shelter.glass', 1892, 372, 520, 10, D).rect('shelter.glass', 1892, 936, 520, 12, D);
        p.rrect('shelter.bench', 1900, 1000, 520, 26, 10, D).rect('shelter.bench', 1960, 1026, 22, 220, D);
      },
    },
  }),

  // ================================================================== 5 · Fábrica em operação
  factory_floor: base({
    id: 'factory_floor', label: 'Fábrica em operação', tags: ['ações', 'custos', 'lucros', 'dividendos', 'reinvestimento'], light: 'cool metal + warm task lights', dominant: '#3A2C8C',
    cameraUse: 'Revelação lateral breve ao longo da produção, depois manter', groundY: 934, camera: { x: [-150, 150], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.6, 'back wall, steel trusses, high windows, receiving door, open loading door at dispatch (opaque base)'), L('midground', 'midground', 1, 'floor with route markings: receiving pallets → press station → conveyor → packing robot → packaged goods at dispatch (action plane)'), L('foreground', 'foreground', 1.3, 'visitor walkway deck and a short safety rail on the near edge (passes in front of characters)', true)],
    presenter: { x: 1010, y: 934, facing: 0 }, overlaySafe: { x: 880, y: 340, w: 300, h: 190 },
    surfaces: { station_panel_1: { layer: 'midground', x: 498, y: 474, w: 84, h: 60, desc: 'painel da estação 1 (em branco)' }, station_panel_2: { layer: 'midground', x: 1396, y: 566, w: 96, h: 64, desc: 'painel da estação 2 (em branco)' }, production_board: { layer: 'background', x: 910, y: 366, w: 240, h: 140, desc: 'quadro de produção na parede (em branco)' } },
    reveal: [{ t: 0, x: -150 }, { t: 3.0, x: 0 }],
    build: {
      background(p, t) {
        p.rect('wall', X0, Y0, XW, YH, lin(0, 700, [[0, '#2B1F7A'], [1, '#4332A0']])).rect('roof', X0, Y0, XW, 270, '#1A1250');
        for (let x = X0 + 30; x < X1; x += 250) { p.rrect('window', x, 150, 206, 150, 8, lin(150, 300, [[0, '#BFF4F8'], [1, '#33B9D7']])).rect('window', x + 66, 150, 6, 150, '#2B1F7A').rect('window', x + 134, 150, 6, 150, '#2B1F7A').rect('window', x, 222, 206, 6, '#2B1F7A').poly('window.shaft', [[x, 300], [x + 206, 300], [x + 330, 700], [x + 60, 700]], '#C8F7F1', 0.05); }
        p.rect('truss', X0, 36, XW, 14, '#0E0838').rect('truss', X0, 122, XW, 12, '#0E0838'); for (let x = X0; x < X1; x += 120) p.poly('truss', [[x, 50], [x + 10, 50], [x + 70, 122], [x + 60, 122]], '#0E0838').poly('truss', [[x + 60, 122], [x + 70, 122], [x + 130, 50], [x + 120, 50]], '#0E0838');
        for (let x = X0 + 150; x < X1; x += 500) { p.rect('highbay', x - 2, 134, 4, 30, '#0E0838').poly('highbay', [[x - 34, 190], [x - 16, 162], [x + 16, 162], [x + 34, 190]], '#5B78FF'); glow(p, 'highbay.glow', x, 196, 170, '#8CE4F0', 0.3 + 0.04 * Math.sin(t * 1.3 + x)); }
        for (let x = X0 + 10; x < X1; x += 520) p.rect('column', x, 134, 36, 560, '#241A66').rect('column', x, 134, 8, 560, '#5B78FF', 0.35).rect('column', x - 8, 640, 52, 60, '#1A1250');
        p.rect('pipe', X0, 320, XW, 10, '#5B78FF').rect('pipe', X0, 322, XW, 3, '#8CAAF7', 0.7); for (let x = X0 + 90; x < X1; x += 260) p.rrect('pipe', x, 316, 14, 18, 3, '#8CAAF7');
        p.rect('wall.band', X0, 596, XW, 110, '#241A66').rect('wall.band', X0, 596, XW, 6, '#FFD244', 0.85);
        // receiving door (left, closed roller) and bridge crane with hook over receiving
        p.rrect('receiving-door', 20, 344, 330, 356, 10, '#FFD244').rect('receiving-door', 36, 360, 298, 340, '#5A49C4'); for (let y = 366; y < 696; y += 20) p.rect('receiving-door', 36, y, 298, 8, '#4332A0'); for (let k = 0; k < 4; k++) p.rrect('receiving-door', 62 + k * 66, 430, 44, 30, 5, '#8CE4F0', 0.8);
        const hx = 250 + 50 * Math.sin(t * 0.35); p.rect('crane', X0, 262, 1100, 14, '#FFD244').rrect('crane', hx - 40, 254, 80, 34, 6, '#FF851D').rect('crane', hx - 1.5, 288, 3, 70, '#DCE6FF').fill('crane', p.P().M(hx - 4, 358).L(hx + 4, 358).L(hx + 4, 372).Q(hx + 4, 386, hx - 10, 384).L(hx - 10, 378).Q(hx - 3, 378, hx - 4, 370).Z(), '#DCE6FF');
        // electrical cabinet, extinguisher, blank dispatch board on the wall
        p.rrect('cabinet', 420, 420, 96, 176, 6, '#5B78FF').rect('cabinet', 432, 434, 72, 60, '#241A66').circle('cabinet', 448, 520, 7, '#FFD244').circle('cabinet', 472, 520, 7, '#ED4BA4', 0.5 + 0.5 * Math.sin(t * 2) ** 2).rect('cabinet', 500, 480, 5, 40, '#241A66');
        p.rrect('extinguisher', 1196, 520, 26, 66, 8, '#E8504A').rect('extinguisher', 1204, 508, 10, 14, '#2A1150');
        p.rrect('board', 900, 356, 260, 160, 8, '#8CAAF7').rrect('board', 910, 366, 240, 140, 4, '#F4F8FF').rect('board', 920, 516, 220, 8, '#5B78FF').circle('board', 940, 520, 5, '#ED4BA4').circle('board', 958, 520, 5, '#FFD244');
        // dispatch: open loading door with daylight and the back of a truck
        p.rrect('loading-door', 1560, 290, 380, 410, 10, '#FFD244'); for (let k = 0; k < 9; k++) p.poly('loading-door', [[1560 + k * 44, 290], [1582 + k * 44, 290], [1560 + k * 44, 312]], '#2A1150', 0.8);
        p.rect('loading-door.light', 1580, 312, 340, 388, lin(312, 700, [[0, '#BFF4F8'], [0.5, '#FFF6D0'], [1, '#FFD98A']])); for (let y = 312; y < 372; y += 16) p.rect('loading-door.shutter', 1580, y, 340, 9, '#5A49C4'); p.rect('loading-door.shutter', 1580, 372, 340, 10, '#2A1150');
        p.rrect('truck', 1640, 440, 240, 230, 8, '#F4F8FF').rect('truck', 1756, 440, 6, 230, '#8CAAF7').rect('truck', 1640, 440, 240, 12, '#DCE6FF').rrect('truck', 1700, 540, 44, 10, 4, '#8CAAF7').rrect('truck', 1776, 540, 44, 10, 4, '#8CAAF7').rect('truck', 1630, 668, 260, 16, '#2A1150').circle('truck', 1668, 676, 9, '#E8504A').circle('truck', 1852, 676, 9, '#E8504A').rect('truck.ramp', 1620, 684, 280, 16, '#8CAAF7');
        glow(p, 'loading-door.glow', 1750, 560, 520, '#FFF1B8', 0.26);
      },
      midground(p, t) {
        const Y = '#FFD244', N = '#140D45', press = Math.max(0, Math.sin(t * 2.2)) ** 3;
        p.rect('floor', X0, 690, XW, 560, lin(690, 1150, [[0, '#4A3AA8'], [0.25, '#33277E'], [1, '#150E45']])).rect('floor', X0, 690, XW, 6, '#8CAAF7', 0.5);
        for (let x = X0; x < X1; x += 276) p.poly('floor.joint', [[x, 696], [x + 3, 696], [960 + (x - 960) * 1.5 + 5, Y1], [960 + (x - 960) * 1.5 - 5, Y1]], '#0E0838', 0.35);
        [770, 880, 1040].forEach((y, i) => p.rect('floor.joint', X0, y, XW, 2 + i, '#0E0838', 0.35));
        // route markings: receiving → station 1 → station 2 → dispatch (readable without text)
        p.rect('route', 150, 850, 1650, 12, Y, 0.95); for (let x = 420; x < 1760; x += 280) p.poly('route.arrow', [[x, 836], [x + 22, 836], [x + 46, 856], [x + 22, 876], [x, 876], [x + 24, 856]], Y); p.ring('route', 150, 856, 30, 18, Y).circle('route', 150, 856, 9, Y).rect('route', 1800, 834, 44, 44, Y).rect('route', 1812, 846, 20, 20, N);
        for (const [x, w] of [[30, 380], [450, 380], [1170, 370], [1560, 400]]) { p.rect('zone', x, 800, w, 5, Y, 0.55).rect('zone', x, 800, 5, 34, Y, 0.55).rect('zone', x + w - 5, 800, 5, 34, Y, 0.55); }
        for (let x = X0; x < X1; x += 120) p.poly('walk-lane', [[x, 1000], [x + 60, 1000], [x + 52, 1012], [x - 8, 1012]], '#F4F8FF', 0.4);
        // 1 · receiving: pallet with sacks, steel coils, drum (cool light)
        glow(p, 'receiving.glow', 200, 640, 330, '#8CE4F0', 0.22);
        p.rect('receiving.pallet', 40, 786, 250, 10, '#C2773A').rect('receiving.pallet', 40, 806, 250, 8, '#C2773A').rect('receiving.pallet', 48, 796, 22, 10, '#8A4A2A').rect('receiving.pallet', 154, 796, 22, 10, '#8A4A2A').rect('receiving.pallet', 260, 796, 22, 10, '#8A4A2A');
        for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) p.rrect('receiving.sack', 48 + k * 118 + (r % 2) * 8, 746 - r * 40, 112, 40, 14, r % 2 ? '#EFD3A0' : '#FFE3AE').rect('receiving.sack', 60 + k * 118 + (r % 2) * 8, 764 - r * 40, 88, 3, '#C9A56E', 0.7);
        for (let k = 0; k < 2; k++) { const cx = 344, cy = 772 - k * 78; p.circle('receiving.coil', cx, cy, 40, '#8CAAF7').ring('receiving.coil', cx, cy, 32, 26, '#5B78C9').ring('receiving.coil', cx, cy, 20, 15, '#5B78C9').circle('receiving.coil', cx, cy, 10, '#241A66'); }
        p.rect('receiving.chock', 300, 806, 88, 8, '#8A4A2A');
        // 2 · workstation 1: press (ram moves), control panel, warm task light, parts bin
        glow(p, 'press.glow', 700, 560, 300, '#FFB060', 0.42);
        p.ellipse('press.shadow', 640, 826, 210, 16, '#0E0838', 0.5).rrect('press.base', 480, 660, 320, 164, 14, '#4A63F0').rect('press.base', 480, 780, 320, 44, '#2B41C9').rrect('press.column', 486, 380, 108, 290, 10, '#3550E6').rrect('press.head', 486, 372, 300, 92, 14, '#5B78FF').rect('press.head', 486, 372, 300, 8, '#8CAAF7', 0.8);
        p.rect('press.ram', 664, 464, 64, 52 + 44 * press, '#DCE6FF').rect('press.ram', 652, 516 + 44 * press, 88, 22, N).rect('press.table', 620, 610, 176, 50, N).rect('press.table', 636, 600, 144, 12, '#8CAAF7').ellipse('press.part', 708, 598, 34, 6, '#FF851D');
        p.rrect('press.panel', 492, 468, 96, 132, 8, N).rrect('press.panel', 498, 474, 84, 60, 4, '#0C1560').circle('press.panel', 514, 556, 8, '#27B5A0').circle('press.panel', 540, 556, 8, Y).circle('press.panel', 566, 556, 8, '#E8504A', 0.5 + 0.5 * Math.sin(t * 2.2) ** 2).rrect('press.panel', 506, 574, 68, 14, 4, '#3550E6');
        p.capsule('press.lamp', 786, 396, 838, 356, 5, N).poly('press.lamp', [[820, 336], [868, 352], [856, 388], [806, 372]], Y).poly('press.lamp.light', [[806, 372], [856, 388], [800, 600], [640, 600]], '#FFE3A0', 0.12);
        p.rect('press.bin', 806, 768, 84, 54, '#241A66').rect('press.bin', 800, 762, 96, 10, '#5B78FF'); for (let k = 0; k < 4; k++) p.ellipse('press.bin', 822 + k * 17, 760 - (k % 2) * 6, 15, 5, '#FF851D');
        for (let k = 0; k < 6; k++) p.poly('press.hazard', [[484 + k * 54, 824], [511 + k * 54, 824], [497 + k * 54, 810], [484 + k * 54, 810]], Y, 0.9);
        // conveyor with moving parts
        p.rrect('conveyor', 884, 742, 320, 28, 14, N).rect('conveyor', 898, 738, 292, 6, '#5B78FF'); for (let k = 0; k < 9; k++) p.circle('conveyor', 904 + k * 35, 756, 8, '#5B78FF', 0.8); for (const x of [910, 1160]) p.rect('conveyor', x, 770, 14, 56, '#241A66');
        for (let i = 0; i < 4; i++) { const x = 900 + ((t * 44 + i * 74) % 290); p.ellipse('conveyor.part', x, 734, 22, 6, '#FF851D').ellipse('conveyor.part', x, 732, 12, 3, '#FFB060'); }
        // 3 · workstation 2: packing robot arm, open carton, control panel on a post, warm task light
        glow(p, 'pack.glow', 1330, 600, 300, '#FFB060', 0.4);
        const a1 = (-62 + 10 * Math.sin(t * 0.9)) * DEG, a2 = (28 + 16 * Math.sin(t * 0.9 + 0.8)) * DEG, e = [1262 + Math.cos(a1) * 130, 668 + Math.sin(a1) * 130], g = [e[0] + Math.cos(a2) * 110, e[1] + Math.sin(a2) * 110];
        p.ellipse('pack.shadow', 1340, 826, 200, 16, '#0E0838', 0.5).rect('pack.table', 1200, 724, 300, 22, '#5B78FF').rect('pack.table', 1200, 724, 300, 5, '#8CAAF7', 0.8).rect('pack.table', 1214, 746, 16, 80, '#241A66').rect('pack.table', 1470, 746, 16, 80, '#241A66').rect('pack.table', 1214, 790, 272, 8, '#241A66');
        p.rrect('pack.robot', 1226, 668, 74, 56, 10, N).capsule('pack.robot', 1262, 668, e[0], e[1], 16, Y).capsule('pack.robot', e[0], e[1], g[0], g[1], 12, Y).circle('pack.robot', 1262, 668, 20, N).circle('pack.robot', e[0], e[1], 15, N).circle('pack.robot', g[0], g[1], 11, N).rect('pack.robot', g[0] - 14, g[1] + 6, 6, 22, N).rect('pack.robot', g[0] + 8, g[1] + 6, 6, 22, N).ellipse('pack.robot', g[0], g[1] + 30, 18, 5, '#FF851D');
        p.rect('pack.carton', 1366, 664, 96, 60, '#E8943E').poly('pack.carton', [[1366, 664], [1346, 644], [1360, 640], [1380, 664]], '#F2A85A').poly('pack.carton', [[1462, 664], [1482, 644], [1468, 640], [1448, 664]], '#F2A85A').rect('pack.carton', 1366, 700, 96, 24, '#C2773A', 0.6);
        p.rect('pack.panel', 1510, 640, 12, 186, '#241A66').rrect('pack.panel', 1388, 556, 112, 84, 8, N).rrect('pack.panel', 1396, 566, 96, 64, 4, '#0C1560').rect('pack.panel', 1496, 600, 20, 8, N).circle('pack.panel', 1524, 660, 8, '#27B5A0', 0.6 + 0.4 * Math.sin(t * 1.6) ** 2);
        p.capsule('pack.lamp', 1210, 700, 1190, 470, 5, N).capsule('pack.lamp', 1190, 470, 1250, 430, 5, N).poly('pack.lamp', [[1236, 410], [1286, 426], [1274, 460], [1224, 444]], Y).poly('pack.lamp.light', [[1224, 444], [1274, 460], [1440, 724], [1220, 724]], '#FFE3A0', 0.1);
        // 4 · dispatch: packaged goods on pallets (taped cartons, blank label squares)
        for (const [px, cols, rows] of [[1560, 3, 3], [1850, 3, 2], [2130, 2, 3]]) { p.rect('dispatch.pallet', px, 800, cols * 86 + 8, 9, '#C2773A').rect('dispatch.pallet', px, 818, cols * 86 + 8, 8, '#C2773A').rect('dispatch.pallet', px + 6, 809, 22, 9, '#8A4A2A').rect('dispatch.pallet', px + cols * 86 - 20, 809, 22, 9, '#8A4A2A');
          for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const x = px + 4 + k * 86, y = 800 - (r + 1) * 70; p.rect('dispatch.carton', x, y, 84, 68, (r + k) % 2 ? '#F29A3E' : '#E8873A').rect('dispatch.carton', x + 36, y, 12, 68, '#FFE3AE', 0.75).rect('dispatch.carton', x, y + 56, 84, 12, '#B5652E', 0.5).rrect('dispatch.carton', x + 54, y + 12, 22, 22, 3, '#FFFFFF', 0.9); }
          p.rect('dispatch.wrap', px + 2, 800 - rows * 70, cols * 86 + 2, rows * 70, '#FFFFFF', 0.08).poly('dispatch.wrap', [[px + 2, 800 - rows * 70], [px + 60, 800 - rows * 70], [px + 2, 800 - rows * 70 + 150]], '#FFFFFF', 0.1); }
        p.ellipse('dispatch.shadow', 1700, 830, 170, 12, '#0E0838', 0.45);
      },
      foreground(p, t) {
        const D = '#150A3A', Y = '#FFD244';
        p.rect('walkway', X0, 1128, XW, 140, D).rect('walkway', X0, 1128, XW, 6, Y, 0.6); for (let x = X0; x < X1; x += 46) p.rect('walkway.grate', x, 1146, 30, 5, '#2A1F6E', 0.9).rect('walkway.grate', x + 20, 1170, 30, 5, '#2A1F6E', 0.9);
        p.rect('walkway.kick', X0, 1098, 1150, 34, '#1E1250');
        p.rrect('rail', X0, 946, 1190, 26, 13, D).rect('rail', X0, 946, 1176, 6, Y, 0.75).rrect('rail', X0, 1034, 1160, 16, 8, D).rect('rail', X0, 1034, 1150, 4, Y, 0.4);
        for (const x of [-330, -90, 150, 390, 630]) p.rect('rail.post', x, 966, 22, 170, D).rect('rail.post', x, 966, 5, 170, Y, 0.35);
        p.rrect('rail.end', 728, 930, 44, 206, 14, D).rect('rail.end', 728, 944, 7, 186, Y, 0.5).circle('rail.end', 750, 930, 24, D).circle('rail.end', 744, 924, 9, Y, 0.55 + 0.25 * Math.sin(t * 1.8) ** 2);
        for (let k = 0; k < 6; k++) p.poly('rail.hazard', [[-390 + k * 200, 1098], [-357 + k * 200, 1098], [-377 + k * 200, 1132], [-410 + k * 200, 1132]], Y, 0.6); // on the kick plate only
      },
    },
  }),

  // ================================================================== 6 · Porto de cargas
  cargo_port: base({
    id: 'cargo_port', label: 'Porto de cargas', tags: ['câmbio', 'exportadoras', 'comércio exterior'], light: 'hazy golden hour', dominant: '#FF8A45',
    cameraUse: 'Revelação suave do cais em direção ao navio', groundY: 890, camera: { x: [-150, 150], y: [-20, 20], zoom: [1, 1.08] },
    layers: [L('background', 'background', 0.12, 'sky, low sun, cloud bands, far hills (opaque base)'), L('horizon', 'background', 0.4, 'hazy horizon water, sun reflection, distant cranes, far ship, breakwater light'), L('midground', 'midground', 1, 'moored ship with containers, waterline, gantry crane, container stacks, working quay (action plane)'), L('foreground', 'foreground', 1.35, 'quay bollard with mooring rope and a coil of rope (passes in front of characters)', true)],
    presenter: { x: 520, y: 890, facing: 24 }, overlaySafe: { x: 80, y: 60, w: 780, h: 330 },
    surfaces: { container_panel: { layer: 'midground', x: 1652, y: 716, w: 150, h: 56, desc: 'lateral de contêiner claro no cais (em branco)' }, quay_sign: { layer: 'midground', x: 1014, y: 706, w: 132, h: 72, desc: 'placa do cais (em branco)' } },
    reveal: [{ t: 0, x: -140 }, { t: 3.4, x: 0 }],
    build: {
      background(p, t) {
        p.rect('sky', X0, Y0, XW, YH, lin(-120, 680, [[0, '#5A3FA8'], [0.35, '#C24C8E'], [0.62, '#FF7F45'], [0.85, '#FFB05A'], [1, '#FFE0A0']]));
        glow(p, 'sun.glow', 640, 610, 560, '#FFF3C4', 0.85); p.circle('sun', 640, 610, 74 + 1.5 * Math.sin(t * 0.8), '#FFF0B0');
        [[300, 190, 300, 5], [1250, 130, 380, 3], [1850, 270, 260, 6], [-150, 330, 240, 4], [900, 380, 200, 5]].forEach(([x, y, w, v], i) => { const cx = wrap(x + v * t, X0 - 300, X1 + 300); p.capsule('cloud', cx - w, y, cx + w, y, 9, i % 2 ? '#FFD9A8' : '#FFB98A', 0.6).capsule('cloud', cx - w * 0.5, y - 16, cx + w * 0.3, y - 16, 7, '#FFD9A8', 0.45); });
        p.fill('hills', p.P().M(X0, 700).L(X0, 628).Q(-150, 580, 80, 622).Q(300, 650, 520, 640).L(1100, 646).Q(1400, 600, 1700, 630).Q(2050, 590, X1, 620).L(X1, 700).Z(), '#F28A5A', 0.8).rect('sea-base', X0, 660, XW, 600, '#F2A05A');
      },
      horizon(p, t) {
        p.rect('water', X0, 664, XW, 600, lin(664, 900, [[0, '#FFC27A'], [0.35, '#E8707A'], [1, '#6A2F8A']])).rect('water', X0, 664, XW, 4, '#FFE9C4', 0.8);
        for (let i = 0; i < 9; i++) { const w = 60 + i * 34 + 14 * Math.sin(t * 1.1 + i * 1.7); p.rrect('water.sun', 640 - w / 2 + 10 * Math.sin(t * 0.7 + i), 674 + i * 13, w, 5, 2.5, '#FFF3C4', 0.7 - i * 0.06); }
        for (let i = 0; i < 22; i++) { const x = X0 + hash01(i * 3.7) * XW, y = 680 + hash01(i * 9.3) * 90; p.rrect('water.ripple', x + 8 * Math.sin(t * 0.8 + i), y, 40 + hash01(i) * 50, 3, 1.5, '#FFE9C4', 0.3); }
        const crane = (x, s, a) => p.rect('far-crane', x, 664 - 110 * s, 6 * s, 110 * s, '#C24C7A', a).rect('far-crane', x + 44 * s, 664 - 110 * s, 6 * s, 110 * s, '#C24C7A', a).rect('far-crane', x - 50 * s, 664 - 116 * s, 150 * s, 7 * s, '#C24C7A', a).poly('far-crane', [[x + 20 * s, 664 - 116 * s], [x + 30 * s, 664 - 150 * s], [x + 36 * s, 664 - 116 * s]], '#C24C7A', a);
        [[-260, 1, 0.7], [-60, 0.8, 0.6], [1180, 0.7, 0.55], [1420, 0.9, 0.6], [1640, 0.75, 0.55], [2060, 1, 0.7]].forEach(([x, s, a]) => crane(x, s, a));
        p.poly('far-ship', [[150, 652], [470, 652], [450, 670], [170, 670]], '#B5447A', 0.8).rect('far-ship', 190, 636, 190, 16, '#C8577A', 0.8).rect('far-ship', 400, 620, 36, 32, '#B5447A', 0.8);
        p.rect('breakwater', X0, 656, 330, 12, '#B5447A', 0.85).rect('breakwater', -110, 596, 12, 62, '#F4F8FF', 0.85).circle('breakwater', -104, 592, 9, '#FFF3C4', 0.5 + 0.5 * Math.sin(t * 1.5) ** 2);
      },
      midground(p, t) {
        const NV = '#141F73', CR = '#2A4BE0';
        // near water behind the quay edge
        p.rect('water', X0, 742, XW, 80, lin(742, 810, [[0, '#7A3A8C'], [1, '#3F1F6E']])); for (let i = 0; i < 14; i++) p.rrect('water.ripple', X0 + i * 200 + 12 * Math.sin(t * 0.9 + i), 756 + (i % 3) * 14, 70, 3, 1.5, '#FFB98A', 0.45);
        // moored ship: hull, boot-top, deck, bridge (overscan right) — containers repeat one module
        p.fill('ship.hull', p.P().M(742, 548).L(X1, 548).L(X1, 776).L(852, 776).Q(800, 730, 742, 548).Z(), NV).poly('ship.hull', [[836, 742], [X1, 742], [X1, 776], [852, 776]], '#E8504A').rect('ship.hull', 760, 548, 1600, 9, '#DCE6FF').poly('ship.hull', [[750, 566], [X1, 566], [X1, 574], [753, 574]], '#2B41C9', 0.6);
        p.circle('ship.hull', 812, 610, 9, '#0B1150').rect('ship.hull', 808, 610, 8, 44, '#8CAAF7', 0.8).rrect('ship.name', 880, 590, 170, 30, 6, '#2B41C9');
        for (let i = 0; i < 9; i++) p.circle('ship.porthole', 1120 + i * 150, 606, 7, '#FFD98A', 0.85);
        p.rect('ship.bridge', 1980, 320, 240, 232, '#F4F8FF').rect('ship.bridge', 1960, 300, 280, 26, '#DCE6FF').rect('ship.bridge', 1996, 344, 208, 22, '#243CDB').rect('ship.bridge', 2060, 240, 70, 62, '#E8504A').rect('ship.bridge', 2060, 240, 70, 14, NV);
        for (let c = 0; c < 9; c++) { const tiers = 1 + Math.floor(hash01(c * 4.7 + 1) * 3.2); for (let r = 0; r < Math.min(3, tiers); r++) container(p, 900 + c * 116, 548 - r * 48, 114, 48, CONT[Math.floor(hash01(c * 7.3 + r * 3.1) * CONT.length)]); }
        p.ribbon('ship.mooring', [[790, 598], [720, 700], [648, 804]], [3, 3, 3], '#FFE3AE').ribbon('ship.mooring', [[1500, 640], [1330, 740], [1240, 812]], [3, 3, 3], '#FFE3AE');
        // working quay
        p.rect('quay', X0, 800, XW, 460, lin(800, 1120, [[0, '#7A4F9A'], [0.3, '#57337F'], [1, '#2A1750']])).rect('quay.edge', X0, 800, XW, 16, '#FFD244'); for (let x = X0; x < X1; x += 80) p.poly('quay.edge', [[x, 800], [x + 40, 800], [x + 30, 816], [x - 10, 816]], '#3A1F5E');
        p.rect('quay.rail', X0, 848, XW, 5, '#2A1750').rect('quay.rail', X0, 1016, XW, 8, '#2A1750'); for (let x = X0 + 20; x < X1; x += 240) p.poly('quay.lane', [[x, 944], [x + 120, 944], [x + 128, 956], [x + 6, 956]], '#FFE3AE', 0.6);
        p.ellipse('quay.puddle', 880, 1000, 170, 16, '#FFB98A', 0.18);
        p.ellipse('quay.bollard', 646, 826, 30, 8, '#2A1750', 0.6).rrect('quay.bollard', 632, 796, 28, 30, 6, '#FFD244').rrect('quay.bollard', 624, 788, 44, 14, 7, '#3A1F5E');
        p.ellipse('quay.bollard', 1240, 828, 30, 8, '#2A1750', 0.6).rrect('quay.bollard', 1226, 798, 28, 30, 6, '#FFD244').rrect('quay.bollard', 1218, 790, 44, 14, 7, '#3A1F5E');
        // blank quay sign
        p.rect('quay.sign', 1074, 786, 10, 76, '#3A1F5E').rrect('quay.sign', 1004, 696, 152, 92, 8, '#3A1F5E').rrect('quay.sign', 1014, 706, 132, 72, 4, '#FFFFFF').ellipse('quay.sign', 1079, 864, 34, 7, '#2A1750', 0.6);
        // ship-to-shore gantry crane: legs, bracing, boom over the ship, trolley with a hanging container
        const tx = 1060 + 46 * Math.sin(t * 0.4), bob = 6 * Math.sin(t * 0.8);
        p.ellipse('crane.shadow', 1440, 858, 250, 12, '#2A1750', 0.5);
        p.rect('crane.leg', 1280, 250, 30, 600, CR).rect('crane.leg', 1580, 250, 30, 600, CR).rect('crane.leg', 1280, 250, 7, 600, '#8CAAF7', 0.5).rect('crane.leg', 1580, 250, 7, 600, '#8CAAF7', 0.5);
        p.ribbon('crane.brace', [[1296, 440], [1594, 760]], [7, 7], CR).ribbon('crane.brace', [[1594, 440], [1296, 760]], [7, 7], CR).rect('crane.beam', 1280, 428, 330, 22, CR).rect('crane.beam', 1262, 756, 366, 26, CR).rect('crane.bogie', 1262, 838, 66, 20, '#3A1F5E').rect('crane.bogie', 1562, 838, 66, 20, '#3A1F5E');
        p.rect('crane.boom', 880, 228, 860, 30, CR).rect('crane.boom', 880, 228, 860, 6, '#8CAAF7', 0.6).rect('crane.boom', 880, 250, 860, 8, '#FFD244'); for (let x = 900; x < 1720; x += 60) p.poly('crane.boom', [[x, 234], [x + 6, 234], [x + 36, 250], [x + 30, 250]], NV, 0.4);
        p.ribbon('crane.stay', [[1445, 96], [900, 228]], [2.5, 2.5], '#DCE6FF').ribbon('crane.stay', [[1445, 96], [1730, 228]], [2.5, 2.5], '#DCE6FF').poly('crane.apex', [[1296, 250], [1445, 86], [1594, 250], [1560, 250], [1445, 124], [1330, 250]], CR).circle('crane.apex', 1445, 84, 7, '#ED4BA4', 0.5 + 0.5 * Math.sin(t * 2.4) ** 2);
        p.rrect('crane.house', 1610, 176, 150, 54, 8, '#F4F8FF').rect('crane.house', 1624, 190, 60, 20, '#243CDB').rrect('crane.cab', tx + 60, 258, 60, 44, 6, '#F4F8FF').rect('crane.cab', tx + 68, 268, 44, 18, '#22B8C4');
        p.rrect('crane.trolley', tx - 50, 252, 100, 18, 5, '#FFD244').rect('crane.cable', tx - 40, 270, 2.5, 96 + bob, '#DCE6FF').rect('crane.cable', tx + 38, 270, 2.5, 96 + bob, '#DCE6FF').rect('crane.spreader', tx - 58, 366 + bob, 116, 8, '#FFD244');
        container(p, tx - 57, 422 + bob, 114, 48, '#FFD244');
        // container stacks on the quay (same module, nearer = larger), one clean light side = replaceable surface
        for (let c = 0; c < 4; c++) for (let r = 0; r < (c === 1 ? 2 : 3); r++) container(p, 1640 + c * 176, 852 - r * 70, 174, 70, c === 0 && r === 1 ? '#F4F8FF' : CONT[(c * 3 + r * 5 + 1) % CONT.length]);
        p.rect('stack.clean', 1652, 716, 150, 56, '#FFFFFF').ellipse('stack.shadow', 1990, 856, 380, 12, '#2A1750', 0.5);
        for (let c = 0; c < 2; c++) for (let r = 0; r < 2 - c; r++) container(p, -400 + c * 176, 852 - r * 70, 174, 70, CONT[(c * 2 + r + 4) % CONT.length]);
        glow(p, 'haze', 640, 700, 900, '#FFD9A0', 0.16);
      },
      foreground(p, t) {
        const D = '#2A0F45', R = '#FF9E5E', sag = 4 * Math.sin(t * 0.7);
        p.ribbon('rope', [[X0, 742], [-120, 800 + sag], [150, 838], [236, 872]], [13, 13, 13, 13], '#7A3A2E').ribbon('rope', [[X0, 736], [-120, 794 + sag], [150, 832]], [3, 3, 3], R, 0.4);
        p.ellipse('bollard.base', 290, 1062, 210, 40, '#1E0A36').rrect('bollard', 214, 800, 152, 270, 30, D).rect('bollard', 224, 820, 12, 230, R, 0.45).rrect('bollard.head', 166, 724, 248, 96, 46, D).rrect('bollard.head', 190, 732, 200, 10, 5, R, 0.55).ellipse('bollard.head', 290, 730, 96, 14, '#4A1F66');
        for (let k = 0; k < 3; k++) p.rrect('bollard.rope', 204, 852 + k * 30, 172, 26, 13, k % 2 ? '#8A4630' : '#7A3A2E').rect('bollard.rope', 214, 856 + k * 30, 150, 4, R, 0.35);
        for (let i = 0; i < 5; i++) { const y = 1090 - i * 26, rx = 190 - i * 5; p.ellipse('coil', 650, y, rx, 44, i % 2 ? '#8A4630' : '#7A3A2E').ellipse('coil', 650, y - 6, rx - 6, 36, R, 0.12); }
        p.ellipse('coil', 650, 980, 112, 24, '#1E0A36').ribbon('coil', [[800, 1010], [900, 1056], [1010, 1070], [1090, 1100]], [13, 13, 12, 10], '#7A3A2E');
      },
    },
  }),
};
export const INVEST_ENV_IDS = Object.keys(INVEST_ENVIRONMENTS);
void YH;
