# F1 Race Control — Painel de Pistas

Painel interativo de Fórmula 1 em **React + TypeScript + Vite**: escolha a pista, veja o
traçado real visto de cima e as bolinhas das equipes correndo. Sessões
TL1, TL2, TL3, Qualy, Sprint e Corrida, com ajuste de força de equipes e
pilotos.

![Preview](preview.png)

## Como rodar

Precisa do Node 18+ instalado.

```bash
npm install
npm run dev
# http://localhost:5173
```

Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

## Funcionalidades

- **24 circuitos** com geometria real (vista de cima), extraída de dados abertos.
- **Sessões**: TL1, TL2, TL3, Qualy, Sprint (~100 km) e Corrida (~305 km, Mônaco 78 voltas).
- **Bolinhas por equipe** animadas na pista, com nome do piloto, anel de líder,
  setas de sentido, linha de largada em xadrez e marcas de setor.
- **Torre de tempos ao vivo**: posição, equipe, composto de pneu, diferença
  (tempo ou voltas atrás) e melhor volta (roxa para a melhor geral).
- **Corrida completa**: largada em grid, pneus macio/médio/duro, desgaste,
  pit stops, ar sujo e abandonos.
- **Clima**: seco, nublado ou chuva durante a sessão, afetando ritmo e desgaste.
- **Safety car / VSC**: o pelotão se reagrupa, o ritmo cai e o pit fica mais barato.
- **DRS e ultrapassagens**: quem está a menos de 1 s ganha ritmo; mergulhos decidem
  ultrapassagens.
- **Agentes de IA**: estratégia (stints e compostos), pit (janela ideal) e diretor
  de prova (bandeiras e neutralizações).
- **Força das equipes e pilotos**: slider de carro + slider por piloto
  (22 pilotos, 11 equipes) e presets _Padrão 2026_, _Equilíbrio_,
  _Aleatório_ e _Inverter grid_. Preferências salvas no `localStorage`.
- **Nomes editáveis**: clique no nome de uma equipe ou no código de um
  piloto (3 letras) para renomear. Os nomes ficam salvos no navegador e
  valem para a torre de tempos, o desenho da pista e a classificação
  final. O preset _Padrão 2026_ restaura os nomes originais.
- **Logos das equipes**: clique no ícone da equipe no formulário para subir
  uma foto (ou usar o logo padrão) e enquadrar com arrastar e zoom. O logo
  aparece no lugar da bolinha de cor na torre de tempos e na classificação
  final — por exemplo, o cavalo da Ferrari ao lado do nome do piloto. Os
  logos ficam salvos no navegador; os presets não mexem neles.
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
├── index.html            # casca da Vite (carrega src/main.tsx)
├── package.json
├── vite.config.ts
├── tsconfig.json
├── preview.png           # captura de tela
├── README.md
└── src/
    ├── main.tsx          # entrada React
    ├── App.tsx           # orquestração: init, loop, atalhos, layout
    ├── index.css         # tema claro/escuro e layout
    ├── types.ts          # tipos compartilhados
    ├── components/       # TrackCanvas, TimingTower, Results, TeamsPanel,
    │                     # Controls, TrackFacts, WeatherBadge, TeamLogoEditor,
    │                     # RaceDirectorPanel
    ├── data/             # tracks.ts, teams.ts, sessions.ts
    ├── simulation/       # engine.ts, race.ts, tyres.ts, weather.ts,
    │                     # events.ts, derived.ts, simBus.ts
    ├── ai/               # strategy-agent.ts, pit-agent.ts,
    │                     # overtaking-agent.ts, race-director.ts
    ├── ui/               # canvas-renderer.ts
    ├── hooks/            # useSimTick.ts
    └── services/         # storage.ts (localStorage "f1rc:*")
```

## Preferências salvas

As preferências (pista, sessão, velocidade, tema, força, **nomes** e **logos** de equipes
e pilotos) ficam no `localStorage` sob as chaves `f1rc:*` — as mesmas da
versão anterior em JavaScript puro, então os ajustes de quem já usava o painel
continuam valendo.

## Dados e modelo

- Traçados: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits)
  (dados abertos, licença ODbL). Os arquivos GeoJSON foram reprojetados
  (lon/lat → metros), reamostrados por distância de arco e normalizados em
  `src/data/tracks.ts`.
- Tempos de volta de referência ("pole") são valores aproximados usados como
  base do modelo.
- **A simulação é simplificada**: tempos, gaps e resultados são estimativas,
  não dados oficiais da F1.

## Histórico

- v1: arquivo único `index.html` + `tracks.json`.
- v2: refactor para módulos ES (`src/`, sem build).
- v3 (esta): rebuild em **React + Vite + TypeScript**. A versão modular v2 está
  guardada na branch `backup/modular-2026-12-08`.
