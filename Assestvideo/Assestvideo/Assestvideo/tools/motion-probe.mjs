// Probe sheet: direct seek(t) renders of shot configs, tiled into one PNG (quick visual review without encoding).
//   node tools/motion-probe.mjs <out.png> <name@t[@x,y,w,h]> [...]     name = file in examples/motions without .json; optional crop = close-up
import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import * as K from '../src/kit/engine.js';
import { sceneToSVG } from '../src/kit/render.js';
const [out, ...specs] = process.argv.slice(2), tw = 640, th = 360, cols = Math.min(4, Math.ceil(Math.sqrt(specs.length)));
let body = '';
specs.forEach((sp, i) => {
  const [name, t, crop] = sp.split('@'), cfg = JSON.parse(fs.readFileSync(`examples/motions/${name}.json`, 'utf8')), x = (i % cols) * tw, y = Math.floor(i / cols) * th;
  const svg = sceneToSVG({ w: 1920, h: 1080, bg: '#09134B', items: [{ k: 'list', list: K.buildShot(cfg, +t).list }] });
  body += svg.replace('<svg ', `<svg x="${x}" y="${y}" `).replace('width="1920" height="1080"', `width="${tw}" height="${th}"`).replace('viewBox="0 0 1920 1080"', `viewBox="${crop ? crop.split(',').join(' ') : '0 0 1920 1080'}"`); // optional close-up: name@t@x,y,w,h
  body += `<rect x="${x}" y="${y}" width="${tw}" height="24" fill="#050929" fill-opacity="0.8"/><text x="${x + 8}" y="${y + 17}" font-family="DejaVu Sans" font-size="14" font-weight="700" fill="#fff">${name} · t=${t} s</text>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${cols * tw}" height="${Math.ceil(specs.length / cols) * th}"><rect width="100%" height="100%" fill="#050929"/>${body}</svg>`;
fs.writeFileSync(out, new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'DejaVu Sans' } }).render().asPng());
console.log('probe:', out, specs.length, 'tiles');
