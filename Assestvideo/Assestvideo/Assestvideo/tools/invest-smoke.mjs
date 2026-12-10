// Headless smoke test of the "Cenários › Investimentos" panel (no runnable browser in this sandbox → jsdom + instrumented Canvas 2D,
// same approach as tools/app-smoke.mjs). Opens each catalog card by ID, toggles locked / subtle parallax / sample data,
// uses seek(t), END, EV, openScene() and the tag search. → review/invest/app-smoke.json        node tools/invest-smoke.mjs
import fs from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const cwd = process.cwd();
fs.writeFileSync('/tmp/invest-smoke-entry.tsx', `import { createRoot } from 'react-dom/client';\nimport App from '${cwd}/src/App.tsx';\nexport function mount(el: HTMLElement) { createRoot(el).render(<App />); }\n`);
await build({ entryPoints: ['/tmp/invest-smoke-entry.tsx'], bundle: true, format: 'esm', platform: 'browser', outfile: '/tmp/invest-smoke-bundle.mjs', jsx: 'automatic', nodePaths: [cwd + '/node_modules'], define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' });

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
const { window } = dom;
const G = globalThis;
G.window = window; G.document = window.document;
Object.defineProperty(G, 'navigator', { value: window.navigator, configurable: true });
for (const k of ['HTMLElement', 'HTMLCanvasElement', 'Node', 'Event', 'MouseEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) G[k] = window[k];
const errors = [];
let fills = 0, clips = 0, texts = 0;
class P2D { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} }
G.Path2D = window.Path2D = P2D;
const ctx = new Proxy({}, {
  get(t, k) {
    if (k === 'fill') return (p) => { if (!(p instanceof P2D) && p !== undefined && typeof p !== 'string') errors.push('fill() with non-Path2D'); fills++; };
    if (k === 'clip') return () => { clips++; };
    if (k === 'fillText') return () => { texts++; };
    if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (k in t) return t[k];
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});
window.HTMLCanvasElement.prototype.getContext = () => ctx;
window.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080 });
window.HTMLCanvasElement.prototype.toBlob = (cb) => cb(new window.Blob(['png']));
window.URL.createObjectURL = () => 'blob:x'; window.URL.revokeObjectURL = () => {};
window.HTMLAnchorElement.prototype.click = () => {};
window.addEventListener('error', (e) => errors.push('window.error: ' + e.message));
process.on('uncaughtException', (e) => errors.push('uncaught: ' + e.message));
const origErr = console.error;
console.error = (...a) => { errors.push('console.error: ' + a.map(String).join(' ').slice(0, 300)); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const btn = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text));
const click = async (text) => { const b = typeof text === 'string' ? btn(text) : text; if (!b) { errors.push('missing button: ' + text); return; } b.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await sleep(50); };
const frameFills = (t) => { const a = fills; window.seek(t); return fills - a; };
const { mount } = await import('/tmp/invest-smoke-bundle.mjs');
mount(document.getElementById('root'));
await sleep(500);
const cards = () => [...document.querySelectorAll('button[data-scene]')];
const res = { cards: cards().map((b) => ({ id: b.dataset.scene, text: b.textContent.trim().slice(0, 90), thumbnailCanvas: !!b.querySelector('canvas') })), scenes: [] };
for (const id of res.cards.map((c) => c.id)) {
  await click(cards().find((b) => b.dataset.scene === id));
  const locked = { fillsPerFrame: frameFills(0.5), sameOnReseek: frameFills(0.5) === frameFills(0.5), END: +(+window.END).toFixed(3), EV: window.EV.map((e) => `${e.name}@${e.t}`) };
  await click('paralaxe sutil');
  const parallax = { fillsPerFrame: frameFills(0.5), END: +(+window.END).toFixed(3), EV: window.EV.map((e) => `${e.name}@${e.t}`) };
  await click('dados de exemplo'); const t0 = texts; window.seek(window.END - 0.2); await sleep(30); const sampleTexts = texts - t0;
  await click('dados de exemplo'); const t1 = texts; window.seek(window.END - 0.2); await sleep(30); const cleanTexts = texts - t1;
  await click('câmera travada');
  res.scenes.push({ id, locked, parallax, sampleTextsDrawn: sampleTexts, textsWithoutSample: cleanTexts, pass: locked.fillsPerFrame > 100 && locked.sameOnReseek && parallax.EV.some((e) => e.startsWith('camera:settled')) && locked.EV.some((e) => e.startsWith('camera:locked')) && sampleTexts > 0 && cleanTexts === 0 });
}
const inp = document.querySelector('input[aria-label="buscar cenário"]');
Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(inp, 'inflacao'); inp.dispatchEvent(new window.Event('input', { bubbles: true })); await sleep(80);
res.searchInflacao = cards().map((b) => b.dataset.scene);
Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(inp, ''); inp.dispatchEvent(new window.Event('input', { bubbles: true })); await sleep(80);
res.openScene = { ok: window.openScene('cargo_port', 'parallax', 0.5), unknown: window.openScene('nope') }; await sleep(80);
res.openScene.EV = window.EV.map((e) => e.name); res.openScene.fills = frameFills(1.0);
await click('studio'); res.baseKitStudioFills = frameFills(0.2);
res.errors = errors; res.pass = !errors.length && res.cards.length === 6 && res.scenes.every((s) => s.pass) && res.searchInflacao.join() === 'neighborhood_grocery' && res.openScene.ok === true && res.openScene.unknown === false && res.baseKitStudioFills > 100;
fs.mkdirSync('review/invest', { recursive: true }); fs.writeFileSync('review/invest/app-smoke.json', JSON.stringify(res, null, 2));
console.log(JSON.stringify({ pass: res.pass, cards: res.cards.length, scenes: res.scenes.map((s) => `${s.id}:${s.pass ? 'PASS' : 'FAIL'}`), search: res.searchInflacao, openScene: res.openScene, errors: errors.slice(0, 5) }, null, 1));
process.exit(0);
