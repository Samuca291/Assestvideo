import { useEffect, useMemo, useRef, useState } from 'react';
// Scene-kit playback example: same kit modules and public entry (engine.js) as the character player.
// @ts-ignore
import * as K from './kit/engine.js';
// @ts-ignore
import { sceneToSVG } from './kit/render.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const W = 1920, H = 1080, FPS = 60;
const SWATCHES = ['#FFD244', '#22D7DA', '#ED4BA4', '#FF851D', '#243CDB', '#DCE6FF', '#FFFFFF'];
const PROP_ITEM: Record<string, string> = { workbench: 'bench', display_board: 'board', storage_box: 'box' };
// Cenários › Investimentos: illustrative sample content only (never part of the set art)
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const sampleSurfaces = (id: string) => Object.fromEntries(Object.entries(K.ENVIRONMENTS[id].surfaces || {}).map(([sid, q]: Any) => [sid, [{ k: 'rect', x: 0, y: 0, w: q.w, h: q.h, fill: '#FFFFFF' }, { k: 'text', text: 'exemplo', x: q.w / 2, y: q.h / 2 + Math.min(q.h * 0.18, 9), size: Math.min(26, q.h * 0.42, q.w / 5.2), fill: '#180A59', align: 'center', weight: 800 }]]));
const sampleOverlay = (id: string) => { const z = K.ENVIRONMENTS[id].overlaySafe; return [{ k: 'rect', x: z.x, y: z.y, w: z.w, h: Math.min(z.h, 150), r: 24, fill: '#180A59', alpha: 0.85 }, { k: 'text', text: 'Quadro fixo na tela', x: z.x + 28, y: z.y + 58, size: 28, weight: 800, fill: '#FFFFFF' }, { k: 'text', text: 'dados ilustrativos (exemplo)', x: z.x + 28, y: z.y + 98, size: 19, weight: 600, fill: '#FFD244' }]; };
function Thumb({ id }: { id: string }) { // thumbnail rendered from the finished art by the same engine (the exported PNG is public/kit/environments/<id>.thumb.png)
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const cv = ref.current; if (!cv) return; const off = document.createElement('canvas'); off.width = W; off.height = H; K.drawScene(off.getContext('2d'), { env: id }, 0); const ctx = cv.getContext('2d')!; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(off, 0, 0, cv.width, cv.height); }, [id]);
  return <canvas ref={ref} width={384} height={216} className="w-full h-auto block" />;
}

function MotionThumb({ cfg }: { cfg: Any }) { // live preview: the same editable motion drawn by the same engine (poster PNG: public/kit/motions/<id>.thumb.png, clip: review/motions/<id>.preview.mp4)
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return; const ctx = cv.getContext('2d'); if (!ctx) return;
    const end = K.shotEnd(cfg), t0 = performance.now();
    const draw = () => {
      const T = Math.round((((performance.now() - t0) / 1000) % end) * 12) / 12;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#09134B'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      try { K.drawShot(ctx, cfg, T); } catch (e) { void e; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    draw(); const iv = window.setInterval(draw, 125);
    return () => window.clearInterval(iv);
  }, [cfg]);
  return <canvas ref={ref} width={384} height={216} className="w-full h-auto block" />;
}

function drawGuides(ctx: CanvasRenderingContext2D, items: Any[]) {
  for (const it of items) {
    if (it.k === 'line') { ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width || 2; ctx.setLineDash(it.dash || []); ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke(); ctx.setLineDash([]); }
    else if (it.k === 'circle') { ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2); ctx.fillStyle = it.fill; ctx.fill(); ctx.strokeStyle = it.stroke; ctx.lineWidth = 2; ctx.stroke(); }
    else if (it.k === 'text') { ctx.fillStyle = it.fill; ctx.font = `${it.weight || 600} ${it.size || 16}px Montserrat, Arial, sans-serif`; ctx.textAlign = 'left'; ctx.fillText(it.text, it.x, it.y); }
  }
}

export default function SceneKit() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playRef = useRef(true); // seek() stops the RAF loop synchronously, so a stale tick can never advance a seeked frame
  const [env, setEnv] = useState('studio');
  const [hide, setHide] = useState<string[]>([]);
  const [cam, setCam] = useState({ x: 0, y: 0, zoom: 1 });
  const [show, setShow] = useState<Record<string, boolean>>({ workbench: true, display_board: true, storage_box: true });
  const [sel, setSel] = useState('workbench');
  const [place, setPlace] = useState<Record<string, Any>>({});
  const [mag, setMag] = useState('bench');
  const [boxOpen, setBoxOpen] = useState(1);
  const [content, setContent] = useState('lens');
  const [liveText, setLiveText] = useState('Live text stays aligned');
  const [actors, setActors] = useState<Record<string, string>>({ pico: 'behind', plum: 'front' });
  const [actions, setActions] = useState<Record<string, string>>({ pico: 'idle', plum: 'idle' });
  const [fx, setFx] = useState('focus_ring');
  const [fxIn, setFxIn] = useState<Record<string, Any>>({});
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [bg, setBg] = useState('scene');
  const [guides, setGuides] = useState(false);
  const [swap, setSwap] = useState(true);
  const [pick, setPick] = useState<'effect' | 'prop'>('effect');
  const [camMode, setCamMode] = useState<'locked' | 'parallax'>('locked'); // every scene loads locked; parallax is opt-in per shot
  const [strength, setStrength] = useState(1);
  const [sample, setSample] = useState(false);
  const [query, setQuery] = useState('');
  const [shot, setShot] = useState<Any>(null); // Animações reutilizáveis: example shot config opened from the catalog (null = Scene kit demo)
  const [shotName, setShotName] = useState('');
  const [mFilter, setMFilter] = useState('Todos');
  const MEX = useMemo(() => K.motionExamples(), []);

  const E = K.ENVIRONMENTS[env];
  const invest = K.INVEST_ENV_IDS.includes(env);
  const inputs = useMemo(() => (fx ? { ...K.effectDefaults(fx), ...(fxIn[fx] || {}) } : {}), [fx, fxIn]);
  const info = useMemo(() => (fx ? K.effectInfo(fx, inputs) : null), [fx, inputs]);
  const scrubMax = shot ? K.shotEnd(shot) : info ? (info.mode === 'loop' ? info.duration * 3 : info.duration + 0.25) : invest ? K.revealEnd(env) + 2 : 2; // effect-local seconds (3 loop joins); investment sets: reveal + reading hold
  const boardText = [{ k: 'text', text: liveText, x: 192, y: 126, size: 30, weight: 800, fill: '#180A59', align: 'center' }, { k: 'rect', x: 62, y: 150, w: 260, h: 10, r: 5, fill: '#ED4BA4' }];

  const sceneAt = (T: number) => {
    let e = env;
    if (fx === 'scene_wipe' && swap && T * speed >= K.wipeCovered(inputs).t0) e = env === 'studio' ? 'courtyard' : 'studio'; // swap sets at the covered marker
    const sc = K.demoScene({
      env: e, props: show, magnifier: mag, boxOpen, content: content === 'text' ? boardText : content, pico: actors.pico, plum: actors.plum, actions,
      effect: fx || undefined, effectSpeed: speed, effectInputs: fxIn[fx], camera: K.INVEST_ENV_IDS.includes(e) && camMode === 'parallax' ? K.revealCamera(e, T, strength) : cam, place: place[env],
      hide: bg === 'scene' ? hide : [...K.ENVIRONMENTS[e].layers.filter((l: Any) => (l.stage || l.id) !== 'foreground').map((l: Any) => l.id), ...hide],
    });
    if (K.INVEST_ENV_IDS.includes(e)) { // presenter spot of the set; sample surfaces follow their layer, the sample board is screen space and waits for the camera
      const P = K.ENVIRONMENTS[e].presenter, S2 = K.ENVIRONMENTS[e].slots.support;
      sc.items = sc.items.map((it: Any) => (it.kind === 'character' ? { ...it, y: P.y, x: it.id === 'pico' ? P.x : S2.x, facing: it.id === 'pico' ? P.facing : -P.facing } : it));
      if (sample) { sc.surfaces = sampleSurfaces(e); if (T >= (camMode === 'parallax' ? K.revealEnd(e) : 0)) sc.overlay = sampleOverlay(e); }
    }
    return K.resolveScene(sc, T);
  };
  const renderAt = (T: number) => {
    const cv = canvasRef.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    if (bg === 'checker') { for (let y = 0; y < H; y += 40) for (let x = 0; x < W; x += 40) { ctx.fillStyle = ((x + y) / 40) % 2 ? '#C9CED8' : '#F2F4F8'; ctx.fillRect(x, y, 40, 40); } }
    else if (bg !== 'scene') { ctx.fillStyle = bg === 'dark' ? '#09134B' : '#F4F1EA'; ctx.fillRect(0, 0, W, H); }
    if (shot) { K.drawShot(ctx, shot, T * speed); return; } // same motions as the exporter (tools/motion-tools.mjs)
    const sc = sceneAt(T);
    K.drawScene(ctx, sc, T);
    if (guides) { drawGuides(ctx, K.sceneGuides(sc, T)); ctx.fillStyle = '#FFFFFF'; ctx.font = '700 22px Montserrat, Arial, sans-serif'; ctx.fillText(`${sc.env} · ${fx || 'no effect'} · local ${(T * speed).toFixed(3)} s · f${Math.round(T * speed * FPS)} (guides & labels are overlays, not art)`, 36, 1050); }
  };
  useEffect(() => { renderAt(clock); });

  useEffect(() => {
    if (!playing) return;
    playRef.current = true;
    let raf = 0, last = -1;
    const tick = (now: number) => {
      if (!playRef.current) return;
      const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      setClock((c) => { const n = c + dt; return n * speed > scrubMax ? 0 : n; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, scrubMax]);

  // deterministic review hooks (same names as the character player): seek(t), READY, END, EV
  useEffect(() => {
    const w = window as Any;
    w.AnimationKit = K;
    w.seek = (t: number) => { playRef.current = false; setPlaying(false); setClock(t); renderAt(t); return true; };
    w.END = scrubMax / speed;
    w.EV = [...K.sceneEvents(sceneAt(0)), ...(invest ? K.investScene({ scene: env, camera: { mode: camMode, strength } }, 0).markers : [])].map((e: Any) => ({ ...e, clock: e.t })); // + camera move / reading hold
    w.openScene = (id: string, mode: 'locked' | 'parallax' = 'locked', k = 1) => { if (!K.ENVIRONMENTS[id]) return false; if (K.INVEST_ENV_IDS.includes(id)) openInvest(id); else setEnv(id); setCamMode(mode); setStrength(k); return true; };
    if (shot) w.EV = K.shotEvents(shot).map((e: Any) => ({ ...e, clock: e.t })); // contact / release / handoff markers of the open motion example
    w.openMotion = (id: string, variant = '') => openMotion(variant ? `${id}.${variant}` : id);
    w.READY = true;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.code === 'ArrowRight') { setPlaying(false); setClock((c) => c + 1 / FPS / speed); }
      else if (e.code === 'ArrowLeft') { setPlaying(false); setClock((c) => Math.max(0, c - 1 / FPS / speed)); }
      else if (e.code === 'Home') setClock(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [speed]);

  const openMotion = (name: string) => { if (!MEX[name]) return false; setShot(MEX[name]); setShotName(name); setSpeed(1); setClock(0); setPlaying(true); return true; };
  const openInvest = (id: string) => { setShot(null); setShotName(''); setEnv(id); setCam({ x: 0, y: 0, zoom: 1 }); setHide([]); setCamMode('locked'); setShow({ workbench: false, display_board: false, storage_box: false }); setMag('none'); setActors({ pico: 'front', plum: 'none' }); setFx(''); setClock(0); };
  const cur = { x: E.slots[sel].x, y: E.slots[sel].y, scale: 1, z: 10, ...((place[env] || {})[sel] || {}) };
  const setCur = (patch: Any) => setPlace((p) => ({ ...p, [env]: { ...(p[env] || {}), [sel]: { ...cur, ...patch } } }));
  const setIn = (k: string, v: Any) => setFxIn((s) => ({ ...s, [fx]: { ...(s[fx] || {}), [k]: v } }));
  const trigger = () => { setClock(0); setPlaying(true); };
  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W, sy = ((e.clientY - r.top) / r.height) * H;
    const p = { x: Math.round((sx - 960) / cam.zoom + 960 + cam.x), y: Math.round((sy - 540) / cam.zoom + 540 + cam.y) }; // screen → scene px
    if (pick === 'prop') { setCur({ x: p.x, y: p.y }); return; }
    if (fx === 'focus_ring') setIn('target', p);
    else if (fx === 'impact_puff') setIn('point', p);
    else if (fx === 'motion_trail') { const path = inputs.path as Any[]; setIn('path', [path[0], { x: (path[0].x + p.x) / 2, y: Math.min(path[0].y, p.y) - 220 }, p]); }
    trigger();
  };
  const download = (name: string, data: string) => { const url = URL.createObjectURL(new Blob([data], { type: 'image/svg+xml' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); };
  const localT = Math.min(scrubMax, clock * speed);
  const events = shot ? K.shotEvents(shot).filter((e: Any) => e.kind === 'motion') : info ? info.events : [];
  const L = E.camera;

  return (
    <main className="flex flex-col xl:flex-row gap-4 p-4">
      <section className="flex-1 min-w-0">
        <div className="rounded-2xl overflow-hidden ring-1 ring-white/10 shadow-2xl bg-black">
          <canvas ref={canvasRef} width={W} height={H} onClick={onCanvasClick} className="w-full h-auto block cursor-crosshair" />
        </div>
        <div className="mt-3 rounded-2xl bg-white/5 ring-1 ring-white/10 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</Btn>
            <Btn onClick={trigger}>⚡ Trigger effect</Btn>
            <Btn onClick={() => { setPlaying(false); setClock((c) => Math.max(0, c - 1 / FPS / speed)); }}>◀ 1f</Btn>
            <Btn onClick={() => { setPlaying(false); setClock((c) => c + 1 / FPS / speed); }}>1f ▶</Btn>
            <span className="ml-auto text-sm tabular-nums text-indigo-100">effect-local {localT.toFixed(3)} s · f{Math.round(localT * FPS)} / {Math.round(scrubMax * FPS)}{info ? ` · ${info.mode} · ${info.frames} f @ 60` : ''}</span>
          </div>
          <div className="relative mt-3 h-10">
            <input aria-label="scrub" type="range" min={0} max={scrubMax} step={1 / FPS} value={localT} onChange={(e) => { setPlaying(false); setClock(+e.target.value / speed); }} className="absolute inset-x-0 top-0 w-full accent-cyan-400" />
            {events.map((ev: Any, i: number) => (
              <button key={i} onClick={() => { setPlaying(false); setClock(ev.t / speed); }} title={`${ev.name} @ ${ev.t.toFixed(3)} s`} className="absolute top-6 -translate-x-1/2 text-[10px] text-amber-300 hover:text-white" style={{ left: `${(ev.t / scrubMax) * 100}%` }}>◆</button>
            ))}
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-indigo-200/80">
            {events.map((ev: Any, i: number) => <span key={i} className="px-1.5 py-0.5 rounded bg-white/5">{ev.name} {ev.t.toFixed(3)}s</span>)}
            <span className="px-1.5 py-0.5 text-indigo-300/70">click the canvas: {pick === 'prop' ? `move ${sel}` : fx === 'motion_trail' ? 'set trail end' : fx === 'scene_wipe' ? 'retrigger' : 'set effect target'} · keys: space, ←/→, Home</span>
          </div>
        </div>
      </section>

      <aside className="xl:w-[420px] shrink-0 space-y-3">
        <Panel title="Animações reutilizáveis">
          <div className="flex flex-wrap gap-1.5 mb-2">{['Todos', ...K.MOTION_FILTERS].map((f: string) => <Btn key={f} on={mFilter === f} onClick={() => setMFilter(f)}>{f}</Btn>)}</div>
          <div className="grid grid-cols-2 gap-2">
            {K.MOTION_IDS.filter((id: string) => mFilter === 'Todos' || K.MOTIONS[id].filter === mFilter).map((id: string) => (
              <button key={id} type="button" data-motion={id} onClick={() => openMotion(id)} className={`text-left rounded-xl overflow-hidden ring-2 bg-black/30 ${shotName.split('.')[0] === id ? 'ring-cyan-400' : 'ring-white/10 hover:ring-white/40'}`}>
                <MotionThumb cfg={MEX[id]} />
                <div className="p-1.5"><div className="text-xs font-bold leading-tight">{K.MOTIONS[id].label}</div><code className="text-[10px] text-cyan-300">{id}</code><div className="text-[10px] text-indigo-200/80 leading-tight">{K.MOTIONS[id].filter}</div></div>
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {shot && K.MOTION_IDS.includes(shotName.split('.')[0]) && <><Btn on={!shotName.includes('.')} onClick={() => openMotion(shotName.split('.')[0])}>exemplo</Btn><Btn on={shotName.endsWith('.rebind')} onClick={() => openMotion(`${shotName.split('.')[0]}.rebind`)}>outro alvo</Btn></>}
            <Btn on={shotName === 'combined'} onClick={() => openMotion('combined')}>sequência combinada ▶</Btn><Btn on={shotName === 'combined.rebind'} onClick={() => openMotion('combined.rebind')}>combinada · outro objeto</Btn>
            {shot && <Btn onClick={() => { setShot(null); setShotName(''); }}>fechar exemplo</Btn>}
          </div>
          {shot && <p className="mt-1.5 text-[11px] text-indigo-200/70">{shot._about} Config: <code>examples/motions/{shotName}.json</code> · END {K.shotEnd(shot).toFixed(2)} s{K.validateShot(shot).length ? ` · ⚠ ${K.validateShot(shot).join(' | ')}` : ''}</p>}
        </Panel>

        <Panel title="Cenários › Investimentos">
          <input aria-label="buscar cenário" placeholder="buscar por nome, id ou tag (ex.: inflação)" value={query} onChange={(e) => setQuery(e.target.value)} className="mb-2 w-full bg-slate-800 rounded px-2 py-1 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            {K.INVEST_ENV_IDS.filter((id: string) => !query.trim() || norm([id, K.ENVIRONMENTS[id].label, ...K.ENVIRONMENTS[id].tags].join(' ')).includes(norm(query.trim()))).map((id: string) => (
              <button key={id} type="button" data-scene={id} onClick={() => openInvest(id)} className={`text-left rounded-xl overflow-hidden ring-2 bg-black/30 ${env === id ? 'ring-cyan-400' : 'ring-white/10 hover:ring-white/40'}`}>
                <Thumb id={id} />
                <div className="p-1.5"><div className="text-xs font-bold leading-tight">{K.ENVIRONMENTS[id].label}</div><code className="text-[10px] text-cyan-300">{id}</code><div className="text-[10px] text-indigo-200/80 leading-tight">{K.ENVIRONMENTS[id].tags.join(' · ')}</div></div>
              </button>
            ))}
          </div>
          {invest && (
            <div className="mt-2">
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                <Btn on={camMode === 'locked'} onClick={() => setCamMode('locked')}>câmera travada</Btn>
                <Btn on={camMode === 'parallax'} onClick={() => { setCamMode('parallax'); setFx(''); setClock(0); setPlaying(true); }}>paralaxe sutil ▶</Btn>
                <Btn on={sample} onClick={() => setSample(!sample)}>dados de exemplo</Btn>
              </div>
              {camMode === 'parallax' && <Slider label="intensidade da paralaxe (0 = travada)" min={0} max={1} step={0.05} value={strength} onChange={setStrength} />}
              <p className="text-[11px] text-indigo-200/70">{E.cameraUse}. Superfícies: {Object.keys(E.surfaces).join(', ')}. Apresentador em ({E.presenter.x}, {E.presenter.y}). A revelação termina na pose travada em {K.revealEnd(env)} s; números só depois disso.</p>
            </div>
          )}
        </Panel>

        <Panel title="Environment · layers · camera">
          <div className="flex gap-2 mb-2">{K.ENV_IDS.map((id: string) => <Btn key={id} on={env === id} onClick={() => { setEnv(id); setCam({ x: 0, y: 0, zoom: 1 }); setCamMode('locked'); setShow({ workbench: true, display_board: true, storage_box: true }); }}>{id} · {K.ENVIRONMENTS[id].light}</Btn>)}</div>
          <div className="flex flex-wrap gap-3 text-xs mb-2">
            {E.layers.map((q: Any) => q.id).map((l: string) => <label key={l} className="flex items-center gap-1.5"><input type="checkbox" checked={!hide.includes(l)} onChange={(e) => setHide(e.target.checked ? hide.filter((h) => h !== l) : [...hide, l])} /> {l}</label>)}
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> guides</label>
          </div>
          <Slider label={`camera x (${L.x[0]}…${L.x[1]})`} min={L.x[0]} max={L.x[1]} step={1} value={cam.x} onChange={(v) => setCam({ ...cam, x: v })} />
          <Slider label={`camera y (${L.y[0]}…${L.y[1]})`} min={L.y[0]} max={L.y[1]} step={1} value={cam.y} onChange={(v) => setCam({ ...cam, y: v })} />
          <Slider label={`zoom (${L.zoom[0]}–${L.zoom[1]})`} min={L.zoom[0]} max={L.zoom[1]} step={0.01} value={cam.zoom} onChange={(v) => setCam({ ...cam, zoom: v })} />
          <div className="flex flex-wrap gap-1.5">
            <Btn onClick={() => setCam({ x: L.x[0], y: L.y[0], zoom: 1 })}>limit ↖</Btn><Btn onClick={() => setCam({ x: L.x[1], y: L.y[0], zoom: 1 })}>limit ↗</Btn>
            <Btn onClick={() => setCam({ x: L.x[0], y: L.y[1], zoom: 1 })}>limit ↙</Btn><Btn onClick={() => setCam({ x: L.x[1], y: L.y[1], zoom: 1 })}>limit ↘</Btn><Btn onClick={() => setCam({ x: 0, y: 0, zoom: 1 })}>reset</Btn>
          </div>
          <p className="text-[11px] text-indigo-200/70 mt-2">ground line y={E.groundY} · order: {E.layers.map((l: Any) => `${l.id} ×${l.parallax}`).join(' → ')}</p>
        </Panel>

        <Panel title="Props · placement in the layer stack">
          <div className="grid grid-cols-3 gap-1.5 mb-2">
            {Object.keys(PROP_ITEM).map((id) => <Btn key={id} on={sel === id} onClick={() => setSel(id)}>{id}</Btn>)}
          </div>
          <label className="text-xs flex items-center gap-2 mb-1"><input type="checkbox" checked={show[sel]} onChange={(e) => setShow({ ...show, [sel]: e.target.checked })} /> show {sel} <span className="text-indigo-300/70">(removing it leaves no hole in the set)</span></label>
          <Slider label="x (scene px)" min={-200} max={2120} step={1} value={cur.x} onChange={(v) => setCur({ x: v })} />
          <Slider label="y (scene px, floor anchor)" min={500} max={1080} step={1} value={cur.y} onChange={(v) => setCur({ y: v })} />
          <Slider label="scale" min={0.5} max={1.8} step={0.01} value={cur.scale} onChange={(v) => setCur({ scale: v })} />
          <Slider label="z (stack order — characters sit at bench z ± 1)" min={0} max={40} step={1} value={cur.z} onChange={(v) => setCur({ z: v })} />
          <div className="flex flex-wrap gap-1.5 mb-2">
            <Btn on={pick === 'prop'} onClick={() => setPick(pick === 'prop' ? 'effect' : 'prop')}>click canvas moves {sel}</Btn>
            <Btn onClick={() => setPlace((p) => ({ ...p, [env]: { ...(p[env] || {}), [sel]: undefined } }))}>reset to slot</Btn>
          </div>
          <Slider label="storage_box lid open (0 closed … 1 open)" min={0} max={1} step={0.01} value={boxOpen} onChange={setBoxOpen} />
          <div className="text-xs mb-1">magnifier</div>
          <div className="flex flex-wrap gap-1.5 mb-2">{['bench', 'box', 'hand', 'floor', 'ride', 'none'].map((m) => <Btn key={m} on={mag === m} onClick={() => setMag(m)}>{m === 'hand' ? 'Pico’s wing' : m === 'ride' ? 'ride trail' : m}</Btn>)}</div>
          <div className="text-xs mb-1">display_board content (content rect 384 × 234, follows the board)</div>
          <div className="flex flex-wrap gap-1.5">{['none', 'lens', 'orbit', 'corners', 'text'].map((c) => <Btn key={c} on={content === c} onClick={() => setContent(c)}>{c === 'none' ? 'blank' : c === 'text' ? 'live text' : c}</Btn>)}</div>
          {content === 'text' && <input value={liveText} onChange={(e) => setLiveText(e.target.value)} className="mt-2 w-full bg-slate-800 rounded px-2 py-1 text-sm" />}
        </Panel>

        <Panel title="Characters (original rigs) · occlusion">
          {K.RIG_IDS.map((r: string) => (
            <div key={r} className="mb-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold w-10">{K.CHARACTERS[r].name}</span>
                {['behind', 'front', 'none'].map((w) => <Btn key={w} on={actors[r] === w} onClick={() => setActors({ ...actors, [r]: w })}>{w === 'behind' ? 'behind bench' : w === 'front' ? 'in front' : 'hide'}</Btn>)}
                <select aria-label={`${r} action`} value={actions[r]} onChange={(e) => { setActions({ ...actions, [r]: e.target.value }); trigger(); }} className="bg-slate-800 rounded px-2 py-1 text-xs">{K.ACTION_IDS.map((a: string) => <option key={a}>{a}</option>)}</select>
              </div>
            </div>
          ))}
        </Panel>

        <Panel title="Effect · trigger / scrub / speed">
          <div className="grid grid-cols-2 gap-1.5 mb-2">
            {K.EFFECT_IDS.map((id: string) => <Btn key={id} on={fx === id} onClick={() => { setFx(id); if (id === 'motion_trail') setMag('ride'); trigger(); }}>{id}</Btn>)}
            <Btn on={!fx} onClick={() => setFx('')}>no effect</Btn>
          </div>
          <Slider label="speed" min={0.1} max={2} step={0.05} value={speed} onChange={setSpeed} />
          {info && info.inputs.map((d: Any) => (
            <div key={d.key} className="mb-1.5 text-xs">
              {d.type === 'number' && <Slider label={d.label} min={d.min} max={d.max} step={d.step} value={inputs[d.key]} onChange={(v) => setIn(d.key, v)} />}
              {d.type === 'select' && <div className="flex flex-wrap items-center gap-1.5"><span>{d.label}</span>{d.options.map((o: string) => <Btn key={o} on={inputs[d.key] === o} onClick={() => { setIn(d.key, o); trigger(); }}>{o}</Btn>)}</div>}
              {d.type === 'color' && <div className="flex items-center gap-1.5"><span>{d.label}</span>{SWATCHES.map((c) => <button key={c} type="button" aria-label={c} onClick={() => setIn(d.key, c)} className={`w-6 h-6 rounded-full ring-2 ${inputs[d.key] === c ? 'ring-white' : 'ring-white/20'}`} style={{ background: c }} />)}</div>}
              {(d.type === 'point' || d.type === 'path') && <div><b>{d.label}</b>: <span className="tabular-nums text-amber-300">{d.type === 'point' ? `(${Math.round(inputs[d.key].x)}, ${Math.round(inputs[d.key].y)})` : inputs[d.key].map((q: Any) => `(${Math.round(q.x)},${Math.round(q.y)})`).join(' → ')}</span> — click the canvas</div>}
            </div>
          ))}
          {fx === 'scene_wipe' && <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} /> swap to the other set at the <b>covered</b> marker</label>}
        </Panel>

        <Panel title="View & export">
          <div className="flex flex-wrap gap-1.5 mb-2">{[['scene', 'in set'], ['light', 'over light'], ['dark', 'over dark'], ['checker', 'transparent']].map(([b, n]) => <Btn key={b} on={bg === b} onClick={() => setBg(b)}>{n}</Btn>)}</div>
          <Btn onClick={() => download(`${env}-scene-f${Math.round(localT * FPS)}.layered.svg`, sceneToSVG({ w: W, h: H, bg: null, items: [{ k: 'list', list: K.buildScene(sceneAt(clock), clock).list, layered: true }] }))}>Layered SVG of this frame</Btn>
          <p className="text-[11px] text-indigo-200/70 mt-2">Sources: <code>src/kit/environments.js · props.js · effects.js · scene.js</code>. Exports: <code>public/kit/environments · props · effects · scene.json</code>.</p>
        </Panel>
      </aside>
    </main>
  );
}

function Btn(p: { on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={p.onClick} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${p.on ? 'bg-cyan-400 text-slate-900' : 'bg-white/10 hover:bg-white/20 text-white'}`}>{p.children}</button>;
}
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-3"><h2 className="text-xs uppercase tracking-widest text-cyan-300 font-bold mb-2">{title}</h2>{children}</div>;
}
function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs mb-1.5">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-amber-300">{Number(value).toFixed(step < 1 ? 2 : 0)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-cyan-400" />
    </label>
  );
}
