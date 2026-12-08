# F1 Race Control — Painel de Pistas

Painel interativo de Fórmula 1 em módulos ES (sem build): escolha a pista,
veja o traçado real visto de cima e as bolinhas das equipes correndo. Sessões
TL1, TL2, TL3, Qualy, Sprint e Corrida, com ajuste de força de equipes e
pilotos, clima, safety car e agentes de IA decidindo estratégia e pits.

![Preview](preview.png)

## Como abrir

Não precisa de build nem de Node, mas precisa de um servidor local: o projeto
usa módulos ES nativos, e abrir o `index.html` direto pelo arquivo não
funciona (o navegador bloqueia os imports).

```bash
python3 -m http.server 8000
# http://localhost:8000
```

Na mesma rede, o celular abre pelo IP da máquina na porta 8000.

## Ambiente de desenvolvimento isolado

O repositório inclui uma configuração de Dev Container para VS Code e GitHub
Codespaces. Abra o projeto em um Codespace ou, no VS Code com Docker e a
extensão Dev Containers, execute **Dev Containers: Reopen in Container**.
O ambiente usa um contêiner dedicado com o usuário sem privilégios `vscode`,
encaminha a porta `8000` e abre a aplicação quando ela estiver disponível.

Dentro do contêiner, inicie o servidor local:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

O projeto é estático e não requer dependências adicionais. Como o navegador
recebe o código-fonte, não coloque senhas, tokens ou outras credenciais em
`index.html` nem em arquivos publicados.

## Funcionalidades

- **24 circuitos** com geometria real (vista de cima), extraída de dados abertos.
- **Sessões**: TL1, TL2, TL3, Qualy, Sprint (~100 km) e Corrida (~305 km, Mônaco 78 voltas).
- **Bolinhas por equipe** animadas na pista, com nome do piloto, anel de líder,
  setas de sentido, linha de largada em xadrez e marcas de setor.
- **Torre de tempos ao vivo**: posição, equipe, composto de pneu, diferença
  (tempo ou voltas atrás) e melhor volta (roxa para a melhor geral).
- **Corrida completa**: largada em grid, pneus macio/médio/duro, desgaste,
  pit stops, ar sujo e abandonos.
- **Clima**: seco, nublado ou chuva, mudando durante a sessão — afeta o ritmo
  e o desgaste dos pneus. A condição aparece no selo ao lado da pista.
- **Safety car e VSC**: abandonos podem neutralizar a prova; o pelotão se
  reagrupa atrás do safety car e o pit fica mais barato nesse período.
- **Agentes de IA**: estratégia (stints e compostos), pit (janela de parada),
  ultrapassagem/DRS e diretor de prova (bandeiras, safety car e VSC).
- **Força das equipes e pilotos**: slider de carro + slider por piloto
  (22 pilotos, 11 equipes) e presets _Padrão 2026_, _Equilíbrio_,
  _Aleatório_ e _Inverter grid_. Preferências salvas no `localStorage`.
- **Nomes editáveis**: clique no nome de uma equipe ou no código de um
  piloto (3 letras) para renomear. Os nomes ficam salvos no navegador e
  valem para a torre de tempos, o desenho da pista e a classificação
  final. O preset _Padrão 2026_ restaura os nomes originais.
- **Classificação final com pontos** (25-18-15-12-10-8-6-4-2-1 na corrida,
  8-7-6-5-4-3-2-1 na sprint).
- Velocidade de 1x a 200x, "Simular tudo", pausar/reiniciar, tema claro/escuro,
  layout responsivo.

### Atalhos

| Tecla    | Ação             |
| -------- | ---------------- |
| `espaço` | iniciar / pausar |
| `R`      | reiniciar        |
| `←` `→`  | trocar de pista  |
| `1`…`6`  | trocar de sessão |

## Estrutura

```
f1-race-control/
├── index.html    # casca fina: markup + CSS, carrega src/app/app.js
├── preview.png   # captura de tela
├── README.md
├── .gitignore    # ignora segredos e arquivos locais
├── .devcontainer/
│   └── devcontainer.json  # ambiente VS Code / Codespaces
└── src/
    ├── app/
    │   ├── app.js         # entrada (módulo ES)
    │   └── controller.js  # orquestra pista, sessão, controles e loop
    ├── data/
    │   ├── tracks.js      # 24 traçados (de tracks.json)
    │   ├── teams.js       # equipes, pilotos, sessões e pontos
    │   └── sessions.js    # sessões (SES, SES_META)
    ├── simulation/
    │   ├── engine.js      # estado da sessão, ritmo, voltas
    │   ├── race.js        # montagem da sessão (grid, carros)
    │   ├── tyres.js       # compostos: ritmo e desgaste
    │   ├── weather.js     # clima durante a sessão
    │   └── events.js      # abandonos, safety car e VSC
    ├── ai/
    │   ├── strategy-agent.js    # stints e compostos
    │   ├── pit-agent.js         # janela de pit
    │   ├── overtaking-agent.js  # DRS e ultrapassagens
    │   └── race-director.js     # bandeiras, safety car e VSC
    ├── ui/
    │   ├── canvas-renderer.js   # desenho da pista
    │   ├── timing-tower.js      # torre de tempos e resultados
    │   └── controls.js          # equipes, presets, nomes editáveis
    └── services/
        └── storage.js     # localStorage ("f1rc:*")
```

## Dados e modelo

- Traçados: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits)
  (dados abertos, licença ODbL). Os arquivos GeoJSON foram reprojetados
  (lon/lat → metros), reamostrados por distância de arco e normalizados em
  `src/data/tracks.js` (convertidos do antigo `tracks.json`).
- Tempos de volta de referência ("pole") são valores aproximados usados como
  base do modelo.
- **A simulação é simplificada**: tempos, gaps e resultados são estimativas,
  não dados oficiais da F1.

## Ideias para evoluir

- [ ] Comparador de estratégias de pneus
- [ ] Gráfico de evolução de posições volta a volta
- [ ] Exportar resultado em CSV/JSON
- [ ] Modo campeonato somando pontos entre etapas
