// Headless smoke test of the "Animações reutilizáveis" catalog panel (no runnable browser in this sandbox → jsdom + instrumented Canvas 2D,
// same harness as tools/invest-smoke.mjs). Opens each of the six entries by ID, checks seek(t) / END / EV, the rebind example, the
// five filters, openMotion(), the combined sequence and reopening an existing scene. → review/motions/app-smoke.json    node tools/motion-smoke.mjs
import fs from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const cwd = process.cwd();
fs.writeFileSync('/tmp/motion-smoke-entry.tsx', `import { createRoot } from 'react-dom/client';\nimport App from '${cwd}/src/App.tsx';\nexport function mount(el: HTMLElement) { createRoot(el).render(<App />); }\n`);
await build({ entryPoints: ['/tmp/motion-smoke-entry.tsx'], bundle: true, format: 'esm', platform: 'browser', outfile: '/tmp/motion-smoke-bundle.mjs', jsx: 'automatic', nodePaths: [cwd + '/node_modules'], define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' });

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
const { mount } = await import('/tmp/motion-smoke-bundle.mjs');
mount(document.getElementById('root'));
await sleep(500);
const cards = () => [...document.querySelectorAll('button[data-motion]')];
const res = { panel: [...document.querySelectorAll('h2')].map((h) => h.textContent).includes('Animações reutilizáveis'), cards: cards().map((b) => ({ id: b.dataset.motion, text: b.textContent.trim().slice(0, 90), previewCanvas: !!b.querySelector('canvas') })), motions: [] };
for (const id of res.cards.map((c) => c.id)) {
  await click(cards().find((b) => b.dataset.motion === id));
  const END = +(+window.END).toFixed(3), a = frameFills(END * 0.5), b2 = frameFills(END * 0.5), EV = window.EV.filter((e) => e.kind === 'motion').map((e) => `${e.name}@${(+e.t).toFixed(3)}`);
  await click('outro alvo'); const rebind = { END: +(+window.END).toFixed(3), fills: frameFills(1.0) };
  res.motions.push({ id, END, fillsPerFrame: a, sameOnReseek: a === b2, EV, rebind, pass: a > 50 && a === b2 && EV.some((e) => e.startsWith(id + ':')) && rebind.fills > 50 });
}
res.filters = {};
for (const f of ['Personagens', 'Transições', 'Movimento', 'Transformações', 'Ambiente', 'Todos']) { await click(f); res.filters[f] = cards().map((b) => b.dataset.motion); }
res.openMotion = { ok: window.openMotion('pick_up_and_show'), rebind: window.openMotion('pick_up_and_show', 'rebind'), unknown: window.openMotion('nope') }; await sleep(80);
await click('sequência combinada'); res.combined = { END: +(+window.END).toFixed(3), EV: window.EV.filter((e) => e.kind === 'motion').map((e) => `${e.name}@${(+e.t).toFixed(3)}`), fills: frameFills(3.0) };
await click('fechar exemplo'); await click('studio'); res.baseKitStudioFills = frameFills(0.2);
res.reopen = { existingScene: window.openScene('factory_floor') }; await sleep(80); res.reopen.sceneFills = frameFills(0.5); res.reopen.motion = window.openMotion('follow_path'); await sleep(80); res.reopen.motionFills = frameFills(2.0); res.reopen.EV = window.EV.filter((e) => e.kind === 'motion').map((e) => e.name);
res.errors = errors;
res.pass = !errors.length && res.panel && res.cards.length === 6 && res.cards.every((c) => c.previewCanvas) && res.motions.every((m) => m.pass) && res.filters.Personagens.join() === 'look_at_target,pick_up_and_show' && res.filters['Transições'].join() === 'detail_to_scene' && res.filters.Movimento.join() === 'follow_path' && res.filters['Transformações'].join() === 'shape_morph' && res.filters.Ambiente.join() === 'ambient_breeze' && res.filters.Todos.length === 6
  && res.openMotion.ok === true && res.openMotion.unknown === false && res.combined.EV.some((e) => e.startsWith('detail_to_scene:handoff')) && res.combined.EV.some((e) => e.startsWith('pick_up_and_show:contact')) && res.baseKitStudioFills > 100 && res.reopen.motionFills > 100 && res.reopen.EV.includes('follow_path:arrive');
fs.mkdirSync('review/motions', { recursive: true }); fs.writeFileSync('review/motions/app-smoke.json', JSON.stringify(res, null, 2));
console.log(JSON.stringify({ pass: res.pass, cards: res.cards.map((c) => c.id), motions: res.motions.map((m) => `${m.id}:${m.pass ? 'PASS' : 'FAIL'}`), filters: res.filters, openMotion: res.openMotion, combined: res.combined, reopen: res.reopen, errors: errors.slice(0, 5) }, null, 1));
process.exit(0);
