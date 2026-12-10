import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
const cat = JSON.parse(fs.readFileSync('public/kit/investimentos.json', 'utf8')), out = {};
const load = (f, w, h, tw) => new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><image width="${w}" height="${h}" href="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"/></svg>`, tw ? { fitTo: { mode: 'width', value: tw } } : {}).render();
for (const s of cat.scenes) {
  const [w, h] = s.origin.layerSize, layers = s.layers.map((l) => { const im = load(l.png, w, h), p = im.pixels; let min = 255, op = 0; for (let i = 3; i < p.length; i += 4) { if (p[i] < min) min = p[i]; if (p[i] === 255) op++; } return { id: l.id, order: l.order, stage: l.stage, parallax: l.parallax, size: [im.width, im.height], offset: l.offset, minAlpha: min, opaqueShare: +(op / (w * h)).toFixed(3), svgExists: fs.existsSync(l.file) }; });
  const th = load(s.thumbnail, 480, 270).pixels, st = load(s.still, 1920, 1080, 480).pixels; let d = 0; for (let i = 0; i < th.length; i++) d += Math.abs(th[i] - st[i]);
  out[s.id] = { layers, basePlateOpaque: layers[0].minAlpha === 255, midAndForegroundKeepTransparency: layers.filter((l) => l.stage !== 'background').every((l) => l.minAlpha === 0), thumbnailVsDownscaledStillMeanDiff: +(d / th.length).toFixed(3) };
  out[s.id].pass = out[s.id].basePlateOpaque && out[s.id].midAndForegroundKeepTransparency && layers.every((l) => l.svgExists && l.size[0] === w && l.size[1] === h) && out[s.id].thumbnailVsDownscaledStillMeanDiff < 3;
  console.log(s.id, out[s.id].pass ? 'PASS' : 'FAIL', layers.map((l) => `${l.id}:a${l.minAlpha}/${l.opaqueShare}`).join(' '), 'thumbΔ', out[s.id].thumbnailVsDownscaledStillMeanDiff);
}
fs.writeFileSync('review/invest/layer-files-report.json', JSON.stringify(out, null, 2));
