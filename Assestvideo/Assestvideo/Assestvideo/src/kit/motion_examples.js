// AnimationKit — Animações reutilizáveis: small working shot configs (one per motion + a rebind + the combined sequence).
// These are plain JSON-able objects in the documented config format; `node tools/motion-tools.mjs export` writes them to
// examples/motions/*.json and the playback app opens the same objects. Figures / diagrams here are illustrative only.
const LOCK = { mode: 'locked' };
/** board content (content coords 384 × 234) — the SAME list is the "detail" and the destination content */
export const DIAGRAM = [
  { k: 'rect', x: 0, y: 0, w: 384, h: 234, r: 0, fill: '#EEF3FF' },
  { k: 'rect', x: 40, y: 150, w: 44, h: 56, r: 6, fill: '#8CAAF7' }, { k: 'rect', x: 104, y: 122, w: 44, h: 84, r: 6, fill: '#33B9D7' },
  { k: 'rect', x: 168, y: 96, w: 44, h: 110, r: 6, fill: '#243CDB' }, { k: 'rect', x: 232, y: 64, w: 44, h: 142, r: 6, fill: '#FF851D' },
  { k: 'rect', x: 296, y: 34, w: 44, h: 172, r: 6, fill: '#ED4BA4' },
  { k: 'line', x1: 30, y1: 210, x2: 354, y2: 210, w: 5, fill: '#180A59' },
  { k: 'line', x1: 50, y1: 128, x2: 190, y2: 72, w: 5, fill: '#FFD244' }, { k: 'line', x1: 190, y1: 72, x2: 318, y2: 20, w: 5, fill: '#FFD244' }, { k: 'circle', x: 318, y: 20, r: 9, fill: '#FFD244' },
];
const board = (x, y, scale = 1.2) => ({ id: 'board', kind: 'prop', prop: 'display_board', x, y, scale, content: DIAGRAM });
const BG = { id: 'fundo', kind: 'shape', d: 'M0 0 L1920 0 L1920 1080 L0 1080 Z', fill: '#180A59', slot: 'back' };

/** combined sequence: pick up → look toward it → carry a visible detail into the next shot. Rebind = change ONLY these values. */
const combined = (o) => ({
  _about: 'Sequência combinada: a ave pega um objeto existente, olha para ele e um detalhe visível vira a próxima cena. Trocar ator / objeto / cenário = trocar só os valores desta configuração.',
  scene: o.scene, camera: LOCK, end: 3.2,
  actor: [{ id: 'ator', rig: o.rig, action: 'idle', x: o.actorX, y: 914, facing: 12, z: 12 }],
  items: [
    { id: 'bench', kind: 'prop', prop: 'workbench', x: o.benchX, y: 884, z: 10 },
    { id: 'objeto', kind: 'prop', prop: o.prop, ...o.place, z: 11 },
    { id: 'pegar', kind: 'motion', motion: 'pick_up_and_show', start: 0.4, inputs: { actor: 'ator', prop: 'objeto', hold: 1.4, then: 'keep', ...(o.show ? { show: o.show } : {}) } },
    { id: 'olhar', kind: 'motion', motion: 'look_at_target', start: 0.5, inputs: { actor: 'ator', target: o.lookAt, duration: 1.9, release: 'neutral' } },
    { id: 'virar', kind: 'motion', motion: 'detail_to_scene', start: 2.6, inputs: { source: o.detail, destination: { item: 'board', anchor: 'content' }, duration: 1.1, radius: o.radius ?? 10 } },
  ],
  next: { scene: o.next, camera: LOCK, end: 2.3, actor: [{ id: 'ator', rig: o.rig, action: 'explain', x: 760, y: 880, facing: 32, start: 0.3, inputs: { visemes: 'none', emphasis: [0.8], duration: 2 } }], items: [board(o.next === 'studio' ? 1320 : 1290, 864)] },
});

export function motionExamples() {
  return {
    // 1 — eyes lead, head follows: first the speaker (a character), then a box travelling across the frame (same motion)
    look_at_target: {
      _about: 'Pico olha para quem fala (Plum) e, com a MESMA animação, acompanha uma caixa que cruza o quadro. Compõe com a ação idle; o piscar continua.',
      scene: 'studio', camera: LOCK, end: 5.2,
      actor: [{ id: 'pico', rig: 'pico', action: 'idle', x: 700, y: 880, facing: 10 }, { id: 'plum', rig: 'plum', action: 'explain', x: 1180, y: 880, facing: -35, inputs: { visemes: 'fixture', duration: 2.4 } }],
      paths: { arco_da_caixa: [{ x: 1640, y: 560 }, { x: 1250, y: 330 }, { x: 800, y: 300 }, { x: 300, y: 520 }] },
      items: [
        { id: 'box', kind: 'prop', prop: 'storage_box', x: 1640, y: 560, scale: 0.4, slot: 'front' },
        { id: 'box_travel', kind: 'motion', motion: 'follow_path', start: 2.5, inputs: { target: 'box', path: 'arco_da_caixa', duration: 2.1 } },
        { id: 'gaze_speaker', kind: 'motion', motion: 'look_at_target', start: 0.3, inputs: { actor: 'pico', target: 'plum', duration: 1.6, release: 'neutral' } },
        { id: 'gaze_box', kind: 'motion', motion: 'look_at_target', start: 2.4, inputs: { actor: 'pico', target: 'box', duration: 2.3, release: 'neutral' } },
      ],
    },
    'look_at_target.rebind': {
      _about: 'Mesmo movimento, outro rig e outro alvo: Plum segue a lente de uma lupa num caminho SVG e depois desvia o olhar.',
      scene: 'courtyard', camera: LOCK, end: 4.6,
      actor: [{ id: 'plum', rig: 'plum', action: 'idle', x: 980, y: 880, facing: 0 }],
      paths: { voo: { d: 'M 300 620 C 520 260, 900 240, 1100 420 S 1500 640, 1680 380' } },
      items: [
        { id: 'lupa', kind: 'prop', prop: 'magnifier', x: 300, y: 620, scale: 1.2, slot: 'front' },
        { id: 'lupa_voa', kind: 'motion', motion: 'follow_path', start: 0.6, inputs: { target: 'lupa', path: 'voo', duration: 2.4, easing: 'smooth', anchor: 'lens' } },
        { id: 'olhar', kind: 'motion', motion: 'look_at_target', start: 0.3, inputs: { actor: 'plum', target: { item: 'lupa', anchor: 'lens' }, duration: 2.7, release: 'away', awayHold: 0.5 } },
      ],
    },
    // 2 — reach, close the wing, lift, show, place and release
    pick_up_and_show: {
      _about: 'Pico alcança a lupa sobre a bancada, fecha a asa no cabo (contato), ergue, mostra por 1,2 s, devolve e solta no mesmo lugar.',
      scene: 'studio', camera: LOCK, end: 4.4,
      actor: [{ id: 'pico', rig: 'pico', action: 'idle', x: 800, y: 914, facing: 12, z: 12 }],
      items: [
        { id: 'bench', kind: 'prop', prop: 'workbench', x: 760, y: 884, z: 10 },
        { id: 'lupa', kind: 'prop', prop: 'magnifier', x: 906, y: 750.43, rot: 74.68, z: 11 },
        { id: 'pegar', kind: 'motion', motion: 'pick_up_and_show', start: 0.5, inputs: { actor: 'pico', prop: 'lupa', hold: 1.2, then: 'place' } },
        { id: 'olhar', kind: 'motion', motion: 'look_at_target', start: 0.45, inputs: { actor: 'pico', target: { item: 'lupa', anchor: 'lens' }, duration: 2.9, release: 'neutral' } }, // motions compose: the bird watches what it handles
      ],
    },
    'pick_up_and_show.rebind': {
      _about: 'Mesmo gesto, outro rig e outro objeto: Plum carrega uma caixa pequena (pega pela base, objeto na frente da asa, sempre em pé) e a pousa mais à direita.',
      scene: 'courtyard', camera: LOCK, end: 4.4,
      actor: [{ id: 'plum', rig: 'plum', action: 'idle', x: 800, y: 914, facing: 8, z: 12 }],
      items: [
        { id: 'bench', kind: 'prop', prop: 'workbench', x: 780, y: 884, z: 10 },
        { id: 'caixa', kind: 'prop', prop: 'storage_box', x: 884, y: 771.4, scale: 0.34, z: 11 },
        { id: 'pegar', kind: 'motion', motion: 'pick_up_and_show', start: 0.5, inputs: { actor: 'plum', prop: 'caixa', hold: 1.2, then: 'place', placeAt: { x: 908, y: 770, rot: 0 }, show: { e: 140, a: 58 } } },
        { id: 'olhar', kind: 'motion', motion: 'look_at_target', start: 0.45, inputs: { actor: 'plum', target: 'caixa', duration: 2.9, release: 'neutral' } },
      ],
    },
    // 3 — a monitor in the factory becomes the diagram of the next shot
    detail_to_scene: {
      _about: 'O painel da estação 1 da fábrica vira o diagrama do quadro na cena seguinte (conteúdo, posição, recorte e escala coincidem na passagem).',
      scene: 'factory_floor', camera: LOCK, end: 2.6,
      actor: [{ id: 'pico', rig: 'pico', action: 'point', x: 790, y: 934, facing: -20, start: 0.3, inputs: { target: { x: 540, y: 504 }, hold: 1.3 } }],
      items: [{ id: 'virar', kind: 'motion', motion: 'detail_to_scene', start: 1.6, inputs: { source: { surface: 'station_panel_1' }, destination: { item: 'board', anchor: 'content' }, duration: 1.2 } }],
      next: { scene: 'studio', camera: LOCK, end: 2.2, actor: [{ id: 'plum', rig: 'plum', action: 'explain', x: 800, y: 880, facing: 30, start: 0.2, inputs: { visemes: 'none', emphasis: [0.7], duration: 2 } }], items: [board(1320, 862, 1.25)] },
    },
    'detail_to_scene.rebind': {
      _about: 'Outro par de entradas, sem personagem: uma folha sobre a mesa da casa do investidor vira um documento em tela cheia.',
      scene: 'investor_home', camera: LOCK, end: 2.2,
      items: [
        { id: 'folha', kind: 'shape', shape: 'paper_sheet', x: 1010, y: 668, scale: 0.42, rot: -9, slot: 'front' },
        { id: 'virar', kind: 'motion', motion: 'detail_to_scene', start: 1.0, inputs: { source: { item: 'folha' }, destination: { item: 'documento' }, duration: 1.2, radius: 4 } },
      ],
      next: { end: 1.8, items: [BG, { id: 'documento', kind: 'shape', shape: 'paper_sheet', x: 960, y: 540, scale: 5.2 }] },
    },
    // 4 — one path, two different objects; then a new path for a new object
    follow_path: {
      _about: 'Um pacote e uma caixa percorrem o MESMO caminho (esteira → queda até a embalagem), com início escalonado.',
      scene: 'factory_floor', camera: LOCK, end: 4.2,
      paths: { esteira: [{ x: 905, y: 738 }, { x: 1060, y: 738 }, { x: 1180, y: 738 }, { x: 1262, y: 770 }, { x: 1300, y: 880 }] },
      items: [
        { id: 'pacote', kind: 'shape', shape: 'package', x: 905, y: 738, scale: 0.5, slot: 'action', z: 20 },
        { id: 'caixa', kind: 'prop', prop: 'storage_box', x: 905, y: 738, scale: 0.24, slot: 'action', z: 21 },
        { id: 'pacote_vai', kind: 'motion', motion: 'follow_path', start: 0.4, inputs: { target: 'pacote', path: 'esteira', duration: 2.4, easing: 'smooth' } },
        { id: 'caixa_vai', kind: 'motion', motion: 'follow_path', start: 1.4, inputs: { target: 'caixa', path: 'esteira', duration: 2.4, easing: 'smooth' } },
      ],
    },
    'follow_path.rebind': {
      _about: 'Outro objeto em outro caminho: um avião de papel cruza a sala num caminho SVG, virando-se na direção do percurso.',
      scene: 'investor_home', camera: LOCK, end: 3.8,
      paths: { travessia: { d: 'M 200 430 C 520 170, 820 540, 1120 330 S 1620 280, 1760 470' } },
      items: [
        { id: 'aviao', kind: 'shape', shape: 'paper_plane', x: 200, y: 430, scale: 0.8, slot: 'front' },
        { id: 'aviao_vai', kind: 'motion', motion: 'follow_path', start: 0.3, inputs: { target: 'aviao', path: 'travessia', duration: 3.0, easing: 'easeInOut', orient: true } },
      ],
    },
    // 5 — sheet of paper → envelope
    shape_morph: {
      _about: 'Uma folha de papel se transforma em envelope: o contorno é interpolado e termina exatamente na silhueta de destino.',
      scene: 'studio', camera: LOCK, end: 2.8,
      items: [
        { id: 'forma', kind: 'shape', shape: 'paper_sheet', x: 960, y: 470, scale: 2.1, slot: 'front' },
        { id: 'morfar', kind: 'motion', motion: 'shape_morph', start: 0.6, inputs: { target: 'forma', from: 'paper_sheet', to: 'envelope', duration: 1.2 } },
      ],
    },
    'shape_morph.rebind': {
      _about: 'Outro par de silhuetas (curvas → polígono): uma moeda vira uma casa.',
      scene: 'courtyard', camera: LOCK, end: 2.8,
      items: [
        { id: 'forma', kind: 'shape', shape: 'coin', x: 960, y: 450, scale: 2.2, slot: 'front' },
        { id: 'morfar', kind: 'motion', motion: 'shape_morph', start: 0.5, inputs: { target: 'forma', from: 'coin', to: 'house', duration: 1.4, easing: 'smoother' } },
      ],
    },
    // 6 — seamless breeze, locked camera (two cycles so the join can be watched)
    ambient_breeze: {
      _about: 'Brisa contínua com câmera travada: cortinas presas no varão e plantas presas no vaso; a ponta livre se move mais. Dois ciclos de 4 s (emenda em 4 s). envTime fixo congela o balanço não periódico do cenário para o loop fechar.',
      scene: 'investor_home', camera: LOCK, end: 8, envTime: 0,
      items: [{ id: 'brisa', kind: 'motion', motion: 'ambient_breeze', start: 0, inputs: { strength: 13, cycle: 4, layers: [
        { part: 'curtain', anchor: 'top' },
        { part: 'window.plant', anchor: 'bottom', rigid: 0.36, phase: 0.3, strength: 0.8 },
        { part: 'shelf.plant', anchor: 'bottom', rigid: 0.36, phase: 0.55, strength: 0.6 },
      ] } }],
    },
    'ambient_breeze.rebind': {
      _about: 'Outras camadas flexíveis, junto com a paralaxe opcional: toldos, copas e uma bandeira (item) no quarteirão; a câmera termina travada.',
      scene: 'property_block', camera: { mode: 'parallax' }, end: 6.4, envTime: 0,
      items: [
        { id: 'mastro', kind: 'shape', shape: 'pole', x: 1500, y: 884, slot: 'action', z: 5 },
        { id: 'bandeira', kind: 'shape', shape: 'flag', x: 1506, y: 560, slot: 'action', z: 6 },
        { id: 'brisa', kind: 'motion', motion: 'ambient_breeze', start: 0, inputs: { strength: 11, cycle: 3.2, layers: [
          { part: 'shop.awning', anchor: 'top', strength: 0.5 },
          { part: 'canopy*', anchor: 'bottom', strength: 0.9, phase: 0.4 }, { part: 'terrace.plant', anchor: 'bottom', rigid: 0.3, phase: 0.65, strength: 0.6 },
          { item: 'bandeira', anchor: 'left', strength: 1.5, lag: 3.4, cycles: 2 },
        ] } },
      ],
    },
    // combined — and the same sequence rebound by configuration only
    combined: combined({ scene: 'studio', next: 'courtyard', rig: 'pico', actorX: 800, benchX: 760, prop: 'magnifier', place: { x: 906, y: 750.43, rot: 74.68 }, lookAt: { item: 'objeto', anchor: 'lens' }, detail: { item: 'objeto', anchor: 'lens' }, radius: 40 }),
    'combined.rebind': combined({ scene: 'courtyard', next: 'studio', rig: 'plum', actorX: 800, benchX: 780, prop: 'storage_box', place: { x: 884, y: 771.4, scale: 0.34 }, lookAt: 'objeto', detail: { item: 'objeto', rect: { x: -96, y: -74, w: 192, h: 62 } }, radius: 6, show: { e: 140, a: 58 } }),
  };
}
