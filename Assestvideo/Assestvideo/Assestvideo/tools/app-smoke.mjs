// Headless smoke test of the playback example (used because no runnable browser exists in this sandbox).
// Bundles src/App.tsx with esbuild, mounts it in jsdom with an instrumented Canvas 2D context, clicks through
// every rig × action, every review sequence and both sheets, exercises seek(), inputs, picking and the actor swap.
import fs from 'node:fs';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const cwd = process.cwd();
fs.writeFileSync('/tmp/smoke-entry.tsx', `import { createRoot } from 'react-dom/client';\nimport App from '${cwd}/src/App.tsx';\nexport function mount(el: HTMLElement) { createRoot(el).render(<App />); }\n`);
await build({ entryPoints: ['/tmp/smoke-entry.tsx'], bundle: true, format: 'esm', platform: 'browser', outfile: '/tmp/smoke-bundle.mjs', jsx: 'automatic', nodePaths: [cwd + '/node_modules'], define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' });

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
const click = async (text) => { const b = typeof text === 'string' ? btn(text) : text; if (!b) { errors.push('missing button: ' + text); return; } b.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await sleep(40); };
const frameFills = (t) => { const a = fills; window.seek(t); return fills - a; };

const { mount } = await import('/tmp/smoke-bundle.mjs');
mount(document.getElementById('root'));
await sleep(400);
// the app now opens on the scene kit: record that it draws, then switch to the character player for the original checks
const sceneKit = { combos: [] };
for (const envName of ['studio', 'courtyard']) {
  await click(envName);
  for (const fxName of ['focus_ring', 'motion_trail', 'impact_puff', 'scene_wipe']) {
    await click(fxName); await sleep(40);
    const a = fills; window.seek(0.2); const per = fills - a; const b = fills; window.seek(0.2);
    sceneKit.combos.push({ env: envName, effect: fxName, fillsPerFrame: per, sameOnReseek: per === fills - b, END: +(+window.END).toFixed(3), events: (window.EV || []).map((e) => e.name) });
  }
}
for (const b2 of ['box', 'Pico’s wing', 'bench', 'blank', 'orbit', 'limit ↖', 'limit ↘', 'reset', 'over light', 'transparent', 'in set']) await click(b2);
{ const a = fills; window.seek(0.1); sceneKit.fillsAfterControls = fills - a; }
await click('Action player'); await sleep(150);
const out = { player: [], tests: [], sheets: [] };
const f0 = fills; await sleep(500); out.liveFillsIn500ms = fills - f0; // RAF playback keeps drawing
for (const rig of ['Pico', 'Plum']) {
  await click(rig + ' ·');
  for (const a of ['idle', 'walk', 'turn', 'point', 'explain', 'listen', 'think', 'surprise']) {
    await click(a); await sleep(60);
    const per = frameFills(0.4), again = frameFills(0.4);
    out.player.push({ rig, action: a, fillsPerFrame: per, sameOnReseek: per === again, END: +(+window.END).toFixed(3), events: (window.EV || []).length });
  }
}
// inputs: point targets A/B, canvas pick, walk translate, explain cue modes, actor swap
await click('point'); await click('A'); const fa = frameFills(0.9); await click('B'); const fb = frameFills(0.9);
const cv = document.querySelector('canvas');
cv.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 300, clientY: 200 })); await sleep(40);
await click('walk');
const sel = [...document.querySelectorAll('select')][0];
if (sel) { sel.value = 'translate'; sel.dispatchEvent(new window.Event('change', { bubbles: true })); await sleep(40); }
const walkEnd = +window.END;
await click('⇄ Swap actor'); await sleep(40);
const swappedName = document.querySelector('aside button.bg-cyan-400')?.textContent;
out.inputs = { pointA: fa, pointB: fb, walkTranslateEND: walkEnd, afterSwapActiveRig: swappedName };
// live switching from the current pose (sequencer inside the player)
await click('idle');
const liveBox = [...document.querySelectorAll('input[type=checkbox]')].find((i) => i.parentElement?.textContent.includes('Live switch'));
if (liveBox) { liveBox.click(); await sleep(250); }
await click('point'); await sleep(250); await click('think'); await sleep(200);
const liveClips = document.querySelector('p.text-amber-300')?.textContent || 'none';
const liveFrame = frameFills(0.3), liveEV = (window.EV || []).length;
if (liveBox) { liveBox.click(); await sleep(60); }
out.live = { clips: liveClips, fillsPerFrame: liveFrame, events: liveEV, END: +(+window.END).toFixed(3) };
await click('Review sequences');
for (const b of [...document.querySelectorAll('aside .grid button')]) {
  const name = b.textContent; await click(b);
  out.tests.push({ name, END: +(+window.END).toFixed(3), events: (window.EV || []).length, fillsAt1s: frameFills(1.0), fillsAtEnd: frameFills(+window.END) });
}
await click('Model & contact sheets');
for (const s of ['Model sheet', 'Contact sheet']) { await click(s); const a = fills; window.seek(0); await sleep(30); out.sheets.push({ s, fills: fills - a }); }
await sleep(100);
console.error = origErr;
out.sceneKit = sceneKit; out.textsDrawn = texts; out.clipsUsed = clips; out.errors = errors;
fs.writeFileSync('review/app-smoke.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({ players: out.player.length, minFills: Math.min(...out.player.map((p) => p.fillsPerFrame)), allReseekEqual: out.player.every((p) => p.sameOnReseek), tests: out.tests.length, sheets: out.sheets, inputs: out.inputs, live: out.live, liveFills: out.liveFillsIn500ms, errors: errors.slice(0, 8), errorCount: errors.length }, null, 1));
process.exit(0);
