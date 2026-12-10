# examples/motions — shot configs for the six reusable motions

Render any of them with `node tools/motion-tools.mjs render examples/motions/<name>.json` (see ../../MOTION_KIT.md).

| Config | What it shows | END (s) | Preview clip |
|---|---|---|---|
| `look_at_target.json` | Pico olha para quem fala (Plum) e, com a MESMA animação, acompanha uma caixa que cruza o quadro. Compõe com a ação idle; o piscar continua. | 5.2 | `review/motions/look_at_target.preview.mp4` |
| `look_at_target.rebind.json` | Mesmo movimento, outro rig e outro alvo: Plum segue a lente de uma lupa num caminho SVG e depois desvia o olhar. | 4.6 | `review/motions/look_at_target.rebind.mp4` |
| `pick_up_and_show.json` | Pico alcança a lupa sobre a bancada, fecha a asa no cabo (contato), ergue, mostra por 1,2 s, devolve e solta no mesmo lugar. | 4.4 | `review/motions/pick_up_and_show.preview.mp4` |
| `pick_up_and_show.rebind.json` | Mesmo gesto, outro rig e outro objeto: Plum carrega uma caixa pequena (pega pela base, objeto na frente da asa, sempre em pé) e a pousa mais à direita. | 4.4 | `review/motions/pick_up_and_show.rebind.mp4` |
| `detail_to_scene.json` | O painel da estação 1 da fábrica vira o diagrama do quadro na cena seguinte (conteúdo, posição, recorte e escala coincidem na passagem). | 5 | `review/motions/detail_to_scene.preview.mp4` |
| `detail_to_scene.rebind.json` | Outro par de entradas, sem personagem: uma folha sobre a mesa da casa do investidor vira um documento em tela cheia. | 4 | `review/motions/detail_to_scene.rebind.mp4` |
| `follow_path.json` | Um pacote e uma caixa percorrem o MESMO caminho (esteira → queda até a embalagem), com início escalonado. | 4.2 | `review/motions/follow_path.preview.mp4` |
| `follow_path.rebind.json` | Outro objeto em outro caminho: um avião de papel cruza a sala num caminho SVG, virando-se na direção do percurso. | 3.8 | `review/motions/follow_path.rebind.mp4` |
| `shape_morph.json` | Uma folha de papel se transforma em envelope: o contorno é interpolado e termina exatamente na silhueta de destino. | 2.8 | `review/motions/shape_morph.preview.mp4` |
| `shape_morph.rebind.json` | Outro par de silhuetas (curvas → polígono): uma moeda vira uma casa. | 2.8 | `review/motions/shape_morph.rebind.mp4` |
| `ambient_breeze.json` | Brisa contínua com câmera travada: cortinas presas no varão e plantas presas no vaso; a ponta livre se move mais. Dois ciclos de 4 s (emenda em 4 s). envTime fixo congela o balanço não periódico do cenário para o loop fechar. | 8 | `review/motions/ambient_breeze.preview.mp4` |
| `ambient_breeze.rebind.json` | Outras camadas flexíveis, junto com a paralaxe opcional: toldos, copas e uma bandeira (item) no quarteirão; a câmera termina travada. | 6.4 | `review/motions/ambient_breeze.rebind.mp4` |
| `combined.json` | Sequência combinada: a ave pega um objeto existente, olha para ele e um detalhe visível vira a próxima cena. Trocar ator / objeto / cenário = trocar só os valores desta configuração. | 6 | `review/motions/combined.preview.mp4` |
| `combined.rebind.json` | Sequência combinada: a ave pega um objeto existente, olha para ele e um detalhe visível vira a próxima cena. Trocar ator / objeto / cenário = trocar só os valores desta configuração. | 6 | `review/motions/combined.rebind.mp4` |
