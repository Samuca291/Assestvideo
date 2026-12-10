import { useEffect, useMemo, useRef, useState } from 'react';
// Kit modules are plain ES modules shared with the Node tools (tools/kit-tools.mjs).
// @ts-ignore
import * as K from './kit/engine.js';
// @ts-ignore
import { modelSheetScene, contactSheetScene } from './kit/sheets.js';
// @ts-ignore
import { renderSceneCanvas, sceneToSVG, listToSVG, drawList } from './kit/render.js';
import SceneKit from './SceneKit';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const W = 1920, H = 1080, FPS = 60;
type Mode = 'player' | 'tests' | 'sheets' | 'scene';
const FACINGS: [string, number][] = [['left', -75], ['3q L', -40], ['front', 0], ['3q R', 40], ['right', 75], ['back', 180]];

function drawBg(ctx: CanvasRenderingContext2D, bg: string) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (bg === 'transparent') {
    for (let y = 0; y < H; y += 40) for (let x = 0; x < W; x += 40) { ctx.fillStyle = ((x + y) / 40) % 2 ? '#C9CED8' : '#F2F4F8'; ctx.fillRect(x, y, 40, 40); }
  } else if (bg === 'dark') {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#180A59'); g.addColorStop(1, '#09134B');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else { ctx.fillStyle = '#F4F1EA'; ctx.fillRect(0, 0, W, H); }
}
function drawFloor(ctx: CanvasRenderingContext2D, y: number, bg: string, x0?: number, half?: number) {
  ctx.strokeStyle = bg === 'dark' ? '#3A4AB0' : '#9AA3C7'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  if (x0 !== undefined && half) {
    ctx.strokeStyle = '#22D7DA'; ctx.lineWidth = 2;
    for (let x = x0, i = 0; x < W + half; x += half, i++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + (i % 2 ? 14 : 26)); ctx.stroke(); }
  }
}
function drawTarget(ctx: CanvasRenderingContext2D, p: Any, label: string) {
  if (!p) return;
  ctx.strokeStyle = '#FFD244'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, Math.PI * 2); ctx.moveTo(p.x - 22, p.y); ctx.lineTo(p.x + 22, p.y); ctx.moveTo(p.x, p.y - 22); ctx.lineTo(p.x, p.y + 22); ctx.stroke();
  ctx.fillStyle = '#FFD244'; ctx.font = '600 20px Montserrat, Arial, sans-serif'; ctx.fillText(label, p.x + 20, p.y - 18);
}
function drawPivots(ctx: CanvasRenderingContext2D, pv: Any) {
  ctx.font = '600 15px Montserrat, Arial, sans-serif';
  for (const [k, p] of Object.entries(pv) as [string, number[]][]) {
    ctx.fillStyle = '#FFD244'; ctx.strokeStyle = '#09134B'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillText(k, p[0] + 9, p[1] - 8);
  }
}
function hud(ctx: CanvasRenderingContext2D, lines: string[], bg: string) {
  ctx.font = '700 26px Montserrat, Arial, sans-serif'; ctx.fillStyle = bg === 'dark' ? '#FFFFFF' : '#14205E';
  lines.forEach((l, i) => { ctx.font = `${i ? 500 : 800} ${i ? 18 : 26}px Montserrat, Arial, sans-serif`; ctx.fillText(l, 36, 52 + i * 30); });
}
const download = (name: string, data: string | Blob, type = 'image/svg+xml') => {
  const url = typeof data === 'string' ? URL.createObjectURL(new Blob([data], { type })) : URL.createObjectURL(data);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500);
};
const parseTimes = (s: string) => s.split(/[ ,;]+/).map(Number).filter((v) => isFinite(v) && s.trim() !== '');

function defaultsFor(actionId: string) {
  const o: Any = {};
  for (const d of K.ACTIONS[actionId].inputs) o[d.key] = d.default;
  return o;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>('scene'); // opens on the scene kit; the character player is unchanged
  const [rig, setRig] = useState('pico');
  const [action, setAction] = useState('idle');
  const [facing, setFacing] = useState(30);
  const [pos, setPos] = useState({ x: 960, y: 880, s: 1.25 });
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [repeat, setRepeat] = useState(true);
  const [bg, setBg] = useState('dark');
  const [ov, setOv] = useState({ floor: true, targets: true, pivots: false, hud: true });
  const [inputs, setInputs] = useState<Record<string, Any>>(() => Object.fromEntries(K.ACTION_IDS.map((a: string) => [a, defaultsFor(a)])));
  const [pickKey, setPickKey] = useState<string | null>(null);
  const [testKey, setTestKey] = useState('idle-point-idle');
  const [sheet, setSheet] = useState<'model' | 'contact'>('model');
  const [customCues, setCustomCues] = useState(JSON.stringify(K.SILENT_FIXTURE.visemes.slice(0, 6)));
  const [live, setLive] = useState<Any>(null); // live switching: clips appended at the playhead (sequencer)

  const actInputs = inputs[action];
  const info = useMemo(() => K.actionInfo(rig, action, actInputs), [rig, action, actInputs]);
  const tests = useMemo(() => K.testSequences(rig), [rig]);
  const duo = useMemo(() => K.duoSequences(), []);
  const seq = testKey === 'duo' ? null : tests[testKey];
  const seqEnd = testKey === 'duo' ? duo.end : seq.end;
  const seqEvents = useMemo(() => (testKey === 'duo' ? [...K.sequenceEvents(duo.pico), ...K.sequenceEvents(duo.plum)] : K.sequenceEvents(seq)).filter((e: Any) => e.kind === 'event'), [testKey, seq, duo]);
  const clipLen = info.duration / speed; // playback-clock seconds for one pass
  const travelLoops = action === 'walk' && actInputs.travel === 'translate' ? 4 : 1;
  const liveSeq = live ? { rig, x: pos.x, y: pos.y, scale: pos.s, facing: live.facing, clips: live.clips } : null;
  const lastClip = live ? live.clips[live.clips.length - 1] : null;
  const liveEnd = lastClip ? lastClip.start + Math.max(K.actionInfo(rig, lastClip.action, lastClip.inputs).duration, 2) : 0; // sequence seconds
  const totalLen = mode === 'tests' ? seqEnd : live ? liveEnd / speed : clipLen * travelLoops;

  // reset clock when the composition changes
  useEffect(() => { if (!live) setClock(0); }, [mode, action, testKey]);
  useEffect(() => { setPickKey(K.ACTIONS[action].inputs.find((d: Any) => d.type === 'point')?.key ?? null); }, [action]);

  // playback loop (the frame itself is a pure function of the clock)
  useEffect(() => {
    if (!playing || mode === 'sheets' || mode === 'scene') return;
    let raf = 0, last = -1;
    const tick = (now: number) => {
      const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (now - last) / 1000)); // never negative
      last = now;
      setClock((c) => {
        let n = c + dt;
        const loopMode = mode === 'player' && info.mode === 'loop' && !live;
        if (loopMode) { if (n >= totalLen) n = travelLoops > 1 ? 0 : n % totalLen; }
        else if (n > totalLen + 0.6) { if (repeat) n = 0; else { n = totalLen; setPlaying(false); } }
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, mode, totalLen, info.mode, repeat, travelLoops, live]);

  const resolvedInputs = useMemo(() => {
    const o = { ...actInputs };
    if (action === 'explain' && o.visemes === 'custom') { try { o.visemes = JSON.parse(customCues); } catch { o.visemes = []; } }
    return o;
  }, [actInputs, action, customCues]);

  const renderAt = (T: number) => {
    const cv = canvasRef.current; if (!cv || mode === 'scene') return null;
    const ctx = cv.getContext('2d')!;
    if (mode === 'sheets') { renderSceneCanvas(ctx, sheet === 'model' ? modelSheetScene(rig) : contactSheetScene(rig)); return null; }
    drawBg(ctx, bg);
    if (mode === 'player') {
      const half = action === 'walk' && actInputs.travel === 'translate' ? (K.ACTIONS.walk.stride(K.CHARACTERS[rig]) / 2) * pos.s : undefined;
      if (ov.floor) drawFloor(ctx, pos.y, bg, half ? pos.x : undefined, half);
      if (ov.targets) for (const d of K.ACTIONS[action].inputs) if (d.type === 'point') drawTarget(ctx, actInputs[d.key], d.key);
      if (liveSeq) {
        const out = K.renderSequence(liveSeq, T * speed);
        drawList(ctx, out.list);
        if (ov.pivots) drawPivots(ctx, out.pivots);
        if (ov.hud) hud(ctx, [`${K.CHARACTERS[rig].name} · live switching (${live.clips.length} clips)`, `t ${(T * speed).toFixed(3)} s · frame ${Math.round(T * speed * FPS)} · current clip: ${out.action} · switches start from the current pose`], bg);
        return out;
      }
      const out = K.drawCharacter(ctx, { rig, action, time: T, speed, facing, x: pos.x, y: pos.y, scale: pos.s, inputs: resolvedInputs, abs: T * speed });
      if (ov.pivots) drawPivots(ctx, out.pivots);
      if (ov.hud) hud(ctx, [`${K.CHARACTERS[rig].name} · ${action}`, `local ${out.local.toFixed(3)} s · frame ${Math.round(out.local * FPS)}/${out.frames} · ${info.mode} · speed ${speed}× · facing ${facing}°`, 'overlays (floor, targets, labels) are not part of the character art'], bg);
      return out;
    }
    const list = testKey === 'duo' ? [duo.pico, duo.plum] : [seq];
    if (ov.floor) drawFloor(ctx, list[0].y, bg, list[0].floor ? list[0].x : undefined, list[0].floor ? (K.ACTIONS.walk.stride(K.CHARACTERS[rig]) / 2) * (list[0].scale ?? 1) : undefined);
    if (ov.targets && seq?.targets) seq.targets.forEach((p: Any, i: number) => drawTarget(ctx, p, 'target ' + 'AB'[i]));
    let last: Any = null;
    for (const s of list) { const out = K.renderSequence(s, T); drawList(ctx, out.list); if (ov.pivots) drawPivots(ctx, out.pivots); last = out; }
    if (ov.hud) hud(ctx, [testKey === 'duo' ? 'Duo · explain ↔ listen' : `${K.CHARACTERS[rig].name} · ${seq.title}`, `t ${T.toFixed(3)} s · frame ${Math.round(T * FPS)} / ${Math.round(seqEnd * FPS)} · clip: ${last?.action}`], bg);
    return last;
  };

  useEffect(() => { renderAt(clock); });

  // deterministic review hooks: seek(t), READY, END, EV
  useEffect(() => {
    const w = window as Any;
    w.AnimationKit = K;
    if (mode === 'scene') return; // the scene-kit example installs its own seek / READY / END / EV
    w.seek = (t: number) => { setPlaying(false); setClock(t); renderAt(t); return true; };
    w.END = mode === 'sheets' ? 0 : totalLen;
    w.EV = mode === 'tests' ? seqEvents : liveSeq ? K.sequenceEvents(liveSeq) : info.events.map((e: Any) => ({ ...e, clock: e.t / speed }));
    w.READY = true;
  });

  // keyboard review: space = play/pause, ←/→ = one frame, Home = start
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode === 'scene') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const step = 1 / FPS / (mode === 'player' ? speed : 1);
      if (e.code === 'Space') { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.code === 'ArrowRight') { setPlaying(false); setClock((c) => c + step); }
      else if (e.code === 'ArrowLeft') { setPlaying(false); setClock((c) => Math.max(0, c - step)); }
      else if (e.code === 'Home') setClock(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, speed]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== 'player' || !pickKey) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: Math.round(((e.clientX - r.left) / r.width) * W), y: Math.round(((e.clientY - r.top) / r.height) * H) };
    setIn(pickKey, p);
    setClock(0); setPlaying(true);
  };
  const setIn = (k: string, v: Any) => setInputs((s) => ({ ...s, [action]: { ...s[action], [k]: v } }));

  const exportPNG = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    K.drawCharacter(c.getContext('2d'), { rig, action, time: clock, speed, facing, x: pos.x, y: pos.y, scale: pos.s, inputs: resolvedInputs });
    c.toBlob((b) => b && download(`${rig}-${action}-f${Math.round(clock * speed * FPS)}.png`, b), 'image/png');
  };
  const exportSVG = () => {
    const ev = K.evaluate({ rig, action, time: clock, speed, facing, x: pos.x, y: pos.y, scale: pos.s, inputs: resolvedInputs });
    const { list } = K.buildCharacter(ev.ch, ev.pose, ev.place, { time: clock * speed, crisp: true });
    download(`${rig}-${action}-layered.svg`, sceneToSVG({ w: W, h: H, bg: null, items: [{ k: 'list', list, layered: true }] }));
  };
  void listToSVG;

  const resolveFor = (a: string) => (a === action ? resolvedInputs : { ...inputs[a] });
  const chooseAction = (a: string) => {
    if (live && mode === 'player') {
      const T = clock * speed;
      const clips = live.clips.filter((c: Any) => c.start < T - 1e-6);
      clips.push({ action: a, start: +T.toFixed(4), inputs: resolveFor(a), blend: 0.3 });
      setLive({ ...live, clips });
      setPlaying(true);
    }
    setAction(a);
  };
  const toggleLive = (on: boolean) => {
    setLive(on ? { facing, clips: [{ action, start: 0, inputs: resolveFor(action) }] } : null);
    setClock(0); setPlaying(true);
  };
  const liveT = clock * speed;
  const localT = mode === 'player' ? (live ? liveT : Math.min(info.duration, ((clock * speed) % (info.mode === 'loop' ? info.duration : Infinity)))) : clock;
  const scrubMax = mode === 'player' ? (live ? liveEnd : info.duration) : seqEnd;
  const events = mode === 'player' ? (liveSeq ? K.sequenceEvents(liveSeq) : info.events) : seqEvents;

  return (
    <div className="min-h-screen bg-[#070D38] text-slate-100" style={{ fontFamily: 'Montserrat, Poppins, system-ui, sans-serif' }}>
      <header className="flex flex-wrap items-center gap-4 px-5 py-3 border-b border-white/10">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">AnimationKit <span className="text-cyan-300">· Pico & Plum</span></h1>
          <p className="text-xs text-indigo-200/80">Reusable 2D character assets · 2 rigs · 8 shared actions · deterministic 60 FPS playback · scene kit: 2 environments · 4 props · 4 effects</p>
        </div>
        <nav className="flex gap-2 ml-auto">
          <Btn on={mode === 'scene'} onClick={() => setMode('scene')}>Scene kit</Btn>
          <Btn on={mode === 'player'} onClick={() => setMode('player')}>Action player</Btn>
          <Btn on={mode === 'tests'} onClick={() => setMode('tests')}>Review sequences</Btn>
          <Btn on={mode === 'sheets'} onClick={() => setMode('sheets')}>Model & contact sheets</Btn>
        </nav>
      </header>

      {mode === 'scene' && <SceneKit />}
      <main className={`flex flex-col xl:flex-row gap-4 p-4 ${mode === 'scene' ? 'hidden' : ''}`}>
        <section className="flex-1 min-w-0">
          <div className="rounded-2xl overflow-hidden ring-1 ring-white/10 shadow-2xl bg-black">
            <canvas ref={canvasRef} width={W} height={H} onClick={onCanvasClick} className={`w-full h-auto block ${mode === 'player' && pickKey ? 'cursor-crosshair' : ''}`} />
          </div>
          {mode !== 'sheets' && (
            <div className="mt-3 rounded-2xl bg-white/5 ring-1 ring-white/10 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</Btn>
                <Btn onClick={() => { setPlaying(false); setClock((c) => Math.max(0, c - 1 / FPS / (mode === 'player' ? speed : 1))); }} title="previous frame">◀ 1f</Btn>
                <Btn onClick={() => { setPlaying(false); setClock((c) => c + 1 / FPS / (mode === 'player' ? speed : 1)); }} title="next frame">1f ▶</Btn>
                <Btn onClick={() => setClock(0)}>⏮ Start</Btn>
                <label className="flex items-center gap-2 text-sm ml-2"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> repeat</label>
                <span className="text-[11px] text-indigo-300/70 ml-2">keys: space ▶/❚❚ · ←/→ frame · Home</span>
                <span className="ml-auto text-sm tabular-nums text-indigo-100">{localT.toFixed(3)} s · f{Math.round(localT * FPS)} / {Math.round(scrubMax * FPS)}</span>
              </div>
              <div className="relative mt-3 h-10">
                <input type="range" min={0} max={scrubMax} step={1 / FPS} value={Math.min(localT, scrubMax)}
                  onChange={(e) => { setPlaying(false); const v = +e.target.value; setClock(mode === 'player' ? v / speed : v); }}
                  className="absolute inset-x-0 top-0 w-full accent-cyan-400" />
                {events.map((ev: Any, i: number) => (
                  <button key={i} onClick={() => { setPlaying(false); setClock(mode === 'player' ? ev.t / speed : ev.t); }} title={`${ev.name} @ ${ev.t.toFixed(3)} s`}
                    className="absolute top-6 -translate-x-1/2 text-[10px] text-amber-300 hover:text-white whitespace-nowrap" style={{ left: `${(ev.t / scrubMax) * 100}%` }}>◆</button>
                ))}
              </div>
              <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-indigo-200/80 max-h-16 overflow-auto">
                {events.map((ev: Any, i: number) => <span key={i} className="px-1.5 py-0.5 rounded bg-white/5">{ev.name} {ev.t.toFixed(2)}s</span>)}
              </div>
            </div>
          )}
        </section>

        <aside className="xl:w-[400px] shrink-0 space-y-3">
          <Panel title="Actor">
            <div className="flex gap-2">
              {K.RIG_IDS.map((r: string) => <Btn key={r} on={rig === r} onClick={() => setRig(r)}>{K.CHARACTERS[r].name} · {K.CHARACTERS[r].role}</Btn>)}
            </div>
            <button onClick={() => setRig(rig === 'pico' ? 'plum' : 'pico')} className="mt-2 w-full text-sm rounded-lg bg-pink-500/80 hover:bg-pink-500 py-1.5 font-semibold">⇄ Swap actor — keep action, inputs & time</button>
            <p className="text-xs text-indigo-200/70 mt-2">{K.CHARACTERS[rig].blurb}</p>
          </Panel>

          {mode === 'player' && (<>
            <Panel title="Action">
              <div className="grid grid-cols-4 gap-1.5">
                {K.ACTION_IDS.map((a: string) => <Btn key={a} on={action === a} onClick={() => chooseAction(a)}>{a}</Btn>)}
              </div>
              <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={!!live} onChange={(e) => toggleLive(e.target.checked)} /> <b>Live switch</b>: clicking an action while playing inserts it at the playhead, starting from the current pose (no root teleport, no flip)</label>
              {live && <p className="text-[11px] text-amber-300 mt-1">clips: {live.clips.map((c: Any) => `${c.action}@${c.start.toFixed(2)}s`).join(' → ')}</p>}
              <p className="text-xs mt-2 text-indigo-200/80">{info.label} · <b>{info.mode}</b> · {info.frames} f ({info.duration.toFixed(2)} s) · entry <i>{info.entry}</i> → exit <i>{info.exit}</i>{info.stride ? ` · stride ${info.stride.toFixed(1)} u/cycle · ${info.speed.toFixed(1)} u/s` : ''}</p>
            </Panel>
            <Panel title="Placement & playback (common inputs)">
              <Slider label="facing (deg)" min={-180} max={180} step={1} value={facing} onChange={setFacing} />
              <div className="flex flex-wrap gap-1 mb-2">{FACINGS.map(([n, v]) => <Btn key={n} on={facing === v} onClick={() => setFacing(v)}>{n}</Btn>)}</div>
              <Slider label="root x (px)" min={100} max={1820} step={1} value={pos.x} onChange={(v) => setPos({ ...pos, x: v })} />
              <Slider label="root y (px)" min={300} max={1060} step={1} value={pos.y} onChange={(v) => setPos({ ...pos, y: v })} />
              <Slider label="scale" min={0.3} max={2.5} step={0.05} value={pos.s} onChange={(v) => setPos({ ...pos, s: v })} />
              <Slider label="speed" min={0.1} max={2} step={0.05} value={speed} onChange={setSpeed} />
            </Panel>
            <Panel title={`Inputs used by “${action}”`}>
              {K.ACTIONS[action].inputs.length === 0 && <p className="text-xs text-indigo-200/70">No extra inputs — blinks run on the rig’s own clock.</p>}
              {K.ACTIONS[action].inputs.map((d: Any) => (
                <div key={d.key} className="mb-2">
                  {d.type === 'number' && (
                    <div>
                      {d.default === null && <label className="text-xs flex items-center gap-2 mb-1"><input type="checkbox" checked={actInputs[d.key] === null} onChange={(e) => setIn(d.key, e.target.checked ? null : 0)} /> {d.key}: auto (mirror facing)</label>}
                      {actInputs[d.key] !== null && <Slider label={d.label} min={d.min} max={d.max} step={d.step} value={actInputs[d.key] ?? 0} onChange={(v) => setIn(d.key, v)} />}
                    </div>
                  )}
                  {d.type === 'select' && (
                    <label className="text-xs block">{d.label}
                      <select value={actInputs[d.key]} onChange={(e) => setIn(d.key, e.target.value)} className="ml-2 bg-slate-800 rounded px-2 py-1">{d.options.map((o: string) => <option key={o}>{o}</option>)}</select>
                    </label>
                  )}
                  {d.type === 'point' && (
                    <div className="text-xs flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{d.label}</span>
                      <span className="tabular-nums text-amber-300">{actInputs[d.key] ? `(${actInputs[d.key].x}, ${actInputs[d.key].y})` : 'default'}</span>
                      <Btn on={pickKey === d.key} onClick={() => setPickKey(d.key)}>pick on canvas</Btn>
                      <Btn onClick={() => setIn(d.key, null)}>clear</Btn>
                      {d.key === 'target' && action === 'point' && (<>
                        <Btn onClick={() => setIn('target', { x: 1460, y: 380 })}>A</Btn><Btn onClick={() => setIn('target', { x: 520, y: 520 })}>B</Btn>
                      </>)}
                    </div>
                  )}
                  {d.type === 'times' && (
                    <label className="text-xs block">{d.label}
                      <input defaultValue={(actInputs[d.key] || []).map((e: Any) => (typeof e === 'number' ? e : e.t)).join(', ')} onBlur={(e) => setIn(d.key, parseTimes(e.target.value))}
                        className="mt-1 w-full bg-slate-800 rounded px-2 py-1 tabular-nums" />
                    </label>
                  )}
                  {d.type === 'cues' && (
                    <div className="text-xs">
                      <label>{d.label}
                        <select value={actInputs[d.key] === 'fixture' || actInputs[d.key] === 'none' ? actInputs[d.key] : 'custom'} onChange={(e) => setIn(d.key, e.target.value)} className="ml-2 bg-slate-800 rounded px-2 py-1">
                          <option value="fixture">silent fixture</option><option value="none">none (beak rests)</option><option value="custom">custom JSON</option>
                        </select>
                      </label>
                      {actInputs[d.key] === 'fixture' && <p className="mt-1 text-indigo-200/70">“{K.SILENT_FIXTURE.text}”</p>}
                      {actInputs[d.key] === 'custom' && <textarea value={customCues} onChange={(e) => setCustomCues(e.target.value)} rows={4} className="mt-1 w-full bg-slate-800 rounded p-2 font-mono text-[11px]" />}
                    </div>
                  )}
                </div>
              ))}
              <p className="text-[11px] text-indigo-200/60">Targets are scene px (1920×1080, origin top-left). Cue times are seconds from clip start.</p>
            </Panel>
          </>)}

          {mode === 'tests' && (
            <Panel title="Review sequences (switch from current pose)">
              <div className="grid grid-cols-1 gap-1.5">
                {Object.entries(tests).map(([k, s]: [string, Any]) => <Btn key={k} on={testKey === k} onClick={() => setTestKey(k)}>{s.title}</Btn>)}
                <Btn on={testKey === 'duo'} onClick={() => setTestKey('duo')}>Duo — Pico explains, Plum listens, then they trade</Btn>
              </div>
            </Panel>
          )}

          {mode === 'sheets' && (
            <Panel title="Sheets (rendered by the same rig)">
              <div className="flex gap-2 mb-2"><Btn on={sheet === 'model'} onClick={() => setSheet('model')}>Model sheet</Btn><Btn on={sheet === 'contact'} onClick={() => setSheet('contact')}>Contact sheet</Btn></div>
              <button onClick={() => download(`${rig}-${sheet}-sheet.svg`, sceneToSVG(sheet === 'model' ? modelSheetScene(rig) : contactSheetScene(rig)))} className="w-full text-sm rounded-lg bg-cyan-500/80 hover:bg-cyan-500 py-1.5 font-semibold">Download SVG</button>
              <p className="text-xs mt-2 text-indigo-200/70">Static copies: <code>public/kit/sheets/</code> · layered parts: <code>public/kit/characters/*.layered.svg</code></p>
            </Panel>
          )}

          <Panel title="View & export">
            <div className="flex flex-wrap gap-1.5 mb-2">{['dark', 'light', 'transparent'].map((b) => <Btn key={b} on={bg === b} onClick={() => setBg(b)}>{b}</Btn>)}</div>
            <div className="grid grid-cols-2 gap-1 text-xs">
              {(Object.keys(ov) as (keyof typeof ov)[]).map((k) => <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={ov[k]} onChange={(e) => setOv({ ...ov, [k]: e.target.checked })} /> {k === 'floor' ? 'floor guide' : k === 'hud' ? 'labels' : k}</label>)}
            </div>
            {mode === 'player' && <div className="flex gap-2 mt-2"><Btn onClick={exportPNG}>Transparent PNG</Btn><Btn onClick={exportSVG}>Layered SVG (pose)</Btn></div>}
          </Panel>
        </aside>
      </main>
    </div>
  );
}

function Btn(p: { on?: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" title={p.title} onClick={p.onClick} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${p.on ? 'bg-cyan-400 text-slate-900' : 'bg-white/10 hover:bg-white/20 text-white'}`}>{p.children}</button>
  );
}
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-3">
      <h2 className="text-xs uppercase tracking-widest text-cyan-300 font-bold mb-2">{title}</h2>
      {children}
    </div>
  );
}
function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs mb-1.5">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-amber-300">{Number(value).toFixed(step < 1 ? 2 : 0)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-cyan-400" />
    </label>
  );
}
